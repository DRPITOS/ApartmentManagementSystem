import api from '../services/api.js';

export const LOGIN_REQUEST_TIMEOUT_MS = 20_000;
export const HEALTH_PROBE_TIMEOUT_MS = 10_000;
export const HEALTH_POLL_INTERVAL_MS = 3_000;
export const BACKEND_WAKEUP_SLOW_THRESHOLD_MS = 3_000;
export const BACKEND_WAKEUP_MAX_WAIT_MS = 120_000;

/**
 * Returns true if the Axios / fetch error was explicitly cancelled via AbortController.
 */
export function isRequestCanceledError(err: any): boolean {
  return Boolean(
    err &&
      (err.code === 'ERR_CANCELED' ||
        err.name === 'CanceledError' ||
        err.name === 'AbortError'),
  );
}

/**
 * Distinguishes Render free-tier cold-start / unreachable backend errors
 * (network/CORS failure on waking proxy, timeout, 502/503/504, non-JSON 5xx)
 * from genuine application errors such as 401 Invalid password or 400 Bad Request.
 */
export function isBackendStartingUpError(err: any): boolean {
  if (!err || isRequestCanceledError(err)) {
    return false;
  }

  // No HTTP response received (network error, timeout, or CORS failure on Render wake-up page)
  if (!err.response) {
    return true;
  }

  const status: number = err.response.status;

  // Gateway / proxy / upstream unavailable statuses commonly returned during Render spin-up
  if (
    status === 502 ||
    status === 503 ||
    status === 504 ||
    (status >= 520 && status <= 524)
  ) {
    return true;
  }

  // Non-JSON 5xx response (e.g., Render HTML boot/error page or local dev proxy 500)
  const data = err.response.data;
  return status >= 500 && (!data || typeof data !== 'object' || !data.message);


}

/**
 * Extracts a human-readable error message from a backend JSON error response.
 */
export function extractApiErrorMessage(err: any, fallback: string): string {
  const message = err?.response?.data?.message;
  if (Array.isArray(message) && message.length > 0) {
    return String(message[0]);
  }
  if (typeof message === 'string' && message.trim()) {
    return message;
  }
  return fallback;
}

/**
 * Probes GET /api/health and returns true only when the NestJS backend responds with { status: 'ok' }.
 */
export async function checkBackendHealth(signal?: AbortSignal): Promise<boolean> {
  try {
    const res = await api.get('/health', {
      timeout: HEALTH_PROBE_TIMEOUT_MS,
      signal,
    });
    return res.status === 200 && res.data?.status === 'ok';
  } catch {
    return false;
  }
}

/**
 * Sleeps for `ms` milliseconds while respecting an AbortSignal.
 */
export function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
      return;
    }

    const timer = window.setTimeout(() => {
      cleanup();
      resolve();
    }, ms);

    const onAbort = () => {
      cleanup();
      reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
    };

    const cleanup = () => {
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    };

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Polls GET /api/health until the backend responds OK, the deadline expires, or the signal is aborted.
 */
export async function waitForBackendReady(
  deadlineMs: number,
  signal?: AbortSignal,
): Promise<boolean> {
  while (Date.now() < deadlineMs) {
    if (signal?.aborted) {
      throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
    }

    const isHealthy = await checkBackendHealth(signal);
    if (isHealthy) {
      return true;
    }

    const remainingMs = deadlineMs - Date.now();
    if (remainingMs <= 0) {
      return false;
    }

    await sleepWithAbort(Math.min(HEALTH_POLL_INTERVAL_MS, remainingMs), signal);
  }

  return false;
}
