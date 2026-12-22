import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as compression from 'compression';
import * as cookieParser from 'cookie-parser';
import helmet from 'helmet';
import * as fs from 'fs';
import * as path from 'path';
import { AppModule } from './app.module';
import { startEmbeddedPostgres } from './prisma/embedded-pg';
import { PrismaService } from './prisma/prisma.service';
import { seedDatabase } from '../prisma/seed';

function preloadRootEnv() {
  for (const candidate of [path.resolve(process.cwd(), '.env'), path.resolve(process.cwd(), '../../.env')]) {
    if (fs.existsSync(candidate)) {
      const lines = fs.readFileSync(candidate, 'utf8').split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eq = trimmed.indexOf('=');
        if (eq > 0) {
          const key = trimmed.slice(0, eq).trim();
          const val = trimmed.slice(eq + 1).trim();
          if (!(key in process.env)) process.env[key] = val;
        }
      }
      break;
    }
  }
}

async function bootstrap() {
  preloadRootEnv();
  const logger = new Logger('Bootstrap');
  const isProd = process.env.NODE_ENV === 'production';

  let embeddedPg: { url: string; stop: () => Promise<void> } | null = null;
  if (process.env.USE_EMBEDDED_PG === 'true') {
    if (isProd) {
      throw new Error('USE_EMBEDDED_PG cannot be enabled in production');
    }
    embeddedPg = await startEmbeddedPostgres({ dataDir: ':memory:', port: 54329, pushSchema: true });
  }

  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  if (embeddedPg) {
    const prisma = app.get(PrismaService);
    const roleCount = await prisma.role.count();
    if (roleCount === 0) {
      await seedDatabase(prisma);
      logger.log('Seeded embedded PostgreSQL with default roles and demo accounts');
    }
  }

  app.setGlobalPrefix('api/v1');

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(compression());

  const cookieSecret = process.env.COOKIE_SECRET || process.env.JWT_REFRESH_SECRET;
  if (!cookieSecret) {
    throw new Error('COOKIE_SECRET or JWT_REFRESH_SECRET must be set');
  }
  app.use(cookieParser(cookieSecret));

  const corsRaw = [process.env.CORS_ORIGINS, process.env.FRONTEND_URL || 'http://localhost:3000']
    .filter(Boolean)
    .join(',');
  const allowedOrigins = Array.from(
    new Set(
      corsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  );
  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Idempotency-Key', 'bypass-tunnel-reminder'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Only expose Swagger docs when explicitly enabled (and never implicitly in production)
  const swaggerEnabled =
    process.env.SWAGGER_ENABLED === 'true' || (!isProd && process.env.SWAGGER_ENABLED !== 'false');
  if (swaggerEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('CedarVault Cloud Storage API')
      .setDescription('Production REST API for CedarVault secure cloud file storage, sharing, analytics, and administration')
      .setVersion('1.0.0')
      .addBearerAuth()
      .build();
    const doc = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, doc);
    logger.log('Swagger documentation enabled at /api/docs');
  }

  const port = Number(process.env.API_PORT || process.env.PORT) || 4000;
  await app.listen(port);
  logger.log(`CedarVault API listening on http://localhost:${port}/api/v1`);

  const shutdown = async () => {
    await app.close();
    if (embeddedPg) await embeddedPg.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap();
