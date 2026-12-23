import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'cl.valdiclean.sneakers',
  appName: 'Valdiclean Sneakers',
  webDir: 'dist',
  android: { backgroundColor: '#0D3B66' },
  plugins: {
    SplashScreen: { backgroundColor: '#0D3B66', launchShowDuration: 1200, showSpinner: false },
  },
};

export default config;
