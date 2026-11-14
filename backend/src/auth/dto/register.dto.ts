import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, Matches, MinLength } from 'class-validator';
import { PASSWORD_MESSAGE, PASSWORD_MIN_LENGTH, PASSWORD_REGEX } from '../auth.constants';

export class RegisterDto {
  @ApiProperty({ example: 'kero@test.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'Pass1234!' })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  password: string;

  @ApiProperty({ example: 'Kero' })
  @IsString()
  @IsNotEmpty()
  firstName: string;

  @ApiProperty({ example: 'Bassem' })
  @IsString()
  @IsNotEmpty()
  lastName: string;
}
