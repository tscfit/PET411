import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { SPECIES_THEMES, getAdaptiveQuickTiles, type SpeciesTheme } from '../lib/speciesThemes';
import type { PetSpecies } from '../types/pet411';
import { Pet411Logo } from './Pet411Logo';
import { SpeciesEmblem } from './SpeciesEmblem';

interface AuthGateProps {
  onSignIn: () => Promise<void>;
  authError: string | null;
  awaitingBrowserAuth?: boolean;
  onCancelSignIn?: () => void;
}

const PREVIEW_SPECIES: PetSpecies[] = ['dog', 'cat', 'bird', 'reptile', 'rabbit', 'fish', 'horse'];

export function AuthGate({
  onSignIn,
  authError,
  awaitingBrowserAuth = false,
  onCancelSignIn,
}: AuthGateProps) {
  const [previewSpecies, setPreviewSpecies] = useState<PetSpecies>('dog');
  const [signingIn, setSigningIn] = useState(false);

  const theme: SpeciesTheme = SPECIES_THEMES[previewSpecies];
  const previewTiles = getAdaptiveQuickTiles(previewSpecies);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await onSignIn();
    } finally {
      setSigningIn(false);
    }
  };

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
            onClick={handleSignIn}
            disabled={signingIn}
            className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-extrabold bg-[#FACC15] text-[#111111] hover:bg-[#FDE047] whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
          >
            {signingIn || awaitingBrowserAuth ? 'Signing in...' : 'Sign In'}
          </button>
        </div>
      </header>

      {/* Main Split Hero */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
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

          {/* Primary Sign-In CTA */}
          <div className="pt-2 space-y-3 max-w-md">
            <button
              type="button"
              onClick={handleSignIn}
              disabled={signingIn}
              className="w-full min-h-[54px] px-6 py-3.5 rounded-2xl bg-[#FACC15] text-[#111111] border-2 border-[#111111] font-extrabold text-base flex items-center justify-center gap-3 hover:bg-[#FDE047] transition-all active:scale-[0.99] disabled:opacity-60"
            >
              <span>
                {signingIn
                  ? 'Opening Google sign-in...'
                  : awaitingBrowserAuth
                    ? 'Open Google Sign-In Again'
                    : 'Continue with Google'}
              </span>
              <ArrowRight className="w-5 h-5" />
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
            {authError && (
              <p className="text-xs text-red-700 font-semibold" role="alert">
                {authError}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#52524B]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#111111]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Cloud synced across devices
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[#111111]">
                <ShieldCheck className="w-3.5 h-3.5" />
                Adult-only medical PIN lock
              </span>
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
