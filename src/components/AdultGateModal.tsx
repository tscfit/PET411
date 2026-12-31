import React, { useEffect, useState } from 'react';
import { reauthenticateWithPopup } from 'firebase/auth';
import { ArrowLeft, Delete, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  clearAdultPin,
  isValidAdultPinFormat,
  saveAdultPin,
  verifyAdultPin,
} from '../lib/adultLock';

interface AdultGateModalProps {
  open: boolean;
  uid: string;
  hasPin: boolean;
  mode?: 'unlock' | 'change';
  reasonLabel?: string;
  onClose: () => void;
  onUnlocked: () => void;
  onPinUpdated: () => void;
}

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'] as const;
const MAX_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 30;

export function AdultGateModal({
  open,
  uid,
  hasPin,
  mode = 'unlock',
  reasonLabel,
  onClose,
  onUnlocked,
  onPinUpdated,
}: AdultGateModalProps) {
  const [step, setStep] = useState<'enter' | 'create' | 'confirm'>('enter');
  const [digits, setDigits] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState<number>(0);
  const [remainingSec, setRemainingSec] = useState(0);

  useEffect(() => {
    if (!open) return;
    setDigits('');
    setFirstPin('');
    setError('');
    setBusy(false);
    if (!hasPin || mode === 'change') {
      setStep('create');
    } else {
      setStep('enter');
    }
  }, [open, hasPin, mode]);

  useEffect(() => {
    if (!lockoutUntil) return;
    const tick = () => {
      const diff = Math.ceil((lockoutUntil - Date.now()) / 1000);
      if (diff <= 0) {
        setLockoutUntil(0);
        setRemainingSec(0);
        setAttempts(0);
      } else {
        setRemainingSec(diff);
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [lockoutUntil]);

  // Keyboard support for desktop users
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (busy || remainingSec > 0) return;
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        handleDigitPress(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setDigits((prev) => prev.slice(0, -1));
        setError('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, busy, remainingSec, step, digits, firstPin]);

  const submitPin = async (pinValue: string) => {
    if (!isValidAdultPinFormat(pinValue)) return;
    setBusy(true);
    setError('');
    try {
      if (step === 'enter') {
        const ok = await verifyAdultPin(uid, pinValue);
        if (ok) {
          setAttempts(0);
          setDigits('');
          onUnlocked();
          onClose();
        } else {
          const nextAttempts = attempts + 1;
          setAttempts(nextAttempts);
          setDigits('');
          if (nextAttempts >= MAX_ATTEMPTS) {
            setLockoutUntil(Date.now() + LOCKOUT_SECONDS * 1000);
            setError(`Too many tries. Please wait ${LOCKOUT_SECONDS} seconds.`);
          } else {
            setError(`Incorrect PIN (${MAX_ATTEMPTS - nextAttempts} tries left).`);
          }
        }
      } else if (step === 'create') {
        setFirstPin(pinValue);
        setDigits('');
        setStep('confirm');
      } else if (step === 'confirm') {
        if (pinValue !== firstPin) {
          setDigits('');
          setFirstPin('');
          setStep('create');
          setError('PINs did not match. Let’s try setting your 4-digit PIN again.');
          return;
        }
        await saveAdultPin(uid, pinValue);
        onPinUpdated();
        onUnlocked();
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify PIN.');
      setDigits('');
    } finally {
      setBusy(false);
    }
  };

  const handleDigitPress = (key: string) => {
    if (busy || remainingSec > 0) return;
    if (key === 'back') {
      setDigits((prev) => prev.slice(0, -1));
      setError('');
      return;
    }
    if (!/^\d$/.test(key) || digits.length >= 4) return;
    const next = digits + key;
    setDigits(next);
    setError('');
    if (next.length === 4) {
      void submitPin(next);
    }
  };

  const handleForgotPinReset = async () => {
    if (!auth.currentUser || busy) return;
    setBusy(true);
    setError('');
    try {
      await reauthenticateWithPopup(auth.currentUser, googleProvider);
      clearAdultPin(uid);
      onPinUpdated();
      setAttempts(0);
      setLockoutUntil(0);
      setFirstPin('');
      setDigits('');
      setStep('create');
    } catch {
      setError('Google verification was cancelled. Please verify your parent account to reset the PIN.');
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  const heading =
    step === 'enter'
      ? 'Adult PIN Required'
      : step === 'create'
        ? hasPin
          ? 'Set New Adult PIN'
          : 'Create 4-Digit Adult PIN'
        : 'Confirm Your Adult PIN';

  const subtitle =
    step === 'enter'
      ? reasonLabel || 'Medical info, medicines, and vet records are for adults only.'
      : step === 'create'
        ? 'Kids can safely use Today, Care & Videos while medical records stay protected.'
        : 'Enter the same 4 digits one more time to confirm.';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={heading}
    >
      <div className="w-full sm:max-w-sm bg-[#111111] text-white rounded-t-3xl sm:rounded-3xl border-2 border-[#FACC15]/75 p-6 pb-safe shadow-2xl space-y-5">
        {/* Top bar */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FACC15] text-[#111111] flex items-center justify-center shrink-0">
              {step === 'enter' ? <Lock className="w-5 h-5" /> : <KeyRound className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-white">
                {heading}
              </h2>
              <p className="text-xs text-white/70 mt-0.5 leading-snug">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close adult lock dialog"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 rounded-xl flex items-center justify-center text-white/75 hover:bg-white/12 hover:text-[#FACC15]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 4-dot PIN indicator */}
        <div className="flex items-center justify-center gap-4 py-2" aria-live="polite">
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < digits.length;
            return (
              <div
                key={idx}
                className={`w-12 h-12 rounded-2xl border-2 flex items-center justify-center transition-all ${
                  filled
                    ? 'border-[#FACC15] bg-[#FACC15]/20'
                    : 'border-white/20 bg-[#1D1D1D]'
                }`}
              >
                <span
                  className={`w-3.5 h-3.5 rounded-full bg-[#FACC15] transition-transform ${
                    filled ? 'scale-100' : 'scale-0'
                  }`}
                />
              </div>
            );
          })}
        </div>

        {error && (
          <p className="text-xs font-semibold text-red-400 text-center" role="alert">
            {remainingSec > 0 ? `Locked for ${remainingSec}s. Please wait.` : error}
          </p>
        )}

        {/* Tactile Numeric Keypad */}
        <div className="grid grid-cols-3 gap-2.5">
          {KEYPAD_KEYS.map((key, idx) => {
            if (key === '') {
              return <div key={`spacer_${idx}`} />;
            }
            if (key === 'back') {
              return (
                <button
                  key="back"
                  type="button"
                  disabled={busy || digits.length === 0}
                  onClick={() => handleDigitPress('back')}
                  aria-label="Delete digit"
                  className="min-h-[56px] rounded-2xl border border-white/15 bg-[#1D1D1D] flex items-center justify-center text-white hover:bg-white/15 active:scale-[0.97] disabled:opacity-40 transition-all"
                >
                  <Delete className="w-5 h-5" />
                </button>
              );
            }
            return (
              <button
                key={key}
                type="button"
                disabled={busy || remainingSec > 0}
                onClick={() => handleDigitPress(key)}
                className="min-h-[56px] rounded-2xl border border-white/15 bg-[#1D1D1D] font-mono-num text-xl font-bold text-white hover:bg-white/15 active:scale-[0.97] disabled:opacity-40 transition-all"
              >
                {key}
              </button>
            );
          })}
        </div>

        {/* Recovery footer */}
        {step === 'enter' && (
          <div className="pt-1 text-center">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleForgotPinReset()}
              className="min-h-[44px] px-3 text-xs font-semibold underline text-[#FACC15] hover:text-[#FDE047]"
            >
              Forgot PIN? Verify with Google Account
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

interface AdultLockedPanelProps {
  areaName: string;
  description: string;
  hasPin: boolean;
  onUnlockClick: () => void;
  onBackHome: () => void;
}

export function AdultLockedPanel({
  areaName,
  description,
  hasPin,
  onUnlockClick,
  onBackHome,
}: AdultLockedPanelProps) {
  return (
    <section
      className="max-w-lg mx-auto bg-white rounded-3xl p-6 sm:p-8 border text-center space-y-5 mt-4"
      style={{ borderColor: 'var(--species-border)' }}
    >
      <div
        className="w-16 h-16 rounded-3xl mx-auto flex items-center justify-center"
        style={{ backgroundColor: 'var(--species-accent-soft)', color: 'var(--species-accent)' }}
      >
        <ShieldCheck className="w-8 h-8" />
      </div>

      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--species-accent-ink)]">
          Grown-Up Area Only
        </p>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-[var(--species-ink)]">
          {areaName}
        </h1>
        <p className="text-sm text-[var(--species-muted)] leading-relaxed max-w-sm mx-auto">
          {description}
        </p>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
        <button
          type="button"
          onClick={onUnlockClick}
          className="w-full sm:w-auto min-h-[50px] px-6 rounded-2xl text-white font-bold text-sm inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
          style={{ backgroundColor: 'var(--species-accent)' }}
        >
          <Lock className="w-4 h-4" />
          {hasPin ? 'Unlock with Adult PIN' : 'Set Up Adult PIN'}
        </button>
        <button
          type="button"
          onClick={onBackHome}
          className="w-full sm:w-auto min-h-[50px] px-5 rounded-2xl border border-black/15 text-sm font-semibold text-[var(--species-ink)] inline-flex items-center justify-center gap-2 hover:bg-black/5"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Today
        </button>
      </div>
    </section>
  );
}
