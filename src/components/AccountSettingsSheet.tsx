import React, { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  CreditCard,
  Fingerprint,
  Globe,
  HelpCircle,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import type { PetAiBillingStatus } from '../hooks/usePetAiSubscription';
import {
  getCustomMobileApiBase,
  isNativeMobileApp,
  isPrivatePreviewUrl,
  normalizePublicHttpsOrigin,
  resolveMobileWebBase,
  setCustomMobileApiBase,
} from '../lib/mobileAuth';
import {
  checkBiometricSupport,
  disableAppLock,
  getAppLockConfig,
  promptBiometricUnlock,
  saveAppLockPin,
  updateAppLockBiometricToggle,
  type AppLockConfig,
  type BiometricSupportInfo,
} from '../lib/appLock';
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
  uid: string;
  profile: UserProfile | null;
  activePet: Pet | null;
  billing: PetAiBillingStatus | null;
  adultUnlocked: boolean;
  hasAdultPin: boolean;
  onOpenPaymentCoach: () => void;
  onManageAdultPin: () => void;
  onLockAdultMode: () => void;
  onLockAppNow: () => void;
  onUpdateProfile: (updates: { displayName: string; emergencyPhone: string }) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function AccountSettingsSheet({
  open,
  onClose,
  uid,
  profile,
  activePet,
  billing,
  adultUnlocked,
  hasAdultPin,
  onOpenPaymentCoach,
  onManageAdultPin,
  onLockAdultMode,
  onLockAppNow,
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
  const [appLockCfg, setAppLockCfg] = useState<AppLockConfig | null>(null);
  const isNativeApk = isNativeMobileApp();
  const [serverUrlInput, setServerUrlInput] = useState(() =>
    isNativeApk ? getCustomMobileApiBase() || resolveMobileWebBase() : '',
  );
  const [serverUrlSaving, setServerUrlSaving] = useState(false);
  const [serverUrlNotice, setServerUrlNotice] = useState('');
  const [serverUrlError, setServerUrlError] = useState('');

  const handleSaveMobileServerUrl = async () => {
    setServerUrlError('');
    setServerUrlNotice('');
    const normalized = normalizePublicHttpsOrigin(serverUrlInput);
    if (!normalized) {
      setServerUrlError('Enter a valid public https:// URL (for example, your published Cloud Run URL).');
      return;
    }
    if (isPrivatePreviewUrl(normalized)) {
      setServerUrlError(
        'Preview URLs (ais-pre- / ais-dev-) require a browser login cookie and block APK requests. Publish PET411 first and paste the public URL.',
      );
      return;
    }
    setServerUrlSaving(true);
    try {
      const res = await fetch(`${normalized}/api/health`, { method: 'GET' });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || !contentType.includes('application/json')) {
        throw new Error('That URL did not return a PET411 API response. Verify it is publicly deployed.');
      }
      const data = (await res.json()) as { ok?: boolean };
      if (!data.ok) {
        throw new Error('PET411 server health check failed.');
      }
      setCustomMobileApiBase(normalized);
      setServerUrlInput(normalized);
      setServerUrlNotice('Connected! Pet AI, Voice, Scanners & Billing Sync are now live.');
    } catch (err) {
      setServerUrlError(
        err instanceof Error
          ? err.message
          : 'Could not connect to that server URL. Make sure the app is publicly published.',
      );
    } finally {
      setServerUrlSaving(false);
    }
  };

  const handleResetMobileServerUrl = () => {
    setCustomMobileApiBase(null);
    setServerUrlInput(resolveMobileWebBase());
    setServerUrlError('');
    setServerUrlNotice('Reset to the default URL baked into this APK.');
  };
  const [bioSupport, setBioSupport] = useState<BiometricSupportInfo>({
    available: false,
    mode: 'none',
    label: 'Biometrics',
  });
  const [editingAppPin, setEditingAppPin] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [wantBiometrics, setWantBiometrics] = useState(true);
  const [appLockMsg, setAppLockMsg] = useState('');
  const [appLockErr, setAppLockErr] = useState('');
  const [confirmDisableLock, setConfirmDisableLock] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDisplayName(profile?.displayName ?? '');
    setEmergencyPhone(profile?.emergencyPhone ?? '');
    setSavedNotice(false);
    setFormError('');
    setTestNotice('');
    setEditingAppPin(false);
    setPinDraft('');
    setPinConfirm('');
    setAppLockMsg('');
    setAppLockErr('');
    setConfirmDisableLock(false);
    const currentLock = getAppLockConfig(uid);
    setAppLockCfg(currentLock);
    setWantBiometrics(currentLock ? currentLock.biometricEnabled : true);
    void getNotificationPermissionState().then(setPermState);
    void checkBiometricSupport().then(setBioSupport);
  }, [open, profile, uid]);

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

      {/* Mobile Server URL (APK only: switch off private preview proxy to published public URL) */}
      {isNativeApk && (
        <div className="pt-4 border-t border-white/15 space-y-3">
          <div>
            <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#FACC15]" />
              Mobile Server URL (Pet AI &amp; Sync)
            </h3>
            <p className="text-xs text-white/75 mt-0.5 leading-relaxed">
              {isPrivatePreviewUrl(resolveMobileWebBase())
                ? 'This APK is currently using a private preview URL, which blocks Pet AI requests. Paste your published public PET411 URL below to connect immediately.'
                : 'Connected to your public PET411 server URL for Pet AI, Voice, Scanners & Billing.'}
            </p>
          </div>
          <input
            type="url"
            inputMode="url"
            value={serverUrlInput}
            onChange={(e) => {
              setServerUrlInput(e.target.value);
              if (serverUrlError) setServerUrlError('');
              if (serverUrlNotice) setServerUrlNotice('');
            }}
            placeholder="https://your-published-pet411-url.run.app"
            aria-label="Published PET411 public server URL"
            className="w-full min-h-[48px] px-3.5 rounded-xl border border-white/20 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={serverUrlSaving}
              onClick={() => void handleSaveMobileServerUrl()}
              className="min-h-[48px] px-4 rounded-xl bg-[#FACC15] text-[#111111] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 hover:bg-[#FDE047] transition-colors disabled:opacity-60"
            >
              {serverUrlSaving ? 'Testing...' : 'Test & Save URL'}
            </button>
            <button
              type="button"
              onClick={handleResetMobileServerUrl}
              className="min-h-[48px] px-3.5 rounded-xl bg-white/10 hover:bg-white/18 text-white text-xs font-bold transition-colors"
            >
              Reset
            </button>
          </div>
          {serverUrlNotice && (
            <p className="text-xs font-semibold text-emerald-300">{serverUrlNotice}</p>
          )}
          {serverUrlError && (
            <p className="text-xs font-semibold text-red-300" role="alert">
              {serverUrlError}
            </p>
          )}
        </div>
      )}

      {/* App Open Lock (Biometrics & 4-Digit PIN) */}
      <div className="pt-4 border-t border-white/15 space-y-3">
        <div>
          <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
            <Fingerprint className="w-4 h-4 text-[#FACC15]" />
            App Open Lock (Biometrics &amp; PIN)
          </h3>
          <p className="text-xs text-white/75 mt-0.5 leading-relaxed">
            Require{' '}
            {bioSupport.available ? `${bioSupport.label} or a 4-digit PIN` : 'a 4-digit PIN'} when
            opening PET411. Status:{' '}
            <span className="font-semibold text-white">
              {appLockCfg?.enabled
                ? appLockCfg.biometricEnabled && bioSupport.available
                  ? `On (${bioSupport.label} + PIN)`
                  : 'On (4-digit PIN)'
                : 'Off'}
            </span>
          </p>
        </div>

        {editingAppPin ? (
          <div className="rounded-2xl bg-white/8 border border-white/15 p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="app-open-pin" className="block text-xs font-semibold text-white/80">
                  New 4-Digit PIN *
                </label>
                <input
                  id="app-open-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinDraft}
                  onChange={(e) => {
                    setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4));
                    setAppLockErr('');
                  }}
                  placeholder="••••"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-white/25 text-center text-lg tracking-[0.4em] font-mono-num"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="app-open-pin-confirm" className="block text-xs font-semibold text-white/80">
                  Confirm 4-Digit PIN *
                </label>
                <input
                  id="app-open-pin-confirm"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinConfirm}
                  onChange={(e) => {
                    setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4));
                    setAppLockErr('');
                  }}
                  placeholder="••••"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-white/25 text-center text-lg tracking-[0.4em] font-mono-num"
                />
              </div>
            </div>

            {bioSupport.available && (
              <label className="flex items-center gap-2.5 min-h-[44px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={wantBiometrics}
                  onChange={(e) => setWantBiometrics(e.target.checked)}
                  className="w-5 h-5 accent-[#FACC15]"
                />
                <span className="text-xs font-semibold text-white">
                  Enable {bioSupport.label} to unlock faster
                </span>
              </label>
            )}

            {appLockErr && (
              <p className="text-xs font-semibold text-red-300" role="alert">
                {appLockErr}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  setAppLockErr('');
                  setAppLockMsg('');
                  if (!/^\d{4}$/.test(pinDraft)) {
                    setAppLockErr('Please enter a 4-digit numeric PIN.');
                    return;
                  }
                  if (pinDraft !== pinConfirm) {
                    setAppLockErr('PINs do not match. Please enter the same 4 digits twice.');
                    return;
                  }
                  const savedCfg = await saveAppLockPin(
                    uid,
                    pinDraft,
                    bioSupport.available && wantBiometrics,
                  );
                  setAppLockCfg(savedCfg);
                  setEditingAppPin(false);
                  setPinDraft('');
                  setPinConfirm('');
                  setAppLockMsg(
                    savedCfg.biometricEnabled
                      ? `App Open Lock enabled with ${bioSupport.label} & 4-digit PIN.`
                      : 'App Open Lock enabled with your 4-digit PIN.',
                  );
                }}
                className="min-h-[48px] px-4 rounded-xl bg-[#FACC15] text-[#111111] text-xs font-extrabold hover:bg-[#FDE047]"
              >
                Save App Lock
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingAppPin(false);
                  setPinDraft('');
                  setPinConfirm('');
                  setAppLockErr('');
                }}
                className="min-h-[48px] px-4 rounded-xl border border-white/25 text-white text-xs font-bold hover:bg-white/10"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setEditingAppPin(true);
                setAppLockMsg('');
                setAppLockErr('');
                setConfirmDisableLock(false);
              }}
              className="min-h-[48px] px-4 rounded-xl text-xs font-extrabold bg-[#FACC15] text-[#111111] hover:bg-[#FDE047] inline-flex items-center gap-1.5 transition-colors"
            >
              <Fingerprint className="w-4 h-4" />
              {appLockCfg?.enabled ? 'Change App PIN' : 'Set Biometrics / PIN Lock'}
            </button>

            {appLockCfg?.enabled && bioSupport.available && (
              <button
                type="button"
                onClick={async () => {
                  setAppLockErr('');
                  setAppLockMsg('');
                  if (!appLockCfg.biometricEnabled) {
                    const check = await promptBiometricUnlock(uid, 'Confirm biometrics to enable fast unlock');
                    if (!check.ok) {
                      setAppLockErr(check.error || 'Biometrics not confirmed.');
                      return;
                    }
                  }
                  const updated = updateAppLockBiometricToggle(uid, !appLockCfg.biometricEnabled);
                  if (updated) {
                    setAppLockCfg(updated);
                    setAppLockMsg(
                      updated.biometricEnabled
                        ? `${bioSupport.label} enabled for opening PET411.`
                        : 'Biometrics paused. 4-digit App PIN remains active.',
                    );
                  }
                }}
                className="min-h-[48px] px-4 rounded-xl text-xs font-bold text-white border border-white/25 bg-white/8 hover:bg-white/15 inline-flex items-center gap-1.5 transition-colors"
              >
                <Fingerprint className="w-3.5 h-3.5 text-[#FACC15]" />
                {appLockCfg.biometricEnabled ? 'Disable Biometrics' : 'Enable Biometrics'}
              </button>
            )}

            {appLockCfg?.enabled && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLockAppNow();
                }}
                className="min-h-[48px] px-4 rounded-xl text-xs font-bold text-white border border-white/25 bg-white/8 hover:bg-white/15 inline-flex items-center gap-1.5 transition-colors"
              >
                <Lock className="w-3.5 h-3.5 text-[#FACC15]" />
                Lock App Now
              </button>
            )}

            {appLockCfg?.enabled && !confirmDisableLock && (
              <button
                type="button"
                onClick={() => setConfirmDisableLock(true)}
                className="min-h-[48px] px-4 rounded-xl text-xs font-bold text-red-300 border border-red-400/35 hover:bg-red-500/15 transition-colors"
              >
                Turn Off Lock
              </button>
            )}

            {appLockCfg?.enabled && confirmDisableLock && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    disableAppLock(uid);
                    setAppLockCfg(null);
                    setConfirmDisableLock(false);
                    setAppLockMsg('App Open Lock turned off.');
                  }}
                  className="min-h-[44px] px-3.5 rounded-xl bg-red-600 text-white text-xs font-bold"
                >
                  Confirm Turn Off
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDisableLock(false)}
                  className="min-h-[44px] px-3 rounded-xl border border-white/25 text-white text-xs font-bold"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}

        {appLockMsg && (
          <p className="text-xs font-semibold text-emerald-300" role="status">
            {appLockMsg}
          </p>
        )}
        {!editingAppPin && appLockErr && (
          <p className="text-xs font-semibold text-red-300" role="alert">
            {appLockErr}
          </p>
        )}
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
