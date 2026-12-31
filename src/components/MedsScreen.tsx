import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Camera,
  Check,
  Clock,
  Edit3,
  History,
  Pill,
  Plus,
  Trash2,
  Undo2,
} from 'lucide-react';
import { formatShortDate, formatTime12h, getTodayIso } from '../lib/dateUtils';
import {
  FIELD_LIMITS,
  type DoseLog,
  type MedicalRecord,
  type Medication,
  type MedicationFrequency,
  type Pet,
  type VetAppointment,
  type VetContact,
} from '../types/pet411';
import { BottomSheet } from './BottomSheet';
import { MedicalPhotoScannerSheet } from './MedicalPhotoScannerSheet';

interface MedsScreenProps {
  pet: Pet;
  medications: Medication[];
  doseLogs: DoseLog[];
  vetContacts?: VetContact[];
  onSaveMedication: (
    input: Omit<Medication, 'id' | 'ownerId' | 'lastGivenAt'>,
    existingId?: string,
  ) => Promise<string | undefined | void>;
  onDeleteMedication: (medId: string) => Promise<void>;
  onMarkDoseGiven: (med: Medication, slot: string, notes?: string) => Promise<string | null>;
  onDeleteDoseLog: (logId: string) => Promise<void>;
  onToggleReminder: (med: Medication) => Promise<void>;
  onSaveRecord?: (
    input: Omit<MedicalRecord, 'id' | 'ownerId'>,
    existingId?: string,
  ) => Promise<void>;
  onSaveAppointment?: (
    input: Omit<VetAppointment, 'id' | 'ownerId'>,
    existingId?: string,
  ) => Promise<void>;
  onSaveContact?: (
    input: Omit<VetContact, 'id' | 'ownerId'>,
    existingId?: string,
  ) => Promise<void>;
}

const FREQUENCY_LABELS: Record<MedicationFrequency, string> = {
  once_daily: 'Once daily',
  twice_daily: 'Twice daily',
  every_8h: '3× daily (Every 8 hours)',
  weekly: 'Weekly',
  monthly: 'Monthly',
  as_needed: 'As needed',
};

const DEFAULT_SLOTS: Record<MedicationFrequency, string[]> = {
  once_daily: ['08:00'],
  twice_daily: ['08:00', '20:00'],
  every_8h: ['07:00', '15:00', '23:00'],
  weekly: ['09:00'],
  monthly: ['09:00'],
  as_needed: [],
};

