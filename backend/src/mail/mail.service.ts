import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';

export interface SendPasswordResetOtpOptions {
  to: string;
  name: string;
  otp: string;
  expiresInMinutes: number;
}

export interface MailSendResult {
  provider: 'resend' | 'smtp' | 'console';
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private smtpTransporter: Transporter | null = null;

  constructor(private readonly configService: ConfigService) {}

  async sendPasswordResetOtp(options: SendPasswordResetOtpOptions): Promise<MailSendResult> {
    const subject = 'รหัส OTP สำหรับรีเซ็ตรหัสผ่าน - ระบบจัดการหอพัก';
    const text = this.buildResetOtpText(options);
    const html = this.buildResetOtpHtml(options);

    const resendApiKey = this.configService.get<string>('RESEND_API_KEY', '').trim();
    if (resendApiKey) {
      await this.sendViaResend({
        apiKey: resendApiKey,
        to: options.to,
        subject,
        text,
        html,
      });
      return { provider: 'resend' };
    }

    const smtpHost = this.configService.get<string>('SMTP_HOST', '').trim();
    if (smtpHost) {
      await this.sendViaSmtp({
        host: smtpHost,
        to: options.to,
        subject,
        text,
        html,
      });
      return { provider: 'smtp' };
    }

    // Development fallback when no email provider is configured
    this.logger.warn(
      [
        '============================================================',
        '[DEV EMAIL FALLBACK] No RESEND_API_KEY or SMTP_HOST configured.',
        `To: ${options.to} (${options.name})`,
        `Password Reset OTP: ${options.otp}`,
        `Expires in: ${options.expiresInMinutes} minutes`,
        '============================================================',
      ].join('\n'),
    );

    return { provider: 'console' };
  }

  private async sendViaResend(params: {
    apiKey: string;
    to: string;
    subject: string;
    text: string;
    html: string;
  }): Promise<void> {
    const from =
      this.configService.get<string>('MAIL_FROM', '').trim() ||
      this.configService.get<string>('SMTP_FROM', '').trim() ||
      'Apartment System <onboarding@resend.dev>';

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        text: params.text,
        html: params.html,
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      this.logger.error(`Resend API failed (${response.status}): ${errorBody}`);
      throw new Error(`Resend email delivery failed with status ${response.status}`);
    }

    this.logger.log(`Password reset OTP email sent via Resend to ${params.to}`);
  }

  private async sendViaSmtp(params: {
    host: string;
    to: string;
    subject: string;
    text: string;
    html: string;
  }): Promise<void> {
    const port = Number(this.configService.get<string>('SMTP_PORT', '587')) || 587;
    const secureRaw = this.configService.get<string>('SMTP_SECURE', '').trim().toLowerCase();
    const secure = secureRaw ? secureRaw === 'true' : port === 465;
    const user = this.configService.get<string>('SMTP_USER', '').trim();
    const pass = this.configService.get<string>('SMTP_PASS', '').trim();
    const from =
      this.configService.get<string>('SMTP_FROM', '').trim() ||
      this.configService.get<string>('MAIL_FROM', '').trim() ||
      user ||
      'Apartment System <noreply@apartment-system.local>';

    if (!this.smtpTransporter) {
      this.smtpTransporter = nodemailer.createTransport({
        host: params.host,
        port,
        secure,
        ...(user && pass ? { auth: { user, pass } } : {}),
      });
    }

    try {
      await this.smtpTransporter.sendMail({
        from,
        to: params.to,
        subject: params.subject,
        text: params.text,
        html: params.html,
      });
      this.logger.log(`Password reset OTP email sent via SMTP to ${params.to}`);
    } catch (error) {
      this.logger.error(
        `SMTP email delivery failed for ${params.to}: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw error;
    }
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private buildResetOtpText({ name, otp, expiresInMinutes }: SendPasswordResetOtpOptions): string {
    return [
      `สวัสดีคุณ ${name},`,
      '',
      'คุณได้ส่งคำขอรีเซ็ตรหัสผ่านสำหรับบัญชีเจ้าของหอพักในระบบจัดการหอพัก & น้ำไฟ',
      '',
      `รหัส OTP 6 หลักของคุณคือ: ${otp}`,
      '',
      `รหัสนี้มีอายุการใช้งาน ${expiresInMinutes} นาที และสามารถใช้ได้เพียงครั้งเดียว`,
      'หากคุณไม่ได้เป็นผู้ส่งคำขอนี้ กรุณาเพิกเฉยต่ออีเมลฉบับนี้ และอย่าเปิดเผยรหัส OTP แก่ผู้อื่น',
    ].join('\n');
  }

  private buildResetOtpHtml({ name, otp, expiresInMinutes }: SendPasswordResetOtpOptions): string {
    const safeName = this.escapeHtml(name);
    const safeOtp = this.escapeHtml(otp);

    return `<!DOCTYPE html>
<html lang="th">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>รหัส OTP สำหรับรีเซ็ตรหัสผ่าน</title>
  </head>
  <body style="margin:0;padding:24px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1e293b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background-color:#ffffff;border-radius:20px;border:1px solid #e2e8f0;overflow:hidden;">
      <tr>
        <td style="background-color:#4f46e5;padding:28px 24px;text-align:center;">
          <h1 style="margin:0;font-size:22px;font-weight:700;color:#ffffff;">ระบบจัดการหอพัก &amp; น้ำไฟ</h1>
          <p style="margin:6px 0 0;font-size:14px;color:#e0e7ff;">คำขอรีเซ็ตรหัสผ่าน (Password Reset OTP)</p>
        </td>
      </tr>
      <tr>
        <td style="padding:28px 24px;">
          <p style="margin:0 0 12px;font-size:16px;line-height:1.6;">สวัสดีคุณ <strong>${safeName}</strong>,</p>
          <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#475569;">
            กรุณานำรหัส OTP 6 หลักด้านล่างนี้ไปกรอกในหน้ารีเซ็ตรหัสผ่านเพื่อตั้งรหัสผ่านใหม่:
          </p>
          <div style="background-color:#eef2ff;border:2px dashed #818cf8;border-radius:16px;padding:20px;text-align:center;margin:0 0 20px;">
            <span style="font-size:34px;font-weight:800;letter-spacing:10px;color:#312e81;font-family:monospace;">${safeOtp}</span>
          </div>
          <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#475569;">
            รหัสนี้จะหมดอายุภายใน <strong>${expiresInMinutes} นาที</strong> และใช้ได้เพียงครั้งเดียว
          </p>
          <p style="margin:0;font-size:13px;line-height:1.6;color:#64748b;">
            หากคุณไม่ได้เป็นผู้ร้องขอรีเซ็ตรหัสผ่าน สามารถเพิกเฉยต่ออีเมลฉบับนี้ได้ทันที และกรุณาอย่าแจ้งรหัส OTP นี้ให้ผู้อื่นทราบ
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
  }
}
