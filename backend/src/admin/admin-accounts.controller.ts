import { Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthUser } from '../common/auth-user.interface';
import { CurrentUser } from '../common/current-user.decorator';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import { Role } from '../common/role.enum';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { AdminService } from './admin.service';
import {
  AccountStatusChangeResponseDto,
  PaginatedAdminAccountsDto,
} from './dto/admin-account-response.dto';

@ApiTags('Admin - Accounts')
@ApiCookieAuth('access_token')
@ApiUnauthorizedResponse({ description: 'Missing or invalid access_token cookie' })
@ApiForbiddenResponse({ description: 'Administrator role required' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin/accounts')
export class AdminAccountsController {
  constructor(private readonly adminService: AdminService) {}

  @Get()
  @ApiOperation({
    summary: 'List accounts (ACC-14)',
    description:
      'Paginated list of all accounts. `sort` accepts `field`, `-field` or `field:asc|desc` ' +
      'for createdAt, updatedAt, email, firstName, lastName, role, status. Default: newest first.',
  })
  @ApiOkResponse({ type: PaginatedAdminAccountsDto })
  @ApiBadRequestResponse({ description: 'Invalid pagination or sort parameters' })
  list(@Query() query: PaginationQueryDto) {
    return this.adminService.listAccounts(query);
  }

  @Patch(':id/suspend')
  @ApiOperation({
    summary: 'Suspend an account (ACC-15)',
    description:
      'Sets the account status to SUSPENDED. Role and password are not changed. ' +
      'Only ACTIVE accounts can be suspended; the action is recorded in the audit log.',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB ObjectId of the account',
    example: '507f1f77bcf86cd799439011',
  })
  @ApiOkResponse({ type: AccountStatusChangeResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid id, or attempt to suspend own account' })
  @ApiNotFoundResponse({ description: 'Account not found' })
  @ApiConflictResponse({ description: 'Account is already suspended or is deactivated' })
  suspend(@Param('id') id: string, @CurrentUser() admin: AuthUser) {
    return this.adminService.suspendAccount(admin.userId, id);
  }

    @Patch(':id/reactivate')
  @ApiOperation({
    summary: 'Reactivate a suspended account (ACC-16)',
    description:
      'Sets the account status to ACTIVE. Only SUSPENDED accounts can be reactivated; ' +
      'ACTIVE and DEACTIVATED accounts are rejected. The action is recorded in the audit log.',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB ObjectId of the account',
    example: '507f1f77bcf86cd799439011',
  })
  @ApiOkResponse({ type: AccountStatusChangeResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiNotFoundResponse({ description: 'Account not found' })
  @ApiConflictResponse({
    description:
      'Account is already active, is deactivated, or its status changed concurrently',
  })
  reactivate(@Param('id') id: string, @CurrentUser() admin: AuthUser) {
    return this.adminService.reactivateAccount(admin.userId, id);
  }
}