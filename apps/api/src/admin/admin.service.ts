import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { RoleName, ScanStatus, UserStatus } from '@prisma/client';
import { AuditService } from '../audit/audit.module';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import {
  ResolveReportedFileDto,
  UpdateUserQuotaDto,
  UpdateUserRoleDto,
  UpdateUserStatusDto,
} from './dto/admin.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  async getOverview() {
    const [
      totalUsers,
      activeUsers,
      suspendedUsers,
      totalFiles,
      totalFolders,
      activeShares,
      reportedFiles,
      storageAgg,
      quotaAgg,
      categoryStats,
    ] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.user.count({ where: { status: UserStatus.ACTIVE, deletedAt: null } }),
      this.prisma.user.count({ where: { status: UserStatus.SUSPENDED, deletedAt: null } }),
      this.prisma.file.count(),
      this.prisma.folder.count(),
      this.prisma.sharedLink.count({ where: { isRevoked: false } }),
      this.prisma.file.count({ where: { OR: [{ isReported: true }, { scanStatus: ScanStatus.FLAGGED }] } }),
      this.prisma.file.aggregate({ _sum: { sizeBytes: true } }),
      this.prisma.storageQuota.aggregate({ _sum: { limitBytes: true } }),
      this.prisma.file.groupBy({
        by: ['category'],
        _count: { id: true },
        _sum: { sizeBytes: true },
      }),
    ]);

    return {
      users: { total: totalUsers, active: activeUsers, suspended: suspendedUsers },
      files: { total: totalFiles, folders: totalFolders, reported: reportedFiles },
      sharing: { activeLinks: activeShares },
      storage: {
        totalUsedBytes: storageAgg._sum.sizeBytes ?? BigInt(0),
        totalAllocatedBytes: quotaAgg._sum.limitBytes ?? BigInt(0),
        driver: this.storage.getDriver(),
      },
      categoryStats: categoryStats.map((c) => ({
        category: c.category,
        count: c._count.id,
        bytes: c._sum.sizeBytes ?? BigInt(0),
      })),
      health: {
        status: 'healthy',
        uptimeSeconds: Math.floor(process.uptime()),
        memoryRssBytes: process.memoryUsage().rss,
      },
    };
  }

  async listUsers(page = 1, limit = 25, search?: string) {
    const skip = (page - 1) * limit;
    const where: any = { deletedAt: null };
    if (search) {
      where.OR = [
        { email: { contains: search, mode: 'insensitive' } },
        { name: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          name: true,
          status: true,
          emailVerified: true,
          lastLoginAt: true,
          createdAt: true,
          role: { select: { name: true } },
          quota: true,
          _count: { select: { files: true, folders: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async updateUserStatus(adminId: string, targetUserId: string, dto: UpdateUserStatusDto) {
    if (adminId === targetUserId) {
      throw new BadRequestException('Administrators cannot change their own account status');
    }
    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      include: { role: true },
    });
    if (!target) throw new NotFoundException('User not found');
    if (target.role.name === RoleName.SUPER_ADMIN) {
      throw new ForbiddenException('Cannot suspend or deactivate a Super Admin');
    }

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { status: dto.status },
      select: { id: true, email: true, status: true },
    });

    if (dto.status !== UserStatus.ACTIVE) {
      await this.prisma.userSession.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await this.audit.log({
      userId: adminId,
      action: 'ADMIN_USER_STATUS_UPDATED',
      targetType: 'USER',
      targetId: targetUserId,
      targetName: target.email,
      metadata: { status: dto.status },
    });

    return updated;
  }

  async updateUserRole(adminId: string, adminRole: RoleName, targetUserId: string, dto: UpdateUserRoleDto) {
    if (adminRole !== RoleName.SUPER_ADMIN) {
      throw new ForbiddenException('Only Super Admins can assign or modify user roles');
    }
    if (adminId === targetUserId) {
      throw new BadRequestException('Cannot change your own role');
    }

    const role = await this.prisma.role.findUnique({ where: { name: dto.role } });
    if (!role) throw new NotFoundException('Role not found');

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { roleId: role.id },
      select: { id: true, email: true, role: { select: { name: true } } },
    });

    await this.audit.log({
      userId: adminId,
      action: 'ADMIN_USER_ROLE_UPDATED',
      targetType: 'USER',
      targetId: targetUserId,
      metadata: { newRole: dto.role },
    });

    return updated;
  }

  async updateUserQuota(adminId: string, targetUserId: string, dto: UpdateUserQuotaDto) {
    const limitBytes = BigInt(dto.limitBytes);
    if (limitBytes <= BigInt(0)) {
      throw new BadRequestException('Quota limit must be positive');
    }

    const quota = await this.prisma.storageQuota.upsert({
      where: { userId: targetUserId },
      update: {
        limitBytes,
        ...(dto.warningThresholdPct !== undefined
          ? { warningThresholdPct: dto.warningThresholdPct }
          : {}),
      },
      create: {
        userId: targetUserId,
        limitBytes,
        usedBytes: BigInt(0),
        warningThresholdPct: dto.warningThresholdPct ?? 85,
      },
    });

    await this.audit.log({
      userId: adminId,
      action: 'ADMIN_QUOTA_UPDATED',
      targetType: 'USER',
      targetId: targetUserId,
      metadata: { limitBytes: dto.limitBytes },
    });

    return quota;
  }

  async getAuditLogs(page = 1, limit = 40, action?: string) {
    const skip = (page - 1) * limit;
    const where = action ? { action: { contains: action, mode: 'insensitive' as const } } : {};
    const [items, total] = await Promise.all([
      this.prisma.activityLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { id: true, email: true, name: true } } },
      }),
      this.prisma.activityLog.count({ where }),
    ]);

    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getReportedFiles() {
    return this.prisma.file.findMany({
      where: { OR: [{ isReported: true }, { scanStatus: ScanStatus.FLAGGED }] },
      orderBy: { updatedAt: 'desc' },
      include: {
        owner: { select: { id: true, email: true, name: true } },
      },
    });
  }

  async resolveReportedFile(adminId: string, fileId: string, dto: ResolveReportedFileDto) {
    const file = await this.prisma.file.findUnique({
      where: { id: fileId },
      include: { versions: true },
    });
    if (!file) throw new NotFoundException('File not found');

    if (dto.action === 'dismiss') {
      await this.prisma.file.update({
        where: { id: fileId },
        data: { isReported: false, reportReason: null, scanStatus: ScanStatus.CLEAN },
      });
      await this.audit.log({
        userId: adminId,
        action: 'ADMIN_REPORT_DISMISSED',
        targetType: 'FILE',
        targetId: fileId,
        targetName: file.name,
      });
      return { resolved: 'dismissed' };
    }

    await this.storage.deleteObject(file.storageKey).catch(() => undefined);
    for (const ver of file.versions) {
      await this.storage.deleteObject(ver.storageKey).catch(() => undefined);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.file.delete({ where: { id: fileId } });
      const quota = await tx.storageQuota.findUnique({ where: { userId: file.ownerId } });
      if (quota) {
        const next = quota.usedBytes > file.sizeBytes ? quota.usedBytes - file.sizeBytes : BigInt(0);
        await tx.storageQuota.update({
          where: { userId: file.ownerId },
          data: { usedBytes: next },
        });
      }
    });

    await this.audit.notify(
      file.ownerId,
      'MODERATION_ACTION',
      'File removed by administrator',
      `"${file.name}" was removed following a security/moderation review.`,
    );

    await this.audit.log({
      userId: adminId,
      action: 'ADMIN_REPORTED_FILE_DELETED',
      targetType: 'FILE',
      targetId: fileId,
      targetName: file.name,
    });

    return { resolved: 'deleted' };
  }

  async getAllShares() {
    const links = await this.prisma.sharedLink.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        createdBy: { select: { id: true, email: true, name: true } },
        file: { select: { id: true, name: true } },
        folder: { select: { id: true, name: true } },
      },
    });
    return links.map((l) => ({ ...l, hasPassword: Boolean(l.passwordHash), passwordHash: undefined }));
  }
}
