import React, { useEffect, useRef, useState } from 'react';
import { Camera, Lock, Trash2, Upload } from 'lucide-react';
import { authedApiFetch } from '../lib/aiAuthFetch';
import { generateSafeId } from '../lib/dateUtils';
import {
  compressImageForCloudSync,
  formatBytes,
  isSupportedImageFile,
  saveMediaFile,
} from '../lib/mediaVault';
import {
  nativePhotoToFile,
  pickNativeAndroidPhotos,
  type NativePickedPhoto,
} from '../lib/nativePhotoPicker';
import { SPECIES_LIST, SPECIES_THEMES } from '../lib/speciesThemes';
import {
  FIELD_LIMITS,
  type PendingCloudPhoto,
  type Pet,
  type PetGender,
  type PetSpecies,
  type WeightUnit,
} from '../types/pet411';
import { BottomSheet } from './BottomSheet';
import { PetCameraModal } from './PetCameraModal';
import { PetAvatar, SpeciesEmblem } from './SpeciesEmblem';

export interface PetProfilePrefill {
  species?: PetSpecies;
  customSpecies?: string;
  breed?: string;
}

interface PetProfileSheetProps {
  open: boolean;
  onClose: () => void;
  editingPet: Pet | null;
  prefill?: PetProfilePrefill | null;
  adultUnlocked: boolean;
  onSave: (
    data: Omit<Pet, 'id' | 'ownerId'>,
    existingId?: string,
    pendingCloudPhoto?: PendingCloudPhoto | null,
  ) => Promise<string>;
  onDelete?: (pet: Pet) => Promise<void>;
}

