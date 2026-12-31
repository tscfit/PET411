import { useEffect, useRef } from 'react';

interface BackNavigationHandlerOptions {
  /** Returns true if an overlay, dialog, or nested state was closed/handled. */
  onHandleBack: () => boolean;
  /** Called on Android root screen when pressing Back once to warn before exit. */
  onRequestExitPrompt?: () => void;
}

/**
 * Coordinates Android hardware/gesture Back and browser Back behavior so pressing Back:
 * 1. Closes open modals, bottom sheets, or search overlays first (without discarding tab/scroll).
 * 2. Navigates from secondary tabs back to Today (Home) instead of unexpectedly exiting.
 * 3. Prompts "Press Back again to exit" on Android root screen so users don't lose work accidentally.
 */
export function useAndroidBackNavigation({
  onHandleBack,
  onRequestExitPrompt,
}: BackNavigationHandlerOptions) {
  const handlerRef = useRef(onHandleBack);
  const exitPromptRef = useRef(onRequestExitPrompt);
  const lastExitPressRef = useRef<number>(0);

  handlerRef.current = onHandleBack;
  exitPromptRef.current = onRequestExitPrompt;

  useEffect(() => {
    // 1. Native Capacitor Android hardware/gesture back button (if Capacitor App plugin is present)
    type CapAppPlugin = {
      addListener?: (
        event: 'backButton',
        cb: (data: { canGoBack: boolean }) => void,
      ) => Promise<{ remove: () => Promise<void> }> | { remove: () => void };
      exitApp?: () => Promise<void> | void;
    };

    const win = window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: { App?: CapAppPlugin };
      };
    };

    let removeCapListener: (() => void) | null = null;
    const capApp = win.Capacitor?.Plugins?.App;

    const handleNativeBack = () => {
      // If a form input is focused, blur it first so the Android keyboard dismisses cleanly
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT')
      ) {
        activeEl.blur();
        return;
      }

      if (handlerRef.current()) {
        return;
      }

      const now = Date.now();
      if (now - lastExitPressRef.current < 2400) {
        capApp?.exitApp?.();
      } else {
        lastExitPressRef.current = now;
        exitPromptRef.current?.();
      }
    };

    if (capApp?.addListener) {
      const maybePromise = capApp.addListener('backButton', handleNativeBack);
      if (maybePromise && typeof (maybePromise as Promise<{ remove: () => Promise<void> }>).then === 'function') {
        void (maybePromise as Promise<{ remove: () => Promise<void> }>).then((handle) => {
          removeCapListener = () => {
            void handle.remove();
          };
        });
      } else if (maybePromise && typeof (maybePromise as { remove?: () => void }).remove === 'function') {
        removeCapListener = () => (maybePromise as { remove: () => void }).remove();
      }
    }

    // Cordova / WebView fallback event
    const onBackButtonEvent = (e: Event) => {
      e.preventDefault();
      handleNativeBack();
    };
    document.addEventListener('backbutton', onBackButtonEvent, false);

    // 2. Browser History sentinel so Android Chrome/WebView gesture Back closes sheets/tabs cleanly
    const onPopState = () => {
      const handled = handlerRef.current();
      if (handled) {
        // Re-arm sentinel so subsequent Back gestures stay inside the app
        window.history.pushState({ pet411Nav: true }, '');
      }
    };

    window.addEventListener('popstate', onPopState);

    return () => {
      removeCapListener?.();
      document.removeEventListener('backbutton', onBackButtonEvent, false);
      window.removeEventListener('popstate', onPopState);
    };
  }, []);
}
