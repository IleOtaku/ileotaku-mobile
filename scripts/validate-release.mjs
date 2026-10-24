import fs from 'node:fs';
import { parseEnv } from 'node:util';
const localFile = new URL('../.env.local', import.meta.url);
const local = fs.existsSync(localFile) ? parseEnv(fs.readFileSync(localFile, 'utf8')) : {};
const env = { ...local, ...process.env };
const defaults = JSON.parse(fs.readFileSync(new URL('../config/firebase.public.json', import.meta.url), 'utf8'));
const eas = JSON.parse(fs.readFileSync(new URL('../config/eas.public.json', import.meta.url), 'utf8'));
const media = JSON.parse(fs.readFileSync(new URL('../config/media.public.json', import.meta.url), 'utf8'));
const required = { apiKey: 'API_KEY', authDomain: 'AUTH_DOMAIN', projectId: 'PROJECT_ID', storageBucket: 'STORAGE_BUCKET', messagingSenderId: 'MESSAGING_SENDER_ID', appId: 'APP_ID' };
const config = Object.fromEntries(Object.entries(required).map(([key, suffix]) => [key, env[`EXPO_PUBLIC_FIREBASE_${suffix}`] || defaults[key]]));
const errors = [];
const [nodeMajor, nodeMinor] = process.versions.node.split('.').map(Number);
if (nodeMajor !== 24 || nodeMinor < 12) errors.push(`Use Node 24 LTS, version 24.12.0 or newer within Node 24 (current: ${process.version}). The Firebase SDK requires it. The repository pins Node 24.20.0 in .nvmrc.`);
for (const [key, value] of Object.entries(config)) if (!value || /placeholder|example|build-only/i.test(value)) errors.push(`Missing real public Firebase setting: ${key}`);
if (config.projectId !== 'ileotaku-17a2d') errors.push('Production must share ileotaku.com’s existing Firebase project.');
if (!['https://ileotaku.com', 'https://www.ileotaku.com'].includes(env.EXPO_PUBLIC_API_ORIGIN || 'https://www.ileotaku.com')) errors.push('Production API origin must be https://www.ileotaku.com.');
if ((env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME || media.cloudName) !== media.cloudName || (env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET || media.uploadPreset) !== media.uploadPreset) errors.push('Production clip uploads must use the website’s existing media service.');
if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(env.EAS_PROJECT_ID || eas.projectId || '')) errors.push('Link the Expo project first: npm run configure:expo -- YOUR_EAS_PROJECT_UUID');
if (env.EAS_BUILD_PLATFORM === 'android' && ['production', 'release', 'preview'].includes(env.EAS_BUILD_PROFILE)) {
  try {
    if (!env.GOOGLE_SERVICES_JSON || !fs.existsSync(env.GOOGLE_SERVICES_JSON)) throw Error('missing');
    const nativeFirebase = JSON.parse(fs.readFileSync(env.GOOGLE_SERVICES_JSON, 'utf8'));
    if (nativeFirebase.project_info?.project_id !== config.projectId || String(nativeFirebase.project_info?.project_number) !== String(config.messagingSenderId) || !nativeFirebase.client?.some(client => client.client_info?.android_client_info?.package_name === 'com.ileotaku.mobile')) throw Error('mismatch');
  } catch { errors.push('Set the matching GOOGLE_SERVICES_JSON file in the matching EAS environment before building the Android app. It must belong to ileotaku-17a2d and com.ileotaku.mobile.'); }
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('Release configuration matches IleOtaku’s existing backend.');
