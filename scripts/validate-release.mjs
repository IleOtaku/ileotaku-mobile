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
for (const [key, value] of Object.entries(config)) if (!value || /placeholder|example|build-only/i.test(value)) errors.push(`Missing real public Firebase setting: ${key}`);
if (config.projectId !== 'ileotaku-17a2d') errors.push('Production must share ileotaku.com’s existing Firebase project.');
if ((env.EXPO_PUBLIC_API_ORIGIN || 'https://ileotaku.com') !== 'https://ileotaku.com') errors.push('Production API origin must be https://ileotaku.com.');
if ((env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME || media.cloudName) !== media.cloudName || (env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET || media.uploadPreset) !== media.uploadPreset) errors.push('Production clip uploads must use the website’s existing media service.');
if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(env.EAS_PROJECT_ID || eas.projectId || '')) errors.push('Link the Expo project first: npm run configure:expo -- YOUR_EAS_PROJECT_UUID');
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('Release configuration matches IleOtaku’s existing backend.');
