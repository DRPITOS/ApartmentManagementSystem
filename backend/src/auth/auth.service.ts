import { randomInt } from 'node:crypto';
import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  NotFoundException,
  BadRequestException,
  HttpException,
  HttpStatus,
  ServiceUnavailableException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service.js';
import { RedisCacheService } from '../cache/redis-cache.service.js';
import { MailService } from '../mail/mail.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';

const RESET_OTP_TTL_SECONDS = 600; // 10 minutes
const RESET_OTP_COOLDOWN_SECONDS = 60; // 1 minute between OTP requests
const RESET_OTP_MAX_ATTEMPTS = 5;

interface PasswordResetOtpRecord {
  ownerId: string;
  otpHash: string;
  expiresAt: number;
  attempts: number;
}

interface PasswordResetCooldownRecord {
  retryAvailableAt: number;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly cache: RedisCacheService,
    private readonly mailService: MailService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.prisma.owner.findUnique({
      where: { email: dto.email.toLowerCase().trim() },
    });

    if (existing) {
      throw new ConflictException('อีเมลนี้ถูกใช้งานแล้วในระบบ (Email already exists)');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);

    const owner = await this.prisma.owner.create({
      data: {
        email: dto.email.toLowerCase().trim(),
        password: hashedPassword,
        name: dto.name.trim(),
        phoneNumber: dto.phoneNumber?.trim() || null,
      },
      select: {
        id: true,
        email: true,
        name: true,
        phoneNumber: true,
        createdAt: true,
      },
    });

    const token = await this.jwtService.signAsync({
      sub: owner.id,
      email: owner.email,
      name: owner.name,
    });

