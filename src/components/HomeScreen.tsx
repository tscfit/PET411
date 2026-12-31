import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Droplets,
  Edit3,
  Feather,
  Footprints,
  Heart,
  Leaf,
  Lock,
  MessageCircle,
  Phone,
  Pill,
  Plus,
  Scale,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Sun,
  Utensils,
  Video,
} from 'lucide-react';
import {
  daysUntil,
  formatAgeFromBirthday,
  formatCountdownLabel,
  formatShortDate,
  formatTime12h,
  getTodayIso,
} from '../lib/dateUtils';
import type { NativePickedPhoto } from '../lib/nativePhotoPicker';
import {
  getAdaptiveQuickTiles,
  getSpeciesDisplayName,
  getSpeciesTheme,
  type AdaptiveTileIcon,
} from '../lib/speciesThemes';
import type {
  AppTab,
  DoseLog,
  GroomingTask,
  MedicalRecord,
  Medication,
  Pet,
  PetPhoto,
  PetPhotoKind,
  VetAppointment,
  VetContact,
} from '../types/pet411';
import { PetFeedPhotoWidget } from './PetFeedPhotoWidget';
import { PetAvatar } from './SpeciesEmblem';

interface HomeScreenProps {
  pet: Pet;
  petPhotos: PetPhoto[];
  medications: Medication[];
  doseLogs: DoseLog[];
  groomingTasks: GroomingTask[];
  vetAppointments: VetAppointment[];
  vetContacts: VetContact[];
  medicalRecords: MedicalRecord[];
  adultUnlocked: boolean;
  hasAdultPin: boolean;
  onRequestAdultUnlock: (reason?: string, targetTab?: AppTab) => void;
  onEditPet: () => void;
  onOpenWeightLog: () => void;
  onNavigate: (tab: AppTab) => void;
  onOpenAiSection: (section: 'plan' | 'photo' | 'videos' | 'chat') => void;
  onMarkDoseGiven: (med: Medication, slot: string) => Promise<void>;
  onCompleteGrooming: (task: GroomingTask) => Promise<void>;
  onSavePetPhoto: (
    petId: string,
    kind: PetPhotoKind,
    file: File | Blob | NativePickedPhoto,
    caption?: string,
  ) => Promise<{ id: string; originalBytes: number; sizeBytes: number }>;
  onDeletePetPhoto: (photoId: string) => Promise<void>;
}

interface DailyTodoItem {
  key: string;
  kind: 'med' | 'groom';
  title: string;
  subtitle: string;
  done: boolean;
  urgent: boolean;
  onComplete: () => Promise<void>;
}

function TileIcon({ icon, className = 'w-5 h-5' }: { icon: AdaptiveTileIcon; className?: string }) {
  switch (icon) {
    case 'footprints':
      return <Footprints className={className} />;
    case 'camera':
      return <Camera className={className} />;
    case 'scale':
      return <Scale className={className} />;
    case 'video':
      return <Video className={className} />;
    case 'chat':
      return <MessageCircle className={className} />;
    case 'sun':
      return <Sun className={className} />;
    case 'droplets':
      return <Droplets className={className} />;
    case 'feather':
      return <Feather className={className} />;
    case 'leaf':
      return <Leaf className={className} />;
    case 'heart':
      return <Heart className={className} />;
    default:
      return <Utensils className={className} />;
  }
}

