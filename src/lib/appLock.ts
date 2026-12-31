export interface AppLockConfig {
  enabled: boolean;
  biometricEnabled: boolean;
  pinHash: string;
  pinSalt: string;
  webAuthnCredId?: string;
}

export interface BiometricSupportInfo {
  available: boolean;
  mode: 'android-native' | 'webauthn' | 'none';
  label: string;
}

const STORAGE_PREFIX = 'pet411_app_lock_v1_';

function storageKey(uid: string): string {
  return `${STORAGE_PREFIX}${uid}`;
}

function generateSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashPin(pin: string, salt: string): Promise<string> {
  const input = `${salt}:pet411_applock:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback deterministic hash for non-secure contexts
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16)}`;
}

export function getAppLockConfig(uid: string | null | undefined): AppLockConfig | null {
  if (!uid || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(storageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppLockConfig>;
    if (
      typeof parsed.enabled === 'boolean' &&
      typeof parsed.pinHash === 'string' &&
      parsed.pinHash.length > 0 &&
      typeof parsed.pinSalt === 'string' &&
      parsed.pinSalt.length > 0
    ) {
      return {
        enabled: parsed.enabled,
        biometricEnabled: Boolean(parsed.biometricEnabled),
        pinHash: parsed.pinHash,
        pinSalt: parsed.pinSalt,
        webAuthnCredId: typeof parsed.webAuthnCredId === 'string' ? parsed.webAuthnCredId : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function isAppLockEnabled(uid: string | null | undefined): boolean {
  const cfg = getAppLockConfig(uid);
  return Boolean(cfg?.enabled && cfg.pinHash);
}

export async function saveAppLockPin(
  uid: string,
  pin: string,
  biometricEnabled: boolean,
): Promise<AppLockConfig> {
  if (!/^\d{4}$/.test(pin)) {
    throw new Error('App Open PIN must be exactly 4 digits.');
  }
  const existing = getAppLockConfig(uid);
  const pinSalt = generateSalt();
  const pinHash = await hashPin(pin, pinSalt);
  const next: AppLockConfig = {
    enabled: true,
    biometricEnabled,
    pinHash,
    pinSalt,
    webAuthnCredId: existing?.webAuthnCredId,
  };
  window.localStorage.setItem(storageKey(uid), JSON.stringify(next));
  return next;
}

export function updateAppLockBiometricToggle(uid: string, biometricEnabled: boolean): AppLockConfig | null {
  const existing = getAppLockConfig(uid);
  if (!existing) return null;
  const next: AppLockConfig = { ...existing, biometricEnabled };
  window.localStorage.setItem(storageKey(uid), JSON.stringify(next));
  return next;
}

export function disableAppLock(uid: string): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(storageKey(uid));
  } catch {
    // ignore
  }
}

export async function verifyAppLockPin(uid: string, pin: string): Promise<boolean> {
  const cfg = getAppLockConfig(uid);
  if (!cfg || !/^\d{4}$/.test(pin)) return false;
  const computed = await hashPin(pin, cfg.pinSalt);
  return computed === cfg.pinHash;
}

interface NativeBiometricPlugin {
  isAvailable?: () => Promise<{ available?: boolean; biometryLabel?: string }>;
  authenticate?: (opts: { title?: string; subtitle?: string }) => Promise<{ authenticated?: boolean }>;
}

function getNativeBiometricPlugin(): NativeBiometricPlugin | null {
  if (typeof window === 'undefined') return null;
  const capWindow = window as unknown as {
    Capacitor?: { Plugins?: { Pet411Biometric?: NativeBiometricPlugin } };
  };
  return capWindow.Capacitor?.Plugins?.Pet411Biometric ?? null;
}

export async function checkBiometricSupport(): Promise<BiometricSupportInfo> {
  const nativePlugin = getNativeBiometricPlugin();
  if (nativePlugin?.isAvailable) {
    try {
      const res = await nativePlugin.isAvailable();
      if (res?.available) {
        return {
          available: true,
          mode: 'android-native',
          label: res.biometryLabel || 'Fingerprint / Face Unlock',
        };
      }
    } catch {
      // fall through
    }
  }

  if (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
  ) {
    try {
      const ok = await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      if (ok) {
        return {
          available: true,
          mode: 'webauthn',
          label: 'Device Biometrics',
        };
      }
    } catch {
      // ignore
    }
  }

  return { available: false, mode: 'none', label: 'Biometrics unavailable on this device' };
}

function base64UrlEncode(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(str: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (str.length % 4)) % 4);
  const b64 = (str + pad).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const buf = new ArrayBuffer(bin.length);
  const out = new Uint8Array(buf);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export async function promptBiometricUnlock(
  uid: string,
  subtitle = 'Verify your identity to open PET411',
): Promise<{ ok: boolean; error?: string }> {
  const nativePlugin = getNativeBiometricPlugin();
  if (nativePlugin?.authenticate) {
    try {
      const res = await nativePlugin.authenticate({
        title: 'Unlock PET411',
        subtitle,
      });
      if (res?.authenticated) return { ok: true };
      return { ok: false, error: 'Biometric check cancelled. Enter your 4-digit PIN.' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Biometric check cancelled.';
      return { ok: false, error: msg };
    }
  }

  // WebAuthn local device biometric fallback on supported browsers
  if (typeof navigator !== 'undefined' && navigator.credentials) {
    const cfg = getAppLockConfig(uid);
    const challenge = new Uint8Array(new ArrayBuffer(32));
    crypto.getRandomValues(challenge);

    try {
      if (cfg?.webAuthnCredId) {
        const assertion = await navigator.credentials.get({
          publicKey: {
            challenge,
            allowCredentials: [
              {
                id: base64UrlDecode(cfg.webAuthnCredId),
                type: 'public-key',
                transports: ['internal'],
              },
            ],
            userVerification: 'required',
            timeout: 45_000,
          },
        });
        if (assertion) return { ok: true };
      } else {
        const userId = new Uint8Array(new ArrayBuffer(16));
        crypto.getRandomValues(userId);
        const created = (await navigator.credentials.create({
          publicKey: {
            challenge,
            rp: { name: 'PET411' },
            user: {
              id: userId,
              name: `pet411-${uid.slice(0, 8)}`,
              displayName: 'PET411 Owner',
            },
            pubKeyCredParams: [
              { type: 'public-key', alg: -7 },
              { type: 'public-key', alg: -257 },
            ],
            authenticatorSelection: {
              authenticatorAttachment: 'platform',
              userVerification: 'required',
            },
            timeout: 45_000,
          },
        })) as PublicKeyCredential | null;

        if (created?.rawId && cfg) {
          const updated: AppLockConfig = {
            ...cfg,
            webAuthnCredId: base64UrlEncode(created.rawId),
          };
          window.localStorage.setItem(storageKey(uid), JSON.stringify(updated));
          return { ok: true };
        }
      }
    } catch {
      return { ok: false, error: 'Biometrics cancelled or unavailable. Enter your 4-digit PIN.' };
    }
  }

  return { ok: false, error: 'Use your 4-digit App PIN to unlock.' };
}
