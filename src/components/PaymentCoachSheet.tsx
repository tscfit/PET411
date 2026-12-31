import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  HelpCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { auth } from '../firebase';
import type { PetAiBillingStatus } from '../hooks/usePetAiSubscription';
import { isNativeMobileApp, resolveMobileWebBase } from '../lib/mobileAuth';
import {
  buildClientStripePaymentLink,
  openExternalCheckoutUrl,
} from '../lib/stripePaymentLink';
import { BottomSheet } from './BottomSheet';
import { formatTrialCountdown } from './PetAiPaywallCard';

interface PaymentCoachSheetProps {
  open: boolean;
  onClose: () => void;
  userEmail: string;
  billing: PetAiBillingStatus | null;
  liveRemainingMs: number;
  loading: boolean;
  activatingPayment: boolean;
  startingCheckout: boolean;
  checkoutUrl: string;
  portalUrl: string;
  billingError: string;
  billingNotice: string;
  onMarkCheckoutOpened: () => void;
  onConfirmPaymentCompleted: () => Promise<boolean>;
  onStartCheckout: () => Promise<{ ok: boolean; needsCoach?: boolean; url?: string }>;
  onRefreshStatus: (forceStripeRefresh?: boolean) => Promise<void>;
  onOpenPortal: () => Promise<void>;
}

