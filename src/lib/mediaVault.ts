/**
 * Local binary media store for PET411.
 * Minimizes every stored picture independently for space (adaptive downscale + JPEG/WebP
 * quality compression) and stores files in an immediate in-memory cache + IndexedDB
 * (stored as ArrayBuffer for cross-browser / Safari / Android WebView compatibility)
 * with a localStorage fallback when IndexedDB is unavailable.
 */

const DB_NAME = 'pet411_media_vault_v1';
const STORE_NAME = 'files';
const FALLBACK_LS_PREFIX = 'pet411_media_fb_v1_';
const MAX_RAW_IMAGE_BYTES = 30 * 1024 * 1024; // Allow up to 30 MB raw mobile shots before minimizing

// Independent per-image minimization defaults (crisp on phones/tablets, tiny footprint)
const DEFAULT_MAX_DIM = 960;
const DEFAULT_TARGET_BYTES = 140 * 1024; // ~140 KB target per stored picture
const COMPACT_MAX_DIM = 640;
const COMPACT_TARGET_BYTES = 65 * 1024; // ~65 KB when user clicks "Minimize" on an individual photo

export interface StoredMediaFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  blob: Blob;
  savedAt: string;
}

interface StoredIdbRecord {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  buffer?: ArrayBuffer;
  blob?: Blob;
  savedAt: string;
}

const memoryVault = new Map<string, StoredMediaFile>();
const cloudMediaDataUrls = new Map<string, string>();
const mediaVaultListeners = new Set<() => void>();

function notifyMediaVaultChanged(): void {
  mediaVaultListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore listener errors
    }
  });
}

export function subscribeMediaVaultChanges(listener: () => void): () => void {
  mediaVaultListeners.add(listener);
  return () => {
    mediaVaultListeners.delete(listener);
  };
}

export function getCloudMediaDataUrl(id: string): string | null {
  if (!id) return null;
  return cloudMediaDataUrls.get(id) ?? null;
}

export function clearCloudMediaCache(): void {
  const hadItems = cloudMediaDataUrls.size > 0;
  cloudMediaDataUrls.clear();
  if (hadItems) {
    notifyMediaVaultChanged();
  }
}

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i;

export function inferImageMimeType(file: File): string {
  if (file.type && file.type.startsWith('image/')) return file.type;
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.avif')) return 'image/avif';
  if (lower.endsWith('.heic')) return 'image/heic';
  if (lower.endsWith('.heif')) return 'image/heif';
  return 'image/jpeg';
}

export function isSupportedImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  if (IMAGE_EXT_RE.test(file.name)) return true;
  if (!file.type && file.size > 0) return true;
  return false;
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(blob);
  });
}

export function dataUrlToBlob(dataUrl: string, fallbackMime = 'image/jpeg'): Blob {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0]?.match(/:(.*?);/);
  const mime = mimeMatch?.[1] || fallbackMime;
  const binary = atob(parts[1] || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function decodeImage(src: string, timeoutMs = 8000): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new Image();
    const timer = window.setTimeout(() => {
      el.onload = null;
      el.onerror = null;
      reject(new Error('Image decode timed out'));
    }, timeoutMs);
    el.onload = () => {
      window.clearTimeout(timer);
      resolve(el);
    };
    el.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('Image decode failed'));
    };
    el.src = src;
  });
}

/**
 * Independently minimizes a single picture to save device storage space while preserving
 * crisp pet detail. Uses object-URL decoding + progressive downscale + quality tuning.
 */
