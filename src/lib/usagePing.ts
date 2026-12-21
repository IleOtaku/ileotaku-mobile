import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import { randomUUID } from 'expo-crypto';
import { Platform } from 'react-native';
import type { User } from 'firebase/auth';
import { API_ORIGIN } from './config';
import { apiUrl } from './policy';

const SENT = 'ileotaku:usage-ping:v1';
const VISITOR = 'ileotaku:visitor-id:v1';

/** Nigerian (WAT) day, so "today" matches the admin Usage tab. */
export function watDay(now = Date.now()) {
  return new Date(now + 3_600_000).toISOString().slice(0, 10);
}

async function visitorId() {
  const saved = await AsyncStorage.getItem(VISITOR);
  if (saved && /^[A-Za-z0-9_-]{16,64}$/.test(saved)) return saved;
  const id = randomUUID().replace(/-/g, '');
  await AsyncStorage.setItem(VISITOR, id);
  return id;
}

/** Once a day per account (or signed-out phone): tells the server someone used the app, and which
 * version. Sends nothing about what they did. Failures are silent and retried on the next open. */
export async function pingUsage(user: User | null, now = Date.now()) {
  if (Platform.OS === 'web') return false;
  const stamp = `${watDay(now)}|${user?.uid ?? 'guest'}`;
  if ((await AsyncStorage.getItem(SENT).catch(() => null)) === stamp) return false;
  try {
    const token = user ? await user.getIdToken() : null;
    const response = await fetch(apiUrl('/api/metrics/ping', API_ORIGIN), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-ileotaku-client': 'app', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ visitorId: await visitorId(), appVersion: Application.nativeApplicationVersion ?? undefined }),
    });
    if (!response.ok) return false;
    await AsyncStorage.setItem(SENT, stamp);
    return true;
  } catch { return false; }
}
