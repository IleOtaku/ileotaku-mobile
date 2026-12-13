import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { randomUUID } from 'expo-crypto';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { writingRoom } from '@/lib/creatorStudio';
import { dayKey, readGoals, streak, type WritingGoals } from '@/lib/writingTools';
import { localWritingDrafts } from '@/lib/writingRecovery';
import { useColors, fonts as f } from '@/lib/theme';
import { MotionPressable } from '@/components/Motion';
import { Busy, Button, Label, Notice, type } from '@/components/ui';

/** A work's writing room: its drafts, its progress, and the door into the chapter editor. */
export default function WritingRoom() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>(), { user, profile } = useSession();
  const load = useLoad(async () => {
    if (!user) return null;
    // Chapters kept only on this phone (never saved to the writing room) show up here too.
    const [room, local] = await Promise.all([writingRoom(id, user.uid), localWritingDrafts(user.uid, id).catch(() => [])]);
    return { ...room, local };
  }, `${id}:${user?.uid}`);
  const [goals, setGoals] = useState<WritingGoals | null>(null);
  const reload = load.reload;
  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  useEffect(() => { if (user) void readGoals(user.uid).then(setGoals); }, [user]);
  if (!user || !profile) return <Notice title="Your writing room is waiting." action="Sign in" onAction={() => router.push('/auth')} />;
  if (load.loading && !load.data) return <Busy />;
  if (load.error || !load.data) return <Notice title="This writing room couldn’t open." detail={load.error} action="Try again" onAction={() => { void load.reload(); }} />;
  const { work, drafts: cloud, published, local, chapters: liveChapters } = load.data, readOnly = work.creatorId !== user.uid;
  const drafts = [...cloud, ...local.filter(row => !cloud.some(d => d.id === row.id) && !liveChapters.some(ch => ch.id === row.id))];
  const prose = work.format === 'prose' || published?.format === 'prose';
  const open = (draftId: string, number?: number) => router.push({ pathname: '/chapter-editor', params: { workId: id, draftId, ...(number ? { number: String(number) } : {}) } });
  const next = Math.max(published?.chapterCount ?? 0, ...drafts.map(d => d.chapterNumber), ...liveChapters.map(ch => ch.chapterNumber), 0) + 1;
  const sorted = [...drafts].sort((a, b) => a.chapterNumber - b.chapterNumber);
  const draftWords = drafts.reduce((n, d) => n + (d.wordCount ?? 0), 0);
  const today = goals?.days[dayKey()] ?? 0;
  return <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
    <LinearGradient colors={[`${c.gold}30`, c.bg]} style={{ padding: 22, paddingTop: 26, gap: 14 }}>
      <View style={{ flexDirection: 'row', gap: 16 }}>
        {work.coverURL ? <Image source={work.coverURL} contentFit="cover" style={{ width: 92, height: 130, borderRadius: 12, borderWidth: 1, borderColor: '#ffffff22' }} /> : <View style={{ width: 92, height: 130, borderRadius: 12, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={prose ? 'book-outline' : 'images-outline'} size={28} color={c.gold} /></View>}
        <View style={{ flex: 1, gap: 6 }}>
          <Label>{readOnly ? 'STAFF PREVIEW' : prose ? 'NOVEL · WRITING ROOM' : 'COMIC · PAGE STUDIO'}</Label>
          <Text style={[type.title, { fontSize: 24, lineHeight: 30 }]} numberOfLines={3}>{work.title}</Text>
          <Text style={[type.small, { color: published ? c.green : c.gold }]}>{published ? `● Live · ${published.chapterCount ?? 0} chapters out` : '● In review · drafts stay private'}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Tile label="Drafts" value={String(drafts.length)} />
        {prose ? <Tile label="Draft words" value={draftWords.toLocaleString()} /> : <Tile label="Published" value={String(published?.chapterCount ?? 0)} />}
        {prose && goals ? <Tile label={`Today / ${goals.daily}`} value={`${today.toLocaleString()} · 🔥${streak(goals)}`} /> : <Tile label="Next chapter" value={`#${next}`} />}
      </View>
      {!readOnly ? <Button title={`${prose ? 'Write' : 'Build'} chapter ${next}`} onPress={() => open(randomUUID(), next)} /> : null}
    </LinearGradient>
    <View style={{ padding: 22, gap: 12 }}>
      <Text style={type.heading}>Private drafts</Text>
      {!sorted.length ? <Text style={type.body}>No drafts in your writing room yet. Start a chapter; saving it lets you continue here or on the website.</Text> : null}
      {sorted.map((d, i) => <Animated.View key={d.id} entering={FadeInDown.delay(Math.min(i, 10) * 40).springify().damping(16).reduceMotion(ReduceMotion.System)}>
        <MotionPressable accessibilityRole="button" accessibilityLabel={`Open chapter ${d.chapterNumber}, ${d.title}`} onPress={() => open(d.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
          {!prose && d.images?.[0] ? <Image source={d.images[0]} contentFit="cover" contentPosition="top" style={{ width: 44, height: 60, borderRadius: 8 }} /> : <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: `${c.gold}22`, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.gold, fontFamily: f.title }}>{d.chapterNumber}</Text></View>}
          <View style={{ flex: 1, gap: 3 }}>
            <Text numberOfLines={1} style={{ color: c.text, fontFamily: f.title, fontSize: 15 }}>{d.title || 'Untitled'}</Text>
            <Text style={type.small}>{d.content !== undefined ? `${(d.wordCount ?? 0).toLocaleString()} words · ${d.estimatedReadTime ?? 1} min read` : `${d.images?.length ?? 0} pages`} · {cloud.some(row => row.id === d.id) ? 'saved' : 'on this phone ·'} {new Date(d.savedAt).toLocaleDateString()}</Text>
          </View>
          <Ionicons name={readOnly ? 'eye-outline' : 'create-outline'} size={20} color={c.gold} />
        </MotionPressable>
      </Animated.View>)}
      {liveChapters.length ? <Text style={[type.heading, { marginTop: 10 }]}>Published chapters</Text> : null}
      {liveChapters.map(ch => <MotionPressable key={ch.id} accessibilityRole="button" accessibilityLabel={`${readOnly ? 'Preview' : 'Edit'} published chapter ${ch.chapterNumber}, ${ch.title}`} onPress={() => router.push({ pathname: '/chapter-edit/[workId]/[draftId]', params: { workId: id, draftId: ch.id, published: '1' } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 18, backgroundColor: c.surface }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: `${c.green}22`, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.green, fontFamily: f.title }}>{ch.chapterNumber}</Text></View>
        <View style={{ flex: 1, gap: 3 }}><Text numberOfLines={1} style={{ color: c.text, fontFamily: f.title, fontSize: 15 }}>{ch.title}</Text><Text style={type.small}>{(ch.status || 'published').replace(/^\w/, l => l.toUpperCase())} · {ch.content ? `${(ch.wordCount || ch.content.trim().split(/\s+/).length).toLocaleString()} words` : `${ch.images.length} pages`}</Text></View>
        <Ionicons name={readOnly ? 'eye-outline' : 'pencil-outline'} size={20} color={c.green} />
      </MotionPressable>)}
      {published ? <Button secondary title="Open the public work" onPress={() => router.push({ pathname: '/work/[id]', params: { id } })} /> : null}
      <View style={{ marginTop: 8, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: c.border, gap: 8 }}>
        <Text style={{ color: c.text, fontFamily: f.title }}>{prose ? 'In the writing desk' : 'In the page studio'}</Text>
        {(prose
          ? ['Focus mode, reader themes and a live reader preview', 'Bold, italic, headings, scene breaks and smart typography', 'Daily word goals, streaks and timed sprints', 'Find & replace, outline, version history and restore', 'A story bible for characters, places, lore and plot']
          : ['Bulk import from gallery or Files, sorted by file name', 'Select many pages and move, insert, replace or remove them', 'Resolution and strip-length checks before you publish', 'A reader preview that scrolls like the real thing', 'Uploads resume where they stopped']).map(t => <View key={t} style={{ flexDirection: 'row', gap: 8 }}><Ionicons name="checkmark-circle" size={15} color={c.gold} /><Text style={[type.small, { flex: 1 }]}>{t}</Text></View>)}
      </View>
    </View>
  </ScrollView>;
}

function Tile({ label, value }: { label: string; value: string }) {
  const c = useColors();
  return <View style={{ flex: 1, padding: 12, borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}><Text numberOfLines={1} style={{ color: c.dim, fontFamily: f.body, fontSize: 10 }}>{label}</Text><Text numberOfLines={1} style={{ color: c.text, fontFamily: f.title, fontSize: 16, marginTop: 2 }}>{value}</Text></View>;
}
