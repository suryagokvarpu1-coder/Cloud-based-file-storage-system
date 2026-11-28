import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { AuditService } from '../audit/audit.module';
import { AuthService } from '../auth/auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { ChangePasswordDto, UpdateProfileDto } from './dto/users.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly authService: AuthService,
    private readonly audit: AuditService,
  ) {}

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { role: true, quota: true },
    });
    if (!user || user.deletedAt) {
      throw new NotFoundException('User not found');
    }
    return this.authService.sanitizeUser(user);
  }

  async updateMe(userId: string, dto: UpdateProfileDto) {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
      },
      include: { role: true, quota: true },
    });

    await this.audit.log({
      userId,
      action: 'PROFILE_UPDATED',
      targetType: 'USER',
      targetId: userId,
    });

    return this.authService.sanitizeUser(updated);
  }

  async uploadAvatar(userId: string, file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Avatar image file is required');
    }
    if (!file.mimetype.startsWith('image/')) {
      throw new BadRequestException('Avatar must be an image file');
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new BadRequestException('Avatar image must be under 5 MB');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    if (user.avatarKey) {
      await this.storage.deleteObject(user.avatarKey).catch(() => undefined);
    }

    const storageKey = `avatars/${userId}/${crypto.randomUUID()}`;
    await this.storage.putObject(storageKey, file.buffer, file.mimetype);

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarKey: storageKey },
      include: { role: true, quota: true },
    });

    await this.audit.log({
      userId,
      action: 'AVATAR_UPDATED',
      targetType: 'USER',
      targetId: userId,
    });

    return this.authService.sanitizeUser(updated);
  }

  async getAvatarUrl(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.avatarKey) {
      throw new NotFoundException('Avatar not set');
    }
    return this.storage.createSignedDownloadUrl({
      storageKey: user.avatarKey,
      filename: 'avatar.png',
      mimeType: 'image/png',
      disposition: 'inline',
      ttlSeconds: 300,
    });
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const valid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const newHash = await bcrypt.hash(dto.newPassword, 12);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newHash },
    });

    await this.audit.log({
      userId,
      action: 'PASSWORD_CHANGED',
      targetType: 'USER',
      targetId: userId,
    });

    return { changed: true };
  }

  async listSessions(userId: string) {
    return this.prisma.userSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        userAgent: true,
        ipAddress: true,
        createdAt: true,
        expiresAt: true,
      },
    });
  }

  async revokeSession(userId: string, sessionId: string) {
    const res = await this.prisma.userSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (res.count === 0) {
      throw new NotFoundException('Active session not found');
    }
    return { revoked: true };
  }

  async deleteAccount(userId: string) {
    const files = await this.prisma.file.findMany({
      where: { ownerId: userId },
      include: { versions: true },
    });

    // Clean up all physical objects in cloud/local storage
    for (const file of files) {
      await this.storage.deleteObject(file.storageKey).catch(() => undefined);
      for (const ver of file.versions) {
        await this.storage.deleteObject(ver.storageKey).catch(() => undefined);
      }
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.avatarKey) {
      await this.storage.deleteObject(user.avatarKey).catch(() => undefined);
    }

    await this.audit.log({
      userId: null,
      action: 'ACCOUNT_DELETED',
      targetType: 'USER',
      targetId: userId,
      targetName: user?.email,
    });

    await this.prisma.user.delete({ where: { id: userId } });
    return { deleted: true };
  }
}
