import { useCallback, useEffect, useMemo, useState, type ComponentProps } from 'react';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, FadeInDown, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { publishedByCreator } from '@/lib/data';
import { postThumbnail, postsByUser } from '@/lib/discovery';
import { compactNumber, dailyReads, fillDays, followerGain, mergeDailyReads, pctChange, postTotals, type DailyReadPoint } from '@/lib/insights';
import { formatKobo, myEarnings, recentPeriods } from '@/lib/payouts';
import { useColors, fonts as f } from '@/lib/theme';
import { Busy, Label, Notice, type } from '@/components/ui';
import { MotionPressable, Reveal } from '@/components/Motion';
import type { CreatorPost, PublishedSeries } from '@/shared/webTypes';

type Range = 7 | 30 | 90;

function Change({ pct }: { pct: number | null }) {
  const c = useColors();
  if (pct === null) return <Text style={[type.small, { fontSize: 11 }]}>—</Text>;
  const up = pct >= 0;
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}><Ionicons name={up ? 'arrow-up' : 'arrow-down'} size={11} color={up ? c.green : c.danger} /><Text style={{ fontFamily: f.semibold, fontSize: 11, color: up ? c.green : c.danger }}>{Math.abs(pct)}%</Text></View>;
}

function Overview({ icon, label, value, pct, delay }: { icon: ComponentProps<typeof Ionicons>['name']; label: string; value: string; pct?: number | null; delay: number }) {
  const c = useColors();
  return <Animated.View entering={FadeInDown.delay(delay).springify().damping(15).reduceMotion(ReduceMotion.System)} style={{ flexBasis: '47%', flexGrow: 1, padding: 15, borderRadius: 18, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, gap: 8 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Ionicons name={icon} size={17} color={c.gold} />{pct !== undefined ? <Change pct={pct} /> : null}</View>
    <Text style={{ fontFamily: f.title, fontSize: 22, color: c.text }}>{value}</Text>
    <Text style={[type.small, { fontSize: 11 }]}>{label}</Text>
  </Animated.View>;
}

/** One column of the reads chart, rising in a wave from left to right. */
function Bar({ value, max, height, width, index, highlight }: { value: number; max: number; height: number; width: number; index: number; highlight: boolean }) {
  const c = useColors(), grow = useSharedValue(0), target = max > 0 ? Math.max(value > 0 ? 0.03 : 0.01, value / max) : 0.01;
  useEffect(() => { grow.value = 0; grow.value = withDelay(index * 14, withTiming(target, { duration: 700, easing: Easing.out(Easing.back(1.2)), reduceMotion: ReduceMotion.System })); }, [grow, index, target]);
  const style = useAnimatedStyle(() => ({ height: grow.value * height }));
  return <Animated.View style={[{ width, borderTopLeftRadius: width / 2, borderTopRightRadius: width / 2, backgroundColor: highlight ? c.goldLight : c.gold, opacity: value > 0 ? 1 : 0.25 }, style]} />;
}

function ReadsChart({ points }: { points: DailyReadPoint[] }) {
  const c = useColors(), { width } = useWindowDimensions(), inner = Math.min(width, 560) - 44 - 36, height = 150;
  const max = Math.max(1, ...points.map(p => p.reads)), gap = points.length > 40 ? 1 : 3, bar = Math.max(2, (inner - gap * (points.length - 1)) / Math.max(1, points.length));
  const best = points.reduce((b, p) => (p.reads > b.reads ? p : b), { date: '', reads: -1 });
  const total = points.reduce((n, p) => n + p.reads, 0);
  return <View style={{ gap: 10 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}><Text style={{ fontFamily: f.title, fontSize: 26, color: c.text }}>{compactNumber(total)}</Text><Text style={type.small}>reads · best day {best.reads > 0 ? `${new Date(`${best.date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })} (${best.reads})` : '—'}</Text></View>
    <View style={{ height, flexDirection: 'row', alignItems: 'flex-end', gap }} accessibilityLabel={`${total} reads in this period`}>
      {points.map((p, i) => <Bar key={p.date} value={p.reads} max={max} height={height} width={bar} index={i} highlight={p.date === best.date} />)}
    </View>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>{[points[0], points[points.length - 1]].map((p, i) => <Text key={i} style={[type.small, { fontSize: 10 }]}>{p ? new Date(`${p.date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : ''}</Text>)}</View>
  </View>;
}

