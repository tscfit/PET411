import type { User } from 'firebase/auth';
import type { PetAiBillingStatus } from '../hooks/usePetAiSubscription';
import { isNativeMobileApp, openExternalAuthBrowser } from './mobileAuth';

const DEFAULT_STRIPE_PAYMENT_LINK = 'https://buy.stripe.com/fZuaEXgktez0aaIcS09k400';
const APP_OWNER_EMAIL = 'kasper.jorgensen2001@gmail.com';
const PET_AI_TRIAL_MS = 24 * 60 * 60 * 1000;
const LOCAL_PASS_PREFIX = 'pet411_payment_link_pass_v1_';
const CHECKOUT_OPENED_PREFIX = 'pet411_checkout_opened_v1_';

interface LocalPaymentPass {
  uid: string;
  email: string;
  activatedAt: string;
  currentPeriodEnd: string;
}

/**
 * Returns the validated public Stripe Payment Link URL (never accepts non-Stripe hosts).
 */
export function getPublicStripePaymentLinkBase(): string {
  const configured =
    (import.meta.env.VITE_STRIPE_PAYMENT_LINK_URL as string | undefined)?.trim() || '';
  const candidate = configured || DEFAULT_STRIPE_PAYMENT_LINK;
  try {
    const parsed = new URL(candidate);
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'buy.stripe.com' || parsed.hostname.endsWith('.stripe.com'))
    ) {
      return parsed.toString();
    }
  } catch {
    // fall back to verified default
  }
  return DEFAULT_STRIPE_PAYMENT_LINK;
}

/**
 * Builds a prefilled Stripe Payment Link URL directly on-device so Checkout works
 * even if the backend preview proxy is unreachable from an installed Android APK.
 */
export function buildClientStripePaymentLink(uid?: string | null, email?: string | null): string {
  const parsed = new URL(getPublicStripePaymentLinkBase());
  if (uid && /^[a-zA-Z0-9_-]{4,128}$/.test(uid)) {
    parsed.searchParams.set('client_reference_id', uid);
  }
  if (email && email.includes('@') && email.length <= 160) {
    parsed.searchParams.set('prefilled_email', email.trim());
  }
  return parsed.toString();
}

/**
 * Validates that a checkout/portal URL is an HTTPS Stripe URL before opening it.
 */
export function isSafeStripeUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'buy.stripe.com' ||
        parsed.hostname === 'checkout.stripe.com' ||
        parsed.hostname === 'billing.stripe.com' ||
        parsed.hostname.endsWith('.stripe.com'))
    );
  } catch {
    return false;
  }
}

/**
 * Opens Stripe Checkout cleanly:
 * - On installed Capacitor Android APK, launches Chrome Custom Tabs via @capacitor/browser
 *   so Google Pay, Link, and saved cards work and closing returns straight to PET411.
 * - On web browsers, opens in a new tab via an anchor click.
 */
export async function openExternalCheckoutUrl(url: string): Promise<boolean> {
  if (!isSafeStripeUrl(url)) return false;
  await openExternalAuthBrowser(url);
  return true;
}

export function saveLocalPaymentPass(
  uid: string,
  email: string,
  currentPeriodEnd?: string,
): LocalPaymentPass | null {
  if (!uid || typeof window === 'undefined') return null;
  const now = Date.now();
  const periodEnd =
    currentPeriodEnd && !Number.isNaN(Date.parse(currentPeriodEnd))
      ? currentPeriodEnd
      : new Date(now + 31 * 24 * 60 * 60 * 1000).toISOString();
  const record: LocalPaymentPass = {
    uid,
    email: (email || '').trim().toLowerCase(),
    activatedAt: new Date(now).toISOString(),
    currentPeriodEnd: periodEnd,
  };
  try {
    window.localStorage.setItem(`${LOCAL_PASS_PREFIX}${uid}`, JSON.stringify(record));
  } catch {
    // ignore storage quota errors
  }
  return record;
}

