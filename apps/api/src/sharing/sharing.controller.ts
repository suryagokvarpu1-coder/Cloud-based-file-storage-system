import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Public } from '../common/decorators/auth.decorators';
import {
  AccessSharedLinkDto,
  CreateSharedLinkDto,
  ShareWithUserDto,
  UpdateSharedLinkDto,
} from './dto/sharing.dto';
import { SharingService } from './sharing.service';

@ApiTags('Sharing')
@Controller('shares')
export class SharingController {
  constructor(private readonly sharing: SharingService) {}

  @ApiBearerAuth()
  @Post('links')
  @ApiOperation({ summary: 'Generate a unique shareable link for a file or folder' })
  createLink(@CurrentUser() user: AuthUser, @Body() dto: CreateSharedLinkDto) {
    return this.sharing.createLink(user.id, dto);
  }

  @ApiBearerAuth()
  @Patch('links/:id')
  @ApiOperation({ summary: 'Update shared link permissions, expiration, or public status' })
  updateLink(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateSharedLinkDto,
  ) {
    return this.sharing.updateLink(user.id, id, dto);
  }

  @ApiBearerAuth()
  @Delete('links/:id')
  @ApiOperation({ summary: 'Revoke a shared link' })
  revokeLink(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.sharing.revokeLink(user.id, id);
  }

  @Public()
  @Get('public/:token')
  @ApiOperation({ summary: 'Get metadata for a public shared link' })
  getPublicInfo(@Param('token') token: string) {
    return this.sharing.getPublicLinkInfo(token);
  }

  @Public()
  @Post('public/:token/access')
  @ApiOperation({ summary: 'Validate password/permissions and access a shared link' })
  accessPublic(@Param('token') token: string, @Body() dto: AccessSharedLinkDto) {
    return this.sharing.accessPublicLink(token, dto);
  }

  @ApiBearerAuth()
  @Post('users')
  @ApiOperation({ summary: 'Share a file or folder privately with a registered user' })
  shareWithUser(@CurrentUser() user: AuthUser, @Body() dto: ShareWithUserDto) {
    return this.sharing.shareWithUser(user.id, dto);
  }

  @ApiBearerAuth()
  @Delete('users/:id')
  @ApiOperation({ summary: 'Revoke private user share permission' })
  revokeUserPerm(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('type') type: 'file' | 'folder' = 'file',
  ) {
    return this.sharing.revokeUserPermission(user.id, id, type);
  }

  @ApiBearerAuth()
  @Get('with-me')
  @ApiOperation({ summary: 'List files and folders shared with current user' })
  sharedWithMe(@CurrentUser() user: AuthUser) {
    return this.sharing.sharedWithMe(user.id);
  }

  @ApiBearerAuth()
  @Get('by-me')
  @ApiOperation({ summary: 'List links and private shares created by current user' })
  sharedByMe(@CurrentUser() user: AuthUser) {
    return this.sharing.sharedByMe(user.id);
  }
}
