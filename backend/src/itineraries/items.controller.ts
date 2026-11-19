import { Body, Controller, Delete, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth-user.interface';
import { CurrentUser } from '../common/current-user.decorator';
import { Auth } from './auth.decorator';
import { DayItemsService } from './services/day-items.service';
import { CreateActivityDto, CreateBudgetDto, CreateTransportCostDto, UpdateActivityDto, UpdateBudgetDto, UpdateTransportCostDto } from './dto/items.dto';
import { DayParams, IdParams } from './dto/params.dto';
import { TransportCostsService } from './services/transport-costs.service';

@ApiTags('Itinerary activities')
@Auth()
@Controller()
export class ActivitiesController {
  constructor(private readonly items: DayItemsService) {}

  @Post('itineraries/:id/days/:dayId/activities')
  @ApiOperation({ summary: 'Add an activity to a day (ITN-10)' })
  add(@Param() p: DayParams, @Body() dto: CreateActivityDto, @CurrentUser() user: AuthUser) { return this.items.add('activities', p.id, p.dayId, dto, user); }

  @Patch('activities/:id')
  @ApiOperation({ summary: 'Edit an activity (ITN-10)' })
  update(@Param() p: IdParams, @Body() dto: UpdateActivityDto, @CurrentUser() user: AuthUser) { return this.items.update('activities', p.id, dto, user); }

  @Delete('activities/:id')
  @ApiOperation({ summary: 'Delete an activity (ITN-10)' })
  remove(@Param() p: IdParams, @CurrentUser() user: AuthUser) { return this.items.remove('activities', p.id, user); }
}

@ApiTags('Itinerary budgets')
@Auth()
@Controller()
export class BudgetsController {
  constructor(private readonly items: DayItemsService) {}

  @Post('itineraries/:id/days/:dayId/budgets')
  @ApiOperation({ summary: 'Add a budget entry to a day (ITN-14)' })
  add(@Param() p: DayParams, @Body() dto: CreateBudgetDto, @CurrentUser() user: AuthUser) { return this.items.add('budgets', p.id, p.dayId, dto, user); }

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