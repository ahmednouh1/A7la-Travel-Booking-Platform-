import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RolesGuard } from '../common/roles.guard';
import { UsersModule } from '../users/users.module';
import { AdminAccountsController } from './admin-accounts.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [UsersModule, AuthModule],
  controllers: [AdminAccountsController],
  providers: [AdminService, RolesGuard],
})
export class AdminModule {}