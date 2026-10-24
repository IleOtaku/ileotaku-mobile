import { useCallback } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { randomUUID } from 'expo-crypto';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { writingRoom } from '@/lib/creatorStudio';
import { localWritingDrafts } from '@/lib/writingRecovery';
import { useColors } from '@/lib/theme';
import { Busy, Button, Label, Notice, type } from '@/components/ui';

export default function WritingRoom() {
  const c = useColors(), { id } = useLocalSearchParams<{ id: string }>(), { user, profile } = useSession();
  const load = useLoad(async () => {
    if (!user) return null;
    const [room, local] = await Promise.all([writingRoom(id, user.uid), localWritingDrafts(user.uid, id)]);
    return { ...room, local };
  }, `${id}:${user?.uid}`);
  const { reload } = load;
  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  if (!user || !profile) return <Notice title="Your writing room is waiting." action="Sign in" onAction={() => router.push('/auth')} />;
  if (load.loading && !load.data) return <Busy />;
  if (load.error || !load.data) return <Notice title="This writing room couldn’t open." detail={load.error} action="Try again" onAction={() => { void load.reload(); }} />;
  const { work, drafts, published, local, chapters: liveChapters } = load.data, readOnly = work.creatorId !== user.uid;
  const chapters = [...drafts, ...local.filter(row => !drafts.some(cloud => cloud.id === row.id) && !liveChapters.some(chapter => chapter.id === row.id))].sort((a, b) => a.chapterNumber - b.chapterNumber);
  const open = (draftId: string, number?: number) => router.push({ pathname: '/chapter-edit/[workId]/[draftId]', params: { workId: id, draftId, ...(number ? { number: String(number) } : {}) } });
  return <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 60, gap: 24 }}>
    <View style={{ flexDirection: 'row', gap: 18, alignItems: 'center' }}><Image source={work.coverURL} style={{ width: 88, height: 124, borderRadius: 14 }} /><View style={{ flex: 1, gap: 10 }}><Label>{readOnly ? 'STAFF PREVIEW' : work.format?.toLowerCase() === 'prose' ? 'THE WRITING ROOM' : 'THE COMIC STUDIO'}</Label><Text style={type.title}>{work.title}</Text><Text style={[type.small, { color: published ? c.green : c.gold }]}>{published ? 'Published · ready for new chapters' : 'In review · drafts stay private'}</Text></View></View>
    <Text style={type.body}>{work.description}</Text>
    {!readOnly && <Button title={work.format?.toLowerCase() === 'prose' ? 'Write a new chapter' : 'Create a comic chapter'} onPress={() => open(randomUUID(), Math.max(published?.chapterCount ?? 0, ...[...chapters, ...liveChapters].map(chapter => chapter.chapterNumber), 0) + 1)} />}
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={type.heading}>Your chapters</Text><Text style={type.small}>{chapters.length} drafts</Text></View>
    {!chapters.length && <Text style={type.body}>Start a chapter. Your writing stays safe on this device; save to your writing room to continue on the web.</Text>}
    {chapters.map(chapter => {
      const cloud = drafts.some(row => row.id === chapter.id), recovered = local.find(row => row.id === chapter.id && row.savedAt > chapter.savedAt);
      return <View key={chapter.id} style={{ padding: 20, borderRadius: 20, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, gap: 12 }}><Label>CHAPTER {chapter.chapterNumber}</Label><Text style={type.heading}>{recovered?.title || chapter.title || 'Untitled chapter'}</Text><Text style={type.small}>{cloud ? 'Saved to your writing room' : 'On this device'}{recovered ? ' · newer edits on this device' : ''}</Text><Button secondary title={readOnly ? 'Preview chapter' : 'Continue creating'} onPress={() => open(chapter.id, chapter.chapterNumber)} /></View>;
    })}
    {!!liveChapters.length && <><Text style={type.heading}>Published chapters</Text>{liveChapters.map(chapter => <View key={chapter.id} style={{ padding: 20, borderRadius: 20, gap: 12, backgroundColor: c.surface }}><Label>CHAPTER {chapter.chapterNumber} · {(chapter.status || 'published').toUpperCase()}</Label><Text style={type.heading}>{chapter.title}</Text><Text style={type.small}>{chapter.content ? `${chapter.wordCount || chapter.content.trim().split(/\s+/).length} words` : `${chapter.images.length} pages`}</Text><Button secondary title={readOnly ? 'Preview' : 'Edit chapter'} onPress={() => router.push({ pathname: '/chapter-edit/[workId]/[draftId]', params: { workId: id, draftId: chapter.id, published: '1' } })} /></View>)}</>}
    {published && <Button secondary title="Open public work" onPress={() => router.push({ pathname: '/work/[id]', params: { id } })} />}
  </ScrollView>;
}
