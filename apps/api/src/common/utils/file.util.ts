import { BadRequestException } from '@nestjs/common';
import { FileCategory } from '@prisma/client';
import * as path from 'path';

const FORBIDDEN_EXTENSIONS = new Set([
  '.exe',
  '.dll',
  '.bat',
  '.cmd',
  '.msi',
  '.scr',
  '.pif',
  '.com',
  '.vbs',
  '.vbe',
  '.jse',
  '.wsf',
  '.wsh',
  '.ps1',
  '.sh',
]);

export function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName || 'unnamed').trim();
  const cleaned = base.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').replace(/\.{2,}/g, '.');
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    throw new BadRequestException('Invalid file or folder name');
  }
  return cleaned.slice(0, 255);
}

export function validateUploadFile(filename: string, mimeType: string, sizeBytes: number, maxBytes: number) {
  const safeName = sanitizeFilename(filename);
  const ext = path.extname(safeName).toLowerCase();
  if (FORBIDDEN_EXTENSIONS.has(ext)) {
    throw new BadRequestException(`File extension "${ext}" is blocked for security reasons`);
  }
  if (sizeBytes <= 0) {
    throw new BadRequestException('File size must be greater than 0 bytes');
  }
  if (sizeBytes > maxBytes) {
    throw new BadRequestException(`File exceeds maximum allowed size of ${maxBytes} bytes`);
  }
  if (!mimeType || mimeType.length > 255) {
    throw new BadRequestException('Invalid MIME type');
  }
  return safeName;
}

export function detectFileCategory(mimeType: string, filename: string): FileCategory {
  const mime = (mimeType || '').toLowerCase();
  const ext = path.extname(filename || '').toLowerCase();

  if (mime === 'application/pdf' || ext === '.pdf') return FileCategory.PDF;
  if (mime.startsWith('image/')) return FileCategory.IMAGE;
  if (mime.startsWith('video/')) return FileCategory.VIDEO;
  if (mime.startsWith('audio/')) return FileCategory.AUDIO;
  if (
    mime.includes('spreadsheet') ||
    mime.includes('excel') ||
    ['.xls', '.xlsx', '.csv', '.ods'].includes(ext)
  ) {
    return FileCategory.SPREADSHEET;
  }
  if (
    mime.includes('presentation') ||
    mime.includes('powerpoint') ||
    ['.ppt', '.pptx', '.odp'].includes(ext)
  ) {
    return FileCategory.PRESENTATION;
  }
  if (
    mime.includes('zip') ||
    mime.includes('tar') ||
    mime.includes('gzip') ||
    mime.includes('rar') ||
    mime.includes('7z') ||
    ['.zip', '.tar', '.gz', '.rar', '.7z'].includes(ext)
  ) {
    return FileCategory.ARCHIVE;
  }
  if (
    mime.startsWith('text/') ||
    mime.includes('word') ||
    mime.includes('document') ||
    mime === 'application/json' ||
    ['.doc', '.docx', '.txt', '.md', '.rtf', '.odt'].includes(ext)
  ) {
    return FileCategory.DOCUMENT;
  }
  return FileCategory.OTHER;
}
