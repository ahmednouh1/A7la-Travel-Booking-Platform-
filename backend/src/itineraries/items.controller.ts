import { Body, Controller, Delete, Get, Param, Patch, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth-user.interface';
import { CurrentUser } from '../common/current-user.decorator';
import { Auth } from './auth.decorator';
import { DayItemsService } from './services/day-items.service';
import { CreateActivityDto, CreateBudgetDto, CreateTransportCostDto, UpdateActivityDto, UpdateBudgetDto, UpdateTransportCostDto } from './dto/items.dto';
import { IdParams } from './dto/params.dto';
import { TransportCostsService } from './services/transport-costs.service';
import { ParseMongoIdPipe } from '../common/parse-mongo-id.pipe';
import { MAX_IMAGE_BYTES } from '../uploads/upload.constants';

@ApiTags('Itinerary activities')
@Auth()
@Controller()
export class ActivitiesController {
  constructor(private readonly items: DayItemsService) {}

  @Post('itineraries/:id/days/:dayId/activities')
  @ApiOperation({ summary: 'Add an activity to a day (ITN-10)' })
  add(
    @Param('id', ParseMongoIdPipe) id: string,
    @Param('dayId', ParseMongoIdPipe) dayId: string,
    @Body() dto: CreateActivityDto,
    @CurrentUser() user: AuthUser,
  ) { return this.items.add('activities', id, dayId, dto, user); }

  @Patch('activities/:id')
  @ApiOperation({ summary: 'Edit an activity (ITN-10)' })
  update(@Param() p: IdParams, @Body() dto: UpdateActivityDto, @CurrentUser() user: AuthUser) { return this.items.update('activities', p.id, dto, user); }

  @Delete('activities/:id')
  @ApiOperation({ summary: 'Delete an activity (ITN-10)' })
  remove(@Param() p: IdParams, @CurrentUser() user: AuthUser) { return this.items.remove('activities', p.id, user); }

  @Post('activities/:id/images')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({ summary: 'Add an activity image: JPG/PNG, max 5 MB, max 5 (ITN-12, GEN-08)' })
  @ApiResponse({ status: 400, description: 'Invalid image or activity already has 5 images' })
  @ApiResponse({ status: 413, description: 'File larger than 5 MB' })
  addImage(
    @Param('id', ParseMongoIdPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
  ) {
    return this.items.addActivityImage(id, file, user);
  }

  @Delete('activities/:id/images/:imageId')
  @ApiOperation({ summary: 'Delete an activity image (ITN-12)' })
  @ApiResponse({ status: 404, description: 'Activity or image not found' })
  removeImage(
    @Param('id', ParseMongoIdPipe) id: string,
    @Param('imageId', ParseMongoIdPipe) imageId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.items.removeActivityImage(id, imageId, user);
  }
}

@ApiTags('Itinerary budgets')
@Auth()
@Controller()
export class BudgetsController {
  constructor(private readonly items: DayItemsService) {}

  @Post('itineraries/:id/days/:dayId/budgets')
  @ApiOperation({ summary: 'Add a budget entry to a day (ITN-14)' })
  add(
    @Param('id', ParseMongoIdPipe) id: string,
    @Param('dayId', ParseMongoIdPipe) dayId: string,
    @Body() dto: CreateBudgetDto,
    @CurrentUser() user: AuthUser,
  ) { return this.items.add('budgets', id, dayId, dto, user); }

  @Patch('budgets/:id')
  @ApiOperation({ summary: 'Edit a budget entry (ITN-14)' })
  update(@Param() p: IdParams, @Body() dto: UpdateBudgetDto, @CurrentUser() user: AuthUser) { return this.items.update('budgets', p.id, dto, user); }

  @Delete('budgets/:id')
  @ApiOperation({ summary: 'Delete a budget entry (ITN-14)' })
  remove(@Param() p: IdParams, @CurrentUser() user: AuthUser) { return this.items.remove('budgets', p.id, user); }
}

@ApiTags('Itinerary transport costs')
@Auth()
@Controller()
export class TransportCostsController {
  constructor(private readonly costs: TransportCostsService) {}

  @Get('itineraries/:id/transport-costs')
  @ApiOperation({ summary: 'List intercity transport costs (ITN-16)' })
  list(@Param() p: IdParams, @CurrentUser() user: AuthUser) { return this.costs.list(p.id, user); }

  @Post('itineraries/:id/transport-costs')
  @ApiOperation({ summary: 'Add an intercity transport cost (ITN-16)' })
  add(@Param() p: IdParams, @Body() dto: CreateTransportCostDto, @CurrentUser() user: AuthUser) { return this.costs.add(p.id, dto, user); }

  @Patch('transport-costs/:id')
  @ApiOperation({ summary: 'Edit a transport cost (ITN-16)' })
  update(@Param() p: IdParams, @Body() dto: UpdateTransportCostDto, @CurrentUser() user: AuthUser) { return this.costs.update(p.id, dto, user); }

  @Delete('transport-costs/:id')
  @ApiOperation({ summary: 'Delete a transport cost (ITN-16)' })
  remove(@Param() p: IdParams, @CurrentUser() user: AuthUser) { return this.costs.remove(p.id, user); }
}