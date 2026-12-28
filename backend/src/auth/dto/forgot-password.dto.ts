import { IsEmail, IsNotEmpty } from 'class-validator';

export class ForgotPasswordDto {
  @IsEmail({}, { message: 'อีเมลไม่ถูกต้องตามรูปแบบ (Invalid email format)' })
  @IsNotEmpty({ message: 'กรุณากรอกอีเมล (Email is required)' })
  email!: string;
}
