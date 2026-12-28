import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import api from '../services/api.js';
import { Input } from '../components/Input.js';
import { forgotPasswordSchema, resetPasswordSchema } from '../utils/validation.js';

type Step = 'request' | 'reset' | 'success';

interface ResetLocationState {
  email?: string;
}

const OTP_LENGTH = 6;
const DEFAULT_COOLDOWN_SECONDS = 60;

function extractErrorMessage(err: any, fallback: string): string {
  const message = err?.response?.data?.message;
  if (Array.isArray(message) && message.length > 0) {
    return String(message[0]);
  }
  if (typeof message === 'string' && message.trim()) {
    return message;
  }
  return fallback;
}

export const ResetPasswordPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const locationState = (location.state as ResetLocationState | null) ?? null;

  const [step, setStep] = useState<Step>('request');
  const [email, setEmail] = useState(locationState?.email ?? '');
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);

  const [errors, setErrors] = useState<{
    email?: string;
    otp?: string;
    newPassword?: string;
    confirmPassword?: string;
  }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  useEffect(() => {
    if (step === 'reset') {
      otpInputRefs.current[0]?.focus();
    }
  }, [step]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setInfoMessage(null);

    const normalizedEmail = email.trim();
    const validation = forgotPasswordSchema.safeParse({ email: normalizedEmail });
    if (!validation.success) {
      setErrors({ email: validation.error.issues[0]?.message });
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const res = await api.post('/auth/forgot-password', { email: normalizedEmail });
      setEmail(normalizedEmail);
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setInfoMessage(
        res.data?.message ||
          'หากอีเมลนี้ลงทะเบียนอยู่ในระบบ เราได้ส่งรหัส OTP 6 หลักไปยังอีเมลของคุณแล้ว',
      );
      setCooldownSeconds(res.data?.resendCooldownSeconds ?? DEFAULT_COOLDOWN_SECONDS);
      setStep('reset');
    } catch (err: any) {
      const retryAfter = err?.response?.data?.retryAfterSeconds;
      if (typeof retryAfter === 'number' && retryAfter > 0) {
        setCooldownSeconds(retryAfter);
      }
      setServerError(
        extractErrorMessage(err, 'ไม่สามารถส่งรหัส OTP ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง'),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldownSeconds > 0 || isResending) return;
    setServerError(null);
    setInfoMessage(null);
    setIsResending(true);

    try {
      const res = await api.post('/auth/forgot-password', { email: email.trim() });
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setErrors((prev) => ({ ...prev, otp: undefined }));
      setInfoMessage(
        res.data?.message || 'ส่งรหัส OTP ใหม่ไปยังอีเมลของคุณแล้ว กรุณาตรวจสอบกล่องจดหมาย',
      );
      setCooldownSeconds(res.data?.resendCooldownSeconds ?? DEFAULT_COOLDOWN_SECONDS);
      otpInputRefs.current[0]?.focus();
    } catch (err: any) {
      const retryAfter = err?.response?.data?.retryAfterSeconds;
      if (typeof retryAfter === 'number' && retryAfter > 0) {
        setCooldownSeconds(retryAfter);
      }
      setServerError(
        extractErrorMessage(err, 'ไม่สามารถส่งรหัส OTP ใหม่ได้ กรุณาลองใหม่อีกครั้ง'),
      );
    } finally {
      setIsResending(false);
    }
  };

  const handleOtpChange = (index: number, rawValue: string) => {
    const digitsOnly = rawValue.replace(/\D/g, '');
    if (errors.otp) {
      setErrors((prev) => ({ ...prev, otp: undefined }));
    }

    if (!digitsOnly) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    if (digitsOnly.length > 1) {
      const next = [...otpDigits];
      const startIndex = digitsOnly.length >= OTP_LENGTH ? 0 : index;
      const chars = digitsOnly.slice(0, OTP_LENGTH - startIndex).split('');
      chars.forEach((char, offset) => {
        next[startIndex + offset] = char;
      });
      setOtpDigits(next);
      const nextFocus = Math.min(startIndex + chars.length, OTP_LENGTH - 1);
      otpInputRefs.current[nextFocus]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = digitsOnly;
    setOtpDigits(next);
    if (index < OTP_LENGTH - 1) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (otpDigits[index]) {
        const next = [...otpDigits];
        next[index] = '';
        setOtpDigits(next);
        e.preventDefault();
      } else if (index > 0) {
        const next = [...otpDigits];
        next[index - 1] = '';
        setOtpDigits(next);
        otpInputRefs.current[index - 1]?.focus();
        e.preventDefault();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pastedDigits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!pastedDigits) return;

    const next = Array(OTP_LENGTH).fill('');
    pastedDigits.split('').forEach((char, idx) => {
      next[idx] = char;
    });
    setOtpDigits(next);
    if (errors.otp) {
      setErrors((prev) => ({ ...prev, otp: undefined }));
    }
    const focusIdx = Math.min(pastedDigits.length, OTP_LENGTH - 1);
    otpInputRefs.current[focusIdx]?.focus();
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    const otp = otpDigits.join('');
    const validation = resetPasswordSchema.safeParse({
      email: email.trim(),
      otp,
      newPassword,
      confirmPassword,
    });

    if (!validation.success) {
      const fieldErrors: {
        email?: string;
        otp?: string;
        newPassword?: string;
        confirmPassword?: string;
      } = {};
      for (const issue of validation.error.issues) {
        const field = issue.path[0];
        if (field === 'email' && !fieldErrors.email) fieldErrors.email = issue.message;
        if (field === 'otp' && !fieldErrors.otp) fieldErrors.otp = issue.message;
        if (field === 'newPassword' && !fieldErrors.newPassword) {
          fieldErrors.newPassword = issue.message;
        }
        if (field === 'confirmPassword' && !fieldErrors.confirmPassword) {
          fieldErrors.confirmPassword = issue.message;
        }
      }
      setErrors(fieldErrors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      await api.post('/auth/reset-password', {
        email: email.trim(),
        otp,
        newPassword,
      });
      setStep('success');
    } catch (err: any) {
      setServerError(
        extractErrorMessage(err, 'ไม่สามารถรีเซ็ตรหัสผ่านได้ กรุณาตรวจสอบรหัส OTP อีกครั้ง'),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoToVerifyWithExistingOtp = () => {
    setServerError(null);
    setInfoMessage(null);
    const normalizedEmail = email.trim();
    const validation = forgotPasswordSchema.safeParse({ email: normalizedEmail });
    if (!validation.success) {
      setErrors({ email: validation.error.issues[0]?.message });
      return;
    }
    setErrors({});
    setEmail(normalizedEmail);
    setStep('reset');
  };

  const handleChangeEmail = () => {
    setStep('request');
    setOtpDigits(Array(OTP_LENGTH).fill(''));
    setNewPassword('');
    setConfirmPassword('');
    setErrors({});
    setServerError(null);
    setInfoMessage(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center mb-4">
          <div
            className={`w-16 h-16 rounded-3xl flex items-center justify-center text-white shadow-xl ${
              step === 'success'
                ? 'bg-emerald-600 shadow-emerald-200'
                : 'bg-indigo-600 shadow-indigo-200'
            }`}
          >
            {step === 'success' ? (
              <CheckCircle2 className="w-9 h-9" />
            ) : step === 'reset' ? (
              <ShieldCheck className="w-9 h-9" />
            ) : (
              <KeyRound className="w-9 h-9" />
            )}
          </div>
        </div>
        <h2 className="text-center text-3xl font-extrabold text-slate-900 tracking-tight">
          {step === 'success' ? 'รีเซ็ตรหัสผ่านสำเร็จ' : 'รีเซ็ตรหัสผ่าน'}
        </h2>
        <p className="mt-2 text-center text-base text-slate-600 font-medium">
          {step === 'request' && 'กรอกอีเมลที่ใช้ลงทะเบียนเพื่อรับรหัส OTP 6 หลัก'}
          {step === 'reset' && 'กรอกรหัส OTP ที่ได้รับทางอีเมลและตั้งรหัสผ่านใหม่'}
          {step === 'success' && 'คุณสามารถเข้าสู่ระบบด้วยรหัสผ่านใหม่ได้ทันที'}
        </p>

        {step !== 'success' && (
          <div className="mt-5 flex items-center justify-center gap-3 text-sm sm:text-base font-semibold">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${
                step === 'request'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              <span>1.</span>
              <span>กรอกอีเมล</span>
            </span>
            <span className="text-slate-300">—</span>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${
                step === 'reset'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-200 text-slate-500'
              }`}
            >
              <span>2.</span>
              <span>ยืนยัน OTP</span>
            </span>
          </div>
        )}
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-xl shadow-slate-100 rounded-3xl sm:px-10 border border-slate-200">
          {serverError && (
            <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium text-base">
              {serverError}
            </div>
          )}

          {infoMessage && step === 'reset' && (
            <div className="mb-6 p-4 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 font-medium text-base">
              {infoMessage}
            </div>
          )}

          {step === 'request' && (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <Input
                label="อีเมลเจ้าของหอพัก"
                type="email"
                placeholder="example@gmail.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                }}
                error={errors.email}
                helperText="ระบบจะส่งรหัส OTP 6 หลัก (อายุ 10 นาที) ไปยังอีเมลนี้"
                required
                autoFocus
              />

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 py-4 px-4 rounded-2xl shadow-md shadow-indigo-200 text-lg font-bold text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200 transition-all disabled:opacity-50 mt-6"
              >
                <Mail className="w-5 h-5" />
                <span>{isSubmitting ? 'กำลังส่งรหัส OTP...' : 'ส่งรหัส OTP ไปยังอีเมล'}</span>
              </button>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={handleGoToVerifyWithExistingOtp}
                  className="text-base font-semibold text-slate-600 hover:text-indigo-600 hover:underline underline-offset-4 transition-colors"
                >
                  มีรหัส OTP อยู่แล้ว? กรอกรหัส OTP และตั้งรหัสผ่านใหม่
                </button>
              </div>
            </form>
          )}

          {step === 'reset' && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="flex items-center justify-between gap-2 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="min-w-0">
                  <p className="text-sm text-slate-500 font-medium">ส่งรหัส OTP ไปที่</p>
                  <p className="text-base font-bold text-slate-900 truncate">{email}</p>
                </div>
                <button
                  type="button"
                  onClick={handleChangeEmail}
                  className="shrink-0 text-sm sm:text-base font-semibold text-indigo-600 hover:text-indigo-700 underline underline-offset-4"
                >
                  เปลี่ยนอีเมล
                </button>
              </div>

              <div>
                <label className="block text-base font-medium text-slate-800 mb-2">
                  รหัส OTP 6 หลัก <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
                  {otpDigits.map((digit, index) => (
                    <input
                      key={index}
                      ref={(el) => {
                        otpInputRefs.current[index] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete={index === 0 ? 'one-time-code' : 'off'}
                      maxLength={OTP_LENGTH}
                      value={digit}
                      onChange={(e) => handleOtpChange(index, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(index, e)}
                      onPaste={handleOtpPaste}
                      aria-label={`รหัส OTP หลักที่ ${index + 1}`}
                      className={`w-full h-13 sm:h-14 rounded-xl border bg-white text-center text-2xl font-bold text-slate-900 focus:outline-none focus:ring-2 transition-all ${
                        errors.otp
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
                          : 'border-slate-300 focus:border-indigo-600 focus:ring-indigo-100'
                      }`}
                    />
                  ))}
                </div>
                {errors.otp && (
                  <p className="mt-2 text-sm sm:text-base font-medium text-rose-600 flex items-center gap-1">
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                    {errors.otp}
                  </p>
                )}

                <div className="mt-3 flex items-center justify-between text-sm sm:text-base">
                  <span className="text-slate-500">ไม่ได้รับรหัส OTP?</span>
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={cooldownSeconds > 0 || isResending}
                    className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 hover:text-indigo-700 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors"
                  >
                    <RefreshCw className={`w-4 h-4 ${isResending ? 'animate-spin' : ''}`} />
                    <span>
                      {isResending
                        ? 'กำลังส่งใหม่...'
                        : cooldownSeconds > 0
                          ? `ส่งใหม่ได้ใน ${cooldownSeconds} วินาที`
                          : 'ส่งรหัส OTP อีกครั้ง'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <Input
                  label="รหัสผ่านใหม่"
                  type={showPasswords ? 'text' : 'password'}
                  placeholder="กรอกรหัสผ่านใหม่อย่างน้อย 6 ตัวอักษร"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (errors.newPassword) {
                      setErrors((prev) => ({ ...prev, newPassword: undefined }));
                    }
                  }}
                  error={errors.newPassword}
                  required
                />

                <Input
                  label="ยืนยันรหัสผ่านใหม่"
                  type={showPasswords ? 'text' : 'password'}
                  placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (errors.confirmPassword) {
                      setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                    }
                  }}
                  error={errors.confirmPassword}
                  required
                />

                <button
                  type="button"
                  onClick={() => setShowPasswords((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-sm sm:text-base font-medium text-slate-600 hover:text-indigo-600 transition-colors -mt-1"
                >
                  {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  <span>{showPasswords ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}</span>
                </button>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 py-4 px-4 rounded-2xl shadow-md shadow-indigo-200 text-lg font-bold text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200 transition-all disabled:opacity-50 mt-4"
              >
                <ShieldCheck className="w-5 h-5" />
                <span>{isSubmitting ? 'กำลังบันทึกรหัสผ่านใหม่...' : 'ยืนยันการรีเซ็ตรหัสผ่าน'}</span>
              </button>
            </form>
          )}

          {step === 'success' && (
            <div className="text-center space-y-6">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-base font-medium">
                อัปเดตรหัสผ่านสำหรับบัญชี <span className="font-bold">{email}</span> เรียบร้อยแล้ว
              </div>

              <button
                type="button"
                onClick={() => navigate('/login', { state: { email, resetSuccess: true } })}
                className="w-full flex items-center justify-center gap-2 py-4 px-4 rounded-2xl shadow-md shadow-indigo-200 text-lg font-bold text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200 transition-all"
              >
                <span>ไปหน้าเข้าสู่ระบบ</span>
              </button>
            </div>
          )}

          {step !== 'success' && (
            <div className="mt-8 pt-6 border-t border-slate-100 text-center">
              <Link
                to="/login"
                className="inline-flex items-center justify-center gap-2 text-base font-bold text-indigo-600 hover:text-indigo-700 underline underline-offset-4"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>กลับไปหน้าเข้าสู่ระบบ</span>
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
