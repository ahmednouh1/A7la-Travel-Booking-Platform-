
import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthUser } from '../common/auth-user.interface';
import { CurrentUser } from '../common/current-user.decorator';
import { Role } from '../common/role.enum';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { AdminService } from './admin.service';
import { AdminModeratorResponseDto } from './dto/admin-moderator-response.dto';
import { CreateModeratorDto } from './dto/create-moderator.dto';

@ApiTags('Admin - Moderators')
@ApiCookieAuth('access_token')
@ApiUnauthorizedResponse({ description: 'Missing or invalid access_token cookie' })
@ApiForbiddenResponse({ description: 'Administrator role required' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin/moderators')
export class AdminModeratorsController {
  constructor(private readonly adminService: AdminService) {}

  @Post()
  @ApiOperation({
    summary: 'Create an airline or hotel moderator (ACC-13)',
    description:
      'Creates an ACTIVE account with role AIRLINE_MOD or HOTEL_MOD. The assignedProviderId ' +
      'must exist in the Airline collection (AIRLINE_MOD) or the Hotel collection (HOTEL_MOD). ' +
      'The action is recorded in the audit log.',
  })
  @ApiCreatedResponse({ type: AdminModeratorResponseDto })
  @ApiBadRequestResponse({
    description:
      'Validation failed: invalid fields, password rules, role, or provider ID',
  })
  @ApiNotFoundResponse({ description: 'Airline or hotel not found' })
  @ApiConflictResponse({ description: 'Email already in use' })
  create(
    @Body() dto: CreateModeratorDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.adminService.createModerator(admin.userId, dto);
  }
}
