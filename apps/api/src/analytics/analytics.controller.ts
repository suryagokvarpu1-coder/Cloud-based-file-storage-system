import { Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/auth.decorators';
import { AnalyticsService } from './analytics.service';

@ApiTags('Analytics & Notifications')
@ApiBearerAuth()
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get storage analytics, category breakdown, and recent activity' })
  getDashboard(@CurrentUser() user: AuthUser) {
    return this.analytics.getDashboard(user.id);
  }

  @Get('notifications')
  @ApiOperation({ summary: 'Get user notifications and unread count' })
  getNotifications(@CurrentUser() user: AuthUser) {
    return this.analytics.getNotifications(user.id);
  }

  @Patch('notifications/:id/read')
  @ApiOperation({ summary: 'Mark a notification as read' })
  markRead(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.analytics.markNotificationRead(user.id, id);
  }

  @Post('notifications/read-all')
  @ApiOperation({ summary: 'Mark all notifications as read' })
  markAllRead(@CurrentUser() user: AuthUser) {
    return this.analytics.markAllNotificationsRead(user.id);
  }
}
