import React, { useMemo, useState } from 'react';
import { Check, Edit3, History, Plus, Scissors, Trash2 } from 'lucide-react';
import {
  addDaysToIso,
  daysUntil,
  formatCountdownLabel,
  formatShortDate,
  getTodayIso,
} from '../lib/dateUtils';
import { getSpeciesTheme } from '../lib/speciesThemes';
import {
  FIELD_LIMITS,
  type GroomingCategory,
  type GroomingLog,
  type GroomingTask,
  type Pet,
} from '../types/pet411';
import { BottomSheet } from './BottomSheet';

interface GroomingScreenProps {
  pet: Pet;
  tasks: GroomingTask[];
  logs: GroomingLog[];
  onSaveTask: (
    input: Omit<GroomingTask, 'id' | 'ownerId' | 'lastCompletedDate'>,
    existingId?: string,
  ) => Promise<void>;
  onCompleteTask: (task: GroomingTask, notes?: string) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
}

const CATEGORY_LABELS: Record<GroomingCategory, string> = {
  bath: 'Bath / Soak',
  nails: 'Nails / Claws / Farrier',
  brushing: 'Brushing / Coat',
  habitat: 'Cage / Tank / Stall Clean',
  ears_teeth: 'Ears & Dental',
  hoof_coat: 'Hoof & Tack',
  other: 'Routine Care',
};