/** Creator insights: overview with month-on-month change, reads over time, top works and posts. */
export default function Insights() {
  const c = useColors(), { user, profile } = useSession();
  const [works, setWorks] = useState<PublishedSeries[] | null>(null), [daily, setDaily] = useState<Record<string, DailyReadPoint[]>>({});
  const [posts, setPosts] = useState<CreatorPost[] | null>(null), [followers, setFollowers] = useState({ thisMonth: 0, lastMonth: 0 });
  const [earned, setEarned] = useState<{ now: number; last: number } | null>(null), [range, setRange] = useState<Range>(30), [workId, setWorkId] = useState('all');
  const uid = user?.uid;
  useFocusEffect(useCallback(() => {
    if (!uid) return;
    let live = true;
    void (async () => {
      const mine = await publishedByCreator(uid, true).catch(() => [] as PublishedSeries[]);
      if (!live) return;
      setWorks(mine);
      const entries = await Promise.all(mine.map(async w => [w.id, await dailyReads(w.id, 90)] as const));
      if (live) setDaily(Object.fromEntries(entries));
    })();
    void postsByUser(uid, 100).then(p => { if (live) setPosts(p); }).catch(() => { if (live) setPosts([]); });
    void followerGain(uid).then(g => { if (live) setFollowers(g); });
    const [thisPeriod, lastPeriod] = recentPeriods(2);
    void Promise.all([myEarnings(), myEarnings(lastPeriod)]).then(([a, b]) => { if (live && a.period === thisPeriod) setEarned({ now: a.summary.totalKobo, last: b.summary.totalKobo }); }).catch(() => { if (live) setEarned(null); });
    return () => { live = false; };
  }, [uid]));
  const points = useMemo(() => {
    const source = workId === 'all' ? mergeDailyReads(Object.values(daily)) : daily[workId] ?? [];
    return fillDays(source, range);
  }, [daily, range, workId]);
  const reads = useMemo(() => {
    const all = fillDays(mergeDailyReads(Object.values(daily)), 60);
    const sum = (xs: DailyReadPoint[]) => xs.reduce((n, p) => n + p.reads, 0);
    return { last30: sum(all.slice(30)), prior30: sum(all.slice(0, 30)) };
  }, [daily]);
  const feed = useMemo(() => postTotals(posts ?? []), [posts]);
  if (!user || !profile) return <Notice title="Sign in to see your insights." action="Step inside" onAction={() => router.push('/auth')} />;
  const totalReads = (works ?? []).reduce((n, w) => n + (w.totalReads ?? 0), 0);
  const topWorks = [...(works ?? [])].sort((a, b) => (b.totalReads ?? 0) - (a.totalReads ?? 0)).slice(0, 5);
  const chip = (active: boolean) => ({ paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, backgroundColor: active ? c.gold : c.raised });
  const chipText = (active: boolean) => ({ fontFamily: f.semibold, fontSize: 12, color: active ? '#1a1206' : c.text });
  return <ScrollView contentContainerStyle={{ padding: 22, gap: 20, paddingBottom: 90 }}>
    <Reveal><Label>CREATOR INSIGHTS</Label><Text style={[type.title, { marginTop: 8 }]}>How it’s landing<Text style={{ color: c.gold }}>.</Text></Text></Reveal>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      <Overview delay={0} icon="book-outline" label="Reads, last 30 days" value={compactNumber(reads.last30)} pct={pctChange(reads.last30, reads.prior30)} />
      <Overview delay={60} icon="people-outline" label="New followers this month" value={compactNumber(followers.thisMonth)} pct={pctChange(followers.thisMonth, followers.lastMonth)} />
      <Overview delay={120} icon="wallet-outline" label="Earned this month" value={earned ? formatKobo(earned.now) : '—'} pct={earned ? pctChange(earned.now, earned.last) : undefined} />
      <Overview delay={180} icon="eye-outline" label="Feed views, all time" value={compactNumber(feed.views)} />
    </View>
    <View style={{ gap: 14, padding: 18, borderRadius: 22, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }}>
      <Text style={type.heading}>Reads over time</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>{([7, 30, 90] as const).map(r => <MotionPressable key={r} accessibilityRole="button" accessibilityState={{ selected: range === r }} onPress={() => setRange(r)} style={chip(range === r)}><Text style={chipText(range === r)}>{r} days</Text></MotionPressable>)}</View>
      {works && works.length > 1 ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {[{ id: 'all', title: 'All works' }, ...works].map(w => <MotionPressable key={w.id} accessibilityRole="button" accessibilityState={{ selected: workId === w.id }} onPress={() => setWorkId(w.id)} style={chip(workId === w.id)}><Text numberOfLines={1} style={[chipText(workId === w.id), { maxWidth: 160 }]}>{w.title}</Text></MotionPressable>)}
      </ScrollView> : null}
      {works === null ? <Busy /> : works.length === 0 ? <Text style={type.body}>Publish a work and its daily reads appear here.</Text> : <ReadsChart points={points} />}
    </View>
    {topWorks.length ? <View style={{ gap: 10 }}>
      <Text style={type.heading}>Top works</Text>
      {topWorks.map((w, i) => <Animated.View key={w.id} entering={FadeInDown.delay(i * 50).reduceMotion(ReduceMotion.System)}>
        <MotionPressable accessibilityRole="button" onPress={() => router.push(`/work/${w.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
          <Text style={{ width: 22, fontFamily: f.title, color: i === 0 ? c.gold : c.muted, fontSize: 16 }}>{i + 1}</Text>
          {w.coverImage ? <Image source={{ uri: w.coverImage }} style={{ width: 38, height: 52, borderRadius: 6 }} contentFit="cover" /> : null}
          <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ fontFamily: f.semibold, color: c.text }}>{w.title}</Text><Text style={type.small}>{compactNumber(w.totalReads ?? 0)} reads · {totalReads > 0 ? Math.round(((w.totalReads ?? 0) / totalReads) * 100) : 0}% of yours</Text></View>
          <Ionicons name="chevron-forward" size={16} color={c.dim} />
        </MotionPressable>
      </Animated.View>)}
    </View> : null}
    <View style={{ gap: 12, padding: 18, borderRadius: 22, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }}>
      <Text style={type.heading}>Feed</Text>
      {posts === null ? <Busy /> : posts.length === 0 ? <Text style={type.body}>Post a moment and its views, likes and shares appear here.</Text> : <>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {[['Likes', feed.likes], ['Comments', feed.comments], ['Shares', feed.shares]].map(([label, n]) => <View key={label} style={{ alignItems: 'center', flex: 1 }}><Text style={{ fontFamily: f.title, fontSize: 20, color: c.text }}>{compactNumber(Number(n))}</Text><Text style={[type.small, { fontSize: 11 }]}>{label}</Text></View>)}
          <View style={{ alignItems: 'center', flex: 1 }}><Text style={{ fontFamily: f.title, fontSize: 20, color: c.gold }}>{feed.engagement}%</Text><Text style={[type.small, { fontSize: 11 }]}>Engagement</Text></View>
        </View>
        {feed.best.map((p, i) => {
          const thumb = postThumbnail(p);
          return <MotionPressable key={p.id} accessibilityRole="button" onPress={() => router.push(`/moment/${p.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: i === 0 ? 1 : 0, borderBottomWidth: 1, borderColor: c.border }}>
            {thumb ? <Image source={{ uri: thumb }} style={{ width: 40, height: 56, borderRadius: 6, backgroundColor: c.raised }} contentFit="cover" /> : <View style={{ width: 40, height: 56, borderRadius: 6, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="text" size={16} color={c.muted} /></View>}
            <View style={{ flex: 1 }}><Text numberOfLines={2} style={{ fontFamily: f.body, color: c.text, fontSize: 13 }}>{p.content || 'Untitled moment'}</Text><Text style={type.small}>{compactNumber(p.viewCount ?? 0)} views · {compactNumber(p.likes?.length ?? 0)} likes · {compactNumber(p.commentCount ?? 0)} comments</Text></View>
          </MotionPressable>;
        })}
      </>}
    </View>
  </ScrollView>;
}
