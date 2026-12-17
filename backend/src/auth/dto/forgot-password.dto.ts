import { ApiProperty } from '@nestjs/swagger';
import { IsEmail } from 'class-validator';

export class ForgotPasswordDto {
  @ApiProperty({ example: 'kero@test.com' })
  @IsEmail({}, { message: 'Enter a valid email address' })
  email: string;
}
