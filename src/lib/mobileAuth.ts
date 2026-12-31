import { Capacitor } from '@capacitor/core';

const DEFAULT_LIVE_API_BASE = 'https://ais-pre-au7l6nlon3xzovcmdfs4gz-942030137688.us-east1.run.app';
const PENDING_AUTH_KEY = 'pet411_pending_mobile_auth_v1';

export interface PendingMobileAuth {
  state: string;
  verifier: string;
  authUrl: string;
  createdAt: number;
}

/**
 * Returns true when running inside the installed Capacitor Android/iOS APK WebView
 * (where Firebase popup OAuth is blocked by Android WebView / unauthorized-domain).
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

export function resolveMobileApiBase(): string {
  const configured =
    (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '') || '';
  if (configured) return configured;
  if (isNativeMobileApp()) return DEFAULT_LIVE_API_BASE;
  return '';
}

export function savePendingMobileAuth(session: PendingMobileAuth | null) {
  try {
    if (!session) {
      window.sessionStorage.removeItem(PENDING_AUTH_KEY);
      window.localStorage.removeItem(PENDING_AUTH_KEY);
      return;
    }
    const serialized = JSON.stringify(session);
    window.sessionStorage.setItem(PENDING_AUTH_KEY, serialized);
    window.localStorage.setItem(PENDING_AUTH_KEY, serialized);
  } catch {
    // ignore storage quota errors
  }
}

export function loadPendingMobileAuth(): PendingMobileAuth | null {
  try {
    const raw =
      window.sessionStorage.getItem(PENDING_AUTH_KEY) ||
      window.localStorage.getItem(PENDING_AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingMobileAuth>;
    if (
      typeof parsed.state === 'string' &&
      typeof parsed.verifier === 'string' &&
      typeof parsed.createdAt === 'number' &&
      Date.now() - parsed.createdAt < 3 * 60 * 1000
    ) {
      return {
        state: parsed.state,
        verifier: parsed.verifier,
        authUrl: typeof parsed.authUrl === 'string' ? parsed.authUrl : '',
        createdAt: parsed.createdAt,
      };
    }
    savePendingMobileAuth(null);
    return null;
  } catch {
    return null;
  }
}

export async function startMobileAuthSession(): Promise<PendingMobileAuth> {
  const base = resolveMobileApiBase();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(`${base}/api/mobile-auth/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as {
      state?: string;
      verifier?: string;
      authUrl?: string;
      error?: string;
    };
    if (!res.ok || !data.state || !data.verifier || !data.authUrl) {
      throw new Error(
        data.error ||
          'Could not start sign-in. Make sure you are connected to the internet and try again.',
      );
    }
    const session: PendingMobileAuth = {
      state: data.state,
      verifier: data.verifier,
      authUrl: data.authUrl,
      createdAt: Date.now(),
    };
    savePendingMobileAuth(session);
    return session;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Sign-in server took too long to respond. Please check your connection and try again.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function exchangeMobileAuthSession(
  state: string,
  verifier: string,
): Promise<
  | { status: 'pending' }
  | { status: 'expired'; error: string }
  | { status: 'ready'; idToken: string; accessToken: string }
> {
  const base = resolveMobileApiBase();
  const res = await fetch(`${base}/api/mobile-auth/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ state, verifier }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    status?: string;
    idToken?: string;
    accessToken?: string;
    error?: string;
  };
  if (res.status === 410 || data.status === 'expired') {
    return {
      status: 'expired',
      error: data.error || 'Sign-in expired. Tap Continue with Google to try again.',
    };
  }
  if (!res.ok) {
    throw new Error(data.error || 'Could not complete sign-in. Please try again.');
  }
  if (data.status === 'ready') {
    return {
      status: 'ready',
      idToken: data.idToken || '',
      accessToken: data.accessToken || '',
    };
  }
  return { status: 'pending' };
}

export async function openExternalAuthBrowser(url: string): Promise<void> {
  // Prefer Capacitor Browser (Android Chrome Custom Tab) when bundled in the APK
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
    // fall through to anchor / window.open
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
    // no-op on Android Chrome Custom Tabs or standard browser
  }
}
