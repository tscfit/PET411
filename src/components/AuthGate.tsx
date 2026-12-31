import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { SPECIES_THEMES, getAdaptiveQuickTiles, type SpeciesTheme } from '../lib/speciesThemes';
import type { PetSpecies } from '../types/pet411';
import { Pet411Logo } from './Pet411Logo';
import { SpeciesEmblem } from './SpeciesEmblem';

interface AuthGateProps {
  onSignIn: () => Promise<void>;
  onSignInWithEmail: (email: string, password: string) => Promise<void>;
  onSignUpWithEmail: (email: string, password: string, displayName?: string) => Promise<void>;
  onResetPassword: (email: string) => Promise<boolean>;
  authError: string | null;
  awaitingBrowserAuth?: boolean;
  onCancelSignIn?: () => void;
}

const PREVIEW_SPECIES: PetSpecies[] = ['dog', 'cat', 'bird', 'reptile', 'rabbit', 'fish', 'horse'];

export function AuthGate({
  onSignIn,
  onSignInWithEmail,
  onSignUpWithEmail,
  onResetPassword,
  authError,
  awaitingBrowserAuth = false,
  onCancelSignIn,
}: AuthGateProps) {
  const [previewSpecies, setPreviewSpecies] = useState<PetSpecies>('dog');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetSentNotice, setResetSentNotice] = useState<string | null>(null);
  const [submittingEmail, setSubmittingEmail] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [signingInGoogle, setSigningInGoogle] = useState(false);
  const emailInputRef = useRef<HTMLInputElement>(null);

  const theme: SpeciesTheme = SPECIES_THEMES[previewSpecies];
  const previewTiles = getAdaptiveQuickTiles(previewSpecies);

  const focusSignInCard = () => {
    emailInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => emailInputRef.current?.focus(), 220);
  };

  const handleGoogleSignIn = async () => {
    setLocalError(null);
    setResetSentNotice(null);
    setSigningInGoogle(true);
    try {
      await onSignIn();
    } finally {
      setSigningInGoogle(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingEmail) return;
    setLocalError(null);
    setResetSentNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }

    setSubmittingEmail(true);
    try {
      if (authMode === 'signup') {
        await onSignUpWithEmail(trimmedEmail, password, displayName.trim());
      } else {
        await onSignInWithEmail(trimmedEmail, password);
      }
    } finally {
      setSubmittingEmail(false);
    }
  };

  const handleForgotPassword = async () => {
    setLocalError(null);
    setResetSentNotice(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setLocalError('Enter your email address above first, then tap Forgot password.');
      emailInputRef.current?.focus();
      return;
    }
    setSendingReset(true);
    try {
      const ok = await onResetPassword(trimmedEmail);
      if (ok) {
        setResetSentNotice(`Password reset link sent to ${trimmedEmail}. Check your inbox.`);
      }
    } finally {
      setSendingReset(false);
    }
  };

  const combinedError = localError || authError;

  return (
    <div
      className="min-h-screen theme-surface flex flex-col justify-between"
      style={{
        backgroundColor: theme.canvas,
        color: theme.ink,
      }}
    >
      {/* Sleek Jet Black Top Header with Yellow PET411 Logo */}
      <header className="w-full bg-[#111111] border-b-2 border-[#FACC15] pt-safe px-safe">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Pet411Logo variant="dark" size="md" />
          <button
            type="button"
            onClick={focusSignInCard}
            className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-extrabold bg-[#FACC15] text-[#111111] hover:bg-[#FDE047] whitespace-nowrap shrink-0 transition-colors"
          >
            Sign In
          </button>
        </div>
      </header>

      {/* Main Split Hero */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 py-7 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start lg:items-center">
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-bold tracking-wide text-[#111111]">
              All-Species Care Companion · Kid-Friendly · Adult Medical Lock
            </p>
            <h1
              className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08] text-[#111111]"
              style={{ textWrap: 'balance' }}
            >
              Smart care, food tips &amp; videos for every pet you love.
            </h1>
            <p className="text-base leading-relaxed max-w-xl text-[#52524B]">
              Easy enough for kids to check off daily care, watch care videos, and scan pet photos—while
              medicines, dosages, and vet records stay safely locked behind an Adult PIN.
            </p>
          </div>

          {/* Email/Password + Google Sign-In Section */}
          <section
            aria-label="Sign in to PET411"
            className="bg-white rounded-3xl p-5 sm:p-6 border-2 border-[#111111]/15 shadow-xs space-y-4 max-w-md"
          >
            {/* Mode Switcher: Sign In vs Create Account */}
            <div
              className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#111111]"
              role="tablist"
              aria-label="Account sign-in mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'signin'}
                onClick={() => {
                  setAuthMode('signin');
                  setLocalError(null);
                  setResetSentNotice(null);
                }}
                className={`min-h-[44px] rounded-xl text-xs font-extrabold transition-colors ${
                  authMode === 'signin'
                    ? 'bg-[#FACC15] text-[#111111]'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'signup'}
                onClick={() => {
                  setAuthMode('signup');
                  setLocalError(null);
                  setResetSentNotice(null);
                }}
                className={`min-h-[44px] rounded-xl text-xs font-extrabold transition-colors ${
                  authMode === 'signup'
                    ? 'bg-[#FACC15] text-[#111111]'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-3" noValidate>
              {authMode === 'signup' && (
                <div className="space-y-1">
                  <label htmlFor="auth-name" className="block text-xs font-bold text-[#111111]">
                    Your Name (optional)
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#52524B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-name"
                      type="text"
                      autoComplete="name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g., Alex"
                      className="w-full min-h-[48px] pl-10 pr-3.5 rounded-xl bg-white border-2 border-[#111111]/15 focus:border-[#111111] text-sm font-medium text-[#111111] placeholder:text-[#78716C] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="auth-email" className="block text-xs font-bold text-[#111111]">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#52524B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={emailInputRef}
                    id="auth-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder="you@example.com"
                    className="w-full min-h-[48px] pl-10 pr-3.5 rounded-xl bg-white border-2 border-[#111111]/15 focus:border-[#111111] text-sm font-medium text-[#111111] placeholder:text-[#78716C] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="auth-password" className="block text-xs font-bold text-[#111111]">
                    Password
                  </label>
                  {authMode === 'signin' && (
                    <button
                      type="button"
                      disabled={sendingReset}
                      onClick={() => void handleForgotPassword()}
                      className="text-xs font-bold text-[#52524B] hover:text-[#111111] underline underline-offset-2 py-1"
                    >
                      {sendingReset ? 'Sending...' : 'Forgot password?'}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#52524B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder={authMode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                    className="w-full min-h-[48px] pl-10 pr-12 rounded-xl bg-white border-2 border-[#111111]/15 focus:border-[#111111] text-sm font-medium text-[#111111] placeholder:text-[#78716C] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-[#52524B] hover:text-[#111111]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingEmail || signingInGoogle}
                className="w-full min-h-[52px] px-6 py-3 rounded-2xl bg-[#FACC15] text-[#111111] border-2 border-[#111111] font-extrabold text-base flex items-center justify-center gap-2.5 hover:bg-[#FDE047] transition-all active:scale-[0.99] disabled:opacity-60"
              >
                <span>
                  {submittingEmail
                    ? authMode === 'signup'
                      ? 'Creating your account...'
                      : 'Signing in...'
                    : authMode === 'signup'
                      ? 'Create Account with Email'
                      : 'Sign In with Email'}
                </span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </form>

            {/* Divider */}
            <div className="flex items-center gap-3">
              <span className="h-px flex-1 bg-black/12" aria-hidden="true" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#52524B]">
                or
              </span>
              <span className="h-px flex-1 bg-black/12" aria-hidden="true" />
            </div>

            {/* Google Sign-In Option */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={signingInGoogle || submittingEmail}
              className="w-full min-h-[52px] px-6 py-3 rounded-2xl bg-[#111111] text-white font-extrabold text-sm flex items-center justify-center gap-2.5 hover:bg-[#262626] transition-all active:scale-[0.99] disabled:opacity-60"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#FACC15"
                  d="M21.35 11.1h-9.17v2.98h5.27c-.23 1.24-.92 2.29-1.97 2.99v2.48h3.19c1.86-1.71 2.94-4.24 2.94-7.24 0-.42-.04-.83-.11-1.21h-.15z"
                />
                <path
                  fill="#FFFFFF"
                  d="M12.18 21c2.65 0 4.88-.88 6.5-2.38l-3.19-2.48c-.88.59-2 .94-3.31.94-2.55 0-4.71-1.72-5.48-4.04H3.41v2.56C5.02 18.81 8.34 21 12.18 21z"
                />
                <path
                  fill="#D4D4D4"
                  d="M6.7 13.04A5.79 5.79 0 0 1 6.39 11c0-.71.12-1.4.31-2.04V6.4H3.41A9.96 9.96 0 0 0 2.18 11c0 1.61.39 3.13 1.23 4.6l3.29-2.56z"
                />
                <path
                  fill="#FDE047"
                  d="M12.18 4.92c1.44 0 2.74.5 3.76 1.47l2.82-2.82C17.05 1.98 14.83 1 12.18 1 8.34 1 5.02 3.19 3.41 6.4L6.7 8.96c.77-2.32 2.93-4.04 5.48-4.04z"
                />
              </svg>
              <span>
                {signingInGoogle
                  ? 'Opening Google sign-in...'
                  : awaitingBrowserAuth
                    ? 'Open Google Sign-In Again'
                    : 'Continue with Google'}
              </span>
            </button>

            {awaitingBrowserAuth && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-2xl bg-[#111111] text-white p-4 border-2 border-[#FACC15] space-y-2.5"
              >
                <p className="text-xs font-bold text-[#FACC15]">
                  Finish Google sign-in in your browser
                </p>
                <p className="text-xs text-white/85 leading-relaxed">
                  Complete sign-in in Chrome, then return to PET411 — your pets will open automatically.
                </p>
                {onCancelSignIn && (
                  <button
                    type="button"
                    onClick={onCancelSignIn}
                    className="min-h-[40px] px-3.5 rounded-xl bg-white/12 text-white text-xs font-bold hover:bg-white/20"
                  >
                    Cancel
                  </button>
                )}
              </div>
            )}

            {resetSentNotice && (
              <p
                className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2.5 font-semibold"
                role="status"
              >
                {resetSentNotice}
              </p>
            )}

            {combinedError && (
              <p
                className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5 font-semibold"
                role="alert"
              >
                {combinedError}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#52524B] pt-1">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#111111]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Cloud synced across devices
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[#111111]">
                <ShieldCheck className="w-3.5 h-3.5" />
                Biometrics &amp; PIN lock ready
              </span>
            </div>
          </section>

          {/* Interactive Species Tile Preview Switcher */}
          <div className="space-y-2.5">
            <p className="text-xs font-bold text-[#111111]">
              Tap any pet to preview adaptive care tiles · {theme.label} ({theme.habitatLabel})
            </p>
            <div className="flex flex-wrap gap-2">
              {PREVIEW_SPECIES.map((sp) => {
                const spTheme = SPECIES_THEMES[sp];
                const active = sp === previewSpecies;
                return (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setPreviewSpecies(sp)}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border-2 transition-all whitespace-nowrap"
                    style={{
                      backgroundColor: active ? '#111111' : '#FFFFFF',
                      color: active ? '#FACC15' : '#111111',
                      borderColor: active ? '#111111' : 'rgba(17,17,17,0.16)',
                    }}
                  >
                    <SpeciesEmblem species={sp} className="w-4 h-4" />
                    {spTheme.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Visual Showcase */}
        <div className="lg:col-span-6">
          <div className="bg-white rounded-3xl p-4 sm:p-5 border-2 border-[#111111]/15 shadow-xs space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="aspect-square rounded-2xl overflow-hidden bg-[#111111] relative">
                <img
                  src={SPECIES_THEMES.dog.presetPhotoUrl}
                  alt="Golden Retriever portrait"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/85 via-black/40 to-transparent text-white">
                  <p className="font-display font-bold text-sm leading-tight">Barnaby</p>
                  <p className="text-[11px] text-[#FACC15] font-semibold">Dog · Golden Retriever</p>
                </div>
              </div>
              <div className="aspect-square rounded-2xl overflow-hidden bg-[#111111] relative">
                <img
                  src={SPECIES_THEMES.cat.presetPhotoUrl}
                  alt="British Shorthair cat portrait"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/85 via-black/40 to-transparent text-white">
                  <p className="font-display font-bold text-sm leading-tight">Mochi</p>
                  <p className="text-[11px] text-[#FACC15] font-semibold">Cat · British Shorthair</p>
                </div>
              </div>
              <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#111111] relative">
                <img
                  src={SPECIES_THEMES.bird.presetPhotoUrl}
                  alt="Green-cheeked Conure bird portrait"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/85 via-black/40 to-transparent text-white">
                  <p className="font-display font-bold text-sm leading-tight">Kiwi</p>
                  <p className="text-[11px] text-[#FACC15] font-semibold">Bird · Conure</p>
                </div>
              </div>
              <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#111111] relative">
                <img
                  src={SPECIES_THEMES.reptile.presetPhotoUrl}
                  alt="Leopard Gecko reptile portrait"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/85 via-black/40 to-transparent text-white">
                  <p className="font-display font-bold text-sm leading-tight">Yuzu</p>
                  <p className="text-[11px] text-[#FACC15] font-semibold">Reptile · Leopard Gecko</p>
                </div>
              </div>
            </div>

            {/* Live Preview of Adaptive Pet Tiles */}
            <div className="rounded-2xl p-4 bg-[#111111] text-white space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <p className="font-display text-xs font-bold text-[#FACC15]">
                  Auto-Adapted Tiles for {theme.label}
                </p>
                <SpeciesEmblem species={previewSpecies} className="w-5 h-5 text-[#FACC15]" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                {previewTiles.map((tile) => (
                  <div key={tile.section} className="rounded-xl bg-white/10 px-3 py-2">
                    <p className="text-xs font-bold text-white truncate">{tile.title}</p>
                    <p className="text-[10px] text-white/70 truncate">{tile.subtitle}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="w-full border-t border-black/10 bg-[#FEF9C3]/60 pb-safe px-safe">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-4 text-xs flex flex-wrap items-center justify-between gap-2 text-[#52524B]">
          <span className="font-semibold text-[#111111]">PET411 · Multi-Species Pet Care</span>
          <span>Web &amp; Capacitor Android APK Ready</span>
        </div>
      </footer>
    </div>
  );
}
