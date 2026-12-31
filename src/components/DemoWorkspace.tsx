import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  History,
  Info,
  Lock,
  LogIn,
  Plus,
  RotateCcw,
  Scale,
  Scissors,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  addDaysToIso,
  daysUntil,
  formatCountdownLabel,
  formatShortDate,
  getTodayIso,
} from '../lib/dateUtils';
import {
  clearDemoState,
  createInitialDemoState,
  DEMO_OWNER_ID,
  loadDemoState,
  saveDemoState,
  type DemoSessionState,
} from '../lib/demoData';
import { getSpeciesTheme } from '../lib/speciesThemes';
import { computeWeightDelta, type WeightLogEntry } from '../lib/weightLog';
import type { GroomingCategory, GroomingTask, PetSpecies, WeightUnit } from '../types/pet411';
import { Pet411Logo } from './Pet411Logo';
import { ResponsivePetImage } from './ResponsivePetImage';
import { WeightLogSheet } from './WeightLogSheet';

export type DemoSectionFocus = 'tasks' | 'weight' | 'guide' | 'adult';

interface DemoWorkspaceProps {
  initialSpecies: PetSpecies;
  initialFocus?: DemoSectionFocus;
  onExitDemo: () => void;
  onOpenSignIn: (mode?: 'signin' | 'signup') => void;
}

const DEMO_CARE_GUIDES: Record<
  PetSpecies,
  {
    headline: string;
    dailySummary: string;
    tips: string[];
  }
> = {
  dog: {
    headline: 'Dog Daily Routine Guide',
    dailySummary: 'Consistent meals, fresh water, exercise, and coat brushing keep dogs comfortable.',
    tips: [
      'Measure meals with a cup or scale instead of guessing portions.',
      'Check paws and ears after outdoor walks, especially in wet or hot weather.',
      'Let children help brush coats or refresh water bowls with adult supervision.',
    ],
  },
  cat: {
    headline: 'Cat Daily Routine Guide',
    dailySummary: 'Clean litter trays, hydration, and short play sessions support happy indoor cats.',
    tips: [
      'Scoop the litter box daily and refresh water away from the litter area.',
      'Brush plush or long coats a few times per week to reduce matting and hairballs.',
      'Track measured weight at home or vet visits to spot gradual changes early.',
    ],
  },
  bird: {
    headline: 'Bird Daily Routine Guide',
    dailySummary: 'Fresh cage liners, safe enrichment, and clean water dishes matter every day.',
    tips: [
      'Replace cage paper frequently and inspect perches for cleanliness.',
      'Offer fresh water daily and avoid non-stick fumes or scented aerosols nearby.',
      'Use a gram scale with adult help to track small weight changes accurately.',
    ],
  },
  reptile: {
    headline: 'Reptile Daily Routine Guide',
    dailySummary: 'Stable habitat temperatures, clean dishes, and gentle observation keep reptiles thriving.',
    tips: [
      'Check warm-side and cool-side thermometers every morning.',
      'Mist humid hides according to species needs and spot-clean substrate regularly.',
      'Always wash hands with soap and water after handling reptiles or habitat items.',
    ],
  },
  rabbit: {
    headline: 'Rabbit Daily Routine Guide',
    dailySummary: 'Unlimited hay, fresh water, clean bedding, and gentle handling are daily essentials.',
    tips: [
      'Keep fresh grass hay available at all times alongside clean water.',
      'Brush coats during shedding seasons and check litter trays daily.',
      'Watch daily eating and droppings—contact a rabbit-savvy vet promptly if eating stops.',
    ],
  },
  fish: {
    headline: 'Fish Daily Routine Guide',
    dailySummary: 'Small measured feedings, filter checks, and scheduled water changes keep tanks clear.',
    tips: [
      'Feed only what fish finish in 1–2 minutes to protect water quality.',
      'Confirm heater temperature and filter flow daily.',
      'Use dechlorinated water matched to tank temperature during water changes.',
    ],
  },
  horse: {
    headline: 'Horse Daily Routine Guide',
    dailySummary: 'Daily hoof checks, clean water, turnout, and grooming routines build trust and comfort.',
    tips: [
      'Pick hooves daily and inspect for stones, heat, or loose shoes.',
      'Ensure clean, ice-free water and quality forage are available.',
      'Adults should oversee barn safety, tack checks, and farrier scheduling.',
    ],
  },
  custom: {
    headline: 'Companion Pet Routine Guide',
    dailySummary: 'Build species-appropriate daily checklists for feeding, habitat care, and weigh-ins.',
    tips: [
      'Keep feeding, habitat cleaning, and weight logs organized per pet.',
      'Ask an experienced veterinarian for species-specific diet and housing targets.',
      'Keep medication instructions strictly managed by an adult.',
    ],
  },
};

