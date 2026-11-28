import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/auth.decorators';
import { ChangePasswordDto, UpdateProfileDto } from './dto/users.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get current user profile and storage quota' })
  getMe(@CurrentUser() user: AuthUser) {
    return this.users.getMe(user.id);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update current user profile' })
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.users.updateMe(user.id, dto);
  }

  @Post('me/avatar')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('avatar'))
  @ApiOperation({ summary: 'Upload profile picture' })
  uploadAvatar(@CurrentUser() user: AuthUser, @UploadedFile() file: Express.Multer.File) {
    return this.users.uploadAvatar(user.id, file);
  }

  @Get('me/avatar')
  @ApiOperation({ summary: 'Get signed URL for current user avatar' })
  getAvatar(@CurrentUser() user: AuthUser) {
    return this.users.getAvatarUrl(user.id);
  }

  @Patch('me/password')
  @ApiOperation({ summary: 'Change current user password' })
  changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto) {
    return this.users.changePassword(user.id, dto);
  }

  @Get('me/sessions')
  @ApiOperation({ summary: 'List active login sessions' })
  listSessions(@CurrentUser() user: AuthUser) {
    return this.users.listSessions(user.id);
  }

  @Delete('me/sessions/:id')
  @ApiOperation({ summary: 'Revoke a specific login session' })
  revokeSession(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.users.revokeSession(user.id, id);
  }

  @Delete('me')
  @ApiOperation({ summary: 'Permanently delete account and clean up all stored data' })
  deleteAccount(@CurrentUser() user: AuthUser) {
    return this.users.deleteAccount(user.id);
  }
}
