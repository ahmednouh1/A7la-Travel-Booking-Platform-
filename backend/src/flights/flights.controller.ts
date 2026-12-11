import { Body, Controller, Get, Param, Patch, Post, Put, Query, Res, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { FlightsService } from './flights.service';
import { CreateAirlineDto, UpdateAirlineDto } from './dto/airline.dto';
import { CreateCabinDto, CreateFlightDto, UpdateCabinDto, UpdateFlightDto } from './dto/flight.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles } from '../common/roles.decorator';
import { Role } from '../common/role.enum';
import { CurrentUser } from '../common/current-user.decorator';
import type { AuthUser } from '../common/auth-user.interface';

@ApiTags('Airlines & Flights')
@ApiCookieAuth('access_token')
@Controller()
export class FlightsController {
  constructor(private readonly service: FlightsService) {}

  @Post('airlines')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  createAirline(@Body() dto: CreateAirlineDto) { return this.service.createAirline(dto); }

  @Get('airlines/:id')
  getAirline(@Param('id') id: string) { return this.service.getAirline(id); }

  @Patch('airlines/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.AIRLINE_MOD)
  updateAirline(@Param('id') id: string, @Body() dto: UpdateAirlineDto, @CurrentUser() user: AuthUser) {
    return this.service.updateAirline(id, dto, user);
  }

  @Get('airlines/:id/flights')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.AIRLINE_MOD)
  @ApiOperation({ summary: "List an airline's flights for its moderator dashboard (FLT-03, FLT-05)" })
  listAirlineFlights(@Param('id') id: string, @Query() query: Record<string, string | undefined>, @CurrentUser() user: AuthUser) {
    return this.service.listAirlineFlights(id, query, user);
  }

  @Get('airports')
  listAirports(@Query() query: any) { return this.service.listAirports(query); }

  @Post('flights')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.AIRLINE_MOD)
  createFlight(@Body() dto: CreateFlightDto, @CurrentUser() user: AuthUser) {
    return this.service.createFlight(dto, user);
  }

  @Get('flights/search')
  search(@Query() query: Record<string, string | undefined>) { return this.service.search(query); }

  @Get('flights/:id/bookings')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.AIRLINE_MOD)
  bookings(@Param('id') id: string, @CurrentUser() user: AuthUser) { return this.service.bookings(id, user); }

  @Get('flights/:id/passengers/export')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.AIRLINE_MOD)
  async exportPassengers(@Param('id') id: string, @CurrentUser() user: AuthUser, @Res() res: Response) {
    const csv = await this.service.passengerExport(id, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="flight-${id}-passengers.csv"`);
    return res.send(csv);
  }

  @Get('flights/:id')
  getFlight(@Param('id') id: string) { return this.service.getFlight(id); }

  @Patch('flights/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.AIRLINE_MOD)
  updateFlight(@Param('id') id: string, @Body() dto: UpdateFlightDto, @CurrentUser() user: AuthUser) {
    return this.service.updateFlight(id, dto, user);
  }

  @Post('flights/:id/cancel')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.AIRLINE_MOD)
  cancelFlight(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.cancelFlight(id, user);
  }

  @Post('flights/:id/cabins')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.AIRLINE_MOD)
  addCabin(@Param('id') id: string, @Body() dto: CreateCabinDto, @CurrentUser() user: AuthUser) {
    return this.service.addCabin(id, dto, user);
  }

  @Patch('flights/:id/cabins/:cabinId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.AIRLINE_MOD)
  updateCabin(@Param('id') id: string, @Param('cabinId') cabinId: string, @Body() dto: UpdateCabinDto, @CurrentUser() user: AuthUser) {
    return this.service.updateCabin(id, cabinId, dto, user);
  }

  @Put('airlines/:id/baggage-policy')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.AIRLINE_MOD)
  updateBaggage(@Param('id') id: string, @Body() policy: Record<string, unknown>, @CurrentUser() user: AuthUser) {
    return this.service.updateAirline(id, { baggagePolicy: policy }, user);
  }

  @Put('airlines/:id/cancellation-policy')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.AIRLINE_MOD)
  updateCancellation(@Param('id') id: string, @Body() policy: Record<string, unknown>, @CurrentUser() user: AuthUser) {
    return this.service.updateAirline(id, { cancellationPolicy: policy }, user);
  }
}
