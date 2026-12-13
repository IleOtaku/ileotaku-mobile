import type { HistoryEntry, UserProfile } from '@/shared/webTypes';
import { hasPlatinum } from './accountPreferences';
export function streakRecord(days: string[] = []) {
  const sorted = [...new Set(days)].filter(day => /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day))).sort();
  let best = 0, run = 0, previous = 0;
  for (const day of sorted) { const value = Date.parse(day); run = value - previous === 86400000 ? run + 1 : 1; best = Math.max(best, run); previous = value; }
  return best;
}
export function readingInsights(history: HistoryEntry[], profile: UserProfile | null, range: 'all' | 'week' | 'month', now = Date.now()) {
  const valid = history.filter(row => Number.isFinite(Date.parse(row.readAt)) && Date.parse(row.readAt) <= now);
  const entries = valid.filter(row => range === 'all' || Date.parse(row.readAt) >= now - (range === 'week' ? 7 : 30) * 86400000);
  const series = new Map<string, { title: string; count: number }>();
  for (const row of entries) { const previous = series.get(row.mangaId); series.set(row.mangaId, { title: row.title, count: (previous?.count ?? 0) + 1 }); }
  const month = new Date(now), previousMonth = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() - 1, 1));
  return { favoriteGenre: profile?.favoriteGenre, mostRead: [...series.values()].sort((a, b) => b.count - a.count)[0], streakRecord: streakRecord(profile?.streakDays), average: entries.length / Math.max(1, range === 'week' ? 7 : range === 'month' ? 30 : new Set(entries.map(row => row.readAt.slice(0, 10))).size), thisMonth: valid.filter(row => row.readAt.startsWith(month.toISOString().slice(0, 7))).length, lastMonth: valid.filter(row => row.readAt.startsWith(previousMonth.toISOString().slice(0, 7))).length };
}
export const achievements = [
  { id: 'first-chapter', label: 'First Chapter', description: 'Read your first chapter.', icon: '📖' },
  { id: 'week-streak', label: '7-Day Streak', description: 'Read seven days in a row.', icon: '🔥' },
  { id: 'century-reader', label: 'Century Reader', description: 'Read 100 chapters.', icon: '⭐' },
  { id: 'five-hundred-reader', label: 'Voracious Reader', description: 'Read 500 chapters.', icon: '📚' },
  { id: 'legend', label: 'Legend', description: 'Read 1,000 chapters.', icon: '🏆' },
  { id: 'platinum-member', label: 'Platinum Member', description: 'Join Platinum.', icon: '💎' },
  { id: 'pan-african', label: 'Pan-African', description: 'Read five African original series.', icon: '🌍' },
  { id: 'early-adopter', label: 'Early Adopter', description: 'Joined during the founding year.', icon: '✨' },
  { id: 'creator-fan', label: 'Creator Fan', description: 'Follow three creators.', icon: '❤️' },
  { id: 'power-reader', label: 'Power Reader', description: 'Read ten chapters in a day.', icon: '🚀' },
] as const;
export function achievementUnlocked(profile: UserProfile, id: string) {
  if (profile.achievements?.includes(id)) return true;
  switch (id) {
    case 'first-chapter': return (profile.chaptersRead ?? 0) >= 1;
    case 'week-streak': return streakRecord(profile.streakDays) >= 7;
    case 'century-reader': return (profile.chaptersRead ?? 0) >= 100;
    case 'five-hundred-reader': return (profile.chaptersRead ?? 0) >= 500;
    case 'legend': return (profile.chaptersRead ?? 0) >= 1000;
    case 'platinum-member': return hasPlatinum(profile);
    case 'early-adopter': return Date.parse(profile.createdAt) < Date.parse('2027-01-01');
    case 'creator-fan': return (profile.following?.length ?? 0) >= 3;
    default: return false;
  }
}
