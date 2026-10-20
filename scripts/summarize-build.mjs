import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function buildSummary(result, profile) {
  const builds = Array.isArray(result) ? result : [result];
  const build = builds.find(item => item?.platform === 'ANDROID' && item.status === 'FINISHED');
  if (!build) throw Error('No completed Android build was returned. Check the EAS build logs.');
  const url = new URL(build.artifacts?.buildUrl);
  if (url.protocol !== 'https:' || url.username || url.password || !['expo.dev', 'artifacts.eascdn.net'].includes(url.hostname)) throw Error('The build did not return a trusted Expo download address.');
  const apk = profile === 'preview' || profile === 'release';
  if (apk && !url.pathname.endsWith('.apk')) throw Error('The direct download build did not return an APK.');
  return `### ÍléOtaku Android ${apk ? 'APK' : 'Play bundle'}\n\n[Download the signed ${apk ? 'APK' : 'AAB'}](${url.href})\n\n${apk ? 'Open this link on your Android phone, download the APK, then tap Install. Android may ask you to allow installs from your browser. This build runs on its own; no Expo Go or development server is needed.' : 'This AAB is for Google Play. Use the preview profile for an APK you can install directly.'}\n`;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const summary = buildSummary(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), process.env.BUILD_PROFILE);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  console.log(summary);
}
