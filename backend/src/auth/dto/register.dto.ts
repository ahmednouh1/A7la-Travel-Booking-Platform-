import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, Matches, MinLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'kero@test.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'Pass1234!' })
  @IsString()
  @MinLength(8)
  @Matches(/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
    message: 'Password must contain an uppercase letter, a lowercase letter and a number',
  })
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