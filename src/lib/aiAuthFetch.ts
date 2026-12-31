import { auth } from '../firebase';
import { isNativeMobileApp, isPrivatePreviewUrl, resolveMobileWebBase } from './mobileAuth';

export interface AuthedFetchOptions extends RequestInit {
  /** Maximum time before aborting slow mobile requests (defaults to 30s; 45s for AI media routes). */
  timeoutMs?: number;
}

const PREVIEW_APK_BLOCKED_MSG =
  'This APK is currently pointed at the private preview server URL, which blocks mobile app API requests. Publish PET411 to a public URL, then enter that URL in Account Settings → Mobile Server URL (or rebuild the APK with your published URL).';

/**
 * Authenticated fetch wrapper for PET411 backend routes (/api/pet-ai/* and /api/billing/*).
 * - Attaches the signed-in user's verified Firebase ID token in the Authorization Bearer header.
 * - Fails fast with a clear message when offline instead of showing an endless spinner.
 * - Enforces a sane request timeout on slow mobile networks so the user can always retry.
 * - Supports VITE_API_BASE_URL and custom public server URLs when running inside an installed Android APK.
 */
export async function authedApiFetch(
  input: string,
  init: AuthedFetchOptions = {},
): Promise<Response> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You are currently offline. Connect to the internet and tap Retry.');
  }

  const { timeoutMs, signal: externalSignal, ...fetchInit } = init;
  const defaultTimeout =
    input.includes('/identify') || input.includes('/speak') || input.includes('/transcribe') || input.includes('/scan')
      ? 45_000
      : 30_000;
  const effectiveTimeout = timeoutMs ?? defaultTimeout;

  const user = auth.currentUser;
  const headers = new Headers(fetchInit.headers);

  if (!headers.has('Content-Type') && fetchInit.body) {
    headers.set('Content-Type', 'application/json');
  }

  if (user) {
    const idToken = await user.getIdToken();
    headers.set('Authorization', `Bearer ${idToken}`);
  }

  const isCapacitorNative = isNativeMobileApp();
  const apiBase = isCapacitorNative ? resolveMobileWebBase() : '';
  const resolvedUrl =
    input.startsWith('/') && apiBase && isCapacitorNative ? `${apiBase}${input}` : input;

  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, effectiveTimeout);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      window.clearTimeout(timer);
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  try {
    const response = await fetch(resolvedUrl, {
      ...fetchInit,
      headers,
      signal: controller.signal,
    });
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (input.startsWith('/api/') && contentType.includes('text/html')) {
      throw new Error(
        isCapacitorNative && isPrivatePreviewUrl(apiBase)
          ? PREVIEW_APK_BLOCKED_MSG
          : 'Could not reach the PET411 server from this APK build. Rebuild the APK using your published public app URL.',
      );
    }
    return response;
  } catch (err) {
    if (timedOut) {
      throw new Error('That took too long on this connection. Please tap Retry.');
    }
    if (err instanceof TypeError) {
      if (isCapacitorNative && isPrivatePreviewUrl(apiBase)) {
        throw new Error(PREVIEW_APK_BLOCKED_MSG);
      }
      throw new Error('Could not reach the PET411 server. Check your internet connection and tap Retry.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}
