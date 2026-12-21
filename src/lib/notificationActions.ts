import * as Notifications from 'expo-notifications';
import { AndroidImportance as I, AndroidNotificationVisibility as V } from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { Platform } from 'react-native';

/** Category the server puts on DM pushes (data key `categoryId`). */
export const DM_CATEGORY = 'dm';
export const REPLY_ACTION = 'reply';
export const READ_ACTION = 'read';
/** Runs Reply and Mark as read while the app is in the background or closed. */
export const NOTIFICATION_ACTION_TASK = 'ileotaku-notification-action';
/** Channel ids are immutable once created; v3 carries the trimmed tone and the white icon. */
export const CHANNELS = { messages: 'messages-v3', activity: 'activity-v3', calls: 'calls-v3', reading: 'reading-v3' } as const;
export const OLD_CHANNELS = ['messages', 'calls', 'messages-v2', 'calls-v2', 'reading-v2'];
export const SOUND_VERSION = 3;

/** Creates IleOtaku's notification channels and removes older generations from the phone's settings. */
export async function ensureNotificationChannels() {
  if (Platform.OS !== 'android') return;
  const tone = { sound: 'notification.mp3', lockscreenVisibility: V.PRIVATE, lightColor: '#D4A843', enableVibrate: true };
  await Promise.all([
    Notifications.setNotificationChannelAsync(CHANNELS.messages, { name: 'Messages', description: 'Direct and group messages', importance: I.HIGH, vibrationPattern: [0, 180, 90, 180], ...tone }),
    Notifications.setNotificationChannelAsync(CHANNELS.activity, { name: 'Activity', description: 'Likes, comments, follows, gifts, reviews and other updates', importance: I.HIGH, vibrationPattern: [0, 160], ...tone }),
    Notifications.setNotificationChannelAsync(CHANNELS.calls, { name: 'Incoming calls', importance: I.MAX, vibrationPattern: [0, 300, 800], lockscreenVisibility: V.PRIVATE, sound: 'ringtone.mp3' }),
    Notifications.setNotificationChannelAsync(CHANNELS.reading, { name: 'Reading reminders', importance: I.DEFAULT, sound: 'notification.mp3' }),
  ]);
  await Promise.all(OLD_CHANNELS.map((id) => Notifications.deleteNotificationChannelAsync(id).catch(() => {})));
}

type Response = Pick<Notifications.NotificationResponse, 'actionIdentifier' | 'userText'> & {
  notification: { date: number; request: { identifier: string; content: { title: string | null; data?: Record<string, unknown> | null; dataString?: string | null } } };
};

function parseObject(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value !== 'string' || value.length > 20000) return null;
  try { const parsed: unknown = JSON.parse(value); return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null; }
  catch { return null; }
}

/**
 * The push's data, whichever shape it arrives in. Listeners get it parsed as `data`, but the
 * background task Android starts for Reply and Mark as read gets the raw native bundle, where
 * a data-only push carries it only as the JSON string `dataString` (or as `data.body`).
 */
export function notificationData(content: { data?: unknown; dataString?: unknown }): Record<string, unknown> {
  const data = parseObject(content.data) ?? {};
  return { ...parseObject(data.body), ...parseObject(content.dataString), ...data };
}

export function isQuickAction(response: Pick<Response, 'actionIdentifier'>) {
  return response.actionIdentifier === REPLY_ACTION || response.actionIdentifier === READ_ACTION;
}

/** Both the background task and the foreground listener may see one tap; only the first acts. */
const handled = new Set<string>();
export function actionKey(response: Response) {
  return [response.notification.request.identifier, response.notification.date, response.actionIdentifier, response.userText ?? ''].join('\u0000');
}

export async function registerNotificationActions() {
  if (Platform.OS === 'web') return;
  await Notifications.setNotificationCategoryAsync(DM_CATEGORY, [
    { identifier: REPLY_ACTION, buttonTitle: 'Reply', textInput: { submitButtonTitle: 'Send', placeholder: 'Message' }, options: { opensAppToForeground: false } },
    { identifier: READ_ACTION, buttonTitle: 'Mark as read', options: { opensAppToForeground: false } },
  ]);
  if (!(await TaskManager.isTaskRegisteredAsync(NOTIFICATION_ACTION_TASK).catch(() => false)))
    await Notifications.registerTaskAsync(NOTIFICATION_ACTION_TASK);
}

