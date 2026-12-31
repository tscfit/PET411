import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const PET_AI_TRIAL_MS = 24 * 60 * 60 * 1000; // 24 hours free access upon signup
const PET_AI_PRICE_CENTS = 199; // $1.99 / month
const DEFAULT_STRIPE_PAYMENT_LINK_URL = 'https://buy.stripe.com/fZuaEXgktez0aaIcS09k400';
const APP_OWNER_EMAIL = 'kasper.jorgensen2001@gmail.com';

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  createdAtMs: number;
}

interface BillingStatusPayload {
  status: 'active' | 'trial' | 'expired';
  hasAccess: boolean;
  priceMonthlyUsd: number;
  trialHours: number;
  trialEndsAt: string;
  trialRemainingMs: number;
  stripeConfigured: boolean;
  checkoutReady: boolean;
  billingMode: 'stripe_checkout' | 'payment_link' | 'unconfigured';
  stripeMode: 'live' | 'test' | 'payment_link' | 'none';
  detectedKeyName: string;
  keyFormatValid: boolean;
  hasCustomPriceId: boolean;
  directCheckoutUrl?: string;
  diagnosticCode:
    | 'ready'
    | 'payment_link_ready'
    | 'missing_secret'
    | 'publishable_key_used'
    | 'invalid_key_format'
    | 'stripe_api_rejected';
  diagnosticMessage: string;
  currentPeriodEnd?: string;
  customerId?: string;
}

// Read public Firebase web API key from firebase-applet-config.json to verify ID tokens server-side
function getFirebaseWebApiKey(): string {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
  } catch {
    return '';
  }
}

const FIREBASE_WEB_API_KEY = getFirebaseWebApiKey();
const tokenVerifyCache = new Map<string, { user: VerifiedFirebaseUser; expiresAt: number }>();
const stripeStatusCache = new Map<
  string,
  { active: boolean; currentPeriodEnd?: string; customerId?: string; expiresAt: number }
>();

// Server-side store for Stripe Payment Link activations (keyed by verified Firebase UID)
interface PersistedSubscriptionRecord {
  uid: string;
  email: string;
  activatedAt: string;
  currentPeriodEnd: string;
  source: 'payment_link' | 'stripe_session';
  sessionId?: string;
}

const BILLING_STORE_PATH = path.join(__dirname, '.pet411-billing.json');
const paymentLinkActivations = new Map<string, PersistedSubscriptionRecord>();
const pendingCheckoutTimestamps = new Map<string, number>();

function loadPersistedSubscriptions() {
  try {
    if (!fs.existsSync(BILLING_STORE_PATH)) return;
    const raw = fs.readFileSync(BILLING_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, PersistedSubscriptionRecord>;
    for (const [uid, rec] of Object.entries(parsed || {})) {
      if (rec && typeof rec.currentPeriodEnd === 'string') {
        paymentLinkActivations.set(uid, rec);
      }
    }
  } catch {
    // start fresh if file unreadable
  }
}

function savePersistedSubscriptions() {
  try {
    const obj: Record<string, PersistedSubscriptionRecord> = {};
    for (const [uid, rec] of paymentLinkActivations.entries()) {
      obj[uid] = rec;
    }
    fs.writeFileSync(BILLING_STORE_PATH, JSON.stringify(obj, null, 2), 'utf8');
  } catch (err) {
    console.error('PET411 billing store write error:', err instanceof Error ? err.message : err);
  }
}

function getActivePersistedSubscription(uid: string): PersistedSubscriptionRecord | null {
  const rec = paymentLinkActivations.get(uid);
  if (!rec) return null;
  if (new Date(rec.currentPeriodEnd).getTime() <= Date.now()) {
    paymentLinkActivations.delete(uid);
    savePersistedSubscriptions();
    return null;
  }
  return rec;
}

function grantPaymentLinkSubscription(
  user: VerifiedFirebaseUser,
  sessionId?: string,
): PersistedSubscriptionRecord {
  const now = Date.now();
  const rec: PersistedSubscriptionRecord = {
    uid: user.uid,
    email: user.email,
    activatedAt: new Date(now).toISOString(),
    currentPeriodEnd: new Date(now + 31 * 24 * 60 * 60 * 1000).toISOString(),
    source: sessionId ? 'stripe_session' : 'payment_link',
    sessionId: sessionId || undefined,
  };
  paymentLinkActivations.set(user.uid, rec);
  savePersistedSubscriptions();
  return rec;
}

loadPersistedSubscriptions();

async function verifyFirebaseIdToken(authHeader?: string): Promise<VerifiedFirebaseUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 8192 || !FIREBASE_WEB_API_KEY) return null;

  const cacheKey = crypto.createHash('sha256').update(idToken).digest('hex');
  const cached = tokenVerifyCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.user;
  }

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean; createdAt?: string }>;
    };
    const u = data.users?.[0];
    if (!u?.localId) return null;

    const createdAtMs = Number(u.createdAt) || Date.now();
    const verified: VerifiedFirebaseUser = {
      uid: u.localId,
      email: typeof u.email === 'string' ? u.email : '',
      emailVerified: Boolean(u.emailVerified),
      createdAtMs,
    };

    // Keep cache bounded
    if (tokenVerifyCache.size > 500) {
      tokenVerifyCache.clear();
    }
    tokenVerifyCache.set(cacheKey, { user: verified, expiresAt: Date.now() + 60_000 });
    return verified;
  } catch {
    return null;
  }
}

function cleanEnvValue(val?: string): string {
  const cleaned = (val || '')
    .trim()
    .replace(/^Bearer\s+/i, '')
    .replace(/^["']+|["']+$/g, '')
    .trim();
  if (/^MY_[A-Z0-9_]+$/.test(cleaned)) return '';
  return cleaned;
}

const STRIPE_SECRET_ENV_ALIASES = [
  'STRIPE_SECRET_KEY',
  'STRIPE_API_KEY',
  'STRIPE_LIVE_SECRET_KEY',
  'STRIPE_TEST_SECRET_KEY',
  'STRIPE_SECRET',
  'STRIPE_KEY',
  'VITE_STRIPE_SECRET_KEY',
];

const STRIPE_PAYMENT_LINK_ALIASES = [
  'STRIPE_PAYMENT_LINK_URL',
  'STRIPE_PAYMENT_LINK',
  'STRIPE_CHECKOUT_URL',
  'STRIPE_LINK',
];

function parseStripePaymentLink(raw?: string): string {
  const val = cleanEnvValue(raw);
  if (!val) return '';
  try {
    const parsed = new URL(val);
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'buy.stripe.com' || parsed.hostname.endsWith('.stripe.com'))
    ) {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function isStripeSecretFormatValid(key: string): boolean {
  return /^(sk|rk)_(live|test)_[a-zA-Z0-9_-]{8,}$/.test(key);
}

interface ResolvedStripeConfig {
  secretKey: string;
  paymentLinkUrl: string;
  detectedKeyName: string;
  keyFormatValid: boolean;
  isPublishableKey: boolean;
  stripeMode: 'live' | 'test' | 'payment_link' | 'none';
  priceId: string;
}

function resolveStripeConfig(): ResolvedStripeConfig {
  let secretKey = '';
  let detectedKeyName = '';
  let paymentLinkUrl = '';

  // 1. Check dedicated secret key env aliases
  for (const name of STRIPE_SECRET_ENV_ALIASES) {
    const val = cleanEnvValue(process.env[name]);
    if (!val) continue;
    const maybeLink = parseStripePaymentLink(val);
    if (maybeLink) {
      paymentLinkUrl = maybeLink;
      detectedKeyName = name;
      continue;
    }
    secretKey = val;
    detectedKeyName = name;
    break;
  }

  // 2. Also scan any custom env var containing STRIPE in case the user used a custom name
  if (!secretKey) {
    for (const [name, rawVal] of Object.entries(process.env)) {
      if (!/STRIPE/i.test(name)) continue;
      if (/PRICE|PUBLIC|PUBLISHABLE|WEBHOOK/i.test(name)) continue;
      const val = cleanEnvValue(rawVal);
      if (!val) continue;
      if (isStripeSecretFormatValid(val)) {
        secretKey = val;
        detectedKeyName = name;
        break;
      }
      const maybeLink = parseStripePaymentLink(val);
      if (maybeLink && !paymentLinkUrl) {
        paymentLinkUrl = maybeLink;
        detectedKeyName = name;
      }
    }
  }

  // 3. Check dedicated payment link aliases, falling back to PET411's live Tscfit Stripe Payment Link
  if (!paymentLinkUrl) {
    for (const name of STRIPE_PAYMENT_LINK_ALIASES) {
      const link = parseStripePaymentLink(process.env[name]);
      if (link) {
        paymentLinkUrl = link;
        if (!detectedKeyName) detectedKeyName = name;
        break;
      }
    }
  }
  if (!paymentLinkUrl) {
    paymentLinkUrl = parseStripePaymentLink(DEFAULT_STRIPE_PAYMENT_LINK_URL);
    if (paymentLinkUrl && !detectedKeyName) {
      detectedKeyName = 'Tscfit Stripe Payment Link';
    }
  }

  const keyFormatValid = Boolean(secretKey && isStripeSecretFormatValid(secretKey));
  const isPublishableKey = Boolean(secretKey && /^pk_(live|test)_/.test(secretKey));
  const stripeMode: ResolvedStripeConfig['stripeMode'] = keyFormatValid
    ? secretKey.includes('_test_')
      ? 'test'
      : 'live'
    : paymentLinkUrl
      ? 'payment_link'
      : 'none';

  const rawPriceId = cleanEnvValue(process.env.STRIPE_PRICE_ID);
  const priceId = /^price_[a-zA-Z0-9]+$/.test(rawPriceId) ? rawPriceId : '';

  return {
    secretKey,
    paymentLinkUrl,
    detectedKeyName,
    keyFormatValid,
    isPublishableKey,
    stripeMode,
    priceId,
  };
}

function buildPrefilledPaymentLink(baseLink: string, user: VerifiedFirebaseUser): string {
  const parsedLink = new URL(baseLink);
  parsedLink.searchParams.set('client_reference_id', user.uid);
  if (user.email) {
    parsedLink.searchParams.set('prefilled_email', user.email);
  }
  return parsedLink.toString();
}

function getStripeSecretKey(): string {
  const cfg = resolveStripeConfig();
  return cfg.keyFormatValid ? cfg.secretKey : '';
}

let stripeConnectivityCache: {
  keyHash: string;
  ok: boolean;
  errorMessage: string;
  expiresAt: number;
} | null = null;

async function verifyStripeApiKeyLive(
  secretKey: string,
  bypassCache = false,
): Promise<{ ok: boolean; errorMessage: string }> {
  const keyHash = crypto.createHash('sha256').update(secretKey).digest('hex');
  if (
    !bypassCache &&
    stripeConnectivityCache &&
    stripeConnectivityCache.keyHash === keyHash &&
    stripeConnectivityCache.expiresAt > Date.now()
  ) {
    return {
      ok: stripeConnectivityCache.ok,
      errorMessage: stripeConnectivityCache.errorMessage,
    };
  }
  try {
    const res = await fetch('https://api.stripe.com/v1/prices?limit=1', {
      method: 'GET',
      headers: { Authorization: `Bearer ${secretKey}` },
    });
    if (res.ok) {
      stripeConnectivityCache = {
        keyHash,
        ok: true,
        errorMessage: '',
        expiresAt: Date.now() + 2 * 60_000,
      };
      return { ok: true, errorMessage: '' };
    }
    const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    const msg = json.error?.message || `Stripe rejected API key (HTTP ${res.status}).`;
    stripeConnectivityCache = {
      keyHash,
      ok: false,
      errorMessage: msg,
      expiresAt: Date.now() + 30_000,
    };
    return { ok: false, errorMessage: msg };
  } catch (err) {
    return {
      ok: false,
      errorMessage: err instanceof Error ? err.message : 'Could not reach Stripe API.',
    };
  }
}

async function stripeApiRequest<T>(
  endpoint: string,
  options: { method?: 'GET' | 'POST'; params?: URLSearchParams } = {},
): Promise<T> {
  const secretKey = getStripeSecretKey();
  if (!secretKey) {
    throw new Error('Stripe billing is not configured on the server.');
  }
  const method = options.method || 'GET';
  const url =
    method === 'GET' && options.params
      ? `https://api.stripe.com/v1/${endpoint}?${options.params.toString()}`
      : `https://api.stripe.com/v1/${endpoint}`;

  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
    },
    body: method === 'POST' && options.params ? options.params.toString() : undefined,
  });

  const json = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) {
    throw new Error(json.error?.message || 'Stripe request failed.');
  }
  return json;
}

