import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import { AuthUser, CurrentUser, Roles } from '../common/decorators/auth.decorators';
import { AdminService } from './admin.service';
import {
  ResolveReportedFileDto,
  UpdateUserQuotaDto,
  UpdateUserRoleDto,
  UpdateUserStatusDto,
} from './dto/admin.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@Roles(RoleName.ADMIN, RoleName.SUPER_ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('overview')
  @ApiOperation({ summary: 'System-wide storage, user, sharing, and health overview' })
  getOverview() {
    return this.admin.getOverview();
  }

  @Get('users')
  @ApiOperation({ summary: 'List all users with roles and storage quotas' })
  listUsers(
    @Query('page') page = '1',
    @Query('limit') limit = '25',
    @Query('search') search?: string,
  ) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
    return this.admin.listUsers(safePage, safeLimit, search);
  }

  @Patch('users/:id/status')
  @ApiOperation({ summary: 'Activate, suspend, or deactivate a user account' })
  updateStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.admin.updateUserStatus(user.id, id, dto);
  }

  @Roles(RoleName.SUPER_ADMIN)
  @Patch('users/:id/role')
  @ApiOperation({ summary: 'Assign user role (Super Admin only)' })
  updateRole(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateUserRoleDto,
  ) {
    return this.admin.updateUserRole(user.id, user.role, id, dto);
  }

  @Patch('users/:id/quota')
  @ApiOperation({ summary: 'Update user storage quota limit' })
  updateQuota(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateUserQuotaDto,
  ) {
    return this.admin.updateUserQuota(user.id, id, dto);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'View paginated system audit logs' })
  getAuditLogs(
    @Query('page') page = '1',
    @Query('limit') limit = '40',
    @Query('action') action?: string,
  ) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 40));
    return this.admin.getAuditLogs(safePage, safeLimit, action);
  }

  @Get('reported-files')
  @ApiOperation({ summary: 'List reported or malware-flagged files' })
  getReportedFiles() {
    return this.admin.getReportedFiles();
  }

  @Post('reported-files/:id/resolve')
  @ApiOperation({ summary: 'Dismiss report or delete offending file' })
  resolveReport(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ResolveReportedFileDto,
  ) {
    return this.admin.resolveReportedFile(user.id, id, dto);
  }

  @Get('shares')
  @ApiOperation({ summary: 'Monitor active sharing links across the system' })
  getShares() {
    return this.admin.getAllShares();
  }
}
