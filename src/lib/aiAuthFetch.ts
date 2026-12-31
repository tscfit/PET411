import { auth } from '../firebase';

/**
 * Authenticated fetch wrapper for PET411 backend routes (/api/pet-ai/* and /api/billing/*).
 * Attaches the signed-in user's verified Firebase ID token in the Authorization Bearer header
 * so the server can enforce the 24-hour free trial and $1.99/month Pet AI subscription.
 */
export async function authedApiFetch(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  const user = auth.currentUser;
  const headers = new Headers(init.headers);

  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }

  if (user) {
    const idToken = await user.getIdToken();
    headers.set('Authorization', `Bearer ${idToken}`);
  }

  const apiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '') || '';
  const isCapacitorNative =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'capacitor:' ||
      (window.location.hostname === 'localhost' && window.location.port === ''));
  const resolvedUrl =
    input.startsWith('/') && apiBase && isCapacitorNative ? `${apiBase}${input}` : input;

  return fetch(resolvedUrl, {
    ...init,
    headers,
  });
}
