import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.vuong.gym4me',
  appName: 'Gym4Me',
  webDir: 'dist',
  android: {
    backgroundColor: '#090d16',
    allowMixedContent: false,
  },
  plugins: {
    Filesystem: {
      // Uses Android Documents/Gym4Me for direct Syncthing sync
    },
  },
};

export default config;
