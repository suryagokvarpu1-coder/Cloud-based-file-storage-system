import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/auth.decorators';
import { CreateFolderDto, UpdateFolderDto } from './dto/folders.dto';
import { FoldersService } from './folders.service';

@ApiTags('Folders')
@ApiBearerAuth()
@Controller('folders')
export class FoldersController {
  constructor(private readonly folders: FoldersService) {}

  @Post()
  @ApiOperation({ summary: 'Create a folder or nested subfolder' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateFolderDto) {
    return this.folders.create(user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List folders in a parent folder or trash/starred view' })
  list(
    @CurrentUser() user: AuthUser,
    @Query('parentId') parentId?: string,
    @Query('trashed') trashed?: string,
    @Query('starred') starred?: string,
  ) {
    const parent = parentId === 'root' ? null : parentId;
    return this.folders.list(
      user.id,
      parent,
      trashed === 'true',
      starred !== undefined ? starred === 'true' : undefined,
    );
  }

  @Get(':id/breadcrumbs')
  @ApiOperation({ summary: 'Get folder hierarchy breadcrumbs' })
  breadcrumbs(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.folders.getBreadcrumbs(user.id, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Rename, move, or star/unstar a folder' })
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateFolderDto) {
    return this.folders.update(user.id, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Move folder and its contents to trash' })
  trash(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.folders.trash(user.id, id);
  }

  @Post(':id/restore')
  @ApiOperation({ summary: 'Restore folder from trash' })
  restore(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.folders.restore(user.id, id);
  }

  @Delete(':id/permanent')
  @ApiOperation({ summary: 'Permanently delete folder and its files' })
  permanentDelete(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.folders.permanentDelete(user.id, id);
  }
}
