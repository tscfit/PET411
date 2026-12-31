// Salted PBKDF2-SHA256 Adult Medical Lock helper (Web Crypto API)
// Stores only the random salt + derived digest per Firebase user UID.
// Active unlock session state is NEVER written to localStorage/sessionStorage.

const STORAGE_PREFIX = 'pet411_adult_pin_v1_';
const PBKDF2_ITERATIONS = 100_000;

interface StoredPinRecord {
  version: 1;
  saltHex: string;
  hashHex: string;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePinDigestHex(pin: string, salt: Uint8Array): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(pin),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

function storageKey(uid: string): string {
  return `${STORAGE_PREFIX}${uid}`;
}

export function isValidAdultPinFormat(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export function hasAdultPin(uid: string): boolean {
  if (!uid || typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(storageKey(uid));
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<StoredPinRecord>;
    return (
      parsed.version === 1 &&
      typeof parsed.saltHex === 'string' &&
      parsed.saltHex.length === 32 &&
      typeof parsed.hashHex === 'string' &&
      parsed.hashHex.length === 64
    );
  } catch {
    return false;
  }
}

export async function saveAdultPin(uid: string, pin: string): Promise<void> {
  if (!uid || !isValidAdultPinFormat(pin)) {
    throw new Error('Adult PIN must be exactly 4 digits.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hashHex = await derivePinDigestHex(pin, salt);
  const record: StoredPinRecord = {
    version: 1,
    saltHex: bytesToHex(salt),
    hashHex,
  };
  window.localStorage.setItem(storageKey(uid), JSON.stringify(record));
}

export async function verifyAdultPin(uid: string, pin: string): Promise<boolean> {
  if (!uid || !isValidAdultPinFormat(pin)) return false;
  try {
    const raw = window.localStorage.getItem(storageKey(uid));
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<StoredPinRecord>;
    if (!parsed.saltHex || !parsed.hashHex) return false;
    const salt = hexToBytes(parsed.saltHex);
    const candidateHex = await derivePinDigestHex(pin, salt);
    return timingSafeEqualHex(candidateHex, parsed.hashHex);
  } catch {
    return false;
  }
}

export function clearAdultPin(uid: string): void {
  if (!uid || typeof window === 'undefined') return;
  window.localStorage.removeItem(storageKey(uid));
}
