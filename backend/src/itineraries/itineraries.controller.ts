import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth-user.interface';
import type { Response } from 'express';
import { CurrentUser } from '../common/current-user.decorator';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import { Auth } from './auth.decorator';
import { AttachBookingDto, BudgetSummaryQueryDto, CreateItineraryDto, SearchPublicDto, UpdateItineraryDto } from './dto/itinerary.dto';
import { IdParams } from './dto/params.dto';
import { BudgetSummaryService } from './services/budget-summary.service';
import { ItinerariesService } from './services/itineraries.service';
import { PublicItinerariesService } from './services/public-itineraries.service';
import { ItineraryBonusesService } from './services/itinerary-bonuses.service';
import { SearchHotelsDto } from '../hotels/dto/search-hotels.dto';

/** No login needed. Registered BEFORE the private controller so "public" is never read as an id. */
@ApiTags('Itineraries (public)')
@Controller('itineraries/public')
export class PublicItinerariesController {
  constructor(private readonly publicService: PublicItinerariesService) {}

  @Get('search')
  @ApiOperation({ summary: 'Search public itineraries (ITN-20, ITN-21)' })
  search(@Query() query: SearchPublicDto) { return this.publicService.search(query); }

  @Get(':id')
  @ApiOperation({ summary: 'View a public itinerary (ITN-21)' })
  getOne(@Param() params: IdParams) { return this.publicService.getOne(params.id); }
}

@ApiTags('Itineraries')
@Auth()
@Controller('itineraries')
export class ItinerariesController {
  constructor(
    private readonly itineraries: ItinerariesService,
    private readonly summaries: BudgetSummaryService,
    private readonly publicService: PublicItinerariesService,
    private readonly bonuses: ItineraryBonusesService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create an itinerary (ITN-01)' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateItineraryDto) { return this.itineraries.create(dto, user); }

  @Get()
  @ApiOperation({ summary: 'List my itineraries (ITN-03)' })
  listMine(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) { return this.itineraries.listMine(user, query); }

  @Get(':id')
  @ApiOperation({ summary: 'Get one of my itineraries (ITN-03)' })
  getOne(@Param() params: IdParams, @CurrentUser() user: AuthUser) { return this.itineraries.findOwned(params.id, user); }

  @Patch(':id')
  @ApiOperation({ summary: 'Update itinerary or make it public/private (ITN-01, ITN-20)' })
  update(@Param() params: IdParams, @Body() dto: UpdateItineraryDto, @CurrentUser() user: AuthUser) {
    return this.itineraries.update(params.id, dto, user);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete itinerary (ITN-01)' })
  remove(@Param() params: IdParams, @CurrentUser() user: AuthUser) { return this.itineraries.remove(params.id, user); }

  @Get(':id/budget-summary')
  @ApiOperation({ summary: 'Budget totals converted with FXRatesAPI (ITN-14, ITN-18)' })
  summary(@Param() params: IdParams, @Query() query: BudgetSummaryQueryDto, @CurrentUser() user: AuthUser) {
    return this.summaries.summary(params.id, query.currency, user);
  }

  @Get(':id/flights')
  @ApiOperation({ summary: 'Search flights from itinerary context (ITN-26)' })
  searchFlights(@Param() params: IdParams, @Query() query: Record<string, string | undefined>, @CurrentUser() user: AuthUser) {
    return this.itineraries.searchFlights(params.id, query, user);
  }

  @Get(':id/hotels')
  @ApiOperation({ summary: 'Search hotels from itinerary context (ITN-25)' })
  searchHotels(@Param() params: IdParams, @Query() query: SearchHotelsDto, @CurrentUser() user: AuthUser) {
    return this.itineraries.searchHotels(params.id, query, user);
  }

  @Post(':id/clone')
  @ApiOperation({ summary: 'Clone into my private copy, keeping attribution (ITN-21)' })
  clone(@Param() params: IdParams, @CurrentUser() user: AuthUser) { return this.publicService.clone(params.id, user); }

  @Post(':id/bookings')
  @ApiOperation({ summary: 'Attach a confirmed booking to my itinerary (ITN-27 optional)' })
  attachBooking(@Param() params: IdParams, @Body() dto: AttachBookingDto, @CurrentUser() user: AuthUser) {
    return this.bonuses.attachBooking(params.id, dto, user);
  }

  @Get(':id/pdf')
  @ApiOperation({ summary: 'Export itinerary as PDF (ITN-28 optional)' })
  async pdf(@Param() params: IdParams, @CurrentUser() user: AuthUser, @Res() res: Response) {
    const pdf = await this.bonuses.createPdf(params.id, user);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="itinerary-${params.id}.pdf"`);
    res.send(pdf);
  }
}
