import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RoleName, UserStatus } from '@prisma/client';
import { IsEnum, IsInt, IsNumberString, IsOptional, IsString, Max, Min } from 'class-validator';

export class UpdateUserStatusDto {
  @ApiProperty({ enum: UserStatus })
  @IsEnum(UserStatus)
  status: UserStatus;
}

export class UpdateUserRoleDto {
  @ApiProperty({ enum: RoleName })
  @IsEnum(RoleName)
  role: RoleName;
}

export class UpdateUserQuotaDto {
  @ApiProperty({ example: '10737418240' })
  @IsNumberString()
  limitBytes: string;

  @ApiPropertyOptional({ default: 85 })
  @IsOptional()
  @IsInt()
  @Min(50)
  @Max(99)
  warningThresholdPct?: number;
}

export class ResolveReportedFileDto {
  @ApiProperty({ enum: ['dismiss', 'delete'] })
  @IsString()
  action: 'dismiss' | 'delete';
}
