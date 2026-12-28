import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RedisCacheService } from '../cache/redis-cache.service.js';
import { MailService } from '../mail/mail.service.js';

describe('AuthController (HTTP OTP Reset Flow)', () => {
  let app: INestApplication;
  let cacheStore: Map<string, any>;
  let ownerRecord: {
    id: string;
    email: string;
    name: string;
    password: string;
    phoneNumber: string | null;
    createdAt: Date;
  };
  let lastSentOtp: string | null;

  beforeEach(async () => {
    cacheStore = new Map<string, any>();
    lastSentOtp = null;
    ownerRecord = {
      id: 'owner-1',
      email: 'owner@example.com',
      name: 'Owner Test',
      password: await bcrypt.hash('oldPassword123', 10),
      phoneNumber: '0812345678',
      createdAt: new Date(),
    };

    const mockPrisma = {
      owner: {
        findUnique: vi.fn(async ({ where }: any) => {
          if (where.email && where.email === ownerRecord.email) return ownerRecord;
          if (where.id && where.id === ownerRecord.id) return ownerRecord;
          return null;
        }),
        update: vi.fn(async ({ where, data }: any) => {
          if (where.id === ownerRecord.id && data.password) {
            ownerRecord = { ...ownerRecord, password: data.password };
          }
          return ownerRecord;
        }),
      },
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
      sendPasswordResetOtp: vi.fn(async ({ otp }: { otp: string }) => {
        lastSentOtp = otp;
        return { provider: 'console' };
      }),
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        JwtModule.register({
          secret: 'test_secret_key',
          signOptions: { expiresIn: '1h' },
        }),
      ],
      controllers: [AuthController],
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: RedisCacheService, useValue: mockCache },
        { provide: MailService, useValue: mockMailService },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('validates DTO inputs on forgot-password and reset-password', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/forgot-password')
      .send({ email: 'not-an-email' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/auth/reset-password')
      .send({ email: 'owner@example.com', otp: '1234', newPassword: 'newPassword123' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/auth/reset-password')
      .send({ email: 'owner@example.com', otp: '123456', newPassword: '123' })
      .expect(400);
  });

  it('completes forgot-password -> reset-password -> login with new password', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/forgot-password')
      .send({ email: 'owner@example.com' })
      .expect(200);

    expect(lastSentOtp).toMatch(/^\d{6}$/);

    // Immediate second request hits cooldown
    await request(app.getHttpServer())
      .post('/api/auth/forgot-password')
      .send({ email: 'owner@example.com' })
      .expect(429);

    // Reset with valid OTP
    await request(app.getHttpServer())
      .post('/api/auth/reset-password')
      .send({
        email: 'owner@example.com',
        otp: lastSentOtp,
        newPassword: 'brandNewPassword99',
      })
      .expect(200);

    // Old password fails
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'owner@example.com', password: 'oldPassword123' })
      .expect(401);

    // New password succeeds
    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'owner@example.com', password: 'brandNewPassword99' })
      .expect(201);

    expect(loginRes.body.accessToken).toBeTruthy();
    expect(loginRes.body.owner.email).toBe('owner@example.com');
  });
});
