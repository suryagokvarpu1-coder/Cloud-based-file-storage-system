import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { StorageService } from './storage.service';

describe('StorageService', () => {
  let service: StorageService;
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cedarvault-storage-test-'));
    const config = new ConfigService({
      STORAGE_DRIVER: 'local',
      LOCAL_STORAGE_PATH: tempDir,
      SIGNED_URL_SECRET: 'test-secret-key-12345',
      STORAGE_ENCRYPTION_KEY: 'test-enc-key-12345',
      API_URL: 'http://localhost:4000',
    });
    service = new StorageService(config);
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('encrypts objects at rest and decrypts them accurately', async () => {
    const plaintext = Buffer.from('Confidential CedarVault Financial Report 2026');
    const putRes = await service.putObject('users/u1/report.txt', plaintext, 'text/plain');

    expect(putRes.encryptionIv).toBeTruthy();
    const rawOnDisk = fs.readFileSync(path.join(tempDir, 'users/u1/report.txt'));
    expect(rawOnDisk.equals(plaintext)).toBe(false);

    const decrypted = await service.getObjectBuffer(putRes.storageKey, putRes.encryptionIv);
    expect(decrypted.equals(plaintext)).toBe(true);
  });

  it('prevents path traversal in storage keys', async () => {
    await expect(service.getObjectBuffer('../../secret.txt')).rejects.toThrow(BadRequestException);
  });

  it('generates and verifies HMAC-signed URLs and rejects expired or tampered tokens', async () => {
    const signed = await service.createSignedDownloadUrl({
      storageKey: 'users/u1/file.txt',
      filename: 'file.txt',
      mimeType: 'text/plain',
      disposition: 'attachment',
      ttlSeconds: 60,
      encryptionIv: 'abc',
    });

    const url = new URL(signed.url);
    const key = url.searchParams.get('key')!;
    const exp = Number(url.searchParams.get('exp'));
    const disp = url.searchParams.get('disp')!;
    const name = url.searchParams.get('name')!;
    const mime = url.searchParams.get('mime')!;
    const iv = url.searchParams.get('iv')!;
    const sig = url.searchParams.get('sig')!;

    expect(() => service.verifyLocalToken(key, exp, disp, name, mime, iv, sig)).not.toThrow();
    expect(() => service.verifyLocalToken(key, exp, disp, 'tampered.txt', mime, iv, sig)).toThrow(
      UnauthorizedException,
    );
    expect(() => service.verifyLocalToken(key, 1000, disp, name, mime, iv, sig)).toThrow(
      UnauthorizedException,
    );
  });

  it('assembles multipart chunks into a single encrypted object', async () => {
    const uploadId = await service.initiateMultipartUpload('users/u1/big.bin', 'application/octet-stream');
    await service.uploadMultipartPart('users/u1/big.bin', uploadId, 1, Buffer.from('Hello '));
    await service.uploadMultipartPart('users/u1/big.bin', uploadId, 2, Buffer.from('World!'));

    const res = await service.completeMultipartUpload(
      'users/u1/big.bin',
      uploadId,
      2,
      'application/octet-stream',
    );
    const finalBuf = await service.getObjectBuffer(res.storageKey, res.encryptionIv);
    expect(finalBuf.toString('utf8')).toBe('Hello World!');
  });
});
