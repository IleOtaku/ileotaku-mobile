import { useEffect } from 'react';
import { FlatList, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router, useIsFocused } from 'expo-router';
import { useAppActive } from '@/hooks/useAppActive';
import { useLoad } from '@/hooks/useLoad';
import { useSession } from '@/providers/Session';
import { followingReaders } from '@/lib/readingCircle';
import { useColors } from '@/lib/theme';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { MotionPressable } from '@/components/Motion';
import { Busy, Label, Notice, type } from '@/components/ui';
export default function ReadingCircle() {
  const { user, profile } = useSession(), c = useColors(), active = useAppActive(), focused = useIsFocused();
  const page = useLoad(() => profile && active && focused ? followingReaders(profile) : Promise.resolve([]), `${user?.uid}:${profile?.following?.join(',')}:${profile?.isAdult}:${active}:${focused}`);
  const reload = page.reload;
  useEffect(() => { if (!active || !focused || !user) return; const timer = setInterval(() => { void reload(); }, 30000); return () => clearInterval(timer); }, [active, focused, user, reload]);
  if (!user) return <Notice title="Read among friends" detail="Sign in to see what your people are reading." action="Sign in" onAction={() => router.push('/auth')} />;
  return <FlatList data={page.data || []} keyExtractor={item => item.id} contentContainerStyle={{ padding: 24, gap: 20, paddingBottom: 60 }} refreshing={page.loading} onRefresh={page.reload}
    ListHeaderComponent={<View style={{ gap: 14 }}><Label>A GOOD STORY TRAVELS</Label><Text style={type.title}>Your reading circle.</Text><Text style={type.body}>Discover the worlds your people are in right now.</Text></View>}
    renderItem={({ item }) => <View style={{ borderRadius: 22, backgroundColor: c.surface, padding: 18, gap: 18 }}><View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><ProfileAvatar uid={item.person.uid} name={item.person.displayName} uri={item.person.photoURL} size={42} /><Text style={[type.body, { flex: 1 }]}>{item.person.displayName} is reading</Text></View><MotionPressable onPress={() => router.push({ pathname: '/work/[id]', params: { id: item.activity.seriesId } })} style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}><Image source={item.activity.coverImage} style={{ width: 70, height: 100, borderRadius: 10 }} contentFit="cover" /><View style={{ flex: 1, gap: 10 }}><Text style={type.heading}>{item.activity.seriesTitle}</Text><Text style={type.small}>{item.activity.chapterTitle}</Text></View></MotionPressable></View>}
    ListEmptyComponent={page.loading ? <Busy /> : <Notice title={page.error ? 'Your circle couldn’t load' : 'A quiet moment'} detail={page.error || 'When someone you follow shares their reading activity, you’ll find it here.'} action={page.error ? 'Retry' : undefined} onAction={page.reload} />} />;
}
