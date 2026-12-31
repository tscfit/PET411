import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Home,
  Lock,
  Pill,
  Plus,
  Scissors,
  Search,
  ShieldCheck,
  Smile,
  Sparkles,
  Stethoscope,
  UserCircle2,
  WifiOff,
  X,
} from 'lucide-react';
import { AdultGateModal, AdultLockedPanel } from './components/AdultGateModal';
import { AppLockScreen } from './components/AppLockScreen';
import { AuthGate } from './components/AuthGate';
import { closeTopmostBottomSheet } from './components/BottomSheet';
import { DemoWorkspace, type DemoSectionFocus } from './components/DemoWorkspace';
import { HomeScreen } from './components/HomeScreen';
import { MobileAuthBridge } from './components/MobileAuthBridge';
import { Pet411Logo } from './components/Pet411Logo';
import type { PetAiSubTab } from './components/PetAiScreen';
import { PetProfileSheet, type PetProfilePrefill } from './components/PetProfileSheet';
import { PetAvatar, SpeciesEmblem } from './components/SpeciesEmblem';
import { WeightLogSheet } from './components/WeightLogSheet';

// Lazy-load secondary screens & sheets so the Today screen paints immediately on mobile
const GroomingScreen = lazy(() =>
  import('./components/GroomingScreen').then((m) => ({ default: m.GroomingScreen })),
);
const FunnyVideosScreen = lazy(() =>
  import('./components/FunnyVideosScreen').then((m) => ({ default: m.FunnyVideosScreen })),
);
const PetAiScreen = lazy(() =>
  import('./components/PetAiScreen').then((m) => ({ default: m.PetAiScreen })),
);
const MedsScreen = lazy(() =>
  import('./components/MedsScreen').then((m) => ({ default: m.MedsScreen })),
);
const VetRecordsScreen = lazy(() =>
  import('./components/VetRecordsScreen').then((m) => ({ default: m.VetRecordsScreen })),
);
const AccountSettingsSheet = lazy(() =>
  import('./components/AccountSettingsSheet').then((m) => ({ default: m.AccountSettingsSheet })),
);
const PaymentCoachSheet = lazy(() =>
  import('./components/PaymentCoachSheet').then((m) => ({ default: m.PaymentCoachSheet })),
);
import { useAndroidBackNavigation } from './hooks/useAndroidBackNavigation';
import { useNetworkStatus } from './hooks/useNetworkStatus';
import { usePet411Data } from './hooks/usePet411Data';
import { usePetAiSubscription } from './hooks/usePetAiSubscription';
import { hasAdultPin } from './lib/adultLock';
import { syncAndroidHomeWidgetForPet } from './lib/androidWidget';
import { isAppLockEnabled } from './lib/appLock';
import { getPetWallpaperStyle } from './lib/petWallpaper';
import {
  POPULAR_PET_CATALOG,
  detectSpeciesFromQuery,
  getSpeciesDisplayName,
  getSpeciesTheme,
} from './lib/speciesThemes';
import { clearDemoState } from './lib/demoData';
import type { AppTab, Pet, PetPhotoIdentification, PetSpecies, WeightUnit } from './types/pet411';

// 5 focused top-level destinations (optimal 48dp+ thumb targets on mobile; Medical groups Medicines & Vet Records)
interface MobileNavItem {
  id: 'home' | 'grooming' | 'funny' | 'ai' | 'medical';
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  adultOnly?: boolean;
}

const PRIMARY_NAV_TABS: MobileNavItem[] = [
  { id: 'home', label: 'Today', mobileLabel: 'Today', icon: Home },
  { id: 'grooming', label: 'Care', mobileLabel: 'Care', icon: Scissors },
  { id: 'funny', label: 'Funny Videos', mobileLabel: 'Funny', icon: Smile },
  { id: 'ai', label: 'Pet AI', mobileLabel: 'Pet AI', icon: Sparkles },
  { id: 'medical', label: 'Medical', mobileLabel: 'Medical', icon: Stethoscope, adultOnly: true },
];

const AUTO_LOCK_MS = 10 * 60 * 1000; // Re-lock Adult Mode after 10 minutes of inactivity

