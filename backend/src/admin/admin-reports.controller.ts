import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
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
import { AdminReportsService } from './admin-reports.service';
import { UpdateAdminReportDto } from './dto/update-admin-report.dto';

@ApiTags('Admin - Reports')
@ApiCookieAuth('access_token')
@ApiUnauthorizedResponse({
  description: 'Missing or invalid access_token cookie',
})
@ApiForbiddenResponse({
  description: 'Administrator role required',
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin/reports')
export class AdminReportsController {
  constructor(
    private readonly adminReportsService: AdminReportsService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'List reports (GEN-09, GEN-10)',
    description: 'Returns a paginated list of reports, newest first.',
  })
  @ApiOkResponse({
    description: 'Paginated reports',
  })
  @ApiBadRequestResponse({
    description: 'Invalid pagination or sort parameters',
  })
  list(@Query() query: PaginationQueryDto) {
    return this.adminReportsService.listReports(query);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Dismiss a report or take moderation action (GEN-10)',
    description:
      'Accepts DISMISSED or ACTION_TAKEN. ACTION_TAKEN hides reported posts or comments.',
  })
  @ApiOkResponse({
    description: 'Report reviewed successfully',
  })
  @ApiBadRequestResponse({
    description: 'Invalid report ID or unsupported moderation action',
  })
  @ApiNotFoundResponse({
    description: 'Report or reported content not found',
  })
  @ApiConflictResponse({
    description: 'Report has already been reviewed',
  })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateAdminReportDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.adminReportsService.updateReport(
      admin.userId,
      id,
      dto,
    );
  }
}