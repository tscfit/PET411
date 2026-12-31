import { getTodayIso } from './dateUtils';
import type { WeightUnit } from '../types/pet411';

export interface WeightLogEntry {
  id: string;
  petId: string;
  weight: number;
  unit: WeightUnit;
  measuredDate: string; // YYYY-MM-DD
  note: string;
  createdAtIso: string;
}

const STORAGE_PREFIX = 'pet411_weight_log_v1_';
const MAX_ENTRIES_PER_PET = 80;

function getStorageKey(scopeId: string, petId: string): string {
  return `${STORAGE_PREFIX}${scopeId}_${petId}`;
}

export function loadWeightLog(
  scopeId: string,
  petId: string,
  fallbackCurrentWeight?: { weight: number; unit: WeightUnit },
): WeightLogEntry[] {
  if (!scopeId || !petId) return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(scopeId, petId));
    if (raw) {
      const parsed = JSON.parse(raw) as WeightLogEntry[];
      if (Array.isArray(parsed)) {
        return parsed
          .filter(
            (e) =>
              e &&
              typeof e.id === 'string' &&
              e.petId === petId &&
              typeof e.weight === 'number' &&
              Number.isFinite(e.weight) &&
              e.weight > 0,
          )
          .sort((a, b) =>
            b.measuredDate.localeCompare(a.measuredDate) ||
            b.createdAtIso.localeCompare(a.createdAtIso),
          );
      }
    }
  } catch {
    // Ignore storage read issues
  }

  // If no history entries exist yet, show the pet's saved baseline weight cleanly if present
  if (fallbackCurrentWeight && fallbackCurrentWeight.weight > 0) {
    return [
      {
        id: `baseline_${petId}`,
        petId,
        weight: fallbackCurrentWeight.weight,
        unit: fallbackCurrentWeight.unit,
        measuredDate: getTodayIso(),
        note: 'Recorded on pet profile',
        createdAtIso: new Date().toISOString(),
      },
    ];
  }
  return [];
}

export function saveWeightLogEntry(
  scopeId: string,
  entry: Omit<WeightLogEntry, 'id' | 'createdAtIso'>,
): WeightLogEntry[] {
  const existing = loadWeightLog(scopeId, entry.petId);
  const newEntry: WeightLogEntry = {
    ...entry,
    id: `wl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    createdAtIso: new Date().toISOString(),
  };

  // Drop synthetic baseline placeholder once a real log entry is added
  const cleaned = existing.filter((item) => item.id !== `baseline_${entry.petId}`);
  const next = [newEntry, ...cleaned]
    .sort(
      (a, b) =>
        b.measuredDate.localeCompare(a.measuredDate) ||
        b.createdAtIso.localeCompare(a.createdAtIso),
    )
    .slice(0, MAX_ENTRIES_PER_PET);

  try {
    window.localStorage.setItem(getStorageKey(scopeId, entry.petId), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function deleteWeightLogEntry(
  scopeId: string,
  petId: string,
  entryId: string,
): WeightLogEntry[] {
  const existing = loadWeightLog(scopeId, petId);
  const next = existing.filter((item) => item.id !== entryId);
  try {
    window.localStorage.setItem(getStorageKey(scopeId, petId), JSON.stringify(next));
  } catch {
    // Ignore storage issues
  }
  return next;
}

export function computeWeightDelta(entries: WeightLogEntry[]): {
  delta: number;
  unit: WeightUnit;
  label: string;
} | null {
  if (entries.length < 2) return null;
  const latest = entries[0];
  const previous = entries[1];
  const prevInLatestUnit =
    previous.unit === latest.unit
      ? previous.weight
      : latest.unit === 'lb'
        ? previous.weight * 2.20462
        : previous.weight / 2.20462;
  const diff = Number((latest.weight - prevInLatestUnit).toFixed(2));
  if (Math.abs(diff) < 0.01) {
    return { delta: 0, unit: latest.unit, label: `Steady (0 ${latest.unit})` };
  }
  const sign = diff > 0 ? '+' : '';
  return {
    delta: diff,
    unit: latest.unit,
    label: `${sign}${diff} ${latest.unit} since ${previous.measuredDate}`,
  };
}