export function HomeScreen({
  pet,
  petPhotos,
  medications,
  doseLogs,
  groomingTasks,
  vetAppointments,
  vetContacts,
  medicalRecords,
  adultUnlocked,
  hasAdultPin,
  onRequestAdultUnlock,
  onEditPet,
  onOpenWeightLog,
  onNavigate,
  onOpenAiSection,
  onMarkDoseGiven,
  onCompleteGrooming,
  onSavePetPhoto,
  onDeletePetPhoto,
}: HomeScreenProps) {
  const [copiedChip, setCopiedChip] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState('');

  const theme = getSpeciesTheme(pet.species);
  const todayIso = getTodayIso();
  const speciesLabel = getSpeciesDisplayName(pet.species, pet.customSpecies);

  // Tiles automatically adapt their labels, icons & focus to the selected pet's species & breed!
  const adaptiveTiles = useMemo(
    () => getAdaptiveQuickTiles(pet.species, pet.customSpecies, pet.breed),
    [pet.species, pet.customSpecies, pet.breed],
  );

  const petMeds = useMemo(
    () => medications.filter((m) => m.petId === pet.id && m.active),
    [medications, pet.id],
  );

  const todayLogs = useMemo(
    () => doseLogs.filter((l) => l.petId === pet.id && l.givenDate === todayIso),
    [doseLogs, pet.id, todayIso],
  );

  const petGrooming = useMemo(
    () =>
      groomingTasks
        .filter((t) => t.petId === pet.id)
        .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate)),
    [groomingTasks, pet.id],
  );

  // Unified "Today's Care List":
  // In Kid-Safe Mode (adultUnlocked === false), ONLY grooming/daily care tasks are shown.
  // Medications and medical dosages are strictly hidden until Adult Mode is unlocked.
  const todayChecklist = useMemo<DailyTodoItem[]>(() => {
    const items: DailyTodoItem[] = [];

    if (adultUnlocked) {
      for (const med of petMeds) {
        const slots = med.doseTimes.length > 0 ? med.doseTimes : ['as_needed'];
        for (const slot of slots) {
          const given =
            slot !== 'as_needed' &&
            todayLogs.some((l) => l.medicationId === med.id && l.scheduledSlot === slot);
          const key = `med_${med.id}_${slot}`;
          items.push({
            key,
            kind: 'med',
            title: `Give ${med.name}`,
            subtitle: `${med.dosage} · ${slot === 'as_needed' ? 'When needed' : formatTime12h(slot)}`,
            done: given,
            urgent: !given && slot !== 'as_needed',
            onComplete: async () => {
              if (busyKey) return;
              setBusyKey(key);
              try {
                await onMarkDoseGiven(med, slot);
              } catch (err) {
                setActionToast(
                  err instanceof Error
                    ? err.message
                    : 'Could not save dose right now. Check connection and try again.',
                );
              } finally {
                setBusyKey(null);
              }
            },
          });
        }
      }
    }

    for (const task of petGrooming) {
      const diff = daysUntil(task.nextDueDate);
      const doneToday = task.lastCompletedDate === todayIso;
      if (diff <= 1 || doneToday) {
        const countdown = formatCountdownLabel(diff);
        const key = `groom_${task.id}`;
        items.push({
          key,
          kind: 'groom',
          title: task.title,
          subtitle: doneToday ? 'Finished today' : countdown.label,
          done: doneToday,
          urgent: !doneToday && diff <= 0,
          onComplete: async () => {
            if (busyKey) return;
            setBusyKey(key);
            try {
              await onCompleteGrooming(task);
            } catch (err) {
              setActionToast(
                err instanceof Error
                  ? err.message
                  : 'Could not save task right now. Check connection and try again.',
              );
            } finally {
              setBusyKey(null);
            }
          },
        });
      }
    }

    return items.sort((a, b) => Number(a.done) - Number(b.done));
  }, [adultUnlocked, petMeds, todayLogs, petGrooming, todayIso, onMarkDoseGiven, onCompleteGrooming, busyKey]);

  const totalToday = todayChecklist.length;
  const doneTodayCount = todayChecklist.filter((i) => i.done).length;
  const progressPct = totalToday === 0 ? 100 : Math.round((doneTodayCount / totalToday) * 100);
  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - progressPct / 100);

  const nextAppt = useMemo(() => {
    return (
      vetAppointments
        .filter((a) => a.petId === pet.id && a.status === 'upcoming')
        .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0] ?? null
    );
  }, [vetAppointments, pet.id]);

  const emergencyContact = useMemo(
    () => vetContacts.find((c) => c.isEmergency) ?? vetContacts[0] ?? null,
    [vetContacts],
  );

  const petRecordCount = useMemo(
    () => medicalRecords.filter((r) => r.petId === pet.id).length,
    [medicalRecords, pet.id],
  );

  const nextDueItem = useMemo(
    () => todayChecklist.find((item) => !item.done) ?? null,
    [todayChecklist],
  );

  const handleCompleteWithFeedback = async (item: DailyTodoItem) => {
    if (busyKey) return;
    setBusyKey(item.key);
    try {
      await item.onComplete();
      setActionToast(`Marked "${item.title}" done for ${pet.name}.`);
      window.setTimeout(() => setActionToast(''), 2600);
    } catch {
      setActionToast('Could not save right now. Check your connection and try again.');
      window.setTimeout(() => setActionToast(''), 3200);
    } finally {
      setBusyKey(null);
    }
  };

  const handleCopyChip = async () => {
    if (!pet.microchipId) return;
    try {
      await navigator.clipboard.writeText(pet.microchipId);
      setCopiedChip(true);
      setActionToast(`Copied ${pet.name}’s ID number.`);
      window.setTimeout(() => {
        setCopiedChip(false);
        setActionToast('');
      }, 2000);
    } catch {
      setActionToast('Unable to copy ID automatically on this browser.');
      window.setTimeout(() => setActionToast(''), 2400);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. HERO PET PASSPORT CARD + YELLOW & BLACK DAILY CARE RING */}
      <section
        className="bg-white rounded-3xl p-5 sm:p-6 border-2 theme-surface"
        style={{ borderColor: 'rgba(17, 17, 17, 0.14)' }}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          {/* Left: Big Portrait & Friendly Identity */}
          <div className="flex items-center gap-4 min-w-0">
            <PetAvatar pet={pet} size="xl" className="border-2 border-[#111111]/15" />
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-bold text-[#111111]">
                {speciesLabel}
                {pet.gender === 'girl' ? ' · Girl' : pet.gender === 'boy' ? ' · Boy' : ''} · {theme.habitatLabel}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111111] truncate">
                {pet.name}
              </h1>
              <p className="text-sm text-[#52524B] truncate">
                {pet.breed || `${speciesLabel} friend`}
              </p>
            </div>
          </div>

          {/* Right: Bold Black & Yellow Daily Care Ring + Edit Button */}
          <div className="flex items-center justify-between md:justify-end gap-3.5">
            <div className="flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-[#111111] text-white">
              <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
                <svg className="w-14 h-14 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                  <circle
                    cx="32"
                    cy="32"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.18)"
                    strokeWidth="6"
                  />
                  <circle
                    cx="32"
                    cy="32"
                    r={ringRadius}
                    fill="none"
                    stroke="#FACC15"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringDashOffset}
                  />
                </svg>
                <span className="absolute font-mono-num text-xs font-extrabold text-[#FACC15]">
                  {totalToday === 0 ? '100%' : `${doneTodayCount}/${totalToday}`}
                </span>
              </div>
              <div className="leading-tight">
                <p className="font-display text-sm font-bold text-white">
                  {totalToday === 0
                    ? 'All Caught Up'
                    : doneTodayCount === totalToday
                      ? 'Great Job Today'
                      : `${totalToday - doneTodayCount} Left Today`}
                </p>
                <p className="text-xs text-[#FACC15] font-medium mt-0.5">
                  {adultUnlocked ? 'Daily care score' : 'Daily helper score'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onEditPet}
              className="min-h-[48px] px-4 rounded-2xl border-2 border-[#111111]/15 text-sm font-bold text-[#111111] inline-flex items-center gap-2 hover:bg-[#FEF9C3] shrink-0 whitespace-nowrap transition-colors"
            >
              <Edit3 className="w-4 h-4" />
              Edit
            </button>
          </div>
        </div>

        {/* Dominant Primary "What To Do Next" Action Bar (immediately reachable above the fold) */}
        <div className="mt-4 pt-4 border-t border-black/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {nextDueItem ? (
            <>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#52524B]">Up next for {pet.name}</p>
                <p className="font-display text-sm sm:text-base font-extrabold text-[#111111] truncate">
                  {nextDueItem.title}
                </p>
                <p className="text-xs text-[#52524B] truncate">{nextDueItem.subtitle}</p>
              </div>
              <button
                type="button"
                disabled={busyKey === nextDueItem.key}
                onClick={() => void handleCompleteWithFeedback(nextDueItem)}
                className="w-full sm:w-auto min-h-[50px] px-5 rounded-2xl bg-[#FACC15] text-[#111111] border-2 border-[#111111] text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:bg-[#FDE047] active:scale-[0.98] transition-all shrink-0 disabled:opacity-60"
              >
                <Check className="w-4 h-4 shrink-0" />
                {busyKey === nextDueItem.key ? 'Saving...' : 'Mark Done Now'}
              </button>
            </>
          ) : petGrooming.length === 0 ? (
            <>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#52524B]">Get started with {pet.name}</p>
                <p className="font-display text-sm font-extrabold text-[#111111]">
                  Add a daily or weekly {speciesLabel.toLowerCase()} care routine
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('grooming')}
                className="w-full sm:w-auto min-h-[50px] px-5 rounded-2xl bg-[#FACC15] text-[#111111] border-2 border-[#111111] text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:bg-[#FDE047] active:scale-[0.98] transition-all shrink-0"
              >
                <Plus className="w-4 h-4 shrink-0" />
                Add Care Routine
              </button>
            </>
          ) : (
            <>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#52524B]">All caught up for {pet.name}</p>
                <p className="font-display text-sm font-extrabold text-[#111111]">
                  Ask Pet AI by voice or photo anytime
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenAiSection('chat')}
                className="w-full sm:w-auto min-h-[50px] px-5 rounded-2xl bg-[#FACC15] text-[#111111] border-2 border-[#111111] text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:bg-[#FDE047] active:scale-[0.98] transition-all shrink-0"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                Ask Pet AI
              </button>
            </>
          )}
        </div>

        {actionToast && (
          <div
            role="status"
            aria-live="polite"
            className="mt-3 rounded-xl bg-[#111111] text-[#FACC15] px-3.5 py-2 text-xs font-bold flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionToast}</span>
          </div>
        )}

        {/* Easy-to-Read 4-Block Pet Info Strip (All interactive controls >= 44px touch height) */}
        <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4 pt-4 border-t border-black/10">
          <div className="p-3.5 rounded-2xl bg-[#FEF9C3]/75">
            <dt className="text-xs font-medium text-[#52524B]">Age</dt>
            <dd className="font-display text-base font-extrabold text-[#111111] mt-0.5 tabular-nums">
              {formatAgeFromBirthday(pet.birthday)}
            </dd>
            {pet.birthday && (
              <p className="text-xs text-[#52524B] mt-0.5 tabular-nums">
                Born {formatShortDate(pet.birthday)}
              </p>
            )}
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FEF9C3]/75 flex flex-col justify-between">
            <div>
              <dt className="text-sm font-medium text-[#52524B]">Measured Weight</dt>
              <dd className="font-mono-num text-base font-extrabold text-[#111111] mt-0.5">
                {pet.weight > 0 ? `${pet.weight} ${pet.weightUnit}` : 'Not recorded'}
              </dd>
            </div>
            <button
              type="button"
              onClick={onOpenWeightLog}
              className="min-h-[48px] -mx-1 px-1 text-left text-sm font-bold underline text-[#111111] inline-flex items-center"
            >
              Open Weight Log
            </button>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FEF9C3]/75 flex flex-col justify-between">
            <div>
              <dt className="text-xs font-medium text-[#52524B]">ID / Microchip</dt>
              <dd className="font-mono-num text-sm font-extrabold text-[#111111] mt-1 truncate">
                {pet.microchipId || 'None saved'}
              </dd>
            </div>
            {pet.microchipId && (
              <button
                type="button"
                onClick={handleCopyChip}
                className="min-h-[44px] -mx-1 px-1 text-xs font-bold inline-flex items-center gap-1.5 text-[#111111]"
              >
                {copiedChip ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedChip ? 'Copied!' : 'Copy ID'}
              </button>
            )}
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FEF9C3]/75 flex flex-col justify-between">
            <div>
              <dt className="text-xs font-medium text-[#52524B]">Medical Vault</dt>
              {adultUnlocked ? (
                <dd className="font-display text-base font-extrabold text-[#111111] mt-0.5 tabular-nums">
                  {petRecordCount} {petRecordCount === 1 ? 'record' : 'records'}
                </dd>
              ) : (
                <dd className="font-display text-sm font-extrabold text-[#111111] mt-1 inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#111111]" />
                  Adults Only
                </dd>
              )}
            </div>
            {adultUnlocked ? (
              <button
                type="button"
                onClick={() => onNavigate('vet')}
                className="min-h-[44px] -mx-1 px-1 text-left text-xs font-bold underline text-[#111111] inline-flex items-center"
              >
                Open folder
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  onRequestAdultUnlock('Unlock with your Adult PIN to view vet records.', 'vet')
                }
                className="min-h-[44px] -mx-1 px-1 text-left text-xs font-bold underline text-[#111111] inline-flex items-center"
              >
                {hasAdultPin ? 'Unlock with PIN' : 'Set Adult PIN'}
              </button>
            )}
          </div>
        </dl>

        {adultUnlocked && pet.notes && (
          <p className="mt-4 text-sm text-[#52524B] leading-relaxed whitespace-pre-line">
            <span className="font-bold text-[#111111]">Medical &amp; Care Notes: </span>
            {pet.notes}
          </p>
        )}
      </section>

      {/* 1B. RANDOM PET PICTURES + LIVE FEED TIMES & MEDICATION SCHEDULE WIDGET */}
      <PetFeedPhotoWidget
        pet={pet}
        petPhotos={petPhotos}
        medications={medications}
        doseLogs={doseLogs}
        adultUnlocked={adultUnlocked}
        onMarkDoseGiven={onMarkDoseGiven}
        onSavePetPhoto={onSavePetPhoto}
        onDeletePetPhoto={onDeletePetPhoto}
        onRequestAdultUnlock={() =>
          onRequestAdultUnlock('Enter your Adult PIN to view or log pet medicines.', 'meds')
        }
        onOpenMeds={() => onNavigate('meds')}
      />

      {/* 2. AUTO-ADAPTIVE SPECIES QUICK-HELPER TILES (Automatically tailored to this pet!) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold text-[#111111]">
            {speciesLabel} Helpers for {pet.name}
          </h2>
          <span className="text-sm font-medium text-[#52524B]">
            Adapted for {pet.breed || speciesLabel}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {adaptiveTiles.map((tile) => (
            <button
              key={tile.section}
              type="button"
              onClick={() => {
                if (tile.section === 'weight') {
                  onOpenWeightLog();
                } else {
                  onOpenAiSection(tile.section);
                }
              }}
              className="text-left p-4 rounded-3xl bg-white border-2 border-[#111111]/12 hover:border-[#111111] transition-all min-h-[116px] flex flex-col justify-between gap-2.5 active:scale-[0.98]"
            >
              <div className="w-11 h-11 rounded-2xl bg-[#FACC15] text-[#111111] border border-[#111111]/15 flex items-center justify-center shrink-0">
                <TileIcon icon={tile.icon} className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-base font-extrabold text-[#111111] leading-snug">
                  {tile.title}
                </p>
                <p className="text-sm text-[#3F3F46] mt-0.5 leading-snug">{tile.subtitle}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 3. MAIN SPLIT: UNIFIED TODAY'S CARE CHECKLIST + ADULT-LOCKED MEDICAL & EMERGENCY AREA */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Kid-Simple Today's Care List */}
        <section className="lg:col-span-7 bg-white rounded-3xl p-5 sm:p-6 border-2 border-[#111111]/12 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-extrabold text-[#111111]">
                Today’s Care List
              </h2>
              <p className="text-xs text-[#52524B]">
                Tap Done when you finish a task for {pet.name}
              </p>
            </div>
            <div className="flex items-center gap-1">
              {adultUnlocked && (
                <button
                  type="button"
                  onClick={() => onNavigate('meds')}
                  className="min-h-[44px] px-3 rounded-xl text-xs font-bold text-[#111111] hover:bg-[#FEF9C3]"
                >
                  + Med
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('grooming')}
                className="min-h-[44px] px-3 rounded-xl text-xs font-bold text-[#111111] hover:bg-[#FEF9C3]"
              >
                + Care
              </button>
            </div>
          </div>

          {todayChecklist.length === 0 ? (
            <div className="rounded-2xl p-6 text-center space-y-3 bg-[#FEF9C3]/75">
              <CheckCircle2 className="w-8 h-8 mx-auto text-[#111111]" />
              <div className="space-y-1">
                <p className="font-display text-base font-extrabold text-[#111111]">
                  Nothing left due right now!
                </p>
                <p className="text-xs text-[#52524B] max-w-sm mx-auto">
                  Add a {speciesLabel.toLowerCase()} grooming or habitat routine so {pet.name}’s
                  checklist pops up here automatically.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('grooming')}
                  className="min-h-[46px] px-5 rounded-2xl text-xs font-extrabold bg-[#FACC15] text-[#111111] border-2 border-[#111111] inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  Add {speciesLabel} Care
                </button>
                {adultUnlocked && (
                  <button
                    type="button"
                    onClick={() => onNavigate('meds')}
                    className="min-h-[46px] px-4 rounded-2xl bg-[#111111] text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    Add Medicine
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="divide-y divide-black/10">
              {todayChecklist.map((item) => (
                <div
                  key={item.key}
                  className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-2xl shrink-0 flex items-center justify-center ${
                        item.done
                          ? 'bg-[#111111] text-[#FACC15]'
                          : 'bg-[#FEF9C3] text-[#111111]'
                      }`}
                    >
                      {item.kind === 'med' ? (
                        <Pill className="w-5 h-5" />
                      ) : (
                        <Scissors className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p
                        className={`font-display text-sm sm:text-base font-bold truncate ${
                          item.done ? 'line-through text-[#52524B]' : 'text-[#111111]'
                        }`}
                      >
                        {item.title}
                      </p>
                      <p
                        className={`text-xs mt-0.5 tabular-nums ${
                          item.urgent && !item.done
                            ? 'font-bold text-amber-800'
                            : 'text-[#52524B]'
                        }`}
                      >
                        {item.subtitle}
                      </p>
                    </div>
                  </div>

                  {item.done ? (
                    <span className="min-h-[46px] px-4 rounded-2xl text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 bg-[#111111] text-[#FACC15]">
                      <Check className="w-4 h-4" />
                      Done
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyKey === item.key}
                      onClick={() => void handleCompleteWithFeedback(item)}
                      className="min-h-[48px] px-5 rounded-2xl text-sm font-extrabold bg-[#FACC15] text-[#111111] border-2 border-[#111111] hover:bg-[#FDE047] shrink-0 whitespace-nowrap active:scale-[0.97] transition-all disabled:opacity-60"
                    >
                      {busyKey === item.key ? 'Saving...' : 'Done!'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Non-revealing Adult-Only notice for Medicines when locked */}
          {!adultUnlocked && (
            <div className="rounded-2xl p-3.5 flex items-center justify-between gap-3 bg-[#111111] text-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <Lock className="w-4 h-4 shrink-0 text-[#FACC15]" />
                <p className="text-xs text-white/90">
                  Medicines &amp; dosages are locked in Kid-Safe Mode.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onRequestAdultUnlock('Enter your Adult PIN to access medicines and dosages.', 'meds')
                }
                className="min-h-[40px] px-3.5 rounded-xl bg-[#FACC15] text-[#111111] text-xs font-extrabold whitespace-nowrap shrink-0 hover:bg-[#FDE047]"
              >
                Adult Unlock
              </button>
            </div>
          )}
        </section>

        {/* Right: Adult-Only Medical Area + Emergency Vet Help */}
        <div className="lg:col-span-5 space-y-5">
          {adultUnlocked ? (
            <section className="bg-white rounded-3xl p-5 border-2 border-[#111111]/12 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-base font-extrabold text-[#111111] flex items-center gap-2">
                  <Stethoscope className="w-4 h-4 text-[#111111]" />
                  Next Vet Visit
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('vet')}
                  className="min-h-[44px] px-2 text-xs font-bold inline-flex items-center gap-1 text-[#111111]"
                >
                  All Visits
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {nextAppt ? (
                <div className="rounded-2xl p-4 space-y-1.5 bg-[#FEF9C3]/80">
                  <p className="text-xs font-bold tabular-nums inline-flex items-center gap-1.5 text-[#111111]">
                    <Calendar className="w-4 h-4" />
                    {formatShortDate(nextAppt.date)}
                    {nextAppt.time ? ` · ${formatTime12h(nextAppt.time)}` : ''}
                  </p>
                  <p className="font-display text-base font-extrabold text-[#111111]">
                    {nextAppt.title}
                  </p>
                  <p className="text-xs text-[#52524B]">{nextAppt.clinicName}</p>
                </div>
              ) : (
                <div className="rounded-2xl p-4 flex items-center justify-between gap-3 bg-[#FEF9C3]/80">
                  <p className="text-xs text-[#52524B]">
                    No vet visits booked for {pet.name} yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('vet')}
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#111111] text-white text-xs font-bold whitespace-nowrap"
                  >
                    Add Visit
                  </button>
                </div>
              )}
            </section>
          ) : (
            <section className="bg-[#111111] text-white rounded-3xl p-5 border-2 border-[#111111] space-y-3.5">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#FACC15] text-[#111111] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-extrabold text-white">
                    Medical Info (Adults Only)
                  </h2>
                  <p className="text-xs text-white/80 mt-1 leading-relaxed">
                    Prescriptions, dosages, vaccinations, vet visits, and medical papers are safely
                    locked for grown-ups.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onRequestAdultUnlock('Unlock with your Adult PIN to access medical information.')
                }
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#FACC15] text-[#111111] text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:bg-[#FDE047] active:scale-[0.99] transition-all"
              >
                <Lock className="w-4 h-4" />
                {hasAdultPin ? 'Unlock Adult Medical Info' : 'Set Up Adult Medical PIN'}
              </button>
            </section>
          )}

          {/* High-Contrast Panic-Ready Emergency Call Box */}
          <section className="bg-white rounded-3xl p-5 border-2 border-red-200 space-y-3">
            <div className="flex items-center gap-2 text-red-700">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <h2 className="font-display text-base font-extrabold">
                {emergencyContact?.isEmergency ? 'Emergency Vet Help' : 'Vet Phone Number'}
              </h2>
            </div>

            {emergencyContact ? (
              <div className="space-y-3">
                <div>
                  <p className="font-display text-sm font-bold text-[#111111]">
                    {emergencyContact.clinicName}
                  </p>
                  <p className="font-mono-num text-base font-bold text-red-700 mt-0.5">
                    {emergencyContact.phone}
                  </p>
                  {emergencyContact.hours && (
                    <p className="text-xs text-[#52524B] mt-0.5">{emergencyContact.hours}</p>
                  )}
                </div>
                <a
                  href={`tel:${emergencyContact.phone.replace(/[^0-9+]/g, '')}`}
                  className="w-full min-h-[50px] px-4 rounded-2xl bg-red-600 text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-red-700 active:scale-[0.99] transition-transform"
                >
                  <Phone className="w-4 h-4" />
                  Call Clinic Now
                </a>
              </div>
            ) : (
              <button
                type="button"
                onClick={() =>
                  adultUnlocked
                    ? onNavigate('vet')
                    : onRequestAdultUnlock('Unlock Adult Mode to save an emergency vet number.', 'vet')
                }
                className="w-full min-h-[48px] px-4 rounded-2xl border-2 border-red-200 text-red-700 text-sm font-bold hover:bg-red-50"
              >
                Save an Emergency Vet Number
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
