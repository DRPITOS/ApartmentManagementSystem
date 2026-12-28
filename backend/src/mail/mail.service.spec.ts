import { ConfigService } from '@nestjs/config';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import nodemailer from 'nodemailer';
import { MailService } from './mail.service.js';

vi.mock('nodemailer', () => ({
  default: {
    createTransport: vi.fn(),
  },
}));

describe('MailService', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  function createService(env: Record<string, string>) {
    const configService = {
      get: vi.fn((key: string, defaultValue = '') => env[key] ?? defaultValue),
    } as unknown as ConfigService;

    return new MailService(configService);
  }

  it('falls back to console logging when neither Resend nor SMTP is configured', async () => {
    const service = createService({});
    const result = await service.sendPasswordResetOtp({
      to: 'owner@example.com',
      name: 'Owner',
      otp: '654321',
      expiresInMinutes: 10,
    });

    expect(result).toEqual({ provider: 'console' });
  });

  it('sends OTP email via Resend API when RESEND_API_KEY is configured', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '{"id":"msg_123"}',
    });
    globalThis.fetch = fetchMock as any;

    const service = createService({
      RESEND_API_KEY: 're_test_key',
      MAIL_FROM: 'Apartment System <no-reply@example.com>',
    });

    const result = await service.sendPasswordResetOtp({
      to: 'owner@example.com',
      name: '<Owner>',
      otp: '123456',
      expiresInMinutes: 10,
    });

    expect(result).toEqual({ provider: 'resend' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer re_test_key');

    const body = JSON.parse(init.body);
    expect(body.to).toEqual(['owner@example.com']);
    expect(body.html).toContain('123456');
    expect(body.html).toContain('&lt;Owner&gt;');
  });

  it('sends OTP email via SMTP when SMTP_HOST is configured', async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: 'smtp-1' });
    vi.mocked(nodemailer.createTransport).mockReturnValue({ sendMail } as any);

    const service = createService({
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: '587',
      SMTP_USER: 'user@example.com',
      SMTP_PASS: 'secret',
      SMTP_FROM: 'Apartment System <user@example.com>',
    });

    const result = await service.sendPasswordResetOtp({
      to: 'owner@example.com',
      name: 'Wittaya',
      otp: '987654',
      expiresInMinutes: 10,
    });

    expect(result).toEqual({ provider: 'smtp' });
    expect(nodemailer.createTransport).toHaveBeenCalledWith({
      host: 'smtp.example.com',
      port: 587,
      secure: false,
      auth: { user: 'user@example.com', pass: 'secret' },
    });
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0].to).toBe('owner@example.com');
    expect(sendMail.mock.calls[0][0].text).toContain('987654');
  });
});