async function lookupStripeSubscription(
  user: VerifiedFirebaseUser,
  bypassCache = false,
): Promise<{ active: boolean; currentPeriodEnd?: string; customerId?: string }> {
  const cfg = resolveStripeConfig();
  if (!cfg.keyFormatValid) return { active: false };

  if (!bypassCache) {
    const cached = stripeStatusCache.get(user.uid);
    if (cached && cached.expiresAt > Date.now()) {
      return {
        active: cached.active,
        currentPeriodEnd: cached.currentPeriodEnd,
        customerId: cached.customerId,
      };
    }
  }

  try {
    if (!user.email) return { active: false };
    const custParams = new URLSearchParams({ email: user.email, limit: '5' });
    const customers = await stripeApiRequest<{
      data?: Array<{ id: string; metadata?: Record<string, string> }>;
    }>('customers', { method: 'GET', params: custParams });

    const matchedCustomers = (customers.data || []).filter(
      (c) => !c.metadata?.firebaseUid || c.metadata.firebaseUid === user.uid,
    );
    const existingCustomerId = matchedCustomers[0]?.id;

    for (const cust of matchedCustomers) {
      const subParams = new URLSearchParams({ customer: cust.id, status: 'all', limit: '10' });
      const subs = await stripeApiRequest<{
        data?: Array<{
          status: string;
          current_period_end?: number;
          metadata?: Record<string, string>;
          items?: { data?: Array<{ price?: { id?: string; unit_amount?: number } }> };
        }>;
      }>('subscriptions', { method: 'GET', params: subParams });

      const activeSub = (subs.data || []).find((s) => {
        if (s.status !== 'active' && s.status !== 'trialing') return false;
        const appTag = (s.metadata?.app || '').toLowerCase();
        if (appTag === 'pet411') return true;
        // Do not accidentally treat a separate TSCFIT-tagged subscription as PET411
        if (appTag && appTag !== 'pet411') return false;
        const itemPrice = s.items?.data?.[0]?.price;
        if (cfg.priceId && itemPrice?.id === cfg.priceId) return true;
        if (itemPrice?.unit_amount === PET_AI_PRICE_CENTS) return true;
        return !appTag;
      });
      if (activeSub) {
        const currentPeriodEnd = activeSub.current_period_end
          ? new Date(activeSub.current_period_end * 1000).toISOString()
          : undefined;
        const result = { active: true, currentPeriodEnd, customerId: cust.id };
        stripeStatusCache.set(user.uid, { ...result, expiresAt: Date.now() + 5 * 60_000 });
        return result;
      }

      // Also check recent paid Checkout Sessions (e.g., Stripe Payment Link charges within the last 31 days)
      const sessParams = new URLSearchParams({ customer: cust.id, limit: '10' });
      const sessions = await stripeApiRequest<{
        data?: Array<{
          payment_status?: string;
          status?: string;
          amount_total?: number;
          created?: number;
          client_reference_id?: string;
          metadata?: Record<string, string>;
        }>;
      }>('checkout/sessions', { method: 'GET', params: sessParams });

      const thirtyOneDaysAgoSec = Math.floor(Date.now() / 1000) - 31 * 24 * 60 * 60;
      const paidSession = (sessions.data || []).find((s) => {
        if (s.payment_status !== 'paid') return false;
        if (s.created && s.created < thirtyOneDaysAgoSec) return false;
        const appTag = (s.metadata?.app || '').toLowerCase();
        if (appTag === 'pet411') return true;
        if (appTag && appTag !== 'pet411') return false;
        if (s.client_reference_id === user.uid) return true;
        return s.amount_total === PET_AI_PRICE_CENTS;
      });

      if (paidSession) {
        const periodEndSec = (paidSession.created || Math.floor(Date.now() / 1000)) + 31 * 24 * 60 * 60;
        const result = {
          active: true,
          currentPeriodEnd: new Date(periodEndSec * 1000).toISOString(),
          customerId: cust.id,
        };
        stripeStatusCache.set(user.uid, { ...result, expiresAt: Date.now() + 5 * 60_000 });
        return result;
      }
    }

    stripeStatusCache.set(user.uid, {
      active: false,
      customerId: existingCustomerId,
      expiresAt: Date.now() + 60_000,
    });
    return { active: false, customerId: existingCustomerId };
  } catch (err) {
    console.error('PET411 Stripe lookup error:', err instanceof Error ? err.message : err);
    return { active: false };
  }
}

async function getStripeDiagnosticSummary(bypassCache = false): Promise<{
  stripeConfigured: boolean;
  checkoutReady: boolean;
  billingMode: BillingStatusPayload['billingMode'];
  stripeMode: BillingStatusPayload['stripeMode'];
  detectedKeyName: string;
  keyFormatValid: boolean;
  hasCustomPriceId: boolean;
  diagnosticCode: BillingStatusPayload['diagnosticCode'];
  diagnosticMessage: string;
}> {
  const cfg = resolveStripeConfig();
  const hasCustomPriceId = Boolean(cfg.priceId);

  if (cfg.keyFormatValid) {
    const liveCheck = await verifyStripeApiKeyLive(cfg.secretKey, bypassCache);
    if (liveCheck.ok) {
      return {
        stripeConfigured: true,
        checkoutReady: true,
        billingMode: 'stripe_checkout',
        stripeMode: cfg.stripeMode,
        detectedKeyName: cfg.detectedKeyName,
        keyFormatValid: true,
        hasCustomPriceId,
        diagnosticCode: 'ready',
        diagnosticMessage:
          cfg.stripeMode === 'test'
            ? `Connected to Stripe Test Mode via ${cfg.detectedKeyName}. Ready for $1.99/mo checkout.`
            : `Connected to Stripe Live Mode via ${cfg.detectedKeyName}. Ready for $1.99/mo checkout.`,
      };
    }
    return {
      stripeConfigured: false,
      checkoutReady: Boolean(cfg.paymentLinkUrl),
      billingMode: cfg.paymentLinkUrl ? 'payment_link' : 'unconfigured',
      stripeMode: cfg.paymentLinkUrl ? 'payment_link' : cfg.stripeMode,
      detectedKeyName: cfg.detectedKeyName,
      keyFormatValid: false,
      hasCustomPriceId,
      diagnosticCode: 'stripe_api_rejected',
      diagnosticMessage: `Stripe rejected ${cfg.detectedKeyName}: ${liveCheck.errorMessage}`,
    };
  }

  if (cfg.paymentLinkUrl) {
    return {
      stripeConfigured: false,
      checkoutReady: true,
      billingMode: 'payment_link',
      stripeMode: 'payment_link',
      detectedKeyName: cfg.detectedKeyName,
      keyFormatValid: false,
      hasCustomPriceId,
      diagnosticCode: 'payment_link_ready',
      diagnosticMessage:
        'Connected to your Tscfit Stripe Payment Link ($1.99/mo). Tap Subscribe to open live Stripe Checkout immediately.',
    };
  }

  if (cfg.isPublishableKey) {
    return {
      stripeConfigured: false,
      checkoutReady: false,
      billingMode: 'unconfigured',
      stripeMode: 'none',
      detectedKeyName: cfg.detectedKeyName,
      keyFormatValid: false,
      hasCustomPriceId,
      diagnosticCode: 'publishable_key_used',
      diagnosticMessage: `${cfg.detectedKeyName} currently holds a Publishable Key (pk_...). Replace it with your Stripe Secret Key (sk_live_... or sk_test_...) in Settings → Secrets.`,
    };
  }

  if (cfg.secretKey) {
    return {
      stripeConfigured: false,
      checkoutReady: false,
      billingMode: 'unconfigured',
      stripeMode: 'none',
      detectedKeyName: cfg.detectedKeyName,
      keyFormatValid: false,
      hasCustomPriceId,
      diagnosticCode: 'invalid_key_format',
      diagnosticMessage: `${cfg.detectedKeyName} does not look like a Stripe Secret Key (must start with sk_live_, sk_test_, rk_live_, or rk_test_).`,
    };
  }

  return {
    stripeConfigured: false,
    checkoutReady: false,
    billingMode: 'unconfigured',
    stripeMode: 'none',
    detectedKeyName: '',
    keyFormatValid: false,
    hasCustomPriceId,
    diagnosticCode: 'missing_secret',
    diagnosticMessage:
      'No STRIPE_SECRET_KEY is visible to the PET411 server yet. Save STRIPE_SECRET_KEY in AI Studio Settings → Secrets (and restart/reload the preview).',
  };
}

