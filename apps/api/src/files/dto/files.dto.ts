import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FileCategory } from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ListFilesQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  folderId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: FileCategory })
  @IsOptional()
  @IsEnum(FileCategory)
  category?: FileCategory;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  starred?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  trashed?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  recent?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  minSize?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  maxSize?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dateFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dateTo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ownerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tag?: string;

  @ApiPropertyOptional({ enum: ['name', 'createdAt', 'updatedAt', 'sizeBytes', 'category'] })
  @IsOptional()
  @IsString()
  sortBy?: string;

  @ApiPropertyOptional({ enum: ['asc', 'desc'] })
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc';

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsString()
  page?: string;

  @ApiPropertyOptional({ default: 30 })
  @IsOptional()
  @IsString()
  limit?: string;
}

export class UpdateFileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  folderId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isStarred?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  tags?: string[];
}

export class CopyFileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  targetFolderId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  newName?: string;
}

export class InitMultipartUploadDto {
  @ApiProperty({ example: 'large-archive.zip' })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  fileName: string;

  @ApiProperty({ example: 'application/zip' })
  @IsString()
  mimeType: string;

  @ApiProperty({ example: 15728640 })
  @IsInt()
  @Min(1)
  totalSizeBytes: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  folderId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1024 * 64)
  @Max(50 * 1024 * 1024)
  chunkSizeBytes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}

export class BulkFileActionDto {
  @ApiProperty({ enum: ['trash', 'restore', 'delete', 'move', 'star', 'unstar'] })
  @IsString()
  action: 'trash' | 'restore' | 'delete' | 'move' | 'star' | 'unstar';

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  fileIds: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  targetFolderId?: string | null;
}

export class AddCommentDto {
  @ApiProperty({ example: 'Reviewed and approved for release.' })
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  content: string;
}

export class ReportFileDto {
  @ApiProperty({ example: 'Suspicious executable payload' })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}
