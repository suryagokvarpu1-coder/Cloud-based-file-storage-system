import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ResourceRole } from '@prisma/client';
import { AuditService } from '../audit/audit.module';
import { sanitizeFilename } from '../common/utils/file.util';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { CreateFolderDto, UpdateFolderDto } from './dto/folders.dto';

@Injectable()
export class FoldersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  async create(userId: string, dto: CreateFolderDto) {
    const safeName = sanitizeFilename(dto.name);
    let parentPath = '';

    if (dto.parentId) {
      const parent = await this.prisma.folder.findUnique({ where: { id: dto.parentId } });
      if (!parent || parent.isTrashed) {
        throw new NotFoundException('Parent folder not found');
      }
      await this.assertFolderAccess(userId, parent.id, ResourceRole.EDITOR);
      parentPath = parent.path;
    }

    const existing = await this.prisma.folder.findFirst({
      where: {
        ownerId: userId,
        parentId: dto.parentId ?? null,
        name: safeName,
        isTrashed: false,
      },
    });
    if (existing) {
      throw new ConflictException(`A folder named "${safeName}" already exists here`);
    }

    const folder = await this.prisma.folder.create({
      data: {
        name: safeName,
        ownerId: userId,
        parentId: dto.parentId ?? null,
        path: `${parentPath}/${safeName}`,
      },
    });

    await this.audit.log({
      userId,
      action: 'FOLDER_CREATED',
      targetType: 'FOLDER',
      targetId: folder.id,
      targetName: folder.name,
    });

