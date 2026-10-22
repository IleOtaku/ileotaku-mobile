import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { hasPlatinum } from '@/lib/accountPreferences';
import { useSession } from '@/providers/Session';
import { useDownloads } from '@/providers/Downloads';
import type { PublishedChapter, PublishedSeries } from '@/shared/webTypes';
import { Button, type } from './ui';
export function DownloadBookButton({ work, list, chapterId }: { work: PublishedSeries; list: PublishedChapter[]; chapterId?: string }) {
  const { user, profile } = useSession(), download = useDownloads();
  const active = download.progress?.workId === work.id;
  return <View style={{ gap: 8 }}><Button secondary title={download.busy && active ? 'Downloading…' : chapterId ? 'Download this chapter' : 'Download book'} disabled={download.busy || !list.length} onPress={() => {
    if (!user) router.push('/auth'); else if (!hasPlatinum(profile)) router.push('/pricing'); else download.start(work, list, chapterId ? [chapterId] : undefined);
  }} />{active && download.progress && <Text accessibilityLiveRegion="polite" style={type.small}>{download.progress.completed} / {download.progress.total} chapters saved{download.busy ? ` · ${download.progress.chapter} · ${download.progress.page}/${download.progress.pages || 1} pages` : ''}</Text>}{active && !!download.error && <Text accessibilityRole="alert" style={type.small}>{download.error}</Text>}{download.busy && active && <Button secondary title="Stop download" onPress={download.cancel} />}</View>;
}