    return {
      message: 'ลงทะเบียนสำเร็จ (Registered successfully)',
      owner,
      accessToken: token,
    };
  }

  async login(dto: LoginDto) {
    const email = dto.email.toLowerCase().trim();
    const owner = await this.prisma.owner.findUnique({
      where: { email },
    });

    if (!owner) {
      throw new UnauthorizedException('อีเมลหรือรหัสผ่านไม่ถูกต้อง (Invalid email or password)');
    }

    const isMatch = await bcrypt.compare(dto.password, owner.password);
    if (!isMatch) {
      throw new UnauthorizedException('อีเมลหรือรหัสผ่านไม่ถูกต้อง (Invalid email or password)');
    }

    const token = await this.jwtService.signAsync({
      sub: owner.id,
      email: owner.email,
      name: owner.name,
    });

    return {
      message: 'เข้าสู่ระบบสำเร็จ (Login successful)',
      owner: {
        id: owner.id,
        email: owner.email,
        name: owner.name,
        phoneNumber: owner.phoneNumber,
        createdAt: owner.createdAt,
      },
      accessToken: token,
    };
  }

  async getProfile(ownerId: string) {
    const owner = await this.prisma.owner.findUnique({
      where: { id: ownerId },
      select: {
        id: true,
        email: true,
        name: true,
        phoneNumber: true,
        createdAt: true,
        _count: {
          select: { apartments: true },
        },
      },
    });

    if (!owner) {
      throw new NotFoundException('ไม่พบข้อมูลผู้ใช้');
    }

    return owner;
  }

  private getResetOtpKey(email: string): string {
    return `auth:reset-otp:${email}`;
  }

  private getResetCooldownKey(email: string): string {
    return `auth:reset-otp:cooldown:${email}`;
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const email = dto.email.toLowerCase().trim();
    const cooldownKey = this.getResetCooldownKey(email);
    const otpKey = this.getResetOtpKey(email);

    const existingCooldown = await this.cache.get<PasswordResetCooldownRecord>(cooldownKey);
    if (existingCooldown && existingCooldown.retryAvailableAt > Date.now()) {
      const remainingSeconds = Math.max(
        1,
        Math.ceil((existingCooldown.retryAvailableAt - Date.now()) / 1000),
      );
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: `กรุณารออีก ${remainingSeconds} วินาที ก่อนขอรหัส OTP ใหม่ (Please wait ${remainingSeconds}s before requesting a new OTP)`,
          retryAfterSeconds: remainingSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const owner = await this.prisma.owner.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
      },
    });

    if (owner) {
      const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');
      const otpHash = await bcrypt.hash(otp, 10);
      const expiresAt = Date.now() + RESET_OTP_TTL_SECONDS * 1000;

      const record: PasswordResetOtpRecord = {
        ownerId: owner.id,
        otpHash,
        expiresAt,
        attempts: 0,
      };

      await this.cache.set(otpKey, record, RESET_OTP_TTL_SECONDS);

      try {
        await this.mailService.sendPasswordResetOtp({
          to: owner.email,
          name: owner.name,
          otp,
          expiresInMinutes: Math.floor(RESET_OTP_TTL_SECONDS / 60),
        });
      } catch {
        await this.cache.del(otpKey);
        throw new ServiceUnavailableException(
          'ไม่สามารถส่งอีเมลรหัส OTP ได้ในขณะนี้ กรุณาลองใหม่อีกครั้งหรือตรวจสอบการตั้งค่าอีเมล (Failed to send OTP email)',
        );
      }
    }

    await this.cache.set(
      cooldownKey,
      {
        retryAvailableAt: Date.now() + RESET_OTP_COOLDOWN_SECONDS * 1000,
      } satisfies PasswordResetCooldownRecord,
      RESET_OTP_COOLDOWN_SECONDS,
    );

    return {
      message:
        'หากอีเมลนี้ลงทะเบียนอยู่ในระบบ เราได้ส่งรหัส OTP 6 หลักไปยังอีเมลของคุณแล้ว กรุณาตรวจสอบกล่องจดหมาย (รวมถึงโฟลเดอร์สแปม)',
      expiresInSeconds: RESET_OTP_TTL_SECONDS,
      resendCooldownSeconds: RESET_OTP_COOLDOWN_SECONDS,
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const email = dto.email.toLowerCase().trim();
    const otpKey = this.getResetOtpKey(email);
    const cooldownKey = this.getResetCooldownKey(email);

    const record = await this.cache.get<PasswordResetOtpRecord>(otpKey);
    if (!record || Date.now() > record.expiresAt) {
      if (record) {
        await this.cache.del(otpKey);
      }
      throw new BadRequestException(
        'รหัส OTP ไม่ถูกต้องหรือหมดอายุแล้ว กรุณาขอรหัส OTP ใหม่ (Invalid or expired OTP)',
      );
    }

    if (record.attempts >= RESET_OTP_MAX_ATTEMPTS) {
      await this.cache.del(otpKey);
      throw new BadRequestException(
        'กรอกรหัส OTP ผิดเกินจำนวนครั้งที่กำหนด กรุณาขอรหัส OTP ใหม่ (Too many invalid OTP attempts)',
      );
    }

    const isValidOtp = await bcrypt.compare(dto.otp.trim(), record.otpHash);
    if (!isValidOtp) {
      const nextAttempts = record.attempts + 1;
      if (nextAttempts >= RESET_OTP_MAX_ATTEMPTS) {
        await this.cache.del(otpKey);
        throw new BadRequestException(
          'กรอกรหัส OTP ผิดเกินจำนวนครั้งที่กำหนด กรุณาขอรหัส OTP ใหม่ (Too many invalid OTP attempts)',
        );
      }

      const remainingTtlSeconds = Math.max(1, Math.ceil((record.expiresAt - Date.now()) / 1000));
      await this.cache.set(
        otpKey,
        {
          ...record,
          attempts: nextAttempts,
        } satisfies PasswordResetOtpRecord,
        remainingTtlSeconds,
      );

      const remainingAttempts = RESET_OTP_MAX_ATTEMPTS - nextAttempts;
      throw new BadRequestException(
        `รหัส OTP ไม่ถูกต้อง เหลือโอกาสลองอีก ${remainingAttempts} ครั้ง (Invalid OTP, ${remainingAttempts} attempts remaining)`,
      );
    }

    const owner = await this.prisma.owner.findUnique({
      where: { id: record.ownerId },
      select: { id: true },
    });

    if (!owner) {
      await this.cache.del(otpKey);
      throw new BadRequestException('ไม่พบบัญชีผู้ใช้ในระบบ (Account not found)');
    }

    const hashedPassword = await bcrypt.hash(dto.newPassword, 10);

    await this.prisma.owner.update({
      where: { id: owner.id },
      data: { password: hashedPassword },
    });

    await Promise.all([this.cache.del(otpKey), this.cache.del(cooldownKey)]);

    return {
      message: 'รีเซ็ตรหัสผ่านสำเร็จ กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่ (Password reset successful)',
    };
  }
}
