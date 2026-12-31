import { Capacitor } from '@capacitor/core';

const DEFAULT_LIVE_WEB_URL = 'https://ais-pre-au7l6nlon3xzovcmdfs4gz-942030137688.us-east1.run.app';
const PENDING_NONCE_KEY = 'pet411_mobile_auth_nonce_v2';

export interface PendingMobileNonce {
  nonce: string;
  authUrl: string;
  createdAt: number;
}

export interface MobileAuthCallbackPayload {
  nonce: string;
  idToken: string;
  accessToken: string;
}

/**
 * Returns true when running inside the installed Capacitor Android/iOS APK WebView
 * (where Firebase popup OAuth fails with auth/unauthorized-domain).
 */
export function isNativeMobileApp(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (Capacitor.isNativePlatform()) return true;
  } catch {
    // ignore
  }
  return (
    window.location.protocol === 'capacitor:' ||
    (window.location.hostname === 'localhost' && window.location.port === '')
  );
}

export function resolveMobileWebBase(): string {
  const configured =
    (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '') || '';
  if (configured) return configured;
  return DEFAULT_LIVE_WEB_URL;
}

function generateRandomHex(bytesLength = 24): string {
  const bytes = new Uint8Array(bytesLength);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function savePendingMobileNonce(session: PendingMobileNonce | null) {
  try {
    if (!session) {
      window.sessionStorage.removeItem(PENDING_NONCE_KEY);
      window.localStorage.removeItem(PENDING_NONCE_KEY);
      return;
    }
    const serialized = JSON.stringify(session);
    window.sessionStorage.setItem(PENDING_NONCE_KEY, serialized);
    window.localStorage.setItem(PENDING_NONCE_KEY, serialized);
  } catch {
    // ignore storage errors
  }
}

export function loadPendingMobileNonce(): PendingMobileNonce | null {
  try {
    const raw =
      window.sessionStorage.getItem(PENDING_NONCE_KEY) ||
      window.localStorage.getItem(PENDING_NONCE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingMobileNonce>;
    if (
      typeof parsed.nonce === 'string' &&
      typeof parsed.createdAt === 'number' &&
      Date.now() - parsed.createdAt < 10 * 60 * 1000
    ) {
      return {
        nonce: parsed.nonce,
        authUrl: typeof parsed.authUrl === 'string' ? parsed.authUrl : '',
        createdAt: parsed.createdAt,
      };
    }
    savePendingMobileNonce(null);
    return null;
  } catch {
    return null;
  }
}

/**
 * Zero-fetch local session creation: generates a CSRF nonce on-device and builds the
 * Chrome sign-in URL directly, avoiding cross-origin fetch() calls to preview proxies.
 */
export function createDirectMobileAuthSession(): PendingMobileNonce {
  const nonce = generateRandomHex(24);
  const base = resolveMobileWebBase();
  const authUrl = `${base}/?mobileAuth=1&nonce=${encodeURIComponent(nonce)}`;
  const session: PendingMobileNonce = {
    nonce,
    authUrl,
    createdAt: Date.now(),
  };
  savePendingMobileNonce(session);
  return session;
}

/**
 * Parses `pet411://auth-callback#nonce=...&idToken=...&accessToken=...`
 * (also tolerates query string parameters if a browser converts `#` to `?`).
 */
export function parseMobileAuthCallbackUrl(url: string): MobileAuthCallbackPayload | null {
  if (!url || !url.startsWith('pet411://auth-callback')) return null;
  try {
    const hashIdx = url.indexOf('#');
    const queryIdx = url.indexOf('?');
    const rawParams =
      hashIdx >= 0
        ? url.slice(hashIdx + 1)
        : queryIdx >= 0
          ? url.slice(queryIdx + 1)
          : '';
    if (!rawParams) return null;
    const params = new URLSearchParams(rawParams);
    const nonce = params.get('nonce')?.trim() || '';
    const idToken = params.get('idToken')?.trim() || '';
    const accessToken = params.get('accessToken')?.trim() || '';
    if (!nonce || (!idToken && !accessToken)) return null;
    return { nonce, idToken, accessToken };
  } catch {
    return null;
  }
}

export async function openExternalAuthBrowser(url: string): Promise<void> {
  try {
    const capWindow = window as unknown as {
      Capacitor?: {
        Plugins?: {
          Browser?: {
            open?: (opts: { url: string; presentationStyle?: string }) => Promise<void>;
          };
        };
      };
    };
    const browserPlugin = capWindow.Capacitor?.Plugins?.Browser;
    if (browserPlugin?.open) {
      await browserPlugin.open({ url });
      return;
    }
  } catch {
    // fall through to anchor click
  }

  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function closeExternalAuthBrowser(): Promise<void> {
  try {
    const capWindow = window as unknown as {
      Capacitor?: {
        Plugins?: {
          Browser?: {
            close?: () => Promise<void>;
          };
        };
      };
    };
    await capWindow.Capacitor?.Plugins?.Browser?.close?.();
  } catch {
    // no-op
  }
}
