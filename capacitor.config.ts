interface CapacitorConfig {
  appId: string;
  appName: string;
  webDir: string;
  server?: {
    androidScheme?: string;
    cleartext?: boolean;
  };
  android?: {
    allowMixedContent?: boolean;
    backgroundColor?: string;
    adjustMarginsForEdgeToEdge?: 'auto' | 'force' | 'disable';
  };
  plugins?: Record<string, Record<string, unknown>>;
}

/**
 * PET411 Android APK (Capacitor) configuration.
 * - App ID: com.pet411.app | Display Name: PET411 | Version synced from package.json (1.0.0).
 * - Uses HTTPS-only Android WebView scheme (cleartext disabled) with edge-to-edge safe areas.
 * - Supports both portrait & landscape phone/tablet orientations with dark #111111 status bar & splash.
 */
const config: CapacitorConfig = {
  appId: 'com.pet411.app',
  appName: 'PET411',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#111111',
    adjustMarginsForEdgeToEdge: 'force',
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#111111',
      overlaysWebView: false,
    },
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 1200,
      backgroundColor: '#111111',
      showSpinner: false,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_pet411',
      iconColor: '#FACC15',
      sound: 'default',
    },
  },
};

export default config;
