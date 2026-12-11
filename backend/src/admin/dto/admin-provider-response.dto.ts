import { ApiProperty } from '@nestjs/swagger';

export class AdminProviderStatusResponseDto {
  @ApiProperty({ example: 'Airline deactivated' })
  message: string;

  @ApiProperty({ enum: ['airline', 'hotel'] })
  providerType: string;

  @ApiProperty({ example: '507f1f77bcf86cd799439011' })
  providerId: string;

  @ApiProperty({ example: 'Sky Air' })
  name: string;

  @ApiProperty({
    description: 'Airline: isActive boolean. Hotel: ACTIVE or INACTIVE.',
    oneOf: [{ type: 'boolean' }, { type: 'string' }],
    example: true,
  })
  previousStatus: boolean | string;

  @ApiProperty({
    oneOf: [{ type: 'boolean' }, { type: 'string' }],
    example: false,
  })
  newStatus: boolean | string;

  @ApiProperty({ description: 'Users notified successfully (always 0 on reactivation)', example: 3 })
  notificationsSent: number;

  @ApiProperty({ description: 'Notifications that failed (always 0 on reactivation)', example: 0 })
  notificationsFailed: number;
}

export class AdminProviderListItemDto {
  @ApiProperty({ enum: ['airline', 'hotel'] })
  providerType: 'airline' | 'hotel';

  @ApiProperty({ example: '507f1f77bcf86cd799439011' })
  id: string;

  @ApiProperty({ example: 'Sky Air' })
  name: string;

  @ApiProperty({ description: 'Airline: isActive. Hotel: status is ACTIVE.', example: true })
  isActive: boolean;
}

export class AdminProviderListDto {
  @ApiProperty({ type: [AdminProviderListItemDto] })
  items: AdminProviderListItemDto[];

  @ApiProperty({ example: 12 })
  total: number;
}