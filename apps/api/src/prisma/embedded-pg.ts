import { Logger } from '@nestjs/common';
import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

export interface EmbeddedPgHandle {
  url: string;
  stop: () => Promise<void>;
}

/**
 * Starts an in-process PostgreSQL server using PGlite + PGLiteSocketServer
 * when USE_EMBEDDED_PG=true (useful for zero-dependency local dev & tests).
 */
export async function startEmbeddedPostgres(options?: {
  dataDir?: string;
  port?: number;
  pushSchema?: boolean;
}): Promise<EmbeddedPgHandle> {
  const logger = new Logger('EmbeddedPostgres');
  const { PGlite } = await import('@electric-sql/pglite');
  const { PGLiteSocketServer } = await import('@electric-sql/pglite-socket');

  const dataDir = options?.dataDir;
  if (dataDir && dataDir !== ':memory:') {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const db = dataDir && dataDir !== ':memory:' ? new PGlite(dataDir) : new PGlite();
  await db.waitReady;

  if (options?.pushSchema !== false) {
    const tableCheck = await db.query<{ exists: boolean }>(
      `SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'Role') AS exists;`,
    );
    if (!tableCheck.rows[0]?.exists) {
      const candidates = [
        process.cwd(),
        path.resolve(__dirname, '..', '..'),
        path.resolve(__dirname, '..', '..', '..'),
      ];
      const apiRoot = candidates.find((dir) => fs.existsSync(path.join(dir, 'prisma', 'schema.prisma'))) ?? process.cwd();
      const sql = execSync(
        'npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script',
        { cwd: apiRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
      );
      await db.exec(sql);
      logger.log('Applied Prisma PostgreSQL schema to embedded PGlite instance');
    }
  }

  const port = options?.port ?? 54329;
  const server = new PGLiteSocketServer({
    db,
    host: '127.0.0.1',
    port,
  });

  await server.start();
  const url = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable&connection_limit=1`;
  process.env.DATABASE_URL = url;
  logger.log(`Embedded PostgreSQL socket listening on 127.0.0.1:${port}`);

  return {
    url,
    stop: async () => {
      await server.stop();
      await db.close();
    },
  };
}
