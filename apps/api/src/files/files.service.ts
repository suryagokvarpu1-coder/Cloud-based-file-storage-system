import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, ResourceRole, ScanStatus, UploadSessionStatus } from '@prisma/client';
import * as crypto from 'crypto';
import { AuditService } from '../audit/audit.module';
import { detectFileCategory, sanitizeFilename, validateUploadFile } from '../common/utils/file.util';
import { JobQueueService } from '../jobs/jobs.module';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import {
  AddCommentDto,
  BulkFileActionDto,
  CopyFileDto,
  InitMultipartUploadDto,
  ListFilesQueryDto,
  ReportFileDto,
  UpdateFileDto,
} from './dto/files.dto';

@Injectable()
export class FilesService {
  private readonly maxFileSizeBytes: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
    private readonly jobQueue: JobQueueService,
  ) {
    this.maxFileSizeBytes = Number(this.config.get('MAX_FILE_SIZE_BYTES')) || 512 * 1024 * 1024;
  }

  async uploadFiles(
    userId: string,
    files: Express.Multer.File[],
    folderId?: string | null,
  ) {
    if (!files || files.length === 0) {
      throw new BadRequestException('At least one file is required');
    }

    if (folderId) {
      const folder = await this.prisma.folder.findUnique({ where: { id: folderId } });
      if (!folder || folder.isTrashed) throw new NotFoundException('Target folder not found');
      if (folder.ownerId !== userId) {
        const perm = await this.prisma.folderPermission.findUnique({
          where: { folderId_userId: { folderId, userId } },
        });
        if (!perm || perm.role === ResourceRole.VIEWER) {
          throw new ForbiddenException('Insufficient permissions to upload to this folder');
        }
      }
    }

    const totalIncomingBytes = files.reduce((acc, f) => acc + BigInt(f.size), BigInt(0));
    await this.assertAndReserveQuota(userId, totalIncomingBytes);

    const results: any[] = [];
    for (const file of files) {
      try {
        const safeName = validateUploadFile(
          file.originalname,
          file.mimetype,
          file.size,
          this.maxFileSizeBytes,
        );
        const category = detectFileCategory(file.mimetype, safeName);
        const storageKey = `users/${userId}/${crypto.randomUUID()}/${safeName}`;
        const putRes = await this.storage.putObject(storageKey, file.buffer, file.mimetype);

        const duplicate = await this.prisma.file.findFirst({
          where: {
            ownerId: userId,
            checksumSha256: putRes.checksumSha256,
            isTrashed: false,
          },
          select: { id: true, name: true },
        });

        const created = await this.prisma.file.create({
          data: {
            name: safeName,
            originalName: file.originalname,
            mimeType: file.mimetype,
            category,
            sizeBytes: BigInt(file.size),
            checksumSha256: putRes.checksumSha256,
            storageKey: putRes.storageKey,
            storageBucket: putRes.bucket,
            encryptionIv: putRes.encryptionIv,
            ownerId: userId,
            folderId: folderId || null,
            scanStatus: ScanStatus.PENDING,
            versions: {
              create: {
                versionNumber: 1,
                storageKey: putRes.storageKey,
                sizeBytes: BigInt(file.size),
                checksumSha256: putRes.checksumSha256,
                uploadedById: userId,
                comment: 'Initial upload',
              },
            },
          },
        });

        await this.jobQueue.enqueueFileScan({
          fileId: created.id,
          userId,
          fileName: safeName,
          bufferBase64: file.buffer.subarray(0, 8192).toString('base64'),
        });

        await this.audit.log({
          userId,
          action: 'FILE_UPLOADED',
          targetType: 'FILE',
          targetId: created.id,
          targetName: safeName,
          metadata: { sizeBytes: file.size, mimeType: file.mimetype },
        });

        results.push({
          ...created,
          duplicateOf: duplicate ?? null,
        });
      } catch (err) {
        // Release quota if individual file fails
        await this.releaseQuota(userId, BigInt(file.size));
        throw err;
      }
    }

    return results;
  }

  // Multipart / Resumable Upload Flow
  async initMultipartUpload(userId: string, dto: InitMultipartUploadDto) {
    if (dto.idempotencyKey) {
      const existing = await this.prisma.uploadSession.findUnique({
        where: { idempotencyKey: dto.idempotencyKey },
      });
      if (existing && existing.userId === userId) {
        return existing;
      }
    }

    const safeName = validateUploadFile(
      dto.fileName,
      dto.mimeType,
      dto.totalSizeBytes,
      this.maxFileSizeBytes,
    );

    const quota = await this.prisma.storageQuota.findUnique({ where: { userId } });
    if (quota && quota.usedBytes + BigInt(dto.totalSizeBytes) > quota.limitBytes) {
      throw new PayloadTooLargeException('Insufficient storage quota for this upload');
    }

    const chunkSize = dto.chunkSizeBytes || Number(this.config.get('MULTIPART_CHUNK_SIZE_BYTES')) || 5 * 1024 * 1024;
    const totalChunks = Math.ceil(dto.totalSizeBytes / chunkSize);
    const storageKey = `users/${userId}/${crypto.randomUUID()}/${safeName}`;
    const storageUploadId = await this.storage.initiateMultipartUpload(storageKey, dto.mimeType);

    const session = await this.prisma.uploadSession.create({
      data: {
        idempotencyKey: dto.idempotencyKey || null,
        userId,
        folderId: dto.folderId || null,
        fileName: safeName,
        mimeType: dto.mimeType,
        totalSizeBytes: BigInt(dto.totalSizeBytes),
        chunkSizeBytes: chunkSize,
        totalChunks,
        uploadedChunks: [],
        storageUploadId,
        storageKey,
        status: UploadSessionStatus.INITIATED,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });

    return session;
  }

  async uploadChunk(userId: string, sessionId: string, chunkIndex: number, buffer: Buffer) {
    const session = await this.prisma.uploadSession.findUnique({ where: { id: sessionId } });
    if (!session || session.userId !== userId) {
      throw new NotFoundException('Upload session not found');
    }
    if (session.status === UploadSessionStatus.COMPLETED || session.status === UploadSessionStatus.ABORTED) {
      throw new BadRequestException(`Upload session is already ${session.status.toLowerCase()}`);
    }
    if (session.expiresAt < new Date()) {
      await this.prisma.uploadSession.update({
        where: { id: sessionId },
        data: { status: UploadSessionStatus.EXPIRED },
      });
      throw new BadRequestException('Upload session expired');
    }
    if (chunkIndex < 1 || chunkIndex > session.totalChunks) {
      throw new BadRequestException(`Chunk index must be between 1 and ${session.totalChunks}`);
    }

    await this.storage.uploadMultipartPart(
      session.storageKey,
      session.storageUploadId!,
      chunkIndex,
      buffer,
    );

    const updatedSet = new Set(session.uploadedChunks);
    updatedSet.add(chunkIndex);
    const uploadedChunks = Array.from(updatedSet).sort((a, b) => a - b);

    return this.prisma.uploadSession.update({
      where: { id: sessionId },
      data: {
        uploadedChunks,
        status: UploadSessionStatus.IN_PROGRESS,
      },
    });
  }

  async getUploadSession(userId: string, sessionId: string) {
    const session = await this.prisma.uploadSession.findUnique({ where: { id: sessionId } });
    if (!session || session.userId !== userId) {
      throw new NotFoundException('Upload session not found');
    }
    return session;
  }

  async completeMultipartUpload(userId: string, sessionId: string) {
    const session = await this.prisma.uploadSession.findUnique({ where: { id: sessionId } });
    if (!session || session.userId !== userId) {
      throw new NotFoundException('Upload session not found');
    }
    if (session.status === UploadSessionStatus.COMPLETED) {
      throw new BadRequestException('Upload session already completed');
    }
    if (session.uploadedChunks.length < session.totalChunks) {
      throw new BadRequestException(
        `Upload incomplete: received ${session.uploadedChunks.length} of ${session.totalChunks} chunks`,
      );
    }

    await this.assertAndReserveQuota(userId, session.totalSizeBytes);

    try {
      const putRes = await this.storage.completeMultipartUpload(
        session.storageKey,
        session.storageUploadId!,
        session.totalChunks,
        session.mimeType,
      );

      const category = detectFileCategory(session.mimeType, session.fileName);

      const file = await this.prisma.$transaction(async (tx) => {
        const created = await tx.file.create({
          data: {
            name: session.fileName,
            originalName: session.fileName,
            mimeType: session.mimeType,
            category,
            sizeBytes: session.totalSizeBytes,
            checksumSha256: putRes.checksumSha256,
            storageKey: putRes.storageKey,
            storageBucket: putRes.bucket,
            encryptionIv: putRes.encryptionIv,
            ownerId: userId,
            folderId: session.folderId,
            scanStatus: ScanStatus.PENDING,
            versions: {
              create: {
                versionNumber: 1,
                storageKey: putRes.storageKey,
                sizeBytes: session.totalSizeBytes,
                checksumSha256: putRes.checksumSha256,
                uploadedById: userId,
                comment: 'Multipart upload',
              },
            },
          },
        });

        await tx.uploadSession.update({
          where: { id: sessionId },
          data: { status: UploadSessionStatus.COMPLETED },
        });

        return created;
      });

      await this.jobQueue.enqueueFileScan({
        fileId: file.id,
        userId,
        fileName: file.name,
      });

      await this.audit.log({
        userId,
        action: 'FILE_MULTIPART_COMPLETED',
        targetType: 'FILE',
        targetId: file.id,
        targetName: file.name,
      });

      return file;
    } catch (err) {
      await this.releaseQuota(userId, session.totalSizeBytes);
      throw err;
    }
  }

  async abortMultipartUpload(userId: string, sessionId: string) {
    const session = await this.prisma.uploadSession.findUnique({ where: { id: sessionId } });
    if (!session || session.userId !== userId) {
      throw new NotFoundException('Upload session not found');
    }
    if (session.storageUploadId) {
      await this.storage.abortMultipartUpload(session.storageKey, session.storageUploadId).catch(() => undefined);
    }
    await this.prisma.uploadSession.update({
      where: { id: sessionId },
      data: { status: UploadSessionStatus.ABORTED },
    });
    return { aborted: true };
  }

  // Listing, Search, Filtering, Sorting, Pagination
  async listFiles(userId: string, query: ListFilesQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 30));
    const skip = (page - 1) * limit;

    const where: Prisma.FileWhereInput = {
      ownerId: query.ownerId || userId,
      isTrashed: query.trashed === 'true',
    };

    if (query.folderId === 'root') {
      where.folderId = null;
    } else if (query.folderId) {
      where.folderId = query.folderId;
    }

    if (query.search) {
      where.name = { contains: query.search, mode: 'insensitive' };
    }

    if (query.category) {
      where.category = query.category;
    }

    if (query.starred === 'true') {
      where.isStarred = true;
    }

    if (query.tag) {
      where.tags = { has: query.tag };
    }

    if (query.minSize || query.maxSize) {
      where.sizeBytes = {
        ...(query.minSize ? { gte: BigInt(query.minSize) } : {}),
        ...(query.maxSize ? { lte: BigInt(query.maxSize) } : {}),
      };
    }

    if (query.dateFrom || query.dateTo) {
      where.createdAt = {
        ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
        ...(query.dateTo ? { lte: new Date(query.dateTo) } : {}),
      };
    }

    if (query.recent === 'true') {
      where.isTrashed = false;
    }

    const allowedSorts = ['name', 'createdAt', 'updatedAt', 'sizeBytes', 'category'];
    const sortBy = query.recent === 'true'
      ? 'updatedAt'
      : allowedSorts.includes(query.sortBy || '')
        ? query.sortBy!
        : 'createdAt';
    const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';

    const [items, total] = await Promise.all([
      this.prisma.file.findMany({
        where,
        orderBy: { [sortBy]: sortOrder },
        skip,
        take: limit,
        include: {
          owner: { select: { id: true, name: true, email: true } },
          folder: { select: { id: true, name: true, path: true } },
          _count: { select: { versions: true, comments: true, sharedLinks: true } },
        },
      }),
      this.prisma.file.count({ where }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getFile(userId: string, fileId: string) {
    const file = await this.assertFileAccess(userId, fileId, ResourceRole.VIEWER);
    return this.prisma.file.findUnique({
      where: { id: file.id },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        folder: { select: { id: true, name: true, path: true } },
        versions: {
          orderBy: { versionNumber: 'desc' },
          include: { uploadedBy: { select: { id: true, name: true } } },
        },
        comments: {
          orderBy: { createdAt: 'desc' },
          include: { user: { select: { id: true, name: true, email: true } } },
        },
        permissions: {
          include: { user: { select: { id: true, name: true, email: true } } },
        },
        sharedLinks: {
          where: { isRevoked: false },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
  }

  async getSignedAccessUrl(
    userId: string,
    fileId: string,
    disposition: 'inline' | 'attachment',
  ) {
    const file = await this.assertFileAccess(userId, fileId, ResourceRole.VIEWER);
    if (file.isTrashed) {
      throw new BadRequestException('Cannot access a file in the trash. Restore it first.');
    }

    await this.prisma.file.update({
      where: { id: file.id },
      data: { lastAccessedAt: new Date() },
    });

    await this.audit.log({
      userId,
      action: disposition === 'inline' ? 'FILE_PREVIEWED' : 'FILE_DOWNLOADED',
      targetType: 'FILE',
      targetId: file.id,
      targetName: file.name,
    });

    return this.storage.createSignedDownloadUrl({
      storageKey: file.storageKey,
      filename: file.name,
      mimeType: file.mimeType,
      disposition,
      encryptionIv: file.encryptionIv,
    });
  }

  async updateFile(userId: string, fileId: string, dto: UpdateFileDto) {
    const file = await this.assertFileAccess(userId, fileId, ResourceRole.EDITOR);

    if (dto.folderId) {
      const folder = await this.prisma.folder.findUnique({ where: { id: dto.folderId } });
      if (!folder || folder.isTrashed) throw new NotFoundException('Destination folder not found');
    }

    const updated = await this.prisma.file.update({
      where: { id: file.id },
      data: {
        ...(dto.name !== undefined ? { name: sanitizeFilename(dto.name) } : {}),
        ...(dto.folderId !== undefined ? { folderId: dto.folderId } : {}),
        ...(dto.isStarred !== undefined ? { isStarred: dto.isStarred } : {}),
        ...(dto.tags !== undefined ? { tags: dto.tags.map((t) => t.trim()).filter(Boolean) } : {}),
      },
    });

    await this.audit.log({
      userId,
      action: 'FILE_UPDATED',
      targetType: 'FILE',
      targetId: file.id,
      targetName: updated.name,
    });

    return updated;
  }

  async copyFile(userId: string, fileId: string, dto: CopyFileDto) {
    const source = await this.assertFileAccess(userId, fileId, ResourceRole.VIEWER);
    await this.assertAndReserveQuota(userId, source.sizeBytes);

    try {
      const buffer = await this.storage.getObjectBuffer(source.storageKey, source.encryptionIv);
      const copyName = sanitizeFilename(dto.newName || `Copy of ${source.name}`);
      const newKey = `users/${userId}/${crypto.randomUUID()}/${copyName}`;
      const putRes = await this.storage.putObject(newKey, buffer, source.mimeType);

      const copied = await this.prisma.file.create({
        data: {
          name: copyName,
          originalName: copyName,
          mimeType: source.mimeType,
          category: source.category,
          sizeBytes: source.sizeBytes,
          checksumSha256: putRes.checksumSha256,
          storageKey: putRes.storageKey,
          storageBucket: putRes.bucket,
          encryptionIv: putRes.encryptionIv,
          ownerId: userId,
          folderId: dto.targetFolderId !== undefined ? dto.targetFolderId : source.folderId,
          scanStatus: source.scanStatus,
          versions: {
            create: {
              versionNumber: 1,
              storageKey: putRes.storageKey,
              sizeBytes: source.sizeBytes,
              checksumSha256: putRes.checksumSha256,
              uploadedById: userId,
              comment: `Copied from ${source.name}`,
            },
          },
        },
      });

      await this.audit.log({
        userId,
        action: 'FILE_COPIED',
        targetType: 'FILE',
        targetId: copied.id,
        targetName: copied.name,
      });

      return copied;
    } catch (err) {
      await this.releaseQuota(userId, source.sizeBytes);
      throw err;
    }
  }

  async uploadNewVersion(
    userId: string,
    fileId: string,
    uploaded: Express.Multer.File,
    comment?: string,
  ) {
    if (!uploaded) throw new BadRequestException('File is required');
    const file = await this.assertFileAccess(userId, fileId, ResourceRole.EDITOR);

    validateUploadFile(uploaded.originalname, uploaded.mimetype, uploaded.size, this.maxFileSizeBytes);
    await this.assertAndReserveQuota(file.ownerId, BigInt(uploaded.size));

    const nextVersion = file.currentVersion + 1;
    const storageKey = `users/${file.ownerId}/${crypto.randomUUID()}/${file.name}`;
    const putRes = await this.storage.putObject(storageKey, uploaded.buffer, uploaded.mimetype);

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.fileVersion.create({
        data: {
          fileId: file.id,
          versionNumber: nextVersion,
          storageKey: putRes.storageKey,
          sizeBytes: BigInt(uploaded.size),
          checksumSha256: putRes.checksumSha256,
          uploadedById: userId,
          comment: comment || `Version ${nextVersion}`,
        },
      });

      return tx.file.update({
        where: { id: file.id },
        data: {
          currentVersion: nextVersion,
          storageKey: putRes.storageKey,
          encryptionIv: putRes.encryptionIv,
          sizeBytes: BigInt(uploaded.size),
          checksumSha256: putRes.checksumSha256,
          mimeType: uploaded.mimetype,
        },
      });
    });

    await this.audit.log({
      userId,
      action: 'FILE_VERSION_UPLOADED',
      targetType: 'FILE',
      targetId: file.id,
      targetName: file.name,
      metadata: { version: nextVersion },
    });

    return updated;
  }

  async restoreVersion(userId: string, fileId: string, versionNumber: number) {
    const file = await this.assertFileAccess(userId, fileId, ResourceRole.EDITOR);
    const ver = await this.prisma.fileVersion.findUnique({
      where: { fileId_versionNumber: { fileId, versionNumber } },
    });
    if (!ver) throw new NotFoundException('File version not found');

    const updated = await this.prisma.file.update({
      where: { id: file.id },
      data: {
        storageKey: ver.storageKey,
        sizeBytes: ver.sizeBytes,
        checksumSha256: ver.checksumSha256,
        currentVersion: ver.versionNumber,
      },
    });

    await this.audit.log({
      userId,
      action: 'FILE_VERSION_RESTORED',
      targetType: 'FILE',
      targetId: file.id,
      targetName: file.name,
      metadata: { versionNumber },
    });

    return updated;
  }

  async trashFile(userId: string, fileId: string) {
    const file = await this.assertFileAccess(userId, fileId, ResourceRole.EDITOR);
    await this.prisma.file.update({
      where: { id: file.id },
      data: { isTrashed: true, trashedAt: new Date() },
    });

    await this.audit.log({
      userId,
      action: 'FILE_TRASHED',
      targetType: 'FILE',
      targetId: file.id,
      targetName: file.name,
    });

    return { trashed: true };
  }

  async restoreFile(userId: string, fileId: string) {
    const file = await this.assertFileAccess(userId, fileId, ResourceRole.EDITOR);
    await this.prisma.file.update({
      where: { id: file.id },
      data: { isTrashed: false, trashedAt: null },
    });

    await this.audit.log({
      userId,
      action: 'FILE_RESTORED',
      targetType: 'FILE',
      targetId: file.id,
      targetName: file.name,
    });

    return { restored: true };
  }

  async permanentDeleteFile(userId: string, fileId: string) {
    const file = await this.prisma.file.findUnique({
      where: { id: fileId },
      include: { versions: true },
    });
    if (!file) throw new NotFoundException('File not found');
    if (file.ownerId !== userId) {
      throw new ForbiddenException('Only the file owner can permanently delete this file');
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

    await this.audit.log({
      userId,
      action: 'FILE_PERMANENTLY_DELETED',
      targetType: 'FILE',
      targetId: file.id,
      targetName: file.name,
    });

    return { deleted: true };
  }

  async bulkAction(userId: string, dto: BulkFileActionDto) {
    let processed = 0;
    for (const fileId of dto.fileIds) {
      if (dto.action === 'trash') await this.trashFile(userId, fileId);
      else if (dto.action === 'restore') await this.restoreFile(userId, fileId);
      else if (dto.action === 'delete') await this.permanentDeleteFile(userId, fileId);
      else if (dto.action === 'move') await this.updateFile(userId, fileId, { folderId: dto.targetFolderId ?? null });
      else if (dto.action === 'star') await this.updateFile(userId, fileId, { isStarred: true });
      else if (dto.action === 'unstar') await this.updateFile(userId, fileId, { isStarred: false });
      processed++;
    }
    return { action: dto.action, processed };
  }

  async addComment(userId: string, fileId: string, dto: AddCommentDto) {
    await this.assertFileAccess(userId, fileId, ResourceRole.VIEWER);
    return this.prisma.fileComment.create({
      data: {
        fileId,
        userId,
        content: dto.content.trim(),
      },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
  }

  async deleteComment(userId: string, fileId: string, commentId: string) {
    const comment = await this.prisma.fileComment.findUnique({ where: { id: commentId } });
    if (!comment || comment.fileId !== fileId) throw new NotFoundException('Comment not found');
    if (comment.userId !== userId) throw new ForbiddenException('You can only delete your own comments');
    await this.prisma.fileComment.delete({ where: { id: commentId } });
    return { deleted: true };
  }

  async reportFile(userId: string, fileId: string, dto: ReportFileDto) {
    await this.assertFileAccess(userId, fileId, ResourceRole.VIEWER);
    const updated = await this.prisma.file.update({
      where: { id: fileId },
      data: { isReported: true, reportReason: dto.reason.trim() },
    });
    await this.audit.log({
      userId,
      action: 'FILE_REPORTED',
      targetType: 'FILE',
      targetId: fileId,
      targetName: updated.name,
      metadata: { reason: dto.reason },
    });
    return { reported: true };
  }

  async assertFileAccess(userId: string, fileId: string, minRole: ResourceRole) {
    const file = await this.prisma.file.findUnique({ where: { id: fileId } });
    if (!file) throw new NotFoundException('File not found');
    if (file.ownerId === userId) return file;

    const rank = { VIEWER: 1, EDITOR: 2, OWNER: 3 };
    const perm = await this.prisma.filePermission.findUnique({
      where: { fileId_userId: { fileId, userId } },
    });

    if (perm && rank[perm.role] >= rank[minRole]) {
      return file;
    }

    if (file.folderId) {
      const folderPerm = await this.prisma.folderPermission.findUnique({
        where: { folderId_userId: { folderId: file.folderId, userId } },
      });
      if (folderPerm && rank[folderPerm.role] >= rank[minRole]) {
        return file;
      }
    }

    throw new ForbiddenException('You do not have permission to access this file');
  }

  private async assertAndReserveQuota(userId: string, bytesToAdd: bigint) {
    await this.prisma.$transaction(async (tx) => {
      const quota = await tx.storageQuota.findUnique({ where: { userId } });
      if (!quota) {
        throw new BadRequestException('Storage quota record not found');
      }
      const nextUsed = quota.usedBytes + bytesToAdd;
      if (nextUsed > quota.limitBytes) {
        throw new PayloadTooLargeException(
          `Storage quota exceeded. Available: ${(quota.limitBytes - quota.usedBytes).toString()} bytes`,
        );
      }
      await tx.storageQuota.update({
        where: { userId },
        data: { usedBytes: nextUsed },
      });

      const pct = Number((nextUsed * BigInt(100)) / quota.limitBytes);
      if (pct >= quota.warningThresholdPct) {
        await this.audit.notify(
          userId,
          'QUOTA_WARNING',
          'Storage quota warning',
          `You have used ${pct}% of your allocated cloud storage.`,
        );
      }
    });
  }

  private async releaseQuota(userId: string, bytesToFree: bigint) {
    await this.prisma.$transaction(async (tx) => {
      const quota = await tx.storageQuota.findUnique({ where: { userId } });
      if (!quota) return;
      const nextUsed = quota.usedBytes > bytesToFree ? quota.usedBytes - bytesToFree : BigInt(0);
      await tx.storageQuota.update({
        where: { userId },
        data: { usedBytes: nextUsed },
      });
    });
  }
}
