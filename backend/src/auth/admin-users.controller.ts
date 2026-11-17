import { Body, Controller, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { AdminResetPasswordDto } from './dto/admin-reset-password.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import { AUTH_COOKIE } from './auth.constants';
import { RolesGuard } from '../common/roles.guard';
import { Roles } from '../common/roles.decorator';
import { Role } from '../common/role.enum';

@ApiTags('Admin')
@ApiCookieAuth(AUTH_COOKIE)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin/users')
export class AdminUsersController {
  constructor(private auth: AuthService) {}

  @Post(':id/reset-password')
  @HttpCode(200)
  @ApiOperation({ summary: 'Admin resets a user password (ACC-07a)' })
  resetPassword(@Param('id') id: string, @Body() dto: AdminResetPasswordDto) {
    return this.auth.adminResetPassword(id, dto);
  }
}
