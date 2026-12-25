import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cutwise.game',
  appName: 'CUTWISE',
  webDir: 'dist',
  backgroundColor: '#20211F',
  android: {
    allowMixedContent: false,
    backgroundColor: '#20211F',
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    contentInset: 'never',
    backgroundColor: '#20211F',
    scrollEnabled: false,
  },
};

export default config;
