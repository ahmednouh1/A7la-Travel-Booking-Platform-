import { ApiProperty } from '@nestjs/swagger';

export class AdminBookingItemDto {
  @ApiProperty({ enum: ['FLIGHT', 'HOTEL'], example: 'FLIGHT' })
  bookingType: 'FLIGHT' | 'HOTEL';

  @ApiProperty({ example: '507f1f77bcf86cd799439011' })
  _id: string;

  @ApiProperty({ example: '507f1f77bcf86cd799439021' })
  userId: string;

  @ApiProperty({ example: '2026-11-20T10:00:00.000Z' })
  createdAt: Date;
}

export class PaginatedAdminBookingsDto {
  @ApiProperty({ type: [AdminBookingItemDto] })
  items: AdminBookingItemDto[];

  @ApiProperty({ example: 35 })
  total: number;

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 10 })
  limit: number;

  @ApiProperty({ example: 4 })
  pages: number;
}