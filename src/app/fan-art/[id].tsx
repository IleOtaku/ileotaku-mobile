import { useState } from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useLoad } from '@/hooks/useLoad';
import { useSession } from '@/providers/Session';
import { getWork } from '@/lib/data';
import { featureFanArt, seriesFanArt } from '@/lib/fanArt';
import { isPublicContent, readableError } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { MotionPressable } from '@/components/Motion';
import { Busy, Button, Label, Notice, type } from '@/components/ui';
export default function FanArt() {
  const { id } = useLocalSearchParams<{ id: string }>(), { user, profile } = useSession(), focused = useIsFocused(), c = useColors(), [busy, setBusy] = useState('');
  const page = useLoad(async () => {
    const work = await getWork(id);
    if (!work || !isPublicContent(work, profile?.isAdult)) throw Error('This story is unavailable.');
    return { work, posts: await seriesFanArt(id, profile) };
  }, `${id}:${user?.uid}:${profile?.isAdult}:${focused}`);
  return <FlatList data={page.data?.posts || []} keyExtractor={post => post.id} contentContainerStyle={{ padding: 24, gap: 24, paddingBottom: 60 }} refreshing={page.loading} onRefresh={page.reload}
    ListHeaderComponent={<View style={{ gap: 16 }}><Label>REIMAGINED BY YOU</Label><Text style={type.title}>Fan art.</Text><Text style={type.body}>{page.data?.work.title || 'A story inspires another spark.'}</Text>{page.data && <Button title="Share your fan art" onPress={() => user ? router.push({ pathname: '/compose', params: { seriesId: id } }) : router.push('/auth')} />}</View>}
    renderItem={({ item }) => <View style={{ backgroundColor: c.surface, borderRadius: 22, overflow: 'hidden' }}><MotionPressable onPress={() => router.push({ pathname: '/moment/[id]', params: { id: item.id } })}>{!!item.attachments[0] && <Image source={item.attachments[0]} style={{ width: '100%', aspectRatio: 1 }} contentFit="contain" />}</MotionPressable><View style={{ padding: 18, gap: 12 }}>{item.isFeaturedFanArt && <Label>FEATURED BY THE CREATOR</Label>}<View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><ProfileAvatar uid={item.uid} name={item.displayName} uri={item.photoURL} size={36} /><Text style={type.body}>{item.displayName}</Text></View><Text style={type.body}>{item.content}</Text><Button secondary title="Open artwork & comments" onPress={() => router.push({ pathname: '/moment/[id]', params: { id: item.id } })} />{page.data?.work.authorId === user?.uid && <Button secondary title={item.isFeaturedFanArt ? 'Remove feature' : 'Feature this artwork'} loading={busy === item.id} disabled={!!busy} onPress={() => { if (!user) return; setBusy(item.id); void featureFanArt(user.uid, id, item.id, !item.isFeaturedFanArt).then(page.reload).catch(error => Alert.alert('Couldn’t update artwork', readableError(error))).finally(() => setBusy('')); }} />}</View></View>}
    ListEmptyComponent={page.loading ? <Busy /> : <Notice title={page.error ? 'Artwork couldn’t load' : 'The first spark could be yours'} detail={page.error || 'Share a character, a scene, or the world as you imagine it.'} action={page.error ? 'Retry' : undefined} onAction={page.reload} />} />;
}
