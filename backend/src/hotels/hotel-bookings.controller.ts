
import {
  Controller,
  Post,
  Get,
  Body,
  UseGuards,
  Param,
} from '@nestjs/common';

import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { HotelsService } from './hotels.service';
import { CreateHotelBookingDto } from './dto/create-hotel-booking.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/current-user.decorator';
import type { AuthUser } from '../common/auth-user.interface';

@ApiTags('HotelBookings')
@Controller('hotel-bookings')
export class HotelBookingsController {
  constructor(private readonly hotelsService: HotelsService) {}

  // Create a hotel booking
  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Create a hotel booking' })
  async createBooking(
    @Body() dto: CreateHotelBookingDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.hotelsService.createBooking(dto, user.userId);
  }

  // Get all bookings belonging to the logged-in user
  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Get all bookings for the logged-in user',
  })
  async getUserBookings(
    @CurrentUser() user: AuthUser,
  ) {
    return this.hotelsService.getUserBookings(user.userId);
  }
  // Get one booking by ID
@Get(':id')
@UseGuards(JwtAuthGuard)
@ApiOperation({
  summary: 'Get a specific hotel booking by ID',
})
async getBookingById(
  @Param('id') bookingId: string,
  @CurrentUser() user: AuthUser,
) {
  return this.hotelsService.getBookingById(
    bookingId,
    user.userId,
  );
}
// Cancel a hotel booking
@Post(':id/cancel')
@UseGuards(JwtAuthGuard)
@ApiOperation({
  summary: 'Cancel a hotel booking and release held rooms',
})
async cancelBooking(
  @Param('id') bookingId: string,
  @CurrentUser() user: AuthUser,
) {
  return this.hotelsService.cancelBooking(
    bookingId,
    user.userId,
  );
}
}
