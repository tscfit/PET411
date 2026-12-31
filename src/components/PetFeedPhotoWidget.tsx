import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Clock,
  Images,
  Lock,
  Minimize2,
  Pill,
  Plus,
  Settings2,
  Shuffle,
  Trash2,
  Upload,
  Utensils,
  X,
} from 'lucide-react';
import { formatTime12h, generateSafeId, getTodayIso } from '../lib/dateUtils';
import {
  deleteMediaFile,
  formatBytes,
  getCloudMediaDataUrl,
  getMediaFile,
  isSupportedImageFile,
  minimizeStoredMediaFile,
} from '../lib/mediaVault';
import {
  pickNativeAndroidPhotos,
  type NativePickedPhoto,
} from '../lib/nativePhotoPicker';
import { getSpeciesDisplayName, getSpeciesTheme } from '../lib/speciesThemes';
import type {
  DoseLog,
  Medication,
  Pet,
  PetPhoto,
  PetPhotoKind,
  PetSpecies,
} from '../types/pet411';
import { BottomSheet } from './BottomSheet';
import { PetCameraModal } from './PetCameraModal';
import { SpeciesEmblem } from './SpeciesEmblem';

interface FeedSlot {
  id: string;
  label: string;
  time: string; // HH:mm
}

interface GalleryRecord {
  localId: string;
  addedAt: number;
  sizeBytes?: number;
  minimized?: boolean;
}

interface ResolvedPhotoItem {
  key: string;
  url: string;
  source: 'profile' | 'album';
  localId?: string;
  addedAt?: number;
  sizeBytes?: number;
  minimized?: boolean;
}

const DEFAULT_FEED_SLOTS: Record<PetSpecies, FeedSlot[]> = {
  dog: [
    { id: 'am', label: 'Breakfast', time: '07:30' },
    { id: 'pm', label: 'Dinner', time: '18:00' },
  ],
  cat: [
    { id: 'am', label: 'Breakfast', time: '07:00' },
    { id: 'pm', label: 'Dinner', time: '19:00' },
  ],
  bird: [
    { id: 'am', label: 'Fresh Chop', time: '08:00' },
    { id: 'pm', label: 'Pellets & Seeds', time: '16:30' },
  ],
  reptile: [{ id: 'am', label: 'Main Feed', time: '09:30' }],
  fish: [
    { id: 'am', label: 'Morning Pinch', time: '08:30' },
    { id: 'pm', label: 'Evening Pinch', time: '18:30' },
  ],
  rabbit: [
    { id: 'am', label: 'Fresh Greens & Hay', time: '07:30' },
    { id: 'pm', label: 'Pellets & Hay', time: '19:00' },
  ],
  horse: [
    { id: 'am', label: 'AM Hay & Grain', time: '07:00' },
    { id: 'pm', label: 'PM Hay & Grain', time: '17:30' },
  ],
  custom: [
    { id: 'am', label: 'Morning Meal', time: '08:00' },
    { id: 'pm', label: 'Evening Meal', time: '18:00' },
  ],
};

function feedStorageKey(petId: string): string {
  return `pet411_feed_slots_v1_${petId}`;
}

function fedTodayStorageKey(petId: string, todayIso: string): string {
  return `pet411_fed_today_v1_${petId}_${todayIso}`;
}

function galleryStorageKey(petId: string): string {
  return `pet411_gallery_v1_${petId}`;
}

