import { useEffect, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { searchFeed } from '@/lib/feedActions';
import { searchUsers } from '@/lib/people';
import { Avatar } from '@/components/Avatar';
import { FlairName } from '@/components/flair/FlairName';
import Animated, { FadeInRight, ReduceMotion } from 'react-native-reanimated';
import { safeMediaUrl } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { MotionPressable } from '@/components/Motion';
import { VerificationBadge } from '@/components/VerificationBadge';
import { Busy, Field, Notice, type } from '@/components/ui';
export default function FeedSearch() {
  const c = useColors();

  const params = useLocalSearchParams<{ q?: string }>(),
    { profile } = useSession(),
    [text, setText] = useState(params.q || ''),
    [term, setTerm] = useState(params.q || '');
  useEffect(() => {
    const timer = setTimeout(() => setTerm(text.trim()), 350);
    return () => clearTimeout(timer);
  }, [text]);
  const load = useLoad(
    signal => searchFeed(term, profile, signal),
    `${term}:${profile?.uid}:${profile?.isAdult}:${profile?.following?.join(',')}`,
  );
  const people = useLoad(
    async () => term.length < 2 ? [] : (await searchUsers(term)).filter(u => u.uid !== profile?.uid).slice(0, 20),
    `people:${term}`,
  );
  const peopleRow = (people.data?.length ?? 0) > 0 ? (
    <View style={{ gap: 10, marginBottom: 6 }}>
      <Text style={[type.label, { color: c.gold }]}>PEOPLE</Text>
      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        data={people.data ?? []}
        keyExtractor={u => u.uid}
        contentContainerStyle={{ gap: 14 }}
        renderItem={({ item: u, index }) => (
          <Animated.View entering={FadeInRight.delay(index * 40).springify().damping(16).reduceMotion(ReduceMotion.System)}>
            <MotionPressable
              accessibilityLabel={`Open ${u.displayName || u.handle}'s profile`}
              onPress={() => router.push({ pathname: '/creator/[uid]', params: { uid: u.uid } })}
              style={{ width: 84, alignItems: 'center', gap: 6 }}
            >
              <Avatar name={u.displayName || u.handle || '?'} uri={u.photoURL} size={60} />
              <FlairName uid={u.uid} style={{ fontFamily: f.semibold, fontSize: 12, color: c.text, textAlign: 'center' }}>{u.displayName || u.handle || 'Reader'}</FlairName>
              {u.handle ? <Text numberOfLines={1} style={[type.small, { fontSize: 10 }]}>@{u.handle}</Text> : null}
            </MotionPressable>
          </Animated.View>
        )}
      />
    </View>
  ) : null;
  return (
    <View style={{ flex: 1, padding: 20, gap: 20 }}>
      <Text style={type.title}>Find your spark.</Text>
      <Field
        label="Search moments and people"
        value={text}
        onChangeText={setText}
        placeholder="A hashtag, a @handle, a thought…"
        autoCapitalize="none"
        returnKeyType="search"
        onSubmitEditing={() => setTerm(text.trim())}
      />
      <FlatList
        data={load.data ?? []}
        numColumns={2}
        columnWrapperStyle={{ gap: 12 }}
        contentContainerStyle={{ gap: 12, paddingBottom: 40, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(post) => post.id}
        ListHeaderComponent={peopleRow ?? undefined}
        ListEmptyComponent={
          load.loading && term ? (
            <Busy />
          ) : (
            <Notice
              title={
                load.error
                  ? 'Search couldn’t finish.'
                  : term
                    ? 'No moments found.'
                    : 'Follow a little curiosity.'
              }
              detail={
                load.error ||
                (term
                  ? 'Try another name, hashtag or phrase.'
                  : 'Search the shared feed for the things you love.')
              }
              action={load.error ? 'Try again' : undefined}
              onAction={() => {
                void load.reload();
              }}
            />
          )
        }
        renderItem={({ item: post }) => {
          const image = safeMediaUrl(
            post.videoCoverUrl || post.videoPosterUrl || post.attachments[0],
          );
          return (
            <MotionPressable
              accessibilityLabel={`Open ${post.displayName}'s moment`}
              onPress={() =>
                router.push({
                  pathname: '/moment/[id]',
                  params: { id: post.id },
                })
              }
              style={{
                flex: 1,
                maxWidth: '49%',
                aspectRatio: 0.72,
                borderRadius: 21,
                borderWidth: 1,
                borderColor: c.border,
                overflow: 'hidden',
                backgroundColor: c.raised,
              }}
            >
              {image ? (
                <Image
                  source={image}
                  contentFit="cover"
                  style={{ width: '100%', height: '100%' }}
                />
              ) : (
                <Text
                  style={{
                    color: c.text,
                    fontFamily: f.title,
                    fontSize: 19,
                    padding: 18,
                    lineHeight: 27,
                  }}
                  numberOfLines={7}
                >
                  {post.content}
                </Text>
              )}
              <LinearGradient
                pointerEvents="none"
                colors={['transparent', '#0c0a07ee']}
                style={{ position: 'absolute', inset: 0 }}
              />
              <View
                style={{
                  position: 'absolute',
                  left: 13,
                  right: 13,
                  bottom: 14,
                  gap: 8,
                }}
              >
                <Ionicons
                  name={
                    post.type === 'poll'
                      ? 'stats-chart'
                      : post.videoUrl
                        ? 'play'
                        : 'sparkles-outline'
                  }
                  color={c.gold}
                  size={20}
                />
                <Text
                  style={{
                    fontFamily: f.semibold,
                    color: c.text,
                    fontSize: 12,
                  }}
                  numberOfLines={2}
                >
                  {post.content}
                </Text>
                <View
                  style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}
                >
                  <Text
                    style={[type.small, { fontSize: 10, flexShrink: 1 }]}
                    numberOfLines={1}
                  >
                    {post.displayName}
                  </Text>
                  <VerificationBadge user={post} size={12} />
                </View>
              </View>
            </MotionPressable>
          );
        }}
      />
    </View>
  );
}
