import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MinLength } from 'class-validator';
import { PASSWORD_MESSAGE, PASSWORD_MIN_LENGTH, PASSWORD_REGEX } from '../auth.constants';

export class ChangePasswordDto {
  @ApiProperty({ example: 'Pass1234!' })
  @IsString()
  currentPassword: string;

  @ApiProperty({ example: 'NewPass5678!' })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  newPassword: string;
}
