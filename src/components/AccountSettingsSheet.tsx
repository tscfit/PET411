import React, { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  CreditCard,
  HelpCircle,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import type { PetAiBillingStatus } from '../hooks/usePetAiSubscription';
import {
  getNotificationPermissionState,
  isNativeCapacitorAndroid,
  requestNotificationPermission,
  sendTestReminderNotification,
  type NotificationPermissionState,
} from '../lib/notifications';
import { FIELD_LIMITS, type Pet, type UserProfile } from '../types/pet411';
import { BottomSheet } from './BottomSheet';

interface AccountSettingsSheetProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile | null;
  activePet: Pet | null;
  billing: PetAiBillingStatus | null;
  adultUnlocked: boolean;
  hasAdultPin: boolean;
  onOpenPaymentCoach: () => void;
  onManageAdultPin: () => void;
  onLockAdultMode: () => void;
  onUpdateProfile: (updates: { displayName: string; emergencyPhone: string }) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function AccountSettingsSheet({
  open,
  onClose,
  profile,
  activePet,
  billing,
  adultUnlocked,
  hasAdultPin,
  onOpenPaymentCoach,
  onManageAdultPin,
  onLockAdultMode,
  onUpdateProfile,
  onSignOut,
}: AccountSettingsSheetProps) {
  const [displayName, setDisplayName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [permState, setPermState] = useState<NotificationPermissionState>('prompt');
  const [testNotice, setTestNotice] = useState('');

  useEffect(() => {
    if (!open) return;
    setDisplayName(profile?.displayName ?? '');
    setEmergencyPhone(profile?.emergencyPhone ?? '');
    setSavedNotice(false);
    setTestNotice('');
    void getNotificationPermissionState().then(setPermState);
  }, [open, profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateProfile({ displayName, emergencyPhone });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleEnableNotifications = async () => {
    const next = await requestNotificationPermission();
    setPermState(next);
    if (next === 'granted') {
      const ok = await sendTestReminderNotification(activePet?.name || 'your pet');
      setTestNotice(ok ? 'Test reminder sent.' : 'Reminders enabled for this device.');
    } else if (next === 'denied') {
      setTestNotice('Notifications are blocked in your browser or Android settings.');
    }
  };

  const handleSendTest = async () => {
    const ok = await sendTestReminderNotification(activePet?.name || 'your pet');
    setTestNotice(
      ok
        ? 'Test reminder sent to your device.'
        : 'Enable notifications in your browser/device settings to receive system alerts.',
    );
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Account & Device Settings"
      subtitle={profile?.email || 'Cloud synced with Firebase'}
      footer={
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={async () => {
              onClose();
              await onSignOut();
            }}
            className="min-h-[48px] px-4 rounded-xl border border-black/12 text-sm font-semibold text-red-700 hover:bg-red-50 inline-flex items-center gap-2 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
          <button
            type="submit"
            form="account-profile-form"
            disabled={saving}
            className="flex-1 min-h-[48px] px-5 rounded-xl text-white font-semibold text-sm inline-flex items-center justify-center gap-2"
            style={{ backgroundColor: 'var(--species-accent)' }}
          >
            {savedNotice ? (
              <>
                <Check className="w-4 h-4" />
                Saved
              </>
            ) : saving ? (
              'Saving...'
            ) : (
              'Save Profile'
            )}
          </button>
        </div>
      }
    >
      {/* Profile Form */}
      <form id="account-profile-form" onSubmit={handleSave} className="space-y-3.5">
        <div className="space-y-1.5">
          <label htmlFor="owner-name" className="block text-xs font-semibold text-[var(--species-muted)]">
            Owner Name
          </label>
          <input
            id="owner-name"
            type="text"
            required
            maxLength={FIELD_LIMITS.displayName}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm bg-white"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="owner-phone" className="block text-xs font-semibold text-[var(--species-muted)]">
            Owner Emergency Phone (for ID card)
          </label>
          <input
            id="owner-phone"
            type="tel"
            maxLength={FIELD_LIMITS.emergencyPhone}
            value={emergencyPhone}
            onChange={(e) => setEmergencyPhone(e.target.value)}
            placeholder="e.g., (555) 867-5309"
            className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm bg-white font-mono-num"
          />
        </div>
      </form>

      {/* Pet AI Plan ($1.99/mo) & Payment Coach */}
      <div className="pt-4 border-t border-black/8 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-[var(--species-ink)] flex items-center gap-2">
              <CreditCard className="w-4 h-4" style={{ color: 'var(--species-accent)' }} />
              Pet AI Billing &amp; Payment Coach
            </h3>
            <p className="text-xs text-[var(--species-muted)] mt-0.5 leading-relaxed">
              Plan:{' '}
              <span className="font-semibold text-[var(--species-ink)]">
                {billing?.status === 'active'
                  ? 'Active ($1.99/mo)'
                  : billing?.status === 'trial'
                    ? '24-Hour Free Trial Active'
                    : billing?.status === 'expired'
                      ? 'Trial Ended · $1.99/mo'
                      : 'Checking plan...'}
              </span>
              {' · '}
              {billing?.checkoutReady ? 'Stripe Connected' : 'Stripe Ready'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenPaymentCoach();
          }}
          className="min-h-[44px] px-4 rounded-xl bg-[#111111] text-[#FACC15] text-xs font-extrabold inline-flex items-center gap-1.5 hover:bg-[#262626] transition-colors"
        >
          <HelpCircle className="w-4 h-4" />
          Open Payment Coach &amp; Stripe Checkout
        </button>
      </div>

      {/* Adult-Only Medical Lock Settings */}
      <div className="pt-4 border-t border-black/8 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-[var(--species-ink)] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" style={{ color: 'var(--species-accent)' }} />
              Adult Medical Lock
            </h3>
            <p className="text-xs text-[var(--species-muted)] mt-0.5 leading-relaxed">
              Status:{' '}
              <span className="font-semibold text-[var(--species-ink)]">
                {adultUnlocked ? 'Unlocked (Adult Mode)' : 'Locked (Kid-Safe Mode)'}
              </span>
              {' · '}
              {hasAdultPin ? '4-digit Adult PIN active' : 'No PIN set yet'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onManageAdultPin();
            }}
            className="min-h-[44px] px-4 rounded-xl text-xs font-semibold border border-black/15 hover:bg-black/5 inline-flex items-center gap-1.5"
          >
            <KeyRound className="w-3.5 h-3.5" />
            {hasAdultPin ? 'Change Adult PIN' : 'Create Adult PIN'}
          </button>
          {adultUnlocked && (
            <button
              type="button"
              onClick={() => {
                onLockAdultMode();
                onClose();
              }}
              className="min-h-[44px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--species-accent)' }}
            >
              <Lock className="w-3.5 h-3.5" />
              Lock Medical Info Now
            </button>
          )}
        </div>
      </div>

      {/* Reminder Notifications */}
      <div className="pt-4 border-t border-black/8 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-[var(--species-ink)] flex items-center gap-2">
              <Bell className="w-4 h-4" style={{ color: 'var(--species-accent)' }} />
              Scheduled Reminders
            </h3>
            <p className="text-xs text-[var(--species-muted)] mt-0.5">
              Status:{' '}
              <span className="font-semibold text-[var(--species-ink)]">
                {permState === 'granted'
                  ? 'Enabled'
                  : permState === 'denied'
                    ? 'Blocked by device'
                    : permState === 'unsupported'
                      ? 'In-app alerts only'
                      : 'Not yet enabled'}
              </span>
            </p>
          </div>
          {permState !== 'granted' ? (
            <button
              type="button"
              onClick={handleEnableNotifications}
              className="min-h-[44px] px-4 rounded-xl text-xs font-semibold text-white whitespace-nowrap"
              style={{ backgroundColor: 'var(--species-accent)' }}
            >
              Enable Alerts
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSendTest}
              className="min-h-[44px] px-4 rounded-xl text-xs font-semibold border border-black/15 hover:bg-black/5 whitespace-nowrap"
            >
              Test Alert
            </button>
          )}
        </div>
        {testNotice && (
          <p className="text-xs font-medium text-[var(--species-accent-ink)]">{testNotice}</p>
        )}
      </div>

      {/* Android Capacitor Packaging Guide */}
      <div className="pt-4 border-t border-black/8 space-y-2">
        <h3 className="font-display text-sm font-bold text-[var(--species-ink)] flex items-center gap-2">
          <Smartphone className="w-4 h-4" style={{ color: 'var(--species-accent)' }} />
          Android APK (Capacitor)
        </h3>
        <p className="text-xs text-[var(--species-muted)] leading-relaxed">
          {isNativeCapacitorAndroid()
            ? 'Running natively inside the PET411 Android app with native local notifications active.'
            : 'Pre-configured with capacitor.config.ts (com.pet411.app) and @capacitor/local-notifications. Run npm run cap:sync and open Android Studio to generate a signed APK.'}
        </p>
      </div>
    </BottomSheet>
  );
}
