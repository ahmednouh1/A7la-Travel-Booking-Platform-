
import { ApiProperty } from '@nestjs/swagger';
import { Role } from '../../common/role.enum';
import { UserStatus } from '../../users/schemas/user.schema';

export class AdminModeratorResponseDto {
  @ApiProperty({ example: '507f1f77bcf86cd799439012' })
  id: string;

  @ApiProperty({ example: 'moderator@example.com' })
  email: string;

  @ApiProperty({ example: 'Jane' })
  firstName: string;

  @ApiProperty({ example: 'Doe' })
  lastName: string;

  @ApiProperty({ enum: Role })
  role: Role;

  @ApiProperty({ enum: UserStatus })
  status: UserStatus;

  @ApiProperty({ example: '507f1f77bcf86cd799439011' })
  assignedProviderId: string;
}
