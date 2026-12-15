import { api } from './api';
import type { ViewChoice } from './viewControls';

/** A message waiting on the server to be delivered (see the web app's /api/dms/scheduled). */
export type ScheduledItem = {
  id: string;
  conversationId: string;
  text: string;
  sendAt: string;
  status: 'pending' | 'failed';
  viewSettings?: NonNullable<ViewChoice>;
  failure?: string;
};

export const MIN_LEAD_MS = 60_000;
export const MAX_LEAD_MS = 365 * 24 * 3600_000;

export function scheduleMessage(conversationId: string, text: string, sendAt: Date, viewSettings?: ViewChoice) {
  return api<{ item: ScheduledItem }>('/api/dms/scheduled', {
    conversationId, text, sendAt: sendAt.toISOString(), ...(viewSettings ? { viewSettings } : {}),
  }).then(result => result.item);
}

export function listScheduled(conversationId: string, signal?: AbortSignal) {
  return api<{ items: ScheduledItem[] }>(`/api/dms/scheduled?conversationId=${encodeURIComponent(conversationId)}`, undefined, true, signal)
    .then(result => result.items);
}

export function cancelScheduled(id: string) {
  return api<{ success: true }>(`/api/dms/scheduled?id=${encodeURIComponent(id)}`, {}, true, undefined, 'DELETE');
}

/** Without an id: deliver anything already due (opening the app shouldn't wait for the next run). */
export function releaseScheduled(id?: string) {
  return api<{ sent: number }>('/api/dms/scheduled/release', id ? { id } : {});
}

/** Quick picks for the schedule sheet, all at least a few minutes ahead of `now`. */
export function schedulePresets(now = new Date()): { label: string; at: Date }[] {
  const at = (days: number, hour: number) => {
    const value = new Date(now);
    value.setDate(value.getDate() + days);
    value.setHours(hour, 0, 0, 0);
    return value;
  };
  const tonight = at(0, 20);
  const presets = [
    { label: 'In 1 hour', at: new Date(now.getTime() + 3600_000) },
    ...(tonight.getTime() - now.getTime() > 30 * 60_000 ? [{ label: 'Tonight · 8 PM', at: tonight }] : []),
    { label: 'Tomorrow · 9 AM', at: at(1, 9) },
    { label: 'Tomorrow · 8 PM', at: at(1, 20) },
  ];
  return presets;
}

/** Builds a send time from the sheet's day offset and clock, and checks it against the server's window. */
export function customTime(dayOffset: number, hour: number, minute: number, now = new Date()): Date {
  if (!Number.isInteger(dayOffset) || dayOffset < 0 || dayOffset > 365) throw Error('Pick a day within the next year.');
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) throw Error('Pick a valid time.');
  const value = new Date(now);
  value.setDate(value.getDate() + dayOffset);
  value.setHours(hour, minute, 0, 0);
  checkSendTime(value, now);
  return value;
}

export function checkSendTime(value: Date, now = new Date()) {
  const lead = value.getTime() - now.getTime();
  if (!Number.isFinite(lead) || lead < MIN_LEAD_MS) throw Error('Pick a time at least a minute from now.');
  if (lead > MAX_LEAD_MS) throw Error('You can schedule up to a year ahead.');
}

export function formatSendTime(value: Date | string, now = new Date()) {
  const date = typeof value === 'string' ? new Date(value) : value;
  const day = new Date(date); day.setHours(0, 0, 0, 0);
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const days = Math.round((day.getTime() - today.getTime()) / 86400_000);
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (days === 0) return `Today · ${time}`;
  if (days === 1) return `Tomorrow · ${time}`;
  return `${date.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })} · ${time}`;
}
