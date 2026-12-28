import { IsEmail, IsNotEmpty, IsString, Matches, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @IsEmail({}, { message: 'อีเมลไม่ถูกต้องตามรูปแบบ (Invalid email format)' })
  @IsNotEmpty({ message: 'กรุณากรอกอีเมล (Email is required)' })
  email!: string;

  @IsString({ message: 'รหัส OTP ต้องเป็นข้อความ (OTP must be a string)' })
  @Matches(/^\d{6}$/, {
    message: 'รหัส OTP ต้องเป็นตัวเลข 6 หลัก (OTP must be 6 digits)',
  })
  otp!: string;

  @IsString({ message: 'รหัสผ่านใหม่ต้องเป็นข้อความ (New password must be a string)' })
  @MinLength(6, {
    message:
      'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร (New password must be at least 6 characters)',
  })
  newPassword!: string;
}
