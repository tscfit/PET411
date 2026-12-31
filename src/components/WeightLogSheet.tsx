import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Plus, Scale, Trash2, TrendingUp } from 'lucide-react';
import { formatShortDate, getTodayIso } from '../lib/dateUtils';
import {
  computeWeightDelta,
  deleteWeightLogEntry,
  loadWeightLog,
  saveWeightLogEntry,
  type WeightLogEntry,
} from '../lib/weightLog';
import type { Pet, WeightUnit } from '../types/pet411';
import { BottomSheet } from './BottomSheet';

interface WeightLogSheetProps {
  open: boolean;
  onClose: () => void;
  pet: Pet;
  /** Account UID or 'demo' — keeps real account records completely separate from demo records */
  scopeId: string;
  /** Optional external entries override (used in isolated Demo Mode) */
  externalEntries?: WeightLogEntry[];
  onExternalAdd?: (entry: Omit<WeightLogEntry, 'id' | 'createdAtIso'>) => Promise<void> | void;
  onExternalDelete?: (entryId: string) => Promise<void> | void;
  /** Persist updated measured weight back to the pet profile when signed in */
  onUpdatePetWeight?: (weight: number, unit: WeightUnit) => Promise<void>;
}

export function WeightLogSheet({
  open,
  onClose,
  pet,
  scopeId,
  externalEntries,
  onExternalAdd,
  onExternalDelete,
  onUpdatePetWeight,
}: WeightLogSheetProps) {
  const [localEntries, setLocalEntries] = useState<WeightLogEntry[]>([]);
  const [weightInput, setWeightInput] = useState('');
  const [unit, setUnit] = useState<WeightUnit>(pet.weightUnit || 'lb');
  const [measuredDate, setMeasuredDate] = useState(getTodayIso());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedBanner, setSavedBanner] = useState('');

  const entries = externalEntries ?? localEntries;

  useEffect(() => {
    if (!open) return;
    setUnit(pet.weightUnit || 'lb');
    setMeasuredDate(getTodayIso());
    setWeightInput(pet.weight > 0 ? String(pet.weight) : '');
    setNote('');
    setError('');
    setSavedBanner('');
    if (!externalEntries) {
      setLocalEntries(
        loadWeightLog(scopeId, pet.id, { weight: pet.weight, unit: pet.weightUnit || 'lb' }),
      );
    }
  }, [open, pet.id, pet.weight, pet.weightUnit, scopeId, externalEntries]);

  const deltaInfo = useMemo(() => computeWeightDelta(entries), [entries]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const parsed = Number(weightInput);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 2500) {
      setError('Please enter a valid measured weight greater than 0.');
      return;
    }

    const roundedWeight = Math.round(parsed * 100) / 100;
    const entryInput: Omit<WeightLogEntry, 'id' | 'createdAtIso'> = {
      petId: pet.id,
      weight: roundedWeight,
      unit,
      measuredDate: measuredDate || getTodayIso(),
      note: note.trim().slice(0, 140),
    };

    setSaving(true);
    setError('');
    setSavedBanner('');
    try {
      if (onUpdatePetWeight) {
        await onUpdatePetWeight(roundedWeight, unit);
      }
      if (onExternalAdd) {
        await onExternalAdd(entryInput);
      } else {
        const next = saveWeightLogEntry(scopeId, entryInput);
        setLocalEntries(next);
      }
      setNote('');
      setSavedBanner(`Saved ${roundedWeight} ${unit} for ${pet.name}.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save this measurement right now. Your input is still here—please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (entryId: string) => {
    if (saving) return;
    if (onExternalDelete) {
      await onExternalDelete(entryId);
    } else {
      const next = deleteWeightLogEntry(scopeId, pet.id, entryId);
      setLocalEntries(next);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={`Weight Log · ${pet.name}`}
      footer={
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-5 rounded-xl border border-white/20 text-sm font-semibold text-white hover:bg-white/10"
          >
            Done
          </button>
          <button
            type="submit"
            form="weight-log-form"
            disabled={saving}
            className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#FACC15] text-[#111111] font-extrabold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#FDE047] disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Measured Weight'}
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Clear health & measurement accuracy note */}
        <div className="rounded-2xl bg-[#FEFCE8] border border-amber-300 p-4 text-sm text-[#111111] leading-relaxed">
          <p className="font-bold flex items-center gap-2">
            <Scale className="w-4 h-4 text-amber-700 shrink-0" />
            Record measured weight and track changes
          </p>
          <p className="text-sm text-[#3F3F46] mt-1">
            Use a scale at home or your vet clinic for accurate readings. Photos cannot reliably
            measure weight—share unexpected weight changes with your veterinarian.
          </p>
        </div>

        {/* Summary readout */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl bg-black/5 border border-black/10 p-4">
            <p className="text-sm font-semibold text-[#52525B]">Latest Measured Weight</p>
            <p className="font-display text-2xl font-extrabold text-[#111111] mt-1 tabular-nums">
              {entries[0]
                ? `${entries[0].weight} ${entries[0].unit}`
                : pet.weight > 0
                  ? `${pet.weight} ${pet.weightUnit}`
                  : 'Not recorded yet'}
            </p>
          </div>
          <div className="rounded-2xl bg-black/5 border border-black/10 p-4">
            <p className="text-sm font-semibold text-[#52525B] flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-amber-700" />
              Recent Change
            </p>
            <p className="text-base font-bold text-[#111111] mt-1.5 leading-snug">
              {deltaInfo ? deltaInfo.label : 'Log 2+ weights to compare'}
            </p>
          </div>
        </div>

        {/* Add measurement form */}
        <form id="weight-log-form" onSubmit={handleSave} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="wl-weight" className="block text-sm font-semibold text-[#27272A]">
                Measured Weight *
              </label>
              <input
                id="wl-weight"
                type="number"
                inputMode="decimal"
                step="0.05"
                min="0.01"
                max="2500"
                required
                value={weightInput}
                onChange={(e) => {
                  setWeightInput(e.target.value);
                  if (error) setError('');
                }}
                placeholder="e.g., 24.5"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-black/20 text-base font-semibold bg-white text-[#111111]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="wl-unit" className="block text-sm font-semibold text-[#27272A]">
                Unit
              </label>
              <select
                id="wl-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value as WeightUnit)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-black/20 text-base font-semibold bg-white text-[#111111]"
              >
                <option value="lb">Pounds (lb)</option>
                <option value="kg">Kilograms (kg)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="wl-date" className="block text-sm font-semibold text-[#27272A]">
                Date Measured
              </label>
              <input
                id="wl-date"
                type="date"
                value={measuredDate}
                onChange={(e) => setMeasuredDate(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-black/20 text-base bg-white text-[#111111]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="wl-note" className="block text-sm font-semibold text-[#27272A]">
              Scale Note (optional)
            </label>
            <input
              id="wl-note"
              type="text"
              maxLength={140}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Vet lobby scale, before breakfast, or home scale"
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-black/20 text-base bg-white text-[#111111]"
            />
          </div>

          {error && (
            <p
              className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm font-semibold text-red-800"
              role="alert"
            >
              {error}
            </p>
          )}
          {savedBanner && (
            <p
              className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-sm font-semibold text-emerald-900"
              role="status"
            >
              {savedBanner}
            </p>
          )}
        </form>

        {/* Recorded History */}
        <section className="space-y-2.5 pt-2 border-t border-black/10">
          <h3 className="font-display text-base font-bold text-[#111111]">
            Recorded History ({entries.length})
          </h3>
          {entries.length === 0 ? (
            <p className="text-sm text-[#52525B] py-4 text-center rounded-2xl bg-black/5">
              No measured weights logged for {pet.name} yet. Add your first scale reading above.
            </p>
          ) : (
            <ul className="divide-y divide-black/10 rounded-2xl border border-black/10 bg-white overflow-hidden">
              {entries.map((entry) => (
                <li
                  key={entry.id}
                  className="px-4 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-base font-bold text-[#111111] tabular-nums">
                      {entry.weight} {entry.unit}
                    </p>
                    <p className="text-sm text-[#52525B] flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {formatShortDate(entry.measuredDate)}
                      </span>
                      {entry.note && <span>· {entry.note}</span>}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDelete(entry.id)}
                    aria-label={`Remove ${entry.weight} ${entry.unit} entry from ${entry.measuredDate}`}
                    className="min-h-[48px] min-w-[48px] rounded-xl flex items-center justify-center text-[#52525B] hover:bg-red-50 hover:text-red-700 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </BottomSheet>
  );
}
