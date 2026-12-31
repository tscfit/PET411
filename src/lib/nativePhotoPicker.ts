/**
 * Bridge to the native Android Photo Picker Capacitor plugin (Pet411PhotoPickerPlugin.java)
 * bundled in the PET411 Android APK.
 *
 * Uses Android's official Photo Picker (MediaStore.ACTION_PICK_IMAGES on Android 13+ /
 * ACTION_OPEN_DOCUMENT fallback on Android 12 and below) so users can pick 1 or multiple
 * pet photos with zero storage permissions, full HEIC/EXIF support, and native downscaling
 * that never exhausts WebView memory.
 */

export interface NativePickedPhoto {
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
  sizeBytes: number;
  originalBytes: number;
  name: string;
}

interface NativePhotoPickerResult {
  cancelled?: boolean;
  photos?: NativePickedPhoto[];
}

interface NativePhotoPickerPlugin {
  pickPhotos?: (options?: {
    allowMultiple?: boolean;
    maxCount?: number;
    fitAlbum?: boolean;
  }) => Promise<NativePhotoPickerResult>;
}

function getNativePhotoPickerPlugin(): NativePhotoPickerPlugin | null {
  if (typeof window === 'undefined') return null;
  const capWindow = window as unknown as {
    Capacitor?: { Plugins?: { Pet411PhotoPicker?: NativePhotoPickerPlugin } };
  };
  return capWindow.Capacitor?.Plugins?.Pet411PhotoPicker ?? null;
}

export function isNativePhotoPickerAvailable(): boolean {
  return Boolean(getNativePhotoPickerPlugin()?.pickPhotos);
}

/**
 * Opens the native Android Photo Picker when running inside the installed PET411 APK.
 * Returns:
 * - `null` if native photo picker is not available (caller should fall back to <input type="file">)
 * - `[]` if the user cancelled the picker
 * - `NativePickedPhoto[]` with pre-compressed cloud-safe JPEG data URLs on success
 */
export async function pickNativeAndroidPhotos(options?: {
  allowMultiple?: boolean;
  maxCount?: number;
  fitAlbum?: boolean;
}): Promise<NativePickedPhoto[] | null> {
  const plugin = getNativePhotoPickerPlugin();
  if (!plugin?.pickPhotos) return null;

  const result = await plugin.pickPhotos({
    allowMultiple: Boolean(options?.allowMultiple),
    maxCount: Math.max(1, Math.min(8, options?.maxCount ?? 1)),
    fitAlbum: options?.fitAlbum ?? true,
  });

  if (result?.cancelled) return [];
  const photos = Array.isArray(result?.photos) ? result.photos : [];
  return photos.filter(
    (p): p is NativePickedPhoto =>
      Boolean(p) &&
      typeof p.dataUrl === 'string' &&
      p.dataUrl.startsWith('data:image/') &&
      typeof p.sizeBytes === 'number' &&
      p.sizeBytes > 0,
  );
}

/**
 * Converts a pre-compressed NativePickedPhoto dataUrl into a standard File object
 * (for AI breed identification or local mediaVault storage).
 */
export function nativePhotoToFile(photo: NativePickedPhoto): File {
  const parts = photo.dataUrl.split(',');
  const binary = atob(parts[1] || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], photo.name || `pet_photo_${Date.now()}.jpg`, {
    type: photo.mimeType || 'image/jpeg',
  });
}
