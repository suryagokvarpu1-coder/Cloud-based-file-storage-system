import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as compression from 'compression';
import * as cookieParser from 'cookie-parser';
import helmet from 'helmet';
import * as path from 'path';
import { AppModule } from './app.module';
import { startEmbeddedPostgres } from './prisma/embedded-pg';
import { PrismaService } from './prisma/prisma.service';
import { seedDatabase } from '../prisma/seed';

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  let embeddedPg: { url: string; stop: () => Promise<void> } | null = null;
  if (process.env.USE_EMBEDDED_PG === 'true') {
    const dataDir = path.resolve(process.cwd(), 'storage', 'pgdata');
    embeddedPg = await startEmbeddedPostgres({ dataDir, port: 54329, pushSchema: true });
  }

  const app = await NestFactory.create(AppModule);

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
  app.use(cookieParser(process.env.COOKIE_SECRET || 'dev-cookie-secret'));

  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
  app.enableCors({
    origin: frontendUrl.split(',').map((s) => s.trim()),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Idempotency-Key'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('CedarVault Cloud Storage API')
    .setDescription('Production REST API for CedarVault secure cloud file storage, sharing, analytics, and administration')
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();
  const doc = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, doc);

  const port = Number(process.env.API_PORT) || 4000;
  await app.listen(port);
  logger.log(`CedarVault API listening on http://localhost:${port}/api/v1`);
  logger.log(`Swagger documentation available at http://localhost:${port}/api/docs`);

  const shutdown = async () => {
    await app.close();
    if (embeddedPg) await embeddedPg.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap();
