/**
 * Pushes the active pet & next care summary to the native Android Home Screen Widget
 * (Pet411WidgetPlugin -> SharedPreferences -> Pet411WidgetProvider) when running inside
 * the installed Capacitor Android APK. Safely no-ops on web browsers.
 */
export interface AndroidWidgetPayload {
  petName: string;
  subtitle: string;
  nextCare: string;
}

export function syncAndroidHomeWidget(payload: AndroidWidgetPayload): void {
  if (typeof window === 'undefined') return;
  try {
    const capWindow = window as unknown as {
      Capacitor?: {
        Plugins?: {
          Pet411Widget?: {
            updateWidget?: (data: AndroidWidgetPayload) => Promise<void>;
          };
        };
      };
    };
    const plugin = capWindow.Capacitor?.Plugins?.Pet411Widget;
    if (plugin?.updateWidget) {
      void plugin.updateWidget(payload).catch(() => {
        // Non-blocking widget sync
      });
    }
  } catch {
    // Ignore when running outside native Capacitor Android APK
  }
}
