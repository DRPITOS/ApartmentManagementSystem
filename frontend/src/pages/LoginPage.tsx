import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Building2, CheckCircle2, Loader2, LogIn, Server } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.js';
import { Input } from '../components/Input.js';
import { loginSchema } from '../utils/validation.js';
import {
  BACKEND_WAKEUP_MAX_WAIT_MS,
  BACKEND_WAKEUP_SLOW_THRESHOLD_MS,
  LOGIN_REQUEST_TIMEOUT_MS,
  checkBackendHealth,
  extractApiErrorMessage,
  isBackendStartingUpError,
  isRequestCanceledError,
  sleepWithAbort,
  waitForBackendReady,
} from '../utils/backendWakeup.js';

interface LoginLocationState {
  email?: string;
  resetSuccess?: boolean;
}

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = (location.state as LoginLocationState | null) ?? null;

  const [email, setEmail] = useState(locationState?.email ?? '');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<boolean>(Boolean(locationState?.resetSuccess));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isBackendStartingUp, setIsBackendStartingUp] = useState(false);
  const [wakeupElapsedSeconds, setWakeupElapsedSeconds] = useState(0);

  const loginAbortRef = useRef<AbortController | null>(null);

  // Quietly wake Render free-tier backend as soon as the user opens the login page
  useEffect(() => {
    const warmupController = new AbortController();
    void checkBackendHealth(warmupController.signal);
    return () => {
      warmupController.abort();
    };
  }, []);

  // Abort any pending login/retry loop on unmount
  useEffect(() => {
    return () => {
      loginAbortRef.current?.abort();
    };
  }, []);

  // Elapsed timer while showing the backend starting up banner
  useEffect(() => {
    if (!isBackendStartingUp) return;

    const startedAt = Date.now();
    const interval = window.setInterval(() => {
      setWakeupElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);

    return () => {
      window.clearInterval(interval);
    };
  }, [isBackendStartingUp]);

  const handleCancelWakeup = () => {
    loginAbortRef.current?.abort();
    loginAbortRef.current = null;
    setIsBackendStartingUp(false);
    setWakeupElapsedSeconds(0);
    setIsSubmitting(false);
    setServerError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setServerError(null);
    setResetNotice(false);

    const trimmedEmail = email.trim();

    // Front-end syntax validation
    const validationResult = loginSchema.safeParse({ email: trimmedEmail, password });
    if (!validationResult.success) {
      const fieldErrors: { email?: string; password?: string } = {};
      for (const issue of validationResult.error.issues) {
        if (issue.path[0] === 'email') fieldErrors.email = issue.message;
        if (issue.path[0] === 'password') fieldErrors.password = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);
    setIsBackendStartingUp(false);
    setWakeupElapsedSeconds(0);

    loginAbortRef.current?.abort();
    const controller = new AbortController();
    loginAbortRef.current = controller;

    const deadline = Date.now() + BACKEND_WAKEUP_MAX_WAIT_MS;
    const slowResponseTimer = window.setTimeout(() => {
      if (!controller.signal.aborted) {
        setIsBackendStartingUp(true);
      }
    }, BACKEND_WAKEUP_SLOW_THRESHOLD_MS);

    try {
      while (!controller.signal.aborted) {
        const attemptStartedAt = Date.now();
        try {
          await login(trimmedEmail, password, {
            signal: controller.signal,
            timeout: LOGIN_REQUEST_TIMEOUT_MS,
          });
          window.clearTimeout(slowResponseTimer);
          setIsBackendStartingUp(false);
          navigate('/');
          return;
        } catch (err: any) {
          if (controller.signal.aborted || isRequestCanceledError(err)) {
            return;
          }

          if (!isBackendStartingUpError(err)) {
            setIsBackendStartingUp(false);
            setServerError(
              extractApiErrorMessage(
                err,
                'อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง',
              ),
            );
            return;
          }

          // Back-end is cold-starting on Render: show waking notice and wait for /api/health
          window.clearTimeout(slowResponseTimer);
          setIsBackendStartingUp(true);
          setServerError(null);

          if (Date.now() >= deadline) {
            setIsBackendStartingUp(false);
            setServerError(
              'เซิร์ฟเวอร์ใช้เวลาเริ่มต้นนานเกินไป กรุณาลองเข้าสู่ระบบใหม่อีกครั้ง (Back-end startup timed out, please try again)',
            );
            return;
          }

          // Brief pause after an immediate failure before polling /api/health
          const elapsedAttemptMs = Date.now() - attemptStartedAt;
          if (elapsedAttemptMs < 1_500) {
            await sleepWithAbort(1_500 - elapsedAttemptMs, controller.signal);
          }

          const isReady = await waitForBackendReady(deadline, controller.signal);
          if (controller.signal.aborted) {
            return;
          }

          if (!isReady) {
            setIsBackendStartingUp(false);
            setServerError(
              'เซิร์ฟเวอร์ใช้เวลาเริ่มต้นนานเกินไป กรุณาลองเข้าสู่ระบบใหม่อีกครั้ง (Back-end startup timed out, please try again)',
            );
            return;
          }
          // Back-end is up -> loop continues and automatically retries login!
        }
      }
    } catch (err: any) {
      if (!controller.signal.aborted && !isRequestCanceledError(err)) {
        setIsBackendStartingUp(false);
        setServerError(
          'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง',
        );
      }
    } finally {
      window.clearTimeout(slowResponseTimer);
      if (loginAbortRef.current === controller) {
        loginAbortRef.current = null;
        setIsSubmitting(false);
        setIsBackendStartingUp(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center mb-4">
          <div className="w-16 h-16 rounded-3xl bg-indigo-600 flex items-center justify-center text-white shadow-xl shadow-indigo-200">
            <Building2 className="w-9 h-9" />
          </div>
        </div>
        <h2 className="text-center text-3xl font-extrabold text-slate-900 tracking-tight">
          ระบบจัดการหอพัก & น้ำไฟ
        </h2>
        <p className="mt-2 text-center text-base text-slate-600 font-medium">
          เข้าสู่ระบบสำหรับเจ้าของหอพัก (Owner Login)
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-xl shadow-slate-100 rounded-3xl sm:px-10 border border-slate-200">
          {resetNotice && (
            <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium text-base flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <span>รีเซ็ตรหัสผ่านสำเร็จแล้ว กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่</span>
            </div>
          )}

          {isBackendStartingUp && (
            <div
              role="status"
              aria-live="polite"
              className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 space-y-2.5"
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                  <Server className="w-5 h-5 animate-pulse" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-base text-amber-950 flex items-center gap-2">
                    <span>Back-end starting up, please wait</span>
                    <Loader2 className="w-4 h-4 animate-spin text-amber-700 shrink-0" />
                  </p>
                  <p className="text-sm text-amber-800 mt-0.5 leading-snug">
                    เซิร์ฟเวอร์กำลังเริ่มต้นทำงาน ระบบจะเข้าสู่ระบบให้อัตโนมัติทันทีที่พร้อม
                    {wakeupElapsedSeconds > 0 ? ` (${wakeupElapsedSeconds} วินาที)` : ''}
                  </p>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleCancelWakeup}
                  className="text-sm font-semibold text-amber-800 hover:text-amber-950 underline underline-offset-4 cursor-pointer"
                >
                  ยกเลิก
                </button>
              </div>
            </div>
          )}

          {serverError && (
            <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium text-base">
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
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
              disabled={isSubmitting}
              required
              autoFocus={!locationState?.email}
            />

            <Input
              label="รหัสผ่าน"
              type="password"
              placeholder="กรอกรหัสผ่าน 6 ตัวขึ้นไป"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
              }}
              error={errors.password}
              disabled={isSubmitting}
              required
              autoFocus={Boolean(locationState?.email)}
            />

            <div className="flex justify-end -mt-2">
              <Link
                to="/reset-password"
                state={{ email: email.trim() }}
                className="text-base font-semibold text-indigo-600 hover:text-indigo-700 hover:underline underline-offset-4 transition-colors"
              >
                ลืมรหัสผ่าน?
              </Link>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full flex items-center justify-center gap-2 py-4 px-4 rounded-2xl shadow-md shadow-indigo-200 text-lg font-bold text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200 transition-all disabled:opacity-50 mt-6 cursor-pointer"
            >
              {isSubmitting ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <LogIn className="w-5 h-5" />
              )}
              <span>
                {isBackendStartingUp
                  ? 'Back-end starting up, please wait...'
                  : isSubmitting
                    ? 'กำลังเข้าสู่ระบบ...'
                    : 'เข้าสู่ระบบ'}
              </span>
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-slate-100 text-center">
            <p className="text-base text-slate-600">
              ยังไม่มีบัญชีเจ้าของหอพัก?{' '}
              <Link
                to="/register"
                className="font-bold text-indigo-600 hover:text-indigo-700 underline underline-offset-4 ml-1"
              >
                สมัครใช้งานฟรี
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
