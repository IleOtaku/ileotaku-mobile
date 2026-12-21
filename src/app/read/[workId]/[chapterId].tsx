import { readerImage } from '@/lib/readerImages';
import { recordChapterRead } from '@/lib/readingGoals';
import { DownloadBookButton } from '@/components/DownloadBookButton';
import { readDownloadedChapter } from '@/lib/offlineBooks';
import { readingPlace, saveReadingPlace } from '@/lib/readingProgress';
import { useReadingSession } from '@/hooks/useReadingSession';
import { ApiError } from '@/lib/api';
import { EarlyAccessGate, UnlockChapter } from '@/components/UnlockChapter';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, FlatList, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { chapterContent, chapters, getWork } from '@/lib/data';
import { useLoad } from '@/hooks/useLoad';
import { useSession } from '@/providers/Session';
import { CaughtUpSheet } from '@/components/CaughtUpSheet';
import { ListenBar, useListenMode } from '@/components/ListenMode';
import { hasPlatinum } from '@/lib/accountPreferences';
import { useExperience } from '@/providers/Experience';
import { Busy, Notice } from '@/components/ui';
import { MotionPressable } from '@/components/Motion';
import { ReaderAppearance, ReaderSheet, useReaderPalette } from '@/components/ReaderSheet';
import { fonts as f } from '@/lib/theme';
import { readingPercent, restoreParagraph } from '@/lib/experience';
import { isPublicContent, readableError, safeMediaUrl } from '@/lib/policy';
import type { PublishedChapter, PublishedSeries, ReadingProgressEntry } from '@/shared/webTypes';
function ComicPage({ url, width, offline, paged }: { url: string; width: number; offline: boolean; paged?: boolean }) {
  const [ratio, setRatio] = useState(0.7);
  const { preferences } = useExperience(), { platinum } = useReaderPalette();
  return <Image source={offline ? url : safeMediaUrl(readerImage(url, platinum && preferences.readerHD))} contentFit="contain" style={paged ? { width, height: '100%' } : { width, aspectRatio: ratio }} cachePolicy="memory-disk" onLoad={event => { if (event.source.width && event.source.height) setRatio(event.source.width / event.source.height); }} accessibilityLabel="Comic page" />;
}
function Paragraph({ text, active }: { text: string; active?: boolean }) {
  const { preferences } = useExperience(), { palette: p } = useReaderPalette(), size = preferences.fontSize;
  if (text.trim() === '---') return <Text style={{ textAlign: 'center', color: p.accent, marginVertical: 30 }}>✦  ✦  ✦</Text>;
  const heading = text.startsWith('## ');
  return <Text selectable style={{ color: p.text, fontFamily: heading ? f.title : f.body, fontSize: heading ? size + 4 : size, lineHeight: size * preferences.lineHeight, marginHorizontal: 26, marginBottom: 24, ...(active ? { backgroundColor: p.accent + '22', borderRadius: 8, marginHorizontal: 18, paddingHorizontal: 8 } : {}) }}>{(heading ? text.slice(3) : text).split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, i) => part.startsWith('**') && part.endsWith('**') ? <Text key={i} style={{ fontFamily: f.semibold }}>{part.slice(2, -2)}</Text> : part.startsWith('*') && part.endsWith('*') ? <Text key={i} style={{ fontStyle: 'italic' }}>{part.slice(1, -1)}</Text> : part)}</Text>;
}
export default function Reader() {
  const { workId, chapterId, offline: offlineRequested } = useLocalSearchParams<{ workId: string; chapterId: string; offline?: string }>();
  const { user, profile } = useSession();
  const load = useLoad(async signal => {
    const saved = user ? await readDownloadedChapter(user.uid, workId, chapterId).catch(error => { if (offlineRequested === '1') throw error; return null; }) : null;
    const initialProgress = user ? await readingPlace(user.uid, workId, profile?.readingProgress?.[workId]) : undefined;
    // Downloaded chapters open immediately; no token refresh or Firestore request is needed.
    if (saved) return { work: saved.work, list: saved.list, body: saved.body, offline: true, initialProgress };
    if (offlineRequested === '1') throw Error('This chapter is not saved on this phone. Connect and download it again.');
    const [work, list, body] = await Promise.all([getWork(workId), chapters(workId, signal), chapterContent(workId, chapterId, signal).catch(error => { if (error instanceof ApiError && [401, 402].includes(error.status)) return null; if (error instanceof ApiError && error.status === 403) return 'early' as const; throw error; })]);
    // A 403 for a chapter still in early access means Platinum only for now; anything else is a real refusal.
    const early = body === 'early' ? list.find(row => row.id === chapterId)?.earlyAccessUntil : undefined;
    if (body === 'early' && !(early && Date.parse(early) > Date.now())) throw Error('This chapter isn’t available to your account.');
    return { work, list, body: body === 'early' ? null : body, early, offline: false, initialProgress };
  }, `${workId}:${chapterId}:${user?.uid ?? 'guest'}:${offlineRequested}`);
  if (load.loading) return <Busy />;
  if (load.error) return <Notice title="This chapter couldn’t open." detail={load.error} action="Try again" onAction={load.reload} />;
  const data = load.data, current = data?.list.findIndex(chapter => chapter.id === chapterId) ?? -1;
  if (!data?.work || !isPublicContent(data.work, profile?.isAdult) || current < 0) return <Notice title="Chapter unavailable." detail="It may have moved or returned to draft." />;
  if ('early' in data && data.early) return <EarlyAccessGate chapter={data.list[current]!} until={data.early} reload={load.reload} />;
  if (!data.body) return <UnlockChapter work={data.work} chapter={data.list[current]!} reload={load.reload} />;
  return <ChapterReader key={`${workId}:${chapterId}:${user?.uid ?? 'guest'}`} work={data.work} chapterId={chapterId} list={data.list} current={current} body={data.body} uid={user?.uid} initialProgress={data.initialProgress} offline={data.offline} />;
}
function ChapterReader({ work, chapterId, list: chaptersList, current, body, uid, initialProgress, offline }: { work: PublishedSeries; chapterId: string; list: PublishedChapter[]; current: number; body: { content: string; images: string[] }; uid?: string; initialProgress?: ReadingProgressEntry; offline: boolean }) {
  const { profile: reader } = useSession(), following = reader?.following;
  const { width } = useWindowDimensions(), { haptic, preferences } = useExperience();
  const { palette: p, theme } = useReaderPalette(), prose = work.format === 'prose';
  const [rows] = useState(() => prose ? body.content.split(/\n\s*\n/).map(text => text.trim()).filter(Boolean) : body.images);
  const [initial] = useState(() => restoreParagraph(initialProgress, current, rows.length));
  const [position, setPosition] = useState(initial), [immersive, setImmersive] = useState(false), [sheet, setSheet] = useState<'appearance' | 'chapters' | null>(null), [saveError, setSaveError] = useState(''), [bookmark, setBookmark] = useState<number | null>(null), [bookmarkBusy, setBookmarkBusy] = useState(true), [caughtUp, setCaughtUp] = useState<'' | 'pending' | 'show'>('');
  const ref = useRef<FlatList<string>>(null), paragraph = useRef(initial), finished = useRef(false), moved = useRef(false), restoring = useRef(initial > 0), attempts = useRef(0), target = useRef(initial), retry = useRef<ReturnType<typeof setTimeout> | null>(null), lastSaved = useRef('');
  const chapter = chaptersList[current]!, next = chaptersList[current + 1], paged = !prose && preferences.comicPaged;
  const follow = useCallback((index: number) => { paragraph.current = index; ref.current?.scrollToIndex({ index, animated: true, viewOffset: 80 }); }, []);
  const listen = useListenMode(prose ? rows : [], hasPlatinum(reader), follow);
  useEffect(() => {
    if (!uid || offline) return;
    let alive = true;
    // Finishing a series for the first time earns the "all caught up" screen once the last page is reached.
    void recordChapterRead(uid, work.id, chapterId, current, chaptersList.length).then(result => { if (alive && result.justCompleted) setCaughtUp('pending'); }).catch(() => {});
    return () => { alive = false; };
  }, [uid, offline, work.id, chapterId, current, chaptersList.length]);
  useReadingSession(uid, work.id, work.title, work.coverImage, chapterId, chapter.title || `Chapter ${current + 1}`);
  const bookmarkKey = `ileotaku:bookmark:${uid ?? 'guest'}:${encodeURIComponent(work.id)}:${encodeURIComponent(chapterId)}`;
  useEffect(() => { let alive = true; void AsyncStorage.getItem(bookmarkKey).then(raw => { const index = Number(raw); if (alive && raw !== null && Number.isInteger(index) && index >= 0 && index < rows.length) setBookmark(index); }).catch(() => {}).finally(() => { if (alive) setBookmarkBusy(false); }); return () => { alive = false; if (retry.current) clearTimeout(retry.current); }; }, [bookmarkKey, rows.length]);
  const persist = useCallback(async () => {
    if (!uid || !rows.length || restoring.current || !moved.current) return;
    const marker = `${paragraph.current}:${finished.current}`;
    if (lastSaved.current === marker) return;
    const entry: ReadingProgressEntry = { title: work.title, coverURL: work.coverImage, chapterIndex: current, chapterLabel: chapter.title || `Chapter ${current + 1}`, totalChapters: chaptersList.length, paragraphIndex: paragraph.current, progress: readingPercent(current, chaptersList.length, paragraph.current, rows.length, finished.current), updatedAt: new Date().toISOString() };
    try { await saveReadingPlace(uid, work.id, entry); lastSaved.current = marker; setSaveError(''); } catch { setSaveError('Your place couldn’t be saved on this phone. Free some space and retry.'); }
  }, [uid, rows.length, work.title, work.coverImage, work.id, current, chapter.title, chaptersList.length]);
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state !== 'active') void persist(); }); const timer = setInterval(() => { void persist(); }, 12000); return () => { void persist(); clearInterval(timer); sub.remove(); }; }, [persist]);
  const seen = useCallback(({ viewableItems }: { viewableItems: { index?: number | null }[] }) => {
    const indices = viewableItems.flatMap(item => item.index == null ? [] : [item.index]);
    if (!indices.length) return;
    if (restoring.current) { if (!indices.includes(target.current)) return; restoring.current = false; if (retry.current) clearTimeout(retry.current); }
    paragraph.current = Math.min(...indices); moved.current = true; setPosition(paragraph.current);
  }, []);
  function jump(index: number) { target.current = index; attempts.current = 0; restoring.current = index > 0; finished.current = false; ref.current?.scrollToIndex({ index, animated: false, viewOffset: paged ? 0 : 16 }); }
  async function toggleBookmark() {
    if (bookmarkBusy) return;
    setBookmarkBusy(true);
    const value = bookmark === paragraph.current ? null : paragraph.current;
    try { if (value === null) await AsyncStorage.removeItem(bookmarkKey); else await AsyncStorage.setItem(bookmarkKey, String(value)); setBookmark(value); haptic('success'); }
    catch (error) { Alert.alert('Couldn’t save this bookmark', readableError(error)); }
    finally { setBookmarkBusy(false); }
  }
  function go(id: string) { void persist(); setSheet(null); router.replace({ pathname: '/read/[workId]/[chapterId]', params: { workId: work.id, chapterId: id } }); }
  return <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: p.background }}><Stack.Screen options={{ headerShown: false }} /><StatusBar style={['night', 'midnight', 'sakura', 'matrix'].includes(theme) ? 'light' : 'dark'} />
    {!immersive && <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 6, borderBottomWidth: 1, borderColor: p.border }}><MotionPressable accessibilityLabel="Back to book" onPress={() => { void persist(); router.back(); }} style={{ padding: 12 }}><Ionicons name="arrow-back" color={p.text} size={22} /></MotionPressable><View style={{ flex: 1, paddingHorizontal: 10 }}><Text style={{ color: p.muted, fontFamily: f.body, fontSize: 10 }} numberOfLines={1}>{work.title}</Text><Text style={{ color: p.text, fontFamily: f.title, fontSize: 13 }} numberOfLines={1}>{chapter.title}</Text></View>{prose && <MotionPressable accessibilityLabel={listen.playing ? 'Stop listening' : 'Listen to this chapter'} onPress={() => listen.playing ? listen.stop() : listen.start(paragraph.current)} style={{ padding: 12 }}><Ionicons name={listen.playing ? 'stop-circle-outline' : 'headset-outline'} color={p.accent} size={21} /></MotionPressable>}<MotionPressable accessibilityLabel="Reading appearance" onPress={() => setSheet('appearance')} style={{ padding: 12 }}><Text style={{ color: p.accent, fontFamily: f.semibold, fontSize: 19 }}>Aa</Text></MotionPressable><MotionPressable accessibilityLabel="Enter focus reading" onPress={() => setImmersive(true)} style={{ padding: 12 }}><Ionicons name="scan-outline" color={p.accent} size={20} /></MotionPressable></View>}
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Chapter position" accessibilityValue={{ min: 0, max: rows.length, now: position + (rows.length ? 1 : 0) }} style={{ height: 2, backgroundColor: p.border }}><View style={{ width: `${rows.length ? (position + 1) / rows.length * 100 : 0}%`, height: 2, backgroundColor: p.accent }} /></View>
    {saveError && <Pressable accessibilityRole="button" onPress={() => { lastSaved.current = ''; void persist(); }} style={{ padding: 10, backgroundColor: p.surface }}><Text accessibilityRole="alert" style={{ color: p.text, fontFamily: f.body, fontSize: 11 }}>{saveError} Tap to retry.</Text></Pressable>}
    <FlatList key={paged ? 'paged' : 'scroll'} horizontal={paged} pagingEnabled={paged} showsHorizontalScrollIndicator={false} ref={ref} data={rows} keyExtractor={(_, index) => String(index)} onViewableItemsChanged={seen} viewabilityConfig={{ viewAreaCoveragePercentThreshold: 10 }} onScrollBeginDrag={() => { restoring.current = false; if (retry.current) clearTimeout(retry.current); }} onScroll={event => { const { contentOffset, layoutMeasurement, contentSize } = event.nativeEvent; if (!restoring.current && (paged ? contentSize.width > 0 && contentOffset.x + layoutMeasurement.width >= contentSize.width - 24 : contentSize.height > 0 && contentOffset.y + layoutMeasurement.height >= contentSize.height - 24)) { finished.current = true; moved.current = true; if (caughtUp === 'pending') setCaughtUp('show'); } }} scrollEventThrottle={100} onContentSizeChange={() => { if (restoring.current && attempts.current === 0) { attempts.current++; ref.current?.scrollToIndex({ index: target.current, animated: false, viewOffset: paged ? 0 : 16 }); } }} onScrollToIndexFailed={info => { if (attempts.current >= 6) { restoring.current = false; return; } ref.current?.scrollToOffset({ offset: Math.max(0, info.averageItemLength * info.index), animated: false }); if (retry.current) clearTimeout(retry.current); retry.current = setTimeout(() => { attempts.current++; ref.current?.scrollToIndex({ index: target.current, animated: false, viewOffset: paged ? 0 : 16 }); }, 180); }} contentContainerStyle={{ paddingBottom: 40 }} ListHeaderComponent={<View style={{ padding: 26, paddingTop: 36, gap: 15, ...(paged ? { width, justifyContent: 'center' as const } : {}) }}><Text style={{ color: p.accent, fontFamily: f.semibold, fontSize: 9, letterSpacing: 2 }}>CHAPTER {current + 1} OF {chaptersList.length}</Text><Text style={{ color: p.text, fontFamily: f.title, fontSize: 30, lineHeight: 38 }}>{chapter.title || `Chapter ${current + 1}`}</Text><Text style={{ color: p.muted, fontFamily: f.body, fontSize: 11 }}>{prose ? `${Math.max(1, Math.ceil(body.content.split(/\s+/).length / 220))} min read` : `${rows.length} pages`} · {offline ? 'Downloaded · reading offline' : uid ? 'Your place syncs automatically' : 'Sign in to sync your place'}</Text><View style={{ width: 40, height: 2, backgroundColor: p.accent, marginTop: 12, marginBottom: 18 }} /></View>} extraData={listen.active} renderItem={({ item, index }) => prose ? <Paragraph text={item} active={listen.active === index} /> : <ComicPage url={item} width={width} offline={offline} paged={paged} />} ListEmptyComponent={<Notice title="This chapter has no pages yet." />} ListFooterComponent={<View style={{ margin: 26, gap: 18, paddingTop: 28, ...(paged ? { width: width - 52, justifyContent: 'center' as const } : {}) }}><Text style={{ color: p.accent, textAlign: 'center' }}>✦</Text><Text style={{ color: p.muted, fontFamily: f.body, fontSize: 12, textAlign: 'center' }}>A good place to pause. Or turn the page.</Text><MotionPressable onPress={() => { finished.current = true; moved.current = true; paragraph.current = Math.max(0, rows.length - 1); if (next) go(next.id); else if (caughtUp === 'pending') setCaughtUp('show'); else { void persist(); router.back(); } }} style={{ padding: 18, backgroundColor: p.accent, borderRadius: 18, alignItems: 'center' }}><Text style={{ fontFamily: f.title, color: p.background, fontSize: 14 }}>{next ? 'Into the next chapter →' : 'Back to this world'}</Text></MotionPressable></View>} />
    {immersive ? <MotionPressable accessibilityLabel="Show reader controls" onPress={() => setImmersive(false)} style={{ position: 'absolute', right: 18, bottom: 30, padding: 14, backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 28 }}><Ionicons name="options-outline" size={22} color={p.accent} /></MotionPressable> : <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: p.border, alignItems: 'center', paddingHorizontal: 18, gap: 14 }}><MotionPressable accessibilityLabel="Open chapter list" onPress={() => setSheet('chapters')} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 52 }}><Ionicons name="list-outline" size={20} color={p.accent} /><Text style={{ color: p.text, fontFamily: f.body, fontSize: 11 }}>Chapters</Text></MotionPressable><Text style={{ flex: 1, color: p.muted, fontFamily: f.body, fontSize: 10, textAlign: 'center' }}>{rows.length ? Math.round((position + 1) / rows.length * 100) : 0}% of chapter</Text><MotionPressable accessibilityLabel={bookmark === position ? 'Remove bookmark at this position' : 'Bookmark this position on this device'} accessibilityState={{ selected: bookmark === position }} disabled={bookmarkBusy} onPress={() => { void toggleBookmark(); }} style={{ padding: 14 }}><Ionicons name={bookmark === position ? 'bookmark' : 'bookmark-outline'} size={21} color={p.accent} /></MotionPressable></View>}
    <ListenBar listen={listen} palette={p} />
    <ReaderSheet open={sheet === 'appearance'} title="Your reading room" close={() => setSheet(null)}><ReaderAppearance /><DownloadBookButton work={work} list={chaptersList} chapterId={chapterId} /><MotionPressable onPress={() => { setSheet(null); router.push({ pathname: '/work-community/[id]', params: { id: work.id, chapterId } }); }} style={{ padding: 16 }}><Text style={{ color: p.accent, fontFamily: f.semibold }}>Discuss this chapter →</Text></MotionPressable><MotionPressable onPress={() => { setSheet(null); router.push('/downloads'); }} style={{ padding: 16 }}><Text style={{ color: p.accent, fontFamily: f.semibold }}>Open downloaded books →</Text></MotionPressable>{bookmark !== null && <MotionPressable onPress={() => { setSheet(null); jump(bookmark); }} style={{ padding: 16, backgroundColor: p.surface, borderRadius: 14 }}><Text style={{ color: p.accent, fontFamily: f.semibold, fontSize: 12 }}>Return to your bookmark →</Text><Text style={{ color: p.muted, fontFamily: f.body, fontSize: 10, marginTop: 4 }}>Saved on this device for this account.</Text></MotionPressable>}</ReaderSheet>
    <ReaderSheet open={sheet === 'chapters'} title="Every chapter" close={() => setSheet(null)}>{chaptersList.map((item, index) => <MotionPressable key={item.id} accessibilityLabel={`Chapter ${index + 1}, ${item.title}`} accessibilityState={{ selected: index === current }} onPress={() => { if (index === current) setSheet(null); else go(item.id); }} style={{ flexDirection: 'row', gap: 16, alignItems: 'center', minHeight: 52 }}><Text style={{ fontFamily: f.title, color: index === current ? p.accent : p.muted, fontSize: 15, width: 28 }}>{String(index + 1).padStart(2, '0')}</Text><Text style={{ fontFamily: f.body, color: p.text, fontSize: 13, flex: 1 }}>{item.title || `Chapter ${index + 1}`}</Text>{index === current && <Ionicons name="book-outline" color={p.accent} size={18} />}</MotionPressable>)}</ReaderSheet>
    {caughtUp === 'show' && !!uid && <CaughtUpSheet uid={uid} workId={work.id} title={work.title} chapterCount={chaptersList.length} authorId={work.authorId} followingAuthor={!!work.authorId && !!following?.includes(work.authorId)} close={() => setCaughtUp('')} />}
  </SafeAreaView>;
}
