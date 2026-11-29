import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Public } from '../common/decorators/auth.decorators';
import { StorageService } from './storage.service';

@ApiTags('Storage')
@Controller('storage')
export class StorageController {
  constructor(private readonly storage: StorageService) {}

  @Public()
  @Get('signed')
  @ApiOperation({ summary: 'Download or preview a file via a short-lived HMAC-signed URL' })
  async serveSignedObject(
    @Query('key') key: string,
    @Query('exp') expStr: string,
    @Query('disp') disp: string,
    @Query('name') name: string,
    @Query('mime') mime: string,
    @Query('iv') iv: string,
    @Query('sig') sig: string,
    @Res() res: Response,
  ) {
    const exp = Number(expStr);
    const disposition = disp === 'inline' ? 'inline' : 'attachment';
    this.storage.verifyLocalToken(key, exp, disposition, name, mime, iv || '', sig);

    const buffer = await this.storage.getObjectBuffer(key, iv || null);
    res.setHeader('Content-Type', mime || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${encodeURIComponent(name || 'download')}"`,
    );
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buffer);
  }
}
