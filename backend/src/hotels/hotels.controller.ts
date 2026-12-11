
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Delete,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';

import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { HotelsService } from './hotels.service';
import { CreateHotelDto } from './dto/create-hotel.dto';
import { UpdateHotelDto } from './dto/update-hotel.dto';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { ManageAvailabilityDto } from './dto/manage-availability.dto';
import { UpdateHotelPolicyDto } from './dto/update-hotel-policy.dto';
import { SearchHotelsDto } from './dto/search-hotels.dto';
import { SearchAvailableRoomsDto } from './dto/search-available-rooms.dto';

import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/current-user.decorator';
import type { AuthUser } from '../common/auth-user.interface';
import { Role } from '../common/role.enum';

@ApiTags('Hotels')
@Controller('hotels')
export class HotelsController {
  constructor(private readonly hotelsService: HotelsService) {}

  // HTL-11, HTL-12: Search hotels
  @Get('search')
  @ApiOperation({ summary: 'Search hotels by destination, dates and guests' })
  async search(@Query() query: SearchHotelsDto) {
    return this.hotelsService.search(query);
  }

  // HTL-15: Get available rooms in a specific hotel
  @Get(':id/rooms/available')
  @ApiOperation({ summary: 'Get available rooms in a hotel' })
  async getAvailableRooms(
    @Param('id') hotelId: string,
    @Query() query: SearchAvailableRoomsDto,
  ) {
    return this.hotelsService.getAvailableRooms(hotelId, query);
  }

  // Get all hotels
  @Get()
  @ApiOperation({ summary: 'Get all hotels' })
  async findAll() {
    return this.hotelsService.findAll();
  }

  // NEW (Milestone 2): list ALL rooms of a hotel for the moderator dashboard
  @Get(':id/rooms')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'List all rooms of a hotel (moderator/admin)' })
  async getHotelRooms(
    @Param('id') hotelId: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.checkHotelAccess(hotelId, user);
    return this.hotelsService.getHotelRooms(hotelId);
  }

  // Get hotel availability
  @Get(':id/availability')
  @ApiOperation({ summary: 'Get availability for all rooms in a hotel' })
  async getHotelAvailability(@Param('id') hotelId: string) {
    return this.hotelsService.getHotelAvailability(hotelId);
  }

  // Get hotel policies
  @Get(':id/policies')
  @ApiOperation({ summary: 'Get hotel policies' })
  async getHotelPolicy(@Param('id') hotelId: string) {
    return this.hotelsService.getHotelPolicy(hotelId);
  }

  // HTL-22: Get reservations for a hotel
  @Get(':id/reservations')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get all reservations for a hotel' })
  async getHotelReservations(
    @Param('id') hotelId: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.checkHotelAccess(hotelId, user);

    return this.hotelsService.getHotelReservations(hotelId);
  }

  // HTL-02: Get hotel by ID
  @Get(':id')
  @ApiOperation({ summary: 'Get a hotel by ID' })
  async findById(@Param('id') id: string) {
    return this.hotelsService.findById(id);
  }

  // HTL-01: Create hotel (admin only)
  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Create a hotel' })
  async create(
    @Body() dto: CreateHotelDto,
    @CurrentUser() user: AuthUser,
  ) {
    if (user.role !== Role.ADMIN) {
      throw new ForbiddenException(
        'Only administrators can create hotels',
      );
    }

    return this.hotelsService.create(dto, user.userId);
  }

  // HTL-01: Update hotel details
  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Update hotel details' })
  async updateHotel(
    @Param('id') hotelId: string,
    @Body() dto: UpdateHotelDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.checkHotelAccess(hotelId, user);
    return this.hotelsService.updateHotel(hotelId, dto);
  }

  // HTL-03: Add room
  @Post(':id/rooms')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Add a room to a hotel' })
  async addRoom(
    @Param('id') hotelId: string,
    @Body() dto: CreateRoomDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.checkHotelAccess(hotelId, user);
    return this.hotelsService.addRoom(hotelId, dto);
  }

  // HTL-05: Update room
  @Patch(':id/rooms/:roomId')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Update a room' })
  async updateRoom(
    @Param('id') hotelId: string,
    @Param('roomId') roomId: string,
    @Body() dto: UpdateRoomDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.checkHotelAccess(hotelId, user);
    return this.hotelsService.updateRoom(hotelId, roomId, dto);
  }

  // HTL-06: Delete room
  @Delete(':id/rooms/:roomId')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Delete a room' })
  async deleteRoom(
    @Param('id') hotelId: string,
    @Param('roomId') roomId: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.checkHotelAccess(hotelId, user);
    return this.hotelsService.deleteRoom(hotelId, roomId);
  }

  // HTL-04: Add room availability
  @Post(':id/rooms/:roomId/availability')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Manage room availability' })
  async manageAvailability(
    @Param('id') hotelId: string,
    @Param('roomId') roomId: string,
    @Body() dto: ManageAvailabilityDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.checkHotelAccess(hotelId, user);
    return this.hotelsService.manageAvailability(hotelId, roomId, dto);
  }

  // HTL-05, HTL-06: Update room availability and blocked dates
  @Patch(':id/rooms/:roomId/availability')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Update room availability and blocked dates' })
  async updateAvailability(
    @Param('id') hotelId: string,
    @Param('roomId') roomId: string,
    @Body() dto: ManageAvailabilityDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.checkHotelAccess(hotelId, user);
    return this.hotelsService.manageAvailability(hotelId, roomId, dto);
  }

  // HTL-09, HTL-10: Update hotel policies
  @Put(':id/policies')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Create or update hotel policies' })
  async updateHotelPolicy(
    @Param('id') hotelId: string,
    @Body() dto: UpdateHotelPolicyDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.checkHotelAccess(hotelId, user);
    return this.hotelsService.updateHotelPolicy(hotelId, dto);
  }

  // Check whether the user can manage this hotel
  private async checkHotelAccess(
    hotelId: string,
    user: AuthUser,
  ) {
    const hotel = await this.hotelsService.findById(hotelId);

    if (user.role === Role.ADMIN) {
      return;
    }

    if (
      user.role === Role.HOTEL_MOD &&
      user.providerId &&
      // a hotel moderator is assigned to the hotel itself (providerId = hotel id), not to its creator
      String((hotel as any)._id ?? (hotel as any).id) === user.providerId
    ) {
      return;
    }

    throw new ForbiddenException(
      'You can only manage your assigned hotel',
    );
  }
}