export async function normalizeImageFile(
  file: File | Blob,
  options?: {
    fileName?: string;
    maxDimension?: number;
    targetBytes?: number;
  },
): Promise<{
  file: File;
  dataUrl: string;
  mimeType: string;
  originalBytes: number;
  minimizedBytes: number;
}> {
  const originalBytes = file.size;
  if (originalBytes > MAX_RAW_IMAGE_BYTES) {
    throw new Error('Please choose a photo under 30 MB.');
  }

  const rawName = options?.fileName || (file instanceof File ? file.name : `pet_photo_${Date.now()}.jpg`);
  const inferredMime =
    file instanceof File
      ? inferImageMimeType(file)
      : file.type && file.type.startsWith('image/')
        ? file.type
        : 'image/jpeg';

  const maxDim = options?.maxDimension ?? DEFAULT_MAX_DIM;
  const targetBytes = options?.targetBytes ?? DEFAULT_TARGET_BYTES;
  let objectUrl: string | null = null;

  try {
    objectUrl = URL.createObjectURL(file);
    const img = await decodeImage(objectUrl);
    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;

    if (naturalW > 0 && naturalH > 0) {
      const baseScale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
      let curW = Math.max(1, Math.round(naturalW * baseScale));
      let curH = Math.max(1, Math.round(naturalH * baseScale));

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      if (ctx) {
        const qualitySteps = [0.8, 0.68, 0.56, 0.45];
        let bestDataUrl = '';
        let bestBlob: Blob | null = null;
        const outMime = 'image/jpeg';

        // Try quality steps first, then shrink dimensions slightly if still over targetBytes
        for (let pass = 0; pass < 2; pass += 1) {
          canvas.width = curW;
          canvas.height = curH;
          ctx.clearRect(0, 0, curW, curH);
          // White backdrop prevents transparent PNGs from turning black when converted to JPEG
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, curW, curH);
          ctx.drawImage(img, 0, 0, curW, curH);

          for (const q of qualitySteps) {
            const candidateUrl = canvas.toDataURL(outMime, q);
            const candidateBlob = dataUrlToBlob(candidateUrl, outMime);
            bestDataUrl = candidateUrl;
            bestBlob = candidateBlob;
            if (candidateBlob.size <= targetBytes) break;
          }

          if (bestBlob && bestBlob.size <= targetBytes) break;
          curW = Math.max(320, Math.round(curW * 0.78));
          curH = Math.max(320, Math.round(curH * 0.78));
        }

        if (bestBlob && bestDataUrl) {
          const cleanBaseName = rawName.replace(/\.[^.]+$/, '') || 'pet_photo';
          const minimizedFile = new File([bestBlob], `${cleanBaseName}.jpg`, { type: outMime });
          return {
            file: minimizedFile,
            dataUrl: bestDataUrl,
            mimeType: outMime,
            originalBytes,
            minimizedBytes: bestBlob.size,
          };
        }
      }
    }
  } catch {
    // Fall back to original bytes if canvas decode is unsupported for this format
  } finally {
    if (objectUrl) {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore revoke error
      }
    }
  }

  const rawDataUrl = await readBlobAsDataUrl(file);
  const normalizedFile =
    file instanceof File && file.type === inferredMime
      ? file
      : new File([file], rawName, { type: inferredMime });

  return {
    file: normalizedFile,
    dataUrl: rawDataUrl,
    mimeType: inferredMime,
    originalBytes,
    minimizedBytes: normalizedFile.size,
  };
}

/**
 * Re-minimizes an already stored picture in-place independently to reclaim extra space.
 */
export async function minimizeStoredMediaFile(
  id: string,
): Promise<{ beforeBytes: number; afterBytes: number } | null> {
  const existing = await getMediaFile(id);
  if (!existing || !existing.mimeType.startsWith('image/')) return null;

  const beforeBytes = existing.size || existing.blob.size;
  const minimized = await normalizeImageFile(existing.blob, {
    fileName: existing.name,
    maxDimension: COMPACT_MAX_DIM,
    targetBytes: COMPACT_TARGET_BYTES,
  });

  if (minimized.minimizedBytes < beforeBytes) {
    await saveMediaFile(id, minimized.file, minimized.file.name, minimized.mimeType);
    return { beforeBytes, afterBytes: minimized.minimizedBytes };
  }

  return { beforeBytes, afterBytes: beforeBytes };
}

const CLOUD_DATA_URL_RE = /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/;

export interface CloudCompressedPhoto {
  file: File;
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
  originalBytes: number;
  sizeBytes: number;
}

/**
 * Compresses any pet photo into a crisp, cloud-safe JPEG data URL guaranteed to stay
 * within Firestore document limits (<= 165,000 chars / <= 125 KB binary) so pet portraits
 * and album photos sync reliably across browser and Android APK logins.
 */
