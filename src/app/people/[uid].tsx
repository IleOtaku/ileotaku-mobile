import { useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { profilePeople } from '@/lib/readingCircle';
import { useSession } from '@/providers/Session';
import { usePaged } from '@/hooks/usePaged';
import { useColors } from '@/lib/theme';
import { FilterBar } from '@/components/FilterBar';
import { FilterChip } from '@/components/FilterChip';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { VerificationBadge } from '@/components/VerificationBadge';
import { MotionPressable } from '@/components/Motion';
import { Busy, Button, Notice, type } from '@/components/ui';
export default function People() {
  const { uid, kind } = useLocalSearchParams<{ uid: string; kind?: string }>(), { user } = useSession();
  return <PeopleList key={`${uid}:${kind}:${user?.uid}`} uid={uid} initial={kind === 'following' ? 'following' : 'followers'} />;
}
function PeopleList({ uid, initial }: { uid: string; initial: 'followers' | 'following' }) {
  const [kind, setKind] = useState(initial), { user } = useSession(), c = useColors();
  const page = usePaged((cursor: string | null) => profilePeople(uid, kind, cursor), `${uid}:${kind}:${user?.uid}`);
  return <FlatList data={page.items} keyExtractor={item => item.uid} contentContainerStyle={{ padding: 24, gap: 16, paddingBottom: 60 }} refreshing={page.loading} onRefresh={page.refresh}
    ListHeaderComponent={<View style={{ gap: 18 }}><Text style={type.title}>Their circle.</Text><FilterBar>{(['followers', 'following'] as const).map(value => <FilterChip key={value} label={value === 'followers' ? 'Followers' : 'Following'} selected={value === kind} onPress={() => setKind(value)} />)}</FilterBar></View>}
    renderItem={({ item }) => <MotionPressable onPress={() => router.push({ pathname: '/creator/[uid]', params: { uid: item.uid } })} style={{ backgroundColor: c.surface, padding: 18, borderRadius: 18, flexDirection: 'row', gap: 14, alignItems: 'center' }}><ProfileAvatar uid={item.uid} name={item.displayName} uri={item.photoURL} size={48} /><View style={{ flex: 1, gap: 6 }}><Text style={type.heading}>{item.displayName}</Text>{!!item.handle && <Text style={type.small}>@{item.handle}</Text>}</View><VerificationBadge user={item} /></MotionPressable>}
    ListEmptyComponent={page.loading ? <Busy /> : <Notice title={page.error ? 'People couldn’t load' : 'A circle is taking shape'} detail={page.error || 'No people to show here yet.'} />}
    ListFooterComponent={page.error ? <Button secondary title="Try again" onPress={page.more} /> : page.hasMore ? <Button secondary title="More people" loading={page.loading} onPress={page.more} /> : undefined} />;
}
