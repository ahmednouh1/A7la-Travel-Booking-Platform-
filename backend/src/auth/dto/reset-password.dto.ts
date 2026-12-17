import { ApiProperty } from '@nestjs/swagger';
import {
  IsHexadecimal,
  IsString,
  Length,
  Matches,
  MinLength,
} from 'class-validator';
import {
  PASSWORD_MESSAGE,
  PASSWORD_MIN_LENGTH,
  PASSWORD_REGEX,
} from '../auth.constants';

export class ResetPasswordDto {
  @ApiProperty({ description: 'The token from the reset link in the email' })
  @IsString()
  @Length(64, 64, { message: 'This reset link is invalid' })
  @IsHexadecimal({ message: 'This reset link is invalid' })
  token: string;

  @ApiProperty({ example: 'NewPass5678!' })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  newPassword: string;
}