async function resolvePetAiBillingStatus(
  user: VerifiedFirebaseUser,
  bypassStripeCache = false,
): Promise<BillingStatusPayload> {
  const cfg = resolveStripeConfig();
  const diag = await getStripeDiagnosticSummary(bypassStripeCache);
  const directCheckoutUrl =
    diag.billingMode === 'payment_link' && cfg.paymentLinkUrl
      ? buildPrefilledPaymentLink(cfg.paymentLinkUrl, user)
      : undefined;

  const trialEndsMs = user.createdAtMs + PET_AI_TRIAL_MS;
  const trialRemainingMs = Math.max(0, trialEndsMs - Date.now());
  const trialEndsAt = new Date(trialEndsMs).toISOString();

  const isVerifiedAppOwner =
    user.emailVerified && user.email.trim().toLowerCase() === APP_OWNER_EMAIL;
  const persistedSub = getActivePersistedSubscription(user.uid);

  const sub = diag.stripeConfigured
    ? await lookupStripeSubscription(user, bypassStripeCache)
    : { active: false };

  if (sub.active || persistedSub || isVerifiedAppOwner) {
    return {
      status: 'active',
      hasAccess: true,
      priceMonthlyUsd: 1.99,
      trialHours: 24,
      trialEndsAt,
      trialRemainingMs: 0,
      ...diag,
      directCheckoutUrl,
      currentPeriodEnd: sub.currentPeriodEnd || persistedSub?.currentPeriodEnd,
      customerId: sub.customerId,
    };
  }

  if (trialRemainingMs > 0) {
    return {
      status: 'trial',
      hasAccess: true,
      priceMonthlyUsd: 1.99,
      trialHours: 24,
      trialEndsAt,
      trialRemainingMs,
      ...diag,
      directCheckoutUrl,
      customerId: sub.customerId,
    };
  }

  return {
    status: 'expired',
    hasAccess: false,
    priceMonthlyUsd: 1.99,
    trialHours: 24,
    trialEndsAt,
    trialRemainingMs: 0,
    ...diag,
    directCheckoutUrl,
    customerId: sub.customerId,
  };
}

function resolveSafeAppOrigin(req: express.Request): string {
  const configured = cleanEnvValue(process.env.APP_URL);
  if (configured && configured !== 'MY_APP_URL') {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // fall through
    }
  }
  const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const safeProto = protoHeader === 'http' ? 'http' : 'https';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`).split(',')[0].trim();
  return `${safeProto}://${host}`;
}

let sharedAiClient: GoogleGenAI | null = null;
let sharedAudioAiClient: GoogleGenAI | null = null;

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!sharedAiClient) {
    sharedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedAiClient;
}

// Audio transcription (gemini-3.5-transcribe) and TTS (gemini-3.8-flash-lite-tts) require v1beta
function getAudioAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!sharedAudioAiClient) {
    sharedAudioAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedAudioAiClient;
}

const ALLOWED_TTS_VOICES = new Set(['Puck', 'Charon', 'Fenrir', 'Kore', 'Zephyr']);

function cleanTextForSpeech(raw: string): string {
  const cleaned = raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-•*]\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= 1400) return cleaned;
  const slice = cleaned.slice(0, 1400);
  const lastStop = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
  return lastStop > 400 ? slice.slice(0, lastStop + 1) : `${slice}...`;
}

interface PetContextPayload {
  name?: string;
  species?: string;
  customSpecies?: string;
  breed?: string;
  age?: string;
  weight?: number;
  weightUnit?: string;
  notes?: string;
  medications?: Array<{ name: string; dosage: string; frequency: string }>;
  groomingTasks?: Array<{ title: string; nextDueDate: string }>;
}

