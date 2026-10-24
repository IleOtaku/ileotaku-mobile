import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { writingRoom } from '@/lib/creatorStudio';
import { ChapterEditor } from '@/components/creator/ChapterEditor';
import { Busy, Notice } from '@/components/ui';
import type { ChapterDraft } from '@/shared/webTypes';

export default function ChapterPage() {
  const { workId, draftId, number, published: editPublished } = useLocalSearchParams<{ workId: string; draftId: string; number?: string; published?: string }>();
  const { user, profile, loading } = useSession();
  const room = useLoad(() => user ? writingRoom(workId, user.uid) : Promise.resolve(null), `${user?.uid}:${workId}:${draftId}`);
  const [initial] = useState<ChapterDraft>(() => ({ id: draftId, title: '', content: '', chapterNumber: Math.max(1, Number(number) || 1), images: [], coinPrice: 0, savedAt: '' }));
  if (loading || room.loading) return <Busy />;
  if (!user || !profile) return <Notice title="Sign in to your writing room." action="Sign in" onAction={() => router.push('/auth')} />;
  if (room.error || !room.data) return <Notice title="The writing room couldn’t open." detail={room.error} action="Retry" onAction={() => { void room.reload(); }} />;
  const { work, published, drafts, chapters } = room.data;
  const chapter = editPublished === '1' ? chapters.find(row => row.id === draftId) : undefined;
  if (editPublished === '1' && !chapter) return <Notice title="This chapter is no longer available to edit." />;
  const source = chapter ? { ...chapter, savedAt: chapter.publishedAt } : drafts.find(row => row.id === draftId) ?? initial;
  return <ChapterEditor key={`${user.uid}:${workId}:${draftId}`} uid={user.uid} profile={profile} workId={workId} workTitle={work.title} editingPublished={!!chapter} initial={source} format={work.format?.toLowerCase() === 'prose' ? 'prose' : 'manga'} canPublish={!!published} readOnly={work.creatorId !== user.uid} occupiedNumbers={[...drafts, ...chapters].filter(row => row.id !== draftId).map(row => row.chapterNumber)} close={() => { if (router.canGoBack()) router.back(); else router.replace({ pathname: '/writing/[id]', params: { id: workId } }); }} />;
}
