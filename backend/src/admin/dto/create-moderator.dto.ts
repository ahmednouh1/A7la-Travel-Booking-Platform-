
import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsIn,
  IsMongoId,
  IsNotEmpty,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';
import {
  PASSWORD_MESSAGE,
  PASSWORD_MIN_LENGTH,
  PASSWORD_REGEX,
} from '../../auth/auth.constants';
import { Role } from '../../common/role.enum';

export const MODERATOR_ROLES = [Role.AIRLINE_MOD, Role.HOTEL_MOD] as const;
export type ModeratorRole = (typeof MODERATOR_ROLES)[number];

export class CreateModeratorDto {
  @ApiProperty({ example: 'moderator@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({
    description: `Minimum ${PASSWORD_MIN_LENGTH} characters. ${PASSWORD_MESSAGE}`,
    example: 'Str0ng!Passw0rd',
  })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  password: string;

  @ApiProperty({ example: 'Jane' })
  @IsString()
  @IsNotEmpty()
  firstName: string;

  @ApiProperty({ example: 'Doe' })
  @IsString()
  @IsNotEmpty()
  lastName: string;

  @ApiProperty({ enum: [...MODERATOR_ROLES], example: Role.AIRLINE_MOD })
  @IsIn([...MODERATOR_ROLES])
  role: ModeratorRole;

  @ApiProperty({
    description: 'ObjectId of the Airline (for AIRLINE_MOD) or Hotel (for HOTEL_MOD)',
    example: '507f1f77bcf86cd799439011',
  })
  @IsMongoId()
  assignedProviderId: string;
}