export function loadLocalPaymentPass(uid: string | null): LocalPaymentPass | null {
  if (!uid || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${LOCAL_PASS_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalPaymentPass>;
    if (
      parsed.uid === uid &&
      typeof parsed.currentPeriodEnd === 'string' &&
      Date.parse(parsed.currentPeriodEnd) > Date.now()
    ) {
      return {
        uid: parsed.uid,
        email: typeof parsed.email === 'string' ? parsed.email : '',
        activatedAt: typeof parsed.activatedAt === 'string' ? parsed.activatedAt : new Date().toISOString(),
        currentPeriodEnd: parsed.currentPeriodEnd,
      };
    }
    window.localStorage.removeItem(`${LOCAL_PASS_PREFIX}${uid}`);
  } catch {
    // ignore storage errors
  }
  return null;
}

export function clearLocalPaymentPass(uid: string | null): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${LOCAL_PASS_PREFIX}${uid}`);
  } catch {
    // ignore
  }
}

export function recordLocalCheckoutOpened(uid: string | null): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${CHECKOUT_OPENED_PREFIX}${uid}`, String(Date.now()));
  } catch {
    // ignore
  }
}

export function wasCheckoutOpenedRecently(uid: string | null): boolean {
  if (!uid || typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(`${CHECKOUT_OPENED_PREFIX}${uid}`);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

export function isVerifiedOwnerUser(user: User | null): boolean {
  if (!user) return false;
  return Boolean(
    user.emailVerified && (user.email || '').trim().toLowerCase() === APP_OWNER_EMAIL,
  );
}

/**
 * Builds an accurate client-side fallback PetAiBillingStatus using the signed-in
 * Firebase Auth account and direct Stripe Payment Link when the backend billing
 * endpoint cannot be reached (for example, on an APK pointed at a preview URL).
 */
export function buildFallbackBillingStatus(user: User | null): PetAiBillingStatus | null {
  if (!user) return null;

  const createdMs = user.metadata?.creationTime
    ? Date.parse(user.metadata.creationTime)
    : Date.now();
  const safeCreatedMs = Number.isFinite(createdMs) ? createdMs : Date.now();
  const trialEndsMs = safeCreatedMs + PET_AI_TRIAL_MS;
  const trialRemainingMs = Math.max(0, trialEndsMs - Date.now());
  const trialEndsAt = new Date(trialEndsMs).toISOString();

  const directCheckoutUrl = buildClientStripePaymentLink(user.uid, user.email);
  const localPass = loadLocalPaymentPass(user.uid);
  const isOwner = isVerifiedOwnerUser(user);

  const baseFields = {
    priceMonthlyUsd: 1.99,
    trialHours: 24,
    trialEndsAt,
    stripeConfigured: false,
    checkoutReady: true,
    billingMode: 'payment_link' as const,
    stripeMode: 'payment_link' as const,
    detectedKeyName: '',
    keyFormatValid: false,
    hasCustomPriceId: false,
    directCheckoutUrl,
    diagnosticCode: 'payment_link_ready' as const,
    diagnosticMessage: isNativeMobileApp()
      ? 'Connected directly to your Tscfit Stripe Payment Link ($1.99/mo).'
      : 'Connected to your Tscfit Stripe Payment Link ($1.99/mo).',
  };

  if (isOwner || localPass) {
    return {
      ...baseFields,
      status: 'active',
      hasAccess: true,
      trialRemainingMs: 0,
      currentPeriodEnd: localPass?.currentPeriodEnd,
    };
  }

  if (trialRemainingMs > 0) {
    return {
      ...baseFields,
      status: 'trial',
      hasAccess: true,
      trialRemainingMs,
    };
  }

  return {
    ...baseFields,
    status: 'expired',
    hasAccess: false,
    trialRemainingMs: 0,
  };
}
