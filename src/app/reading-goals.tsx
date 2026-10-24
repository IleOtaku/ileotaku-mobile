import { useClock } from '@/hooks/useClock';
import { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useLoad } from '@/hooks/useLoad';
import { useSession } from '@/providers/Session';
import { challengeLeaderboard, readingGoals } from '@/lib/readingGoals';
import { achievements, achievementUnlocked } from '@/lib/readingInsights';
import { api } from '@/lib/api';
import { readableError } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import { Busy, Button, Label, Notice, type } from '@/components/ui';
export default function ReadingGoals() {
  const { user, profile } = useSession(), c = useColors(), now = useClock();
  const load = useLoad(() => user && profile ? readingGoals(user.uid, profile) : Promise.resolve(null), `${user?.uid}:${profile?.isPlatinum}`);
  const [busy, setBusy] = useState(false), [leaders, setLeaders] = useState<{ title: string; rows: Awaited<ReturnType<typeof challengeLeaderboard>> } | null>(null);
  if (!user || !profile) return <Notice title="Your reading goals" action="Sign in" onAction={() => router.push('/auth')} />;
  async function daily() {
    if (busy) return;
    setBusy(true);
    try { const result = await api<{ status: string; coins?: number }>('/api/coins/daily', { action: 'roulette' }); Alert.alert(result.status === 'already_spun' ? 'Already claimed today' : `You earned ${result.coins ?? 0} coins`, 'Come back tomorrow for your next daily reward.'); }
    catch (e) { Alert.alert('Couldn’t claim your reward', readableError(e)); } finally { setBusy(false); }
  }
  const weekly = new Set(profile.streakDays ?? []), days = Array.from({ length: 7 }, (_, i) => new Date(now - i * 86400000).toISOString().slice(0, 10)).filter(day => weekly.has(day)).length;
  return <ScrollView contentContainerStyle={{ padding: 24, gap: 22, paddingBottom: 70 }}><Label>YOUR READING JOURNEY</Label><Text style={type.title}>One more chapter.</Text><Text style={type.body}>{profile.chaptersRead ?? 0} chapters read · {profile.coins ?? 0} coins</Text><Button title="Claim daily coin reward" loading={busy} onPress={() => { void daily(); }} /><View style={{ padding: 18, borderRadius: 18, backgroundColor: c.surface, gap: 10 }}><Text style={type.heading}>{days} / 7 reading days</Text><Text style={type.small}>Your reading streak and earned coins are shared with the website.</Text></View>{load.loading ? <Busy /> : load.error ? <Notice title="Goals couldn’t load." detail={load.error} action="Try again" onAction={load.reload} /> : load.data?.personal.map(goal => <View key={goal.id} style={{ padding: 18, borderRadius: 18, backgroundColor: c.surface, gap: 12 }}><Text style={type.heading}>{goal.period}</Text><Text style={type.body}>{goal.current} / {goal.target} chapters {goal.completed ? '✓ Complete' : ''}</Text><View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: goal.target, now: Math.min(goal.target, goal.current) }} style={{ height: 6, backgroundColor: c.border, borderRadius: 3 }}><View style={{ height: 6, backgroundColor: c.gold, width: `${Math.min(100, goal.current / Math.max(1, goal.target) * 100)}%`, borderRadius: 3 }} /></View><Text style={type.small}>{goal.reward} coins on completion · Rewards are verified by IleOtaku.</Text></View>)}{load.data?.community.map(challenge => <View key={challenge.id} style={{ gap: 10, padding: 18, backgroundColor: c.surface, borderRadius: 18 }}><Label>COMMUNITY CHALLENGE</Label><Text style={type.heading}>{challenge.title}</Text><Text style={type.body}>{challenge.description}</Text><Text style={type.small}>Ends {new Date(challenge.endsAt).toLocaleDateString()} · {challenge.targetChapters} chapters</Text><Button secondary title="View leaderboard" onPress={() => { void challengeLeaderboard(challenge.id).then(rows => setLeaders({ title: challenge.title, rows })).catch(e => Alert.alert('Couldn’t load leaderboard', readableError(e))); }} /></View>)}{leaders && <View style={{ gap: 12 }}><Text style={type.heading}>{leaders.title}</Text>{leaders.rows.length ? leaders.rows.map((row, i) => <Text key={row.uid} style={type.body}>{i + 1}. {row.displayName} · {row.chapters} chapters</Text>) : <Text style={type.small}>No readers on the leaderboard yet.</Text>}</View>}<Label>YOUR ACHIEVEMENTS</Label>{achievements.map(item => { const unlocked = achievementUnlocked(profile, item.id); return <View key={item.id} style={{ flexDirection: 'row', gap: 14, padding: 16, borderWidth: 1, borderColor: unlocked ? c.gold : c.border, borderRadius: 18, opacity: unlocked ? 1 : .65 }}><Text style={{ fontSize: 28 }}>{item.icon}</Text><View style={{ flex: 1, gap: 4 }}><Text style={type.heading}>{item.label}{unlocked ? ' ✓' : ''}</Text><Text style={type.small}>{item.description}{!unlocked ? ' · Locked' : ''}</Text></View></View>; })}</ScrollView>;
}
