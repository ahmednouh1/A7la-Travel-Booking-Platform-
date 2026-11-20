import { Body, Controller, Delete, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth-user.interface';
import { CurrentUser } from '../common/current-user.decorator';
import { Auth } from './auth.decorator';
import { DaysService } from './services/days.service';
import { CreateDayDto, ReorderDaysDto, UpdateDayDto } from './dto/itinerary.dto';
import { IdParams } from './dto/params.dto';
import { ParseMongoIdPipe } from '../common/parse-mongo-id.pipe';

@ApiTags('Itinerary days')
@Auth()
@Controller('itineraries/:id/days')
export class DaysController {
  constructor(private readonly days: DaysService) {}

  @Post()
  @ApiOperation({ summary: 'Add a day (ITN-05)' })
  add(@Param() p: IdParams, @Body() dto: CreateDayDto, @CurrentUser() user: AuthUser) { return this.days.add(p.id, dto, user); }

  // must stay above ':dayId' so "reorder" is not treated as a day id
  @Patch('reorder')
  @ApiOperation({ summary: 'Reorder days; numbers and dates follow (ITN-08)' })
  reorder(@Param() p: IdParams, @Body() dto: ReorderDaysDto, @CurrentUser() user: AuthUser) { return this.days.reorder(p.id, dto, user); }

  @Patch(':dayId')
  @ApiOperation({ summary: 'Edit a day (ITN-05)' })
  update(
    @Param('id', ParseMongoIdPipe) id: string,
    @Param('dayId', ParseMongoIdPipe) dayId: string,
    @Body() dto: UpdateDayDto,
    @CurrentUser() user: AuthUser,
  ) { return this.days.update(id, dayId, dto, user); }

  @Delete(':dayId')
  @ApiOperation({ summary: 'Delete a day; renumber and re-date the rest (ITN-07)' })
  remove(
    @Param('id', ParseMongoIdPipe) id: string,
    @Param('dayId', ParseMongoIdPipe) dayId: string,
    @CurrentUser() user: AuthUser,
  ) { return this.days.remove(id, dayId, user); }
}