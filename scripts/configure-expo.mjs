import fs from 'node:fs';
const projectId = process.argv[2]?.trim();
if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(projectId || '')) {
  console.error('Usage: npm run configure:expo -- YOUR_EAS_PROJECT_UUID\nFind the project ID in Expo → your ileotaku-mobile project → Settings → General.');
  process.exit(1);
}
fs.writeFileSync(new URL('../config/eas.public.json', import.meta.url), JSON.stringify({ projectId }, null, 2) + '\n');
console.log('Expo project ID saved. This public identifier can be committed.\nNext: npm run build:preview');
