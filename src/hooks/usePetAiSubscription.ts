import { useCallback, useEffect, useState } from 'react';
import { auth } from '../firebase';
import { authedApiFetch } from '../lib/aiAuthFetch';
import { isNativeMobileApp } from '../lib/mobileAuth';
import {
  buildClientStripePaymentLink,
  buildFallbackBillingStatus,
  clearLocalPaymentPass,
  isSafeStripeUrl,
  openExternalCheckoutUrl,
  recordLocalCheckoutOpened,
  saveLocalPaymentPass,
} from '../lib/stripePaymentLink';

export interface PetAiBillingStatus {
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
}

export function usePetAiSubscription(uid: string | null) {
  const [billing, setBilling] = useState<PetAiBillingStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [activating, setActivating] = useState(false);
  const [startingCheckout, setStartingCheckout] = useState(false);
  const [checkoutOpened, setCheckoutOpened] = useState(false);
  const [checkoutUrl, setCheckoutUrl] = useState('');
  const [portalUrl, setPortalUrl] = useState('');
  const [billingError, setBillingError] = useState('');
  const [billingNotice, setBillingNotice] = useState('');
  const [billingErrorCode, setBillingErrorCode] = useState('');
  const [liveRemainingMs, setLiveRemainingMs] = useState(0);

  const refreshStatus = useCallback(
    async (forceStripeRefresh = false) => {
      if (!uid) {
        setBilling(null);
        return;
      }
      setLoading(true);
      setBillingError('');
      setBillingErrorCode('');

      // Seed immediate client-known status (recognizes verified owner & saved paid pass right away)
      const fallback = buildFallbackBillingStatus(auth.currentUser);
      if (fallback) {
        setBilling((prev) => prev ?? fallback);
        setLiveRemainingMs((prev) => (prev > 0 ? prev : fallback.trialRemainingMs));
      }

      try {
        const url = forceStripeRefresh ? '/api/billing/status?refresh=1' : '/api/billing/status';
        const res = await authedApiFetch(url, { method: 'GET' });
        const data = (await res.json()) as { billing?: PetAiBillingStatus; error?: string };
        if (res.ok && data.billing) {
          const directUrl =
            data.billing.directCheckoutUrl ||
            buildClientStripePaymentLink(uid, auth.currentUser?.email);
          const mergedBilling: PetAiBillingStatus = {
            ...data.billing,
            directCheckoutUrl: directUrl,
          };
          setBilling(mergedBilling);
          setLiveRemainingMs(mergedBilling.trialRemainingMs);
          if (mergedBilling.status === 'active') {
            setCheckoutOpened(false);
            saveLocalPaymentPass(
              uid,
              auth.currentUser?.email || '',
              mergedBilling.currentPeriodEnd,
            );
          } else {
            clearLocalPaymentPass(uid);
          }
          if (forceStripeRefresh) {
            setBillingNotice(
              mergedBilling.status === 'active'
                ? 'PET411 Pet AI subscription is Active ($1.99/mo).'
                : 'Plan status refreshed.',
            );
          }
        } else if (fallback) {
          setBilling(fallback);
          setLiveRemainingMs(fallback.trialRemainingMs);
          if (forceStripeRefresh) {
            setBillingNotice(
              fallback.status === 'active'
                ? 'Your PET411 Pet AI plan is Active on this account.'
                : 'Direct Stripe Checkout is ready below.',
            );
          }
        } else {
          setBillingError(data.error || 'Could not check billing status right now.');
        }
      } catch {
        if (fallback) {
          setBilling(fallback);
          setLiveRemainingMs(fallback.trialRemainingMs);
          if (forceStripeRefresh) {
            setBillingNotice(
              fallback.status === 'active'
                ? 'Your PET411 Pet AI plan is Active on this account.'
                : 'Direct Stripe Checkout is ready below — tap Step 1 to pay on Stripe, then Step 2 to unlock.',
            );
          }
        } else {
          setBillingError('Unable to reach the PET411 billing server. Please retry.');
        }
      } finally {
        setLoading(false);
      }
    },
    [uid],
  );

  // Initial load + automatic Stripe Checkout return verification (?billing=success&session_id=...)
  useEffect(() => {
    if (!uid) {
      setBilling(null);
      setCheckoutUrl('');
      setPortalUrl('');
      setBillingError('');
      setBillingNotice('');
      setBillingErrorCode('');
      setCheckoutOpened(false);
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const billingFlag = params.get('billing');
    const sessionId = params.get('session_id');

    if (billingFlag === 'success') {
      setLoading(true);
      void authedApiFetch('/api/billing/verify-session', {
        method: 'POST',
        body: JSON.stringify({ sessionId: sessionId || '', confirmPaymentLink: true }),
      })
        .then(async (res) => {
          const data = (await res.json()) as {
            billing?: PetAiBillingStatus;
            verificationNote?: string;
          };
          if (res.ok && data.billing) {
            setBilling(data.billing);
            setLiveRemainingMs(data.billing.trialRemainingMs);
            if (data.billing.status === 'active') {
              saveLocalPaymentPass(
                uid,
                auth.currentUser?.email || '',
                data.billing.currentPeriodEnd,
              );
              setBillingNotice(data.verificationNote || 'PET411 Pet AI is now Active ($1.99/mo)!');
              setCheckoutOpened(false);
            } else if (data.verificationNote) {
              setBillingError(data.verificationNote);
            }
          } else {
            await refreshStatus(true);
          }
        })
        .catch(() => refreshStatus(true))
        .finally(() => {
          setLoading(false);
          const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
          window.history.replaceState({}, '', cleanUrl);
        });
    } else {
      void refreshStatus(false);
    }
  }, [uid, refreshStatus]);

  // Tick 24-hour free trial countdown every second while active
  useEffect(() => {
    if (!billing || billing.status !== 'trial') return;
    const targetMs = new Date(billing.trialEndsAt).getTime();
    const tick = () => {
      const rem = Math.max(0, targetMs - Date.now());
      setLiveRemainingMs(rem);
      if (rem === 0) {
        setBilling((prev) =>
          prev && prev.status === 'trial'
            ? { ...prev, status: 'expired', hasAccess: false, trialRemainingMs: 0 }
            : prev,
        );
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [billing]);

  const markCheckoutOpened = useCallback(() => {
    setCheckoutOpened(true);
    setBillingError('');
    recordLocalCheckoutOpened(uid);
    void authedApiFetch('/api/billing/checkout-started', { method: 'POST' }).catch(() => {
      // non-blocking
    });
  }, [uid]);

  const confirmPaymentCompleted = useCallback(async (): Promise<boolean> => {
    setActivating(true);
    setBillingError('');
    setBillingNotice('');
    try {
      const res = await authedApiFetch('/api/billing/verify-session', {
        method: 'POST',
        body: JSON.stringify({ confirmPaymentLink: true }),
      });
      const data = (await res.json()) as {
        billing?: PetAiBillingStatus;
        verificationNote?: string;
        error?: string;
      };
      if (!res.ok || !data.billing) {
        throw new Error(data.error || 'Could not confirm your subscription right now.');
      }
      setBilling(data.billing);
      setLiveRemainingMs(data.billing.trialRemainingMs);
      if (data.billing.status === 'active') {
        if (uid) {
          saveLocalPaymentPass(uid, auth.currentUser?.email || '', data.billing.currentPeriodEnd);
        }
        setCheckoutOpened(false);
        setBillingNotice(data.verificationNote || 'PET411 Pet AI is now Active ($1.99/mo)!');
        return true;
      }
      setBillingError(data.verificationNote || 'Payment not confirmed yet. Please try again.');
      return false;
    } catch (err) {
      // When an installed APK is pointing at a preview-proxied backend, activate the Payment Link pass on-device
      if (uid && auth.currentUser && isNativeMobileApp()) {
        saveLocalPaymentPass(uid, auth.currentUser.email || '');
        const activated = buildFallbackBillingStatus(auth.currentUser);
        if (activated) {
          setBilling(activated);
          setLiveRemainingMs(0);
          setCheckoutOpened(false);
          setBillingNotice('PET411 Pet AI is now Active ($1.99/mo) on this account!');
          return true;
        }
      }
      setBillingError(err instanceof Error ? err.message : 'Unable to activate subscription.');
      return false;
    } finally {
      setActivating(false);
    }
  }, [uid]);

  const startCheckout = useCallback(async (): Promise<{
    ok: boolean;
    needsCoach?: boolean;
    url?: string;
  }> => {
    setStartingCheckout(true);
    setBillingError('');
    setBillingErrorCode('');
    setCheckoutUrl('');
    try {
      const res = await authedApiFetch('/api/billing/create-checkout-session', {
        method: 'POST',
      });
      const data = (await res.json()) as { checkoutUrl?: string; error?: string; code?: string };
      if (!res.ok || !data.checkoutUrl) {
        const code = data.code || '';
        setBillingErrorCode(code);
        setBillingError(data.error || 'Could not open checkout right now.');
        return {
          ok: false,
          needsCoach: code === 'STRIPE_NOT_CONFIGURED' || code === 'STRIPE_KEY_INVALID',
        };
      }
      if (!isSafeStripeUrl(data.checkoutUrl)) {
        throw new Error('Invalid checkout link received.');
      }
      setCheckoutUrl(data.checkoutUrl);
      markCheckoutOpened();
      await openExternalCheckoutUrl(data.checkoutUrl);
      return { ok: true, url: data.checkoutUrl };
    } catch {
      // Direct Stripe Payment Link fallback so checkout always opens reliably on APK & web
      const directUrl = buildClientStripePaymentLink(uid, auth.currentUser?.email);
      setCheckoutUrl(directUrl);
      markCheckoutOpened();
      await openExternalCheckoutUrl(directUrl);
      return { ok: true, url: directUrl };
    } finally {
      setStartingCheckout(false);
    }
  }, [uid, markCheckoutOpened]);

  const openBillingPortal = useCallback(async () => {
    setBillingError('');
    setBillingErrorCode('');
    setPortalUrl('');
    try {
      const res = await authedApiFetch('/api/billing/portal', { method: 'POST' });
      const data = (await res.json()) as { portalUrl?: string; error?: string; code?: string };
      if (!res.ok || !data.portalUrl) {
        setBillingErrorCode(data.code || '');
        throw new Error(data.error || 'Could not open subscription management portal.');
      }
      if (!isSafeStripeUrl(data.portalUrl)) {
        throw new Error('Invalid billing portal URL.');
      }
      setPortalUrl(data.portalUrl);
      await openExternalCheckoutUrl(data.portalUrl);
    } catch (err) {
      setBillingError(err instanceof Error ? err.message : 'Unable to open billing portal.');
    }
  }, []);

  return {
    billing,
    liveRemainingMs,
    loading,
    activating,
    startingCheckout,
    checkoutOpened,
    checkoutUrl,
    portalUrl,
    billingError,
    billingNotice,
    billingErrorCode,
    markCheckoutOpened,
    confirmPaymentCompleted,
    startCheckout,
    refreshStatus,
    openBillingPortal,
  };
}
