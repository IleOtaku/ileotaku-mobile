import type { ExpoConfig } from 'expo/config';
import google from './config/google.public.json';
import easProject from './config/eas.public.json';
const projectId = process.env.EAS_PROJECT_ID || easProject.projectId;

const config: ExpoConfig = {
  name: 'ÍléOtaku', slug: 'ileotaku-mobile', version: '0.5.0',
  scheme: 'ileotaku', orientation: 'portrait', userInterfaceStyle: 'dark',
  icon: './assets/icon.png', backgroundColor: '#0c0a07',
  ios: { bundleIdentifier: 'com.ileotaku.mobile', supportsTablet: true,
    config: { usesNonExemptEncryption: false } },
  android: { package: 'com.ileotaku.mobile',
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#0c0a07' },
    blockedPermissions: ['android.permission.RECORD_AUDIO', 'android.permission.CAMERA', 'android.permission.READ_EXTERNAL_STORAGE', 'android.permission.WRITE_EXTERNAL_STORAGE'] },
  plugins: [...(google.iosClientId ? [['react-native-nitro-google-signin', { iosUrlScheme: google.iosClientId.split('.').reverse().join('.') }] as [string, { iosUrlScheme: string }]] : []), 'expo-router', 'expo-font', 'expo-document-picker', 'expo-sharing', ['expo-image-picker', { photosPermission: 'Choose clips to edit and share on IleOtaku.', cameraPermission: false, microphonePermission: false }], ['expo-video', { supportsBackgroundPlayback: false, supportsPictureInPicture: false }]],
  experiments: { typedRoutes: false },
  web: { bundler: 'metro', output: 'single', favicon: './assets/favicon.png' },
  extra: { ...(projectId ? { eas: { projectId } } : {}) },
};
export default config;