/** Sends the reply or clears the unread count. Returns false when the response is an ordinary tap. */
export async function handleNotificationAction(response: Response): Promise<boolean> {
  if (!isQuickAction(response)) return false;
  const key = actionKey(response);
  if (handled.has(key)) return true;
  handled.add(key);
  const { identifier, content } = response.notification.request;
  const data = notificationData(content);
  const conversationId = typeof data.conversationId === 'string' && /^[\w-]{1,160}$/.test(data.conversationId) ? data.conversationId : '';
  try {
    const text = response.actionIdentifier === REPLY_ACTION ? (response.userText ?? '').trim() : '';
    if (typeof data.replyToken === 'string' && data.replyToken.length < 1000) {
      // One plain request with the pass the push carried: no Firebase start-up, so Android
      // doesn't stop the app before the reply leaves the phone.
      await quickReply(data.replyToken, key, text);
      await Notifications.dismissNotificationAsync(identifier);
      return true;
    }
    // Loaded here: a closed app runs this without mounting any screen.
    const [{ auth }, { sendDM, markDMRead }] = await Promise.all([import('./backend'), import('./messages')]);
    await auth.authStateReady();
    const uid = auth.currentUser?.uid;
    if (!uid || !conversationId || (typeof data.targetUid === 'string' && data.targetUid !== uid)) throw Error('Not signed in to this account.');
    if (response.actionIdentifier === REPLY_ACTION) {
      if (text) {
        // Same notification and text give the same message id, so a repeated delivery can't send twice.
        const id = 'nr-' + (await digestStringAsync(CryptoDigestAlgorithm.SHA256, key)).slice(0, 40);
        await sendDM(conversationId, uid, text, undefined, id);
      }
    }
    await markDMRead(conversationId, uid);
    await Notifications.dismissNotificationAsync(identifier);
  } catch {
    handled.delete(key);
    // Replace the spinner Android shows after a reply with a clear way back into the chat.
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: { title: content.title || 'IleOtaku', body: response.actionIdentifier === REPLY_ACTION ? 'Your reply wasn’t sent. Tap to open the chat.' : 'Couldn’t mark this chat as read.', data: { ...data, kind: 'reply-failed' } },
      trigger: Platform.OS === 'android' ? { channelId: CHANNELS.messages } : null,
    }).catch(() => {});
  }
  return true;
}

/** Sends the reply (or just marks the chat read) through the website, retrying once on a network error. */
export async function quickReply(token: string, key: string, text: string, attempt = 0): Promise<void> {
  const { API_ORIGIN } = await import('./config');
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 15000);
  try {
    const result = await fetch(`${API_ORIGIN.replace(/\/$/, '')}/api/dms/quick-reply`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
      // The same notification and text give the same key, so a repeated delivery can't send twice.
      body: JSON.stringify({ token, key: (await digestStringAsync(CryptoDigestAlgorithm.SHA256, key)).slice(0, 40), ...(text ? { text } : {}) }),
    });
    if (!result.ok) throw Object.assign(Error('Reply refused.'), { status: result.status });
  } catch (error) {
    if (attempt === 0 && !(error as { status?: number }).status) return quickReply(token, key, text, 1);
    throw error;
  } finally { clearTimeout(timer); }
}

// Module scope: Android starts this task without the UI when Reply is used on a closed app.
if (Platform.OS !== 'web' && !TaskManager.isTaskDefined(NOTIFICATION_ACTION_TASK)) {
  TaskManager.defineTask<Notifications.NotificationTaskPayload>(NOTIFICATION_ACTION_TASK, async ({ data, error }) => {
    if (error || !data || !('actionIdentifier' in data)) return;
    await handleNotificationAction(data as unknown as Response);
  });
}
