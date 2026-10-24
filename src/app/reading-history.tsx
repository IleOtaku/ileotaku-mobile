import { readingInsights } from '@/lib/readingInsights';
import { FilterBar } from '@/components/FilterBar';
import { useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { useClock } from '@/hooks/useClock';
import { clearReadingHistory, historySummary, readingHistory, removeHistory } from '@/lib/readingHistory';
import { hasPlatinum } from '@/lib/accountPreferences';
import { readableError } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import { FilterChip } from '@/components/FilterChip';
import { Busy, Button, Field, Label, Notice, type } from '@/components/ui';
import { MotionPressable } from '@/components/Motion';
export default function History() {
  const { user } = useSession();
  return user ? <SignedInHistory key={user.uid} uid={user.uid} /> : <Notice title="Your reading journey lives here." action="Sign in" onAction={() => router.push('/auth')} />;
}
function SignedInHistory({ uid }: { uid: string }) {
  const { profile } = useSession(), c = useColors(), [range, setRange] = useState<'week' | 'month' | 'all'>('all'), [search, setSearch] = useState(''), [busy, setBusy] = useState(false), [shown, setShown] = useState(40), lock = useRef(false);
  const load = useLoad(() => readingHistory(uid), uid), now = useClock(60000);
  const entries = useMemo(() => load.data || [], [load.data]);
  const summary = useMemo(() => historySummary(entries, range, now), [entries, range, now]);
  const insights = readingInsights(entries, profile, range, now);
  const cutoff = range === 'all' ? 0 : now - (range === 'week' ? 7 : 30) * 86400000;
  const filtered = entries.filter(row => Date.parse(row.readAt) >= cutoff && `${row.title} ${row.chapterLabel}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  async function act(operation: () => Promise<void>) { if (lock.current) return; lock.current = true; setBusy(true); try { await operation(); await load.reload(); } catch (error) { Alert.alert('History couldn’t update', readableError(error)); } finally { lock.current = false; setBusy(false); } }
  function clear(days?: number) { Alert.alert('Clear reading history?', days ? `Remove history older than ${days} days? Your saved library and reading position are kept.` : 'Remove your entire reading history on the web and mobile? Your saved library and reading position are kept.', [{ text: 'Keep it', style: 'cancel' }, { text: 'Clear', style: 'destructive', onPress: () => { void act(() => clearReadingHistory(uid, days ? new Date(Date.now() - days * 86400000).toISOString() : undefined)); } }]); }
  return <FlatList data={filtered.slice(0, shown)} keyExtractor={row => row.id} contentContainerStyle={{ padding: 24, gap: 14, paddingBottom: 60 }} refreshing={load.loading} onRefresh={load.reload}
    ListHeaderComponent={<View style={{ gap: 20, marginBottom: 8 }}><Label>YOUR READING JOURNEY</Label><Text style={type.title}>Every world{'\n'}leaves a mark.</Text><FilterBar>{([{ id: 'all', label: 'All' }, { id: 'week', label: '7 days' }, { id: 'month', label: '30 days' }] as const).map(item => <FilterChip key={item.id} label={item.label} selected={range === item.id} onPress={() => { setRange(item.id); setShown(40); }} />)}</FilterBar>
      <View style={{ padding: 20, borderRadius: 22, backgroundColor: c.surface, gap: 10 }}><Text style={type.heading}>{summary.visits} chapter visits · {summary.titles} worlds</Text>{hasPlatinum(profile) ? <><Text style={type.body}>{summary.measured ? `${Math.round(summary.minutes)} minutes read · longest visit ${Math.round(summary.longest || 0)} min` : 'Reading time will appear after your first measured session.'}</Text><Text style={type.body}>{insights.streakRecord} day best streak · {insights.average.toFixed(1)} chapter visits per day</Text><Text style={type.body}>{insights.thisMonth} visits this month · {insights.lastMonth} last month</Text>{insights.mostRead && <Text style={type.body}>Most read: {insights.mostRead.title} · {insights.mostRead.count} visits</Text>}{insights.favoriteGenre && <Text style={type.body}>Favorite genre: {insights.favoriteGenre}</Text>}<Text style={type.small}>Time is measured while the reader is visible. Older entries may have no time recorded.</Text></> : <Text style={type.small}>Platinum members can see measured reading time and their longest visit here.</Text>}<Text style={type.small}>Based on your latest {entries.length}{entries.length === 1000 ? ' (up to 1,000)' : ''} history entries. Repeat visits are counted separately.</Text></View>
      <Field label="Find a title or chapter" value={search} onChangeText={value => { setSearch(value); setShown(40); }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}><Button secondary title="Clear older than 30 days" disabled={busy} onPress={() => clear(30)} /><Button secondary title="Clear all history" disabled={busy} onPress={() => clear()} /></View>
      {!!load.error && <Text accessibilityRole="alert" style={[type.body, { color: c.danger }]}>{load.error}</Text>}
    </View>}
    ListEmptyComponent={load.loading ? <Busy /> : <Notice title={load.error ? 'History couldn’t load.' : 'Your next page awaits.'} detail={load.error || 'Chapters you read on mobile and web appear here.'} action={load.error ? 'Try again' : undefined} onAction={load.reload} />}
    ListFooterComponent={shown < filtered.length ? <Button secondary title="Show more visits" onPress={() => setShown(value => value + 40)} /> : undefined}
    renderItem={({ item }) => <View style={{ backgroundColor: c.surface, borderRadius: 18, borderWidth: 1, borderColor: c.border, padding: 18, gap: 9 }}><MotionPressable onPress={() => router.push({ pathname: '/work/[id]', params: { id: item.mangaId } })}><Text style={type.heading}>{item.title}</Text><Text style={type.body}>{item.chapterLabel}</Text><Text style={type.small}>{new Date(item.readAt).toLocaleString()}</Text></MotionPressable><Button secondary title="Remove visit" disabled={busy} onPress={() => { void act(() => removeHistory(uid, item.id)); }} /></View>} />;
}
