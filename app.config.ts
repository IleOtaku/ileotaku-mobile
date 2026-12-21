import type { ExpoConfig } from "expo/config";
import google from "./config/google.public.json";
import easProject from "./config/eas.public.json";
const projectId = process.env.EAS_PROJECT_ID || easProject.projectId;
const distribution = process.env.ILEOTAKU_DISTRIBUTION === 'store' || process.env.EAS_BUILD_PROFILE === 'production' ? 'store' : 'direct';
const appleSignInEnabled = process.env.EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED === '1';

const config: ExpoConfig = {
  name: "ÍléOtaku",
  slug: "ileotaku-mobile",
  version: "0.14.2",
  // OTA updates: JS-only fixes reach installed apps with the same version.
  // Bump the version (and build a new APK) whenever a native module changes.
  runtimeVersion: { policy: "appVersion" },
  ...(projectId
    ? { updates: { url: `https://u.expo.dev/${projectId}`, checkAutomatically: "ON_LOAD", fallbackToCacheTimeout: 0 } }
    : {}),
  scheme: "ileotaku",
  orientation: "portrait",
  userInterfaceStyle: "dark",
  icon: "./assets/icon.png",
  backgroundColor: "#0c0a07",
  ios: {
    bundleIdentifier: "com.ileotaku.mobile",
    supportsTablet: true,
    usesAppleSignIn: true,
    privacyManifests: { NSPrivacyTracking: false },
    config: { usesNonExemptEncryption: false },
  },
  android: {
    package: "com.ileotaku.mobile",
    permissions: ["android.permission.BLUETOOTH_CONNECT", "android.permission.MODIFY_AUDIO_SETTINGS"],
    ...(process.env.GOOGLE_SERVICES_JSON
      ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON }
      : {}),
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-icon.png",
      backgroundColor: "#0c0a07",
    },
    blockedPermissions: [
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
    ],
  },
  plugins: [
    [
      "expo-build-properties",
      {
        android: {
          extraProguardRules: [
            "# WebRTC M150 retains an unused JNI class-loader override helper.",
            "# Its generated JniZeroJni bridge is absent from the published AAR.",
            "# Normal WebRTC startup uses JniZero.init() and the default class loader.",
            "-dontwarn livekit.org.jni_zero.JniZeroJni",
          ].join("\n"),
        },
      },
    ],
    ["expo-notifications", { icon: "./assets/notification-icon.png", color: "#D4A843", defaultChannel: "activity-v3", sounds: ["./assets/sounds/notification.mp3", "./assets/sounds/ringtone.mp3", "./assets/sounds/message.mp3", "./assets/sounds/message_out.mp3", "./assets/sounds/call_ended.mp3", "./assets/sounds/story.mp3"] }],
    "@livekit/react-native-expo-plugin",
    [
      "@config-plugins/react-native-webrtc",
      {
        cameraPermission:
          "Use your camera only when you start or answer a video call.",
        microphonePermission: "Use your microphone for calls and voice notes.",
      },
    ],
    "expo-asset",
    ["expo-splash-screen", { backgroundColor: "#0c0a07", image: "./assets/brand-source.png", imageWidth: 144, resizeMode: "contain" }],
    "expo-apple-authentication",
    [
      "expo-audio",
      {
        microphonePermission:
          "Record voice notes to share in your IleOtaku conversations.",
        enableBackgroundPlayback: false,
        enableBackgroundRecording: false,
      },
    ],
    ...(google.iosClientId
      ? [
          [
            "react-native-nitro-google-signin",
            { iosUrlScheme: google.iosClientId.split(".").reverse().join(".") },
          ] as [string, { iosUrlScheme: string }],
        ]
      : []),
    "expo-router",
    "expo-font",
    "expo-document-picker",
    "expo-sharing",
    ["expo-media-library", { photosPermission: false, savePhotosPermission: "Save media you choose from your conversations.", granularPermissions: [] }],
    [
      "expo-image-picker",
      {
        photosPermission: "Choose clips to edit and share on IleOtaku.",
        cameraPermission:
          "Take photos and record videos for your conversations, or join a video call.",
        microphonePermission:
          "Record voice notes to share in your IleOtaku conversations.",
      },
    ],
    [
      "expo-video",
      { supportsBackgroundPlayback: false, supportsPictureInPicture: true },
    ],
  ],
  experiments: { typedRoutes: false },
  web: { bundler: "metro", output: "single", favicon: "./assets/favicon.png" },
  extra: { distribution, appleSignInEnabled, ...(projectId ? { eas: { projectId } } : {}) },
};
export default config;
