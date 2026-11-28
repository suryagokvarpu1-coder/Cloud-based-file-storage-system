import { Global, Injectable, Logger, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ScanStatus } from '@prisma/client';
import { Queue, Worker } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';

export interface ScanFilePayload {
  fileId: string;
  userId: string;
  fileName: string;
  bufferBase64?: string;
}

const EICAR_SIGNATURE = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

@Injectable()
export class JobQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobQueueService.name);
  private queue: Queue | null = null;
  private worker: Worker | null = null;
  private useRedis = false;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async onModuleInit() {
    const redisUrl = this.config.get<string>('REDIS_URL');
    if (redisUrl && redisUrl.trim().length > 0) {
      try {
        const connection = { url: redisUrl };
        this.queue = new Queue('cedarvault-jobs', { connection });
        this.worker = new Worker(
          'cedarvault-jobs',
          async (job) => {
            if (job.name === 'scan-file') {
              await this.processFileScan(job.data as ScanFilePayload);
            } else if (job.name === 'recalc-quota') {
              await this.recalculateUserQuota(job.data.userId);
            }
          },
          { connection },
        );
        this.useRedis = true;
        this.logger.log('BullMQ background job worker initialized with Redis');
      } catch (err) {
        this.logger.warn('Redis unavailable, falling back to in-process async job runner');
        this.useRedis = false;
      }
    } else {
      this.logger.log('In-process async background job runner initialized (no REDIS_URL set)');
    }
  }

  async onModuleDestroy() {
    if (this.worker) await this.worker.close();
    if (this.queue) await this.queue.close();
  }

  async enqueueFileScan(payload: ScanFilePayload) {
    if (this.useRedis && this.queue) {
      await this.queue.add('scan-file', payload, { attempts: 3, backoff: { type: 'exponential', delay: 1000 } });
      return;
    }
    // In-process async execution
    setImmediate(() => {
      this.processFileScan(payload).catch((err) =>
        this.logger.error(`Background scan failed for ${payload.fileId}`, err),
      );
    });
  }

  async enqueueQuotaRecalculation(userId: string) {
    if (this.useRedis && this.queue) {
      await this.queue.add('recalc-quota', { userId });
      return;
    }
    setImmediate(() => {
      this.recalculateUserQuota(userId).catch((err) =>
        this.logger.error(`Quota recalc failed for ${userId}`, err),
      );
    });
  }

  async processFileScan(payload: ScanFilePayload) {
    let status: ScanStatus = ScanStatus.CLEAN;
    let report = 'No threats detected';

    if (payload.bufferBase64) {
      const buf = Buffer.from(payload.bufferBase64, 'base64');
      const textSample = buf.subarray(0, 4096).toString('utf8');

      // Check EICAR test signature
      if (textSample.includes(EICAR_SIGNATURE)) {
        status = ScanStatus.FLAGGED;
        report = 'Malware signature detected: EICAR-Test-File';
      } else if (buf.length >= 2 && buf[0] === 0x4d && buf[1] === 0x5a) {
        // MZ header (Windows PE executable disguised under another extension)
        status = ScanStatus.FLAGGED;
        report = 'Executable binary header (PE/MZ) detected';
      } else if (buf.length >= 4 && buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) {
        // ELF binary header
        status = ScanStatus.FLAGGED;
        report = 'Executable binary header (ELF) detected';
      }
    }

    const existing = await this.prisma.file.findUnique({ where: { id: payload.fileId } });
    if (!existing) return;

    await this.prisma.file.update({
      where: { id: payload.fileId },
      data: {
        scanStatus: status,
        scanReport: report,
        isReported: status === ScanStatus.FLAGGED ? true : existing.isReported,
        reportReason: status === ScanStatus.FLAGGED ? report : existing.reportReason,
      },
    });

    if (status === ScanStatus.FLAGGED) {
      await this.audit.notify(
        payload.userId,
        'SECURITY_ALERT',
        'File flagged by security scanner',
        `"${payload.fileName}" was flagged: ${report}`,
        { fileId: payload.fileId },
      );
      await this.audit.log({
        userId: payload.userId,
        action: 'FILE_SCAN_FLAGGED',
        targetType: 'FILE',
        targetId: payload.fileId,
        targetName: payload.fileName,
        metadata: { report },
      });
    }
  }

  async recalculateUserQuota(userId: string) {
    const agg = await this.prisma.file.aggregate({
      where: { ownerId: userId },
      _sum: { sizeBytes: true },
    });
    const usedBytes = agg._sum.sizeBytes ?? BigInt(0);
    await this.prisma.storageQuota.updateMany({
      where: { userId },
      data: { usedBytes },
    });
  }
}

@Global()
@Module({
  providers: [JobQueueService],
  exports: [JobQueueService],
})
export class JobsModule {}
