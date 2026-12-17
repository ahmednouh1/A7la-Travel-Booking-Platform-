import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/current-user.decorator';
import type { AuthUser } from '../common/auth-user.interface';
import { CreateFlightBookingDto } from './dto/create-flight-booking.dto';
import { CreateFlightHoldDto } from './dto/create-flight-hold.dto';
import { FlightBookingsService } from './flight-bookings.service';
import { ChooseSeatDto } from './dto/choose-seat.dto';
import { FlightSeatsService } from './seats/flight-seats.service';

@ApiTags('FlightBookings')
@Controller('flight-bookings')
@UseGuards(JwtAuthGuard)
export class FlightBookingsController {
  constructor(
    private readonly flightBookingsService: FlightBookingsService,
    private readonly flightSeats: FlightSeatsService,
  ) {}

  @Post('hold')
  @ApiOperation({ summary: 'Temporarily hold seats for a flight' })
  createHold(@Body() dto: CreateFlightHoldDto, @CurrentUser() user: AuthUser) {
    return this.flightBookingsService.createHold(dto, user);
  }

  @Post()
  @ApiOperation({ summary: 'Add passenger details to a held flight booking' })
  createBooking(@Body() dto: CreateFlightBookingDto, @CurrentUser() user: AuthUser) {
    return this.flightBookingsService.createBooking(dto, user);
  }

  @Get()
  @ApiOperation({ summary: 'List the current user flight bookings' })
  getMyBookings(@CurrentUser() user: AuthUser) {
    return this.flightBookingsService.getMyBookings(user.userId);
  }

  @Get(':id/e-ticket')
  @ApiOperation({ summary: 'Get the e-ticket for a confirmed booking' })
  getETicket(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.flightBookingsService.getETicket(id, user.userId);
  }

  @Get(':id/seats')
  @ApiOperation({ summary: 'Seat map of my cabin, with free, taken and my seats (FLT-28, optional)' })
  getSeatMap(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.flightSeats.getSeatMap(id, user.userId);
  }

  @Patch(':id/seat')
  @ApiOperation({ summary: 'Choose or change the seat of one passenger of my confirmed booking (FLT-28, optional)' })
  chooseSeat(@Param('id') id: string, @Body() dto: ChooseSeatDto, @CurrentUser() user: AuthUser) {
    return this.flightSeats.chooseSeat(id, user.userId, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one flight booking owned by the current user' })
  getBooking(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.flightBookingsService.getBooking(id, user.userId);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancel a flight booking using the airline cancellation policy' })
  cancelBooking(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.flightBookingsService.cancelBooking(id, user.userId);
  }
}
