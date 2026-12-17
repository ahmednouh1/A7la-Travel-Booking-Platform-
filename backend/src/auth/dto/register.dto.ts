import { ApiProperty } from '@nestjs/swagger';
import { Equals, IsEmail, IsNotEmpty, IsString, Matches, MinLength } from 'class-validator';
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

  // ACC-01: the user must accept the terms of service and privacy policy
  @ApiProperty({ example: true, description: 'Must be true: accepts the terms of service and privacy policy' })
  @Equals(true, { message: 'You must accept the terms of service and privacy policy' })
  acceptTerms: boolean;
}
