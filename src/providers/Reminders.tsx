import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { useSession } from './Session';
import { hasPlatinum } from '@/lib/accountPreferences';
let queue: Promise<unknown> = Promise.resolve();
export function scheduleReadingReminder(uid?: string, time?: string, alive = () => true): Promise<void> {
  const job = queue.catch(() => {}).then(async () => {
    if (Platform.OS === 'web' || !alive()) return;
    if (time && (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !(await Notifications.getPermissionsAsync()).granted)) throw Error('Allow notifications and choose a valid local time first.');
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    if (!alive()) return;
    for (const item of existing) if (item.content.data?.kind === 'reading-reminder') await Notifications.cancelScheduledNotificationAsync(item.identifier);
    if (!uid || !time || !alive()) return;
    const [hour, minute] = time.split(':').map(Number);
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('reading-v2', { name: 'Reading reminders', importance: AndroidImportance.DEFAULT, sound: 'notification.mp3' });
    const identifier = await Notifications.scheduleNotificationAsync({ identifier: `reading-reminder-${uid}`, content: { title: 'Your next chapter is waiting', body: 'A few pages. Another world. Make a little time for yourself.', sound: 'notification.mp3', data: { kind: 'reading-reminder', targetUid: uid, url: '/library' } }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: 'reading-v2' } });
    if (!alive()) await Notifications.cancelScheduledNotificationAsync(identifier);
  });
  queue = job;
  return job;
}
export function ReadingReminder() {
  const { user, profile } = useSession(), uid = user?.uid, time = hasPlatinum(profile) ? profile?.reminderTime : undefined;
  useEffect(() => { let alive = true; void scheduleReadingReminder(uid, time, () => alive).catch(() => {}); return () => { alive = false; }; }, [uid, time]);
  return null;
}
