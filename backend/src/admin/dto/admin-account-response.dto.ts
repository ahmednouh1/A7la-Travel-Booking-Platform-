import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role } from '../../common/role.enum';
import { UserStatus } from '../../users/schemas/user.schema';

export class AdminAccountDto {
  @ApiProperty({ example: '507f1f77bcf86cd799439011' })
  id: string;

  @ApiProperty({ example: 'jane@example.com' })
  email: string;

  @ApiProperty()
  firstName: string;

  @ApiProperty()
  lastName: string;

  @ApiProperty({ enum: Role })
  role: Role;

  @ApiProperty({ enum: UserStatus })
  status: UserStatus;

  @ApiProperty({ type: String, nullable: true })
  assignedProviderId: string | null;

  @ApiPropertyOptional({ type: Date })
  createdAt?: Date;

  @ApiPropertyOptional({ type: Date })
  updatedAt?: Date;
}

export class PaginatedAdminAccountsDto {
  @ApiProperty({ type: [AdminAccountDto] })
  items: AdminAccountDto[];

  @ApiProperty({ example: 42 })
  total: number;

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 10 })
  limit: number;

  @ApiProperty({ example: 5 })
  pages: number;
}

export class AccountStatusChangeResponseDto {
  @ApiProperty({ example: 'Account suspended' })
  message: string;

  @ApiProperty({ enum: UserStatus })
  previousStatus: UserStatus;

  @ApiProperty({ type: AdminAccountDto })
  account: AdminAccountDto;
}