export function MedsScreen({
  pet,
  medications,
  doseLogs,
  vetContacts,
  onSaveMedication,
  onDeleteMedication,
  onMarkDoseGiven,
  onDeleteDoseLog,
  onToggleReminder,
  onSaveRecord,
  onSaveAppointment,
  onSaveContact,
}: MedsScreenProps) {
  const [viewMode, setViewMode] = useState<'schedule' | 'history'>('schedule');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [editingMed, setEditingMed] = useState<Medication | null>(null);
  const [busySlotKey, setBusySlotKey] = useState<string | null>(null);
  const [undoBanner, setUndoBanner] = useState<{ logId: string; label: string } | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState<MedicationFrequency>('once_daily');
  const [doseTimes, setDoseTimes] = useState<string[]>(['08:00']);
  const [startDate, setStartDate] = useState(getTodayIso());
  const [endDate, setEndDate] = useState('');
  const [prescribingVet, setPrescribingVet] = useState('');
  const [instructions, setInstructions] = useState('');
  const [remindersEnabled, setRemindersEnabled] = useState(true);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const todayIso = getTodayIso();

  const petMeds = useMemo(
    () => medications.filter((m) => m.petId === pet.id),
    [medications, pet.id],
  );

  const petLogs = useMemo(
    () =>
      doseLogs
        .filter((l) => l.petId === pet.id)
        .sort((a, b) => b.givenAtIso.localeCompare(a.givenAtIso)),
    [doseLogs, pet.id],
  );

  const todayLogs = useMemo(
    () => petLogs.filter((l) => l.givenDate === todayIso),
    [petLogs, todayIso],
  );

  const openAddSheet = () => {
    setEditingMed(null);
    setName('');
    setDosage('');
    setFrequency('once_daily');
    setDoseTimes(['08:00']);
    setStartDate(getTodayIso());
    setEndDate('');
    setPrescribingVet('');
    setInstructions('');
    setRemindersEnabled(true);
    setActive(true);
    setSheetOpen(true);
  };

  const openEditSheet = (med: Medication) => {
    setEditingMed(med);
    setName(med.name);
    setDosage(med.dosage);
    setFrequency(med.frequency);
    setDoseTimes(med.doseTimes.length > 0 ? med.doseTimes : []);
    setStartDate(med.startDate || getTodayIso());
    setEndDate(med.endDate || '');
    setPrescribingVet(med.prescribingVet || '');
    setInstructions(med.instructions || '');
    setRemindersEnabled(med.remindersEnabled);
    setActive(med.active);
    setSheetOpen(true);
  };

  const handleFrequencyChange = (nextFreq: MedicationFrequency) => {
    setFrequency(nextFreq);
    setDoseTimes(DEFAULT_SLOTS[nextFreq]);
  };

  const handleTimeChange = (idx: number, val: string) => {
    setDoseTimes((prev) => prev.map((t, i) => (i === idx ? val : t)));
  };

  const handleAddTimeSlot = () => {
    if (doseTimes.length >= FIELD_LIMITS.maxDoseTimes) return;
    setDoseTimes((prev) => [...prev, '12:00']);
  };

  const handleRemoveTimeSlot = (idx: number) => {
    setDoseTimes((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !dosage.trim()) return;
    setSaving(true);
    try {
      await onSaveMedication(
        {
          petId: pet.id,
          name: name.trim(),
          dosage: dosage.trim(),
          frequency,
          doseTimes: frequency === 'as_needed' ? [] : doseTimes.filter(Boolean),
          startDate,
          endDate,
          prescribingVet: prescribingVet.trim(),
          instructions: instructions.trim(),
          remindersEnabled,
          active,
        },
        editingMed?.id,
      );
      setSheetOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleMarkGiven = async (med: Medication, slot: string) => {
    const key = `${med.id}_${slot}`;
    setBusySlotKey(key);
    try {
      const logId = await onMarkDoseGiven(med, slot);
      if (logId) {
        setUndoBanner({
          logId,
          label: `Logged ${med.name} (${slot === 'as_needed' ? 'As needed' : formatTime12h(slot)})`,
        });
      }
    } finally {
      setBusySlotKey(null);
    }
  };

  const handleUndo = async () => {
    if (!undoBanner) return;
    const id = undoBanner.logId;
    setUndoBanner(null);
    await onDeleteDoseLog(id);
  };

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[var(--species-ink)]">
            Medicines (Adult-Managed)
          </h1>
          <p className="text-sm text-[var(--species-muted)] mt-0.5">
            Record veterinarian-provided instructions and dose reminders for {pet.name}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="min-h-[48px] px-4 rounded-2xl bg-[#FACC15] text-[#111111] border-2 border-[#111111] text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap hover:bg-[#FDE047] transition-colors"
          >
            <Camera className="w-4 h-4" />
            Scan Rx Label
          </button>
          <button
            type="button"
            onClick={openAddSheet}
            className="min-h-[48px] px-4 rounded-2xl text-white text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap"
            style={{ backgroundColor: 'var(--species-accent)' }}
          >
            <Plus className="w-4 h-4" />
            Add Medicine
          </button>
        </div>
      </div>

      {/* Explicit Veterinarian-Provided Instructions Notice */}
      <div
        role="note"
        className="rounded-2xl bg-[#FEFCE8] border border-amber-300 px-4 py-3 text-sm text-[#111111] leading-relaxed"
      >
        <strong>Veterinarian instructions only:</strong> This adult-only log records prescriptions
        and reminders exactly as provided by your veterinarian. PET411 does not recommend
        treatments or calculate medication dosages.
      </div>

      {/* Segmented View Toggle */}
      <div
        className="inline-flex p-1 rounded-xl border"
        style={{ backgroundColor: 'var(--species-surface-subtle)', borderColor: 'var(--species-border)' }}
      >
        <button
          type="button"
          onClick={() => setViewMode('schedule')}
          className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            viewMode === 'schedule' ? 'bg-white text-[var(--species-ink)] shadow-xs' : 'text-[var(--species-muted)]'
          }`}
        >
          <Pill className="w-3.5 h-3.5" />
          Active Schedule ({petMeds.filter((m) => m.active).length})
        </button>
        <button
          type="button"
          onClick={() => setViewMode('history')}
          className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            viewMode === 'history' ? 'bg-white text-[var(--species-ink)] shadow-xs' : 'text-[var(--species-muted)]'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          Dose History ({petLogs.length})
        </button>
      </div>

      {/* Undo Banner */}
      {undoBanner && (
        <div
          className="rounded-2xl px-4 py-3 flex items-center justify-between gap-3 border"
          style={{ backgroundColor: 'var(--species-accent-soft)', borderColor: 'var(--species-border)' }}
        >
          <span className="text-xs font-semibold" style={{ color: 'var(--species-accent-ink)' }}>
            {undoBanner.label}
          </span>
          <button
            type="button"
            onClick={handleUndo}
            className="min-h-[38px] px-3 rounded-lg bg-white text-xs font-semibold inline-flex items-center gap-1.5 border border-black/10"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Undo
          </button>
        </div>
      )}

      {viewMode === 'schedule' ? (
        petMeds.length === 0 ? (
          <div
            className="bg-white rounded-3xl p-8 border text-center space-y-3"
            style={{ borderColor: 'var(--species-border)' }}
          >
            <Pill className="w-8 h-8 mx-auto text-[var(--species-muted)]" />
            <h2 className="font-display text-base font-bold text-[var(--species-ink)]">
              No medications added for {pet.name}
            </h2>
            <p className="text-xs text-[var(--species-muted)] max-w-sm mx-auto">
              Track daily prescriptions, flea &amp; heartworm preventatives, or vitamin drops with
              scheduled reminders.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="min-h-[46px] px-5 rounded-xl bg-[#FACC15] text-[#111111] border-2 border-[#111111] text-sm font-extrabold inline-flex items-center gap-2 hover:bg-[#FDE047]"
              >
                <Camera className="w-4 h-4" />
                Scan Prescription Label
              </button>
              <button
                type="button"
                onClick={openAddSheet}
                className="min-h-[46px] px-5 rounded-xl text-white text-sm font-semibold inline-flex items-center gap-2"
                style={{ backgroundColor: 'var(--species-accent)' }}
              >
                <Plus className="w-4 h-4" />
                Add Manually
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {petMeds.map((med) => {
              const slots = med.doseTimes.length > 0 ? med.doseTimes : ['as_needed'];
              return (
                <article
                  key={med.id}
                  className="bg-white rounded-3xl p-5 border flex flex-col justify-between gap-4"
                  style={{ borderColor: 'var(--species-border)' }}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="font-display text-base font-bold text-[var(--species-ink)] truncate">
                          {med.name}
                        </h2>
                        <p className="text-xs text-[var(--species-muted)] mt-0.5">
                          {med.dosage} · {FREQUENCY_LABELS[med.frequency]}
                          {!med.active && ' · Paused'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleReminder(med)}
                          aria-label={med.remindersEnabled ? 'Disable reminder' : 'Enable reminder'}
                          title={med.remindersEnabled ? 'Reminders on' : 'Reminders muted'}
                          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-black/5 transition-colors"
                          style={{
                            color: med.remindersEnabled
                              ? 'var(--species-accent)'
                              : 'var(--species-muted)',
                          }}
                        >
                          {med.remindersEnabled ? (
                            <Bell className="w-4 h-4" />
                          ) : (
                            <BellOff className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditSheet(med)}
                          aria-label={`Edit schedule times for ${med.name}`}
                          className="min-h-[40px] px-2.5 rounded-xl border border-black/15 bg-[#FEFCE8] text-[#111111] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#FACC15]/40 transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit Times
                        </button>
                      </div>
                    </div>

                    {med.instructions && (
                      <p className="text-xs text-[var(--species-muted)] leading-relaxed">
                        {med.instructions}
                      </p>
                    )}

                    {(med.prescribingVet || med.startDate) && (
                      <p className="text-[11px] text-[var(--species-muted)] tabular-nums">
                        {med.prescribingVet ? `Prescribed by ${med.prescribingVet}` : ''}
                        {med.prescribingVet && med.startDate ? ' · ' : ''}
                        {med.startDate ? `Started ${formatShortDate(med.startDate)}` : ''}
                        {med.endDate ? ` · Ends ${formatShortDate(med.endDate)}` : ''}
                      </p>
                    )}
                  </div>

                  {/* Dose Action Slots */}
                  <div className="space-y-2 pt-3 border-t border-black/8">
                    {slots.map((slot) => {
                      const key = `${med.id}_${slot}`;
                      const alreadyGiven =
                        slot !== 'as_needed' &&
                        todayLogs.some(
                          (l) => l.medicationId === med.id && l.scheduledSlot === slot,
                        );
                      return (
                        <div
                          key={key}
                          className="flex items-center justify-between gap-3 py-1"
                        >
                          <span className="text-xs font-mono-num font-medium text-[var(--species-ink)] inline-flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-[var(--species-muted)]" />
                            {slot === 'as_needed' ? 'As needed dose' : formatTime12h(slot)}
                          </span>
                          {alreadyGiven ? (
                            <span
                              className="min-h-[42px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                              style={{
                                backgroundColor: 'var(--species-accent-soft)',
                                color: 'var(--species-accent-ink)',
                              }}
                            >
                              <Check className="w-4 h-4" />
                              Given Today
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={!med.active || busySlotKey === key}
                              onClick={() => handleMarkGiven(med, slot)}
                              className="min-h-[46px] px-5 rounded-2xl text-xs font-bold text-white whitespace-nowrap transition-transform active:scale-[0.98] disabled:opacity-50"
                              style={{ backgroundColor: 'var(--species-accent)' }}
                            >
                              {busySlotKey === key ? 'Logging...' : 'Give Dose'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : (
        /* Dose History Log */
        <div
          className="bg-white rounded-3xl border overflow-hidden"
          style={{ borderColor: 'var(--species-border)' }}
        >
          {petLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--species-muted)]">
              No doses logged for {pet.name} yet. Tap &ldquo;Mark as Given&rdquo; on any prescription to record history.
            </div>
          ) : (
            <div className="divide-y divide-black/8">
              {petLogs.map((log) => (
                <div
                  key={log.id}
                  className="px-5 py-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--species-ink)] truncate">
                      {log.medicationName} · {log.dosage}
                    </p>
                    <p className="text-xs text-[var(--species-muted)] mt-0.5 tabular-nums">
                      {formatShortDate(log.givenDate)} · Logged{' '}
                      {new Date(log.givenAtIso).toLocaleTimeString([], {
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                      {log.scheduledSlot && log.scheduledSlot !== 'as_needed'
                        ? ` · Slot ${formatTime12h(log.scheduledSlot)}`
                        : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteDoseLog(log.id)}
                    aria-label="Delete log entry"
                    className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[var(--species-muted)] hover:text-red-700 hover:bg-red-50 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add/Edit Medication Sheet */}
      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editingMed ? `Edit ${editingMed.name}` : `Add Medication for ${pet.name}`}
        footer={
          <div className="flex items-center justify-between gap-3">
            {editingMed ? (
              <button
                type="button"
                onClick={async () => {
                  await onDeleteMedication(editingMed.id);
                  setSheetOpen(false);
                }}
                className="min-h-[48px] px-4 rounded-xl border border-red-200 text-red-700 text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-red-50"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="min-h-[48px] px-4 rounded-xl border border-black/15 text-sm font-medium text-[var(--species-muted)]"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              form="med-form"
              disabled={saving}
              className="flex-1 min-h-[48px] px-5 rounded-xl text-white font-semibold text-sm disabled:opacity-60"
              style={{ backgroundColor: 'var(--species-accent)' }}
            >
              {saving ? 'Saving...' : editingMed ? 'Save Prescription' : 'Save Medication'}
            </button>
          </div>
        }
      >
        <form id="med-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="med-name" className="block text-xs font-semibold text-[var(--species-muted)]">
              Medication or Supplement Name *
            </label>
            <input
              id="med-name"
              type="text"
              required
              maxLength={FIELD_LIMITS.medName}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Apoquel, Heartgard Plus, Calcium + D3"
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label htmlFor="med-dosage" className="block text-xs font-semibold text-[var(--species-muted)]">
                Dosage *
              </label>
              <input
                id="med-dosage"
                type="text"
                required
                maxLength={FIELD_LIMITS.dosage}
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                placeholder="e.g., 16 mg · 1 tablet"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="med-freq" className="block text-xs font-semibold text-[var(--species-muted)]">
                Frequency
              </label>
              <select
                id="med-freq"
                value={frequency}
                onChange={(e) => handleFrequencyChange(e.target.value as MedicationFrequency)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm bg-white"
              >
                {Object.entries(FREQUENCY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {frequency !== 'as_needed' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--species-muted)]">
                  Scheduled Dose Times
                </span>
                {doseTimes.length < FIELD_LIMITS.maxDoseTimes && (
                  <button
                    type="button"
                    onClick={handleAddTimeSlot}
                    className="text-xs font-semibold underline"
                    style={{ color: 'var(--species-accent-ink)' }}
                  >
                    + Add time
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {doseTimes.map((t, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <input
                      type="time"
                      value={t}
                      onChange={(e) => handleTimeChange(idx, e.target.value)}
                      className="min-h-[44px] px-3 rounded-xl border border-black/15 text-sm font-mono-num"
                    />
                    {doseTimes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveTimeSlot(idx)}
                        aria-label="Remove dose time"
                        className="min-h-[44px] min-w-[36px] text-xs text-red-700"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label htmlFor="med-start" className="block text-xs font-semibold text-[var(--species-muted)]">
                Start Date
              </label>
              <input
                id="med-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-xl border border-black/15 text-sm font-mono-num"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="med-end" className="block text-xs font-semibold text-[var(--species-muted)]">
                End Date (optional)
              </label>
              <input
                id="med-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-xl border border-black/15 text-sm font-mono-num"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="med-vet" className="block text-xs font-semibold text-[var(--species-muted)]">
              Prescribing Veterinarian
            </label>
            <input
              id="med-vet"
              type="text"
              maxLength={FIELD_LIMITS.prescribingVet}
              value={prescribingVet}
              onChange={(e) => setPrescribingVet(e.target.value)}
              placeholder="e.g., Dr. Hannah Cho"
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="med-instructions" className="block text-xs font-semibold text-[var(--species-muted)]">
              Administration Instructions
            </label>
            <textarea
              id="med-instructions"
              rows={2}
              maxLength={FIELD_LIMITS.instructions}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Give with food, shake suspension well, keep refrigerated..."
              className="w-full p-3 rounded-xl border border-black/15 text-sm resize-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <label className="inline-flex items-center gap-2.5 min-h-[44px] cursor-pointer">
              <input
                type="checkbox"
                checked={remindersEnabled}
                onChange={(e) => setRemindersEnabled(e.target.checked)}
                className="w-5 h-5 rounded accent-[var(--species-accent)]"
              />
              <span className="text-sm font-medium text-[var(--species-ink)]">
                Reminder alerts enabled
              </span>
            </label>
            {editingMed && (
              <label className="inline-flex items-center gap-2.5 min-h-[44px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="w-5 h-5 rounded accent-[var(--species-accent)]"
                />
                <span className="text-sm font-medium text-[var(--species-ink)]">
                  Active prescription
                </span>
              </label>
            )}
          </div>
        </form>
      </BottomSheet>

      <MedicalPhotoScannerSheet
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        mode="medication_label"
        pet={pet}
        existingContacts={vetContacts}
        onSaveMedication={onSaveMedication}
        onSaveRecord={onSaveRecord}
        onSaveAppointment={onSaveAppointment}
        onSaveContact={onSaveContact}
      />
    </div>
  );
}
