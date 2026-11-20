import {
  Controller,
  Delete,
  Param,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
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
import { AdminReportsService } from './admin-reports.service';

@ApiTags('Admin - Content')
@ApiCookieAuth('access_token')
@ApiUnauthorizedResponse({
  description: 'Missing or invalid access_token cookie',
})
@ApiForbiddenResponse({
  description: 'Administrator role required',
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin/content')
export class AdminContentController {
  constructor(
    private readonly adminReportsService: AdminReportsService,
  ) {}

  @Delete(':type/:id')
  @ApiOperation({
    summary: 'Delete reported content (GEN-10)',
    description:
      'Permanently deletes a post or comment using the existing blog moderation service.',
  })
  @ApiParam({
    name: 'type',
    enum: ['POST', 'COMMENT'],
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB ObjectId of the content',
    example: '507f1f77bcf86cd799439011',
  })
  @ApiOkResponse({
    description: 'Content deleted successfully',
  })
  @ApiBadRequestResponse({
    description: 'Unsupported content type or invalid ID',
  })
  @ApiNotFoundResponse({
    description: 'Content not found',
  })
  delete(
    @Param('type') type: string,
    @Param('id') id: string,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.adminReportsService.deleteContent(
      admin.userId,
      type,
      id,
    );
  }
}