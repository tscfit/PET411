import React from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  HelpCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { auth } from '../firebase';
import type { PetAiBillingStatus } from '../hooks/usePetAiSubscription';
import { isNativeMobileApp } from '../lib/mobileAuth';
import {
  buildClientStripePaymentLink,
  openExternalCheckoutUrl,
} from '../lib/stripePaymentLink';

export function formatTrialCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

interface PetAiPlanBannerProps {
  billing: PetAiBillingStatus | null;
  billingLoading?: boolean;
  activatingPayment?: boolean;
  checkoutOpened?: boolean;
  liveRemainingMs: number;
  startingCheckout: boolean;
  checkoutUrl: string;
  portalUrl: string;
  billingError: string;
  billingNotice?: string;
  onMarkCheckoutOpened: () => void;
  onConfirmPaymentCompleted: () => Promise<boolean>;
  onStartCheckout: () => Promise<{ ok: boolean; needsCoach?: boolean; url?: string }>;
  onRefreshStatus: (forceStripeRefresh?: boolean) => Promise<void>;
  onOpenPortal: () => Promise<void>;
  onOpenPaymentCoach: () => void;
}

export function PetAiPlanBanner({
  billing,
  billingLoading = false,
  activatingPayment = false,
  checkoutOpened = false,
  liveRemainingMs,
  startingCheckout,
  checkoutUrl,
  portalUrl,
  billingError,
  billingNotice = '',
  onMarkCheckoutOpened,
  onConfirmPaymentCompleted,
  onStartCheckout,
  onRefreshStatus,
  onOpenPortal,
  onOpenPaymentCoach,
}: PetAiPlanBannerProps) {
  const resolvedCheckoutUrl =
    checkoutUrl ||
    billing?.directCheckoutUrl ||
    buildClientStripePaymentLink(auth.currentUser?.uid, auth.currentUser?.email);

  const handleCheckoutAnchorClick = (e: React.MouseEvent<HTMLAnchorElement>, url: string) => {
    onMarkCheckoutOpened();
    if (isNativeMobileApp()) {
      e.preventDefault();
      void openExternalCheckoutUrl(url);
    }
  };

  const handleSubscribeClick = async () => {
    const result = await onStartCheckout();
    if (result.needsCoach) {
      onOpenPaymentCoach();
    }
  };

  if (!billing) {
    return (
      <div className="rounded-2xl bg-[#111111] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-[#FACC15]">
            {billingLoading ? 'Checking your Pet AI Plan...' : 'PET411 Pet AI · $1.99/mo'}
          </p>
          {billingError && (
            <p className="text-[11px] text-amber-300 mt-0.5" role="alert">
              {billingError}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void onRefreshStatus(true)}
            className="min-h-[36px] px-3 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#FACC15] ${billingLoading ? 'animate-spin' : ''}`} />
            Retry
          </button>
          <button
            type="button"
            onClick={onOpenPaymentCoach}
            className="min-h-[36px] px-3 rounded-xl bg-[#FACC15] hover:bg-[#FDE047] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Payment Coach
          </button>
        </div>
      </div>
    );
  }

  // 1. Active Paid Subscriber Banner
  if (billing.status === 'active') {
    return (
      <div className="rounded-2xl bg-[#111111] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="w-4 h-4 text-[#FACC15] shrink-0" />
          <p className="text-xs font-bold truncate">
            PET411 Pet AI Active · <span className="text-[#FACC15]">$1.99/mo</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenPaymentCoach}
            className="min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5 text-[#FACC15]" />
            Payment Coach
          </button>
          {billing.stripeConfigured ? (
            portalUrl ? (
              <a
                href={portalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[36px] px-3 rounded-xl bg-[#FACC15] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                Open Billing Portal
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <button
                type="button"
                onClick={() => void onOpenPortal()}
                className="min-h-[36px] px-3 rounded-xl bg-[#FACC15] hover:bg-[#FDE047] text-[#111111] text-xs font-extrabold transition-colors"
              >
                Manage Plan
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={onOpenPaymentCoach}
              className="min-h-[36px] px-3 rounded-xl bg-[#FACC15] hover:bg-[#FDE047] text-[#111111] text-xs font-extrabold transition-colors"
            >
              Manage Plan
            </button>
          )}
        </div>
        {billingNotice && (
          <p className="w-full text-[11px] text-emerald-300 font-semibold inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            {billingNotice}
          </p>
        )}
        {billingError && (
          <p className="w-full text-[11px] text-amber-300 font-medium" role="alert">
            {billingError}
          </p>
        )}
      </div>
    );
  }

  // 2. 24-Hour Free Trial Countdown Strip
  if (billing.status === 'trial') {
    return (
      <div className="rounded-2xl bg-[#111111] text-white p-3.5 sm:p-4 border border-[#FACC15]/40 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-[#FACC15] inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              24-Hour Free Pet AI Access ·{' '}
              <span className="font-mono-num">{formatTrialCountdown(liveRemainingMs)} left</span>
            </p>
            <p className="text-[11px] text-white/75 mt-0.5">
              Enjoy full Pet AI free for 24 hours after sign-up. Keep unlimited Pet AI for{' '}
              <strong className="text-white">$1.99/month</strong> anytime.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenPaymentCoach}
              className="min-h-[40px] px-3 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[#FACC15]" />
              Payment Coach
            </button>
            {resolvedCheckoutUrl ? (
              <a
                href={resolvedCheckoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => handleCheckoutAnchorClick(e, resolvedCheckoutUrl)}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#FACC15] hover:bg-[#FDE047] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <CreditCard className="w-3.5 h-3.5" />
                Subscribe $1.99/mo
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <button
                type="button"
                disabled={startingCheckout}
                onClick={() => void handleSubscribeClick()}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#FACC15] hover:bg-[#FDE047] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
              >
                <CreditCard className="w-3.5 h-3.5" />
                {startingCheckout ? 'Preparing...' : 'Subscribe $1.99/mo'}
              </button>
            )}
          </div>
        </div>
        {(checkoutOpened || checkoutUrl) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px]">
            <span className="text-white/85 font-medium">
              Finished paying on Stripe? Activate your plan right now:
            </span>
            <button
              type="button"
              disabled={activatingPayment}
              onClick={() => void onConfirmPaymentCompleted()}
              className="min-h-[34px] px-3 rounded-lg bg-[#FACC15] text-[#111111] font-extrabold inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {activatingPayment ? 'Activating...' : 'I Paid — Activate Now'}
            </button>
          </div>
        )}
        {billingError && (
          <p className="text-[11px] text-amber-300 font-medium" role="alert">
            {billingError}
          </p>
        )}
      </div>
    );
  }

  // 3. Full Paywall Card Once 24-Hour Free Access Expires
  return (
    <section className="rounded-3xl bg-[#111111] text-white p-6 sm:p-7 border-2 border-[#FACC15] space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-xl">
          <p className="text-xs font-extrabold text-[#FACC15] inline-flex items-center gap-1.5">
            <Sparkles className="w-4 h-4" />
            24-Hour Free Pet AI Trial Ended
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Unlock PET411 Pet AI for $1.99/month
          </h2>
          <p className="text-sm text-white/80 leading-relaxed">
            Your core pet profiles, feeding countdown, photo album, funny kid videos, grooming
            chores, medicines, and vet vault stay free forever. Upgrade to keep unlimited Pet AI:
          </p>
        </div>
        <div className="rounded-2xl bg-[#FACC15] text-[#111111] px-4 py-3 text-center shrink-0">
          <p className="font-mono-num text-2xl font-extrabold leading-none">$1.99</p>
          <p className="text-[11px] font-extrabold mt-1">per month</p>
        </div>
      </div>

      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-white/90">
        {[
          'Custom Food, Lowest Prices & Fitness AI Plans',
          'Breed Info Photo & Measured Weight Log',
          'Popular Pet Care YouTube Video Library',
          '24/7 Ask Pet AI Chat Advisor',
          'Scan Prescription Labels → Auto Daily Meds',
          'Scan Vet Record Pictures → Auto Medical Vault',
        ].map((perk) => (
          <li key={perk} className="flex items-center gap-2 rounded-xl bg-white/8 px-3 py-2.5">
            <Check className="w-4 h-4 text-[#FACC15] shrink-0" />
            <span className="font-semibold">{perk}</span>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        {resolvedCheckoutUrl ? (
          <a
            href={resolvedCheckoutUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => handleCheckoutAnchorClick(e, resolvedCheckoutUrl)}
            className="min-h-[50px] px-6 rounded-2xl bg-[#FACC15] hover:bg-[#FDE047] text-[#111111] text-sm font-extrabold inline-flex items-center gap-2 transition-colors"
          >
            <CreditCard className="w-4 h-4" />
            Subscribe to Pet AI — $1.99/mo
            <ExternalLink className="w-4 h-4" />
          </a>
        ) : (
          <button
            type="button"
            disabled={startingCheckout}
            onClick={() => void handleSubscribeClick()}
            className="min-h-[50px] px-6 rounded-2xl bg-[#FACC15] hover:bg-[#FDE047] text-[#111111] text-sm font-extrabold inline-flex items-center gap-2 transition-colors disabled:opacity-60"
          >
            <CreditCard className="w-4 h-4" />
            {startingCheckout ? 'Preparing Checkout...' : 'Subscribe to Pet AI — $1.99/mo'}
          </button>
        )}

        <button
          type="button"
          disabled={activatingPayment}
          onClick={() => void onConfirmPaymentCompleted()}
          className="min-h-[50px] px-5 rounded-2xl bg-emerald-400 hover:bg-emerald-300 text-[#111111] text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
        >
          <CheckCircle2 className="w-4 h-4" />
          {activatingPayment ? 'Unlocking Pet AI...' : 'I Already Subscribed — Unlock Now'}
        </button>

        <button
          type="button"
          onClick={onOpenPaymentCoach}
          className="min-h-[50px] px-4 rounded-2xl bg-white/12 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
        >
          <HelpCircle className="w-4 h-4 text-[#FACC15]" />
          Payment Coach
        </button>
      </div>

      {billingError && (
        <p
          className="text-xs font-medium text-amber-300 bg-white/8 rounded-xl px-3.5 py-2.5 border border-amber-400/30"
          role="alert"
        >
          {billingError}
        </p>
      )}

      <p className="text-[11px] text-white/60">
        Powered by Stripe (Tscfit account). New accounts automatically include 24 hours of free Pet
        AI access upon sign-up.
      </p>
    </section>
  );
}
