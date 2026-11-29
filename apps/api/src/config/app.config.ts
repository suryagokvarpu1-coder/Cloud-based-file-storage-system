/**
 * app.config.ts
 * -------------
 * Centralized, strongly-typed configuration module for CedarVault API.
 *
 * All environment access is funnelled through these typed factory functions.
 * No module or service may call `process.env.*` directly — always inject
 * ConfigService and use the typed getters below (or use registerAs tokens).
 *
 * Usage:
 *   // app.module.ts
 *   ConfigModule.forRoot({ load: [appConfig, jwtConfig, storageConfig, ...] })
 *
 *   // any service
 *   constructor(private config: ConfigService) {}
 *   const val = this.config.get<AppConfig>('app');
 */

import { registerAs } from '@nestjs/config';

// ─── Typed interfaces ─────────────────────────────────────────────────────────

export interface AppConfig {
  nodeEnv: string;
  port: number;
  apiUrl: string;
  frontendUrl: string;
  corsOrigins: string[];
  swaggerEnabled: boolean;
  logLevel: string;
  bcryptRounds: number;
  sentryDsn?: string;
}

export interface DatabaseConfig {
  url: string;
  useEmbeddedPg: boolean;
}

export interface JwtConfig {
  accessSecret: string;
  refreshSecret: string;
  accessExpiresIn: string;
  refreshExpiresIn: string;
  signedUrlSecret: string;
  signedUrlTtlSeconds: number;
}

export interface StorageConfig {
  driver: 'local' | 's3' | 'r2' | 'firebase';
  localDir: string;
  encryptionKey: string;
  // S3 / R2
  awsAccessKeyId?: string;
  awsSecretAccessKey?: string;
  awsRegion: string;
  awsS3Bucket?: string;
  awsS3Endpoint?: string;
  awsS3ForcePathStyle: boolean;
}

export interface FirebaseConfig {
  projectId?: string;
  clientEmail?: string;
  privateKey?: string;
  storageBucket?: string;
}

export interface MailConfig {
  host?: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
  from: string;
}

export interface ThrottleConfig {
  ttlSeconds: number;
  limit: number;
}

export interface FileLimitsConfig {
  maxFileSizeBytes: number;
  multipartPartSizeBytes: number;
  maxFilesPerRequest: number;
  defaultStorageQuotaBytes: number;
}

export interface QueueConfig {
  redisUrl?: string;
  concurrency: number;
}

// ─── Registered config namespaces ─────────────────────────────────────────────

export const appConfig = registerAs(
  'app',
  (): AppConfig => ({
    nodeEnv: process.env.NODE_ENV ?? 'development',
    port: parseInt(process.env.PORT ?? '3001', 10),
    apiUrl: process.env.API_URL ?? 'http://localhost:3001',
    frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:3000',
    corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:3000')
      .split(',')
      .map((o) => o.trim()),
    swaggerEnabled: (process.env.SWAGGER_ENABLED ?? 'true') === 'true',
    logLevel: process.env.LOG_LEVEL ?? 'log',
    bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS ?? '12', 10),
    sentryDsn: process.env.SENTRY_DSN,
  }),
);

export const databaseConfig = registerAs(
  'database',
  (): DatabaseConfig => ({
    url: process.env.DATABASE_URL!,
    useEmbeddedPg: (process.env.USE_EMBEDDED_PG ?? 'false') === 'true',
  }),
);

export const jwtConfig = registerAs(
  'jwt',
  (): JwtConfig => ({
    accessSecret: process.env.JWT_ACCESS_SECRET!,
    refreshSecret: process.env.JWT_REFRESH_SECRET!,
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? '30d',
    signedUrlSecret: process.env.SIGNED_URL_SECRET!,
    signedUrlTtlSeconds: parseInt(process.env.SIGNED_URL_TTL_SECONDS ?? '900', 10),
  }),
);

export const storageConfig = registerAs(
  'storage',
  (): StorageConfig => ({
    driver: (process.env.STORAGE_DRIVER ?? 'local') as StorageConfig['driver'],
    localDir: process.env.STORAGE_LOCAL_DIR ?? './uploads',
    encryptionKey: process.env.STORAGE_ENCRYPTION_KEY!,
    awsAccessKeyId: process.env.AWS_ACCESS_KEY_ID,
    awsSecretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    awsRegion: process.env.AWS_REGION ?? 'us-east-1',
    awsS3Bucket: process.env.AWS_S3_BUCKET,
    awsS3Endpoint: process.env.AWS_S3_ENDPOINT,
    awsS3ForcePathStyle: (process.env.AWS_S3_FORCE_PATH_STYLE ?? 'false') === 'true',
  }),
);

export const mailConfig = registerAs(
  'mail',
  (): MailConfig => ({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT ?? '587', 10),
    secure: (process.env.SMTP_SECURE ?? 'false') === 'true',
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.EMAIL_FROM ?? 'noreply@cedarvault.local',
  }),
);

export const throttleConfig = registerAs(
  'throttle',
  (): ThrottleConfig => ({
    ttlSeconds: parseInt(process.env.THROTTLE_TTL_SECONDS ?? '60', 10),
    limit: parseInt(process.env.THROTTLE_LIMIT ?? '120', 10),
  }),
);

export const fileLimitsConfig = registerAs(
  'fileLimits',
  (): FileLimitsConfig => ({
    maxFileSizeBytes: parseInt(process.env.MAX_FILE_SIZE_BYTES ?? '5368709120', 10),
    multipartPartSizeBytes: parseInt(process.env.MULTIPART_PART_SIZE_BYTES ?? '10485760', 10),
    maxFilesPerRequest: parseInt(process.env.MAX_FILES_PER_REQUEST ?? '50', 10),
    defaultStorageQuotaBytes: parseInt(
      process.env.DEFAULT_STORAGE_QUOTA_BYTES ?? '10737418240',
      10,
    ),
  }),
);

export const queueConfig = registerAs(
  'queue',
  (): QueueConfig => ({
    redisUrl: process.env.REDIS_URL,
    concurrency: parseInt(process.env.QUEUE_CONCURRENCY ?? '5', 10),
  }),
);

export const firebaseConfig = registerAs(
  'firebase',
  (): FirebaseConfig => ({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY,
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
  }),
);