export async function compressImageForCloudSync(
  file: File | Blob,
  options?: {
    fileName?: string;
    maxDimension?: number;
    maxDataUrlChars?: number;
    targetBytes?: number;
    fitSquare?: boolean;
  },
): Promise<CloudCompressedPhoto> {
  const originalBytes = file.size;
  if (originalBytes > MAX_RAW_IMAGE_BYTES) {
    throw new Error('Please choose a photo under 30 MB.');
  }

  const rawName = options?.fileName || (file instanceof File ? file.name : `pet_photo_${Date.now()}.jpg`);
  const cleanBaseName = rawName.replace(/\.[^.]+$/, '') || 'pet_photo';
  const fitSquare = Boolean(options?.fitSquare);
  const maxDataUrlChars = Math.min(172_000, options?.maxDataUrlChars ?? 162_000);
  const targetBinaryBytes = Math.min(
    125_000,
    options?.targetBytes ?? (fitSquare ? 52_000 : 75_000),
  );
  const maxBinaryBytes = 140_000;
  const maxDimStart = options?.maxDimension ?? (fitSquare ? 480 : 520);
  let objectUrl: string | null = null;
  let bitmapSource: ImageBitmap | null = null;
  let drawSource: CanvasImageSource | null = null;
  let naturalW = 0;
  let naturalH = 0;

  try {
    // Stage 1: Memory-safe createImageBitmap with resizeWidth so 12MP–200MP phone shots never OOM
    if (typeof createImageBitmap === 'function') {
      try {
        bitmapSource = await createImageBitmap(file, {
          resizeWidth: 960,
          resizeQuality: 'medium',
        });
        naturalW = bitmapSource.width;
        naturalH = bitmapSource.height;
        drawSource = bitmapSource;
      } catch {
        try {
          bitmapSource = await createImageBitmap(file);
          naturalW = bitmapSource.width;
          naturalH = bitmapSource.height;
          drawSource = bitmapSource;
        } catch {
          bitmapSource = null;
        }
      }
    }

    // Stage 2: Object URL decode
    if (!drawSource) {
      try {
        objectUrl = URL.createObjectURL(file);
        const img = await decodeImage(objectUrl, 15000);
        naturalW = img.naturalWidth || img.width;
        naturalH = img.naturalHeight || img.height;
        drawSource = img;
      } catch {
        drawSource = null;
      }
    }

    // Stage 3: FileReader Data URL decode (handles Android content:// files that fail createObjectURL)
    if (!drawSource) {
      try {
        const fallbackSrc = await readBlobAsDataUrl(file);
        if (fallbackSrc) {
          const img = await decodeImage(fallbackSrc, 15000);
          naturalW = img.naturalWidth || img.width;
          naturalH = img.naturalHeight || img.height;
          drawSource = img;
        }
      } catch {
        drawSource = null;
      }
    }

    if (drawSource && naturalW > 0 && naturalH > 0) {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const outMime = 'image/jpeg' as const;
        const dimSteps = fitSquare
          ? [maxDimStart, 400, 320, 240, 180]
          : [maxDimStart, 440, 360, 280, 200];
        const qualitySteps = [0.78, 0.68, 0.56, 0.44, 0.34, 0.24];
        let fallbackValid: CloudCompressedPhoto | null = null;

        for (const maxDim of dimSteps) {
          let curW: number;
          let curH: number;
          let srcX = 0;
          let srcY = 0;
          let srcW = naturalW;
          let srcH = naturalH;

          if (fitSquare) {
            // Automatically center-crop (upper 30% bias so pet ears/face stay framed) & resize to fit album
            const side = Math.min(naturalW, naturalH);
            srcW = side;
            srcH = side;
            srcX = Math.max(0, Math.round((naturalW - side) / 2));
            srcY = Math.max(0, Math.round((naturalH - side) * 0.3));
            curW = Math.min(maxDim, side);
            curH = Math.min(maxDim, side);
          } else {
            const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
            curW = Math.max(1, Math.round(naturalW * scale));
            curH = Math.max(1, Math.round(naturalH * scale));
          }

          canvas.width = curW;
          canvas.height = curH;
          ctx.clearRect(0, 0, curW, curH);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, curW, curH);
          ctx.drawImage(drawSource, srcX, srcY, srcW, srcH, 0, 0, curW, curH);

          for (const q of qualitySteps) {
            const candidateUrl = canvas.toDataURL(outMime, q);
            if (candidateUrl.length > maxDataUrlChars) continue;
            if (!CLOUD_DATA_URL_RE.test(candidateUrl)) continue;
            const candidateBlob = dataUrlToBlob(candidateUrl, outMime);
            if (candidateBlob.size >= 1 && candidateBlob.size <= maxBinaryBytes) {
              const result: CloudCompressedPhoto = {
                file: new File([candidateBlob], `${cleanBaseName}.jpg`, { type: outMime }),
                dataUrl: candidateUrl,
                mimeType: outMime,
                originalBytes,
                sizeBytes: candidateBlob.size,
              };
              fallbackValid = result;
              if (candidateBlob.size <= targetBinaryBytes) {
                return result;
              }
            }
          }
        }

        if (fallbackValid) {
          return fallbackValid;
        }
      }
    }
  } catch {
    // Fall through to raw check if already tiny and valid
  } finally {
    if (bitmapSource) {
      try {
        bitmapSource.close();
      } catch {
        // ignore close error
      }
    }
    if (objectUrl) {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore revoke error
      }
    }
  }

  // Fallback: if the input file is already a small valid jpeg/webp/png, accept it directly
  const rawDataUrl = await readBlobAsDataUrl(file);
  if (
    rawDataUrl.length >= 24 &&
    rawDataUrl.length <= maxDataUrlChars &&
    CLOUD_DATA_URL_RE.test(rawDataUrl) &&
    file.size >= 1 &&
    file.size <= maxBinaryBytes
  ) {
    const mimeMatch = rawDataUrl.match(/^data:(image\/(?:jpeg|webp|png));base64,/);
    const safeMime = (mimeMatch?.[1] as 'image/jpeg' | 'image/webp' | 'image/png') || 'image/jpeg';
    const normalizedFile =
      file instanceof File && file.type === safeMime
        ? file
        : new File([file], `${cleanBaseName}.jpg`, { type: safeMime });
    return {
      file: normalizedFile,
      dataUrl: rawDataUrl,
      mimeType: safeMime,
      originalBytes,
      sizeBytes: normalizedFile.size,
    };
  }

  throw new Error('Could not optimize this photo for cloud sync. Please try a JPG or PNG picture.');
}

