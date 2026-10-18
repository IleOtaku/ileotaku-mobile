import fs from 'node:fs';
const manifest = fs.readFileSync(process.argv[2] || 'android/app/src/main/AndroidManifest.xml', 'utf8');
const entries = [...manifest.matchAll(/<uses-permission\b([^>]+)>/g)].map(match => Object.fromEntries([...match[1].matchAll(/([\w:]+)\s*=\s*"([^"]*)"/g)].map(attribute => [attribute[1], attribute[2]])));
const microphone = entries.filter(entry => entry['android:name'] === 'android.permission.RECORD_AUDIO');
if (!microphone.some(entry => entry['tools:node'] !== 'remove') || microphone.some(entry => entry['tools:node'] === 'remove')) throw Error('Voice recording requires an unblocked RECORD_AUDIO permission. Check both Expo Audio and ImagePicker config plugins.');
if (entries.some(entry => entry['android:name'] === 'android.permission.CAMERA' && entry['tools:node'] !== 'remove')) throw Error('This release imports media and must not request camera access.');
console.log('Native permissions verified: voice notes can request microphone access; camera access stays disabled.');