export function PetProfileSheet({
  open,
  onClose,
  editingPet,
  prefill,
  adultUnlocked,
  onSave,
  onDelete,
}: PetProfileSheetProps) {
  const [name, setName] = useState('');
  const [species, setSpecies] = useState<PetSpecies>('dog');
  const [customSpecies, setCustomSpecies] = useState('');
  const [gender, setGender] = useState<PetGender>('unspecified');
  const [breed, setBreed] = useState('');
  const [birthday, setBirthday] = useState('');
  const [microchipId, setMicrochipId] = useState('');
  const [weight, setWeight] = useState('');
  const [weightUnit, setWeightUnit] = useState<WeightUnit>('lb');
  const [notes, setNotes] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoLocalId, setPhotoLocalId] = useState('');
  const [saving, setSaving] = useState(false);
  const [identifying, setIdentifying] = useState(false);
  const [idSummary, setIdSummary] = useState('');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState('');
  const [pendingCloudPhoto, setPendingCloudPhoto] = useState<PendingCloudPhoto | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) {
      setCameraOpen(false);
      return;
    }
    setErrorMsg('');
    setIdSummary('');
    setUploadedFile(null);
    setUploadedPreviewUrl('');
    setPendingCloudPhoto(null);
    setConfirmDelete(false);
    if (editingPet) {
      setName(editingPet.name);
      setSpecies(editingPet.species);
      setCustomSpecies(editingPet.customSpecies);
      setGender(editingPet.gender ?? 'unspecified');
      setBreed(editingPet.breed);
      setBirthday(editingPet.birthday);
      setMicrochipId(editingPet.microchipId);
      setWeight(editingPet.weight > 0 ? String(editingPet.weight) : '');
      setWeightUnit(editingPet.weightUnit);
      setNotes(editingPet.notes);
      setPhotoUrl(editingPet.photoUrl);
      setPhotoLocalId(editingPet.photoLocalId);
    } else {
      const nextSp = prefill?.species ?? 'dog';
      const nextTheme = SPECIES_THEMES[nextSp];
      setName('');
      setSpecies(nextSp);
      setCustomSpecies(prefill?.customSpecies ?? '');
      setGender('unspecified');
      setBreed(prefill?.breed ?? '');
      setBirthday('');
      setMicrochipId('');
      setWeight('');
      setWeightUnit(nextTheme.defaultWeightUnit);
      setNotes('');
      setPhotoUrl(nextTheme.presetPhotoUrl);
      setPhotoLocalId('');
    }
  }, [open, editingPet, prefill]);

  const selectedTheme = SPECIES_THEMES[species];

  const handleSpeciesChange = (nextSpecies: PetSpecies) => {
    const prevPreset = SPECIES_THEMES[species].presetPhotoUrl;
    setSpecies(nextSpecies);
    if (!editingPet) {
      setWeightUnit(SPECIES_THEMES[nextSpecies].defaultWeightUnit);
    }
    if (!photoLocalId && (!photoUrl || photoUrl === prevPreset)) {
      setPhotoUrl(SPECIES_THEMES[nextSpecies].presetPhotoUrl);
    }
  };

  const applyNativePhoto = async (photo: NativePickedPhoto) => {
    setUploadingPhoto(true);
    setErrorMsg('');
    try {
      const localId = generateSafeId('petimg');
      const fileObj = nativePhotoToFile(photo);
      setUploadedPreviewUrl(photo.dataUrl);
      try {
        await saveMediaFile(localId, fileObj, fileObj.name, photo.mimeType);
      } catch {
        // Non-blocking local cache write
      }
      setUploadedFile(fileObj);
      setPhotoLocalId(localId);
      setPhotoUrl('');
      setPendingCloudPhoto({
        id: localId,
        dataUrl: photo.dataUrl,
        mimeType: photo.mimeType,
        sizeBytes: photo.sizeBytes,
      });
      setIdSummary(`Photo ready & resized for cloud sync (${formatBytes(photo.sizeBytes)})`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not prepare that photo right now.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const processPhotoFile = async (file: File) => {
    if (!isSupportedImageFile(file)) {
      setErrorMsg('Please select an image file (JPG, PNG, or WebP).');
      return;
    }
    setUploadingPhoto(true);
    setErrorMsg('');
    try {
      const compressed = await compressImageForCloudSync(file, {
        maxDimension: 520,
        targetBytes: 68_000,
      });
      const localId = generateSafeId('petimg');
      setUploadedPreviewUrl(compressed.dataUrl);
      try {
        await saveMediaFile(localId, compressed.file, compressed.file.name, compressed.mimeType);
      } catch {
        // Non-blocking local cache write
      }
      setUploadedFile(compressed.file);
      setPhotoLocalId(localId);
      setPhotoUrl('');
      setPendingCloudPhoto({
        id: localId,
        dataUrl: compressed.dataUrl,
        mimeType: compressed.mimeType,
        sizeBytes: compressed.sizeBytes,
      });
      setIdSummary(
        compressed.originalBytes > compressed.sizeBytes + 1024
          ? `Photo ready & resized (${formatBytes(compressed.originalBytes)} → ${formatBytes(compressed.sizeBytes)})`
          : `Photo ready & cloud-synced (${formatBytes(compressed.sizeBytes)})`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not optimize that photo right now.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleUploadButtonClick = async () => {
    if (uploadingPhoto) return;
    setErrorMsg('');
    try {
      const nativePhotos = await pickNativeAndroidPhotos({
        allowMultiple: false,
        maxCount: 1,
        fitAlbum: false,
      });
      if (nativePhotos !== null) {
        if (nativePhotos.length > 0) {
          await applyNativePhoto(nativePhotos[0]);
        }
        return;
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not open gallery.');
      return;
    }
    fileInputRef.current?.click();
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    try {
      await processPhotoFile(file);
    } finally {
      inputEl.value = '';
    }
  };

  const handleIdentifyUploadedPhoto = async () => {
    if (!uploadedFile) return;
    setIdentifying(true);
    setErrorMsg('');
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image'));
        reader.readAsDataURL(uploadedFile);
      });
      const res = await authedApiFetch('/api/pet-ai/identify', {
        method: 'POST',
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType: uploadedFile.type || 'image/jpeg',
          currentWeight: weight ? Number(weight) : undefined,
          currentWeightUnit: weightUnit,
          petName: name.trim() || undefined,
        }),
      });
      const json = (await res.json()) as {
        identification?: {
          detectedSpecies: PetSpecies;
          customSpeciesName: string;
          likelyBreed: string;
          baselineHealthyWeightMin: number;
          baselineHealthyWeightMax: number;
          baselineWeightUnit: WeightUnit;
          bodyConditionSummary: string;
        };
        error?: string;
      };
      if (!res.ok || !json.identification) {
        throw new Error(json.error || 'Could not identify this photo.');
      }
      const id = json.identification;
      setSpecies(id.detectedSpecies);
      if (id.detectedSpecies === 'custom' && id.customSpeciesName) {
        setCustomSpecies(id.customSpeciesName);
      }
      if (id.likelyBreed) {
        setBreed(id.likelyBreed);
      }
      const rangeText = `Healthy baseline: ${id.baselineHealthyWeightMin}–${id.baselineHealthyWeightMax} ${id.baselineWeightUnit}`;
      setIdSummary(`Detected ${id.likelyBreed} · ${rangeText}`);
      if (!notes.trim()) {
        setNotes(`${rangeText}. ${id.bodyConditionSummary}`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to identify photo.');
    } finally {
      setIdentifying(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Please enter your pet’s name.');
      return;
    }
    if (species === 'custom' && !customSpecies.trim()) {
      setErrorMsg('Please enter a custom species name (for example, Ferret or Hedgehog).');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      await onSave(
        {
          name: name.trim(),
          species,
          customSpecies: species === 'custom' ? customSpecies.trim() : '',
          gender,
          breed: breed.trim(),
          photoUrl,
          photoLocalId,
          birthday,
          microchipId: microchipId.trim(),
          weight: weight ? Number(weight) : 0,
          weightUnit,
          notes: adultUnlocked ? notes.trim() : (editingPet?.notes ?? ''),
        },
        editingPet?.id,
        pendingCloudPhoto,
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save pet profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingPet || !onDelete) return;
    setSaving(true);
    try {
      await onDelete(editingPet);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editingPet ? `Edit ${editingPet.name}` : 'Add a New Pet'}
      subtitle={
        gender === 'girl'
          ? `Light Pink ${selectedTheme.label} wallpaper`
          : gender === 'boy'
            ? `Light Blue ${selectedTheme.label} wallpaper`
            : `Wallpaper adapts automatically · ${selectedTheme.label} (${selectedTheme.habitatLabel})`
      }
      footer={
        <div className="flex items-center justify-between gap-3">
          {editingPet && onDelete && adultUnlocked ? (
            confirmDelete ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className="min-h-[48px] px-4 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 transition-colors"
              >
                Confirm Delete
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="min-h-[48px] px-3.5 rounded-xl border border-red-400/40 text-red-400 text-sm font-semibold flex items-center gap-1.5 hover:bg-red-500/15 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                Remove
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-4 rounded-xl border border-white/20 text-sm font-semibold text-white/85 hover:bg-white/10 transition-colors"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            form="pet-profile-form"
            disabled={saving}
            className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#FACC15] text-[#111111] font-extrabold text-sm transition-opacity disabled:opacity-60"
          >
            {saving ? 'Saving...' : editingPet ? 'Save Changes' : 'Add Pet'}
          </button>
        </div>
      }
    >
      <form id="pet-profile-form" onSubmit={handleSubmit} className="space-y-5">
        {/* Photo & Preview Row */}
        <div className="flex items-center gap-4 p-3.5 rounded-2xl border border-[#FACC15]/35 bg-[#1B1B1B]">
          <PetAvatar
            pet={{
              name: name || 'Pet',
              species,
              photoUrl: uploadedPreviewUrl || photoUrl,
              photoLocalId: uploadedPreviewUrl ? '' : photoLocalId,
            }}
            size="lg"
          />
          <div className="flex-1 min-w-0">
            <p className="font-display text-sm font-extrabold text-white">
              {name.trim() || 'Pet Portrait'}
            </p>
            <p className="text-xs text-white/75 mt-0.5">
              {idSummary || `Take or upload a photo to auto-identify breed & baseline weight, or use the ${selectedTheme.label.toLowerCase()} preset.`}
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => setCameraOpen(true)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FACC15] text-[#111111] text-xs font-extrabold border border-[#FACC15] inline-flex items-center gap-1.5 hover:bg-[#FDE047] transition-colors disabled:opacity-60"
              >
                <Camera className="w-3.5 h-3.5" />
                Take Photo
              </button>
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => void handleUploadButtonClick()}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white/12 text-white text-xs font-bold border border-white/25 inline-flex items-center gap-1.5 hover:bg-white/20 transition-colors disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5 text-[#FACC15]" />
                {uploadingPhoto ? 'Resizing...' : 'Upload Photo'}
              </button>
              {uploadedFile && (
                <button
                  type="button"
                  disabled={identifying}
                  onClick={handleIdentifyUploadedPhoto}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-extrabold bg-[#FACC15] text-[#111111] inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {identifying ? 'Identifying...' : 'Auto-ID Breed & Weight'}
                </button>
              )}
              {photoLocalId && (
                <button
                  type="button"
                  onClick={() => {
                    setPhotoLocalId('');
                    setUploadedFile(null);
                    setUploadedPreviewUrl('');
                    setPendingCloudPhoto(null);
                    setIdSummary('');
                    setPhotoUrl(selectedTheme.presetPhotoUrl);
                  }}
                  className="min-h-[40px] px-2.5 text-xs font-semibold underline text-[#FACC15]"
                >
                  Reset
                </button>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="sr-only"
            />
          </div>
        </div>

        {/* Name */}
        <div className="space-y-1.5">
          <label htmlFor="pet-name" className="block text-xs font-semibold text-[var(--species-muted)]">
            Pet Name *
          </label>
          <input
            id="pet-name"
            type="text"
            required
            maxLength={FIELD_LIMITS.petName}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Barnaby, Mochi, Sunny"
            className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm bg-white focus:outline-none focus:ring-2"
          />
        </div>

        {/* Boy / Girl Wallpaper Picker */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[var(--species-muted)]">
            Boy or Girl (sets kid-friendly wallpaper color)
          </span>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setGender('boy')}
              className={`min-h-[54px] px-3 py-2 rounded-xl border text-xs font-extrabold flex flex-col items-center justify-center gap-1 transition-colors ${
                gender === 'boy'
                  ? 'bg-[#BAE6FD] text-[#0C4A6E] border-[#38BDF8]'
                  : 'bg-[#1D1D1D] text-white/85 border-white/15 hover:bg-white/10'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#38BDF8] border border-black/20" />
                <span>Boy</span>
              </span>
              <span className={`text-[10px] font-semibold ${gender === 'boy' ? 'text-[#0369A1]' : 'text-white/60'}`}>
                Light Blue
              </span>
            </button>

            <button
              type="button"
              onClick={() => setGender('girl')}
              className={`min-h-[54px] px-3 py-2 rounded-xl border text-xs font-extrabold flex flex-col items-center justify-center gap-1 transition-colors ${
                gender === 'girl'
                  ? 'bg-[#FBCFE8] text-[#831843] border-[#F472B6]'
                  : 'bg-[#1D1D1D] text-white/85 border-white/15 hover:bg-white/10'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F472B6] border border-black/20" />
                <span>Girl</span>
              </span>
              <span className={`text-[10px] font-semibold ${gender === 'girl' ? 'text-[#BE185D]' : 'text-white/60'}`}>
                Light Pink
              </span>
            </button>

            <button
              type="button"
              onClick={() => setGender('unspecified')}
              className={`min-h-[54px] px-3 py-2 rounded-xl border text-xs font-extrabold flex flex-col items-center justify-center gap-1 transition-colors ${
                gender === 'unspecified'
                  ? 'bg-[#FACC15] text-[#111111] border-[#FACC15]'
                  : 'bg-[#1D1D1D] text-white/85 border-white/15 hover:bg-white/10'
              }`}
            >
              <span>Auto</span>
              <span className={`text-[10px] font-semibold ${gender === 'unspecified' ? 'text-[#111111]/75' : 'text-white/60'}`}>
                Pet Theme
              </span>
            </button>
          </div>
        </div>

        {/* Species Picker */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[var(--species-muted)]">
            Species (sets app theme)
          </span>
          <div className="grid grid-cols-4 gap-2">
            {SPECIES_LIST.map((sp) => {
              const t = SPECIES_THEMES[sp];
              const active = sp === species;
              return (
                <button
                  key={sp}
                  type="button"
                  onClick={() => handleSpeciesChange(sp)}
                  className={`min-h-[54px] px-2 py-2 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-1 transition-colors ${
                    active
                      ? 'bg-[#FACC15] text-[#111111] border-[#FACC15]'
                      : 'bg-[#1D1D1D] text-white/85 border-white/15 hover:bg-white/10'
                  }`}
                >
                  <SpeciesEmblem species={sp} className="w-4 h-4" />
                  <span className="truncate max-w-full">{sp === 'custom' ? 'Custom' : t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {species === 'custom' && (
          <div className="space-y-1.5">
            <label htmlFor="custom-species" className="block text-xs font-semibold text-[var(--species-muted)]">
              Custom Species Name *
            </label>
            <input
              id="custom-species"
              type="text"
              maxLength={FIELD_LIMITS.customSpecies}
              value={customSpecies}
              onChange={(e) => setCustomSpecies(e.target.value)}
              placeholder="e.g., Hedgehog, Ferret, Guinea Pig, Axolotl"
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm bg-white focus:outline-none focus:ring-2"
            />
          </div>
        )}

        {/* Breed & Birthday */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label htmlFor="pet-breed" className="block text-xs font-semibold text-[var(--species-muted)]">
              Breed / Morph
            </label>
            <input
              id="pet-breed"
              type="text"
              maxLength={FIELD_LIMITS.breed}
              value={breed}
              onChange={(e) => setBreed(e.target.value)}
              placeholder="e.g., Golden Retriever"
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm bg-white focus:outline-none focus:ring-2"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="pet-birthday" className="block text-xs font-semibold text-[var(--species-muted)]">
              Birthday / Adoption Date
            </label>
            <input
              id="pet-birthday"
              type="date"
              value={birthday}
              onChange={(e) => setBirthday(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm bg-white font-mono-num focus:outline-none focus:ring-2"
            />
          </div>
        </div>

        {/* Weight & Microchip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label htmlFor="pet-weight" className="block text-xs font-semibold text-[var(--species-muted)]">
              Weight
            </label>
            <div className="flex gap-2">
              <input
                id="pet-weight"
                type="number"
                step="0.01"
                min="0"
                max="2000"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                placeholder="0.0"
                className="flex-1 min-w-0 min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm bg-white font-mono-num focus:outline-none focus:ring-2"
              />
              <div className="flex rounded-xl border border-white/20 p-1 bg-[#1D1D1D]">
                {(['lb', 'kg'] as WeightUnit[]).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setWeightUnit(u)}
                    className={`min-w-[44px] px-2.5 rounded-lg text-xs font-extrabold transition-colors ${
                      weightUnit === u ? 'bg-[#FACC15] text-[#111111] shadow-xs' : 'text-white/70 hover:text-white'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pet-chip" className="block text-xs font-semibold text-[var(--species-muted)]">
              Microchip / Band ID
            </label>
            <input
              id="pet-chip"
              type="text"
              maxLength={FIELD_LIMITS.microchipId}
              value={microchipId}
              onChange={(e) => setMicrochipId(e.target.value)}
              placeholder="e.g., 985-112-004-8821"
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm bg-white font-mono-num focus:outline-none focus:ring-2"
            />
          </div>
        </div>

        {/* Care Notes / Allergies (Adult-Only) */}
        {adultUnlocked ? (
          <div className="space-y-1.5">
            <label htmlFor="pet-notes" className="block text-xs font-semibold text-[var(--species-muted)]">
              Allergies, Medical &amp; Care Notes (Adults Only)
            </label>
            <textarea
              id="pet-notes"
              rows={3}
              maxLength={FIELD_LIMITS.notes}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Allergies, habitat temperature, favorite treats, vet handling notes..."
              className="w-full p-3.5 rounded-xl border border-black/15 text-sm bg-white focus:outline-none focus:ring-2 resize-none"
            />
          </div>
        ) : (
          <div className="rounded-2xl p-3.5 bg-white/8 border border-white/15 flex items-center gap-2.5 text-xs text-white/80">
            <Lock className="w-4 h-4 shrink-0 text-[#FACC15]" />
            <span>Medical &amp; allergy notes can only be viewed or edited in Adult Mode.</span>
          </div>
        )}

        {errorMsg && (
          <p className="text-xs font-semibold text-red-400" role="alert">
            {errorMsg}
          </p>
        )}
      </form>
    </BottomSheet>

    <PetCameraModal
      open={cameraOpen}
      title={name.trim() ? `Take ${name.trim()}’s Photo` : 'Take Pet Portrait'}
      subtitle="Use this photo for your pet profile and auto-identify breed & weight"
      onClose={() => setCameraOpen(false)}
      onCapture={processPhotoFile}
    />
    </>
  );
}
