import fs from 'node:fs';
const defaults = JSON.parse(fs.readFileSync(new URL('../config/firebase.public.json', import.meta.url), 'utf8'));
const required = { apiKey: 'API_KEY', authDomain: 'AUTH_DOMAIN', projectId: 'PROJECT_ID', storageBucket: 'STORAGE_BUCKET', messagingSenderId: 'MESSAGING_SENDER_ID', appId: 'APP_ID' };
const config = Object.fromEntries(Object.entries(required).map(([key, suffix]) => [key, process.env[`EXPO_PUBLIC_FIREBASE_${suffix}`] || defaults[key]]));
const errors = [];
for (const [key, value] of Object.entries(config)) if (!value || /placeholder|example|build-only/i.test(value)) errors.push(`Missing real public Firebase setting: ${key}`);
if (config.projectId !== 'ileotaku-17a2d') errors.push('Production must share ileotaku.com’s existing Firebase project.');
if ((process.env.EXPO_PUBLIC_API_ORIGIN || 'https://ileotaku.com') !== 'https://ileotaku.com') errors.push('Production API origin must be https://ileotaku.com.');
if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(process.env.EAS_PROJECT_ID || '')) errors.push('Run eas init and configure EAS_PROJECT_ID before building a signed release.');
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('Release configuration matches IleOtaku’s existing backend.');
