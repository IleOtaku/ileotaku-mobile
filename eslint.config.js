// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/**'],
  },
  {
    files: ['src/components/FeedVideo.tsx', 'src/components/ClipPreview.tsx'],
    // Expo VideoPlayer is a mutable native handle. These assignments use its documented API.
    rules: { 'react-hooks/immutability': 'off' },
  },
]);