export function GroomingScreen({
  pet,
  tasks,
  logs,
  onSaveTask,
  onCompleteTask,
  onDeleteTask,
}: GroomingScreenProps) {
  const [viewMode, setViewMode] = useState<'tasks' | 'history'>('tasks');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<GroomingTask | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  // Form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<GroomingCategory>('bath');
  const [intervalDays, setIntervalDays] = useState('14');
  const [nextDueDate, setNextDueDate] = useState(getTodayIso());
  const [remindersEnabled, setRemindersEnabled] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const speciesTheme = getSpeciesTheme(pet.species);

  const petTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.petId === pet.id)
        .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate)),
    [tasks, pet.id],
  );

  const petLogs = useMemo(
    () =>
      logs
        .filter((l) => l.petId === pet.id)
        .sort((a, b) => b.completedDate.localeCompare(a.completedDate)),
    [logs, pet.id],
  );

  const openAddSheet = (preset?: {
    title: string;
    category: GroomingCategory;
    intervalDays: number;
    notes: string;
  }) => {
    setEditingTask(null);
    setTitle(preset?.title ?? '');
    setCategory(preset?.category ?? 'bath');
    setIntervalDays(String(preset?.intervalDays ?? 14));
    setNextDueDate(addDaysToIso(getTodayIso(), preset ? Math.min(3, preset.intervalDays) : 0));
    setRemindersEnabled(true);
    setNotes(preset?.notes ?? '');
    setFormError('');
    setConfirmDelete(false);
    setSheetOpen(true);
  };

  const openEditSheet = (task: GroomingTask) => {
    setEditingTask(task);
    setTitle(task.title);
    setCategory(task.category);
    setIntervalDays(String(task.intervalDays));
    setNextDueDate(task.nextDueDate);
    setRemindersEnabled(task.remindersEnabled);
    setNotes(task.notes);
    setFormError('');
    setConfirmDelete(false);
    setSheetOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!title.trim()) {
      setFormError('Please enter a name for this care task (for example, Bath or Nail Trim).');
      return;
    }
    const parsedInterval = Number(intervalDays);
    if (!Number.isFinite(parsedInterval) || parsedInterval < 1 || parsedInterval > 365) {
      setFormError('Repeat interval must be between 1 and 365 days.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await onSaveTask(
        {
          petId: pet.id,
          title: title.trim(),
          category,
          intervalDays: Math.round(parsedInterval),
          nextDueDate: nextDueDate || getTodayIso(),
          remindersEnabled,
          notes: notes.trim(),
        },
        editingTask?.id,
      );
      setSheetOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Could not save this task right now. Your details are still here—please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async (task: GroomingTask) => {
    if (completingId) return;
    setCompletingId(task.id);
    setActionError('');
    try {
      await onCompleteTask(task);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Could not save completion right now. Check your connection and try again.',
      );
    } finally {
      setCompletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[var(--species-ink)]">
            Care &amp; Grooming
          </h1>
          <p className="text-sm text-[var(--species-muted)] mt-0.5">
            Easy daily care &amp; cleaning routines for {pet.name}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openAddSheet()}
          className="min-h-[48px] px-4 rounded-2xl text-white text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap active:scale-[0.98] transition-transform"
          style={{ backgroundColor: 'var(--species-accent)' }}
        >
          <Plus className="w-4 h-4" />
          Add Care Task
        </button>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-semibold text-red-900"
        >
          {actionError}
        </div>
      )}

      {/* Segmented Switch (>= 48px touch targets) */}
      <div
        className="inline-flex p-1 rounded-xl border"
        style={{ backgroundColor: 'var(--species-surface-subtle)', borderColor: 'var(--species-border)' }}
      >
        <button
          type="button"
          onClick={() => setViewMode('tasks')}
          className={`min-h-[48px] px-4 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
            viewMode === 'tasks' ? 'bg-white text-[var(--species-ink)] shadow-xs' : 'text-[var(--species-muted)]'
          }`}
        >
          <Scissors className="w-4 h-4" />
          Scheduled ({petTasks.length})
        </button>
        <button
          type="button"
          onClick={() => setViewMode('history')}
          className={`min-h-[48px] px-4 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
            viewMode === 'history' ? 'bg-white text-[var(--species-ink)] shadow-xs' : 'text-[var(--species-muted)]'
          }`}
        >
          <History className="w-4 h-4" />
          Completion Log ({petLogs.length})
        </button>
      </div>

      {viewMode === 'tasks' ? (
        <div className="space-y-6">
          {petTasks.length === 0 ? (
            <div
              className="bg-white rounded-3xl p-8 border text-center space-y-3"
              style={{ borderColor: 'var(--species-border)' }}
            >
              <Scissors className="w-8 h-8 mx-auto text-[var(--species-muted)]" />
              <h2 className="font-display text-base font-bold text-[var(--species-ink)]">
                No care routines scheduled for {pet.name}
              </h2>
              <p className="text-xs text-[var(--species-muted)] max-w-sm mx-auto">
                Start with a {speciesTheme.label.toLowerCase()} template below or create a custom recurring task.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {petTasks.map((task) => {
                const diff = daysUntil(task.nextDueDate);
                const countdown = formatCountdownLabel(diff);
                const elapsedRatio = Math.min(
                  100,
                  Math.max(8, Math.round(((task.intervalDays - Math.max(0, diff)) / Math.max(1, task.intervalDays)) * 100)),
                );

                return (
                  <article
                    key={task.id}
                    className="bg-white rounded-3xl p-5 border flex flex-col justify-between gap-4"
                    style={{ borderColor: 'var(--species-border)' }}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs text-[var(--species-muted)]">
                            {CATEGORY_LABELS[task.category]} · Every {task.intervalDays}{' '}
                            {task.intervalDays === 1 ? 'day' : 'days'}
                          </p>
                          <h2 className="font-display text-base font-bold text-[var(--species-ink)] mt-0.5">
                            {task.title}
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => openEditSheet(task)}
                          aria-label={`Edit ${task.title}`}
                          className="min-h-[48px] min-w-[48px] -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[var(--species-muted)] hover:bg-black/5"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Countdown bar */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span
                            className={`font-semibold ${
                              countdown.tone === 'overdue'
                                ? 'text-red-700'
                                : countdown.tone === 'today'
                                  ? 'text-amber-700'
                                  : 'text-[var(--species-accent-ink)]'
                            }`}
                          >
                            {countdown.label}
                          </span>
                          <span className="text-[var(--species-muted)]">
                            Next: {formatShortDate(task.nextDueDate)}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-black/8 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${elapsedRatio}%`,
                              backgroundColor:
                                countdown.tone === 'overdue'
                                  ? '#DC2626'
                                  : countdown.tone === 'today'
                                    ? '#D97706'
                                    : 'var(--species-accent)',
                            }}
                          />
                        </div>
                      </div>

                      {task.notes && (
                        <p className="text-xs text-[var(--species-muted)] leading-relaxed">
                          {task.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-3 border-t border-black/8">
                      <span className="text-[11px] text-[var(--species-muted)] tabular-nums">
                        {task.lastCompletedDate
                          ? `Last done ${formatShortDate(task.lastCompletedDate)}`
                          : 'Not yet completed'}
                      </span>
                      <button
                        type="button"
                        disabled={completingId === task.id}
                        onClick={() => handleComplete(task)}
                        className="min-h-[48px] px-5 rounded-2xl text-sm font-bold text-white inline-flex items-center gap-1.5 whitespace-nowrap active:scale-[0.98] transition-transform disabled:opacity-60"
                        style={{ backgroundColor: 'var(--species-accent)' }}
                      >
                        <Check className="w-4 h-4" />
                        {completingId === task.id ? 'Saving...' : 'Mark Done!'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Species-Specific Quick Templates */}
          <section className="space-y-3 pt-2">
            <h2 className="font-display text-sm font-bold text-[var(--species-ink)]">
              Quick Add {speciesTheme.label} Care Templates
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {speciesTheme.groomingTemplates.map((tpl) => (
                <button
                  key={tpl.title}
                  type="button"
                  onClick={() => openAddSheet(tpl)}
                  className="text-left p-4 rounded-2xl bg-white border hover:border-black/25 transition-colors space-y-1 min-h-[82px]"
                  style={{ borderColor: 'var(--species-border)' }}
                >
                  <p className="text-xs font-semibold text-[var(--species-ink)]">{tpl.title}</p>
                  <p className="text-[11px] text-[var(--species-muted)]">
                    Every {tpl.intervalDays}d · {CATEGORY_LABELS[tpl.category]}
                  </p>
                </button>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div
          className="bg-white rounded-3xl border overflow-hidden"
          style={{ borderColor: 'var(--species-border)' }}
        >
          {petLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--species-muted)]">
              Completed grooming and habitat sessions will appear here automatically.
            </div>
          ) : (
            <div className="divide-y divide-black/8">
              {petLogs.map((log) => (
                <div key={log.id} className="px-5 py-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[var(--species-ink)]">
                      {log.taskTitle}
                    </p>
                    <p className="text-xs text-[var(--species-muted)] mt-0.5 tabular-nums">
                      {CATEGORY_LABELS[log.category]} · Completed {formatShortDate(log.completedDate)}
                    </p>
                  </div>
                  <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--species-accent)' }} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add/Edit Grooming Sheet */}
      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editingTask ? `Edit ${editingTask.title}` : `New Care Task for ${pet.name}`}
        footer={
          <div className="flex items-center justify-between gap-3">
            {editingTask ? (
              confirmDelete ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true);
                    try {
                      await onDeleteTask(editingTask.id);
                      setSheetOpen(false);
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="min-h-[48px] px-4 rounded-xl bg-red-600 text-white text-sm font-bold inline-flex items-center gap-1.5 hover:bg-red-700 disabled:opacity-60"
                >
                  Confirm Delete
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[48px] px-4 rounded-xl border border-red-400/45 text-red-300 text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-red-500/15"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="min-h-[48px] px-4 rounded-xl border border-white/20 text-sm font-semibold text-white/80 hover:bg-white/10"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              form="grooming-form"
              disabled={saving}
              className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#FACC15] text-[#111111] font-extrabold text-sm disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Care Task'}
            </button>
          </div>
        }
      >
        <form id="grooming-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label htmlFor="groom-title" className="block text-xs font-semibold text-[var(--species-muted)]">
              Task Name *
            </label>
            <input
              id="groom-title"
              type="text"
              required
              maxLength={FIELD_LIMITS.groomingTitle}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="e.g., Nail Trim, 25% Tank Water Change, Cage Clean"
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-black/15 text-sm"
            />
          </div>
          {formError && (
            <p className="text-xs font-semibold text-red-300" role="alert">
              {formError}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label htmlFor="groom-cat" className="block text-xs font-semibold text-[var(--species-muted)]">
                Category
              </label>
              <select
                id="groom-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as GroomingCategory)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm bg-white"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="groom-interval" className="block text-xs font-semibold text-[var(--species-muted)]">
                Repeat Every (days) *
              </label>
              <input
                id="groom-interval"
                type="number"
                min="1"
                max="365"
                required
                value={intervalDays}
                onChange={(e) => setIntervalDays(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm font-mono-num"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="groom-due" className="block text-xs font-semibold text-[var(--species-muted)]">
              Next Due Date *
            </label>
            <input
              id="groom-due"
              type="date"
              required
              value={nextDueDate}
              onChange={(e) => setNextDueDate(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm font-mono-num"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="groom-notes" className="block text-xs font-semibold text-[var(--species-muted)]">
              Notes &amp; Supplies
            </label>
            <textarea
              id="groom-notes"
              rows={2}
              maxLength={FIELD_LIMITS.groomingNotes}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Shampoo brand, water conditioner dose, nail trimmer tips..."
              className="w-full p-3 rounded-xl border border-black/15 text-sm resize-none"
            />
          </div>

          <label className="inline-flex items-center gap-2.5 min-h-[44px] cursor-pointer">
            <input
              type="checkbox"
              checked={remindersEnabled}
              onChange={(e) => setRemindersEnabled(e.target.checked)}
              className="w-5 h-5 rounded accent-[var(--species-accent)]"
            />
            <span className="text-sm font-medium text-[var(--species-ink)]">
              Countdown reminder alert enabled
            </span>
          </label>
        </form>
      </BottomSheet>
    </div>
  );
}
