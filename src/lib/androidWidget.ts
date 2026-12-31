import { getCloudMediaDataUrl, getMediaFile } from './mediaVault';
import { getSpeciesTheme } from './speciesThemes';
import type { Pet } from '../types/pet411';

/**
 * Pushes the active pet's photo (cropped nicely around their face), gender accent color,
 * and next care summary to the native Android Home Screen Widget
 * (Pet411WidgetPlugin -> internal pet411_widget_photo.jpg -> Pet411WidgetProvider)
 * when running inside the installed Capacitor Android APK. Safely no-ops on web browsers.
 */
export interface AndroidWidgetPayload {
  petName: string;
  subtitle: string;
  nextCare: string;
  accentColor?: string;
  photoBase64?: string;
}

interface NativeWidgetPlugin {
  updateWidget?: (data: AndroidWidgetPayload) => Promise<void>;
}

function getNativeWidgetPlugin(): NativeWidgetPlugin | null {
  if (typeof window === 'undefined') return null;
  const capWindow = window as unknown as {
    Capacitor?: { Plugins?: { Pet411Widget?: NativeWidgetPlugin } };
  };
  return capWindow.Capacitor?.Plugins?.Pet411Widget ?? null;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode pet image for widget'));
    img.src = src;
  });
}

async function renderCuteWidgetPhotoBase64(
  pet: Pet,
  cloudPhotoDataUrl?: string,
): Promise<string> {
  let src = '';
  let revokeUrl: string | null = null;

  try {
    if (cloudPhotoDataUrl) {
      src = cloudPhotoDataUrl;
    }
    if (!src && pet.photoLocalId) {
      const cachedCloud = getCloudMediaDataUrl(pet.photoLocalId);
      if (cachedCloud) {
        src = cachedCloud;
      } else {
        const stored = await getMediaFile(pet.photoLocalId);
        if (stored?.blob) {
          src = URL.createObjectURL(stored.blob);
          revokeUrl = src;
        }
      }
    }
    if (!src && pet.photoUrl) {
      src = pet.photoUrl;
    }
    if (!src) {
      src = getSpeciesTheme(pet.species).presetPhotoUrl;
    }
    if (!src) return '';

    const img = await loadImageElement(src);
    const targetW = 560;
    const targetH = 300;
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    const imgW = img.naturalWidth || img.width;
    const imgH = img.naturalHeight || img.height;
    if (!imgW || !imgH) return '';

    // Cover crop biased slightly toward upper-center (30% down) so the pet's face & ears stay framed
    const scale = Math.max(targetW / imgW, targetH / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    const dx = (targetW - drawW) / 2;
    const dy = (targetH - drawH) * 0.28;

    ctx.drawImage(img, dx, dy, drawW, drawH);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    const comma = dataUrl.indexOf(',');
    return comma >= 0 ? dataUrl.slice(comma + 1) : '';
  } catch {
    return '';
  } finally {
    if (revokeUrl) {
      URL.revokeObjectURL(revokeUrl);
    }
  }
}

export function getWidgetAccentForGender(gender: Pet['gender']): string {
  if (gender === 'girl') return '#F472B6'; // Soft Cute Pink
  if (gender === 'boy') return '#60A5FA'; // Cute Sky Blue
  return '#FACC15'; // Signature PET411 Yellow
}

export async function syncAndroidHomeWidgetForPet(
  pet: Pet | null,
  subtitle: string,
  nextCare: string,
  cloudPhotoDataUrl?: string,
): Promise<void> {
  const plugin = getNativeWidgetPlugin();
  if (!plugin?.updateWidget) return;

  if (!pet) {
    try {
      await plugin.updateWidget({
        petName: 'PET411 Pet Care',
        subtitle: 'Daily feeding, care & reminders',
        nextCare,
        accentColor: '#FACC15',
        photoBase64: '',
      });
    } catch {
      // Non-blocking widget sync
    }
    return;
  }

  const photoBase64 = await renderCuteWidgetPhotoBase64(pet, cloudPhotoDataUrl);
  try {
    await plugin.updateWidget({
      petName: pet.name,
      subtitle,
      nextCare,
      accentColor: getWidgetAccentForGender(pet.gender),
      photoBase64,
    });
  } catch {
    // Non-blocking widget sync
  }
}
