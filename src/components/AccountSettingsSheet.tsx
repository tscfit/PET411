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
  const [formError, setFormError] = useState('');
  const [permState, setPermState] = useState<NotificationPermissionState>('prompt');
  const [testNotice, setTestNotice] = useState('');

  useEffect(() => {
    if (!open) return;
    setDisplayName(profile?.displayName ?? '');
    setEmergencyPhone(profile?.emergencyPhone ?? '');
    setSavedNotice(false);
    setFormError('');
    setTestNotice('');
    void getNotificationPermissionState().then(setPermState);
  }, [open, profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!displayName.trim()) {
      setFormError('Please enter your name so your pet ID card stays complete.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await onUpdateProfile({ displayName: displayName.trim(), emergencyPhone: emergencyPhone.trim() });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save profile right now. Your changes are still here—please try again.');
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
            className="min-h-[48px] px-4 rounded-xl border border-red-400/45 text-sm font-bold text-red-300 hover:bg-red-500/15 inline-flex items-center gap-2 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
          <button
            type="submit"
            form="account-profile-form"
            disabled={saving}
            className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#FACC15] text-[#111111] font-extrabold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#FDE047] transition-colors disabled:opacity-60"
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
      <form id="account-profile-form" onSubmit={handleSave} className="space-y-3.5" noValidate>
        <div className="space-y-1.5">
          <label htmlFor="owner-name" className="block text-xs font-semibold text-white/80">
            Owner Name *
          </label>
          <input
            id="owner-name"
            type="text"
            required
            maxLength={FIELD_LIMITS.displayName}
            value={displayName}
            onChange={(e) => {
              setDisplayName(e.target.value);
              if (formError) setFormError('');
            }}
            className="w-full min-h-[48px] px-3.5 rounded-xl border border-white/20 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="owner-phone" className="block text-xs font-semibold text-white/80">
            Owner Emergency Phone (for ID card)
          </label>
          <input
            id="owner-phone"
            type="tel"
            maxLength={FIELD_LIMITS.emergencyPhone}
            value={emergencyPhone}
            onChange={(e) => setEmergencyPhone(e.target.value)}
            placeholder="e.g., (555) 867-5309"
            className="w-full min-h-[48px] px-3.5 rounded-xl border border-white/20 text-sm font-mono-num"
          />
        </div>
        {formError && (
          <p className="text-xs font-semibold text-red-300" role="alert">
            {formError}
          </p>
        )}
      </form>

      {/* Pet AI Plan ($1.99/mo) & Payment Coach */}
      <div className="pt-4 border-t border-white/15 space-y-3">
        <div>
          <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#FACC15]" />
            Pet AI Billing &amp; Payment Coach
          </h3>
          <p className="text-xs text-white/75 mt-0.5 leading-relaxed">
            Plan:{' '}
            <span className="font-semibold text-white">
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
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenPaymentCoach();
          }}
          className="w-full sm:w-auto min-h-[48px] px-4 rounded-xl bg-[#FACC15] text-[#111111] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 hover:bg-[#FDE047] transition-colors"
        >
          <HelpCircle className="w-4 h-4" />
          Open Payment Coach &amp; Stripe Checkout
        </button>
      </div>

      {/* Adult-Only Medical Lock Settings */}
      <div className="pt-4 border-t border-white/15 space-y-3">
        <div>
          <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#FACC15]" />
            Adult Medical Lock
          </h3>
          <p className="text-xs text-white/75 mt-0.5 leading-relaxed">
            Status:{' '}
            <span className="font-semibold text-white">
              {adultUnlocked ? 'Unlocked (Adult Mode)' : 'Locked (Kid-Safe Mode)'}
            </span>
            {' · '}
            {hasAdultPin ? '4-digit Adult PIN active' : 'No PIN set yet'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onManageAdultPin();
            }}
            className="min-h-[48px] px-4 rounded-xl text-xs font-bold text-white border border-white/25 bg-white/8 hover:bg-white/15 inline-flex items-center gap-1.5 transition-colors"
          >
            <KeyRound className="w-3.5 h-3.5 text-[#FACC15]" />
            {hasAdultPin ? 'Change Adult PIN' : 'Create Adult PIN'}
          </button>
          {adultUnlocked && (
            <button
              type="button"
              onClick={() => {
                onLockAdultMode();
                onClose();
              }}
              className="min-h-[48px] px-4 rounded-xl text-xs font-extrabold bg-[#FACC15] text-[#111111] hover:bg-[#FDE047] inline-flex items-center gap-1.5 transition-colors"
            >
              <Lock className="w-3.5 h-3.5" />
              Lock Medical Info Now
            </button>
          )}
        </div>
      </div>

      {/* Reminder Notifications */}
      <div className="pt-4 border-t border-white/15 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#FACC15]" />
              Scheduled Reminders
            </h3>
            <p className="text-xs text-white/75 mt-0.5">
              Status:{' '}
              <span className="font-semibold text-white">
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
              className="min-h-[48px] px-4 rounded-xl text-xs font-extrabold bg-[#FACC15] text-[#111111] hover:bg-[#FDE047] whitespace-nowrap transition-colors"
            >
              Enable Alerts
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSendTest}
              className="min-h-[48px] px-4 rounded-xl text-xs font-bold text-white border border-white/25 bg-white/8 hover:bg-white/15 whitespace-nowrap transition-colors"
            >
              Test Alert
            </button>
          )}
        </div>
        {testNotice && (
          <p className="text-xs font-semibold text-[#FACC15]" role="status" aria-live="polite">
            {testNotice}
          </p>
        )}
      </div>

      {/* Android Capacitor Packaging Info */}
      <div className="pt-4 border-t border-white/15 space-y-2">
        <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-[#FACC15]" />
          Android App (Capacitor)
        </h3>
        <p className="text-xs text-white/75 leading-relaxed">
          {isNativeCapacitorAndroid()
            ? 'Running inside the PET411 Android app with native local notifications and offline storage active.'
            : 'Pre-configured for Android APK delivery via Capacitor (com.pet411.app) and GitHub Actions.'}
        </p>
      </div>
    </BottomSheet>
  );
}
