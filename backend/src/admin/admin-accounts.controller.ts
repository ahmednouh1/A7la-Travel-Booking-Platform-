import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import { Role } from '../common/role.enum';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { AdminService } from './admin.service';
import { PaginatedAdminAccountsDto } from './dto/admin-account-response.dto';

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
}