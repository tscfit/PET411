import { Capacitor } from '@capacitor/core';
import type { PetVideoItem } from '../types/pet411';
import { openExternalAuthBrowser } from './mobileAuth';

interface NativeYouTubeRawItem {
  videoId?: string;
  title?: string;
  channel?: string;
  duration?: string;
  url?: string;
}

interface NativeYouTubePlugin {
  searchVideos: (options: {
    query: string;
    fallbackQuery?: string;
    maxResults?: number;
  }) => Promise<{ videos?: NativeYouTubeRawItem[] }>;
  openVideo: (options: { videoId?: string; url?: string }) => Promise<void>;
}

function getNativeYouTubePlugin(): NativeYouTubePlugin | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!Capacitor.isNativePlatform()) return null;
  } catch {
    return null;
  }
  const capWindow = window as unknown as {
    Capacitor?: {
      Plugins?: {
        Pet411YouTube?: NativeYouTubePlugin;
      };
    };
  };
  const plugin = capWindow.Capacitor?.Plugins?.Pet411YouTube;
  return plugin && typeof plugin.searchVideos === 'function' ? plugin : null;
}

export function isNativeYouTubeAvailable(): boolean {
  return getNativeYouTubePlugin() !== null;
}

/**
 * Cleans casual user-entered breed text (e.g. "Carin breed I think" -> "Carin")
 * so YouTube search always returns accurate, relevant pet videos.
 */
export function cleanBreedForSearch(rawBreed?: string): string {
  if (!rawBreed) return '';
  const cleaned = rawBreed
    .replace(/\b(i\s+think|not\s+sure|maybe|probably|possibly|kind\s+of|sort\s+of|looks\s+like|unknown|breed|mixed\s+with)\b/gi, ' ')
    .replace(/[?!()[\]{}"'`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 40);
}

export async function searchNativeYouTubeVideos(options: {
  query: string;
  fallbackQuery: string;
  category: string;
  summaryFallback: string;
  maxResults?: number;
}): Promise<PetVideoItem[]> {
  const plugin = getNativeYouTubePlugin();
  if (!plugin) {
    throw new Error('Native Android YouTube search is unavailable.');
  }

  const res = await plugin.searchVideos({
    query: options.query,
    fallbackQuery: options.fallbackQuery,
    maxResults: options.maxResults ?? 6,
  });

  const rawList = Array.isArray(res?.videos) ? res.videos : [];
  const seen = new Set<string>();
  const mapped: PetVideoItem[] = [];

  for (const item of rawList) {
    const videoId = typeof item.videoId === 'string' ? item.videoId.trim() : '';
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId) || seen.has(videoId)) continue;
    seen.add(videoId);
    const title = (item.title || '').trim() || 'Pet Video';
    const channel = (item.channel || '').trim() || 'YouTube';
    const duration = (item.duration || '').trim();
    const summary = duration
      ? `${duration} · ${options.summaryFallback}`
      : options.summaryFallback;

    mapped.push({
      videoId,
      title,
      channel,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      category: options.category,
      summary,
    });
  }

  return mapped;
}

/**
 * Builds a WebView-compatible YouTube embed URL.
 * Pairing standard youtube.com/embed with referrerPolicy="strict-origin-when-cross-origin"
 * prevents YouTube Error 153 inside Capacitor Android WebView.
 */
export function getYouTubeEmbedUrl(videoId: string): string {
  const safeId = encodeURIComponent(videoId.trim());
  return `https://www.youtube.com/embed/${safeId}?rel=0&playsinline=1&modestbranding=1&fs=1`;
}

/**
 * Opens a YouTube video natively in the Android YouTube app when on the APK,
 * or in a safe external browser tab on web.
 */
export async function openYouTubeExternally(video: {
  videoId?: string;
  url: string;
}): Promise<void> {
  const safeUrl =
    video.videoId && /^[a-zA-Z0-9_-]{11}$/.test(video.videoId)
      ? `https://www.youtube.com/watch?v=${video.videoId}`
      : video.url;

  const plugin = getNativeYouTubePlugin();
  if (plugin && typeof plugin.openVideo === 'function') {
    try {
      await plugin.openVideo({ videoId: video.videoId || '', url: safeUrl });
      return;
    } catch {
      // fall through to external browser helper
    }
  }

  await openExternalAuthBrowser(safeUrl);
}
