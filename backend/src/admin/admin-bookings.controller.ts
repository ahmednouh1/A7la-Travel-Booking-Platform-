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
import { AdminBookingsService } from './admin-bookings.service';
import { PaginatedAdminBookingsDto } from './dto/admin-booking-response.dto';

@ApiTags('Admin - Bookings')
@ApiCookieAuth('access_token')
@ApiUnauthorizedResponse({
  description: 'Missing or invalid access_token cookie',
})
@ApiForbiddenResponse({
  description: 'Administrator role required',
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin/bookings')
export class AdminBookingsController {
  constructor(
    private readonly adminBookingsService: AdminBookingsService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'List flight and hotel bookings (ACC-17)',
    description:
      'Returns a paginated list of flight and hotel bookings, newest first.',
  })
  @ApiOkResponse({ type: PaginatedAdminBookingsDto })
  @ApiBadRequestResponse({
    description: 'Invalid pagination or sort parameters',
  })
  list(@Query() query: PaginationQueryDto) {
    return this.adminBookingsService.listBookings(query);
  }
}