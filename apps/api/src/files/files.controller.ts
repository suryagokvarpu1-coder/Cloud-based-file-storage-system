import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/auth.decorators';
import {
  AddCommentDto,
  BulkFileActionDto,
  CopyFileDto,
  InitMultipartUploadDto,
  ListFilesQueryDto,
  ReportFileDto,
  UpdateFileDto,
} from './dto/files.dto';
import { FilesService } from './files.service';

@ApiTags('Files')
@ApiBearerAuth()
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post('upload')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('files', 20))
  @ApiOperation({ summary: 'Upload one or multiple files simultaneously' })
  uploadMultiple(
    @CurrentUser() user: AuthUser,
    @UploadedFiles() uploadedFiles: Express.Multer.File[],
    @Body('folderId') folderId?: string,
  ) {
    return this.files.uploadFiles(user.id, uploadedFiles, folderId || null);
  }

  @Post('uploads/init')
  @ApiOperation({ summary: 'Initiate a resumable multipart upload session' })
  initMultipart(@CurrentUser() user: AuthUser, @Body() dto: InitMultipartUploadDto) {
    return this.files.initMultipartUpload(user.id, dto);
  }

  @Put('uploads/:sessionId/chunk/:chunkIndex')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('chunk'))
  @ApiOperation({ summary: 'Upload a single chunk of a multipart upload' })
  uploadChunk(
    @CurrentUser() user: AuthUser,
    @Param('sessionId') sessionId: string,
    @Param('chunkIndex', ParseIntPipe) chunkIndex: number,
    @UploadedFile() chunk: Express.Multer.File,
  ) {
    return this.files.uploadChunk(user.id, sessionId, chunkIndex, chunk?.buffer);
  }

  @Get('uploads/:sessionId')
  @ApiOperation({ summary: 'Inspect upload session progress for resuming interrupted uploads' })
  getUploadSession(@CurrentUser() user: AuthUser, @Param('sessionId') sessionId: string) {
    return this.files.getUploadSession(user.id, sessionId);
  }

  @Post('uploads/:sessionId/complete')
  @ApiOperation({ summary: 'Assemble chunks and finalize multipart upload' })
  completeMultipart(@CurrentUser() user: AuthUser, @Param('sessionId') sessionId: string) {
    return this.files.completeMultipartUpload(user.id, sessionId);
  }

  @Delete('uploads/:sessionId')
  @ApiOperation({ summary: 'Abort an interrupted or unwanted multipart upload' })
  abortMultipart(@CurrentUser() user: AuthUser, @Param('sessionId') sessionId: string) {
    return this.files.abortMultipartUpload(user.id, sessionId);
  }

  @Get()
  @ApiOperation({ summary: 'List, search, filter, sort, and paginate files' })
  list(@CurrentUser() user: AuthUser, @Query() query: ListFilesQueryDto) {
    return this.files.listFiles(user.id, query);
  }

  @Post('bulk')
  @ApiOperation({ summary: 'Perform bulk actions (trash, restore, delete, move, star, unstar)' })
  bulk(@CurrentUser() user: AuthUser, @Body() dto: BulkFileActionDto) {
    return this.files.bulkAction(user.id, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get detailed file metadata, versions, permissions, and comments' })
  getOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.files.getFile(user.id, id);
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Get short-lived signed URL for downloading file' })
  download(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.files.getSignedAccessUrl(user.id, id, 'attachment');
  }

  @Get(':id/preview')
  @ApiOperation({ summary: 'Get short-lived signed URL for inline file preview' })
  preview(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.files.getSignedAccessUrl(user.id, id, 'inline');
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Rename, move, star/unstar, or update tags on a file' })
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateFileDto) {
    return this.files.updateFile(user.id, id, dto);
  }

  @Post(':id/copy')
  @ApiOperation({ summary: 'Duplicate a file into a target folder' })
  copy(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: CopyFileDto) {
    return this.files.copyFile(user.id, id, dto);
  }

  @Post(':id/versions')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Upload a new version of an existing file' })
  uploadVersion(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('comment') comment?: string,
  ) {
    return this.files.uploadNewVersion(user.id, id, file, comment);
  }

  @Post(':id/versions/:versionNumber/restore')
  @ApiOperation({ summary: 'Restore a previous version of a file' })
  restoreVersion(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('versionNumber', ParseIntPipe) versionNumber: number,
  ) {
    return this.files.restoreVersion(user.id, id, versionNumber);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Move file to trash' })
  trash(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.files.trashFile(user.id, id);
  }

  @Post(':id/restore')
  @ApiOperation({ summary: 'Restore file from trash' })
  restore(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.files.restoreFile(user.id, id);
  }

  @Delete(':id/permanent')
  @ApiOperation({ summary: 'Permanently delete file from storage and free quota' })
  permanentDelete(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.files.permanentDeleteFile(user.id, id);
  }

  @Post(':id/comments')
  @ApiOperation({ summary: 'Add a comment to a file' })
  addComment(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: AddCommentDto) {
    return this.files.addComment(user.id, id, dto);
  }

  @Delete(':id/comments/:commentId')
  @ApiOperation({ summary: 'Delete own comment on a file' })
  deleteComment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('commentId') commentId: string,
  ) {
    return this.files.deleteComment(user.id, id, commentId);
  }

  @Post(':id/report')
  @ApiOperation({ summary: 'Report a suspicious or policy-violating file' })
  report(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ReportFileDto) {
    return this.files.reportFile(user.id, id, dto);
  }
}