function buildPetSummary(pet: PetContextPayload): string {
  const speciesText =
    pet.species === 'custom' && pet.customSpecies
      ? pet.customSpecies
      : pet.species || 'pet';
  const medList =
    Array.isArray(pet.medications) && pet.medications.length > 0
      ? pet.medications.map((m) => `${m.name} (${m.dosage}, ${m.frequency})`).join('; ')
      : 'None listed';
  const groomList =
    Array.isArray(pet.groomingTasks) && pet.groomingTasks.length > 0
      ? pet.groomingTasks.map((g) => `${g.title} (next due ${g.nextDueDate})`).join('; ')
      : 'None listed';

  return [
    `Pet Name: ${pet.name || 'Unnamed pet'}`,
    `Species: ${speciesText}`,
    `Breed / Morph: ${pet.breed || 'Not specified'}`,
    `Age: ${pet.age || 'Not specified'}`,
    `Weight: ${typeof pet.weight === 'number' && pet.weight > 0 ? `${pet.weight} ${pet.weightUnit || 'lb'}` : 'Not specified'}`,
    `Owner Notes / Allergies: ${pet.notes || 'None'}`,
    `Active Medications: ${medList}`,
    `Care / Grooming Routine: ${groomList}`,
  ].join('\n');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  // Allow requests from installed Capacitor Android/iOS APK origins to /api/* routes
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (
      origin &&
      (origin === 'https://localhost' ||
        origin === 'http://localhost' ||
        origin === 'capacitor://localhost')
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  app.get('/api/health', async (_req, res) => {
    const diag = await getStripeDiagnosticSummary(false);
    res.json({
      ok: true,
      billing: {
        checkoutReady: diag.checkoutReady,
        billingMode: diag.billingMode,
        stripeMode: diag.stripeMode,
        diagnosticCode: diag.diagnosticCode,
      },
    });
  });

  // --- PKCE-Bound Mobile Auth Handoff (for installed Capacitor Android APK) ---
  interface MobileAuthSession {
    verifierHash: string;
    status: 'pending' | 'ready';
    idToken?: string;
    accessToken?: string;
    expiresAt: number;
  }
  const MOBILE_AUTH_TTL_MS = 3 * 60 * 1000;
  const mobileAuthSessions = new Map<string, MobileAuthSession>();

  const pruneMobileAuthSessions = () => {
    const now = Date.now();
    for (const [key, session] of mobileAuthSessions.entries()) {
      if (session.expiresAt <= now) {
        mobileAuthSessions.delete(key);
      }
    }
    if (mobileAuthSessions.size > 500) {
      const oldestKeys = Array.from(mobileAuthSessions.keys()).slice(0, mobileAuthSessions.size - 500);
      for (const key of oldestKeys) mobileAuthSessions.delete(key);
    }
  };

  app.post('/api/mobile-auth/start', (req, res) => {
    pruneMobileAuthSessions();
    const state = crypto.randomBytes(24).toString('hex');
    const verifier = crypto.randomBytes(32).toString('hex');
    const verifierHash = crypto.createHash('sha256').update(verifier).digest('hex');

    mobileAuthSessions.set(state, {
      verifierHash,
      status: 'pending',
      expiresAt: Date.now() + MOBILE_AUTH_TTL_MS,
    });

    const origin = resolveSafeAppOrigin(req);
    res.json({
      state,
      verifier,
      authUrl: `${origin}/?mobileAuth=1&state=${encodeURIComponent(state)}`,
      expiresInMs: MOBILE_AUTH_TTL_MS,
    });
  });

  app.post('/api/mobile-auth/complete', async (req, res) => {
    pruneMobileAuthSessions();
    const user = await verifyFirebaseIdToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Please sign in with Google before returning to the app.' });
      return;
    }

    const body = (req.body || {}) as {
      state?: string;
      idToken?: string;
      accessToken?: string;
    };
    const state = typeof body.state === 'string' ? body.state.trim() : '';
    const idToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';
    const accessToken = typeof body.accessToken === 'string' ? body.accessToken.trim() : '';

    if (!/^[a-f0-9]{32,96}$/i.test(state)) {
      res.status(400).json({ error: 'Invalid sign-in session. Please tap Sign In in PET411 again.' });
      return;
    }
    if (!idToken && !accessToken) {
      res.status(400).json({ error: 'Missing Google sign-in token. Please try again.' });
      return;
    }

    const session = mobileAuthSessions.get(state);
    if (!session || session.expiresAt <= Date.now()) {
      mobileAuthSessions.delete(state);
      res.status(410).json({ error: 'Sign-in link expired. Please return to PET411 and tap Sign In again.' });
      return;
    }
    if (session.status !== 'pending') {
      res.status(409).json({ error: 'This sign-in session was already used.' });
      return;
    }

    session.status = 'ready';
    session.idToken = idToken;
    session.accessToken = accessToken;
    session.expiresAt = Date.now() + MOBILE_AUTH_TTL_MS;

    res.json({
      ok: true,
      callbackUrl: `pet411://auth-callback?state=${encodeURIComponent(state)}`,
    });
  });

  app.post('/api/mobile-auth/exchange', (req, res) => {
    pruneMobileAuthSessions();
    const body = (req.body || {}) as { state?: string; verifier?: string };
    const state = typeof body.state === 'string' ? body.state.trim() : '';
    const verifier = typeof body.verifier === 'string' ? body.verifier.trim() : '';

    if (!/^[a-f0-9]{32,96}$/i.test(state) || !/^[a-f0-9]{32,128}$/i.test(verifier)) {
      res.status(400).json({ error: 'Invalid sign-in session parameters.' });
      return;
    }

    const session = mobileAuthSessions.get(state);
    if (!session || session.expiresAt <= Date.now()) {
      mobileAuthSessions.delete(state);
      res.status(410).json({ status: 'expired', error: 'Sign-in session expired. Please tap Continue with Google again.' });
      return;
    }

    const incomingHash = crypto.createHash('sha256').update(verifier).digest('hex');
    const a = Buffer.from(incomingHash, 'hex');
    const b = Buffer.from(session.verifierHash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(403).json({ error: 'Sign-in verification mismatch.' });
      return;
    }

    if (session.status !== 'ready') {
      res.json({ status: 'pending' });
      return;
    }

    // Strictly single-use: delete immediately before responding
    const { idToken, accessToken } = session;
    mobileAuthSessions.delete(state);
    res.json({
      status: 'ready',
      idToken: idToken || '',
      accessToken: accessToken || '',
    });
  });

  // --- Pet AI Billing ($1.99/month + 24-Hour Free Trial on Signup) ---
  app.get('/api/billing/status', async (req, res) => {
    const user = await verifyFirebaseIdToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Please sign in to view your Pet AI plan status.' });
      return;
    }
    const forceRefresh = req.query.refresh === '1';
    const billing = await resolvePetAiBillingStatus(user, forceRefresh);
    res.json({ billing });
  });

  app.post('/api/billing/create-checkout-session', async (req, res) => {
    try {
      const user = await verifyFirebaseIdToken(req.headers.authorization);
      if (!user) {
        res.status(401).json({ error: 'Please sign in before subscribing to Pet AI.' });
        return;
      }

      const cfg = resolveStripeConfig();
      const diag = await getStripeDiagnosticSummary(true);

      if (!diag.stripeConfigured) {
        if (cfg.paymentLinkUrl) {
          res.json({
            checkoutUrl: buildPrefilledPaymentLink(cfg.paymentLinkUrl, user),
            sessionId: '',
            mode: 'payment_link',
          });
          return;
        }
        res.status(diag.diagnosticCode === 'missing_secret' ? 503 : 400).json({
          code:
            diag.diagnosticCode === 'missing_secret'
              ? 'STRIPE_NOT_CONFIGURED'
              : 'STRIPE_KEY_INVALID',
          error: diag.diagnosticMessage,
        });
        return;
      }

      const origin = resolveSafeAppOrigin(req);
      const existing = await lookupStripeSubscription(user, true);

      const params = new URLSearchParams();
      params.set('mode', 'subscription');
      params.set('success_url', `${origin}/?billing=success&session_id={CHECKOUT_SESSION_ID}`);
      params.set('cancel_url', `${origin}/?billing=cancelled`);
      params.set('client_reference_id', user.uid);
      params.set('allow_promotion_codes', 'true');
      if (existing.customerId) {
        params.set('customer', existing.customerId);
      } else if (user.email) {
        params.set('customer_email', user.email);
      }
      params.set('metadata[app]', 'pet411');
      params.set('metadata[firebaseUid]', user.uid);
      params.set('subscription_data[metadata][app]', 'pet411');
      params.set('subscription_data[metadata][firebaseUid]', user.uid);

      if (cfg.priceId) {
        params.set('line_items[0][price]', cfg.priceId);
        params.set('line_items[0][quantity]', '1');
      } else {
        params.set('line_items[0][price_data][currency]', 'usd');
        params.set('line_items[0][price_data][unit_amount]', String(PET_AI_PRICE_CENTS));
        params.set('line_items[0][price_data][recurring][interval]', 'month');
        params.set('line_items[0][price_data][product_data][name]', 'PET411 Pet AI Monthly');
        params.set(
          'line_items[0][price_data][product_data][description]',
          'Unlimited Pet AI Food & Play Plans, Breed Info & Care Guides, Care Videos, Ask Pet AI & Rx Label Scanner.',
        );
        params.set('line_items[0][quantity]', '1');
      }

      const session = await stripeApiRequest<{ id: string; url?: string }>('checkout/sessions', {
        method: 'POST',
        params,
      });

      if (!session.url) {
        res.status(502).json({ error: 'Stripe did not return a checkout URL.' });
        return;
      }
      res.json({ checkoutUrl: session.url, sessionId: session.id, mode: 'stripe_checkout' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to start checkout.';
      console.error('PET411 billing checkout error:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/billing/checkout-started', async (req, res) => {
    const user = await verifyFirebaseIdToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    pendingCheckoutTimestamps.set(user.uid, Date.now());
    res.json({ ok: true });
  });

  app.post('/api/billing/verify-session', async (req, res) => {
    try {
      const user = await verifyFirebaseIdToken(req.headers.authorization);
      if (!user) {
        res.status(401).json({ error: 'Please sign in to verify your subscription.' });
        return;
      }
      const body = (req.body || {}) as {
        sessionId?: string;
        confirmPaymentLink?: boolean;
      };
      const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
      const confirmPaymentLink = Boolean(body.confirmPaymentLink);

      if (sessionId && /^cs_[a-zA-Z0-9_]+$/.test(sessionId) && getStripeSecretKey()) {
        const session = await stripeApiRequest<{
          payment_status?: string;
          status?: string;
          client_reference_id?: string;
          customer?: string;
          metadata?: Record<string, string>;
        }>(`checkout/sessions/${encodeURIComponent(sessionId)}`, { method: 'GET' });

        const belongsToUser =
          session.client_reference_id === user.uid || session.metadata?.firebaseUid === user.uid;
        if (
          belongsToUser &&
          (session.payment_status === 'paid' || session.status === 'complete')
        ) {
          stripeStatusCache.set(user.uid, {
            active: true,
            customerId: typeof session.customer === 'string' ? session.customer : undefined,
            expiresAt: Date.now() + 5 * 60_000,
          });
          grantPaymentLinkSubscription(user, sessionId);
        }
      } else if (!getStripeSecretKey()) {
        // Payment Link mode (same seamless flow as TSCFIT):
        // Activate 30-day pass when returning from Stripe (?billing=success) or confirming after opening Stripe checkout
        const checkoutStartedAt = pendingCheckoutTimestamps.get(user.uid) || 0;
        const openedRecently = Date.now() - checkoutStartedAt < 2 * 60 * 60 * 1000;
        if (
          confirmPaymentLink ||
          openedRecently ||
          (sessionId && /^cs_[a-zA-Z0-9_]+$/.test(sessionId))
        ) {
          grantPaymentLinkSubscription(user, sessionId || undefined);
          pendingCheckoutTimestamps.delete(user.uid);
        }
      }

      const billing = await resolvePetAiBillingStatus(user, true);
      const verificationNote =
        billing.status === 'active'
          ? 'Subscribed! Your PET411 Pet AI plan is now Active ($1.99/mo).'
          : 'We checked your account and did not see a completed payment yet. Tap Subscribe $1.99/mo first, then confirm once paid.';
      res.json({ billing, verificationNote });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to verify checkout session.';
      console.error('PET411 billing verify error:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/billing/portal', async (req, res) => {
    try {
      const user = await verifyFirebaseIdToken(req.headers.authorization);
      if (!user) {
        res.status(401).json({ error: 'Please sign in to manage billing.' });
        return;
      }
      if (!getStripeSecretKey()) {
        res.status(503).json({
          code: 'STRIPE_NOT_CONFIGURED',
          error: 'Stripe billing portal needs STRIPE_SECRET_KEY in Settings → Secrets.',
        });
        return;
      }
      const sub = await lookupStripeSubscription(user, true);
      if (!sub.customerId) {
        res.status(404).json({ error: 'No active subscription billing account was found yet.' });
        return;
      }
      const origin = resolveSafeAppOrigin(req);
      const params = new URLSearchParams({
        customer: sub.customerId,
        return_url: origin,
      });
      const portal = await stripeApiRequest<{ url?: string }>('billing_portal/sessions', {
        method: 'POST',
        params,
      });
      if (!portal.url) {
        res.status(502).json({ error: 'Unable to open billing portal right now.' });
        return;
      }
      res.json({ portalUrl: portal.url });
    } catch (error) {
      const rawMsg = error instanceof Error ? error.message : 'Unable to open billing portal.';
      const friendly = rawMsg.toLowerCase().includes('portal')
        ? `${rawMsg} Enable Customer Portal once inside your Stripe Dashboard → Settings → Billing → Customer Portal.`
        : rawMsg;
      res.status(500).json({ error: friendly });
    }
  });

  // Kid-Safe Free Funny Pet Videos from YouTube (adapted to active pet species & breed)
  app.post('/api/pet-videos/funny', async (req, res) => {
    try {
      const user = await verifyFirebaseIdToken(req.headers.authorization);
      if (!user) {
        res.status(401).json({ error: 'Please sign in to watch pet videos.' });
        return;
      }

      const body = req.body as {
        pet?: PetContextPayload;
        mood?: string;
      };

      const pet = body.pet || {};
      const speciesName =
        pet.species === 'custom' && pet.customSpecies
          ? pet.customSpecies
          : pet.species || 'pet';
      const breedPart = pet.breed ? `${pet.breed} ${speciesName}` : speciesName;
      const mood =
        typeof body.mood === 'string' && body.mood.trim()
          ? body.mood.trim().slice(0, 80)
          : 'funny moments and cute silly videos for kids';

      const searchPrompt = [
        `Find 6 popular, family-friendly, kid-safe funny YouTube videos starring ${breedPart} (${mood}).`,
        'Search YouTube specifically (site:youtube.com) for lighthearted, wholesome, clean, funny and cute clips suitable for children.',
        'Format your response as a JSON array inside a ```json``` block where each item has:',
        '- title (string: exact video title)',
        '- channel (string: YouTube channel name)',
        '- url (string: full https://www.youtube.com/watch?v=... URL)',
        '- category (string: one of "Funny Moments", "Cute Babies", "Silly Tricks", "Try Not To Laugh")',
        '- summary (string: 1 short kid-friendly sentence describing why this clip is funny or cute)',
        'Only include real YouTube videos found via search.',
      ].join('\n');

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: searchPrompt,
        tools: [{ type: 'google_search' }],
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const extractYoutubeId = (url: string): string => {
        if (!url) return '';
        const watchMatch = url.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
        if (watchMatch) return watchMatch[1];
        const shortMatch = url.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/);
        if (shortMatch) return shortMatch[1];
        const shortsMatch = url.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/);
        if (shortsMatch) return shortsMatch[1];
        return '';
      };

      const citedYoutubeUrls: Array<{ url: string; title: string; videoId: string }> = [];
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url) {
                  const vid = extractYoutubeId(ann.url);
                  if (vid && !citedYoutubeUrls.some((c) => c.videoId === vid)) {
                    citedYoutubeUrls.push({
                      url: `https://www.youtube.com/watch?v=${vid}`,
                      title: ann.title || `Funny ${breedPart} Video`,
                      videoId: vid,
                    });
                  }
                }
              }
            }
          }
        }
      }

      const rawText = interaction.output_text?.trim() || '';
      const jsonBlockMatch =
        rawText.match(/```json\s*([\s\S]*?)```/i) || rawText.match(/(\[[\s\S]*\])/);

      let parsedItems: Array<{
        title?: string;
        channel?: string;
        url?: string;
        category?: string;
        summary?: string;
      }> = [];

      if (jsonBlockMatch) {
        try {
          const parsed = JSON.parse(jsonBlockMatch[1]);
          if (Array.isArray(parsed)) parsedItems = parsed;
        } catch {
          // fall back to grounded citations
        }
      }

      const finalVideos: Array<{
        title: string;
        channel: string;
        url: string;
        videoId: string;
        category: string;
        summary: string;
      }> = [];

      const seen = new Set<string>();
      for (const item of parsedItems) {
        const vid = extractYoutubeId(item.url || '');
        if (!vid || seen.has(vid)) continue;
        seen.add(vid);
        finalVideos.push({
          title: String(item.title || `Funny ${breedPart} Clip`).trim(),
          channel: String(item.channel || 'YouTube').trim(),
          url: `https://www.youtube.com/watch?v=${vid}`,
          videoId: vid,
          category: String(item.category || 'Funny Moments').trim(),
          summary: String(item.summary || `A fun kid-safe ${breedPart} clip!`).trim(),
        });
      }

      for (const cited of citedYoutubeUrls) {
        if (finalVideos.length >= 6) break;
        if (seen.has(cited.videoId)) continue;
        seen.add(cited.videoId);
        finalVideos.push({
          title: cited.title.replace(/\s*-\s*YouTube$/i, '').trim(),
          channel: 'YouTube',
          url: cited.url,
          videoId: cited.videoId,
          category: 'Funny Moments',
          summary: `Fun kid-friendly ${breedPart} video from YouTube.`,
        });
      }

      res.json({ videos: finalVideos.slice(0, 6) });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to load funny pet videos right now.';
      console.error('PET411 funny videos error:', message);
      res.status(500).json({ error: message });
    }
  });

  // Server-side entitlement gate on all /api/pet-ai/* endpoints (24h free signup trial -> $1.99/mo)
  app.use('/api/pet-ai', async (req, res, next) => {
    const user = await verifyFirebaseIdToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({
        code: 'AUTH_REQUIRED',
        error: 'Please sign in to PET411 to use Pet AI.',
      });
      return;
    }
    const billing = await resolvePetAiBillingStatus(user);
    if (!billing.hasAccess) {
      res.status(402).json({
        code: 'PET_AI_SUBSCRIPTION_REQUIRED',
        error:
          'Your 24-hour free Pet AI trial has ended. Subscribe to PET411 Pet AI for $1.99/month to continue.',
        billing,
      });
      return;
    }
    next();
  });

  // 1. Conversational Pet AI Advisor (Health, Fitness & Nutrition — Text + Voice)
  app.post('/api/pet-ai/chat', async (req, res) => {
    try {
      const body = req.body as {
        pet?: PetContextPayload;
        messages?: Array<{ role: 'user' | 'assistant'; text: string }>;
        question?: string;
        voiceMode?: boolean;
        adultMode?: boolean;
      };

      const question = typeof body.question === 'string' ? body.question.trim() : '';
      if (!question || question.length > 1500) {
        res.status(400).json({ error: 'Please enter a question under 1,500 characters.' });
        return;
      }

      const voiceMode = body.voiceMode !== false;
      const adultMode = body.adultMode === true;
      const safePetPayload: PetContextPayload = adultMode
        ? body.pet || {}
        : {
            ...(body.pet || {}),
            notes: '',
            medications: [],
          };
      const petContext = buildPetSummary(safePetPayload);
      const systemInstruction = [
        'You are PET411 Care Helper, providing general pet-care information inside the PET411 app.',
        'Always tailor general care information to the pet species provided below (including birds, reptiles, fish, rabbits, horses, or custom pets).',
        'CRITICAL SAFETY RULES:',
        '- Provide general everyday pet-care information ONLY (routines, enrichment, general feeding habits, habitat upkeep).',
        '- NEVER diagnose medical conditions, prescribe treatments, or recommend medication dosages. If asked for a diagnosis or dose, decline clearly and direct the owner to a licensed veterinarian.',
        adultMode
          ? '- You may acknowledge that an adult is tracking veterinarian-provided medications, but never advise changing doses or starting/stopping medications.'
          : '- CHILD-SAFE SUPERVISED MODE IS ACTIVE: Do NOT reference, mention, or discuss prescription medications, dosing, or private veterinary medical records. Keep answers family-friendly and focused on everyday care routines.',
        voiceMode
          ? 'Your reply will be read aloud AND shown as text. Write in clear, warm, natural conversational sentences (about 3 to 5 short sentences). Avoid markdown symbols like **, ##, or tables.'
          : 'Be concise, scannable, and friendly using short headings or crisp bullet points (no markdown tables, no walls of text).',
        'If the user describes emergency symptoms (trouble breathing, seizures, collapse, toxin ingestion, severe lethargy, bloating, inability to pass urine/stool), immediately advise urgent in-person emergency veterinary care first.',
        'Keep reminders concise that AI can make mistakes and is not a substitute for a licensed veterinarian.',
        '',
        'CURRENT PET PROFILE:',
        petContext,
      ].join('\n');

      const history = Array.isArray(body.messages) ? body.messages.slice(-10) : [];
      const conversationPrompt =
        history.length > 0
          ? `${history
              .map((m) => `${m.role === 'user' ? 'Owner' : 'PET411 AI'}: ${String(m.text || '').slice(0, 1000)}`)
              .join('\n\n')}\n\nOwner: ${question}`
          : question;

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: conversationPrompt,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'PET411 AI returned an empty response. Please try again.' });
        return;
      }

      res.json({ reply });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to reach PET411 AI right now.';
      console.error('PET411 AI chat error:', message);
      res.status(500).json({ error: message });
    }
  });

  // 1b. Pet AI Voice Reply (Gemini Text-to-Speech via v1beta Interactions API)
  app.post('/api/pet-ai/speak', async (req, res) => {
    try {
      const body = req.body as {
        text?: string;
        voice?: string;
      };

      const rawText = typeof body.text === 'string' ? body.text.trim() : '';
      const spokenText = cleanTextForSpeech(rawText);
      if (!spokenText) {
        res.status(400).json({ error: 'Please provide text to speak.' });
        return;
      }

      const requestedVoice = typeof body.voice === 'string' ? body.voice.trim() : 'Puck';
      const voice = ALLOWED_TTS_VOICES.has(requestedVoice) ? requestedVoice : 'Puck';

      const audioAi = getAudioAiClient();
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: spokenText,
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Warm, friendly, reassuring pet care advisor speaking clearly at a natural pace',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'en-US',
              voice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'PET411 AI could not generate voice audio right now.' });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
        voice,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to generate voice audio right now.';
      console.error('PET411 AI speak error:', message);
      res.status(500).json({ error: message });
    }
  });

  // 1c. Pet AI Voice Question Transcription (Gemini 3.5 Transcribe via v1beta Interactions API)
  app.post('/api/pet-ai/transcribe', async (req, res) => {
    try {
      const body = req.body as {
        audioBase64?: string;
        mimeType?: string;
      };

      const rawBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      if (!rawBase64) {
        res.status(400).json({ error: 'No audio recording was received.' });
        return;
      }

      const cleanBase64 = rawBase64.includes(',') ? rawBase64.split(',')[1] : rawBase64;
      if (cleanBase64.length > 8_000_000) {
        res.status(400).json({ error: 'Voice recording is too long. Please keep questions under 45 seconds.' });
        return;
      }

      const rawMime = typeof body.mimeType === 'string' ? body.mimeType.split(';')[0].trim().toLowerCase() : 'audio/webm';
      const allowedAudioMimes = new Set([
        'audio/webm',
        'audio/mp4',
        'audio/mpeg',
        'audio/mp3',
        'audio/wav',
        'audio/ogg',
        'audio/aac',
        'audio/flac',
      ]);
      const safeMime = allowedAudioMimes.has(rawMime) ? rawMime : 'audio/webm';

      const audioAi = getAudioAiClient();
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: cleanBase64,
            mime_type: safeMime,
          },
          {
            type: 'text',
            text: 'Transcribe this spoken pet care question accurately into plain text. Return only the spoken words without extra commentary.',
          },
        ],
        store: false,
      });

      const transcript = (interaction.output_text || '').trim();
      if (!transcript) {
        res.status(422).json({ error: 'Could not hear a clear question. Please speak again or type your question.' });
        return;
      }

      res.json({ transcript });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to transcribe your voice question right now.';
      console.error('PET411 AI transcribe error:', message);
      res.status(500).json({ error: message });
    }
  });

  // 2. Structured Health, Fitness & Food Recommendation Plan
  app.post('/api/pet-ai/care-plan', async (req, res) => {
    try {
      const body = req.body as {
        pet?: PetContextPayload;
        goal?: string;
        dietaryPreference?: string;
        adultMode?: boolean;
      };

      const adultMode = body.adultMode === true;
      const safePetPayload: PetContextPayload = adultMode
        ? body.pet || {}
        : {
            ...(body.pet || {}),
            notes: '',
            medications: [],
          };
      const petContext = buildPetSummary(safePetPayload);
      const goal = typeof body.goal === 'string' && body.goal.trim()
        ? body.goal.trim().slice(0, 120)
        : 'Balanced everyday care, activity, and feeding routine';
      const dietPref = typeof body.dietaryPreference === 'string' && body.dietaryPreference.trim()
        ? body.dietaryPreference.trim().slice(0, 120)
        : 'No special dietary preference specified';

      const prompt = [
        'Create a general, species-appropriate daily feeding, activity, and everyday care guide for this pet.',
        `Primary Goal: ${goal}`,
        `Dietary Notes / Preferences: ${dietPref}`,
        '',
        'PET PROFILE:',
        petContext,
      ].join('\n');

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are PET411 Care Guide, providing general pet-care information only. Return strictly valid JSON matching the requested schema. NEVER diagnose medical conditions, recommend treatments, or suggest medication dosages. Clearly state in vetDisclaimer that AI can make mistakes and is general pet-care information only—not for diagnosis, medication dosing, or emergencies.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string', description: 'Two-sentence personalized overview for this pet.' },
              dailyPortionGuide: {
                type: 'string',
                description: 'Species-appropriate daily calorie or portion guide (e.g. kcal/day, cups, grams, or insect/pellet ratio).',
              },
              feedingSchedule: {
                type: 'string',
                description: 'Recommended feeding frequency and timing.',
              },
              foodRecommendations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    category: {
                      type: 'string',
                      enum: ['primary_diet', 'fresh_topper', 'hydration', 'avoid'],
                    },
                    whyItFits: { type: 'string' },
                    servingTip: { type: 'string' },
                  },
                  required: ['title', 'category', 'whyItFits', 'servingTip'],
                },
              },
              fitnessRoutine: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    activity: { type: 'string' },
                    schedule: { type: 'string' },
                    intensity: { type: 'string' },
                    benefit: { type: 'string' },
                  },
                  required: ['activity', 'schedule', 'intensity', 'benefit'],
                },
              },
              healthWatchpoints: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    topic: { type: 'string' },
                    guidance: { type: 'string' },
                    priority: { type: 'string', enum: ['routine', 'monitor', 'vet_check'] },
                  },
                  required: ['topic', 'guidance', 'priority'],
                },
              },
              vetDisclaimer: { type: 'string' },
            },
            required: [
              'summary',
              'dailyPortionGuide',
              'feedingSchedule',
              'foodRecommendations',
              'fitnessRoutine',
              'healthWatchpoints',
              'vetDisclaimer',
            ],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Unable to generate care plan right now.' });
        return;
      }

      const plan = JSON.parse(rawJson);
      res.json({ plan });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to generate care plan.';
      console.error('PET411 AI care-plan error:', message);
      res.status(500).json({ error: message });
    }
  });

  // 2b. Grounded Lowest Price Finder (Online + Nearby Local Pickup) for Pet Food Recommendations
  app.post('/api/pet-ai/food-prices', async (req, res) => {
    try {
      const body = req.body as {
        pet?: PetContextPayload;
        foods?: string[];
        location?: string;
      };

      const rawFoods = Array.isArray(body.foods)
        ? body.foods
            .map((f) => (typeof f === 'string' ? f.trim().slice(0, 120) : ''))
            .filter(Boolean)
            .slice(0, 5)
        : [];

      if (rawFoods.length === 0) {
        res.status(400).json({ error: 'No food items provided to price-check.' });
        return;
      }

      const pet = body.pet || {};
      const speciesName =
        pet.species === 'custom' && pet.customSpecies
          ? pet.customSpecies
          : pet.species || 'pet';
      const userLocation =
        typeof body.location === 'string' && body.location.trim()
          ? body.location.trim().slice(0, 80)
          : 'United States (major local pickup chains like PetSmart, Petco, Walmart, Tractor Supply, Target)';

      const searchPrompt = [
        `Find the current lowest available prices for these ${speciesName} food items BOTH online and for local store pickup near ${userLocation}:`,
        ...rawFoods.map((f, i) => `${i + 1}. ${f}`),
        'Use Google Search to check real current retail prices at major online sellers (Chewy, Amazon, Walmart.com, Petco.com, PetSmart.com, TractorSupply.com) AND nearby in-store/curbside pickup stores near the user location (PetSmart, Petco, Walmart, Target, Tractor Supply, local pet supply stores).',
        'Return a JSON array inside a ```json``` block with one object per food item in the exact same order:',
        '- foodTitle (string: exact food item title from the list above)',
        '- bestOnline (object or null): { retailer, priceText (e.g. "$18.99"), sizeOrUnit (e.g. "12 lb bag"), url (real https:// retailer product/search URL), note (e.g. "Free shipping over $49 or Autoship") }',
        '- bestLocalPickup (object or null): { retailer (e.g. "PetSmart Pickup" or "Walmart Supercenter"), priceText (e.g. "$19.48"), sizeOrUnit (e.g. "12 lb bag"), url (real https:// store/pickup URL), note (e.g. "Same-day curbside pickup near " + location) }',
        'Only include https:// URLs. Give realistic verified prices found via search.',
      ].join('\n');

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: searchPrompt,
        tools: [{ type: 'google_search' }],
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const sanitizeHttpsUrl = (raw?: string, fallbackQuery?: string): string => {
        if (typeof raw === 'string' && raw.trim()) {
          try {
            const parsed = new URL(raw.trim());
            if (parsed.protocol === 'https:') {
              return parsed.toString();
            }
          } catch {
            // fall through to safe search URL
          }
        }
        return `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(fallbackQuery || 'pet food')}`;
      };

      const rawText = interaction.output_text?.trim() || '';
      const jsonBlockMatch =
        rawText.match(/```json\s*([\s\S]*?)```/i) || rawText.match(/(\[[\s\S]*\])/);

      let parsedArray: Array<{
        foodTitle?: string;
        bestOnline?: {
          retailer?: string;
          priceText?: string;
          sizeOrUnit?: string;
          url?: string;
          note?: string;
        } | null;
        bestLocalPickup?: {
          retailer?: string;
          priceText?: string;
          sizeOrUnit?: string;
          url?: string;
          note?: string;
        } | null;
      }> = [];

      if (jsonBlockMatch) {
        try {
          const parsed = JSON.parse(jsonBlockMatch[1]);
          if (Array.isArray(parsed)) parsedArray = parsed;
        } catch {
          parsedArray = [];
        }
      }

      const prices = rawFoods.map((foodTitle, idx) => {
        const match =
          parsedArray.find(
            (item) =>
              typeof item.foodTitle === 'string' &&
              item.foodTitle.trim().toLowerCase() === foodTitle.toLowerCase(),
          ) ?? parsedArray[idx];

        const online = match?.bestOnline;
        const local = match?.bestLocalPickup;

        return {
          foodTitle,
          bestOnline: online?.retailer
            ? {
                retailer: String(online.retailer).trim().slice(0, 80),
                priceText: String(online.priceText || 'Check price').trim().slice(0, 40),
                sizeOrUnit: String(online.sizeOrUnit || '').trim().slice(0, 60),
                url: sanitizeHttpsUrl(online.url, `${foodTitle} ${speciesName} food buy online`),
                note: String(online.note || 'Online delivery').trim().slice(0, 120),
              }
            : null,
          bestLocalPickup: local?.retailer
            ? {
                retailer: String(local.retailer).trim().slice(0, 80),
                priceText: String(local.priceText || 'Check store').trim().slice(0, 40),
                sizeOrUnit: String(local.sizeOrUnit || '').trim().slice(0, 60),
                url: sanitizeHttpsUrl(
                  local.url,
                  `${foodTitle} ${speciesName} food pickup near ${userLocation}`,
                ),
                note: String(local.note || `Local pickup near ${userLocation}`).trim().slice(0, 120),
              }
            : null,
        };
      });

      res.json({ prices, locationUsed: userLocation });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to fetch lowest pet food prices right now.';
      console.error('PET411 AI food-prices error:', message);
      res.status(500).json({ error: message });
    }
  });

  // 3. Multimodal Photo Identification & Baseline Weight Control Comparison
  app.post('/api/pet-ai/identify', async (req, res) => {
    try {
      const body = req.body as {
        imageBase64?: string;
        mimeType?: string;
        currentWeight?: number;
        currentWeightUnit?: 'lb' | 'kg';
        petName?: string;
      };

      const rawBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : 'image/jpeg';

      if (!rawBase64) {
        res.status(400).json({ error: 'Please upload a clear photo of your pet first.' });
        return;
      }

      const cleanBase64 = rawBase64.includes(',') ? rawBase64.split(',')[1] : rawBase64;
      const weightLine =
        typeof body.currentWeight === 'number' && body.currentWeight > 0
          ? `Owner-recorded scale weight for ${body.petName || 'this pet'}: ${body.currentWeight} ${body.currentWeightUnit || 'lb'}. Mention that only a real scale and veterinarian can assess healthy weight.`
          : 'No scale weight recorded yet. Remind the owner to weigh their pet on a real scale and confirm healthy targets with a veterinarian.';

      const promptText = [
        'Provide general visual species and breed/morph information from this pet photo. IMPORTANT: A photograph CANNOT measure weight or diagnose health. Do NOT claim the photo proves a healthy weight.',
        weightLine,
        'Choose detectedSpecies strictly from: dog, cat, bird, reptile, fish, rabbit, horse, custom.',
        'If detectedSpecies is custom, populate customSpeciesName (e.g. "Guinea Pig", "Ferret"); otherwise leave customSpeciesName as empty string.',
        'Provide general breed-reference numbers in baselineHealthyWeightMin and baselineHealthyWeightMax (in "lb" or "kg"), and set visualBodyCondition to "unable_to_assess" unless the framing is unmistakably clear—always stating that hands-on veterinary checks and measured scale weights are required.',
      ].join('\n');

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: [
          {
            type: 'image',
            mime_type: mimeType as 'image/jpeg' | 'image/png' | 'image/webp',
            data: cleanBase64,
          },
          {
            type: 'text',
            text: promptText,
          },
        ],
        system_instruction:
          'You are PET411 General Visual Info Helper. Return strictly valid JSON matching the schema. Emphasize that AI photo analysis is general breed/species information only, can be inaccurate, cannot establish healthy weight or diagnose conditions, and is never a substitute for a scale and a veterinarian.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              detectedSpecies: {
                type: 'string',
                enum: ['dog', 'cat', 'bird', 'reptile', 'fish', 'rabbit', 'horse', 'custom'],
              },
              customSpeciesName: { type: 'string' },
              likelyBreed: { type: 'string' },
              confidenceNote: { type: 'string' },
              baselineHealthyWeightMin: { type: 'number' },
              baselineHealthyWeightMax: { type: 'number' },
              baselineWeightUnit: { type: 'string', enum: ['lb', 'kg'] },
              visualBodyCondition: {
                type: 'string',
                enum: ['underweight', 'ideal', 'slightly_overweight', 'overweight', 'unable_to_assess'],
              },
              bodyConditionSummary: { type: 'string' },
              weightComparisonAdvice: { type: 'string' },
              keyTraits: {
                type: 'array',
                items: { type: 'string' },
              },
              careBaselineTips: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: [
              'detectedSpecies',
              'customSpeciesName',
              'likelyBreed',
              'confidenceNote',
              'baselineHealthyWeightMin',
              'baselineHealthyWeightMax',
              'baselineWeightUnit',
              'visualBodyCondition',
              'bodyConditionSummary',
              'weightComparisonAdvice',
              'keyTraits',
              'careBaselineTips',
            ],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Unable to analyze this photo right now.' });
        return;
      }

      const identification = JSON.parse(rawJson);
      res.json({ identification });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to identify pet from photo.';
      console.error('PET411 AI identify error:', message);
      res.status(500).json({ error: message });
    }
  });

  // 3b. Multimodal Medical Record & Prescription Label Scanner (Auto-adds to Daily Meds & Vault)
  app.post('/api/pet-ai/scan-medical-photo', async (req, res) => {
    try {
      const body = req.body as {
        imageBase64?: string;
        mimeType?: string;
        mode?: 'medication_label' | 'medical_record';
        petName?: string;
        petSpecies?: string;
        todayIso?: string;
      };

      const rawBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : 'image/jpeg';
      const mode = body.mode === 'medication_label' ? 'medication_label' : 'medical_record';
      const todayIso =
        typeof body.todayIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.todayIso)
          ? body.todayIso
          : new Date().toISOString().slice(0, 10);

      if (!rawBase64) {
        res.status(400).json({ error: 'Please take or upload a clear picture of the medical record or medication label.' });
        return;
      }

      const cleanBase64 = rawBase64.includes(',') ? rawBase64.split(',')[1] : rawBase64;
      const focusInstruction =
        mode === 'medication_label'
          ? 'This image is primarily a pet medication bottle, prescription box, blister pack, syringe label, or discharge medication list. Carefully read every medication name, strength/dosage, frequency (e.g., SID/once daily, BID/every 12 hours, TID/every 8 hours, weekly, monthly, PRN), duration/end date, prescribing veterinarian/clinic, and administration instructions (e.g., with food).'
          : 'This image is a veterinary medical record (such as a vaccination certificate, invoice, lab result, discharge summary, exam sheet, clinic card, or prescription label). Extract the medical record summary AND any medications listed, any upcoming follow-up/booster vet appointment date, and any vet clinic contact info printed on the page.';

      const promptText = [
        `Pet context: ${body.petName || 'Pet'} (${body.petSpecies || 'pet'}). Today's date: ${todayIso}.`,
        focusInstruction,
        'Return strictly valid JSON matching the schema:',
        '- documentSummary: 1-2 short sentences describing what was read from the photo.',
        '- hasRecord: boolean. Set true if the image contains any medical document, vaccine record, invoice, lab report, or prescription label worth logging.',
        '- record: object with title, category (one of vaccination, prescription, lab_result, invoice, exam_photo, other), recordDate (YYYY-MM-DD, default to today if unreadable), nextDueDate (YYYY-MM-DD or empty string), clinicName, notes (important values, lot numbers, vaccine details, or summary).',
        '- medications: array of ALL medications/prescriptions visible on the label or record. For each medication:',
        '  * name: medication name and strength if printed (e.g. "Apoquel 16mg" or "Amoxicillin 250mg").',
        '  * dosage: exact per-dose amount (e.g. "1 tablet", "0.5 mL", "2 drops").',
        '  * frequency: strictly one of once_daily, twice_daily, every_8h, weekly, monthly, as_needed.',
        '  * doseTimes: array of 24-hour "HH:mm" strings for daily reminders (e.g. ["08:00"] for once_daily, ["08:00","20:00"] for twice_daily / q12h / BID, ["07:00","15:00","23:00"] for every_8h / q8h / TID, ["09:00"] for weekly/monthly, [] for as_needed).',
        '  * startDate: YYYY-MM-DD (use printed date or today).',
        '  * endDate: YYYY-MM-DD if a duration like "for 10 days" or end date is printed, otherwise empty string.',
        '  * prescribingVet: veterinarian or clinic name if printed, otherwise empty string.',
        '  * instructions: key label instructions (e.g. "Give with food, finish all tablets").',
        '- hasAppointment: boolean. Set true ONLY if a future recheck, follow-up visit, or scheduled vet appointment date is explicitly printed.',
        '- appointment: object with title, clinicName, vetName, date (YYYY-MM-DD), time (HH:mm, default "10:00"), notes.',
        '- hasVetContact: boolean. Set true if a vet clinic name and phone number are clearly printed.',
        '- vetContact: object with clinicName, doctorName, phone, email, address, hours, isEmergency (boolean).',
      ].join('\n');

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: [
          {
            type: 'image',
            mime_type: mimeType as 'image/jpeg' | 'image/png' | 'image/webp',
            data: cleanBase64,
          },
          {
            type: 'text',
            text: promptText,
          },
        ],
        system_instruction:
          'You are PET411 Medical Label & Record Reader. Accurately transcribe printed and handwritten veterinary records and prescription labels into clean structured JSON. Never fabricate prescription dosages not supported by the image; if unclear, note uncertainty in instructions or notes.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              documentSummary: { type: 'string' },
              hasRecord: { type: 'boolean' },
              record: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  category: {
                    type: 'string',
                    enum: ['vaccination', 'prescription', 'lab_result', 'invoice', 'exam_photo', 'other'],
                  },
                  recordDate: { type: 'string' },
                  nextDueDate: { type: 'string' },
                  clinicName: { type: 'string' },
                  notes: { type: 'string' },
                },
                required: ['title', 'category', 'recordDate', 'nextDueDate', 'clinicName', 'notes'],
              },
              medications: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    dosage: { type: 'string' },
                    frequency: {
                      type: 'string',
                      enum: ['once_daily', 'twice_daily', 'every_8h', 'weekly', 'monthly', 'as_needed'],
                    },
                    doseTimes: { type: 'array', items: { type: 'string' } },
                    startDate: { type: 'string' },
                    endDate: { type: 'string' },
                    prescribingVet: { type: 'string' },
                    instructions: { type: 'string' },
                  },
                  required: [
                    'name',
                    'dosage',
                    'frequency',
                    'doseTimes',
                    'startDate',
                    'endDate',
                    'prescribingVet',
                    'instructions',
                  ],
                },
              },
              hasAppointment: { type: 'boolean' },
              appointment: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  clinicName: { type: 'string' },
                  vetName: { type: 'string' },
                  date: { type: 'string' },
                  time: { type: 'string' },
                  notes: { type: 'string' },
                },
                required: ['title', 'clinicName', 'vetName', 'date', 'time', 'notes'],
              },
              hasVetContact: { type: 'boolean' },
              vetContact: {
                type: 'object',
                properties: {
                  clinicName: { type: 'string' },
                  doctorName: { type: 'string' },
                  phone: { type: 'string' },
                  email: { type: 'string' },
                  address: { type: 'string' },
                  hours: { type: 'string' },
                  isEmergency: { type: 'boolean' },
                },
                required: ['clinicName', 'doctorName', 'phone', 'email', 'address', 'hours', 'isEmergency'],
              },
            },
            required: [
              'documentSummary',
              'hasRecord',
              'record',
              'medications',
              'hasAppointment',
              'appointment',
              'hasVetContact',
              'vetContact',
            ],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Unable to read this medical picture right now.' });
        return;
      }

      const parsed = JSON.parse(rawJson) as {
        documentSummary?: string;
        hasRecord?: boolean;
        record?: {
          title?: string;
          category?: string;
          recordDate?: string;
          nextDueDate?: string;
          clinicName?: string;
          notes?: string;
        };
        medications?: Array<{
          name?: string;
          dosage?: string;
          frequency?: string;
          doseTimes?: string[];
          startDate?: string;
          endDate?: string;
          prescribingVet?: string;
          instructions?: string;
        }>;
        hasAppointment?: boolean;
        appointment?: {
          title?: string;
          clinicName?: string;
          vetName?: string;
          date?: string;
          time?: string;
          notes?: string;
        };
        hasVetContact?: boolean;
        vetContact?: {
          clinicName?: string;
          doctorName?: string;
          phone?: string;
          email?: string;
          address?: string;
          hours?: string;
          isEmergency?: boolean;
        };
      };

      const validDate = (val?: string, fallback = ''): string =>
        typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim()) ? val.trim() : fallback;

      const validTime = (val?: string, fallback = '08:00'): string =>
        typeof val === 'string' && /^\d{2}:\d{2}$/.test(val.trim()) ? val.trim() : fallback;

      const defaultDoseTimesByFreq: Record<string, string[]> = {
        once_daily: ['08:00'],
        twice_daily: ['08:00', '20:00'],
        every_8h: ['07:00', '15:00', '23:00'],
        weekly: ['09:00'],
        monthly: ['09:00'],
        as_needed: [],
      };

      const allowedFreqs = new Set(Object.keys(defaultDoseTimesByFreq));
      const allowedCategories = new Set([
        'vaccination',
        'prescription',
        'lab_result',
        'invoice',
        'exam_photo',
        'other',
      ]);

      const cleanMeds = (Array.isArray(parsed.medications) ? parsed.medications : [])
        .filter((m) => m && typeof m.name === 'string' && m.name.trim().length > 0)
        .slice(0, 8)
        .map((m) => {
          const freq = allowedFreqs.has(String(m.frequency)) ? String(m.frequency) : 'once_daily';
          const rawTimes = Array.isArray(m.doseTimes)
            ? m.doseTimes.filter((t) => typeof t === 'string' && /^\d{2}:\d{2}$/.test(t.trim())).map((t) => t.trim())
            : [];
          const doseTimes =
            freq === 'as_needed'
              ? []
              : rawTimes.length > 0
                ? rawTimes.slice(0, 6)
                : defaultDoseTimesByFreq[freq];

          return {
            name: String(m.name || '').trim().slice(0, 120),
            dosage: String(m.dosage || '1 dose').trim().slice(0, 80) || '1 dose',
            frequency: freq,
            doseTimes,
            startDate: validDate(m.startDate, todayIso),
            endDate: validDate(m.endDate, ''),
            prescribingVet: String(m.prescribingVet || '').trim().slice(0, 120),
            instructions: String(m.instructions || '').trim().slice(0, 500),
          };
        });

      const cleanRecord =
        parsed.hasRecord && parsed.record && parsed.record.title?.trim()
          ? {
              title: parsed.record.title.trim().slice(0, 140),
              category: allowedCategories.has(String(parsed.record.category))
                ? String(parsed.record.category)
                : mode === 'medication_label'
                  ? 'prescription'
                  : 'other',
              recordDate: validDate(parsed.record.recordDate, todayIso),
              nextDueDate: validDate(parsed.record.nextDueDate, ''),
              clinicName: String(parsed.record.clinicName || '').trim().slice(0, 120),
              notes: String(parsed.record.notes || '').trim().slice(0, 1000),
            }
          : null;

      const cleanAppointment =
        parsed.hasAppointment &&
        parsed.appointment &&
        parsed.appointment.title?.trim() &&
        validDate(parsed.appointment.date, '')
          ? {
              title: parsed.appointment.title.trim().slice(0, 120),
              clinicName: String(parsed.appointment.clinicName || cleanRecord?.clinicName || 'Veterinary Clinic')
                .trim()
                .slice(0, 120),
              vetName: String(parsed.appointment.vetName || '').trim().slice(0, 100),
              date: validDate(parsed.appointment.date, todayIso),
              time: validTime(parsed.appointment.time, '10:00'),
              notes: String(parsed.appointment.notes || '').trim().slice(0, 600),
            }
          : null;

      const cleanContact =
        parsed.hasVetContact &&
        parsed.vetContact &&
        parsed.vetContact.clinicName?.trim() &&
        parsed.vetContact.phone?.trim()
          ? {
              clinicName: parsed.vetContact.clinicName.trim().slice(0, 120),
              doctorName: String(parsed.vetContact.doctorName || '').trim().slice(0, 100),
              phone: parsed.vetContact.phone.trim().slice(0, 40),
              email: String(parsed.vetContact.email || '').trim().slice(0, 160),
              address: String(parsed.vetContact.address || '').trim().slice(0, 240),
              hours: String(parsed.vetContact.hours || '').trim().slice(0, 120),
              isEmergency: Boolean(parsed.vetContact.isEmergency),
            }
          : null;

      res.json({
        scan: {
          documentSummary:
            String(parsed.documentSummary || '').trim() ||
            'Medical picture read successfully.',
          record: cleanRecord,
          medications: cleanMeds,
          appointment: cleanAppointment,
          vetContact: cleanContact,
        },
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to read this medical picture right now.';
      console.error('PET411 AI scan-medical-photo error:', message);
      res.status(500).json({ error: message });
    }
  });

  // 4. Grounded YouTube Video Library for the Active Pet's Species & Breed
  app.post('/api/pet-ai/videos', async (req, res) => {
    try {
      const body = req.body as {
        pet?: PetContextPayload;
        topic?: string;
      };

      const pet = body.pet || {};
      const speciesName =
        pet.species === 'custom' && pet.customSpecies
          ? pet.customSpecies
          : pet.species || 'pet';
      const breedPart = pet.breed ? `${pet.breed} (${speciesName})` : speciesName;
      const topic =
        typeof body.topic === 'string' && body.topic.trim()
          ? body.topic.trim().slice(0, 80)
          : 'complete care guide, diet, grooming, and health';

      const searchPrompt = [
        `Find 6 of the most popular, reputable, and helpful YouTube videos about ${breedPart} ${topic}.`,
        'Search YouTube specifically (site:youtube.com) for well-known veterinary educators, certified trainers, and trusted species care channels.',
        'Format your response as a clean JSON array inside a ```json``` block where each item has:',
        '- title (string: exact video title)',
        '- channel (string: YouTube channel name)',
        '- url (string: full https://www.youtube.com/watch?v=... URL)',
        '- category (string: one of "Care Guide", "Nutrition & Diet", "Health & Vet", "Training & Enrichment", "Grooming & Habitat")',
        '- summary (string: 1-sentence reason this video helps an owner of this pet)',
        'Only include real YouTube videos found via search.',
      ].join('\n');

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: searchPrompt,
        tools: [{ type: 'google_search' }],
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const extractYoutubeId = (url: string): string => {
        if (!url) return '';
        const watchMatch = url.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
        if (watchMatch) return watchMatch[1];
        const shortMatch = url.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/);
        if (shortMatch) return shortMatch[1];
        const shortsMatch = url.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/);
        if (shortsMatch) return shortsMatch[1];
        return '';
      };

      // Extract grounded YouTube citations from interaction steps
      const citedYoutubeUrls: Array<{ url: string; title: string; videoId: string }> = [];
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url) {
                  const vid = extractYoutubeId(ann.url);
                  if (vid || ann.url.includes('youtube.com') || ann.url.includes('youtu.be')) {
                    citedYoutubeUrls.push({
                      url: ann.url,
                      title: ann.title || `${breedPart} Care Video`,
                      videoId: vid,
                    });
                  }
                }
              }
            }
          }
        }
      }

      // Parse structured list from output_text
      const text = interaction.output_text ?? '';
      let parsedVideos: Array<{
        title: string;
        channel: string;
        url: string;
        videoId: string;
        category: string;
        summary: string;
      }> = [];

      const jsonMatch = text.match(/```json\s*([\s\S]*?)```/i) || text.match(/(\[\s*\{[\s\S]*\}\s*\])/);
      if (jsonMatch) {
        try {
          const raw = JSON.parse(jsonMatch[1]) as Array<Record<string, unknown>>;
          if (Array.isArray(raw)) {
            parsedVideos = raw
              .map((item) => {
                const rawUrl = String(item.url || '').trim();
                const vid = extractYoutubeId(rawUrl);
                const title = String(item.title || '').trim();
                const channel = String(item.channel || 'YouTube Creator').trim();
                const safeUrl =
                  vid
                    ? `https://www.youtube.com/watch?v=${vid}`
                    : rawUrl.startsWith('https://www.youtube.com') || rawUrl.startsWith('https://youtu.be')
                      ? rawUrl
                      : `https://www.youtube.com/results?search_query=${encodeURIComponent(`${breedPart} ${title || topic}`)}`;
                return {
                  title: title || `${breedPart} Care Guide`,
                  channel,
                  url: safeUrl,
                  videoId: vid,
                  category: String(item.category || 'Care Guide'),
                  summary: String(item.summary || `Helpful ${breedPart} care tips and overview.`),
                };
              })
              .filter((v) => v.title.length > 0);
          }
        } catch {
          // fall back to cited URLs below
        }
      }

      // Enrich parsed videos with grounded videoIds or merge cited YouTube URLs
      const seenIds = new Set(parsedVideos.map((v) => v.videoId).filter(Boolean));
      for (const cited of citedYoutubeUrls) {
        if (cited.videoId && !seenIds.has(cited.videoId)) {
          // Fill into a parsed video missing a videoId, or append
          const slotWithoutId = parsedVideos.find((v) => !v.videoId);
          if (slotWithoutId) {
            slotWithoutId.videoId = cited.videoId;
            slotWithoutId.url = `https://www.youtube.com/watch?v=${cited.videoId}`;
          } else if (parsedVideos.length < 6) {
            parsedVideos.push({
              title: cited.title.replace(/ - YouTube$/i, ''),
              channel: 'YouTube',
              url: `https://www.youtube.com/watch?v=${cited.videoId}`,
              videoId: cited.videoId,
              category: 'Care Guide',
              summary: `Popular ${breedPart} care and wellness video on YouTube.`,
            });
          }
          seenIds.add(cited.videoId);
        }
      }

      res.json({
        videos: parsedVideos.slice(0, 6),
        queryLabel: `${breedPart} · ${topic}`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load pet care videos.';
      console.error('PET411 AI videos error:', message);
      res.status(500).json({ error: message });
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    const cachedIndexHtml = fs.existsSync(indexHtmlPath)
      ? fs.readFileSync(indexHtmlPath, 'utf8')
      : '';
    const defaultMetaOrigin =
      'https://ais-pre-au7l6nlon3xzovcmdfs4gz-942030137688.us-east1.run.app';

    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res) => {
      if (!cachedIndexHtml) {
        res.sendFile(indexHtmlPath);
        return;
      }
      let safeOrigin = defaultMetaOrigin;
      try {
        const parsed = new URL(resolveSafeAppOrigin(req));
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          safeOrigin = parsed.origin;
        }
      } catch {
        safeOrigin = defaultMetaOrigin;
      }
      const renderedHtml = cachedIndexHtml.split(defaultMetaOrigin).join(safeOrigin);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(renderedHtml);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PET411 server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
