import { earlyAccessLabel } from '@/components/UnlockChapter';
import { TipCreator } from '@/components/TipCreator';
import { DownloadBookButton } from '@/components/DownloadBookButton';
import { ReportContent } from '@/components/ReportContent';
import { VerificationBadge } from '@/components/VerificationBadge';
import { badgeSnapshot } from '@/lib/badges';
import { ShareToChat } from '@/components/messages/ShareToChat';
import { AddToList } from '@/components/discovery/AddToList';
import { useState } from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { getWork, chapters, saveToLibrary } from '@/lib/data';
import { useLoad } from '@/hooks/useLoad';
import { useSession } from '@/providers/Session';
import { MotionPressable, Reveal } from '@/components/Motion';
import { Busy, Button, Label, Notice, type } from '@/components/ui';
import { useColors, fonts as f } from '@/lib/theme';
import { isPublicContent, readableError, safeMediaUrl } from '@/lib/policy';
export default function WorkDetail() {
  const c = useColors();

  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, profile } = useSession();
  const [saving, setSaving] = useState(false), [sharing, setSharing] = useState(false), [listing, setListing] = useState(false);
  const load = useLoad(async signal => { const [work, list] = await Promise.all([getWork(id), chapters(id, signal)]); return { work, chapters: list }; }, `${id}:${user?.uid ?? 'guest'}:${profile?.isAdult}`);
  const work = load.data?.work, list = load.data?.chapters ?? [], saved = profile?.readingList?.includes(id) ?? false;
  async function save() {
    if (!user) { router.push('/auth'); return; }
    setSaving(true);
    try { await saveToLibrary(user.uid, id, saved); } catch (e) { Alert.alert('Couldn’t update your library', readableError(e)); } finally { setSaving(false); }
  }
  function read(chapterId: string) { router.push({ pathname: '/read/[workId]/[chapterId]', params: { workId: id, chapterId } }); }
  if (load.loading) return <Busy />;
  if (load.error) return <Notice title="This world couldn’t open." detail={load.error} action="Try again" onAction={load.reload} />;
  if (!work || !isPublicContent(work, profile?.isAdult)) return <Notice title="This title isn’t available." detail="Some titles require an eligible signed-in account." />;
  const progress = profile?.readingProgress?.[id];
  const next = list[progress?.chapterIndex ?? 0] ?? list[0];
  return <><FlatList data={list} keyExtractor={item => item.id} contentContainerStyle={{ paddingBottom: 40 }} ListHeaderComponent={<View style={{ padding: 24, gap: 22 }}>
    <Reveal><View style={{ alignItems: 'center', paddingVertical: 14 }}><View style={{ position: 'absolute', top: 15, width: 210, height: 250, borderRadius: 110, backgroundColor: c.raised, transform: [{ rotate: '-12deg' }] }} /><Image source={safeMediaUrl(work.coverImage)} contentFit="cover" style={{ width: 168, height: 234, borderRadius: 18, borderWidth: 1, borderColor: c.border }} /></View></Reveal>
    <View style={{ gap: 10, alignItems: 'center' }}><Label>{work.source === 'creator' ? 'AN ILEOTAKU ORIGINAL' : 'FROM THE LIBRARY'}</Label><Text style={[type.title, { textAlign: 'center' }]}>{work.title}</Text>{work.source === 'creator' && work.authorId ? <MotionPressable accessibilityLabel={`View ${work.authorName}'s profile`} onPress={() => router.push({ pathname: '/creator/[uid]', params: { uid: work.authorId } })} style={{ minHeight: 44, justifyContent: 'center' }}><View style={{ flexDirection: 'row', gap: 7, alignItems: 'center' }}><Text style={type.body}>By {work.authorName} →</Text><VerificationBadge user={badgeSnapshot(work.authorVerifiedType, work.authorVerified)} /></View></MotionPressable> : <Text style={type.body}>By {work.authorName}</Text>}<Text style={type.small}>{list.length} chapters · {work.language?.toUpperCase() || 'EN'} · {work.format === 'prose' ? 'Story' : 'Comic'}</Text></View>
    <View style={{ flexDirection: 'row', gap: 10 }}><Button title={progress ? 'Continue reading' : 'Start reading'} onPress={() => next && read(next.id)} disabled={!next} style={{ flex: 1 }} /><Button title={saved ? 'Saved ✓' : 'Save'} secondary loading={saving} onPress={() => { void save(); }} /><Button title="+ List" secondary onPress={() => { if (!user) router.push('/auth'); else setListing(true); }} /></View>
{work.source === 'creator' && work.authorId && !('license' in work && work.license) && <TipCreator uid={work.authorId} name={work.authorName} workId={work.id} />}<DownloadBookButton work={work} list={list} /><Button secondary title="Fan art" onPress={() => router.push({ pathname: '/fan-art/[id]', params: { id } })} /><Button secondary title="Reviews & discussion" onPress={() => router.push({ pathname: '/work-community/[id]', params: { id } })} /><Button secondary title="Open downloads" onPress={() => router.push('/downloads')} />
<View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}><Button secondary title="Share to a conversation" onPress={() => setSharing(true)} /><ReportContent targetType="series" targetId={work.id} targetUserId={work.authorId} title="Report this title" /></View>
    {(work.ageRating === 'R' || work.contentRating === 'R' || ('isAdult' in work && work.isAdult === true)) && <Label>MATURE CONTENT · ADULTS ONLY</Label>}
    {(work.updateSchedule || work.nextChapterExpected) && <View style={{ gap: 6 }}><Label>RELEASE SCHEDULE</Label>{!!work.updateSchedule && <Text style={type.body}>{work.updateSchedule}</Text>}{!!work.nextChapterExpected && <Text style={type.small}>Next chapter: {work.nextChapterExpected}</Text>}</View>}
    {!!work.contentWarnings?.length && <Text style={type.small}>Content notes: {work.contentWarnings.join(' · ')}</Text>}
    <Text style={type.body}>{work.description || 'A new story is waiting to be discovered.'}</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{(work.genres ?? []).map(genre => <Text key={genre} style={[type.small, { backgroundColor: c.surface, borderRadius: 12, padding: 9 }]}>{genre}</Text>)}</View>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}><Text style={type.heading}>Your next chapter</Text><Text style={type.small}>{list.length} published</Text></View>
  </View>}
  ListEmptyComponent={<Notice title="The first chapter is on its way." detail="Save this title and check back soon." />}
  renderItem={({ item, index }) => <MotionPressable accessibilityRole="button" accessibilityLabel={`Read chapter ${item.chapterNumber}: ${item.title}`} onPress={() => read(item.id)} style={{ marginHorizontal: 24, paddingVertical: 18, borderTopWidth: 1, borderColor: c.border, flexDirection: 'row', alignItems: 'center', gap: 16 }}><Text style={{ fontFamily: f.title, color: progress?.chapterIndex === index ? c.gold : c.dim, width: 30 }}>{String(item.chapterNumber).padStart(2, '0')}</Text><View style={{ flex: 1, gap: 5 }}><Text style={{ fontFamily: f.semibold, color: c.text, fontSize: 13 }}>{item.title || `Chapter ${item.chapterNumber}`}</Text><Text style={type.small}>{item.earlyAccessUntil && earlyAccessLabel(item.earlyAccessUntil) ? `Platinum early access · ${earlyAccessLabel(item.earlyAccessUntil)}` : item.estimatedReadTime ? `${item.estimatedReadTime} min read` : work.format === 'prose' ? 'A new chapter awaits' : 'Read comic'}</Text></View><Ionicons name="arrow-forward" color={c.gold} size={18} /></MotionPressable>} />{sharing && <ShareToChat work={work} close={() => setSharing(false)} />}{listing && user ? <AddToList uid={user.uid} workId={id} close={() => setListing(false)} /> : null}</>;
}
