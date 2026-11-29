/**
 * env.validation.ts
 * -----------------
 * Joi schema that validates all required environment variables at application
 * startup.  Any missing or malformed variable causes the process to exit with
 * a clear, human-readable error message — no silent runtime surprises.
 *
 * Usage: passed as `validationSchema` to ConfigModule.forRoot()
 */

import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  // ─── Application ────────────────────────────────────────────────────────────
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  PORT: Joi.number().integer().min(1).max(65535).default(3001),
  API_URL: Joi.string().uri().default('http://localhost:3001'),
  FRONTEND_URL: Joi.string().uri().default('http://localhost:3000'),
  CORS_ORIGINS: Joi.string().default('http://localhost:3000'),

  // ─── Database ───────────────────────────────────────────────────────────────
  DATABASE_URL: Joi.string().required().description('PostgreSQL connection string'),
  USE_EMBEDDED_PG: Joi.boolean().default(false),

  // ─── JWT / Auth ──────────────────────────────────────────────────────────────
  JWT_ACCESS_SECRET: Joi.string().min(32).required().description('Access token signing secret (≥32 chars)'),
  JWT_REFRESH_SECRET: Joi.string().min(32).required().description('Refresh token signing secret (≥32 chars)'),
  JWT_ACCESS_EXPIRES_IN: Joi.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('30d'),

  // ─── Signed URLs ─────────────────────────────────────────────────────────────
  SIGNED_URL_SECRET: Joi.string().min(32).required().description('HMAC secret for signed download URLs'),
  SIGNED_URL_TTL_SECONDS: Joi.number().integer().min(60).default(900),

  // ─── Storage ─────────────────────────────────────────────────────────────────
  STORAGE_DRIVER: Joi.string().valid('local', 's3', 'r2', 'firebase').default('local'),
  STORAGE_LOCAL_DIR: Joi.string().default('./uploads'),
  STORAGE_ENCRYPTION_KEY: Joi.string().length(32).required().description('AES-256 key (exactly 32 ASCII chars)'),

  // ─── Firebase (optional — enables Firebase Auth & Storage) ──────────────────
  FIREBASE_PROJECT_ID: Joi.string().allow('').optional(),
  FIREBASE_CLIENT_EMAIL: Joi.string().allow('').optional(),
  FIREBASE_PRIVATE_KEY: Joi.string().allow('').optional(),
  FIREBASE_STORAGE_BUCKET: Joi.string().allow('').optional(),

  // S3 / R2 — required only when STORAGE_DRIVER is s3 or r2
  AWS_ACCESS_KEY_ID: Joi.when('STORAGE_DRIVER', {
    is: Joi.string().valid('s3', 'r2'),
    then: Joi.string().required(),
    otherwise: Joi.string().optional(),
  }),
  AWS_SECRET_ACCESS_KEY: Joi.when('STORAGE_DRIVER', {
    is: Joi.string().valid('s3', 'r2'),
    then: Joi.string().required(),
    otherwise: Joi.string().optional(),
  }),
  AWS_REGION: Joi.string().default('us-east-1'),
  AWS_S3_BUCKET: Joi.when('STORAGE_DRIVER', {
    is: Joi.string().valid('s3', 'r2'),
    then: Joi.string().required(),
    otherwise: Joi.string().optional(),
  }),
  AWS_S3_ENDPOINT: Joi.string().optional().description('Custom endpoint for R2 / MinIO'),
  AWS_S3_FORCE_PATH_STYLE: Joi.boolean().default(false),

  // ─── Redis / Queue ────────────────────────────────────────────────────────────
  REDIS_URL: Joi.string().allow('').optional().description('Redis connection URL (optional — in-process fallback used if absent)'),
  QUEUE_CONCURRENCY: Joi.number().integer().min(1).default(5),

  // ─── Email / SMTP ─────────────────────────────────────────────────────────────
  SMTP_HOST: Joi.string().allow('').optional(),
  SMTP_PORT: Joi.number().integer().default(587),
  SMTP_SECURE: Joi.boolean().default(false),
  SMTP_USER: Joi.string().allow('').optional(),
  SMTP_PASS: Joi.string().allow('').optional(),
  EMAIL_FROM: Joi.string().allow('').optional().default('noreply@cedarvault.local'),

  // ─── Throttle / Rate Limiting ─────────────────────────────────────────────────
  THROTTLE_TTL_SECONDS: Joi.number().integer().min(1).default(60),
  THROTTLE_LIMIT: Joi.number().integer().min(1).default(120),

  // ─── File Limits ──────────────────────────────────────────────────────────────
  MAX_FILE_SIZE_BYTES: Joi.number().integer().min(1024).default(5368709120), // 5 GB
  MULTIPART_PART_SIZE_BYTES: Joi.number().integer().min(5242880).default(10485760), // 10 MB
  MAX_FILES_PER_REQUEST: Joi.number().integer().min(1).default(50),

  // ─── Storage Quotas ───────────────────────────────────────────────────────────
  DEFAULT_STORAGE_QUOTA_BYTES: Joi.number().integer().min(1048576).default(10737418240), // 10 GB

  // ─── Security ──────────────────────────────────────────────────────────────────
  BCRYPT_ROUNDS: Joi.number().integer().min(10).max(14).default(12),
  SESSION_SECRET: Joi.string().min(32).allow('').optional(),

  // ─── Misc / Optional ──────────────────────────────────────────────────────────
  SWAGGER_ENABLED: Joi.boolean().default(true),
  LOG_LEVEL: Joi.string().valid('error', 'warn', 'log', 'verbose', 'debug').default('log'),
  SENTRY_DSN: Joi.string().uri().allow('').optional(),
})
  // Strip unknown vars rather than throw — allows arbitrary host env vars
  .options({ allowUnknown: true, abortEarly: false });
