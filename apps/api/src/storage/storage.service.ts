import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { BadRequestException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { Readable } from 'stream';

export interface PutObjectResult {
  storageKey: string;
  bucket: string;
  checksumSha256: string;
  encryptionIv: string | null;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly driver: 's3' | 'r2' | 'local' | 'firebase';
  private readonly localRoot: string;
  private readonly bucket: string;
  private readonly signedUrlSecret: string;
  private readonly encryptionKey: Buffer;
  private readonly s3Client: S3Client | null = null;

  constructor(private readonly config: ConfigService) {
    this.driver = (this.config.get<string>('STORAGE_DRIVER') || 'local') as 's3' | 'r2' | 'local' | 'firebase';
    this.localRoot = path.resolve(
      this.config.get<string>('STORAGE_LOCAL_DIR') ||
        this.config.get<string>('LOCAL_STORAGE_PATH') ||
        './storage/objects',
    );
    this.bucket =
      this.driver === 'firebase'
        ? this.config.get<string>('FIREBASE_STORAGE_BUCKET') || ''
        : this.config.get<string>('AWS_S3_BUCKET') ||
          this.config.get<string>('S3_BUCKET') ||
          'cedarvault-objects';
    this.signedUrlSecret = this.config.getOrThrow<string>('SIGNED_URL_SECRET');

    const rawEncKey = this.config.getOrThrow<string>('STORAGE_ENCRYPTION_KEY');
    this.encryptionKey = crypto.createHash('sha256').update(rawEncKey).digest();

    if (this.driver === 's3' || this.driver === 'r2') {
      const endpoint =
        this.config.get<string>('AWS_S3_ENDPOINT') || this.config.get<string>('S3_ENDPOINT');
      const region =
        this.config.get<string>('AWS_REGION') || this.config.get<string>('S3_REGION') || 'us-east-1';
      const accessKeyId =
        this.config.get<string>('AWS_ACCESS_KEY_ID') || this.config.get<string>('S3_ACCESS_KEY_ID') || '';
      const secretAccessKey =
        this.config.get<string>('AWS_SECRET_ACCESS_KEY') ||
        this.config.get<string>('S3_SECRET_ACCESS_KEY') ||
        '';
      const forcePathStyle =
        String(
          this.config.get('AWS_S3_FORCE_PATH_STYLE') ?? this.config.get('S3_FORCE_PATH_STYLE') ?? 'false',
        ) === 'true';

      this.s3Client = new S3Client({
        region,
        endpoint: endpoint || undefined,
        forcePathStyle,
        credentials: { accessKeyId, secretAccessKey },
      });
      this.logger.log(`Initialized ${this.driver.toUpperCase()} object storage driver (bucket: ${this.bucket})`);
    } else if (this.driver === 'firebase') {
      throw new Error(
        'STORAGE_DRIVER=firebase is not yet implemented for object storage operations. Use "local", "s3", or "r2".',
      );
    } else {
      fs.mkdirSync(this.localRoot, { recursive: true });
      fs.mkdirSync(path.join(this.localRoot, '_multipart'), { recursive: true });
      this.logger.log(`Initialized encrypted local object storage driver at ${this.localRoot}`);
    }
  }

  getBucket(): string {
    return this.bucket;
  }

  getDriver(): string {
    return this.driver;
  }

  private resolveSafeLocalPath(storageKey: string): string {
    const normalized = storageKey.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normalized || normalized.includes('..') || normalized.includes('\0')) {
      throw new BadRequestException('Invalid storage key');
    }
    const target = path.resolve(this.localRoot, normalized);
    if (!target.startsWith(this.localRoot + path.sep) && target !== this.localRoot) {
      throw new BadRequestException('Path traversal detected');
    }
    return target;
  }

  async putObject(storageKey: string, buffer: Buffer, mimeType: string): Promise<PutObjectResult> {
    const checksumSha256 = crypto.createHash('sha256').update(buffer).digest('hex');

    if ((this.driver === 's3' || this.driver === 'r2') && this.s3Client) {
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: storageKey,
          Body: buffer,
          ContentType: mimeType,
          ServerSideEncryption: 'AES256',
        }),
      );
      return { storageKey, bucket: this.bucket, checksumSha256, encryptionIv: null };
    }

    // Encrypt at rest using AES-256-GCM
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
    const authTag = cipher.getAuthTag();
    const payload = Buffer.concat([authTag, encrypted]);

    const filePath = this.resolveSafeLocalPath(storageKey);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    await fs.promises.writeFile(filePath, payload);

    return {
      storageKey,
      bucket: this.bucket,
      checksumSha256,
      encryptionIv: iv.toString('hex'),
    };
  }

  async getObjectBuffer(storageKey: string, encryptionIv?: string | null): Promise<Buffer> {
    if ((this.driver === 's3' || this.driver === 'r2') && this.s3Client) {
      const res = await this.s3Client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: storageKey }),
      );
      const chunks: Buffer[] = [];
      for await (const chunk of res.Body as Readable) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      return Buffer.concat(chunks);
    }

    const filePath = this.resolveSafeLocalPath(storageKey);
    if (!fs.existsSync(filePath)) {
      throw new NotFoundException('Stored object not found');
    }
    const raw = await fs.promises.readFile(filePath);
    if (!encryptionIv) {
      return raw;
    }

    const iv = Buffer.from(encryptionIv, 'hex');
    const authTag = raw.subarray(0, 16);
    const ciphertext = raw.subarray(16);
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.encryptionKey, iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  }

  async deleteObject(storageKey: string): Promise<void> {
    if ((this.driver === 's3' || this.driver === 'r2') && this.s3Client) {
      await this.s3Client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: storageKey }));
      return;
    }
    const filePath = this.resolveSafeLocalPath(storageKey);
    if (fs.existsSync(filePath)) {
      await fs.promises.unlink(filePath);
    }
  }

  async createSignedDownloadUrl(params: {
    storageKey: string;
    filename: string;
    mimeType: string;
    disposition: 'inline' | 'attachment';
    ttlSeconds?: number;
    encryptionIv?: string | null;
  }): Promise<{ url: string; expiresAt: string }> {
    const ttl = params.ttlSeconds ?? (Number(this.config.get('SIGNED_URL_TTL_SECONDS')) || 300);
    const expiresAtDate = new Date(Date.now() + ttl * 1000);

    if ((this.driver === 's3' || this.driver === 'r2') && this.s3Client) {
      const cmd = new GetObjectCommand({
        Bucket: this.bucket,
        Key: params.storageKey,
        ResponseContentDisposition: `${params.disposition}; filename="${encodeURIComponent(params.filename)}"`,
        ResponseContentType: params.mimeType,
      });
      const url = await getSignedUrl(this.s3Client, cmd, { expiresIn: ttl });
      return { url, expiresAt: expiresAtDate.toISOString() };
    }

    const exp = Math.floor(expiresAtDate.getTime() / 1000);
    const ivParam = params.encryptionIv || '';
    const sig = this.signLocalToken(params.storageKey, exp, params.disposition, params.filename, params.mimeType, ivParam);
    const apiBase = this.resolveLocalApiBase();
    const qs = new URLSearchParams({
      key: params.storageKey,
      exp: String(exp),
      disp: params.disposition,
      name: params.filename,
      mime: params.mimeType,
      iv: ivParam,
      sig,
    });
    return {
      url: `${apiBase}/api/v1/storage/signed?${qs.toString()}`,
      expiresAt: expiresAtDate.toISOString(),
    };
  }

  /**
   * Resolves the public API origin for local signed URLs.
   * Reads `apps/web/public/api-config.json` dynamically so tunnel URL updates
   * take effect immediately without restarting the API process.
   */
  private resolveLocalApiBase(): string {
    if ((this.config.get<string>('NODE_ENV') || 'development') !== 'production') {
      const candidates = [
        path.resolve(process.cwd(), 'apps/web/public/api-config.json'),
        path.resolve(process.cwd(), '../web/public/api-config.json'),
      ];
      for (const candidate of candidates) {
        try {
          if (fs.existsSync(candidate)) {
            const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
            if (typeof parsed?.apiBaseUrl === 'string' && parsed.apiBaseUrl.trim()) {
              return parsed.apiBaseUrl.trim().replace(/\/api\/v1\/?$/, '');
            }
          }
        } catch {
          // Fall through to configured API_URL
        }
      }
    }
    return this.config.get<string>('API_URL') || 'http://localhost:4000';
  }

  signLocalToken(
    storageKey: string,
    exp: number,
    disposition: string,
    filename: string,
    mimeType: string,
    iv: string,
  ): string {
    const payload = `${storageKey}|${exp}|${disposition}|${filename}|${mimeType}|${iv}`;
    return crypto.createHmac('sha256', this.signedUrlSecret).update(payload).digest('hex');
  }

  verifyLocalToken(
    storageKey: string,
    exp: number,
    disposition: string,
    filename: string,
    mimeType: string,
    iv: string,
    sig: string,
  ): void {
    if (!sig || Number.isNaN(exp) || Math.floor(Date.now() / 1000) > exp) {
      throw new UnauthorizedException('Signed URL has expired');
    }
    const expected = this.signLocalToken(storageKey, exp, disposition, filename, mimeType, iv);
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      throw new UnauthorizedException('Invalid signed URL signature');
    }
  }

  // Multipart Upload Support
  async initiateMultipartUpload(storageKey: string, mimeType: string): Promise<string> {
    if ((this.driver === 's3' || this.driver === 'r2') && this.s3Client) {
      const res = await this.s3Client.send(
        new CreateMultipartUploadCommand({
          Bucket: this.bucket,
          Key: storageKey,
          ContentType: mimeType,
          ServerSideEncryption: 'AES256',
        }),
      );
      return res.UploadId!;
    }
    const uploadId = crypto.randomUUID();
    const dir = this.resolveSafeLocalPath(`_multipart/${uploadId}`);
    fs.mkdirSync(dir, { recursive: true });
    return uploadId;
  }

  async uploadMultipartPart(
    storageKey: string,
    uploadId: string,
    partNumber: number,
    buffer: Buffer,
  ): Promise<string> {
    if ((this.driver === 's3' || this.driver === 'r2') && this.s3Client) {
      const res = await this.s3Client.send(
        new UploadPartCommand({
          Bucket: this.bucket,
          Key: storageKey,
          UploadId: uploadId,
          PartNumber: partNumber,
          Body: buffer,
        }),
      );
      return res.ETag || '';
    }
    const partPath = this.resolveSafeLocalPath(`_multipart/${uploadId}/part_${partNumber}`);
    await fs.promises.writeFile(partPath, buffer);
    return crypto.createHash('md5').update(buffer).digest('hex');
  }

  async completeMultipartUpload(
    storageKey: string,
    uploadId: string,
    totalChunks: number,
    mimeType: string,
  ): Promise<PutObjectResult> {
    if ((this.driver === 's3' || this.driver === 'r2') && this.s3Client) {
      // For S3, parts would be tracked; in this unified flow we assemble or complete
      const res = await this.s3Client.send(
        new CompleteMultipartUploadCommand({
          Bucket: this.bucket,
          Key: storageKey,
          UploadId: uploadId,
        }),
      );
      return {
        storageKey,
        bucket: this.bucket,
        checksumSha256: (res.ETag || '').replace(/"/g, ''),
        encryptionIv: null,
      };
    }

    const dir = this.resolveSafeLocalPath(`_multipart/${uploadId}`);
    const buffers: Buffer[] = [];
    for (let i = 1; i <= totalChunks; i++) {
      const partPath = path.join(dir, `part_${i}`);
      if (!fs.existsSync(partPath)) {
        throw new BadRequestException(`Missing upload chunk ${i} of ${totalChunks}`);
      }
      buffers.push(await fs.promises.readFile(partPath));
    }
    const assembled = Buffer.concat(buffers);
    const result = await this.putObject(storageKey, assembled, mimeType);
    await fs.promises.rm(dir, { recursive: true, force: true });
    return result;
  }

  async abortMultipartUpload(storageKey: string, uploadId: string): Promise<void> {
    if ((this.driver === 's3' || this.driver === 'r2') && this.s3Client) {
      await this.s3Client.send(
        new AbortMultipartUploadCommand({
          Bucket: this.bucket,
          Key: storageKey,
          UploadId: uploadId,
        }),
      );
      return;
    }
    const dir = this.resolveSafeLocalPath(`_multipart/${uploadId}`);
    await fs.promises.rm(dir, { recursive: true, force: true });
  }
}