export default function App() {
  const data = usePet411Data();
  const petAiSub = usePetAiSubscription(data.user?.uid ?? null);
  const isOnline = useNetworkStatus();
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [lastMedicalTab, setLastMedicalTab] = useState<'meds' | 'vet'>('meds');
  const [aiSubTab, setAiSubTab] = useState<PetAiSubTab>('chat');
  const [petSheetOpen, setPetSheetOpen] = useState(false);
  const [editingPet, setEditingPet] = useState<Pet | null>(null);
  const [petPrefill, setPetPrefill] = useState<PetProfilePrefill | null>(null);
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  const [paymentCoachOpen, setPaymentCoachOpen] = useState(false);
  const [weightLogOpen, setWeightLogOpen] = useState(false);
  const [exitToastVisible, setExitToastVisible] = useState(false);
  const [appLocked, setAppLocked] = useState(false);
  const [demoSession, setDemoSession] = useState<{
    species: PetSpecies;
    focus: DemoSectionFocus;
  } | null>(null);
  const [externalAuthRequest, setExternalAuthRequest] = useState<{
    mode: 'signin' | 'signup';
    nonce: number;
  } | null>(null);
  const lockedCheckedUidRef = useRef<string | null>(null);
  const backgroundedAtRef = useRef<number | null>(null);

  // Per-tab scroll position memory so navigating back restores exactly where the user was
  const scrollPositionsRef = useRef<Partial<Record<AppTab, number>>>({});

  // Pet Search state (collapsed to a compact 48px icon on mobile to save screen space above the fold)
  const [petSearchQuery, setPetSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Adult Medical Lock state (strictly in-memory so every launch starts safely locked for kids)
  const [adultUnlocked, setAdultUnlocked] = useState(false);
  const [pinConfigured, setPinConfigured] = useState(false);
  const [adultModalOpen, setAdultModalOpen] = useState(false);
  const [adultModalMode, setAdultModalMode] = useState<'unlock' | 'change'>('unlock');
  const [adultModalReason, setAdultModalReason] = useState<string | undefined>(undefined);
  const [pendingTabAfterUnlock, setPendingTabAfterUnlock] = useState<AppTab | null>(null);

  const activeTheme = getSpeciesTheme(data.activePet?.species);
  const activeWallpaper = useMemo(() => getPetWallpaperStyle(data.activePet), [data.activePet]);

  // Close search dropdown when clicking outside
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, []);

  // Refresh PIN status, lock Adult Mode, & engage App Open Lock on launch/user change
  useEffect(() => {
    setAdultUnlocked(false);
    const currentUid = data.user?.uid ?? null;
    setPinConfigured(currentUid ? hasAdultPin(currentUid) : false);
    if (currentUid) {
      // Ensure isolated demo session never leaks into a signed-in user's workspace
      setDemoSession(null);
      clearDemoState();
      if (lockedCheckedUidRef.current !== currentUid) {
        lockedCheckedUidRef.current = currentUid;
        setAppLocked(isAppLockEnabled(currentUid));
      }
    } else {
      lockedCheckedUidRef.current = null;
      setAppLocked(false);
    }
  }, [data.user]);

  // Prevent URL hash or query parameters from bypassing Adult Mode into medical tabs
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const requestedTab = (params.get('tab') || window.location.hash.replace(/^#\/?/, '')).toLowerCase();
    if ((requestedTab === 'meds' || requestedTab === 'vet' || requestedTab === 'medical') && !adultUnlocked) {
      setActiveTab('home');
    }
  }, [adultUnlocked]);

  // Re-lock PET411 automatically when returning from background after >30 seconds
  useEffect(() => {
    const currentUid = data.user?.uid;
    if (!currentUid) return;

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        backgroundedAtRef.current = Date.now();
      } else if (document.visibilityState === 'visible') {
        const bgAt = backgroundedAtRef.current;
        backgroundedAtRef.current = null;
        if (bgAt && Date.now() - bgAt > 30_000 && isAppLockEnabled(currentUid)) {
          setAppLocked(true);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [data.user?.uid]);

  // Automatic inactivity lock so handing the phone back to a child stays safe
  useEffect(() => {
    if (!adultUnlocked) return;
    let timer = window.setTimeout(() => setAdultUnlocked(false), AUTO_LOCK_MS);
    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setAdultUnlocked(false), AUTO_LOCK_MS);
    };
    window.addEventListener('pointerdown', resetTimer, { passive: true });
    window.addEventListener('keydown', resetTimer, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', resetTimer);
      window.removeEventListener('keydown', resetTimer);
    };
  }, [adultUnlocked]);

  // Sync browser/Android status-bar theme-color meta tag
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', activeTheme.themeColorMeta);
    }
  }, [activeTheme.themeColorMeta]);

  const trimmedSearch = petSearchQuery.trim().toLowerCase();

  const matchingSavedPets = useMemo(() => {
    if (!trimmedSearch) return data.pets;
    return data.pets.filter((p) => {
      const spName = getSpeciesDisplayName(p.species, p.customSpecies).toLowerCase();
      return (
        p.name.toLowerCase().includes(trimmedSearch) ||
        p.breed.toLowerCase().includes(trimmedSearch) ||
        spName.includes(trimmedSearch) ||
        p.species.toLowerCase().includes(trimmedSearch)
      );
    });
  }, [data.pets, trimmedSearch]);

  const matchingCatalogPets = useMemo(() => {
    if (!trimmedSearch) return [];
    return POPULAR_PET_CATALOG.filter(
      (item) =>
        item.label.toLowerCase().includes(trimmedSearch) ||
        item.breed.toLowerCase().includes(trimmedSearch) ||
        item.species.toLowerCase().includes(trimmedSearch) ||
        item.keywords.some((k) => k.includes(trimmedSearch) || trimmedSearch.includes(k)),
    ).slice(0, 5);
  }, [trimmedSearch]);

  const themeStyle = {
    '--species-canvas': activeTheme.canvas,
    '--species-surface': activeTheme.surface,
    '--species-surface-subtle': activeTheme.surfaceSubtle,
    '--species-border': activeTheme.border,
    '--species-accent': activeTheme.accent,
    '--species-accent-hover': activeTheme.accentHover,
    '--species-accent-soft': activeTheme.accentSoft,
    '--species-accent-ink': activeTheme.accentInk,
    '--species-secondary': activeTheme.secondary,
    '--species-ink': activeTheme.ink,
    '--species-muted': activeTheme.muted,
  } as React.CSSProperties;

  const requestAdultUnlock = (reason?: string, targetTab?: AppTab) => {
    setAdultModalMode('unlock');
    setAdultModalReason(reason);
    setPendingTabAfterUnlock(targetTab ?? null);
    setAdultModalOpen(true);
  };

  const switchTabPreservingScroll = (nextTab: AppTab) => {
    scrollPositionsRef.current[activeTab] = window.scrollY;
    if (nextTab === 'meds' || nextTab === 'vet') {
      setLastMedicalTab(nextTab);
    }
    setActiveTab(nextTab);
    requestAnimationFrame(() => {
      const savedY = scrollPositionsRef.current[nextTab] ?? 0;
      window.scrollTo({ top: savedY, behavior: 'auto' });
    });
  };

  const handleSelectTab = (tab: AppTab) => {
    switchTabPreservingScroll(tab);
    if ((tab === 'meds' || tab === 'vet') && !adultUnlocked) {
      requestAdultUnlock(
        tab === 'meds'
          ? 'Enter your Adult PIN to view or log pet medicines.'
          : 'Enter your Adult PIN to view vet visits and medical records.',
        tab,
      );
    }
  };

  const handleSelectPrimaryNav = (navId: MobileNavItem['id']) => {
    if (navId === 'medical') {
      handleSelectTab(lastMedicalTab);
      return;
    }
    handleSelectTab(navId);
  };

  const handleManageAdultPin = () => {
    if (pinConfigured && !adultUnlocked) {
      requestAdultUnlock('Unlock Adult Mode first to change your PIN.');
      return;
    }
    setAdultModalMode('change');
    setAdultModalReason(undefined);
    setPendingTabAfterUnlock(null);
    setAdultModalOpen(true);
  };

  const handleLockAdultMode = () => {
    setAdultUnlocked(false);
    if (activeTab === 'meds' || activeTab === 'vet') {
      switchTabPreservingScroll('home');
    }
  };

  // Android Hardware / Gesture Back Coordination:
  // Closes topmost dialog/sheet -> mobile search -> secondary tab -> warns before exiting from Today
  useAndroidBackNavigation({
    onHandleBack: () => {
      if (adultModalOpen) {
        setAdultModalOpen(false);
        return true;
      }
      if (closeTopmostBottomSheet()) {
        return true;
      }
      if (mobileSearchOpen || searchFocused) {
        setMobileSearchOpen(false);
        setSearchFocused(false);
        setPetSearchQuery('');
        return true;
      }
      if (activeTab !== 'home') {
        switchTabPreservingScroll('home');
        return true;
      }
      return false;
    },
    onRequestExitPrompt: () => {
      setExitToastVisible(true);
      window.setTimeout(() => setExitToastVisible(false), 2400);
    },
  });

  // Keep the native Android Home Screen Widget synced with the active pet's cute photo & next care item
  useEffect(() => {
    const pet = data.activePet;
    if (!pet) {
      void syncAndroidHomeWidgetForPet(
        null,
        'Daily feeding, care & reminders',
        'Tap to add your pet and start daily care tracking',
      );
      return;
    }
    const petTasks = data.groomingTasks
      .filter((t) => t.petId === pet.id)
      .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
    const nextTask = petTasks[0];
    const speciesLabel = getSpeciesDisplayName(pet.species, pet.customSpecies);
    const subtitle = pet.breed ? `${speciesLabel} · ${pet.breed}` : speciesLabel;
    const nextCare = nextTask
      ? `Up next: ${nextTask.title} (${nextTask.nextDueDate})`
      : `Tap to open ${pet.name}'s care & feeding schedule`;
    const cloudPhoto =
      (pet.photoLocalId
        ? data.petPhotos.find((p) => p.id === pet.photoLocalId)
        : null) ??
      data.petPhotos.find((p) => p.petId === pet.id && p.kind === 'profile') ??
      data.petPhotos.find((p) => p.petId === pet.id && p.kind === 'album') ??
      null;
    void syncAndroidHomeWidgetForPet(pet, subtitle, nextCare, cloudPhoto?.dataUrl);
  }, [
    data.activePet,
    data.activePet?.photoLocalId,
    data.activePet?.photoUrl,
    data.activePet?.gender,
    data.groomingTasks,
    data.petPhotos,
  ]);

  const openAddPet = (prefill?: PetProfilePrefill) => {
    setEditingPet(null);
    setPetPrefill(prefill ?? null);
    setPetSheetOpen(true);
    setSearchFocused(false);
  };

  const openEditPet = (pet: Pet) => {
    setEditingPet(pet);
    setPetPrefill(null);
    setPetSheetOpen(true);
  };

  const openAiSection = (section: PetAiSubTab) => {
    setAiSubTab(section);
    switchTabPreservingScroll('ai');
  };

  const handleSearchEnter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedSearch) return;
    if (matchingSavedPets.length > 0) {
      void data.selectActivePet(matchingSavedPets[0].id);
      setPetSearchQuery('');
      setSearchFocused(false);
      return;
    }
    if (matchingCatalogPets.length > 0) {
      const top = matchingCatalogPets[0];
      openAddPet({
        species: top.species,
        customSpecies: top.customSpecies,
        breed: top.breed,
      });
      setPetSearchQuery('');
      return;
    }
    const detected = detectSpeciesFromQuery(petSearchQuery);
    openAddPet(detected);
    setPetSearchQuery('');
  };

  const handleApplyPhotoBaseline = async (pet: Pet, id: PetPhotoIdentification) => {
    const baselineNote = `Weight baseline (${id.likelyBreed}): ${id.baselineHealthyWeightMin}–${id.baselineHealthyWeightMax} ${id.baselineWeightUnit}. ${id.bodyConditionSummary}`;
    const mergedNotes = pet.notes
      ? `${pet.notes.replace(/Weight baseline \([^)]*\):[^\n]*/g, '').trim()}\n${baselineNote}`.trim()
      : baselineNote;

    await data.savePet(
      {
        name: pet.name,
        species: id.detectedSpecies,
        customSpecies:
          id.detectedSpecies === 'custom'
            ? id.customSpeciesName || pet.customSpecies
            : '',
        gender: pet.gender ?? 'unspecified',
        breed: id.likelyBreed || pet.breed,
        photoUrl: pet.photoUrl,
        photoLocalId: pet.photoLocalId,
        birthday: pet.birthday,
        microchipId: pet.microchipId,
        weight: pet.weight,
        weightUnit: pet.weightUnit,
        notes: mergedNotes,
      },
      pet.id,
    );
  };

  // Chrome handoff route when the installed Android APK opens ?mobileAuth=1&nonce=...
  const mobileAuthNonce = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    if (params.get('mobileAuth') === '1') {
      const nonce = (params.get('nonce') || params.get('state') || '').trim();
      if (/^[a-f0-9]{16,96}$/i.test(nonce)) return nonce;
    }
    return '';
  }, []);

  if (mobileAuthNonce) {
    return <MobileAuthBridge nonce={mobileAuthNonce} />;
  }

  // Boot spinner while checking Firebase Auth state
  if (!data.authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FEFCE8] text-[#111111]">
        <div className="text-center space-y-3 flex flex-col items-center">
          <Pet411Logo variant="light" size="lg" />
          <p className="text-xs font-medium text-[#52524B]">Loading your pets...</p>
        </div>
      </div>
    );
  }

  const handleUpdateMeasuredWeight = async (weight: number, unit: WeightUnit) => {
    const pet = data.activePet;
    if (!pet) return;
    await data.savePet(
      {
        name: pet.name,
        species: pet.species,
        customSpecies: pet.customSpecies,
        gender: pet.gender ?? 'unspecified',
        breed: pet.breed,
        photoUrl: pet.photoUrl,
        photoLocalId: pet.photoLocalId,
        birthday: pet.birthday,
        microchipId: pet.microchipId,
        weight,
        weightUnit: unit,
        notes: pet.notes,
      },
      pet.id,
    );
  };

  // Unauthenticated gate (Landing + isolated Demo Mode)
  if (!data.user) {
    if (demoSession) {
      return (
        <DemoWorkspace
          initialSpecies={demoSession.species}
          initialFocus={demoSession.focus}
          onExitDemo={() => {
            setDemoSession(null);
          }}
          onOpenSignIn={(mode = 'signin') => {
            setDemoSession(null);
            setExternalAuthRequest({ mode, nonce: Date.now() });
          }}
        />
      );
    }
    return (
      <AuthGate
        onSignIn={data.signInWithGoogle}
        onSignInWithEmail={data.signInWithEmail}
        onSignUpWithEmail={data.signUpWithEmail}
        onResetPassword={data.resetPasswordForEmail}
        onStartDemo={(species, focus = 'tasks') => setDemoSession({ species, focus })}
        externalAuthRequest={externalAuthRequest}
        authError={data.authError}
        awaitingBrowserAuth={data.awaitingBrowserAuth}
        onCancelSignIn={data.cancelMobileSignIn}
      />
    );
  }

  // App Open Lock (Biometrics & 4-digit PIN) gate
  if (appLocked && isAppLockEnabled(data.user.uid)) {
    return (
      <AppLockScreen
        uid={data.user.uid}
        userDisplayName={data.profile?.displayName || data.user.displayName || undefined}
        onUnlocked={() => setAppLocked(false)}
        onSignOut={data.signOutUser}
      />
    );
  }

  return (
    <div
      className="min-h-[100dvh] theme-surface flex flex-col"
      style={{
        ...themeStyle,
        backgroundColor: activeWallpaper.baseColor,
        backgroundImage: activeWallpaper.backgroundImage,
        backgroundSize: activeWallpaper.backgroundSize,
        backgroundPosition: activeWallpaper.backgroundPosition,
        backgroundAttachment: 'fixed',
        color: 'var(--species-ink)',
      }}
    >
      {/* Skip link for screen-reader and keyboard users */}
      <a
        href="#pet411-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-[#FACC15] focus:text-[#111111] focus:font-extrabold focus:text-sm"
      >
        Skip to main content
      </a>

      {/* Sleek Jet Black Sticky Top Bar with Yellow Accent & Custom PET411 Logo */}
      <header className="sticky top-0 z-30 bg-[#111111] border-b-2 border-[#FACC15] pt-safe px-safe">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 lg:h-16 landscape-compact-header flex items-center justify-between gap-4 lg:gap-8">
          {/* Zone 1: Custom Yellow & Black PET411 Logo */}
          <button
            type="button"
            onClick={() => switchTabPreservingScroll('home')}
            aria-label="PET411 Home"
            className="min-h-[44px] inline-flex items-center shrink-0"
          >
            <Pet411Logo variant="dark" size="sm" />
          </button>

          {/* Zone 2: Desktop Single-Line Navigation Links (5 clean destinations) */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-7 text-sm font-semibold">
            {PRIMARY_NAV_TABS.map((tab) => {
              const active =
                tab.id === 'medical'
                  ? activeTab === 'meds' || activeTab === 'vet'
                  : activeTab === tab.id;
              const locked = Boolean(tab.adultOnly && !adultUnlocked);
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => handleSelectPrimaryNav(tab.id)}
                  className={`min-h-[44px] whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors border-b-2 ${
                    active
                      ? 'text-[#FACC15] border-[#FACC15]'
                      : 'border-transparent text-white/75 hover:text-white'
                  }`}
                >
                  {tab.label}
                  {locked && <Lock className="w-3.5 h-3.5 text-[#FACC15]/80" aria-label="Adult only" />}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Adult Medical Lock Toggle + Account */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                adultUnlocked
                  ? handleLockAdultMode()
                  : requestAdultUnlock('Enter your Adult PIN to unlock medical records and medicines.')
              }
              aria-label={adultUnlocked ? 'Lock medical info for kids' : 'Unlock adult medical mode'}
              className={`min-h-[42px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                adultUnlocked
                  ? 'bg-[#FACC15] text-[#111111] hover:bg-[#FDE047]'
                  : 'bg-white/10 text-white border border-white/20 hover:bg-white/15'
              }`}
            >
              {adultUnlocked ? (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Lock Meds</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 text-[#FACC15]" />
                  <span>Adult</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setAccountSheetOpen(true)}
              aria-label="Account and reminder settings"
              className="min-h-[42px] px-3 rounded-xl bg-white/10 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-2 hover:bg-white/15 transition-colors whitespace-nowrap"
            >
              <UserCircle2 className="w-4 h-4 text-[#FACC15]" />
              <span className="hidden sm:inline max-w-[100px] truncate">
                {data.profile?.displayName || data.user.displayName || 'Account'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Offline Connectivity Banner (only displayed when offline) */}
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="bg-amber-950 text-[#FEF08A] border-b border-[#FACC15]/40 px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 text-center"
        >
          <WifiOff className="w-4 h-4 shrink-0 text-[#FACC15]" aria-hidden="true" />
          <span>
            You&apos;re offline — saved pets and care lists still work. Pet AI and videos need internet.
          </span>
        </div>
      )}

      {/* Compact Picture-First Multi-Pet Switcher + Expandable Mobile Pet Search */}
      <div
        className="border-b border-black/12 backdrop-blur-md theme-surface"
        style={{ backgroundColor: activeWallpaper.switcherBarBg }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col md:flex-row md:items-center gap-2.5">
          {/* Interactive Pet Search Box (Always visible on desktop; expands on tap on mobile to save screen space) */}
          <div
            ref={searchBoxRef}
            className={`relative w-full md:w-72 shrink-0 ${mobileSearchOpen ? 'block' : 'hidden md:block'}`}
          >
            <form onSubmit={handleSearchEnter} className="relative">
              <Search className="w-4 h-4 text-[#111111]/60 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={petSearchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setPetSearchQuery(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder="Search pets or breeds..."
                aria-label="Search your pets or find a pet breed to add"
                className="w-full min-h-[48px] pl-10 pr-11 rounded-2xl bg-white border-2 border-[#111111]/15 focus:border-[#111111] text-sm font-medium text-[#111111] placeholder:text-[#52524B] focus:outline-none transition-colors"
              />
              {(petSearchQuery || mobileSearchOpen) && (
                <button
                  type="button"
                  onClick={() => {
                    if (petSearchQuery) {
                      setPetSearchQuery('');
                    } else {
                      setMobileSearchOpen(false);
                      setSearchFocused(false);
                    }
                  }}
                  aria-label={petSearchQuery ? 'Clear pet search' : 'Close pet search'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#52524B] hover:text-[#111111]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </form>

            {/* Search Results Dropdown */}
            {searchFocused && trimmedSearch.length > 0 && (
              <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 bg-white rounded-2xl border-2 border-[#111111] shadow-xl overflow-hidden">
                {matchingSavedPets.length > 0 && (
                  <div className="p-2 border-b border-black/10 space-y-1">
                    <p className="px-2.5 pt-1 text-[11px] font-bold text-[#52524B]">
                      Switch to Your Pet (adapts tiles)
                    </p>
                    {matchingSavedPets.map((pet) => (
                      <button
                        key={pet.id}
                        type="button"
                        onClick={() => {
                          void data.selectActivePet(pet.id);
                          setPetSearchQuery('');
                          setSearchFocused(false);
                        }}
                        className="w-full min-h-[46px] px-2.5 py-1.5 rounded-xl hover:bg-[#FEF9C3] flex items-center gap-2.5 text-left transition-colors"
                      >
                        <PetAvatar pet={pet} size="xs" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-extrabold text-[#111111] truncate">{pet.name}</p>
                          <p className="text-[11px] text-[#52524B] truncate">
                            {getSpeciesDisplayName(pet.species, pet.customSpecies)}
                            {pet.breed ? ` · ${pet.breed}` : ''}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                <div className="p-2 space-y-1">
                  <p className="px-2.5 pt-1 text-[11px] font-bold text-[#52524B]">
                    Add a New Pet Type / Breed
                  </p>
                  {matchingCatalogPets.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        openAddPet({
                          species: item.species,
                          customSpecies: item.customSpecies,
                          breed: item.breed,
                        });
                        setPetSearchQuery('');
                      }}
                      className="w-full min-h-[44px] px-2.5 py-1.5 rounded-xl hover:bg-[#FEF9C3] flex items-center justify-between gap-2 text-left transition-colors"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <span className="w-7 h-7 rounded-lg bg-[#FACC15] text-[#111111] flex items-center justify-center shrink-0">
                          <SpeciesEmblem species={item.species} className="w-4 h-4" />
                        </span>
                        <span className="text-xs font-bold text-[#111111] truncate">{item.label}</span>
                      </span>
                      <span className="text-[11px] font-extrabold text-[#111111] shrink-0">+ Add</span>
                    </button>
                  ))}

                  {matchingCatalogPets.length === 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const detected = detectSpeciesFromQuery(petSearchQuery);
                        openAddPet(detected);
                        setPetSearchQuery('');
                      }}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FACC15] text-[#111111] text-xs font-extrabold flex items-center justify-center gap-1.5 hover:bg-[#FDE047]"
                    >
                      <Plus className="w-4 h-4" />
                      Add &ldquo;{petSearchQuery.trim()}&rdquo; to My Pets
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Picture-First Horizontal Pet Switcher */}
          <div className="flex-1 flex items-center gap-2 overflow-x-auto no-scrollbar">
            {/* Compact 48px Mobile Search Toggle */}
            <button
              type="button"
              onClick={() => {
                setMobileSearchOpen((prev) => {
                  const next = !prev;
                  if (next) {
                    requestAnimationFrame(() => searchInputRef.current?.focus());
                  }
                  return next;
                });
              }}
              aria-label={mobileSearchOpen ? 'Close pet search' : 'Search pets or breeds'}
              aria-expanded={mobileSearchOpen}
              className="md:hidden min-h-[50px] min-w-[50px] rounded-2xl bg-white border-2 border-[#111111]/16 text-[#111111] inline-flex items-center justify-center shrink-0 hover:border-[#111111] transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>

            {matchingSavedPets.map((pet) => {
              const selected = pet.id === data.activePet?.id;
              return (
                <button
                  key={pet.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    void data.selectActivePet(pet.id);
                    if (petSearchQuery) setPetSearchQuery('');
                    setMobileSearchOpen(false);
                  }}
                  className="min-h-[50px] pl-2 pr-3.5 py-1.5 rounded-2xl border-2 inline-flex items-center gap-2.5 shrink-0 transition-all active:scale-[0.98]"
                  style={{
                    backgroundColor: selected ? '#111111' : '#FFFFFF',
                    color: selected ? '#FFFFFF' : '#111111',
                    borderColor: selected ? '#FACC15' : 'rgba(17,17,17,0.16)',
                  }}
                >
                  <PetAvatar
                    pet={pet}
                    size="sm"
                    className={selected ? 'border-2 border-[#FACC15]' : 'border-black/15'}
                  />
                  <div className="text-left leading-tight">
                    <p className="font-display text-sm font-extrabold whitespace-nowrap">{pet.name}</p>
                    <p
                      className={`text-[11px] font-semibold whitespace-nowrap ${
                        selected ? 'text-[#FACC15]' : 'text-[#52524B]'
                      }`}
                    >
                      {getSpeciesDisplayName(pet.species, pet.customSpecies)}
                      {pet.gender === 'girl' ? ' · Girl' : pet.gender === 'boy' ? ' · Boy' : ''}
                    </p>
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => openAddPet()}
              className="min-h-[50px] px-4 rounded-2xl bg-[#FACC15] border-2 border-[#111111] text-xs font-extrabold text-[#111111] inline-flex items-center gap-1.5 shrink-0 hover:bg-[#FDE047] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add Pet
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <main
        id="pet411-main-content"
        className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 px-safe py-5 sm:py-6 pb-28 lg:pb-12"
      >
        {data.loadingData && data.pets.length === 0 ? (
          <div className="py-16 text-center text-sm font-medium text-[#52524B]">
            Syncing your PET411 cloud records...
          </div>
        ) : !data.activePet ? (
          /* First-Time Empty State with 2 Clear Actions */
          <section className="max-w-2xl mx-auto bg-white rounded-3xl p-6 sm:p-8 border-2 border-[#111111]/15 text-center space-y-5 mt-4">
            <div className="w-16 h-16 rounded-3xl mx-auto flex items-center justify-center bg-[#FACC15] text-[#111111] border-2 border-[#111111]">
              <Calendar className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#111111]">
                Welcome to PET411
              </h1>
              <p className="text-sm text-[#52524B] max-w-md mx-auto leading-relaxed">
                Add your first pet—dog, cat, bird, reptile, fish, rabbit, horse, or custom species—or
                load 3 starter pets to see the adaptive tiles and feeding widget right away.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => openAddPet()}
                className="w-full sm:w-auto min-h-[48px] px-6 rounded-2xl bg-[#FACC15] text-[#111111] border-2 border-[#111111] font-extrabold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#FDE047]"
              >
                <Plus className="w-4 h-4" />
                Add Your First Pet
              </button>
              <button
                type="button"
                disabled={data.seedingDemo}
                onClick={() => void data.loadStarterDemoPets()}
                className="w-full sm:w-auto min-h-[48px] px-6 rounded-2xl bg-[#111111] text-white text-sm font-bold hover:bg-[#262626] disabled:opacity-60"
              >
                {data.seedingDemo ? 'Loading Sample Pets...' : 'Load 3 Sample Pets (Dog, Cat & Gecko)'}
              </button>
            </div>
          </section>
        ) : (
          <>
            {activeTab === 'home' && (
              <HomeScreen
                pet={data.activePet}
                petPhotos={data.petPhotos}
                medications={data.medications}
                doseLogs={data.doseLogs}
                groomingTasks={data.groomingTasks}
                vetAppointments={data.vetAppointments}
                vetContacts={data.vetContacts}
                medicalRecords={data.medicalRecords}
                adultUnlocked={adultUnlocked}
                hasAdultPin={pinConfigured}
                onRequestAdultUnlock={requestAdultUnlock}
                onEditPet={() => openEditPet(data.activePet!)}
                onOpenWeightLog={() => setWeightLogOpen(true)}
                onNavigate={handleSelectTab}
                onOpenAiSection={openAiSection}
                onMarkDoseGiven={async (med, slot) => {
                  await data.markDoseGiven(med, slot);
                }}
                onCompleteGrooming={async (task) => {
                  await data.completeGroomingTask(task);
                }}
                onSavePetPhoto={data.savePetPhoto}
                onDeletePetPhoto={data.deletePetPhoto}
              />
            )}

            <Suspense
              fallback={
                <div className="bg-white rounded-3xl p-8 border border-black/10 text-center text-sm font-semibold text-black/65">
                  Loading section…
                </div>
              }
            >
              {activeTab === 'grooming' && (
                <GroomingScreen
                  pet={data.activePet}
                  tasks={data.groomingTasks}
                  logs={data.groomingLogs}
                  onSaveTask={data.saveGroomingTask}
                  onCompleteTask={data.completeGroomingTask}
                  onDeleteTask={data.deleteGroomingTask}
                />
              )}

              {activeTab === 'funny' && <FunnyVideosScreen pet={data.activePet} />}

              {activeTab === 'ai' && (
                <PetAiScreen
                  pet={adultUnlocked ? data.activePet : { ...data.activePet, notes: '' }}
                  medications={adultUnlocked ? data.medications : []}
                  groomingTasks={data.groomingTasks}
                  adultMode={adultUnlocked}
                  initialSubTab={aiSubTab}
                  billing={petAiSub.billing}
                  billingLoading={petAiSub.loading}
                  activatingPayment={petAiSub.activating}
                  checkoutOpened={petAiSub.checkoutOpened}
                  liveRemainingMs={petAiSub.liveRemainingMs}
                  startingCheckout={petAiSub.startingCheckout}
                  checkoutUrl={petAiSub.checkoutUrl}
                  portalUrl={petAiSub.portalUrl}
                  billingError={petAiSub.billingError}
                  billingNotice={petAiSub.billingNotice}
                  onMarkCheckoutOpened={petAiSub.markCheckoutOpened}
                  onConfirmPaymentCompleted={petAiSub.confirmPaymentCompleted}
                  onStartCheckout={petAiSub.startCheckout}
                  onRefreshBilling={petAiSub.refreshStatus}
                  onOpenBillingPortal={petAiSub.openBillingPortal}
                  onOpenPaymentCoach={() => setPaymentCoachOpen(true)}
                  onOpenWeightLog={() => setWeightLogOpen(true)}
                  onApplyPhotoBaseline={(_, id) => handleApplyPhotoBaseline(data.activePet!, id)}
                />
              )}

              {(activeTab === 'meds' || activeTab === 'vet') &&
                (adultUnlocked ? (
                  <div className="space-y-4">
                    {/* Adult Mode Bar + 1-Tap Medicines / Vet & Records Switcher */}
                    <div className="rounded-2xl p-3 bg-[#111111] text-white space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-bold inline-flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 shrink-0 text-[#FACC15]" />
                          Adult Medical Area Unlocked
                        </span>
                        <button
                          type="button"
                          onClick={handleLockAdultMode}
                          className="min-h-[40px] px-3.5 rounded-xl bg-[#FACC15] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          Lock Now
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Medical sections">
                        <button
                          type="button"
                          role="tab"
                          aria-selected={activeTab === 'meds'}
                          onClick={() => switchTabPreservingScroll('meds')}
                          className={`min-h-[46px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors ${
                            activeTab === 'meds'
                              ? 'bg-[#FACC15] text-[#111111]'
                              : 'bg-white/10 text-white/85 hover:bg-white/16'
                          }`}
                        >
                          <Pill className="w-4 h-4" />
                          Medicines
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={activeTab === 'vet'}
                          onClick={() => switchTabPreservingScroll('vet')}
                          className={`min-h-[46px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors ${
                            activeTab === 'vet'
                              ? 'bg-[#FACC15] text-[#111111]'
                              : 'bg-white/10 text-white/85 hover:bg-white/16'
                          }`}
                        >
                          <Stethoscope className="w-4 h-4" />
                          Vet &amp; Records
                        </button>
                      </div>
                    </div>

                    {activeTab === 'meds' ? (
                      <MedsScreen
                        pet={data.activePet}
                        medications={data.medications}
                        doseLogs={data.doseLogs}
                        vetContacts={data.vetContacts}
                        onSaveMedication={data.saveMedication}
                        onDeleteMedication={data.deleteMedication}
                        onMarkDoseGiven={data.markDoseGiven}
                        onDeleteDoseLog={data.deleteDoseLog}
                        onToggleReminder={data.toggleMedicationReminder}
                        onSaveRecord={data.saveMedicalRecord}
                        onSaveAppointment={data.saveVetAppointment}
                        onSaveContact={data.saveVetContact}
                      />
                    ) : (
                      <VetRecordsScreen
                        pet={data.activePet}
                        appointments={data.vetAppointments}
                        contacts={data.vetContacts}
                        records={data.medicalRecords}
                        onSaveMedication={data.saveMedication}
                        onSaveAppointment={data.saveVetAppointment}
                        onUpdateAppointmentStatus={data.updateAppointmentStatus}
                        onDeleteAppointment={data.deleteVetAppointment}
                        onSaveContact={data.saveVetContact}
                        onDeleteContact={data.deleteVetContact}
                        onSaveRecord={data.saveMedicalRecord}
                        onDeleteRecord={data.deleteMedicalRecord}
                      />
                    )}
                  </div>
                ) : (
                  <AdultLockedPanel
                    areaName={
                      activeTab === 'meds'
                        ? 'Medicines Are Adult-Only'
                        : 'Vet & Medical Vault Is Adult-Only'
                    }
                    description={
                      activeTab === 'meds'
                        ? `Prescriptions, dosages, and medicine schedules for ${data.activePet.name} can only be opened with the Adult PIN.`
                        : `Vaccination records, lab results, medical PDFs, and vet appointments for ${data.activePet.name} can only be opened with the Adult PIN.`
                    }
                    hasPin={pinConfigured}
                    onUnlockClick={() =>
                      requestAdultUnlock(
                        activeTab === 'meds'
                          ? 'Enter your Adult PIN to view or log pet medicines.'
                          : 'Enter your Adult PIN to view vet visits and medical records.',
                        activeTab,
                      )
                    }
                    onBackHome={() => switchTabPreservingScroll('home')}
                  />
                ))}
            </Suspense>
          </>
        )}
      </main>

      {/* Android Back Exit Confirmation Toast */}
      {exitToastVisible && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-[#111111] text-white border-2 border-[#FACC15] text-xs font-bold shadow-xl whitespace-nowrap"
        >
          Press Back again to exit PET411
        </div>
      )}

      {/* Sleek 5-Tab Jet Black Mobile Fixed Bottom Tab Bar (Generous 48dp+ Touch Hitboxes) */}
      <nav
        aria-label="Primary mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#111111] border-t-2 border-[#FACC15] pb-safe px-safe"
      >
        <div className="grid grid-cols-5 items-center h-16 landscape-compact-nav">
          {PRIMARY_NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const active =
              tab.id === 'medical'
                ? activeTab === 'meds' || activeTab === 'vet'
                : activeTab === tab.id;
            const locked = Boolean(tab.adultOnly && !adultUnlocked);
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                aria-label={locked ? `${tab.label} (Adult PIN required)` : tab.label}
                onClick={() => handleSelectPrimaryNav(tab.id)}
                className="min-h-[52px] landscape-compact-nav-btn flex flex-col items-center justify-center gap-0.5 transition-colors relative"
                style={{
                  color: active ? '#FACC15' : 'rgba(255,255,255,0.74)',
                }}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-3 h-[3px] rounded-b-full bg-[#FACC15]"
                  />
                )}
                <span className="relative inline-flex items-center justify-center">
                  <Icon className="w-[22px] h-[22px]" />
                  {locked && (
                    <Lock
                      className="w-3 h-3 absolute -top-1 -right-2 bg-[#111111] text-[#FACC15] rounded-full p-[1px]"
                      aria-hidden="true"
                    />
                  )}
                </span>
                <span className="text-[11px] font-bold tracking-tight whitespace-nowrap">
                  {tab.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Adult PIN Modal */}
      <AdultGateModal
        open={adultModalOpen}
        uid={data.user.uid}
        hasPin={pinConfigured}
        mode={adultModalMode}
        reasonLabel={adultModalReason}
        onClose={() => setAdultModalOpen(false)}
        onUnlocked={() => {
          setAdultUnlocked(true);
          if (pendingTabAfterUnlock) {
            setActiveTab(pendingTabAfterUnlock);
            setPendingTabAfterUnlock(null);
          }
        }}
        onPinUpdated={() => {
          setPinConfigured(data.user ? hasAdultPin(data.user.uid) : false);
        }}
      />

      {/* Sheets */}
      <PetProfileSheet
        open={petSheetOpen}
        onClose={() => setPetSheetOpen(false)}
        editingPet={editingPet}
        prefill={petPrefill}
        adultUnlocked={adultUnlocked}
        onSave={data.savePet}
        onDelete={data.deletePet}
      />

      {data.activePet && (
        <WeightLogSheet
          open={weightLogOpen}
          onClose={() => setWeightLogOpen(false)}
          pet={data.activePet}
          scopeId={data.user.uid}
          onUpdatePetWeight={handleUpdateMeasuredWeight}
        />
      )}

      <Suspense fallback={null}>
        {accountSheetOpen && (
          <AccountSettingsSheet
            open={accountSheetOpen}
            onClose={() => setAccountSheetOpen(false)}
            uid={data.user.uid}
            profile={data.profile}
            activePet={data.activePet}
            billing={petAiSub.billing}
            adultUnlocked={adultUnlocked}
            hasAdultPin={pinConfigured}
            onOpenPaymentCoach={() => setPaymentCoachOpen(true)}
            onManageAdultPin={handleManageAdultPin}
            onLockAdultMode={handleLockAdultMode}
            onLockAppNow={() => setAppLocked(true)}
            onUpdateProfile={data.updateUserProfile}
            onSignOut={data.signOutUser}
          />
        )}

        {paymentCoachOpen && (
          <PaymentCoachSheet
            open={paymentCoachOpen}
            onClose={() => setPaymentCoachOpen(false)}
            userEmail={data.user.email || ''}
            billing={petAiSub.billing}
            liveRemainingMs={petAiSub.liveRemainingMs}
            loading={petAiSub.loading}
            activatingPayment={petAiSub.activating}
            startingCheckout={petAiSub.startingCheckout}
            checkoutUrl={petAiSub.checkoutUrl}
            portalUrl={petAiSub.portalUrl}
            billingError={petAiSub.billingError}
            billingNotice={petAiSub.billingNotice}
            onMarkCheckoutOpened={petAiSub.markCheckoutOpened}
            onConfirmPaymentCompleted={petAiSub.confirmPaymentCompleted}
            onStartCheckout={petAiSub.startCheckout}
            onRefreshStatus={petAiSub.refreshStatus}
            onOpenPortal={petAiSub.openBillingPortal}
          />
        )}
      </Suspense>
    </div>
  );
}
