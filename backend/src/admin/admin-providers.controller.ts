import { Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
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
import { Role } from '../common/role.enum';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { AdminProvidersService } from './admin-providers.service';
import { AdminProviderListDto, AdminProviderStatusResponseDto, } from './dto/admin-provider-response.dto';

const TYPE_PARAM = {
  name: 'type',
  enum: ['airline', 'hotel'],
  description: 'Provider type',
};
const ID_PARAM = {
  name: 'id',
  description: 'MongoDB ObjectId of the airline or hotel',
  example: '507f1f77bcf86cd799439011',
};

@ApiTags('Admin - Providers')
@ApiCookieAuth('access_token')
@ApiUnauthorizedResponse({ description: 'Missing or invalid access_token cookie' })
@ApiForbiddenResponse({ description: 'Administrator role required' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin/providers')
export class AdminProvidersController {
  constructor(private readonly providers: AdminProvidersService) {}


  @Get()
  @ApiOperation({
    summary: 'List airlines and hotels',
    description: 'All airlines and hotels, active and inactive, sorted by name within each type.',
  })
  @ApiOkResponse({ type: AdminProviderListDto })
  list() {
    return this.providers.list();
  }

  @Patch(':type/:id/deactivate')
  @ApiOperation({
    summary: 'Deactivate an airline or hotel',
    description:
      'Hides the provider from new searches and bookings. Existing confirmed bookings are ' +
      'preserved. Users with future confirmed bookings are notified. The action is audited.',
  })
  @ApiParam(TYPE_PARAM)
  @ApiParam(ID_PARAM)
  @ApiOkResponse({ type: AdminProviderStatusResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid provider type or id' })
  @ApiNotFoundResponse({ description: 'Provider not found' })
  @ApiConflictResponse({ description: 'Provider is already inactive, or its status changed concurrently' })
  deactivate(
    @Param('type') type: string,
    @Param('id') id: string,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.providers.deactivate(admin.userId, type, id);
  }

  @Patch(':type/:id/reactivate')
  @ApiOperation({
    summary: 'Reactivate an airline or hotel',
    description: 'Makes the provider visible again. No notifications are sent. The action is audited.',
  })
  @ApiParam(TYPE_PARAM)
  @ApiParam(ID_PARAM)
  @ApiOkResponse({ type: AdminProviderStatusResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid provider type or id' })
  @ApiNotFoundResponse({ description: 'Provider not found' })
  @ApiConflictResponse({ description: 'Provider is already active, or its status changed concurrently' })
  reactivate(
    @Param('type') type: string,
    @Param('id') id: string,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.providers.reactivate(admin.userId, type, id);
  }
}