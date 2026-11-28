import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(userId: string) {
    const [
      quota,
      totalFiles,
      totalFolders,
      starredFiles,
      trashedFiles,
      sharedLinksCount,
      sharedPermsCount,
      categoryStats,
      recentUploads,
      recentlyAccessed,
      recentActivity,
    ] = await Promise.all([
      this.prisma.storageQuota.findUnique({ where: { userId } }),
      this.prisma.file.count({ where: { ownerId: userId, isTrashed: false } }),
      this.prisma.folder.count({ where: { ownerId: userId, isTrashed: false } }),
      this.prisma.file.count({ where: { ownerId: userId, isTrashed: false, isStarred: true } }),
      this.prisma.file.count({ where: { ownerId: userId, isTrashed: true } }),
      this.prisma.sharedLink.count({ where: { createdById: userId, isRevoked: false } }),
      this.prisma.filePermission.count({ where: { grantedById: userId } }),
      this.prisma.file.groupBy({
        by: ['category'],
        where: { ownerId: userId, isTrashed: false },
        _count: { id: true },
        _sum: { sizeBytes: true },
      }),
      this.prisma.file.findMany({
        where: { ownerId: userId, isTrashed: false },
        orderBy: { createdAt: 'desc' },
        take: 6,
      }),
      this.prisma.file.findMany({
        where: { ownerId: userId, isTrashed: false, lastAccessedAt: { not: null } },
        orderBy: { lastAccessedAt: 'desc' },
        take: 6,
      }),
      this.prisma.activityLog.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 12,
      }),
    ]);

    const limitBytes = quota?.limitBytes ?? BigInt(5 * 1024 * 1024 * 1024);
    const usedBytes = quota?.usedBytes ?? BigInt(0);
    const availableBytes = limitBytes > usedBytes ? limitBytes - usedBytes : BigInt(0);
    const usagePct = limitBytes > BigInt(0)
      ? Math.min(100, Number((usedBytes * BigInt(10000)) / limitBytes) / 100)
      : 0;

    return {
      storage: {
        usedBytes,
        limitBytes,
        availableBytes,
        usagePct,
        warningThresholdPct: quota?.warningThresholdPct ?? 85,
      },
      counts: {
        totalFiles,
        totalFolders,
        starredFiles,
        trashedFiles,
        sharedFiles: sharedLinksCount + sharedPermsCount,
      },
      categoryBreakdown: categoryStats.map((c) => ({
        category: c.category,
        count: c._count.id,
        bytes: c._sum.sizeBytes ?? BigInt(0),
      })),
      recentUploads,
      recentlyAccessed,
      recentActivity,
    };
  }

  async getNotifications(userId: string) {
    const [items, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
    ]);
    return { items, unreadCount };
  }

  async markNotificationRead(userId: string, id: string) {
    await this.prisma.notification.updateMany({
      where: { id, userId },
      data: { isRead: true },
    });
    return { read: true };
  }

  async markAllNotificationsRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return { readAll: true };
  }
}