/**
 * Hydrates a cloud-synced Firestore pet photo into the fast in-memory registry and local
 * IndexedDB cache so PetAvatar, PetFeedPhotoWidget, and the Android Home Screen Widget
 * immediately display the pet's real picture on any device or fresh APK install.
 */
export function hydrateCloudMedia(
  id: string,
  dataUrl: string,
  mimeType: string = 'image/jpeg',
): void {
  if (!id || !dataUrl || !CLOUD_DATA_URL_RE.test(dataUrl)) return;
  const previous = cloudMediaDataUrls.get(id);
  if (previous === dataUrl && memoryVault.has(id)) return;

  cloudMediaDataUrls.set(id, dataUrl);
  try {
    const blob = dataUrlToBlob(dataUrl, mimeType || 'image/jpeg');
    const savedAt = new Date().toISOString();
    memoryVault.set(id, {
      id,
      name: `${id}.jpg`,
      mimeType: blob.type || mimeType || 'image/jpeg',
      size: blob.size,
      blob,
      savedAt,
    });
    // Persist asynchronously to IndexedDB for fast offline startup
    void saveMediaFile(id, blob, `${id}.jpg`, blob.type || mimeType || 'image/jpeg').catch(() => {
      // Non-blocking offline cache warm
    });
  } catch {
    // Keep dataUrl in cloudMediaDataUrls even if Blob decoding fails
  }
  notifyMediaVaultChanged();
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('IndexedDB open timed out'));
    }, 2000);

    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(request.result);
      };
      request.onerror = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        reject(request.error ?? new Error('Unable to open local file vault'));
      };
      request.onblocked = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        reject(new Error('Local file vault blocked'));
      };
    } catch (err) {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        reject(err instanceof Error ? err : new Error('IndexedDB unavailable'));
      }
    }
  });
}

