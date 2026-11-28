import {
  BadRequestException,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ResourceRole, ShareLinkPermission } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { AuditService } from '../audit/audit.module';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import {
  AccessSharedLinkDto,
  CreateSharedLinkDto,
  ShareWithUserDto,
  UpdateSharedLinkDto,
} from './dto/sharing.dto';

@Injectable()
export class SharingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  async createLink(userId: string, dto: CreateSharedLinkDto) {
    if (!dto.fileId && !dto.folderId) {
      throw new BadRequestException('Either fileId or folderId must be provided');
    }
    if (dto.fileId && dto.folderId) {
      throw new BadRequestException('Provide either fileId or folderId, not both');
    }

    if (dto.fileId) {
      const file = await this.prisma.file.findUnique({ where: { id: dto.fileId } });
      if (!file || file.isTrashed) throw new NotFoundException('File not found');
      if (file.ownerId !== userId) throw new ForbiddenException('Only the owner can share this file');
    }

    if (dto.folderId) {
      const folder = await this.prisma.folder.findUnique({ where: { id: dto.folderId } });
      if (!folder || folder.isTrashed) throw new NotFoundException('Folder not found');
      if (folder.ownerId !== userId) throw new ForbiddenException('Only the owner can share this folder');
    }

    const token = crypto.randomBytes(24).toString('base64url');
    const passwordHash = dto.password ? await bcrypt.hash(dto.password, 10) : null;

    const link = await this.prisma.sharedLink.create({
      data: {
        token,
        fileId: dto.fileId ?? null,
        folderId: dto.folderId ?? null,
        createdById: userId,
        permission: dto.permission ?? ShareLinkPermission.VIEW,
        passwordHash,
        isPublic: dto.isPublic ?? true,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        maxDownloads: dto.maxDownloads ?? null,
      },
      include: {
        file: { select: { id: true, name: true, mimeType: true, sizeBytes: true } },
        folder: { select: { id: true, name: true } },
      },
    });

    await this.audit.log({
      userId,
      action: 'SHARE_LINK_CREATED',
      targetType: dto.fileId ? 'FILE' : 'FOLDER',
      targetId: dto.fileId || dto.folderId,
      metadata: { permission: link.permission, isPublic: link.isPublic },
    });

