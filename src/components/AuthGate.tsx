import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Droplets,
  Eye,
  EyeOff,
  Feather,
  Footprints,
  Heart,
  Info,
  KeyRound,
  Leaf,
  Lock,
  LogIn,
  Mail,
  MessageCircle,
  Play,
  Scale,
  ShieldCheck,
  Sparkles,
  Sun,
  UserPlus,
  Utensils,
  Video,
  X,
} from 'lucide-react';
import { LANDING_SAMPLE_PETS } from '../lib/demoData';
import {
  SPECIES_LIST,
  getSpeciesTheme,
  type AdaptiveTileIcon,
  type SpeciesQuickTile,
} from '../lib/speciesThemes';
import type { PetSpecies } from '../types/pet411';
import type { DemoSectionFocus } from './DemoWorkspace';
import { Pet411Logo } from './Pet411Logo';
import { ResponsivePetImage } from './ResponsivePetImage';

interface AuthGateProps {
  onSignIn: () => Promise<void>;
  onSignInWithEmail: (email: string, password: string) => Promise<void>;
  onSignUpWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  onResetPassword: (email: string) => Promise<boolean | void>;
  onStartDemo: (species: PetSpecies, focus?: DemoSectionFocus) => void;
  externalAuthRequest?: { mode: 'signin' | 'signup'; nonce: number } | null;
  authError: string | null;
  awaitingBrowserAuth?: boolean;
  onCancelSignIn?: () => void;
}

type AuthMode = 'signin' | 'signup';

function mapToolToDemoFocus(section: SpeciesQuickTile['section']): DemoSectionFocus {
  if (section === 'weight') return 'weight';
  if (section === 'plan' || section === 'videos' || section === 'chat') return 'guide';
  return 'tasks';
}

function ToolIcon({ icon }: { icon: AdaptiveTileIcon }) {
  switch (icon) {
    case 'scale':
      return <Scale className="w-5 h-5" />;
    case 'utensils':
      return <Utensils className="w-5 h-5" />;
    case 'video':
      return <Video className="w-5 h-5" />;
    case 'chat':
      return <MessageCircle className="w-5 h-5" />;
    case 'footprints':
      return <Footprints className="w-5 h-5" />;
    case 'feather':
      return <Feather className="w-5 h-5" />;
    case 'sun':
      return <Sun className="w-5 h-5" />;
    case 'droplets':
      return <Droplets className="w-5 h-5" />;
    case 'leaf':
      return <Leaf className="w-5 h-5" />;
    case 'heart':
      return <Heart className="w-5 h-5" />;
    default:
      return <Sparkles className="w-5 h-5" />;
  }
}