export function DemoWorkspace({
  initialSpecies,
  initialFocus = 'tasks',
  onExitDemo,
  onOpenSignIn,
}: DemoWorkspaceProps) {
  const [state, setState] = useState<DemoSessionState>(() => loadDemoState(initialSpecies));
  const [activeTab, setActiveTab] = useState<'tasks' | 'guide' | 'adult'>(
    initialFocus === 'guide' ? 'guide' : initialFocus === 'adult' ? 'adult' : 'tasks',
  );
  const [weightSheetOpen, setWeightSheetOpen] = useState(initialFocus === 'weight');
  const [addingTask, setAddingTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskInterval, setNewTaskInterval] = useState('3');
  const [newTaskNotes, setNewTaskNotes] = useState('');
  const [taskError, setTaskError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    saveDemoState(state);
  }, [state]);

  const activePet = useMemo(
    () => state.pets.find((p) => p.id === state.activePetId) ?? state.pets[0],
    [state.pets, state.activePetId],
  );

  const speciesTheme = getSpeciesTheme(activePet.species);
  const guide = DEMO_CARE_GUIDES[activePet.species] ?? DEMO_CARE_GUIDES.custom;

  const petTasks = useMemo(
    () =>
      state.groomingTasks
        .filter((t) => t.petId === activePet.id)
        .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate)),
    [state.groomingTasks, activePet.id],
  );

  const petLogs = useMemo(
    () =>
      state.groomingLogs
        .filter((l) => l.petId === activePet.id)
        .sort((a, b) => b.completedDate.localeCompare(a.completedDate)),
    [state.groomingLogs, activePet.id],
  );

  const petWeightEntries = useMemo(
    () => state.weightLogsByPet[activePet.id] ?? [],
    [state.weightLogsByPet, activePet.id],
  );

  const weightDelta = useMemo(() => computeWeightDelta(petWeightEntries), [petWeightEntries]);

  const handleCompleteTask = (task: GroomingTask) => {
    const today = getTodayIso();
    const nextDue = addDaysToIso(today, Math.max(1, task.intervalDays));
    setState((prev) => ({
      ...prev,
      groomingTasks: prev.groomingTasks.map((t) =>
        t.id === task.id
          ? { ...t, lastCompletedDate: today, nextDueDate: nextDue }
          : t,
      ),
      groomingLogs: [
        {
          id: `demo_log_${Date.now().toString(36)}`,
          ownerId: DEMO_OWNER_ID,
          petId: task.petId,
          taskId: task.id,
          taskTitle: task.title,
          category: task.category,
          completedDate: today,
          notes: 'Completed in Demo Mode',
        },
        ...prev.groomingLogs,
      ],
    }));
    setStatusMessage(
      `Marked "${task.title}" done for ${activePet.name}. Next due ${formatShortDate(nextDue)}.`,
    );
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTaskTitle.trim();
    if (!trimmed) {
      setTaskError('Please enter a care task name (for example, Evening Brush or Refill Water).');
      return;
    }
    const interval = Number(newTaskInterval);
    if (!Number.isFinite(interval) || interval < 1 || interval > 365) {
      setTaskError('Repeat interval must be between 1 and 365 days.');
      return;
    }
    const newTask: GroomingTask = {
      id: `demo_task_${Date.now().toString(36)}`,
      ownerId: DEMO_OWNER_ID,
      petId: activePet.id,
      title: trimmed.slice(0, 120),
      category: 'other' as GroomingCategory,
      intervalDays: Math.round(interval),
      nextDueDate: getTodayIso(),
      lastCompletedDate: '',
      remindersEnabled: true,
      notes: newTaskNotes.trim().slice(0, 300),
    };
    setState((prev) => ({
      ...prev,
      groomingTasks: [newTask, ...prev.groomingTasks],
    }));
    setNewTaskTitle('');
    setNewTaskInterval('3');
    setNewTaskNotes('');
    setTaskError('');
    setAddingTask(false);
    setStatusMessage(`Added "${newTask.title}" to ${activePet.name}'s routine.`);
  };

  const handleDemoAddWeight = (entry: Omit<WeightLogEntry, 'id' | 'createdAtIso'>) => {
    const created: WeightLogEntry = {
      ...entry,
      id: `demo_wl_${Date.now().toString(36)}`,
      createdAtIso: new Date().toISOString(),
    };
    setState((prev) => {
      const existing = prev.weightLogsByPet[entry.petId] ?? [];
      const nextList = [created, ...existing].sort(
        (a, b) =>
          b.measuredDate.localeCompare(a.measuredDate) ||
          b.createdAtIso.localeCompare(a.createdAtIso),
      );
      return {
        ...prev,
        pets: prev.pets.map((p) =>
          p.id === entry.petId
            ? { ...p, weight: entry.weight, weightUnit: entry.unit as WeightUnit }
            : p,
        ),
        weightLogsByPet: {
          ...prev.weightLogsByPet,
          [entry.petId]: nextList,
        },
      };
    });
    setStatusMessage(`Logged ${entry.weight} ${entry.unit} for ${activePet.name}.`);
  };

  const handleDemoDeleteWeight = (entryId: string) => {
    setState((prev) => {
      const nextList = (prev.weightLogsByPet[activePet.id] ?? []).filter((e) => e.id !== entryId);
      return {
        ...prev,
        weightLogsByPet: {
          ...prev.weightLogsByPet,
          [activePet.id]: nextList,
        },
      };
    });
  };

  const handleResetDemo = () => {
    clearDemoState();
    setState(createInitialDemoState(activePet.species));
    setStatusMessage('Sample demo pets reset to their starting routines.');
  };

  return (
    <div
      className="min-h-screen bg-[#FEFCE8] text-[#111111] flex flex-col"
      style={
        {
          '--species-accent': speciesTheme.accent,
          '--species-accent-ink': speciesTheme.accentInk,
          '--species-accent-soft': speciesTheme.accentSoft,
          '--species-border': speciesTheme.border,
          '--species-ink': '#111111',
          '--species-muted': '#52525B',
        } as React.CSSProperties
      }
    >
      {/* Persistent Sample Demo Banner — clearly separated from real accounts */}
      <div className="bg-[#111111] text-white border-b-2 border-[#FACC15] pt-safe">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onExitDemo}
              aria-label="Back to PET411 overview"
              className="min-h-[48px] min-w-[48px] rounded-xl bg-white/10 text-white hover:bg-white/20 inline-flex items-center justify-center shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Pet411Logo size="sm" variant="dark" />
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FACC15] text-[#111111] text-xs font-extrabold uppercase tracking-wide">
                  Demo Mode
                </span>
              </div>
              <p className="text-sm text-white/80 mt-0.5">
                Exploring sample pets only — kept separate from real accounts.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleResetDemo}
              className="min-h-[48px] px-3.5 rounded-xl border border-white/25 text-sm font-semibold text-white hover:bg-white/10 inline-flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              Reset
            </button>
            <button
              type="button"
              onClick={() => onOpenSignIn('signup')}
              className="flex-1 sm:flex-none min-h-[48px] px-4 rounded-xl bg-[#FACC15] text-[#111111] text-sm font-extrabold hover:bg-[#FDE047] inline-flex items-center justify-center gap-2"
            >
              <LogIn className="w-4 h-4" />
              Sign In for Your Pets
            </button>
          </div>
        </div>
      </div>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-5 pb-12 space-y-6">
        {/* Sample Pet Switcher */}
        <section aria-label="Choose a sample pet" className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-display text-lg font-extrabold text-[#111111]">
              Sample Family Pets
            </h1>
            <p className="text-sm text-[#52525B]">
              Switch pets to see separate care routines and weight logs.
            </p>
          </div>

          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {state.pets.map((pet) => {
              const selected = pet.id === activePet.id;
              return (
                <button
                  key={pet.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setState((prev) => ({ ...prev, activePetId: pet.id }));
                    setStatusMessage('');
                    setAddingTask(false);
                  }}
                  className={`min-h-[56px] pl-2 pr-4 py-1.5 rounded-2xl border-2 flex items-center gap-3 shrink-0 transition-all text-left ${
                    selected
                      ? 'bg-[#111111] text-white border-[#FACC15] shadow-md'
                      : 'bg-white text-[#111111] border-black/12 hover:border-black/30'
                  }`}
                >
                  <ResponsivePetImage
                    species={pet.species}
                    alt={`${pet.name} sample photo`}
                    sizes="44px"
                    priority
                    className="w-11 h-11 rounded-xl shrink-0"
                  />
                  <div className="leading-tight">
                    <span className="block text-sm font-extrabold">{pet.name}</span>
                    <span
                      className={`block text-xs mt-0.5 ${
                        selected ? 'text-[#FACC15]' : 'text-[#52525B]'
                      }`}
                    >
                      {getSpeciesTheme(pet.species).label} · {pet.breed}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Active Sample Pet Summary Card */}
        <section className="rounded-3xl bg-[#111111] text-white border-2 border-[#FACC15]/75 p-5 sm:p-6 shadow-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <ResponsivePetImage
                species={activePet.species}
                alt={`${activePet.name} portrait`}
                sizes="96px"
                priority
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border-2 border-[#FACC15] shrink-0"
              />
              <div className="space-y-1">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#FACC15]">
                  Sample {speciesTheme.label} Profile
                </p>
                <h2 className="font-display text-2xl font-extrabold text-white">
                  {activePet.name}
                </h2>
                <p className="text-sm text-white/80">
                  {activePet.breed} · Latest measured weight:{' '}
                  <strong className="text-white tabular-nums">
                    {activePet.weight} {activePet.weightUnit}
                  </strong>
                  {weightDelta ? ` (${weightDelta.label})` : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setWeightSheetOpen(true)}
              className="min-h-[48px] px-4 rounded-2xl bg-[#FACC15] text-[#111111] text-sm font-extrabold hover:bg-[#FDE047] inline-flex items-center justify-center gap-2 shrink-0"
            >
              <Scale className="w-4 h-4" />
              Open Weight Log
            </button>
          </div>
        </section>

        {/* Live Feedback Banner */}
        {statusMessage && (
          <div
            role="status"
            className="rounded-2xl bg-emerald-50 border border-emerald-300 px-4 py-3 text-sm font-semibold text-emerald-950 flex items-center gap-2.5"
          >
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Section Tabs (>= 48px touch targets) */}
        <div
          role="tablist"
          aria-label="Demo care sections"
          className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl bg-black/5 border border-black/10"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'tasks'}
            onClick={() => setActiveTab('tasks')}
            className={`min-h-[48px] px-3 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'tasks'
                ? 'bg-[#111111] text-[#FACC15] shadow-xs'
                : 'text-[#27272A] hover:bg-white/70'
            }`}
          >
            <Scissors className="w-4 h-4 shrink-0" />
            <span>Care Tasks ({petTasks.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'guide'}
            onClick={() => setActiveTab('guide')}
            className={`min-h-[48px] px-3 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'guide'
                ? 'bg-[#111111] text-[#FACC15] shadow-xs'
                : 'text-[#27272A] hover:bg-white/70'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>Care Guide</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'adult'}
            onClick={() => setActiveTab('adult')}
            className={`min-h-[48px] px-3 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'adult'
                ? 'bg-[#111111] text-[#FACC15] shadow-xs'
                : 'text-[#27272A] hover:bg-white/70'
            }`}
          >
            <Lock className="w-4 h-4 shrink-0" />
            <span>Adult Area</span>
          </button>
        </div>

        {/* TAB 1: Care Tasks */}
        {activeTab === 'tasks' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-extrabold text-[#111111]">
                  {activePet.name}’s Care Routine
                </h3>
                <p className="text-sm text-[#52525B]">
                  Tap Mark Done to log a completed routine and automatically set the next due date.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAddingTask((v) => !v);
                  setTaskError('');
                }}
                className="min-h-[48px] px-4 rounded-2xl bg-[#111111] text-[#FACC15] text-sm font-extrabold inline-flex items-center gap-2 hover:bg-black/85"
              >
                <Plus className="w-4 h-4" />
                {addingTask ? 'Close Form' : 'Add Sample Task'}
              </button>
            </div>

            {addingTask && (
              <form
                onSubmit={handleAddTask}
                noValidate
                className="rounded-3xl bg-white border-2 border-[#111111] p-5 space-y-4 shadow-sm"
              >
                <h4 className="font-display text-base font-extrabold text-[#111111]">
                  Add a care task for {activePet.name}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 space-y-1.5">
                    <label
                      htmlFor="demo-task-title"
                      className="block text-sm font-semibold text-[#27272A]"
                    >
                      Task Name *
                    </label>
                    <input
                      id="demo-task-title"
                      type="text"
                      value={newTaskTitle}
                      onChange={(e) => {
                        setNewTaskTitle(e.target.value);
                        if (taskError) setTaskError('');
                      }}
                      placeholder="e.g., Afternoon Walk or Refresh Water Bowl"
                      className="w-full min-h-[48px] px-3.5 rounded-xl border border-black/20 text-base text-[#111111]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="demo-task-days"
                      className="block text-sm font-semibold text-[#27272A]"
                    >
                      Repeat (days) *
                    </label>
                    <input
                      id="demo-task-days"
                      type="number"
                      min={1}
                      max={365}
                      value={newTaskInterval}
                      onChange={(e) => setNewTaskInterval(e.target.value)}
                      className="w-full min-h-[48px] px-3.5 rounded-xl border border-black/20 text-base text-[#111111]"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="demo-task-notes"
                    className="block text-sm font-semibold text-[#27272A]"
                  >
                    Helpful Note (optional)
                  </label>
                  <input
                    id="demo-task-notes"
                    type="text"
                    value={newTaskNotes}
                    onChange={(e) => setNewTaskNotes(e.target.value)}
                    placeholder="e.g., Kids can help refill the bowl after breakfast"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-black/20 text-base text-[#111111]"
                  />
                </div>
                {taskError && (
                  <p className="text-sm font-semibold text-red-700" role="alert">
                    {taskError}
                  </p>
                )}
                <div className="flex flex-wrap gap-3">
                  <button
                    type="submit"
                    className="min-h-[48px] px-5 rounded-xl bg-[#FACC15] text-[#111111] text-sm font-extrabold hover:bg-[#FDE047]"
                  >
                    Save Task
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddingTask(false)}
                    className="min-h-[48px] px-4 rounded-xl border border-black/20 text-sm font-semibold text-[#111111]"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {petTasks.map((task) => {
                const diff = daysUntil(task.nextDueDate);
                const countdown = formatCountdownLabel(diff);
                return (
                  <article
                    key={task.id}
                    className="rounded-3xl bg-white border border-black/12 p-5 flex flex-col justify-between gap-4 shadow-xs"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span
                          className={`font-bold ${
                            countdown.tone === 'overdue'
                              ? 'text-red-700'
                              : countdown.tone === 'today'
                                ? 'text-amber-800'
                                : 'text-emerald-800'
                          }`}
                        >
                          {countdown.label}
                        </span>
                        <span className="text-[#52525B] tabular-nums">
                          Every {task.intervalDays} {task.intervalDays === 1 ? 'day' : 'days'}
                        </span>
                      </div>
                      <h4 className="font-display text-lg font-extrabold text-[#111111] leading-snug">
                        {task.title}
                      </h4>
                      {task.notes && (
                        <p className="text-sm text-[#3F3F46] leading-relaxed">{task.notes}</p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-black/8 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-sm text-[#52525B] tabular-nums">
                        {task.lastCompletedDate
                          ? `Last done ${formatShortDate(task.lastCompletedDate)}`
                          : 'Not completed yet'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCompleteTask(task)}
                        className="min-h-[48px] px-5 rounded-2xl bg-[#FACC15] text-[#111111] text-sm font-extrabold inline-flex items-center gap-2 hover:bg-[#FDE047] active:scale-[0.98] transition-transform"
                      >
                        <Check className="w-4 h-4" />
                        Mark Done
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Recent Completion History for this sample pet */}
            <section className="rounded-3xl bg-white border border-black/12 p-5 space-y-3">
              <h4 className="font-display text-base font-extrabold text-[#111111] flex items-center gap-2">
                <History className="w-4 h-4 text-amber-700" />
                Recent Completion History for {activePet.name} ({petLogs.length})
              </h4>
              {petLogs.length === 0 ? (
                <p className="text-sm text-[#52525B]">
                  Complete a care task above to see it recorded here immediately.
                </p>
              ) : (
                <ul className="divide-y divide-black/8">
                  {petLogs.slice(0, 6).map((log) => (
                    <li
                      key={log.id}
                      className="py-3 flex items-center justify-between gap-3 text-sm"
                    >
                      <div>
                        <p className="font-bold text-[#111111]">{log.taskTitle}</p>
                        <p className="text-[#52525B]">
                          Completed {formatShortDate(log.completedDate)}
                        </p>
                      </div>
                      <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: General Species Care Guide + Clear AI Information Notice */}
        {activeTab === 'guide' && (
          <div className="space-y-4">
            <section className="rounded-3xl bg-white border border-black/12 p-5 sm:p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#FEF9C3] text-[#111111] flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-extrabold text-[#111111]">
                    {guide.headline}
                  </h3>
                  <p className="text-base text-[#3F3F46] mt-1 leading-relaxed">
                    {guide.dailySummary}
                  </p>
                </div>
              </div>

              <ul className="space-y-3 pt-1">
                {guide.tips.map((tip) => (
                  <li
                    key={tip}
                    className="rounded-2xl bg-[#FEFCE8] border border-amber-200 px-4 py-3 text-base text-[#111111] leading-relaxed"
                  >
                    {tip}
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-3xl bg-white border border-amber-300 p-5 flex items-start gap-3">
              <Info className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="font-display text-base font-extrabold text-[#111111]">
                  About Pet Care Guides &amp; AI Help
                </h4>
                <p className="text-sm text-[#3F3F46] leading-relaxed">
                  PET411 care guides and signed-in AI pet-care Q&amp;A provide general pet-care
                  information only. AI can make mistakes and is not for diagnosis, medication
                  dosing, or emergencies. Always consult a licensed veterinarian for health
                  decisions.
                </p>
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: Adult Supervision & Medical Lock Preview */}
        {activeTab === 'adult' && (
          <section className="rounded-3xl bg-white border-2 border-[#111111]/15 p-6 space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#111111] text-[#FACC15] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-extrabold uppercase tracking-wider text-amber-800">
                  Adult Account Ownership &amp; Child Supervision
                </p>
                <h3 className="font-display text-xl font-extrabold text-[#111111]">
                  Medical Records &amp; Medicine Reminders Stay Adult-Managed
                </h3>
                <p className="text-base text-[#3F3F46] leading-relaxed">
                  An adult owns the PET411 account and sets an optional 4-digit Adult PIN. Children
                  can safely participate in daily checklists, weight logging, and pet-care guides
                  with adult supervision, while vet records, prescriptions, and medication logs
                  remain locked out of child views, AI chat context, and lock-screen notifications.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#FEFCE8] border border-amber-300 p-4 text-sm text-[#111111] leading-relaxed">
              <strong>Veterinarian instructions only:</strong> Medication tracking in PET411 is
              strictly for adults recording and setting reminders for instructions provided by a
              veterinarian. PET411 never generates treatment or dosage recommendations.
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onOpenSignIn('signup')}
                className="min-h-[48px] px-5 rounded-2xl bg-[#FACC15] text-[#111111] text-sm font-extrabold hover:bg-[#FDE047] inline-flex items-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                Create Adult Account
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('tasks')}
                className="min-h-[48px] px-5 rounded-2xl border border-black/20 text-sm font-bold text-[#111111]"
              >
                Back to Sample Tasks
              </button>
            </div>
          </section>
        )}
      </main>

      <WeightLogSheet
        open={weightSheetOpen}
        onClose={() => setWeightSheetOpen(false)}
        pet={activePet}
        scopeId="demo_session"
        externalEntries={petWeightEntries}
        onExternalAdd={handleDemoAddWeight}
        onExternalDelete={handleDemoDeleteWeight}
      />
    </div>
  );
}
