import React, { useState } from 'react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { ArrowRight, CheckCircle2, ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { Pet411Logo } from './Pet411Logo';

interface MobileAuthBridgeProps {
  state: string;
}

/**
 * Rendered in Chrome when the installed PET411 Android APK opens
 * `https://<live-app>/?mobileAuth=1&state=<state>`.
 * Runs standard Firebase Google Sign-In on the authorized web domain, sends the
 * Google OAuth credential to the one-time PKCE-bound server session, and redirects
 * back to `pet411://auth-callback`.
 */
export function MobileAuthBridge({ state }: MobileAuthBridgeProps) {
  const [status, setStatus] = useState<'idle' | 'signing_in' | 'done' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [callbackUrl, setCallbackUrl] = useState<string>(
    `pet411://auth-callback?state=${encodeURIComponent(state)}`,
  );
  const [signedInEmail, setSignedInEmail] = useState<string>('');

  const handleGoogleSignIn = async () => {
    setStatus('signing_in');
    setErrorMsg(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      const googleIdToken = cred?.idToken || '';
      const googleAccessToken = cred?.accessToken || '';

      if (!googleIdToken && !googleAccessToken) {
        throw new Error('Google did not return a sign-in token. Please try again.');
      }

      const firebaseIdToken = await result.user.getIdToken();
      const res = await fetch('/api/mobile-auth/complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${firebaseIdToken}`,
        },
        body: JSON.stringify({
          state,
          idToken: googleIdToken,
          accessToken: googleAccessToken,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        callbackUrl?: string;
        error?: string;
      };

      if (!res.ok || !payload.ok) {
        throw new Error(
          payload.error ||
            'Could not link your sign-in back to the PET411 app. Please return to the app and tap Sign In again.',
        );
      }

      const nextCallback =
        payload.callbackUrl || `pet411://auth-callback?state=${encodeURIComponent(state)}`;
      setCallbackUrl(nextCallback);
      setSignedInEmail(result.user.email || result.user.displayName || '');
      setStatus('done');

      // Automatically bounce back into the PET411 Android app
      window.location.href = nextCallback;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete Google sign-in.';
      if (msg.includes('popup-closed-by-user')) {
        setStatus('idle');
        setErrorMsg('Sign-in was cancelled. Tap Continue with Google to try again.');
        return;
      }
      setStatus('error');
      setErrorMsg(msg);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#FEFCE8] text-[#111111] flex flex-col">
      <header className="w-full bg-[#111111] border-b-2 border-[#FACC15] pt-safe px-safe">
        <div className="max-w-lg mx-auto px-5 h-16 flex items-center justify-between">
          <Pet411Logo variant="dark" size="md" />
          <span className="text-xs font-bold text-[#FACC15]">Android App Sign-In</span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-lg mx-auto px-5 py-10 flex items-center justify-center">
        <div className="w-full bg-white rounded-3xl p-6 sm:p-7 border-2 border-[#111111]/15 shadow-sm space-y-5">
          {status === 'done' ? (
            <>
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h1 className="font-display text-2xl font-extrabold text-[#111111]">
                  You&apos;re signed in!
                </h1>
                <p className="text-sm text-[#52524B]">
                  {signedInEmail
                    ? `Signed in as ${signedInEmail}. `
                    : ''}
                  Return to the PET411 app now — it will open your pets automatically.
                </p>
              </div>
              <a
                href={callbackUrl}
                className="w-full min-h-[54px] px-6 py-3.5 rounded-2xl bg-[#FACC15] text-[#111111] border-2 border-[#111111] font-extrabold text-base flex items-center justify-center gap-2.5 hover:bg-[#FDE047] transition-colors"
              >
                <span>Return to PET411 App</span>
                <ExternalLink className="w-5 h-5" />
              </a>
              <p className="text-xs text-center text-[#52524B]">
                If the button does not switch apps automatically, simply switch back to PET411 from your phone&apos;s app switcher.
              </p>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#52524B] inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#111111]" />
                  Secure PET411 Sign-In
                </p>
                <h1 className="font-display text-2xl font-extrabold text-[#111111] leading-tight">
                  Finish signing in to the PET411 Android app
                </h1>
                <p className="text-sm text-[#52524B] leading-relaxed">
                  Tap below to sign in with your Google account, then we&apos;ll send you right back into PET411.
                </p>
              </div>

              <button
                type="button"
                disabled={status === 'signing_in'}
                onClick={() => void handleGoogleSignIn()}
                className="w-full min-h-[54px] px-6 py-3.5 rounded-2xl bg-[#FACC15] text-[#111111] border-2 border-[#111111] font-extrabold text-base flex items-center justify-center gap-2.5 hover:bg-[#FDE047] transition-colors disabled:opacity-60"
              >
                {status === 'signing_in' ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    <span>Signing in with Google...</span>
                  </>
                ) : (
                  <>
                    <span>Continue with Google</span>
                    <ArrowRight className="w-5 h-5" />
                  </>
                )}
              </button>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-2xl bg-red-50 border border-red-200 p-3.5 text-xs font-semibold text-red-800 space-y-2"
                >
                  <p>{errorMsg}</p>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
