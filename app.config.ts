import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'ÍléOtaku', slug: 'ileotaku-mobile', version: '0.1.0',
  scheme: 'ileotaku', orientation: 'portrait', userInterfaceStyle: 'dark',
  icon: './assets/icon.png', backgroundColor: '#0c0a07',
  ios: { bundleIdentifier: 'com.ileotaku.mobile', supportsTablet: true,
    config: { usesNonExemptEncryption: false } },
  android: { package: 'com.ileotaku.mobile',
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#0c0a07' },
    blockedPermissions: ['android.permission.RECORD_AUDIO', 'android.permission.CAMERA'] },
  plugins: ['expo-router', 'expo-font', ['expo-video', { supportsBackgroundPlayback: false, supportsPictureInPicture: false }]],
  experiments: { typedRoutes: false },
  web: { bundler: 'metro', output: 'single', favicon: './assets/favicon.png' },
  extra: { ...(process.env.EAS_PROJECT_ID ? { eas: { projectId: process.env.EAS_PROJECT_ID } } : {}) },
};
export default config;
