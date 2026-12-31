interface CapacitorConfig {
  appId: string;
  appName: string;
  webDir: string;
  server?: {
    androidScheme?: string;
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
 * - Adapts automatically to all phone/tablet screen sizes and both vertical (portrait) &
 *   horizontal (landscape) orientations via edge-to-edge safe-area insets (no orientation lock).
 * - Connects to the same Stripe account as TSCFIT via server-side STRIPE_SECRET_KEY.
 */
const config: CapacitorConfig = {
  appId: 'com.pet411.app',
  appName: 'PET411',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#FEFCE8',
    adjustMarginsForEdgeToEdge: 'auto',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_pet411',
      iconColor: '#FACC15',
      sound: 'default',
    },
  },
};

export default config;
