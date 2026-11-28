import { BadRequestException } from '@nestjs/common';
import { FileCategory } from '@prisma/client';
import { detectFileCategory, sanitizeFilename, validateUploadFile } from './file.util';

describe('file.util', () => {
  it('sanitizes path traversal and illegal characters', () => {
    expect(sanitizeFilename('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFilename('report<2026>?.pdf')).toBe('report_2026__.pdf');
  });

  it('rejects empty or dot filenames', () => {
    expect(() => sanitizeFilename('..')).toThrow(BadRequestException);
    expect(() => sanitizeFilename('.')).toThrow(BadRequestException);
  });

  it('blocks dangerous executable extensions', () => {
    expect(() =>
      validateUploadFile('payload.exe', 'application/octet-stream', 1024, 10_000_000),
    ).toThrow(BadRequestException);
    expect(() =>
      validateUploadFile('script.ps1', 'text/plain', 512, 10_000_000),
    ).toThrow(BadRequestException);
  });

  it('rejects oversized or zero-byte files', () => {
    expect(() => validateUploadFile('doc.pdf', 'application/pdf', 0, 1000)).toThrow(
      BadRequestException,
    );
    expect(() => validateUploadFile('doc.pdf', 'application/pdf', 2000, 1000)).toThrow(
      BadRequestException,
    );
  });

  it('detects all supported file categories accurately', () => {
    expect(detectFileCategory('application/pdf', 'a.pdf')).toBe(FileCategory.PDF);
    expect(detectFileCategory('image/webp', 'photo.webp')).toBe(FileCategory.IMAGE);
    expect(detectFileCategory('video/mp4', 'clip.mp4')).toBe(FileCategory.VIDEO);
    expect(detectFileCategory('audio/mpeg', 'song.mp3')).toBe(FileCategory.AUDIO);
    expect(detectFileCategory('application/zip', 'bundle.zip')).toBe(FileCategory.ARCHIVE);
    expect(detectFileCategory('text/csv', 'data.csv')).toBe(FileCategory.SPREADSHEET);
    expect(detectFileCategory('application/vnd.ms-powerpoint', 'deck.ppt')).toBe(
      FileCategory.PRESENTATION,
    );
    expect(detectFileCategory('text/plain', 'notes.txt')).toBe(FileCategory.DOCUMENT);
    expect(detectFileCategory('application/octet-stream', 'blob.bin')).toBe(FileCategory.OTHER);
  });
});
