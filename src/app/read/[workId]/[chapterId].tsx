import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, FlatList, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { chapterContent, chapters, getWork, saveProgress } from '@/lib/data';
import { useLoad } from '@/hooks/useLoad';
import { useSession } from '@/providers/Session';
import { Busy, Button, Notice, type } from '@/components/ui';
import { colors as c, fonts as f } from '@/lib/theme';
import { safeMediaUrl } from '@/lib/policy';
import type { ReadingProgressEntry } from '@/shared/webTypes';
function ComicPage({ url, width }: { url: string; width: number }) {
  const [ratio, setRatio] = useState(0.7);
  return <Image source={safeMediaUrl(url)} contentFit="contain" style={{ width, aspectRatio: ratio }} cachePolicy="memory-disk" onLoad={event => { if (event.source.width && event.source.height) setRatio(event.source.width / event.source.height); }} accessibilityLabel="Comic page" />;
}
function Paragraph({ text, size }: { text: string; size: number }) {
  if (text.trim() === '---') return <Text style={[type.body, { textAlign: 'center', color: c.gold, marginVertical: 30 }]}>✦  ✦  ✦</Text>;
  const heading = text.startsWith('## ');
  return <Text selectable style={{ color: c.text, fontFamily: heading ? f.title : f.body, fontSize: heading ? size + 4 : size, lineHeight: size * 1.85, marginHorizontal: 26, marginBottom: 24 }}>{(heading ? text.slice(3) : text).split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, i) => part.startsWith('**') && part.endsWith('**') ? <Text key={i} style={{ fontFamily: f.semibold }}>{part.slice(2, -2)}</Text> : part.startsWith('*') && part.endsWith('*') ? <Text key={i} style={{ fontStyle: 'italic' }}>{part.slice(1, -1)}</Text> : part)}</Text>;
}
export default function Reader() {
  const { workId, chapterId } = useLocalSearchParams<{ workId: string; chapterId: string }>();
  const { user } = useSession(); const { width } = useWindowDimensions();
  const [fontSize, setFontSize] = useState(17);
  const load = useLoad(async signal => { const [work, list, body] = await Promise.all([getWork(workId), chapters(workId, signal), chapterContent(workId, chapterId, signal)]); return { work, list, body }; }, `${workId}:${chapterId}:${user?.uid ?? 'guest'}`);
  const current = load.data?.list.findIndex(chapter => chapter.id === chapterId) ?? -1;
  const chapter = load.data?.list[current], work = load.data?.work;
  const prose = work?.format === 'prose';
  const rows = prose ? (load.data?.body.content ?? '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean) : load.data?.body.images ?? [];
  const furthest = useRef(0), latest = useRef<{ uid: string; workId: string; progress: ReadingProgressEntry } | null>(null);
  useEffect(() => { furthest.current = 0; }, [workId, chapterId]);
  useEffect(() => {
    if (!user || !work || current < 0 || !rows.length) { latest.current = null; return; }
    latest.current = { uid: user.uid, workId, progress: { title: work.title, coverURL: work.coverImage, chapterIndex: current, chapterLabel: chapter?.title || `Chapter ${current + 1}`, totalChapters: load.data!.list.length, progress: 0, updatedAt: new Date().toISOString() } };
  }, [user, work, current, chapter, workId, load.data, rows.length]);
  const persist = useCallback(() => {
    const value = latest.current;
    if (!value) return;
    // Never transfer a departing user's progress into the next user's account.
    void saveProgress(value.uid, value.workId, { ...value.progress, paragraphIndex: furthest.current, progress: Math.round(((value.progress.chapterIndex + Math.min(1, (furthest.current + 1) / Math.max(1, rows.length))) / value.progress.totalChapters) * 100), updatedAt: new Date().toISOString() }).catch(() => {});
  }, [rows.length]);
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state !== 'active') persist(); }); const timer = setInterval(persist, 12000); return () => { persist(); clearInterval(timer); sub.remove(); }; }, [persist]);
  const seen = useCallback(({ viewableItems }: { viewableItems: { index?: number | null }[] }) => { const indices = viewableItems.map(item => item.index ?? 0); if (indices.length) furthest.current = Math.max(furthest.current, ...indices); }, []);
  if (load.loading) return <Busy />;
  if (load.error) return <Notice title="This chapter couldn’t open." detail={load.error} action="Try again" onAction={load.reload} />;
  if (!work || current < 0) return <Notice title="Chapter unavailable." detail="It may have moved or returned to draft." />;
  const next = load.data?.list[current + 1];
  return <><Stack.Screen options={{ title: chapter?.title || 'Reading' }} /><FlatList key={`${chapterId}:${prose ? 'text' : 'comic'}`} data={rows} keyExtractor={(_, index) => String(index)} onViewableItemsChanged={seen} viewabilityConfig={{ itemVisiblePercentThreshold: 50 }} contentContainerStyle={{ paddingBottom: 40, paddingTop: 16 }} ListHeaderComponent={<View style={{ padding: 26, gap: 12 }}><Text style={type.label}>{work.title.toUpperCase()}</Text><Text style={type.title}>{chapter?.title || `Chapter ${current + 1}`}</Text>{prose && <View style={{ flexDirection: 'row', gap: 16 }}><Pressable accessibilityRole="button" accessibilityLabel="Smaller text" onPress={() => setFontSize(n => Math.max(14, n - 1))} style={{ padding: 12 }}><Text style={{ color: c.gold, fontSize: 16 }}>A−</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Larger text" onPress={() => setFontSize(n => Math.min(28, n + 1))} style={{ padding: 12 }}><Text style={{ color: c.gold, fontSize: 20 }}>A+</Text></Pressable></View>}</View>} renderItem={({ item }) => prose ? <Paragraph text={item} size={fontSize} /> : <ComicPage url={item} width={width} />} ListEmptyComponent={<Notice title="This chapter has no pages yet." />} ListFooterComponent={<View style={{ margin: 26, gap: 16 }}><Text style={[type.small, { textAlign: 'center' }]}>You’ve reached the end of this chapter.</Text>{next ? <Button title="Into the next chapter" onPress={() => { persist(); router.replace({ pathname: '/read/[workId]/[chapterId]', params: { workId, chapterId: next.id } }); }} /> : <Button secondary title="Back to this world" onPress={() => { persist(); router.back(); }} />}</View>} /></>;
}