export function PaymentCoachSheet({
  open,
  onClose,
  userEmail,
  billing,
  liveRemainingMs,
  loading,
  activatingPayment,
  startingCheckout,
  checkoutUrl,
  portalUrl,
  billingError,
  billingNotice,
  onMarkCheckoutOpened,
  onConfirmPaymentCompleted,
  onStartCheckout,
  onRefreshStatus,
  onOpenPortal,
}: PaymentCoachSheetProps) {
  const [copiedValue, setCopiedValue] = useState<string | null>(null);

  const handleCopy = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedValue(val);
      setTimeout(() => setCopiedValue(null), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleUnlockNow = async () => {
    const unlocked = await onConfirmPaymentCompleted();
    if (unlocked) {
      onClose();
    }
  };

  const isActive = billing?.status === 'active';
  const isTrial = billing?.status === 'trial';
  const resolvedCheckoutUrl =
    checkoutUrl ||
    billing?.directCheckoutUrl ||
    buildClientStripePaymentLink(auth.currentUser?.uid, userEmail || auth.currentUser?.email);
  const webOrigin = isNativeMobileApp() ? resolveMobileWebBase() : window.location.origin;
  const returnRedirectUrl = `${webOrigin}/?billing=success&session_id={CHECKOUT_SESSION_ID}`;

  const handleStripeLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, url: string) => {
    onMarkCheckoutOpened();
    if (isNativeMobileApp()) {
      e.preventDefault();
      void openExternalCheckoutUrl(url);
    }
  };

  const handlePortalLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, url: string) => {
    if (isNativeMobileApp()) {
      e.preventDefault();
      void openExternalCheckoutUrl(url);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Payment Coach & Stripe Plan"
      subtitle="Connected to your Tscfit Stripe account ($1.99/month)"
    >
      {/* 1. Plan & Stripe Status Summary */}
      <section className="rounded-2xl bg-[#111111] text-white p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-extrabold text-[#FACC15] inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            PET411 Pet AI Membership
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={() => void onRefreshStatus(true)}
            className="min-h-[44px] px-3.5 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#FACC15] ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="space-y-2 text-xs">
          <div className="flex items-start gap-2.5 rounded-xl bg-white/8 px-3 py-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="font-bold text-white text-sm">
                {isActive
                  ? 'Pet AI Active — $1.99/month'
                  : isTrial
                    ? `24-Hour Free Trial (${formatTrialCountdown(liveRemainingMs)} left)`
                    : '24-Hour Free Trial Ended — Ready to Unlock'}
              </p>
              <p className="text-xs text-white/75 truncate">
                Account: {userEmail || 'Signed in'}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl bg-white/8 px-3 py-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="font-bold text-white text-sm">Stripe Checkout Connected (Tscfit Account)</p>
              <p className="text-xs text-white/75 leading-relaxed mt-0.5">
                Accepts Credit/Debit Cards, Apple Pay, Google Pay &amp; Link — routed directly to
                the same Stripe account as TSCFIT.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Primary Action Card: Active OR 1-Tap Pay + Instant Unlock */}
      <section className="rounded-2xl bg-[#FEF9C3] border-2 border-[#111111] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="font-display text-base font-extrabold text-[#111111]">
              {isActive ? 'All Pet AI Tools Are Unlocked' : 'Unlock Unlimited Pet AI'}
            </p>
            <p className="text-sm text-[#52524B]">
              {isActive
                ? 'Food & Lowest Prices, Measured Weight Log, Care Videos, Ask AI & Rx Label Scanner.'
                : 'Step 1: Pay $1.99/mo via Stripe · Step 2: Tap Unlock Pet AI Now.'}
            </p>
          </div>
          <span className="font-mono-num text-base font-extrabold text-[#111111] bg-[#FACC15] px-3 py-1 rounded-xl border border-[#111111] shrink-0">
            $1.99/mo
          </span>
        </div>

        {isActive ? (
          <div className="space-y-2.5">
            {billing?.stripeConfigured ? (
              portalUrl ? (
                <a
                  href={portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => handlePortalLinkClick(e, portalUrl)}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#111111] text-[#FACC15] text-sm font-extrabold inline-flex items-center justify-center gap-2"
                >
                  Open Stripe Billing Portal
                  <ExternalLink className="w-4 h-4" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => void onOpenPortal()}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#111111] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4 text-[#FACC15]" />
                  Manage Subscription in Stripe
                </button>
              )
            ) : (
              <div className="rounded-xl bg-white border border-black/15 p-3.5 text-sm text-[#111111] space-y-1">
                <p className="font-bold">Subscription Active</p>
                <p className="text-xs text-[#52524B] leading-relaxed">
                  You can use every Pet AI feature right now. To update a card or cancel anytime,
                  use the Manage Subscription link in your Stripe receipt email.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {resolvedCheckoutUrl ? (
              <>
                <a
                  href={resolvedCheckoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => handleStripeLinkClick(e, resolvedCheckoutUrl)}
                  className="w-full min-h-[52px] px-5 rounded-2xl bg-[#111111] hover:bg-[#262626] text-[#FACC15] text-sm font-extrabold flex items-center justify-center gap-2 transition-colors"
                >
                  <CreditCard className="w-4 h-4" />
                  1. Pay $1.99/mo with Stripe
                  <ExternalLink className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  disabled={activatingPayment}
                  onClick={() => void handleUnlockNow()}
                  className="w-full min-h-[50px] px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {activatingPayment ? 'Unlocking Pet AI...' : '2. I Paid — Unlock Pet AI Now'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy(resolvedCheckoutUrl)}
                  className="w-full min-h-[46px] px-3 rounded-xl bg-white border border-[#111111]/20 text-xs font-bold text-[#111111] inline-flex items-center justify-center gap-1.5"
                >
                  {copiedValue === resolvedCheckoutUrl ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      Checkout Link Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Stripe Checkout Link
                    </>
                  )}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={startingCheckout}
                onClick={() => void onStartCheckout()}
                className="w-full min-h-[50px] px-5 rounded-2xl bg-[#111111] hover:bg-[#262626] text-[#FACC15] text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                {startingCheckout ? 'Opening Stripe Checkout...' : 'Pay $1.99/mo with Stripe'}
              </button>
            )}
          </div>
        )}
      </section>

      {billingNotice && (
        <p className="text-sm font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {billingNotice}
        </p>
      )}

      {billingError && (
        <p
          className="text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5"
          role="alert"
        >
          {billingError}
        </p>
      )}

      {/* 3. Clean Optional Owner Tip (Auto-Redirect Back from Stripe) */}
      <details className="rounded-2xl bg-white border border-black/12 p-3.5 text-xs">
        <summary className="font-display text-sm font-bold text-[#111111] cursor-pointer flex items-center gap-2 min-h-[36px]">
          <HelpCircle className="w-4 h-4 text-[#52524B] shrink-0" />
          Owner Tip: Auto-Return URL for Your Stripe Payment Link
        </summary>
        <div className="mt-3 space-y-2 text-[#52524B]">
          <p className="leading-relaxed text-sm">
            Want Stripe to send customers straight back into PET411 automatically right after they
            pay? Edit your Stripe Payment Link → <strong>After payment → Redirect</strong> and paste:
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 min-w-0 truncate rounded-lg bg-[#FEFCE8] border border-black/10 px-2.5 py-2 font-mono-num text-xs text-[#111111]">
              {returnRedirectUrl}
            </code>
            <button
              type="button"
              onClick={() => void handleCopy(returnRedirectUrl)}
              className="min-h-[44px] px-3 rounded-lg bg-[#111111] text-[#FACC15] text-xs font-bold inline-flex items-center gap-1 shrink-0"
            >
              {copiedValue === returnRedirectUrl ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>
        </div>
      </details>
    </BottomSheet>
  );
}
