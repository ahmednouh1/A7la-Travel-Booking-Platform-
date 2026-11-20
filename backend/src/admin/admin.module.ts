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

@Module({
  imports: [
    UsersModule,
    AuthModule,
    AuditLogsModule,
    FlightsModule,
    HotelsModule,
  ],
  controllers: [
    AdminAccountsController,
    AdminModeratorsController,
    AdminAuditLogsController,
  ],
  providers: [AdminService, RolesGuard],
})
export class AdminModule {}