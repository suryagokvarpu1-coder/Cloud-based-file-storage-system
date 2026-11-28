import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ResourceRole, ShareLinkPermission } from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  MinLength,
} from 'class-validator';

export class CreateSharedLinkDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  fileId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  folderId?: string;

  @ApiPropertyOptional({ enum: ShareLinkPermission, default: ShareLinkPermission.VIEW })
  @IsOptional()
  @IsEnum(ShareLinkPermission)
  permission?: ShareLinkPermission;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(4)
  password?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  maxDownloads?: number;
}

export class UpdateSharedLinkDto {
  @ApiPropertyOptional({ enum: ShareLinkPermission })
  @IsOptional()
  @IsEnum(ShareLinkPermission)
  permission?: ShareLinkPermission;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isRevoked?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expiresAt?: string | null;
}

export class AccessSharedLinkDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  password?: string;

  @ApiPropertyOptional({ enum: ['inline', 'attachment'] })
  @IsOptional()
  @IsString()
  disposition?: 'inline' | 'attachment';
}

export class ShareWithUserDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  fileId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  folderId?: string;

  @ApiProperty({ example: 'colleague@cedarvault.io' })
  @IsEmail()
  email: string;

  @ApiProperty({ enum: ResourceRole, default: ResourceRole.VIEWER })
  @IsEnum(ResourceRole)
  role: ResourceRole;
}