function loadFeedSlots(pet: Pet): FeedSlot[] {
  try {
    const raw = window.localStorage.getItem(feedStorageKey(pet.id));
    if (raw) {
      const parsed = JSON.parse(raw) as FeedSlot[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.sort((a, b) => a.time.localeCompare(b.time));
      }
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_FEED_SLOTS[pet.species] ?? DEFAULT_FEED_SLOTS.custom;
}

function loadFedTodayIds(petId: string, todayIso: string): string[] {
  try {
    const raw = window.localStorage.getItem(fedTodayStorageKey(petId, todayIso));
    if (raw) {
      const parsed = JSON.parse(raw) as string[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function loadGalleryRecords(petId: string): GalleryRecord[] {
  try {
    const raw = window.localStorage.getItem(galleryStorageKey(petId));
    if (raw) {
      const parsed = JSON.parse(raw) as GalleryRecord[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function formatCountdownHMS(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

interface PetFeedPhotoWidgetProps {
  pet: Pet;
  petPhotos: PetPhoto[];
  medications: Medication[];
  doseLogs: DoseLog[];
  adultUnlocked: boolean;
  onMarkDoseGiven: (med: Medication, slot: string) => Promise<void>;
  onSavePetPhoto: (
    petId: string,
    kind: PetPhotoKind,
    file: File | Blob | NativePickedPhoto,
    caption?: string,
  ) => Promise<{ id: string; originalBytes: number; sizeBytes: number }>;
  onDeletePetPhoto: (photoId: string) => Promise<void>;
  onRequestAdultUnlock: () => void;
  onOpenMeds: () => void;
}

function formatPhotoUploadError(err: unknown): string {
  const raw = err instanceof Error ? err.message : '';
  if (!raw) return 'Could not add photo right now. Please try again.';
  if (raw.startsWith('{') && raw.includes('"error"')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error?.toLowerCase().includes('permission')) {
        return 'Cloud sync blocked — please sign out and sign back in with Google.';
      }
      if (parsed.error) return parsed.error;
    } catch {
      // fall through
    }
  }
  return raw;
}

export function PetFeedPhotoWidget({
  pet,
  petPhotos,
  medications,
  doseLogs,
  adultUnlocked,
  onMarkDoseGiven,
  onSavePetPhoto,
  onDeletePetPhoto,
  onRequestAdultUnlock,
  onOpenMeds,
}: PetFeedPhotoWidgetProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const theme = getSpeciesTheme(pet.species);
  const speciesLabel = getSpeciesDisplayName(pet.species, pet.customSpecies);
  const todayIso = getTodayIso();

  // Feeding schedule state (per pet)
  const [slots, setSlots] = useState<FeedSlot[]>(() => loadFeedSlots(pet));
  const [fedIds, setFedIds] = useState<string[]>(() => loadFedTodayIds(pet.id, todayIso));
  const [editingTimes, setEditingTimes] = useState(false);
  const [newLabel, setNewLabel] = useState('Snack');
  const [newTime, setNewTime] = useState('12:30');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyMedKey, setBusyMedKey] = useState<string | null>(null);

  // Pet Album & random photo gallery state (per pet)
  const [galleryRecords, setGalleryRecords] = useState<GalleryRecord[]>(() =>
    loadGalleryRecords(pet.id),
  );
  const [photoItems, setPhotoItems] = useState<ResolvedPhotoItem[]>([]);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoNotice, setPhotoNotice] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [albumOpen, setAlbumOpen] = useState(false);
  const [lightboxItem, setLightboxItem] = useState<ResolvedPhotoItem | null>(null);
  const [minimizingId, setMinimizingId] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const jumpToNewestRef = useRef(false);

  // Reload schedule & album whenever active pet changes
  useEffect(() => {
    setSlots(loadFeedSlots(pet));
    setFedIds(loadFedTodayIds(pet.id, getTodayIso()));
    setGalleryRecords(loadGalleryRecords(pet.id));
    setEditingTimes(false);
    setPhotoIdx(0);
    setPhotoNotice('');
    setPhotoError('');
    setAlbumOpen(false);
    setLightboxItem(null);
  }, [pet.id, pet.species]);

  // Live 1-second ticker for Feed & Medication Countdowns
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Resolve primary profile photo + all cloud-synced & local album photos for THIS pet
  useEffect(() => {
    let active = true;
    const createdUrls: string[] = [];

    async function loadAllPhotos() {
      const resolved: ResolvedPhotoItem[] = [];
      const seenIds = new Set<string>();

      const cloudProfilePhoto = pet.photoLocalId
        ? petPhotos.find((p) => p.id === pet.photoLocalId) ?? null
        : petPhotos.find((p) => p.petId === pet.id && p.kind === 'profile') ?? null;

      if (cloudProfilePhoto?.dataUrl) {
        seenIds.add(cloudProfilePhoto.id);
        resolved.push({
          key: `profile_${cloudProfilePhoto.id}`,
          url: cloudProfilePhoto.dataUrl,
          source: 'profile',
          localId: cloudProfilePhoto.id,
          sizeBytes: cloudProfilePhoto.sizeBytes,
          minimized: true,
        });
      } else if (pet.photoLocalId) {
        const cachedCloud = getCloudMediaDataUrl(pet.photoLocalId);
        if (cachedCloud) {
          seenIds.add(pet.photoLocalId);
          resolved.push({
            key: `profile_${pet.photoLocalId}`,
            url: cachedCloud,
            source: 'profile',
            localId: pet.photoLocalId,
            minimized: true,
          });
        } else {
          const entry = await getMediaFile(pet.photoLocalId);
          if (entry) {
            const url = URL.createObjectURL(entry.blob);
            createdUrls.push(url);
            seenIds.add(pet.photoLocalId);
            resolved.push({
              key: `profile_${pet.photoLocalId}`,
              url,
              source: 'profile',
              localId: pet.photoLocalId,
              sizeBytes: entry.size,
            });
          } else if (pet.photoUrl) {
            resolved.push({
              key: 'profile_url',
              url: pet.photoUrl,
              source: 'profile',
            });
          } else if (theme.presetPhotoUrl) {
            resolved.push({
              key: 'profile_preset',
              url: theme.presetPhotoUrl,
              source: 'profile',
            });
          }
        }
      } else if (pet.photoUrl) {
        resolved.push({
          key: 'profile_url',
          url: pet.photoUrl,
          source: 'profile',
        });
      } else if (theme.presetPhotoUrl) {
        resolved.push({
          key: 'profile_preset',
          url: theme.presetPhotoUrl,
          source: 'profile',
        });
      }

      // 1. Add all cloud-synced album photos for this pet (shared across browser & APK)
      for (const cloudPhoto of petPhotos) {
        if (cloudPhoto.petId !== pet.id || cloudPhoto.kind !== 'album') continue;
        if (seenIds.has(cloudPhoto.id)) continue;
        seenIds.add(cloudPhoto.id);
        resolved.push({
          key: `album_${cloudPhoto.id}`,
          url: cloudPhoto.dataUrl,
          source: 'album',
          localId: cloudPhoto.id,
          sizeBytes: cloudPhoto.sizeBytes,
          minimized: true,
        });
      }

      // 2. Include any local-only legacy album photos not yet migrated
      for (const rec of galleryRecords) {
        if (seenIds.has(rec.localId)) continue;
        const entry = await getMediaFile(rec.localId);
        if (entry) {
          const url = URL.createObjectURL(entry.blob);
          createdUrls.push(url);
          seenIds.add(rec.localId);
          resolved.push({
            key: `album_${rec.localId}`,
            url,
            source: 'album',
            localId: rec.localId,
            addedAt: rec.addedAt,
            sizeBytes: entry.size || rec.sizeBytes,
            minimized: rec.minimized,
          });
        }
      }

      if (active) {
        setPhotoItems(resolved);
        setPhotoIdx((prev) => {
          if (resolved.length === 0) return 0;
          if (jumpToNewestRef.current) {
            jumpToNewestRef.current = false;
            return resolved.length - 1;
          }
          return prev % resolved.length;
        });
      } else {
        createdUrls.forEach((u) => URL.revokeObjectURL(u));
      }
    }

    void loadAllPhotos();

    return () => {
      active = false;
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [pet.id, pet.photoLocalId, pet.photoUrl, theme.presetPhotoUrl, petPhotos, galleryRecords, reloadNonce]);

  // Auto-shuffle random photo every 10 seconds when pet has 2+ photos (paused while album is open)
  useEffect(() => {
    if (photoItems.length <= 1 || albumOpen) return;
    const id = window.setInterval(() => {
      setPhotoIdx((prev) => {
        if (photoItems.length <= 1) return 0;
        let next = Math.floor(Math.random() * photoItems.length);
        if (next === prev) next = (prev + 1) % photoItems.length;
        return next;
      });
    }, 10_000);
    return () => window.clearInterval(id);
  }, [photoItems.length, albumOpen]);

  const handleShufflePhoto = () => {
    if (photoItems.length <= 1) return;
    setPhotoIdx((prev) => {
      let next = Math.floor(Math.random() * photoItems.length);
      if (next === prev) next = (prev + 1) % photoItems.length;
      return next;
    });
  };

  const persistGallery = (next: GalleryRecord[]) => {
    setGalleryRecords(next);
    try {
      window.localStorage.setItem(galleryStorageKey(pet.id), JSON.stringify(next));
    } catch {
      // ignore storage quota error on index list
    }
  };

  const addPhotoSources = async (sources: Array<File | NativePickedPhoto>) => {
    if (sources.length === 0) return;
    setUploadingPhoto(true);
    setPhotoError('');
    setPhotoNotice('');

    let addedCount = 0;
    let totalBefore = 0;
    let totalAfter = 0;
    let failedCount = 0;
    let lastError = '';

    try {
      for (const item of sources) {
        if (item instanceof File && !isSupportedImageFile(item)) {
          failedCount += 1;
          lastError = 'Please choose JPG, PNG, WebP, or mobile camera photos.';
          continue;
        }
        try {
          // Auto-resize to fit album frame & sync to Firestore across browser and Android APK
          const saved = await onSavePetPhoto(pet.id, 'album', item, pet.name);
          addedCount += 1;
          totalBefore += saved.originalBytes;
          totalAfter += saved.sizeBytes;
        } catch (itemErr) {
          failedCount += 1;
          lastError = formatPhotoUploadError(itemErr);
        }
      }

      if (addedCount > 0) {
        jumpToNewestRef.current = true;
        const savedText =
          totalBefore > totalAfter + 1024
            ? ` · Resized ${formatBytes(totalBefore)} → ${formatBytes(totalAfter)}`
            : ` · Fit to album (${formatBytes(totalAfter)})`;
        setPhotoNotice(
          addedCount === 1
            ? `Saved to ${pet.name}’s Album${savedText}`
            : `Saved ${addedCount} photos to ${pet.name}’s Album${savedText}`,
        );
      }
      if (failedCount > 0 && addedCount === 0) {
        setPhotoError(lastError || 'Could not add that photo right now.');
      } else if (failedCount > 0) {
        setPhotoError(`${failedCount} photo${failedCount === 1 ? '' : 's'} could not be read.`);
      }
    } catch (err) {
      setPhotoError(formatPhotoUploadError(err));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleUploadButtonClick = async () => {
    if (uploadingPhoto) return;
    setPhotoError('');
    try {
      const nativePhotos = await pickNativeAndroidPhotos({
        allowMultiple: true,
        maxCount: 6,
        fitAlbum: true,
      });
      if (nativePhotos !== null) {
        if (nativePhotos.length > 0) {
          await addPhotoSources(nativePhotos);
        }
        return;
      }
    } catch (err) {
      setPhotoError(formatPhotoUploadError(err));
      return;
    }
    fileInputRef.current?.click();
  };

  const handleUploadInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const files = inputEl.files ? Array.from(inputEl.files) : [];
    if (files.length === 0) return;
    try {
      await addPhotoSources(files);
    } finally {
      // Clear input AFTER reading files so Android Chrome/WebView never invalidates file handles mid-read
      inputEl.value = '';
    }
  };

  const handleDeleteAlbumPhoto = async (localId: string) => {
    await onDeletePetPhoto(localId);
    await deleteMediaFile(localId);
    const next = galleryRecords.filter((rec) => rec.localId !== localId);
    persistGallery(next);
    if (lightboxItem?.localId === localId) {
      setLightboxItem(null);
    }
    setPhotoNotice('Removed photo from your synced album.');
  };

  const handleMinimizeSinglePhoto = async (localId: string) => {
    setMinimizingId(localId);
    setPhotoError('');
    try {
      const result = await minimizeStoredMediaFile(localId);
      if (result) {
        const updated = galleryRecords.map((rec) =>
          rec.localId === localId
            ? { ...rec, sizeBytes: result.afterBytes, minimized: true }
            : rec,
        );
        persistGallery(updated);
        setReloadNonce((n) => n + 1);
        if (result.afterBytes < result.beforeBytes) {
          setPhotoNotice(
            `Photo minimized: ${formatBytes(result.beforeBytes)} → ${formatBytes(result.afterBytes)}`,
          );
        } else {
          setPhotoNotice(`Photo is already minimized (${formatBytes(result.afterBytes)}).`);
        }
      }
    } catch {
      setPhotoError('Could not minimize that photo.');
    } finally {
      setMinimizingId(null);
    }
  };

  // Total local storage used by this pet's album photos
  const totalAlbumBytes = useMemo(
    () => photoItems.reduce((sum, item) => sum + (item.sizeBytes ?? 0), 0),
    [photoItems],
  );

  // Compute next upcoming feeding slot + live countdown
  const nextFeedInfo = useMemo(() => {
    const now = new Date(nowMs);
    const sorted = [...slots].sort((a, b) => a.time.localeCompare(b.time));
    if (sorted.length === 0) return null;

    for (const slot of sorted) {
      if (fedIds.includes(slot.id)) continue;
      const [hh, mm] = slot.time.split(':').map(Number);
      const target = new Date(now);
      target.setHours(hh || 0, mm || 0, 0, 0);
      const diffMs = target.getTime() - nowMs;
      return {
        slot,
        isDueNow: diffMs <= 0,
        isTomorrow: false,
        diffMs: Math.max(0, diffMs),
      };
    }

    const first = sorted[0];
    const [hh, mm] = first.time.split(':').map(Number);
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(hh || 0, mm || 0, 0, 0);
    return {
      slot: first,
      isDueNow: false,
      isTomorrow: true,
      diffMs: Math.max(0, tomorrow.getTime() - nowMs),
    };
  }, [slots, fedIds, nowMs]);

  // Compute Adult-Only Medication Schedule + Next Dose Countdown
  const medScheduleInfo = useMemo(() => {
    if (!adultUnlocked) return null;
    const activeMeds = medications.filter((m) => m.petId === pet.id && m.active);
    const todayLogs = doseLogs.filter((l) => l.petId === pet.id && l.givenDate === todayIso);

    const entries: Array<{
      key: string;
      med: Medication;
      slot: string;
      given: boolean;
      diffMs: number;
      isDueNow: boolean;
    }> = [];

    const now = new Date(nowMs);

    for (const med of activeMeds) {
      const medSlots = med.doseTimes.length > 0 ? med.doseTimes : ['as_needed'];
      for (const slot of medSlots) {
        const given =
          slot !== 'as_needed' &&
          todayLogs.some((l) => l.medicationId === med.id && l.scheduledSlot === slot);
        let diffMs = 0;
        let isDueNow = false;
        if (slot !== 'as_needed') {
          const [hh, mm] = slot.split(':').map(Number);
          const target = new Date(now);
          target.setHours(hh || 0, mm || 0, 0, 0);
          const rawDiff = target.getTime() - nowMs;
          isDueNow = rawDiff <= 0;
          diffMs = Math.max(0, rawDiff);
        }
        entries.push({
          key: `${med.id}_${slot}`,
          med,
          slot,
          given,
          diffMs,
          isDueNow,
        });
      }
    }

    const sorted = entries.sort((a, b) => {
      if (a.given !== b.given) return Number(a.given) - Number(b.given);
      return a.slot.localeCompare(b.slot);
    });

    const nextPending = sorted.find((e) => !e.given && e.slot !== 'as_needed') ?? null;

    return {
      totalCount: sorted.length,
      entries: sorted,
      nextPending,
    };
  }, [adultUnlocked, medications, doseLogs, pet.id, todayIso, nowMs]);

  const persistSlots = (next: FeedSlot[]) => {
    const sorted = [...next].sort((a, b) => a.time.localeCompare(b.time));
    setSlots(sorted);
    window.localStorage.setItem(feedStorageKey(pet.id), JSON.stringify(sorted));
  };

  const handleToggleFed = (slotId: string) => {
    const next = fedIds.includes(slotId)
      ? fedIds.filter((id) => id !== slotId)
      : [...fedIds, slotId];
    setFedIds(next);
    window.localStorage.setItem(fedTodayStorageKey(pet.id, todayIso), JSON.stringify(next));
  };

  const handleAddSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTime) return;
    const nextSlot: FeedSlot = {
      id: generateSafeId('feed'),
      label: newLabel.trim() || 'Meal',
      time: newTime,
    };
    persistSlots([...slots, nextSlot]);
    setNewLabel('Snack');
  };

  const handleRemoveSlot = (slotId: string) => {
    if (slots.length <= 1) return;
    persistSlots(slots.filter((s) => s.id !== slotId));
  };

  const activePhotoItem = photoItems[photoIdx] ?? null;
  const allFedToday = slots.length > 0 && slots.every((s) => fedIds.includes(s.id));

  return (
    <section
      aria-label={`${pet.name} photo album, feed countdown, and medication schedule widget`}
      className="bg-[#111111] text-white rounded-3xl p-4 sm:p-5 border-2 border-[#111111] grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5 items-stretch"
    >
      {/* Shared native file input (triggered via ref on browsers; native Android Photo Picker used on APK) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleUploadInputChange}
        className="sr-only"
      />

      {/* Left: Random Pet Picture Frame + Album Trigger */}
      <div className="md:col-span-5 relative rounded-2xl overflow-hidden bg-[#1E1E1E] min-h-[250px] sm:min-h-[270px] border border-white/10 flex flex-col justify-between">
        {activePhotoItem?.url ? (
          <img
            src={activePhotoItem.url}
            alt={`${pet.name} photo ${photoIdx + 1}`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover absolute inset-0"
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[#FACC15]">
            <SpeciesEmblem species={pet.species} className="w-12 h-12" />
            <span className="text-xs font-bold text-white/80">Add photos of {pet.name}</span>
          </div>
        )}

        {/* Top Bar inside Photo Frame: Album Button + Shuffle */}
        <div className="relative z-10 p-3 flex items-center justify-between gap-2 bg-gradient-to-b from-black/75 via-black/30 to-transparent">
          <button
            type="button"
            onClick={() => setAlbumOpen(true)}
            className="min-h-[38px] px-3 rounded-xl bg-black/80 hover:bg-black text-[#FACC15] border border-[#FACC15]/50 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Images className="w-3.5 h-3.5" />
            Album ({photoItems.length})
          </button>

          {photoItems.length > 1 && (
            <button
              type="button"
              onClick={handleShufflePhoto}
              aria-label="Show random photo"
              title="Shuffle random photo"
              className="min-h-[38px] px-2.5 rounded-xl bg-black/75 text-white border border-white/25 text-xs font-bold inline-flex items-center gap-1 hover:bg-black transition-colors"
            >
              <Shuffle className="w-3.5 h-3.5 text-[#FACC15]" />
              Shuffle
            </button>
          )}
        </div>

        {/* Bottom Scrim: Caption + Take Photo & Upload Controls */}
        <div className="relative z-10 p-3.5 bg-gradient-to-t from-black/95 via-black/65 to-transparent space-y-2.5">
          <div className="min-w-0">
            <p className="font-display text-sm font-extrabold text-white truncate">
              {pet.name}’s Album
            </p>
            <p className="text-[11px] text-[#FACC15] font-semibold tabular-nums truncate">
              {photoItems.length <= 1
                ? `${speciesLabel} · Auto-minimized for space`
                : `Photo ${photoIdx + 1} of ${photoItems.length} · Auto-shuffle`}
              {activePhotoItem?.sizeBytes ? ` · ${formatBytes(activePhotoItem.sizeBytes)}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => setCameraOpen(true)}
              className="min-h-[40px] px-3 rounded-xl bg-[#FACC15] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1.5 hover:bg-[#FDE047] transition-colors whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" />
              {uploadingPhoto ? 'Saving...' : 'Take Photo'}
            </button>
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => void handleUploadButtonClick()}
              className="min-h-[40px] px-3 rounded-xl bg-black/80 text-white border border-white/30 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-black transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Upload className="w-3.5 h-3.5 text-[#FACC15]" />
              {uploadingPhoto ? 'Resizing...' : 'Upload'}
            </button>
          </div>

          {(photoNotice || photoError) && (
            <p
              className={`text-[11px] font-semibold leading-snug ${
                photoError ? 'text-red-300' : 'text-[#FACC15]'
              }`}
              role={photoError ? 'alert' : 'status'}
            >
              {photoError || photoNotice}
            </p>
          )}
        </div>
      </div>

      {/* Right: Live Feed Times Countdown + Medication Schedule */}
      <div className="md:col-span-7 flex flex-col justify-between gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[#FACC15] inline-flex items-center gap-1.5">
              <Utensils className="w-3.5 h-3.5" />
              {pet.name}’s Feeding &amp; Meds Widget
            </p>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-white mt-0.5">
              {nextFeedInfo?.isDueNow
                ? `${nextFeedInfo.slot.label} Time Now!`
                : allFedToday
                  ? 'All Meals Fed Today!'
                  : `Next Meal: ${nextFeedInfo?.slot.label ?? 'Meal'}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setEditingTimes((v) => !v)}
            className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Settings2 className="w-3.5 h-3.5 text-[#FACC15]" />
            {editingTimes ? 'Done Editing' : 'Feed Times'}
          </button>
        </div>

        {/* Big Live Feeding Countdown Readout */}
        {nextFeedInfo && (
          <div className="rounded-2xl bg-white/8 border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium text-white/70 inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#FACC15]" />
                {nextFeedInfo.isDueNow
                  ? `Scheduled for ${formatTime12h(nextFeedInfo.slot.time)}`
                  : nextFeedInfo.isTomorrow
                    ? `Tomorrow · ${formatTime12h(nextFeedInfo.slot.time)}`
                    : `Today at ${formatTime12h(nextFeedInfo.slot.time)}`}
              </p>
              <p className="font-mono-num text-2xl sm:text-3xl font-extrabold text-[#FACC15] tracking-tight mt-0.5">
                {nextFeedInfo.isDueNow ? 'FEED NOW' : formatCountdownHMS(nextFeedInfo.diffMs)}
              </p>
            </div>

            {!nextFeedInfo.isTomorrow && (
              <button
                type="button"
                onClick={() => handleToggleFed(nextFeedInfo.slot.id)}
                className="min-h-[46px] px-5 rounded-2xl bg-[#FACC15] text-[#111111] font-extrabold text-sm inline-flex items-center gap-1.5 hover:bg-[#FDE047] active:scale-[0.97] transition-all whitespace-nowrap"
              >
                <Check className="w-4 h-4" />
                Mark Fed!
              </button>
            )}
          </div>
        )}

        {/* Today's Feeding Slots Quick Check-Off Row OR Inline Editor */}
        {!editingTimes ? (
          <div className="flex flex-wrap items-center gap-2">
            {slots.map((slot) => {
              const fed = fedIds.includes(slot.id);
              return (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => handleToggleFed(slot.id)}
                  className={`min-h-[42px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 border transition-colors ${
                    fed
                      ? 'bg-[#FACC15] text-[#111111] border-[#FACC15]'
                      : 'bg-white/6 text-white border-white/15 hover:bg-white/12'
                  }`}
                >
                  {fed ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-[#FACC15]" />
                  )}
                  <span>{slot.label}</span>
                  <span className="font-mono-num opacity-85">{formatTime12h(slot.time)}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl bg-white/8 p-3.5 border border-white/10">
            <div className="space-y-2">
              {slots.map((slot) => (
                <div key={slot.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-white truncate">
                    {slot.label} ·{' '}
                    <span className="font-mono-num text-[#FACC15]">{formatTime12h(slot.time)}</span>
                  </span>
                  {slots.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveSlot(slot.id)}
                      aria-label={`Remove ${slot.label}`}
                      className="min-h-[36px] min-w-[36px] rounded-lg text-white/70 hover:text-red-400 hover:bg-white/10 flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <form
              onSubmit={handleAddSlot}
              className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10"
            >
              <input
                type="text"
                maxLength={24}
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Meal label"
                className="flex-1 min-w-[100px] min-h-[40px] px-3 rounded-xl bg-black/50 border border-white/20 text-xs text-white placeholder:text-white/50"
              />
              <input
                type="time"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                className="min-h-[40px] px-2.5 rounded-xl bg-black/50 border border-white/20 text-xs text-white font-mono-num"
              />
              <button
                type="submit"
                className="min-h-[40px] px-3.5 rounded-xl bg-[#FACC15] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </form>
          </div>
        )}

        {/* Medication Schedule Strip (Respects Adult-Only Medical Lock!) */}
        <div className="pt-3 border-t border-white/12">
          {!adultUnlocked ? (
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="w-4 h-4 shrink-0 text-[#FACC15]" />
                <p className="text-xs text-white/85 truncate">
                  Medication Schedule · Adults Only
                </p>
              </div>
              <button
                type="button"
                onClick={onRequestAdultUnlock}
                className="min-h-[38px] px-3.5 rounded-xl bg-white/12 hover:bg-white/20 text-[#FACC15] text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors"
              >
                Unlock Meds
              </button>
            </div>
          ) : medScheduleInfo && medScheduleInfo.totalCount > 0 ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#FACC15] inline-flex items-center gap-1.5">
                  <Pill className="w-3.5 h-3.5" />
                  {medScheduleInfo.nextPending
                    ? medScheduleInfo.nextPending.isDueNow
                      ? `Med Due Now · ${medScheduleInfo.nextPending.med.name}`
                      : `Next Dose in ${formatCountdownHMS(medScheduleInfo.nextPending.diffMs)}`
                    : 'All Scheduled Meds Given Today'}
                </p>
                <button
                  type="button"
                  onClick={onOpenMeds}
                  className="text-[11px] font-bold underline text-white/80 hover:text-[#FACC15] whitespace-nowrap"
                >
                  Manage Meds
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {medScheduleInfo.entries.slice(0, 4).map((entry) => (
                  <button
                    key={entry.key}
                    type="button"
                    disabled={entry.given || busyMedKey === entry.key}
                    onClick={async () => {
                      setBusyMedKey(entry.key);
                      try {
                        await onMarkDoseGiven(entry.med, entry.slot);
                      } finally {
                        setBusyMedKey(null);
                      }
                    }}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition-colors ${
                      entry.given
                        ? 'bg-[#FACC15] text-[#111111] border-[#FACC15]'
                        : 'bg-white/8 text-white border-white/15 hover:bg-white/15'
                    }`}
                  >
                    {entry.given ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Pill className="w-3.5 h-3.5 text-[#FACC15]" />
                    )}
                    <span className="max-w-[120px] truncate">{entry.med.name}</span>
                    <span className="font-mono-num opacity-85">
                      {entry.slot === 'as_needed' ? 'PRN' : formatTime12h(entry.slot)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-white/75 inline-flex items-center gap-1.5">
                <Pill className="w-3.5 h-3.5 text-[#FACC15]" />
                No active medicines scheduled for {pet.name}.
              </p>
              <button
                type="button"
                onClick={onOpenMeds}
                className="min-h-[38px] px-3 rounded-xl bg-white/12 hover:bg-white/20 text-[#FACC15] text-xs font-extrabold whitespace-nowrap"
              >
                + Add Med
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Pet Photo Album Sheet */}
      <BottomSheet
        open={albumOpen}
        onClose={() => {
          setAlbumOpen(false);
          setLightboxItem(null);
        }}
        title={`${pet.name}’s Photo Album`}
        subtitle={`${photoItems.length} ${photoItems.length === 1 ? 'picture' : 'pictures'}${
          totalAlbumBytes > 0 ? ` · ${formatBytes(totalAlbumBytes)}` : ''
        } · Synced across browser & Android APK`}
        maxWidthClass="lg:max-w-3xl"
      >
        <div className="space-y-4">
          {/* Album Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-[#111111] text-white">
            <div className="min-w-0">
              <p className="font-display text-sm font-extrabold text-[#FACC15]">
                Add to {pet.name}’s Shared Album
              </p>
              <p className="text-xs text-white/75">
                Every photo is optimized and synced to your account on browser &amp; APK.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => setCameraOpen(true)}
                className="min-h-[42px] px-3.5 rounded-xl bg-[#FACC15] hover:bg-[#FDE047] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
              >
                <Camera className="w-4 h-4" />
                Take Photo
              </button>
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => void handleUploadButtonClick()}
                className="min-h-[42px] px-3.5 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
              >
                <Upload className="w-4 h-4 text-[#FACC15]" />
                {uploadingPhoto ? 'Resizing...' : 'Upload Photos'}
              </button>
            </div>
          </div>

          {(photoNotice || photoError) && (
            <p
              className={`text-xs font-semibold px-3.5 py-2.5 rounded-xl border ${
                photoError
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : 'bg-[#FEF9C3] text-[#111111] border-[#EAB308]/40'
              }`}
              role={photoError ? 'alert' : 'status'}
            >
              {photoError || photoNotice}
            </p>
          )}

          {/* Full-Size Preview inside Album */}
          {lightboxItem && (
            <div className="rounded-2xl overflow-hidden border-2 border-[#111111] bg-[#111111] text-white">
              <div className="relative bg-black max-h-[340px] flex items-center justify-center">
                <img
                  src={lightboxItem.url}
                  alt={`${pet.name} full preview`}
                  referrerPolicy="no-referrer"
                  className="max-h-[340px] w-full object-contain"
                />
                <button
                  type="button"
                  onClick={() => setLightboxItem(null)}
                  aria-label="Close photo preview"
                  className="absolute top-3 right-3 min-h-[38px] min-w-[38px] rounded-xl bg-black/75 text-white flex items-center justify-center hover:bg-black"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-white/80 font-mono-num">
                  {lightboxItem.source === 'profile' ? 'Profile Portrait' : 'Album Photo'}
                  {lightboxItem.sizeBytes ? ` · ${formatBytes(lightboxItem.sizeBytes)}` : ''}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const idx = photoItems.findIndex((p) => p.key === lightboxItem.key);
                      if (idx >= 0) setPhotoIdx(idx);
                      setAlbumOpen(false);
                    }}
                    className="min-h-[36px] px-3 rounded-lg bg-[#FACC15] text-[#111111] font-extrabold"
                  >
                    Show in Widget
                  </button>
                  {lightboxItem.source === 'album' && lightboxItem.localId && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteAlbumPhoto(lightboxItem.localId!)}
                      className="min-h-[36px] px-3 rounded-lg bg-red-600/90 text-white font-bold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Album Photo Grid */}
          {photoItems.length === 0 ? (
            <div className="py-12 text-center space-y-2 border-2 border-dashed border-black/15 rounded-2xl">
              <Images className="w-8 h-8 mx-auto text-black/40" />
              <p className="font-display text-sm font-bold text-[#111111]">
                No photos in {pet.name}’s album yet
              </p>
              <p className="text-xs text-[#525252]">
                Take a picture or upload photos to start shuffling them in the widget.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {photoItems.map((item, idx) => {
                const isShowing = idx === photoIdx;
                return (
                  <div
                    key={item.key}
                    className={`rounded-2xl overflow-hidden border-2 bg-white flex flex-col transition-colors ${
                      isShowing ? 'border-[#111111]' : 'border-black/12'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxItem(item)}
                      className="relative aspect-square bg-black/5 overflow-hidden group"
                    >
                      <img
                        src={item.url}
                        alt={`${pet.name} album photo ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                      />
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#111111]/85 text-[#FACC15] text-[10px] font-extrabold">
                        {item.source === 'profile' ? 'Profile' : isShowing ? 'In Widget' : `#${idx + 1}`}
                      </span>
                      {item.sizeBytes ? (
                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/80 text-white text-[10px] font-mono-num font-bold">
                          {formatBytes(item.sizeBytes)}
                        </span>
                      ) : null}
                    </button>

                    <div className="p-2 flex items-center justify-between gap-1 bg-[#FEFCE8]">
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoIdx(idx);
                          setAlbumOpen(false);
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#111111] text-[#FACC15] text-[11px] font-extrabold hover:bg-black/85 truncate"
                      >
                        {isShowing ? 'Showing' : 'Use Now'}
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {item.localId && (
                          <button
                            type="button"
                            disabled={minimizingId === item.localId}
                            onClick={() => void handleMinimizeSinglePhoto(item.localId!)}
                            title="Minimize this photo independently for extra space"
                            aria-label="Minimize photo size"
                            className="min-h-[34px] px-2 rounded-lg border border-black/15 bg-white text-[#111111] text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#FACC15]/40 disabled:opacity-50"
                          >
                            <Minimize2 className="w-3 h-3" />
                            {minimizingId === item.localId ? '...' : 'Shrink'}
                          </button>
                        )}
                        {item.source === 'album' && item.localId && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteAlbumPhoto(item.localId!)}
                            title="Delete photo from album"
                            aria-label="Delete photo"
                            className="min-h-[34px] min-w-[34px] rounded-lg border border-red-200 bg-white text-red-700 hover:bg-red-50 flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </BottomSheet>

      {/* Live Pet Camera Modal (z-[60] cleanly overlays both Widget and Album Sheet) */}
      <PetCameraModal
        open={cameraOpen}
        title={`Take a Photo of ${pet.name}`}
        subtitle="Captured photos are auto-resized to fit the album and synced to your account"
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => addPhotoSources([file])}
      />
    </section>
  );
}
