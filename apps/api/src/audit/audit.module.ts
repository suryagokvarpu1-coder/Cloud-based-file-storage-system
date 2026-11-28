import { Global, Injectable, Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface AuditLogInput {
  userId?: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  targetName?: string;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, any>;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(input: AuditLogInput) {
    try {
      await this.prisma.activityLog.create({
        data: {
          userId: input.userId ?? null,
          action: input.action,
          targetType: input.targetType ?? null,
          targetId: input.targetId ?? null,
          targetName: input.targetName ?? null,
          ipAddress: input.ipAddress ?? null,
          userAgent: input.userAgent ?? null,
          metadata: input.metadata ?? undefined,
        },
      });
    } catch {
      // Audit failures must not crash primary business flows
    }
  }

  async notify(userId: string, type: string, title: string, message: string, metadata?: Record<string, any>) {
    try {
      await this.prisma.notification.create({
        data: {
          userId,
          type,
          title,
          message,
          metadata: metadata ?? undefined,
        },
      });
    } catch {
      // Notification failures must not crash primary business flows
    }
  }
}

@Global()
@Module({
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
