import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Delete, Fingerprint, Lock, LogOut } from 'lucide-react';
import {
  checkBiometricSupport,
  disableAppLock,
  getAppLockConfig,
  promptBiometricUnlock,
  verifyAppLockPin,
} from '../lib/appLock';
import { Pet411Logo } from './Pet411Logo';

interface AppLockScreenProps {
  uid: string;
  userDisplayName?: string;
  onUnlocked: () => void;
  onSignOut: () => Promise<void>;
}

const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
];

export function AppLockScreen({
  uid,
  userDisplayName,
  onUnlocked,
  onSignOut,
}: AppLockScreenProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricLabel, setBiometricLabel] = useState('Fingerprint / Face Unlock');
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const autoPromptedRef = useRef(false);

  const config = getAppLockConfig(uid);
  const biometricsEnabled = Boolean(config?.biometricEnabled);

  const handleBiometricUnlock = useCallback(async () => {
    setError(null);
    setChecking(true);
    try {
      const res = await promptBiometricUnlock(uid, 'Unlock PET411 with your biometrics');
      if (res.ok) {
        onUnlocked();
      } else if (res.error) {
        setError(res.error);
      }
    } finally {
      setChecking(false);
    }
  }, [uid, onUnlocked]);

  useEffect(() => {
    let active = true;
    void checkBiometricSupport().then((info) => {
      if (!active) return;
      setBiometricAvailable(info.available);
      setBiometricLabel(info.label);
      if (info.available && biometricsEnabled && !autoPromptedRef.current) {
        autoPromptedRef.current = true;
        void handleBiometricUnlock();
      }
    });
    return () => {
      active = false;
    };
  }, [biometricsEnabled, handleBiometricUnlock]);

  const submitPin = useCallback(
    async (candidate: string) => {
      setChecking(true);
      try {
        const ok = await verifyAppLockPin(uid, candidate);
        if (ok) {
          setPin('');
          setError(null);
          onUnlocked();
        } else {
          setPin('');
          setError('Incorrect PIN. Please try again.');
        }
      } finally {
        setChecking(false);
      }
    },
    [uid, onUnlocked],
  );

  const handleDigit = (digit: string) => {
    if (checking || pin.length >= 4) return;
    setError(null);
    const next = `${pin}${digit}`;
    setPin(next);
    if (next.length === 4) {
      void submitPin(next);
    }
  };

  const handleBackspace = () => {
    if (checking || pin.length === 0) return;
    setError(null);
    setPin((prev) => prev.slice(0, -1));
  };

  const handleForgotSignOut = async () => {
    disableAppLock(uid);
    await onSignOut();
  };

  return (
    <div className="min-h-[100dvh] bg-[#111111] text-white flex flex-col items-center justify-between px-5 py-8 pt-safe pb-safe">
      <div className="w-full max-w-sm flex flex-col items-center text-center space-y-3 pt-2">
        <Pet411Logo variant="dark" size="md" />
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-bold text-[#FACC15]">
          <Lock className="w-3.5 h-3.5" />
          App Locked
        </div>
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-extrabold text-white">
            Unlock PET411
          </h1>
          <p className="text-xs text-white/70">
            {userDisplayName
              ? `Welcome back, ${userDisplayName}. Enter your 4-digit PIN${biometricsEnabled && biometricAvailable ? ' or use biometrics' : ''}.`
              : 'Enter your 4-digit App PIN to open PET411.'}
          </p>
        </div>

        {/* 4-Digit PIN Dots */}
        <div
          className="flex items-center justify-center gap-4 pt-3 pb-1"
          aria-label={`Entered ${pin.length} of 4 PIN digits`}
        >
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < pin.length;
            return (
              <span
                key={idx}
                className={`w-4 h-4 rounded-full border-2 transition-all ${
                  filled
                    ? 'bg-[#FACC15] border-[#FACC15] scale-110'
                    : 'bg-transparent border-white/35'
                }`}
              />
            );
          })}
        </div>

        {error && (
          <p className="text-xs font-semibold text-red-300 min-h-[18px]" role="alert">
            {error}
          </p>
        )}
      </div>

      {/* Tactile 48dp+ Keypad & Biometric CTA */}
      <div className="w-full max-w-xs space-y-4 py-4">
        {biometricsEnabled && biometricAvailable && (
          <button
            type="button"
            disabled={checking}
            onClick={() => void handleBiometricUnlock()}
            className="w-full min-h-[54px] px-5 rounded-2xl bg-[#FACC15] text-[#111111] font-extrabold text-sm flex items-center justify-center gap-2.5 hover:bg-[#FDE047] transition-colors disabled:opacity-60"
          >
            <Fingerprint className="w-5 h-5" />
            <span>Unlock with {biometricLabel}</span>
          </button>
        )}

        <div className="grid grid-cols-3 gap-3" role="group" aria-label="PIN keypad">
          {KEYPAD_ROWS.flat().map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={checking}
              onClick={() => handleDigit(digit)}
              className="min-h-[60px] rounded-2xl bg-white/10 border border-white/15 text-white text-2xl font-extrabold font-mono-num hover:bg-white/18 active:bg-[#FACC15] active:text-[#111111] transition-colors disabled:opacity-50"
            >
              {digit}
            </button>
          ))}
          <div aria-hidden="true" />
          <button
            type="button"
            disabled={checking}
            onClick={() => handleDigit('0')}
            className="min-h-[60px] rounded-2xl bg-white/10 border border-white/15 text-white text-2xl font-extrabold font-mono-num hover:bg-white/18 active:bg-[#FACC15] active:text-[#111111] transition-colors disabled:opacity-50"
          >
            0
          </button>
          <button
            type="button"
            disabled={checking || pin.length === 0}
            onClick={handleBackspace}
            aria-label="Delete last digit"
            className="min-h-[60px] rounded-2xl bg-white/8 border border-white/15 text-white flex items-center justify-center hover:bg-white/15 transition-colors disabled:opacity-40"
          >
            <Delete className="w-6 h-6" />
          </button>
        </div>
      </div>

      {/* Escape Hatch: Forgot PIN -> Sign out to reset */}
      <div className="w-full max-w-xs text-center pb-2">
        {confirmSignOut ? (
          <div className="rounded-2xl bg-white/8 border border-white/15 p-3 space-y-2">
            <p className="text-xs text-white/85">
              Sign out to clear this device&apos;s App PIN? Your cloud pets stay safe.
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmSignOut(false)}
                className="min-h-[42px] px-3.5 rounded-xl bg-white/10 text-white text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleForgotSignOut()}
                className="min-h-[42px] px-3.5 rounded-xl bg-red-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out &amp; Reset PIN
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmSignOut(true)}
            className="min-h-[44px] px-4 text-xs font-semibold text-white/65 hover:text-white transition-colors"
          >
            Forgot App PIN? Sign out to reset
          </button>
        )}
      </div>
    </div>
  );
}