async function saveFallbackToLocalStorage(entry: StoredMediaFile): Promise<void> {
  if (!entry.mimeType.startsWith('image/') || entry.size > 800 * 1024) return;
  try {
    const dataUrl = await readBlobAsDataUrl(entry.blob);
    window.localStorage.setItem(
      `${FALLBACK_LS_PREFIX}${entry.id}`,
      JSON.stringify({
        name: entry.name,
        mimeType: entry.mimeType,
        size: entry.size,
        dataUrl,
        savedAt: entry.savedAt,
      }),
    );
  } catch {
    // Ignore quota errors in fallback storage
  }
}

function readFallbackFromLocalStorage(id: string): StoredMediaFile | null {
  try {
    const raw = window.localStorage.getItem(`${FALLBACK_LS_PREFIX}${id}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      name: string;
      mimeType: string;
      size: number;
      dataUrl: string;
      savedAt: string;
    };
    if (!parsed?.dataUrl) return null;
    const blob = dataUrlToBlob(parsed.dataUrl, parsed.mimeType || 'image/jpeg');
    return {
      id,
      name: parsed.name || 'photo.jpg',
      mimeType: parsed.mimeType || blob.type || 'image/jpeg',
      size: blob.size,
      blob,
      savedAt: parsed.savedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function saveMediaFile(
  id: string,
  file: File | Blob,
  name: string,
  mimeType: string,
): Promise<void> {
  const safeMime = mimeType || file.type || 'application/octet-stream';
  const buffer = await file.arrayBuffer();
  const cleanBlob = new Blob([buffer], { type: safeMime });
  const savedAt = new Date().toISOString();

  const memEntry: StoredMediaFile = {
    id,
    name: name || 'attachment',
    mimeType: safeMime,
    size: cleanBlob.size,
    blob: cleanBlob,
    savedAt,
  };

  // Cache immediately in memory so UI previews render with zero latency
  memoryVault.set(id, memEntry);

  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: StoredIdbRecord = {
        id,
        name: memEntry.name,
        mimeType: safeMime,
        size: cleanBlob.size,
        buffer,
        savedAt,
      };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save file locally'));
    });
  } catch {
    // IndexedDB unavailable or blocked: persist via localStorage fallback + memory
    await saveFallbackToLocalStorage(memEntry);
  }
}

export async function getMediaFile(id: string): Promise<StoredMediaFile | null> {
  if (!id) return null;

  const cached = memoryVault.get(id);
  if (cached) return cached;

  try {
    const db = await openVaultDb();
    const record = await new Promise<StoredIdbRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => resolve((req.result as StoredIdbRecord | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to read local file'));
    });

    if (record) {
      const blob = record.buffer
        ? new Blob([record.buffer], { type: record.mimeType || 'application/octet-stream' })
        : record.blob instanceof Blob
          ? record.blob
          : null;

      if (blob) {
        const entry: StoredMediaFile = {
          id: record.id,
          name: record.name,
          mimeType: record.mimeType || blob.type || 'application/octet-stream',
          size: record.size || blob.size,
          blob,
          savedAt: record.savedAt,
        };
        memoryVault.set(id, entry);
        return entry;
      }
    }
  } catch {
    // Fall through to localStorage fallback
  }

  const fb = readFallbackFromLocalStorage(id);
  if (fb) {
    memoryVault.set(id, fb);
    return fb;
  }

  return null;
}

export async function deleteMediaFile(id: string): Promise<void> {
  if (!id) return;
  memoryVault.delete(id);
  const hadCloud = cloudMediaDataUrls.delete(id);
  if (hadCloud) notifyMediaVaultChanged();
  try {
    window.localStorage.removeItem(`${FALLBACK_LS_PREFIX}${id}`);
  } catch {
    // ignore
  }
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to remove local file'));
    });
  } catch {
    // ignore if IndexedDB is unavailable
  }
}

export async function getMediaObjectUrl(id: string): Promise<string | null> {
  const entry = await getMediaFile(id);
  if (!entry) return null;
  return URL.createObjectURL(entry.blob);
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
