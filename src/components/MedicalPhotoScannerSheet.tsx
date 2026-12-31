import React, { useEffect, useId, useState } from 'react';
import {
  Calendar,
  Camera,
  Check,
  Clock,
  FileText,
  Phone,
  Pill,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { authedApiFetch } from '../lib/aiAuthFetch';
import { formatShortDate, formatTime12h, generateSafeId, getTodayIso } from '../lib/dateUtils';
import {
  formatBytes,
  isSupportedImageFile,
  normalizeImageFile,
  saveMediaFile,
} from '../lib/mediaVault';
import { getSpeciesDisplayName } from '../lib/speciesThemes';
import {
  FIELD_LIMITS,
  type MedicalPhotoScanResult,
  type MedicalRecord,
  type Medication,
  type MedicationFrequency,
  type Pet,
  type ScannedMedicationItem,
  type VetAppointment,
  type VetContact,
} from '../types/pet411';
import { BottomSheet } from './BottomSheet';
import { PetCameraModal } from './PetCameraModal';

interface EditableScannedMed extends ScannedMedicationItem {
  savedId?: string;
  dirty?: boolean;
  saving?: boolean;
  savedJustNow?: boolean;
}

const FREQUENCY_OPTIONS: Array<{ value: MedicationFrequency; label: string; defaultTimes: string[] }> = [
  { value: 'once_daily', label: '1× Daily', defaultTimes: ['08:00'] },
  { value: 'twice_daily', label: '2× Daily', defaultTimes: ['08:00', '20:00'] },
  { value: 'every_8h', label: '3× Daily (Every 8h)', defaultTimes: ['07:00', '15:00', '23:00'] },
  { value: 'weekly', label: 'Weekly', defaultTimes: ['09:00'] },
  { value: 'monthly', label: 'Monthly', defaultTimes: ['09:00'] },
  { value: 'as_needed', label: 'As Needed', defaultTimes: [] },
];

interface MedicalPhotoScannerSheetProps {
  open: boolean;
  onClose: () => void;
  mode: 'medication_label' | 'medical_record';
  pet: Pet;
  existingContacts?: VetContact[];
  onSaveMedication: (
    input: Omit<Medication, 'id' | 'ownerId' | 'lastGivenAt'>,
    existingId?: string,
  ) => Promise<string | undefined | void>;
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

export function MedicalPhotoScannerSheet({
  open,
  onClose,
  mode,
  pet,
  existingContacts = [],
  onSaveMedication,
  onSaveRecord,
  onSaveAppointment,
  onSaveContact,
}: MedicalPhotoScannerSheetProps) {
  const uploadInputId = useId();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [sizeInfo, setSizeInfo] = useState('');
  const [scanning, setScanning] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [scanSummary, setScanSummary] = useState('');
  const [scannedMeds, setScannedMeds] = useState<EditableScannedMed[]>([]);
  const [addedItems, setAddedItems] = useState<string[]>([]);

  useEffect(() => {
    if (!open) {
      setCameraOpen(false);
      setPreviewUrl('');
      setSizeInfo('');
      setScanning(false);
      setErrorMsg('');
      setScanSummary('');
      setScannedMeds([]);
      setAddedItems([]);
    }
  }, [open]);

  const handlePhotoSelected = async (rawFile: File) => {
    if (!isSupportedImageFile(rawFile)) {
      setErrorMsg('Please select a clear JPG, PNG, or WebP picture.');
      return;
    }

    setScanning(true);
    setErrorMsg('');
    setScanSummary('');
    setScannedMeds([]);
    setAddedItems([]);

    try {
      // Minimize picture independently while keeping medical label text sharp & readable
      const minimized = await normalizeImageFile(rawFile, {
        maxDimension: 1350,
        targetBytes: 240 * 1024,
      });

      setPreviewUrl(minimized.dataUrl);
      setSizeInfo(
        minimized.originalBytes > minimized.minimizedBytes + 1024
          ? `Minimized ${formatBytes(minimized.originalBytes)} → ${formatBytes(minimized.minimizedBytes)}`
          : formatBytes(minimized.minimizedBytes),
      );

      // Call server-side Gemini Vision reader with verified Firebase auth token
      const res = await authedApiFetch('/api/pet-ai/scan-medical-photo', {
        method: 'POST',
        body: JSON.stringify({
          imageBase64: minimized.dataUrl,
          mimeType: minimized.mimeType,
          mode,
          petName: pet.name,
          petSpecies: getSpeciesDisplayName(pet.species, pet.customSpecies),
          todayIso: getTodayIso(),
        }),
      });

      const data = (await res.json()) as {
        scan?: MedicalPhotoScanResult;
        error?: string;
      };

      if (!res.ok || !data.scan) {
        throw new Error(data.error || 'Could not read this medical picture. Try a brighter, closer shot.');
      }

      const scan = data.scan;
      setScanSummary(scan.documentSummary);

      const savedSummary: string[] = [];

      // 1. Automatically add every detected medication into the pet's daily medication schedule!
      const autoSavedMeds: EditableScannedMed[] = [];
      for (const med of scan.medications) {
        const savedId = await onSaveMedication({
          petId: pet.id,
          name: med.name,
          dosage: med.dosage,
          frequency: med.frequency,
          doseTimes: med.frequency === 'as_needed' ? [] : med.doseTimes,
          startDate: med.startDate || getTodayIso(),
          endDate: med.endDate || '',
          prescribingVet: med.prescribingVet || '',
          instructions: med.instructions || '',
          remindersEnabled: true,
          active: true,
        });
        autoSavedMeds.push({
          ...med,
          savedId: typeof savedId === 'string' ? savedId : undefined,
          dirty: false,
          saving: false,
          savedJustNow: false,
        });
      }
      setScannedMeds(autoSavedMeds);

      if (autoSavedMeds.length > 0) {
        savedSummary.push(
          `${autoSavedMeds.length} ${autoSavedMeds.length === 1 ? 'medication' : 'medications'} added to ${pet.name}’s daily schedule`,
        );
      }

      // 2. Automatically save the minimized photo & extracted Medical Record to the Medical Vault
      if (onSaveRecord && (scan.record || mode === 'medical_record')) {
        const localId = generateSafeId('doc');
        await saveMediaFile(localId, minimized.file, minimized.file.name, minimized.mimeType);

        const rec = scan.record;
        const fallbackTitle =
          autoSavedMeds.length > 0
            ? `${autoSavedMeds[0].name} Prescription Label`
            : `Scanned Medical Record (${formatShortDate(getTodayIso())})`;

        await onSaveRecord({
          petId: pet.id,
          title: rec?.title || fallbackTitle,
          category: rec?.category || (mode === 'medication_label' ? 'prescription' : 'exam_photo'),
          recordDate: rec?.recordDate || getTodayIso(),
          nextDueDate: rec?.nextDueDate || '',
          clinicName: rec?.clinicName || autoSavedMeds[0]?.prescribingVet || '',
          notes: rec?.notes || scan.documentSummary,
          attachmentLocalId: localId,
          attachmentName: minimized.file.name.slice(0, FIELD_LIMITS.attachmentName),
          attachmentMime: minimized.mimeType.slice(0, FIELD_LIMITS.attachmentMime),
          attachmentSize: minimized.minimizedBytes,
        });
        savedSummary.push(`Medical record saved with minimized photo`);
      }

      // 3. Automatically add any printed future follow-up vet appointment
      if (onSaveAppointment && scan.appointment) {
        await onSaveAppointment({
          petId: pet.id,
          title: scan.appointment.title,
          clinicName: scan.appointment.clinicName,
          vetName: scan.appointment.vetName,
          date: scan.appointment.date,
          time: scan.appointment.time || '10:00',
          status: 'upcoming',
          remindersEnabled: true,
          notes: scan.appointment.notes,
        });
        savedSummary.push(
          `Vet visit added: ${scan.appointment.title} (${formatShortDate(scan.appointment.date)})`,
        );
      }

      // 4. Automatically add vet clinic contact if printed and not already saved
      if (onSaveContact && scan.vetContact) {
        const normPhone = scan.vetContact.phone.replace(/\D/g, '');
        const alreadyExists = existingContacts.some(
          (c) =>
            c.clinicName.toLowerCase() === scan.vetContact!.clinicName.toLowerCase() ||
            (normPhone.length >= 7 && c.phone.replace(/\D/g, '') === normPhone),
        );
        if (!alreadyExists) {
          await onSaveContact({
            clinicName: scan.vetContact.clinicName,
            doctorName: scan.vetContact.doctorName,
            phone: scan.vetContact.phone,
            email: scan.vetContact.email,
            address: scan.vetContact.address,
            hours: scan.vetContact.hours,
            isEmergency: scan.vetContact.isEmergency,
            notes: 'Added from scanned medical photo',
          });
          savedSummary.push(`Vet contact added: ${scan.vetContact.clinicName}`);
        }
      }

      if (savedSummary.length === 0) {
        setErrorMsg(
          'We read the picture, but no medications or medical record details were detected. Try a closer photo of the text.',
        );
      } else {
        setAddedItems(savedSummary);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to scan this medical photo right now.',
      );
    } finally {
      setScanning(false);
    }
  };

  const updateMedField = (
    idx: number,
    updater: (med: EditableScannedMed) => EditableScannedMed,
  ) => {
    setScannedMeds((prev) =>
      prev.map((m, i) => (i === idx ? { ...updater(m), dirty: true, savedJustNow: false } : m)),
    );
  };

  const handleSaveEditedMed = async (idx: number) => {
    const med = scannedMeds[idx];
    if (!med) return;
    setScannedMeds((prev) => prev.map((m, i) => (i === idx ? { ...m, saving: true } : m)));
    try {
      const cleanTimes = med.frequency === 'as_needed' ? [] : med.doseTimes.filter(Boolean);
      const savedId = await onSaveMedication(
        {
          petId: pet.id,
          name: med.name.trim() || 'Medication',
          dosage: med.dosage.trim() || '1 dose',
          frequency: med.frequency,
          doseTimes: cleanTimes,
          startDate: med.startDate || getTodayIso(),
          endDate: med.endDate || '',
          prescribingVet: med.prescribingVet.trim(),
          instructions: med.instructions.trim(),
          remindersEnabled: true,
          active: true,
        },
        med.savedId,
      );
      setScannedMeds((prev) =>
        prev.map((m, i) =>
          i === idx
            ? {
                ...m,
                savedId: typeof savedId === 'string' ? savedId : m.savedId,
                saving: false,
                dirty: false,
                savedJustNow: true,
              }
            : m,
        ),
      );
    } catch {
      setScannedMeds((prev) => prev.map((m, i) => (i === idx ? { ...m, saving: false } : m)));
      setErrorMsg('Could not update that medication schedule.');
    }
  };

  const titleText =
    mode === 'medication_label'
      ? `Scan Medicine Label for ${pet.name}`
      : `Add Medical Info by Picture`;

  const subtitleText =
    mode === 'medication_label'
      ? 'Reads prescription bottles & boxes, adds to daily schedule, and lets you customize every dose time'
      : 'Reads vet records, vaccine cards, labs & Rx labels — auto-adds records, vet contacts, visits & daily meds';

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        title={titleText}
        subtitle={subtitleText}
        maxWidthClass="lg:max-w-2xl"
        footer={
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-[var(--species-muted)]">
              {scannedMeds.some((m) => m.dirty)
                ? 'Tap “Update Daily Times” to save your custom times'
                : addedItems.length > 0
                  ? 'Everything is already saved to PET411'
                  : 'Adult-Only Medical Scanner'}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-5 rounded-xl bg-[#111111] text-[#FACC15] text-sm font-extrabold whitespace-nowrap"
            >
              Done
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <input
            id={uploadInputId}
            type="file"
            accept="image/*"
            onClick={(e) => {
              e.currentTarget.value = '';
            }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handlePhotoSelected(f);
            }}
            className="sr-only"
          />

          {/* Capture / Upload Card */}
          <div className="rounded-2xl bg-[#111111] text-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-display text-sm font-extrabold text-[#FACC15] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  {mode === 'medication_label'
                    ? 'Snap or Upload Medication Bottle / Label'
                    : 'Snap or Upload Any Vet Record or Rx Label'}
                </p>
                <p className="text-xs text-white/75 mt-0.5">
                  Auto-reads dosages &amp; daily schedule, minimizes the image for space, and lets
                  you adjust times to fit your day.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => setCameraOpen(true)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#FACC15] hover:bg-[#FDE047] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors"
                >
                  <Camera className="w-4 h-4" />
                  Take Photo
                </button>
                <label
                  htmlFor={uploadInputId}
                  className={`min-h-[44px] px-4 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    scanning ? 'opacity-60 pointer-events-none' : ''
                  }`}
                >
                  <Upload className="w-4 h-4 text-[#FACC15]" />
                  Upload Picture
                </label>
              </div>
            </div>

            {previewUrl && (
              <div className="flex items-center gap-3 pt-2 border-t border-white/10">
                <img
                  src={previewUrl}
                  alt="Scanned medical picture"
                  className="w-16 h-16 rounded-xl object-cover border border-white/20 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white">
                    {scanning
                      ? 'Reading medical text & building daily schedule...'
                      : scanSummary || 'Picture captured'}
                  </p>
                  {sizeInfo && (
                    <p className="text-[11px] text-[#FACC15] font-mono-num mt-0.5">{sizeInfo}</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {scanning && (
            <div className="rounded-2xl p-5 bg-[#FEF9C3] border border-[#EAB308]/40 text-center space-y-1.5">
              <Sparkles className="w-6 h-6 mx-auto text-[#111111] animate-pulse" />
              <p className="font-display text-sm font-extrabold text-[#111111]">
                Reading your medical picture...
              </p>
              <p className="text-xs text-[#52524B]">
                Extracting medication label instructions, daily dose times, and record details.
              </p>
            </div>
          )}

          {errorMsg && (
            <p
              className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5"
              role="alert"
            >
              {errorMsg}
            </p>
          )}

          {/* Auto-Added Confirmation Strip */}
          {addedItems.length > 0 && (
            <div className="rounded-2xl p-3.5 bg-emerald-50 border border-emerald-200 space-y-1.5">
              <p className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-700" />
                Automatically Added to {pet.name}’s Medical Care
              </p>
              <ul className="space-y-1 text-xs text-emerald-800 pl-5 list-disc">
                {addedItems.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Editable Daily Schedule for Each Auto-Added Medication! */}
          {scannedMeds.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-extrabold text-[#111111] flex items-center gap-1.5">
                  <Pill className="w-4 h-4" />
                  Customize Daily Schedule Times
                </h3>
                <span className="text-[11px] font-semibold text-[#52524B]">
                  Set times that fit your routine
                </span>
              </div>

              {scannedMeds.map((med, idx) => (
                <div
                  key={med.savedId || `${med.name}_${idx}`}
                  className="rounded-2xl border-2 border-[#111111]/15 bg-white p-4 space-y-3.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-[#52524B]">
                        Medication Name
                      </label>
                      <input
                        type="text"
                        maxLength={FIELD_LIMITS.medName}
                        value={med.name}
                        onChange={(e) =>
                          updateMedField(idx, (m) => ({ ...m, name: e.target.value }))
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl border border-black/15 text-sm font-semibold"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-[#52524B]">
                        Dosage
                      </label>
                      <input
                        type="text"
                        maxLength={FIELD_LIMITS.dosage}
                        value={med.dosage}
                        onChange={(e) =>
                          updateMedField(idx, (m) => ({ ...m, dosage: e.target.value }))
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl border border-black/15 text-sm"
                      />
                    </div>
                  </div>

                  {/* Frequency Picker (e.g. 1x, 2x, 3x Daily) */}
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-bold text-[#52524B]">
                      How Often? (changes daily dose slots)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {FREQUENCY_OPTIONS.map((opt) => {
                        const active = med.frequency === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              updateMedField(idx, (m) => ({
                                ...m,
                                frequency: opt.value,
                                doseTimes: opt.defaultTimes,
                              }))
                            }
                            className={`min-h-[36px] px-2.5 rounded-xl text-xs font-bold border transition-colors ${
                              active
                                ? 'bg-[#111111] text-[#FACC15] border-[#111111]'
                                : 'bg-white text-[#111111] border-black/15 hover:bg-[#FEFCE8]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* User-Editable Daily Dose Times (e.g. 3 custom times for 3x/day!) */}
                  {med.frequency !== 'as_needed' && (
                    <div className="space-y-2 rounded-xl bg-[#FEFCE8] border border-[#EAB308]/35 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#111111] inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          Your Daily Dose Times ({med.doseTimes.length}×/day)
                        </span>
                        {med.doseTimes.length < FIELD_LIMITS.maxDoseTimes && (
                          <button
                            type="button"
                            onClick={() =>
                              updateMedField(idx, (m) => ({
                                ...m,
                                doseTimes: [...m.doseTimes, '12:00'],
                              }))
                            }
                            className="min-h-[32px] px-2.5 rounded-lg bg-[#111111] text-[#FACC15] text-[11px] font-extrabold inline-flex items-center gap-1"
                          >
                            <Plus className="w-3 h-3" />
                            Add Time
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {med.doseTimes.map((timeVal, tIdx) => (
                          <div
                            key={tIdx}
                            className="flex items-center gap-1.5 bg-white rounded-xl border border-black/15 px-2.5 py-1.5"
                          >
                            <span className="text-[11px] font-bold text-[#52524B] shrink-0">
                              #{tIdx + 1}
                            </span>
                            <input
                              type="time"
                              aria-label={`Dose ${tIdx + 1} time for ${med.name}`}
                              value={timeVal}
                              onChange={(e) =>
                                updateMedField(idx, (m) => ({
                                  ...m,
                                  doseTimes: m.doseTimes.map((old, i) =>
                                    i === tIdx ? e.target.value : old,
                                  ),
                                }))
                              }
                              className="flex-1 min-w-0 text-xs font-mono-num font-bold text-[#111111] bg-transparent focus:outline-none"
                            />
                            {med.doseTimes.length > 1 && (
                              <button
                                type="button"
                                aria-label={`Remove dose time ${tIdx + 1}`}
                                onClick={() =>
                                  updateMedField(idx, (m) => ({
                                    ...m,
                                    doseTimes: m.doseTimes.filter((_, i) => i !== tIdx),
                                  }))
                                }
                                className="p-1 text-black/45 hover:text-red-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                      <p className="text-[11px] text-[#52524B]">
                        Scheduled at:{' '}
                        <span className="font-mono-num font-bold text-[#111111]">
                          {med.doseTimes.map((t) => formatTime12h(t)).join(' · ')}
                        </span>
                      </p>
                    </div>
                  )}

                  {med.instructions && (
                    <p className="text-xs text-[#52524B] leading-relaxed">
                      <span className="font-bold text-[#111111]">Label notes:</span>{' '}
                      {med.instructions}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" />
                      {med.dirty
                        ? 'Unsaved time edits'
                        : med.savedJustNow
                          ? 'Daily schedule updated!'
                          : 'Active in Daily Schedule & Home Widget'}
                    </span>
                    <button
                      type="button"
                      disabled={med.saving || !med.dirty}
                      onClick={() => void handleSaveEditedMed(idx)}
                      className="min-h-[40px] px-4 rounded-xl bg-[#FACC15] text-[#111111] border border-[#111111] text-xs font-extrabold hover:bg-[#FDE047] disabled:opacity-45 transition-colors whitespace-nowrap"
                    >
                      {med.saving ? 'Saving...' : 'Update Daily Times'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Helpful hint when empty */}
          {!previewUrl && !scanning && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="p-3 rounded-2xl bg-[#FEFCE8] border border-black/10 space-y-1">
                <Pill className="w-4 h-4 text-[#111111]" />
                <p className="font-bold text-[#111111]">Rx Labels → Daily Meds</p>
                <p className="text-[#52524B]">
                  Reads dosage &amp; 1×/2×/3× daily schedules and lets you set your own times.
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-[#FEFCE8] border border-black/10 space-y-1">
                <FileText className="w-4 h-4 text-[#111111]" />
                <p className="font-bold text-[#111111]">Vaccines &amp; Labs</p>
                <p className="text-[#52524B]">
                  Saves minimized record photos with dates, clinics, and booster due dates.
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-[#FEFCE8] border border-black/10 space-y-1">
                <div className="flex items-center gap-1.5 text-[#111111]">
                  <Calendar className="w-4 h-4" />
                  <Phone className="w-3.5 h-3.5" />
                </div>
                <p className="font-bold text-[#111111]">Visits &amp; Vet Clinics</p>
                <p className="text-[#52524B]">
                  Picks up follow-up appointment dates and clinic phone numbers automatically.
                </p>
              </div>
            </div>
          )}
        </div>
      </BottomSheet>

      <PetCameraModal
        open={cameraOpen}
        title={mode === 'medication_label' ? 'Take Picture of Medicine Label' : 'Take Picture of Medical Record'}
        subtitle="Hold steady in good light so PET411 can read all text clearly"
        onClose={() => setCameraOpen(false)}
        onCapture={handlePhotoSelected}
      />
    </>
  );
}
