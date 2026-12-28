import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  ServiceUnavailableException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { AuthService } from './auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RedisCacheService } from '../cache/redis-cache.service.js';
import { MailService } from '../mail/mail.service.js';

describe('AuthService - Password Reset OTP', () => {
  let authService: AuthService;
  let cacheStore: Map<string, any>;

  const mockPrisma = {
    owner: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  };

  const mockJwtService = {
    signAsync: vi.fn(),
  };

  const mockCache = {
    get: vi.fn(async (key: string) => cacheStore.get(key) ?? null),
    set: vi.fn(async (key: string, value: any) => {
      cacheStore.set(key, value);
    }),
    del: vi.fn(async (key: string) => {
      cacheStore.delete(key);
    }),
  };

  const mockMailService = {
    sendPasswordResetOtp: vi.fn(),
  };

  beforeEach(async () => {
    cacheStore = new Map<string, any>();
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: JwtService, useValue: mockJwtService },
        { provide: RedisCacheService, useValue: mockCache },
        { provide: MailService, useValue: mockMailService },
      ],
    }).compile();

    authService = module.get<AuthService>(AuthService);
  });

  it('sends a 6-digit OTP email and stores a hashed OTP for an existing owner', async () => {
    mockPrisma.owner.findUnique.mockResolvedValue({
      id: 'owner-1',
      email: 'owner@example.com',
      name: 'Wittaya',
    });
    mockMailService.sendPasswordResetOtp.mockResolvedValue({ provider: 'console' });

    const res = await authService.forgotPassword({ email: '  OWNER@Example.com ' });

    expect(res.expiresInSeconds).toBe(600);
    expect(res.resendCooldownSeconds).toBe(60);
    expect(mockMailService.sendPasswordResetOtp).toHaveBeenCalledTimes(1);

    const sentPayload = mockMailService.sendPasswordResetOtp.mock.calls[0][0];
    expect(sentPayload.to).toBe('owner@example.com');
    expect(sentPayload.name).toBe('Wittaya');
    expect(sentPayload.otp).toMatch(/^\d{6}$/);

    const storedRecord = cacheStore.get('auth:reset-otp:owner@example.com');
    expect(storedRecord).toBeDefined();
    expect(storedRecord.ownerId).toBe('owner-1');
    expect(storedRecord.otpHash).not.toBe(sentPayload.otp);
    expect(await bcrypt.compare(sentPayload.otp, storedRecord.otpHash)).toBe(true);
  });

  it('returns generic success without sending email when account does not exist', async () => {
    mockPrisma.owner.findUnique.mockResolvedValue(null);

    const res = await authService.forgotPassword({ email: 'missing@example.com' });

    expect(res.expiresInSeconds).toBe(600);
    expect(mockMailService.sendPasswordResetOtp).not.toHaveBeenCalled();
    expect(cacheStore.get('auth:reset-otp:missing@example.com')).toBeUndefined();
    expect(cacheStore.get('auth:reset-otp:cooldown:missing@example.com')).toBeDefined();
  });

  it('enforces resend cooldown and returns 429 Too Many Requests', async () => {
    mockPrisma.owner.findUnique.mockResolvedValue({
      id: 'owner-1',
      email: 'owner@example.com',
      name: 'Wittaya',
    });
    mockMailService.sendPasswordResetOtp.mockResolvedValue({ provider: 'console' });

    await authService.forgotPassword({ email: 'owner@example.com' });

    await expect(authService.forgotPassword({ email: 'owner@example.com' })).rejects.toThrow(
      HttpException,
    );

    try {
      await authService.forgotPassword({ email: 'owner@example.com' });
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }
  });

  it('clears OTP and throws ServiceUnavailableException when mail delivery fails', async () => {
    mockPrisma.owner.findUnique.mockResolvedValue({
      id: 'owner-1',
      email: 'owner@example.com',
      name: 'Wittaya',
    });
    mockMailService.sendPasswordResetOtp.mockRejectedValue(new Error('SMTP down'));

    await expect(authService.forgotPassword({ email: 'owner@example.com' })).rejects.toThrow(
      ServiceUnavailableException,
    );

    expect(cacheStore.get('auth:reset-otp:owner@example.com')).toBeUndefined();
    expect(cacheStore.get('auth:reset-otp:cooldown:owner@example.com')).toBeUndefined();
  });

  it('resets password when OTP is valid and invalidates OTP for reuse', async () => {
    mockPrisma.owner.findUnique
      .mockResolvedValueOnce({
        id: 'owner-1',
        email: 'owner@example.com',
        name: 'Wittaya',
      })
      .mockResolvedValueOnce({ id: 'owner-1' });
    mockMailService.sendPasswordResetOtp.mockResolvedValue({ provider: 'console' });
    mockPrisma.owner.update.mockResolvedValue({ id: 'owner-1' });

    await authService.forgotPassword({ email: 'owner@example.com' });
    const otp = mockMailService.sendPasswordResetOtp.mock.calls[0][0].otp;

    const result = await authService.resetPassword({
      email: 'owner@example.com',
      otp,
      newPassword: 'newSecurePassword123',
    });

    expect(result.message).toContain('รีเซ็ตรหัสผ่านสำเร็จ');
    expect(mockPrisma.owner.update).toHaveBeenCalledTimes(1);

    const updateArgs = mockPrisma.owner.update.mock.calls[0][0];
    expect(updateArgs.where).toEqual({ id: 'owner-1' });
    expect(await bcrypt.compare('newSecurePassword123', updateArgs.data.password)).toBe(true);

    // OTP cannot be reused
    await expect(
      authService.resetPassword({
        email: 'owner@example.com',
        otp,
        newPassword: 'anotherPassword456',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('locks out and invalidates OTP after 5 failed attempts', async () => {
    mockPrisma.owner.findUnique.mockResolvedValue({
      id: 'owner-1',
      email: 'owner@example.com',
      name: 'Wittaya',
    });
    mockMailService.sendPasswordResetOtp.mockResolvedValue({ provider: 'console' });

    await authService.forgotPassword({ email: 'owner@example.com' });
    const actualOtp = mockMailService.sendPasswordResetOtp.mock.calls[0][0].otp;
    const wrongOtp = actualOtp === '000000' ? '111111' : '000000';

    for (let i = 0; i < 4; i++) {
      await expect(
        authService.resetPassword({
          email: 'owner@example.com',
          otp: wrongOtp,
          newPassword: 'newPassword123',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(cacheStore.get('auth:reset-otp:owner@example.com')?.attempts).toBe(i + 1);
    }

    // 5th wrong attempt deletes the OTP record
    await expect(
      authService.resetPassword({
        email: 'owner@example.com',
        otp: wrongOtp,
        newPassword: 'newPassword123',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(cacheStore.get('auth:reset-otp:owner@example.com')).toBeUndefined();
  });

  it('rejects expired OTP', async () => {
    const otpHash = await bcrypt.hash('123456', 10);
    cacheStore.set('auth:reset-otp:owner@example.com', {
      ownerId: 'owner-1',
      otpHash,
      expiresAt: Date.now() - 1000,
      attempts: 0,
    });

    await expect(
      authService.resetPassword({
        email: 'owner@example.com',
        otp: '123456',
        newPassword: 'newPassword123',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(cacheStore.get('auth:reset-otp:owner@example.com')).toBeUndefined();
  });
});