export function AuthGate({
  onSignIn,
  onSignInWithEmail,
  onSignUpWithEmail,
  onResetPassword,
  onStartDemo,
  externalAuthRequest,
  authError,
  awaitingBrowserAuth = false,
  onCancelSignIn,
}: AuthGateProps) {
  const [previewSpecies, setPreviewSpecies] = useState<PetSpecies>('dog');
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [legalNotice, setLegalNotice] = useState<'privacy' | 'terms' | null>(null);

  // Auth form fields
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busyAction, setBusyAction] = useState<'google' | 'email' | 'reset' | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const activeTheme = getSpeciesTheme(previewSpecies);
  const activeError = localError || authError;

  useEffect(() => {
    if (!externalAuthRequest) return;
    setAuthMode(externalAuthRequest.mode);
    setLocalError(null);
    setResetNotice(null);
    setAuthDialogOpen(true);
  }, [externalAuthRequest]);

  useEffect(() => {
    if (!authDialogOpen && !legalNotice) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (legalNotice) setLegalNotice(null);
        else if (authDialogOpen && busyAction === null && !awaitingBrowserAuth) {
          setAuthDialogOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authDialogOpen, legalNotice, busyAction, awaitingBrowserAuth]);

  const openAuthModal = (mode: AuthMode) => {
    setAuthMode(mode);
    setLocalError(null);
    setResetNotice(null);
    setAuthDialogOpen(true);
  };

  const handleGoogleClick = async () => {
    if (busyAction || awaitingBrowserAuth) return;
    setLocalError(null);
    setResetNotice(null);
    setBusyAction('google');
    try {
      await onSignIn();
    } catch {
      // Handled by parent error state
    } finally {
      setBusyAction(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction || awaitingBrowserAuth) return;
    setLocalError(null);
    setResetNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }
    if (authMode === 'signup') {
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match. Please re-enter them.');
        return;
      }
    }

    setBusyAction('email');
    try {
      if (authMode === 'signin') {
        await onSignInWithEmail(trimmedEmail, password);
      } else {
        await onSignUpWithEmail(trimmedEmail, password, displayName.trim());
      }
    } catch {
      // Parent error state surfaces clear Firebase Auth feedback
    } finally {
      setBusyAction(null);
    }
  };

  const handleForgotPassword = async () => {
    if (busyAction || awaitingBrowserAuth) return;
    setLocalError(null);
    setResetNotice(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setLocalError('Enter your email address above first, then tap Forgot password.');
      return;
    }
    setBusyAction('reset');
    try {
      const ok = await onResetPassword(trimmedEmail);
      if (ok !== false) {
        setResetNotice(
          `If an account exists for ${trimmedEmail}, a password reset link has been sent. Check your inbox and spam folder.`,
        );
      }
    } catch {
      // Handled by parent error state
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#FEFCE8] text-[#111111] flex flex-col">
      {/* Compact Sticky Header with Clear Sign In Access */}
      <header className="sticky top-0 z-30 bg-[#111111] text-white border-b-2 border-[#FACC15] pt-safe">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Pet411Logo size="sm" variant="dark" />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              className="min-h-[48px] px-4 rounded-xl bg-[#FACC15] text-[#111111] text-sm font-extrabold inline-flex items-center gap-2 hover:bg-[#FDE047] active:scale-[0.98] transition-all"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign in</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-7 sm:space-y-9">
        {/* HERO: Headline + Supporting Text + Primary Demo CTA visible inside 390 x 844 mobile viewport */}
        <section className="rounded-3xl bg-[#111111] text-white border-2 border-[#FACC15]/80 p-5 sm:p-8 shadow-md">
          <div className="max-w-2xl space-y-4">
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight text-white">
              Daily care for every pet in your family.
            </h1>
            <p className="text-base sm:text-lg text-white/90 leading-relaxed">
              Organize care routines, explore pet-care guides, and help children participate with
              adult supervision.
            </p>

            {/* Primary & Secondary Actions (>= 48px touch targets) */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onStartDemo(previewSpecies, 'tasks')}
                className="min-h-[52px] px-6 rounded-2xl bg-[#FACC15] text-[#111111] text-base font-extrabold inline-flex items-center justify-center gap-2 hover:bg-[#FDE047] active:scale-[0.98] transition-all shadow-sm"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Try a demo</span>
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('signin')}
                className="min-h-[52px] px-6 rounded-2xl bg-white/10 border border-white/25 text-white text-base font-bold inline-flex items-center justify-center gap-2 hover:bg-white/18 active:scale-[0.98] transition-all"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign in or create account</span>
              </button>
            </div>

            <p className="text-sm text-white/75 leading-relaxed">
              The demo uses clearly labeled sample pets and requires no account. Real family
              accounts are created and owned by an adult.
            </p>
          </div>
        </section>

        {/* INTERACTIVE SPECIES SELECTOR + SAMPLE PETS + CARE PREVIEW (kept close together on mobile) */}
        <section aria-labelledby="species-preview-heading" className="space-y-4">
          <div className="space-y-2">
            <h2
              id="species-preview-heading"
              className="font-display text-xl sm:text-2xl font-extrabold text-[#111111]"
            >
              Choose a species to preview its care tools.
            </h2>

            {/* Accessible Horizontal / Wrapping Species Selector */}
            <div
              role="group"
              aria-label="Choose a species"
              className="flex flex-wrap gap-2 pt-1"
            >
              {SPECIES_LIST.map((sp) => {
                const theme = getSpeciesTheme(sp);
                const selected = previewSpecies === sp;
                return (
                  <button
                    key={sp}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setPreviewSpecies(sp)}
                    className={`min-h-[48px] px-4 rounded-xl text-sm font-bold border-2 transition-all ${
                      selected
                        ? 'bg-[#111111] text-[#FACC15] border-[#111111] shadow-sm'
                        : 'bg-white text-[#111111] border-black/15 hover:border-black/35'
                    }`}
                  >
                    {theme.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Care Tools Preview RIGHT BELOW selector so mobile users immediately see changes */}
          <div
            className="rounded-3xl bg-white border-2 p-4 sm:p-6 shadow-sm space-y-4"
            style={{ borderColor: activeTheme.border }}
            aria-live="polite"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm font-extrabold uppercase tracking-wide text-[#52525B]">
                  {activeTheme.label} Care Tools Preview
                </p>
                <p className="text-base text-[#27272A] leading-relaxed">
                  {activeTheme.habitatLabel} — daily checklists, weight logging, and care guides.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onStartDemo(previewSpecies, 'tasks')}
                className="min-h-[48px] px-4 rounded-xl bg-[#111111] text-[#FACC15] text-sm font-extrabold inline-flex items-center gap-1.5 hover:bg-black/85 shrink-0"
              >
                <span>Open {activeTheme.label} demo</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Interactive Care Tool Cards — wrapping titles & descriptions (no truncation), open matching demo section */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeTheme.quickTiles.map((tool) => (
                <button
                  key={tool.title}
                  type="button"
                  onClick={() =>
                    onStartDemo(previewSpecies, mapToolToDemoFocus(tool.section))
                  }
                  className="text-left min-h-[88px] rounded-2xl border border-black/12 bg-[#FEFCE8]/75 hover:bg-[#FEF9C3] hover:border-[#111111]/40 p-4 flex items-start gap-3.5 transition-colors active:scale-[0.99]"
                >
                  <div
                    className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                    style={{
                      backgroundColor: activeTheme.accentSoft,
                      color: activeTheme.accentInk,
                    }}
                  >
                    <ToolIcon icon={tool.icon} />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-base font-extrabold text-[#111111] leading-snug">
                      {tool.title}
                    </p>
                    <p className="text-sm text-[#3F3F46] leading-snug">{tool.subtitle}</p>
                    <p className="text-sm font-bold text-[#111111] inline-flex items-center gap-1 pt-0.5">
                      <span>Try in demo</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Selectable Sample-Pet Photo Cards — clicking any card selects that species with visible feedback */}
          <div className="space-y-2.5 pt-1">
            <h3 className="font-display text-lg font-extrabold text-[#111111]">
              Sample pets you can explore right now
            </h3>
            <p className="text-sm text-[#3F3F46]">
              Select any sample pet card to preview its species tools above, or open the interactive
              demo.
            </p>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {LANDING_SAMPLE_PETS.map((pet) => {
                const selected = previewSpecies === pet.species;
                return (
                  <button
                    key={pet.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setPreviewSpecies(pet.species)}
                    className={`group text-left rounded-2xl overflow-hidden bg-white border-2 transition-all flex flex-col focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] ${
                      selected
                        ? 'border-[#111111] ring-2 ring-[#FACC15] shadow-md'
                        : 'border-black/12 hover:border-black/35 shadow-xs'
                    }`}
                  >
                    <div className="relative aspect-square w-full">
                      <ResponsivePetImage
                        species={pet.species}
                        alt={`${pet.name}, sample ${pet.breed} (${pet.speciesLabel})`}
                        sizes="(max-width: 640px) 46vw, 240px"
                        priority
                        className="w-full h-full"
                        imgClassName="group-hover:scale-[1.02] transition-transform duration-300"
                      />
                      {selected && (
                        <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#111111] text-[#FACC15] text-xs font-extrabold shadow-sm">
                          <Check className="w-3.5 h-3.5" />
                          Selected
                        </span>
                      )}
                    </div>
                    <div className="p-3 sm:p-3.5 space-y-1 flex-1">
                      <p className="font-display text-base font-extrabold text-[#111111] leading-snug">
                        {pet.name} · {pet.speciesLabel}
                      </p>
                      <p className="text-sm text-[#3F3F46] leading-snug">{pet.breed}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* TRUST, FAMILY SUPERVISION & HEALTH INFO CLARITY */}
        <section
          aria-label="Safety and family guidance"
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <div className="rounded-3xl bg-white border border-black/12 p-5 space-y-2">
            <h2 className="font-display text-lg font-extrabold text-[#111111] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-amber-700 shrink-0" />
              Adult accounts &amp; supervised family care
            </h2>
            <p className="text-base text-[#3F3F46] leading-relaxed">
              Adults own and manage the PET411 account. Children can help check off everyday care
              routines with adult supervision, while veterinarian records and adult-recorded
              medication reminders stay behind an optional Adult PIN.
            </p>
          </div>

          <div className="rounded-3xl bg-white border border-black/12 p-5 space-y-2">
            <h2 className="font-display text-lg font-extrabold text-[#111111] flex items-center gap-2">
              <Info className="w-5 h-5 text-amber-700 shrink-0" />
              General care info — not medical advice
            </h2>
            <p className="text-base text-[#3F3F46] leading-relaxed">
              Care guides and signed-in AI answers provide general pet-care information only. AI can
              make mistakes and is not for diagnosis, medication dosing, or emergencies. Always
              contact a licensed veterinarian for medical advice.
            </p>
          </div>
        </section>
      </main>

      {/* Footer with Accessible Privacy & Terms Controls (no unverified marketing claims) */}
      <footer className="border-t border-black/10 bg-[#FEF9C3]/65">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-sm text-[#27272A]">
          <p className="font-semibold">PET411 · Family Pet Care Organizer</p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setLegalNotice('privacy')}
              className="min-h-[48px] px-3 rounded-xl font-semibold underline underline-offset-4 text-[#111111] hover:bg-black/5"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setLegalNotice('terms')}
              className="min-h-[48px] px-3 rounded-xl font-semibold underline underline-offset-4 text-[#111111] hover:bg-black/5"
            >
              Terms of Service
            </button>
          </div>
        </div>
      </footer>

      {/* DEDICATED ACCESSIBLE SIGN-IN / CREATE ACCOUNT DIALOG */}
      {authDialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && busyAction === null) {
              setAuthDialogOpen(false);
            }
          }}
        >
          <div className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white border-2 border-[#111111] shadow-2xl p-5 sm:p-6 pb-safe space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="auth-dialog-title"
                  className="font-display text-2xl font-extrabold text-[#111111]"
                >
                  {authMode === 'signin' ? 'Sign in to PET411' : 'Create an adult account'}
                </h2>
                <p className="text-sm text-[#3F3F46] mt-1 leading-snug">
                  Accounts are managed by an adult. Children participate with adult supervision.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuthDialogOpen(false)}
                disabled={busyAction !== null}
                aria-label="Close sign in dialog"
                className="min-h-[48px] min-w-[48px] -mr-2 -mt-2 rounded-xl flex items-center justify-center text-[#27272A] hover:bg-black/8"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Sign In / Create Account Switcher (>= 48px) */}
            <div
              role="tablist"
              aria-label="Account mode"
              className="grid grid-cols-2 p-1 rounded-2xl bg-[#111111]/8 gap-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'signin'}
                onClick={() => {
                  setAuthMode('signin');
                  setLocalError(null);
                  setResetNotice(null);
                }}
                className={`min-h-[48px] rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition-all ${
                  authMode === 'signin'
                    ? 'bg-[#111111] text-[#FACC15] shadow-xs'
                    : 'text-[#27272A] hover:bg-white/70'
                }`}
              >
                <LogIn className="w-4 h-4" />
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'signup'}
                onClick={() => {
                  setAuthMode('signup');
                  setLocalError(null);
                  setResetNotice(null);
                }}
                className={`min-h-[48px] rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition-all ${
                  authMode === 'signup'
                    ? 'bg-[#111111] text-[#FACC15] shadow-xs'
                    : 'text-[#27272A] hover:bg-white/70'
                }`}
              >
                <UserPlus className="w-4 h-4" />
                Create Account
              </button>
            </div>

            {/* Email & Password Form with Password-Manager Autocomplete */}
            <form onSubmit={handleEmailSubmit} className="space-y-4" noValidate>
              {authMode === 'signup' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-name"
                    className="block text-sm font-bold text-[#111111]"
                  >
                    Your Name (optional)
                  </label>
                  <input
                    id="auth-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    maxLength={80}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g., Alex Rivera"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-black/25 bg-white text-base text-[#111111]"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-email"
                  className="block text-sm font-bold text-[#111111]"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#52525B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete={authMode === 'signin' ? 'username' : 'email'}
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder="you@example.com"
                    className="w-full min-h-[48px] pl-10 pr-3.5 rounded-xl border border-black/25 bg-white text-base text-[#111111]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="auth-password"
                    className="block text-sm font-bold text-[#111111]"
                  >
                    Password
                  </label>
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#52525B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={
                      authMode === 'signin' ? 'current-password' : 'new-password'
                    }
                    required
                    minLength={6}
                    aria-describedby="auth-password-hint"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder={
                      authMode === 'signin'
                        ? 'Enter your password'
                        : 'At least 6 characters'
                    }
                    className="w-full min-h-[48px] pl-10 pr-12 rounded-xl border border-black/25 bg-white text-base text-[#111111]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="min-h-[48px] min-w-[48px] absolute right-0 top-1/2 -translate-y-1/2 inline-flex items-center justify-center text-[#3F3F46] hover:text-[#111111]"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                <p id="auth-password-hint" className="text-sm text-[#52525B]">
                  {authMode === 'signup'
                    ? 'Password requirement: at least 6 characters.'
                    : 'Use the email and password for your PET411 account.'}
                </p>
              </div>

              {authMode === 'signup' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-confirm-password"
                    className="block text-sm font-bold text-[#111111]"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="auth-confirm-password"
                    name="confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder="Re-enter your password"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-black/25 bg-white text-base text-[#111111]"
                  />
                </div>
              )}

              {/* Enlarged >= 48px Forgot Password Touch Target */}
              {authMode === 'signin' && (
                <div className="flex justify-end -mt-1">
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    disabled={busyAction !== null}
                    className="min-h-[48px] px-3 -mr-2 rounded-xl text-sm font-bold text-[#111111] underline underline-offset-4 hover:bg-black/5 disabled:opacity-50"
                  >
                    {busyAction === 'reset' ? 'Sending reset link...' : 'Forgot password?'}
                  </button>
                </div>
              )}

              {activeError && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-300 px-3.5 py-3 text-sm font-semibold text-red-900"
                >
                  {activeError}
                </div>
              )}

              {resetNotice && (
                <div
                  role="status"
                  className="rounded-xl bg-emerald-50 border border-emerald-300 px-3.5 py-3 text-sm font-semibold text-emerald-950"
                >
                  {resetNotice}
                </div>
              )}

              <button
                type="submit"
                disabled={busyAction !== null}
                className="w-full min-h-[52px] px-5 rounded-2xl bg-[#FACC15] text-[#111111] font-extrabold text-base flex items-center justify-center gap-2 hover:bg-[#FDE047] active:scale-[0.99] transition-all disabled:opacity-60"
              >
                {busyAction === 'email'
                  ? authMode === 'signin'
                    ? 'Signing in...'
                    : 'Creating account...'
                  : authMode === 'signin'
                    ? 'Sign in with Email'
                    : 'Create Account'}
              </button>
            </form>

            {/* Divider */}
            <div className="flex items-center gap-3 text-sm font-semibold text-[#52525B]">
              <div className="h-px flex-1 bg-black/15" />
              <span>or</span>
              <div className="h-px flex-1 bg-black/15" />
            </div>

            {/* Google Sign-In */}
            <button
              type="button"
              onClick={handleGoogleClick}
              disabled={busyAction !== null || awaitingBrowserAuth}
              className="w-full min-h-[52px] px-5 rounded-2xl bg-[#111111] text-white font-bold text-base flex items-center justify-center gap-3 hover:bg-black/85 active:scale-[0.99] transition-all disabled:opacity-60"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45c-.28 1.48-1.12 2.74-2.38 3.58v2.98h3.85c2.25-2.07 3.57-5.12 3.57-8.59z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.85-2.98c-1.07.72-2.44 1.15-4.08 1.15-3.14 0-5.8-2.12-6.75-4.97H1.27v3.08C3.25 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.25 14.29A7.22 7.22 0 0 1 4.88 12c0-.79.14-1.56.37-2.29V6.63H1.27A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.27 5.37l3.98-3.08z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.25 2.7 1.27 6.63l3.98 3.08c.95-2.85 3.61-4.96 6.75-4.96z"
                />
              </svg>
              <span>
                {busyAction === 'google' || awaitingBrowserAuth
                  ? 'Waiting for Google sign-in...'
                  : 'Continue with Google'}
              </span>
            </button>
            {awaitingBrowserAuth && onCancelSignIn && (
              <button
                type="button"
                onClick={onCancelSignIn}
                className="w-full min-h-[48px] px-4 rounded-xl border border-black/20 text-sm font-bold text-[#111111] hover:bg-black/5"
              >
                Cancel browser sign-in
              </button>
            )}

            <div className="pt-2 border-t border-black/10 flex flex-wrap items-center justify-between gap-2 text-sm text-[#52525B]">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-amber-700" />
                Private per-account data
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setLegalNotice('privacy')}
                  className="min-h-[48px] px-1 underline underline-offset-4 font-semibold text-[#111111]"
                >
                  Privacy
                </button>
                <button
                  type="button"
                  onClick={() => setLegalNotice('terms')}
                  className="min-h-[48px] px-1 underline underline-offset-4 font-semibold text-[#111111]"
                >
                  Terms
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TRANSPARENT PRIVACY / TERMS PENDING OWNER APPROVAL NOTICE (never fabricates legal policy text) */}
      {legalNotice && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-notice-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLegalNotice(null);
          }}
        >
          <div className="w-full max-w-md rounded-3xl bg-white border-2 border-[#111111] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h2
                id="legal-notice-title"
                className="font-display text-xl font-extrabold text-[#111111]"
              >
                {legalNotice === 'privacy'
                  ? 'Privacy Policy (Pending Owner Publication)'
                  : 'Terms of Service (Pending Owner Publication)'}
              </h2>
              <button
                type="button"
                onClick={() => setLegalNotice(null)}
                aria-label="Close document notice"
                className="min-h-[48px] min-w-[48px] -mr-2 -mt-2 rounded-xl flex items-center justify-center text-[#27272A] hover:bg-black/8"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-base text-[#27272A] leading-relaxed">
              The owner-approved{' '}
              {legalNotice === 'privacy' ? 'Privacy Policy' : 'Terms of Service'} has not been
              published in this build yet. Before public launch or app store distribution, the
              PET411 owner must provide and link the finalized legal document.
            </p>
            <button
              type="button"
              onClick={() => setLegalNotice(null)}
              className="w-full min-h-[48px] rounded-2xl bg-[#111111] text-[#FACC15] text-sm font-extrabold hover:bg-black/85"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
