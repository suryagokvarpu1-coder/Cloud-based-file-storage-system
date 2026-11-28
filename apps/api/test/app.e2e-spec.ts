import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as cookieParser from 'cookie-parser';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as request from 'supertest';
import { seedDatabase } from '../prisma/seed';
import { AppModule } from '../src/app.module';
import { EmbeddedPgHandle, startEmbeddedPostgres } from '../src/prisma/embedded-pg';
import { PrismaService } from '../src/prisma/prisma.service';

describe('CedarVault API (e2e)', () => {
  jest.setTimeout(30000);
  let app: INestApplication;
  let embeddedPg: EmbeddedPgHandle;
  let tempStorageDir: string;
  let userToken: string;
  let userRefreshToken: string;
  let adminToken: string;
  let secondUserToken: string;
  let uploadedFileId: string;
  let shareToken: string;

  beforeAll(async () => {
    tempStorageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cedarvault-e2e-'));
    process.env.STORAGE_DRIVER = 'local';
    process.env.LOCAL_STORAGE_PATH = tempStorageDir;
    process.env.JWT_ACCESS_SECRET = 'e2e-access-secret-key-min-32-chars!!';
    process.env.JWT_REFRESH_SECRET = 'e2e-refresh-secret-key-min-32-chars!';
    process.env.SIGNED_URL_SECRET = 'e2e-signed-url-secret-key-123456';
    process.env.DEFAULT_STORAGE_QUOTA_BYTES = String(50 * 1024 * 1024);

    embeddedPg = await startEmbeddedPostgres({
      dataDir: ':memory:',
      port: 54339,
      pushSchema: true,
    });

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();

    const prisma = app.get(PrismaService);
    await seedDatabase(prisma);
  }, 60000);

  afterAll(async () => {
    if (app) await app.close();
    if (embeddedPg) await embeddedPg.stop();
    fs.rmSync(tempStorageDir, { recursive: true, force: true });
  });

  it('GET /api/v1/health returns healthy status', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
  });

  it('registers, verifies email, logs in, and rotates refresh tokens', async () => {
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: 'alice@cedarvault.io', name: 'Alice', password: 'Password!2026' })
      .expect(201);

    expect(reg.body.data.accessToken).toBeDefined();
    expect(reg.body.data.emailVerifyToken).toBeDefined();
    userToken = reg.body.data.accessToken;
    userRefreshToken = reg.body.data.refreshToken;

    await request(app.getHttpServer())
      .post('/api/v1/auth/verify-email')
      .send({ token: reg.body.data.emailVerifyToken })
      .expect(200);

    // Refresh token rotation
    const refreshed = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: userRefreshToken })
      .expect(200);
    expect(refreshed.body.data.accessToken).toBeDefined();
    expect(refreshed.body.data.refreshToken).not.toBe(userRefreshToken);
    userToken = refreshed.body.data.accessToken;

    // Register second user for IDOR tests
    const reg2 = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: 'bob@cedarvault.io', name: 'Bob', password: 'Password!2026' })
      .expect(201);
    secondUserToken = reg2.body.data.accessToken;
  });

  it('creates folders, uploads files, downloads via signed URL, and blocks IDOR access', async () => {
    const folderRes = await request(app.getHttpServer())
      .post('/api/v1/folders')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ name: 'Finance' })
      .expect(201);
    const folderId = folderRes.body.data.id;

    const uploadRes = await request(app.getHttpServer())
      .post('/api/v1/files/upload')
      .set('Authorization', `Bearer ${userToken}`)
      .field('folderId', folderId)
      .attach('files', Buffer.from('Quarterly ledger data'), 'ledger.txt')
      .expect(201);

    uploadedFileId = uploadRes.body.data[0].id;
    expect(uploadRes.body.data[0].name).toBe('ledger.txt');

    // IDOR protection: Bob cannot access Alice's private file
    await request(app.getHttpServer())
      .get(`/api/v1/files/${uploadedFileId}`)
      .set('Authorization', `Bearer ${secondUserToken}`)
      .expect(403);

    // Signed download URL works
    const dlRes = await request(app.getHttpServer())
      .get(`/api/v1/files/${uploadedFileId}/download`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);
    expect(dlRes.body.data.url).toContain('/api/v1/storage/signed');
  });

  it('completes a resumable multipart upload flow', async () => {
    const initRes = await request(app.getHttpServer())
      .post('/api/v1/files/uploads/init')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        fileName: 'multi.txt',
        mimeType: 'text/plain',
        totalSizeBytes: 12,
        chunkSizeBytes: 65536,
        idempotencyKey: 'e2e-idem-1',
      })
      .expect(201);

    const sessionId = initRes.body.data.id;
    await request(app.getHttpServer())
      .put(`/api/v1/files/uploads/${sessionId}/chunk/1`)
      .set('Authorization', `Bearer ${userToken}`)
      .attach('chunk', Buffer.from('Hello Cedar!'), 'chunk1')
      .expect(200);

    const completeRes = await request(app.getHttpServer())
      .post(`/api/v1/files/uploads/${sessionId}/complete`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(201);
    expect(completeRes.body.data.name).toBe('multi.txt');
  });

  it('creates password-protected share links, enforces password, and supports revocation', async () => {
    const shareRes = await request(app.getHttpServer())
      .post('/api/v1/shares/links')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        fileId: uploadedFileId,
        permission: 'DOWNLOAD',
        password: 'shareSecret99',
      })
      .expect(201);
    shareToken = shareRes.body.data.token;
    const linkId = shareRes.body.data.id;

    // Missing password rejected
    await request(app.getHttpServer())
      .post(`/api/v1/shares/public/${shareToken}/access`)
      .send({ disposition: 'attachment' })
      .expect(401);

    // Valid password succeeds
    const accessRes = await request(app.getHttpServer())
      .post(`/api/v1/shares/public/${shareToken}/access`)
      .send({ password: 'shareSecret99', disposition: 'attachment' })
      .expect(201);
    expect(accessRes.body.data.signedUrl).toBeDefined();

    // Revoke link
    await request(app.getHttpServer())
      .delete(`/api/v1/shares/links/${linkId}`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/shares/public/${shareToken}`)
      .expect(410);
  });

  it('enforces RBAC on admin routes and allows admin overview', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(403);

    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@cedarvault.io', password: 'CedarAdmin!2026' })
      .expect(200);
    adminToken = adminLogin.body.data.accessToken;

    const overview = await request(app.getHttpServer())
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(overview.body.data.users.total).toBeGreaterThanOrEqual(4);
  });
});
