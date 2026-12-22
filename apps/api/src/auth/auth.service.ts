import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { RoleName, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { AuditService } from '../audit/audit.module';
import { FirebaseAdminService } from '../firebase/firebase.module';
import { PrismaService } from '../prisma/prisma.service';
import {
  FirebaseAuthDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
} from './dto/auth.dto';

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
}

export function parseDurationMs(value: string | undefined, fallbackMs: number): number {
  if (!value) return fallbackMs;
  const match = value.trim().match(/^(\d+)\s*(s|m|h|d)$/i);
  if (!match) return fallbackMs;
  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * (multipliers[unit] || 1000);
}

@Injectable()
export class AuthService {
  private readonly accessSecret: string;
  private readonly refreshSecret: string;
  private readonly accessTtl: string;
  private readonly refreshTtl: string;
  private readonly refreshTtlMs: number;
  private readonly bcryptRounds: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
    private readonly firebaseAdmin: FirebaseAdminService,
  ) {
    this.accessSecret = this.config.getOrThrow<string>('JWT_ACCESS_SECRET');
    this.refreshSecret = this.config.getOrThrow<string>('JWT_REFRESH_SECRET');
    this.accessTtl = this.config.get<string>('JWT_ACCESS_EXPIRES_IN') || '15m';
    this.refreshTtl = this.config.get<string>('JWT_REFRESH_EXPIRES_IN') || '7d';
    this.refreshTtlMs = parseDurationMs(this.refreshTtl, 7 * 24 * 60 * 60 * 1000);
    const configuredRounds = Number(this.config.get('BCRYPT_ROUNDS')) || 12;
    this.bcryptRounds = Math.min(14, Math.max(10, configuredRounds));
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  async register(dto: RegisterDto, meta: RequestMeta) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const standardRole = await this.prisma.role.findUnique({
      where: { name: RoleName.STANDARD_USER },
    });
    if (!standardRole) {
      throw new BadRequestException('Default role not configured; run database seed');
    }

    const passwordHash = await bcrypt.hash(dto.password, this.bcryptRounds);
    const verifyToken = crypto.randomBytes(32).toString('hex');
    const defaultQuota = BigInt(this.config.get<string>('DEFAULT_STORAGE_QUOTA_BYTES') || '5368709120');

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: normalizedEmail,
          name: dto.name.trim(),
          passwordHash,
          emailVerifyToken: verifyToken,
          emailVerified: false,
          status: UserStatus.ACTIVE,
          roleId: standardRole.id,
          quota: {
            create: {
              limitBytes: defaultQuota,
              usedBytes: BigInt(0),
              warningThresholdPct: 85,
            },
          },
        },
        include: { role: true, quota: true },
      });

      await tx.folder.create({
        data: {
          name: 'Documents',
          ownerId: created.id,
          path: '/Documents',
        },
      });

      return created;
    });

    await this.audit.log({
      userId: user.id,
      action: 'USER_REGISTERED',
      targetType: 'USER',
      targetId: user.id,
      targetName: user.email,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });

    const tokens = await this.issueSessionTokens(user.id, user.email, user.role.name, meta);

    return {
      user: this.sanitizeUser(user),
      ...tokens,
      // Returned in non-production for verification flow testing without SMTP
      ...(process.env.NODE_ENV !== 'production' ? { emailVerifyToken: verifyToken } : {}),
    };
  }

  async login(dto: LoginDto, meta: RequestMeta) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { role: true, quota: true },
    });

    if (!user || user.deletedAt) {
      await this.audit.log({
        action: 'LOGIN_FAILED',
        targetName: normalizedEmail,
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
        metadata: { reason: 'unknown_email' },
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ForbiddenException('Account temporarily locked due to multiple failed login attempts. Try again later.');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException(`Account is ${user.status.toLowerCase()}. Please contact support.`);
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      const attempts = user.failedLoginAttempts + 1;
      const lockedUntil = attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: attempts, lockedUntil },
      });
      await this.audit.log({
        userId: user.id,
        action: 'LOGIN_FAILED',
        targetType: 'USER',
        targetId: user.id,
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
        metadata: { attempts },
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    await this.audit.log({
      userId: user.id,
      action: 'USER_LOGIN',
      targetType: 'USER',
      targetId: user.id,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });

    const tokens = await this.issueSessionTokens(user.id, user.email, user.role.name, meta);

    return {
      user: this.sanitizeUser(user),
      ...tokens,
    };
  }

  async refresh(refreshToken: string, meta: RequestMeta) {
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token is required');
    }

    let payload: { sub: string; sid: string };
    try {
      payload = await this.jwt.verifyAsync(refreshToken, { secret: this.refreshSecret });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const session = await this.prisma.userSession.findUnique({
      where: { id: payload.sid },
      include: { user: { include: { role: true, quota: true } } },
    });

    if (!session || session.userId !== payload.sub) {
      throw new UnauthorizedException('Session not found');
    }

    const incomingHash = this.hashToken(refreshToken);

    // Refresh token reuse detection
    if (session.revokedAt || session.refreshTokenHash !== incomingHash) {
      await this.prisma.userSession.updateMany({
        where: { userId: session.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.log({
        userId: session.userId,
        action: 'REFRESH_TOKEN_REUSE_DETECTED',
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
      });
      throw new UnauthorizedException('Refresh token has been revoked or reused');
    }

    if (session.expiresAt < new Date()) {
      throw new UnauthorizedException('Session expired');
    }

    if (session.user.status !== UserStatus.ACTIVE || session.user.deletedAt) {
      throw new ForbiddenException('Account is inactive');
    }

    const newRefreshToken = await this.jwt.signAsync(
      { sub: session.user.id, sid: session.id, jti: crypto.randomUUID() },
      { secret: this.refreshSecret, expiresIn: this.refreshTtl as any },
    );

    const newAccessToken = await this.jwt.signAsync(
      {
        sub: session.user.id,
        email: session.user.email,
        role: session.user.role.name,
        sid: session.id,
      },
      { secret: this.accessSecret, expiresIn: this.accessTtl as any },
    );

    await this.prisma.userSession.update({
      where: { id: session.id },
      data: {
        refreshTokenHash: this.hashToken(newRefreshToken),
        expiresAt: new Date(Date.now() + this.refreshTtlMs),
        ipAddress: meta.ip ?? session.ipAddress,
        userAgent: meta.userAgent ?? session.userAgent,
      },
    });

    return {
      user: this.sanitizeUser(session.user),
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    };
  }

  async logout(sessionId: string, userId: string, meta: RequestMeta) {
    await this.prisma.userSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await this.audit.log({
      userId,
      action: 'USER_LOGOUT',
      targetType: 'SESSION',
      targetId: sessionId,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });

    return { loggedOut: true };
  }

  async verifyEmail(token: string) {
    const user = await this.prisma.user.findFirst({
      where: { emailVerifyToken: token },
    });
    if (!user) {
      throw new BadRequestException('Invalid or expired verification token');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: true, emailVerifyToken: null },
    });

    await this.audit.log({
      userId: user.id,
      action: 'EMAIL_VERIFIED',
      targetType: 'USER',
      targetId: user.id,
    });

    return { verified: true };
  }

  async forgotPassword(dto: ForgotPasswordDto, meta: RequestMeta) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });

    // Always return success message to prevent email enumeration
    if (!user || user.deletedAt) {
      return { message: 'If an account exists for this email, password reset instructions have been issued.' };
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const hashed = this.hashToken(rawToken);
    const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordResetToken: hashed, passwordResetExpires: expires },
    });

    await this.audit.log({
      userId: user.id,
      action: 'PASSWORD_RESET_REQUESTED',
      targetType: 'USER',
      targetId: user.id,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });

    return {
      message: 'If an account exists for this email, password reset instructions have been issued.',
      ...(process.env.NODE_ENV !== 'production' ? { resetToken: rawToken } : {}),
    };
  }

  async resetPassword(dto: ResetPasswordDto, meta: RequestMeta) {
    const hashed = this.hashToken(dto.token);
    const user = await this.prisma.user.findFirst({
      where: {
        passwordResetToken: hashed,
        passwordResetExpires: { gt: new Date() },
      },
    });

    if (!user) {
      throw new BadRequestException('Invalid or expired password reset token');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, this.bcryptRounds);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          passwordResetToken: null,
          passwordResetExpires: null,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      }),
      // Revoke all active sessions on password reset
      this.prisma.userSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await this.audit.log({
      userId: user.id,
      action: 'PASSWORD_RESET_COMPLETED',
      targetType: 'USER',
      targetId: user.id,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });

    return { reset: true };
  }

  async loginWithFirebase(dto: FirebaseAuthDto, meta: RequestMeta) {
    const decoded = await this.firebaseAdmin.verifyIdToken(dto.idToken);
    if (!decoded.email) {
      throw new BadRequestException('Firebase account does not include an email address');
    }
    const normalizedEmail = decoded.email.trim().toLowerCase();

    let user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { role: true, quota: true },
    });

    if (!user) {
      const standardRole = await this.prisma.role.findUnique({
        where: { name: RoleName.STANDARD_USER },
      });
      if (!standardRole) {
        throw new BadRequestException('Default role not configured; run database seed');
      }

      const randomPasswordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), this.bcryptRounds);
      const defaultQuota = BigInt(this.config.get<string>('DEFAULT_STORAGE_QUOTA_BYTES') || '5368709120');

      user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email: normalizedEmail,
            name: decoded.name?.trim() || normalizedEmail.split('@')[0],
            passwordHash: randomPasswordHash,
            emailVerified: Boolean(decoded.email_verified),
            status: UserStatus.ACTIVE,
            roleId: standardRole.id,
            quota: {
              create: {
                limitBytes: defaultQuota,
                usedBytes: BigInt(0),
                warningThresholdPct: 85,
              },
            },
          },
          include: { role: true, quota: true },
        });

        await tx.folder.create({
          data: {
            name: 'Documents',
            ownerId: created.id,
            path: '/Documents',
          },
        });

        return created;
      });
    }

    if (user.deletedAt || user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException(`Account is ${user.status.toLowerCase()}`);
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date(), emailVerified: user.emailVerified || Boolean(decoded.email_verified) },
    });

    await this.audit.log({
      userId: user.id,
      action: 'USER_LOGIN_FIREBASE',
      targetType: 'USER',
      targetId: user.id,
      targetName: user.email,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });

    const tokens = await this.issueSessionTokens(user.id, user.email, user.role.name, meta);
    return {
      user: this.sanitizeUser(user),
      ...tokens,
    };
  }

  private async issueSessionTokens(
    userId: string,
    email: string,
    role: RoleName,
    meta: RequestMeta,
  ) {
    const sessionId = crypto.randomUUID();
    const refreshToken = await this.jwt.signAsync(
      { sub: userId, sid: sessionId, jti: crypto.randomUUID() },
      { secret: this.refreshSecret, expiresIn: this.refreshTtl as any },
    );
    const accessToken = await this.jwt.signAsync(
      { sub: userId, email, role, sid: sessionId },
      { secret: this.accessSecret, expiresIn: this.accessTtl as any },
    );

    await this.prisma.userSession.create({
      data: {
        id: sessionId,
        userId,
        refreshTokenHash: this.hashToken(refreshToken),
        ipAddress: meta.ip ?? null,
        userAgent: meta.userAgent ?? null,
        expiresAt: new Date(Date.now() + this.refreshTtlMs),
      },
    });

    return { accessToken, refreshToken };
  }

  sanitizeUser(user: any) {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarKey: user.avatarKey,
      emailVerified: user.emailVerified,
      status: user.status,
      role: user.role?.name ?? user.role,
      quota: user.quota
        ? {
            limitBytes: user.quota.limitBytes.toString(),
            usedBytes: user.quota.usedBytes.toString(),
            warningThresholdPct: user.quota.warningThresholdPct,
          }
        : null,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
    };
  }
}
