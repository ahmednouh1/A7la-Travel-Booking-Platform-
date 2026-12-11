import { Module } from '@nestjs/common';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { AuthModule } from '../auth/auth.module';
import { RolesGuard } from '../common/roles.guard';
import { UsersModule } from '../users/users.module';
import { AdminAccountsController } from './admin-accounts.controller';
import { AdminService } from './admin.service';
import { FlightsModule } from '../flights/flights.module';
import { HotelsModule } from '../hotels/hotels.module';
import { AdminModeratorsController } from './admin-moderators.controller';
import { AdminAuditLogsController } from './admin-audit-logs.controller';
import { FlightBookingsModule } from '../flight-bookings/flight-bookings.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AdminProvidersController } from './admin-providers.controller';
import { AdminProvidersService } from './admin-providers.service';
import { AdminBookingsController } from './admin-bookings.controller';
import { AdminBookingsService } from './admin-bookings.service';
import { BlogModule } from '../blog/blog.module';
import { ReportsModule } from '../reports/reports.module';
import { AdminReportsController } from './admin-reports.controller';
import { AdminContentController } from './admin-content.controller';
import { AdminReportsService } from './admin-reports.service';
import { AdminAnalyticsController } from './admin-analytics.controller';
import { AdminAnalyticsService } from './admin-analytics.service';

@Module({
  imports: [
    UsersModule,
    AuthModule,
    AuditLogsModule,
    FlightsModule,
    HotelsModule,
    FlightBookingsModule,
    NotificationsModule,
    BlogModule,
    ReportsModule,
  ],
  controllers: [
    AdminAccountsController,
    AdminModeratorsController,
    AdminAuditLogsController,
    AdminProvidersController,
    AdminBookingsController,
    AdminReportsController,
    AdminContentController,
    AdminAnalyticsController,
  ],
  providers: [AdminService, AdminProvidersService, RolesGuard, AdminBookingsService, AdminReportsService, AdminAnalyticsService,],
})
export class AdminModule {}