    return folder;
  }

  async list(userId: string, parentId?: string | null, trashed = false, starred?: boolean) {
    return this.prisma.folder.findMany({
      where: {
        ownerId: userId,
        ...(parentId !== undefined ? { parentId: parentId || null } : {}),
        isTrashed: trashed,
        ...(starred !== undefined ? { isStarred: starred } : {}),
      },
      orderBy: [{ name: 'asc' }],
      include: {
        _count: {
          select: {
            files: { where: { isTrashed: false } },
            children: { where: { isTrashed: false } },
          },
        },
      },
    });
  }

  async getBreadcrumbs(userId: string, folderId: string) {
    const crumbs: Array<{ id: string; name: string }> = [];
    let currentId: string | null = folderId;
    const visited = new Set<string>();

    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      const folder = await this.prisma.folder.findUnique({
        where: { id: currentId },
        select: { id: true, name: true, parentId: true, ownerId: true },
      });
      if (!folder) break;
      if (folder.ownerId !== userId) {
        await this.assertFolderAccess(userId, folder.id, ResourceRole.VIEWER);
      }
      crumbs.unshift({ id: folder.id, name: folder.name });
      currentId = folder.parentId;
    }

    return crumbs;
  }

  async update(userId: string, folderId: string, dto: UpdateFolderDto) {
    const folder = await this.prisma.folder.findUnique({ where: { id: folderId } });
    if (!folder) throw new NotFoundException('Folder not found');
    await this.assertFolderAccess(userId, folderId, ResourceRole.EDITOR);

    let newName = folder.name;
    if (dto.name !== undefined) {
      newName = sanitizeFilename(dto.name);
    }

    let newParentId = folder.parentId;
    let newPath = folder.path;

    if (dto.parentId !== undefined && dto.parentId !== folder.parentId) {
      if (dto.parentId === folder.id) {
        throw new BadRequestException('Cannot move a folder into itself');
      }
      if (dto.parentId) {
        // Prevent moving into a descendant
        const isDesc = await this.isDescendant(folder.id, dto.parentId);
        if (isDesc) {
          throw new BadRequestException('Cannot move a folder into one of its subfolders');
        }
        const targetParent = await this.prisma.folder.findUnique({ where: { id: dto.parentId } });
        if (!targetParent || targetParent.isTrashed) {
          throw new NotFoundException('Destination folder not found');
        }
        await this.assertFolderAccess(userId, targetParent.id, ResourceRole.EDITOR);
        newPath = `${targetParent.path}/${newName}`;
      } else {
        newPath = `/${newName}`;
      }
      newParentId = dto.parentId;
    } else if (dto.name !== undefined) {
      const parentPrefix = folder.path.slice(0, folder.path.lastIndexOf('/'));
      newPath = `${parentPrefix}/${newName}`;
    }

    const updated = await this.prisma.folder.update({
      where: { id: folderId },
      data: {
        name: newName,
        parentId: newParentId,
        path: newPath,
        ...(dto.isStarred !== undefined ? { isStarred: dto.isStarred } : {}),
      },
    });

    await this.audit.log({
      userId,
      action: 'FOLDER_UPDATED',
      targetType: 'FOLDER',
      targetId: folderId,
      targetName: updated.name,
    });

    return updated;
  }

  async trash(userId: string, folderId: string) {
    const folder = await this.prisma.folder.findUnique({ where: { id: folderId } });
    if (!folder) throw new NotFoundException('Folder not found');
    if (folder.ownerId !== userId) throw new ForbiddenException('Only the owner can delete this folder');

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.folder.update({
        where: { id: folderId },
        data: { isTrashed: true, trashedAt: now },
      }),
      this.prisma.file.updateMany({
        where: { folderId, ownerId: userId, isTrashed: false },
        data: { isTrashed: true, trashedAt: now },
      }),
    ]);

    await this.audit.log({
      userId,
      action: 'FOLDER_TRASHED',
      targetType: 'FOLDER',
      targetId: folderId,
      targetName: folder.name,
    });

    return { trashed: true };
  }

  async restore(userId: string, folderId: string) {
    const folder = await this.prisma.folder.findUnique({ where: { id: folderId } });
    if (!folder) throw new NotFoundException('Folder not found');
    if (folder.ownerId !== userId) throw new ForbiddenException('Only the owner can restore this folder');

    await this.prisma.$transaction([
      this.prisma.folder.update({
        where: { id: folderId },
        data: { isTrashed: false, trashedAt: null },
      }),
      this.prisma.file.updateMany({
        where: { folderId, ownerId: userId, isTrashed: true },
        data: { isTrashed: false, trashedAt: null },
      }),
    ]);

    await this.audit.log({
      userId,
      action: 'FOLDER_RESTORED',
      targetType: 'FOLDER',
      targetId: folderId,
      targetName: folder.name,
    });

    return { restored: true };
  }

  async permanentDelete(userId: string, folderId: string) {
    const folder = await this.prisma.folder.findUnique({ where: { id: folderId } });
    if (!folder) throw new NotFoundException('Folder not found');
    if (folder.ownerId !== userId) throw new ForbiddenException('Only the owner can permanently delete this folder');

    const files = await this.prisma.file.findMany({
      where: { folderId, ownerId: userId },
      include: { versions: true },
    });

    let freedBytes = BigInt(0);
    for (const file of files) {
      freedBytes += file.sizeBytes;
      await this.storage.deleteObject(file.storageKey).catch(() => undefined);
      for (const ver of file.versions) {
        await this.storage.deleteObject(ver.storageKey).catch(() => undefined);
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.file.deleteMany({ where: { folderId, ownerId: userId } });
      await tx.folder.delete({ where: { id: folderId } });
      if (freedBytes > BigInt(0)) {
        const quota = await tx.storageQuota.findUnique({ where: { userId } });
        if (quota) {
          const nextUsed = quota.usedBytes > freedBytes ? quota.usedBytes - freedBytes : BigInt(0);
          await tx.storageQuota.update({
            where: { userId },
            data: { usedBytes: nextUsed },
          });
        }
      }
    });

    await this.audit.log({
      userId,
      action: 'FOLDER_PERMANENTLY_DELETED',
      targetType: 'FOLDER',
      targetId: folderId,
      targetName: folder.name,
    });

    return { deleted: true };
  }

  async assertFolderAccess(userId: string, folderId: string, minRole: ResourceRole) {
    const folder = await this.prisma.folder.findUnique({ where: { id: folderId } });
    if (!folder) throw new NotFoundException('Folder not found');
    if (folder.ownerId === userId) return folder;

    const perm = await this.prisma.folderPermission.findUnique({
      where: { folderId_userId: { folderId, userId } },
    });
    if (!perm) {
      throw new ForbiddenException('You do not have access to this folder');
    }

    const rank = { VIEWER: 1, EDITOR: 2, OWNER: 3 };
    if (rank[perm.role] < rank[minRole]) {
      throw new ForbiddenException('Insufficient folder permissions');
    }
    return folder;
  }

  private async isDescendant(ancestorId: string, candidateId: string): Promise<boolean> {
    let currentId: string | null = candidateId;
    const visited = new Set<string>();
    while (currentId && !visited.has(currentId)) {
      if (currentId === ancestorId) return true;
      visited.add(currentId);
      const node = await this.prisma.folder.findUnique({
        where: { id: currentId },
        select: { parentId: true },
      });
      currentId = node?.parentId ?? null;
    }
    return false;
  }
}