    return { ...link, hasPassword: Boolean(link.passwordHash), passwordHash: undefined };
  }

  async updateLink(userId: string, linkId: string, dto: UpdateSharedLinkDto) {
    const link = await this.prisma.sharedLink.findUnique({ where: { id: linkId } });
    if (!link) throw new NotFoundException('Shared link not found');
    if (link.createdById !== userId) throw new ForbiddenException('Only the link creator can modify it');

    const updated = await this.prisma.sharedLink.update({
      where: { id: linkId },
      data: {
        ...(dto.permission !== undefined ? { permission: dto.permission } : {}),
        ...(dto.isPublic !== undefined ? { isPublic: dto.isPublic } : {}),
        ...(dto.isRevoked !== undefined ? { isRevoked: dto.isRevoked } : {}),
        ...(dto.expiresAt !== undefined
          ? { expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null }
          : {}),
      },
    });

    return { ...updated, hasPassword: Boolean(updated.passwordHash), passwordHash: undefined };
  }

  async revokeLink(userId: string, linkId: string) {
    const link = await this.prisma.sharedLink.findUnique({ where: { id: linkId } });
    if (!link) throw new NotFoundException('Shared link not found');
    if (link.createdById !== userId) throw new ForbiddenException('Only the link creator can revoke it');

    await this.prisma.sharedLink.update({
      where: { id: linkId },
      data: { isRevoked: true },
    });

    await this.audit.log({
      userId,
      action: 'SHARE_LINK_REVOKED',
      targetType: 'SHARED_LINK',
      targetId: linkId,
    });

    return { revoked: true };
  }

  async getPublicLinkInfo(token: string) {
    const link = await this.validateLinkToken(token);
    return {
      id: link.id,
      token: link.token,
      permission: link.permission,
      requiresPassword: Boolean(link.passwordHash),
      expiresAt: link.expiresAt,
      file: link.file
        ? {
            id: link.file.id,
            name: link.file.name,
            mimeType: link.file.mimeType,
            category: link.file.category,
            sizeBytes: link.file.sizeBytes,
          }
        : null,
      folder: link.folder
        ? {
            id: link.folder.id,
            name: link.folder.name,
          }
        : null,
      createdBy: link.createdBy,
    };
  }

  async accessPublicLink(token: string, dto: AccessSharedLinkDto) {
    const link = await this.validateLinkToken(token);

    if (link.passwordHash) {
      if (!dto.password) {
        throw new UnauthorizedException('Password is required to access this shared link');
      }
      const valid = await bcrypt.compare(dto.password, link.passwordHash);
      if (!valid) {
        throw new UnauthorizedException('Incorrect share link password');
      }
    }

    const isDownload = dto.disposition === 'attachment';
    if (isDownload && link.permission === ShareLinkPermission.VIEW) {
      throw new ForbiddenException('Downloads are disabled for this view-only link');
    }

    if (isDownload && link.maxDownloads && link.downloadCount >= link.maxDownloads) {
      throw new GoneException('Maximum download limit reached for this link');
    }

    await this.prisma.sharedLink.update({
      where: { id: link.id },
      data: {
        accessCount: { increment: 1 },
        ...(isDownload ? { downloadCount: { increment: 1 } } : {}),
        lastAccessedAt: new Date(),
      },
    });

    if (link.file) {
      const signed = await this.storage.createSignedDownloadUrl({
        storageKey: link.file.storageKey,
        filename: link.file.name,
        mimeType: link.file.mimeType,
        disposition: isDownload ? 'attachment' : 'inline',
        encryptionIv: link.file.encryptionIv,
      });

      return {
        type: 'FILE',
        permission: link.permission,
        file: {
          id: link.file.id,
          name: link.file.name,
          mimeType: link.file.mimeType,
          category: link.file.category,
          sizeBytes: link.file.sizeBytes,
        },
        signedUrl: signed.url,
        expiresAt: signed.expiresAt,
      };
    }

    if (link.folder) {
      const [subfolders, files] = await Promise.all([
        this.prisma.folder.findMany({
          where: { parentId: link.folder.id, isTrashed: false },
          select: { id: true, name: true, createdAt: true },
        }),
        this.prisma.file.findMany({
          where: { folderId: link.folder.id, isTrashed: false },
          select: { id: true, name: true, mimeType: true, category: true, sizeBytes: true, createdAt: true },
        }),
      ]);

      return {
        type: 'FOLDER',
        permission: link.permission,
        folder: { id: link.folder.id, name: link.folder.name },
        subfolders,
        files,
      };
    }

    throw new NotFoundException('Shared resource no longer exists');
  }

  async shareWithUser(grantorId: string, dto: ShareWithUserDto) {
    if (!dto.fileId && !dto.folderId) {
      throw new BadRequestException('Either fileId or folderId must be provided');
    }

    const recipient = await this.prisma.user.findUnique({
      where: { email: dto.email.trim().toLowerCase() },
    });
    if (!recipient || recipient.deletedAt) {
      throw new NotFoundException('Target user not found');
    }
    if (recipient.id === grantorId) {
      throw new BadRequestException('Cannot share a resource with yourself');
    }

    if (dto.fileId) {
      const file = await this.prisma.file.findUnique({ where: { id: dto.fileId } });
      if (!file || file.isTrashed) throw new NotFoundException('File not found');
      if (file.ownerId !== grantorId) throw new ForbiddenException('Only the owner can share this file');

      const perm = await this.prisma.filePermission.upsert({
        where: { fileId_userId: { fileId: dto.fileId, userId: recipient.id } },
        update: { role: dto.role },
        create: {
          fileId: dto.fileId,
          userId: recipient.id,
          grantedById: grantorId,
          role: dto.role,
        },
        include: { user: { select: { id: true, name: true, email: true } } },
      });

      await this.audit.notify(
        recipient.id,
        'FILE_SHARED',
        'A file was shared with you',
        `"${file.name}" was shared with you as ${dto.role}`,
        { fileId: file.id },
      );

      await this.audit.log({
        userId: grantorId,
        action: 'FILE_SHARED_WITH_USER',
        targetType: 'FILE',
        targetId: file.id,
        targetName: file.name,
        metadata: { recipientId: recipient.id, role: dto.role },
      });

      return perm;
    }

    const folder = await this.prisma.folder.findUnique({ where: { id: dto.folderId! } });
    if (!folder || folder.isTrashed) throw new NotFoundException('Folder not found');
    if (folder.ownerId !== grantorId) throw new ForbiddenException('Only the owner can share this folder');

    const perm = await this.prisma.folderPermission.upsert({
      where: { folderId_userId: { folderId: dto.folderId!, userId: recipient.id } },
      update: { role: dto.role },
      create: {
        folderId: dto.folderId!,
        userId: recipient.id,
        grantedById: grantorId,
        role: dto.role,
      },
      include: { user: { select: { id: true, name: true, email: true } } },
    });

    await this.audit.notify(
      recipient.id,
      'FOLDER_SHARED',
      'A folder was shared with you',
      `"${folder.name}" was shared with you as ${dto.role}`,
      { folderId: folder.id },
    );

    return perm;
  }

  async revokeUserPermission(userId: string, permissionId: string, type: 'file' | 'folder') {
    if (type === 'file') {
      const perm = await this.prisma.filePermission.findUnique({
        where: { id: permissionId },
        include: { file: true },
      });
      if (!perm) throw new NotFoundException('Permission not found');
      if (perm.file.ownerId !== userId) throw new ForbiddenException('Only the owner can revoke access');
      await this.prisma.filePermission.delete({ where: { id: permissionId } });
      return { revoked: true };
    }

    const perm = await this.prisma.folderPermission.findUnique({
      where: { id: permissionId },
      include: { folder: true },
    });
    if (!perm) throw new NotFoundException('Permission not found');
    if (perm.folder.ownerId !== userId) throw new ForbiddenException('Only the owner can revoke access');
    await this.prisma.folderPermission.delete({ where: { id: permissionId } });
    return { revoked: true };
  }

  async sharedWithMe(userId: string) {
    const [filePerms, folderPerms] = await Promise.all([
      this.prisma.filePermission.findMany({
        where: { userId, file: { isTrashed: false } },
        include: {
          file: { include: { owner: { select: { id: true, name: true, email: true } } } },
          grantedBy: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.folderPermission.findMany({
        where: { userId, folder: { isTrashed: false } },
        include: {
          folder: { include: { owner: { select: { id: true, name: true, email: true } } } },
          grantedBy: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return { files: filePerms, folders: folderPerms };
  }

  async sharedByMe(userId: string) {
    const [links, filePerms, folderPerms] = await Promise.all([
      this.prisma.sharedLink.findMany({
        where: { createdById: userId },
        include: {
          file: { select: { id: true, name: true, mimeType: true, sizeBytes: true } },
          folder: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.filePermission.findMany({
        where: { grantedById: userId },
        include: {
          file: { select: { id: true, name: true } },
          user: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.folderPermission.findMany({
        where: { grantedById: userId },
        include: {
          folder: { select: { id: true, name: true } },
          user: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      links: links.map((l) => ({
        ...l,
        hasPassword: Boolean(l.passwordHash),
        passwordHash: undefined,
      })),
      filePermissions: filePerms,
      folderPermissions: folderPerms,
    };
  }

  private async validateLinkToken(token: string) {
    const link = await this.prisma.sharedLink.findUnique({
      where: { token },
      include: {
        file: true,
        folder: true,
        createdBy: { select: { id: true, name: true } },
      },
    });

    if (!link) throw new NotFoundException('Shared link not found');
    if (link.isRevoked) throw new GoneException('This shared link has been revoked');
    if (!link.isPublic) throw new ForbiddenException('Public access is disabled for this link');
    if (link.expiresAt && link.expiresAt < new Date()) {
      throw new GoneException('This shared link has expired');
    }
    if (link.file?.isTrashed || link.folder?.isTrashed) {
      throw new GoneException('The shared resource is no longer available');
    }
    return link;
  }
}
