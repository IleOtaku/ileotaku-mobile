import { FlairName } from '@/components/flair/FlairName';
import { useMemo , useState } from 'react';
import { StoriesBar } from '@/components/stories/StoriesBar';
import { BackAffordance } from '@/components/BackAffordance';
import { useClock } from '@/hooks/useClock';
import {
  Alert,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { useSession } from '@/providers/Session';
import { useSocial } from '@/providers/Social';
import {
  archiveConversation,
  hideConversationForUser,
  muteConversation,
  unarchiveConversation,
  unmuteConversation,
} from '@/lib/messages';
import { conversationTitle } from '@/lib/messagePresentation';
import { readableError } from '@/lib/policy';
import { type Colors, useColors, fonts as f } from '@/lib/theme';
import { BrandMark } from '@/components/BrandMark';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { NativeSheet } from '@/components/NativeSheet';
import { NewConversation } from '@/components/messages/NewConversation';
import { MotionPressable } from '@/components/Motion';
import { Busy, Button, Notice, type } from '@/components/ui';
import type { Conversation } from '@/shared/webTypes';
export default function Messages() {
  const c = useColors();
  const s = useMemo(() => createS(c), [c]);

  const now = useClock();
  const { user, loading } = useSession(),
    social = useSocial(),
    [search, setSearch] = useState(''),
    [filter, setFilter] = useState('All'),
    [creating, setCreating] = useState(false),
    [selected, setSelected] = useState<Conversation | null>(null);
  if (loading) return <Busy />;
  if (!user)
    return (
      <View style={{ flex: 1 }}>
        <BackAffordance />
        <Notice
          title="Find your people."
          detail="Your conversations, circles and shared moments live here."
          action="Sign in"
          onAction={() => router.push('/auth')}
        />
      </View>
    );
  const uid = user.uid,
    conversations = social.conversations.filter((chat) => {
      const archived = chat.archivedBy?.[uid];
      return (
        (filter === 'Archive' ? archived : !archived) &&
        (filter !== 'Unread' || (chat.unreadCounts?.[uid] ?? 0) > 0) &&
        (filter !== 'Circles' || chat.type === 'group') &&
        `${conversationTitle(chat, uid)} ${chat.lastMessage}`
          .toLocaleLowerCase()
          .includes(search.toLocaleLowerCase())
      );
    });
  async function act(operation: () => Promise<void>) {
    setSelected(null);
    try {
      await operation();
    } catch (e) {
      Alert.alert('Couldn’t update conversation', readableError(e));
    }
  }
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: c.bg }}
      edges={['top', 'left', 'right']}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <LinearGradient
        colors={['#34271c', c.bg]}
        style={{
          paddingHorizontal: 22,
          paddingTop: 12,
          paddingBottom: 20,
          gap: 22,
        }}
      >
        <StoriesBar />
        <View style={s.header}>
          <MotionPressable
            accessibilityLabel="Go back"
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace('/(tabs)')
            }
            style={s.icon}
          >
            <Ionicons name="arrow-back" size={24} color={c.text} />
          </MotionPressable>
          <BrandMark size={31} />
          <Text style={[{ ...type.label, color: c.gold }, { flex: 1 }]}>YOUR PEOPLE</Text>
          <MotionPressable accessibilityLabel="Your call history" onPress={() => router.push('/calls')} style={s.icon}><Ionicons name="call-outline" color={c.gold} size={24} /></MotionPressable>
          <MotionPressable
            accessibilityLabel="New message or circle"
            onPress={() => setCreating(true)}
            style={[s.icon, { backgroundColor: c.gold }]}
          >
            <Ionicons name="create-outline" color={c.bg} size={23} />
          </MotionPressable>
        </View>
        <View>
          <Text
            style={{
              fontFamily: f.title,
              color: c.text,
              fontSize: 39,
              lineHeight: 43,
            }}
          >
            A little closer.
          </Text>
          <Text style={[type.small, { marginTop: 7 }]}>
            {social.unread
              ? `${social.unread} unread moments waiting for you`
              : 'Good conversations have a home here.'}
          </Text>
        </View>
        <View style={s.search}>
          <Ionicons name="search" size={18} color={c.gold} />
          <TextInput
            accessibilityLabel="Search conversations"
            value={search}
            onChangeText={setSearch}
            placeholder="A person, a circle, a moment…"
            placeholderTextColor={c.dim}
            style={{
              flex: 1,
              color: c.text,
              fontFamily: f.body,
              fontSize: 13,
              paddingVertical: 13,
            }}
          />
        </View>
      </LinearGradient>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 22,
          gap: 8,
          paddingBottom: 16,
        }}
        style={{ flexGrow: 0 }}
      >
        {['All', 'Unread', 'Circles', 'Archive'].map((label) => (
          <MotionPressable
            key={label}
            accessibilityState={{ selected: filter === label }}
            onPress={() => setFilter(label)}
            style={{
              paddingHorizontal: 18,
              paddingVertical: 10,
              borderRadius: 22,
              backgroundColor: filter === label ? c.gold : c.surface,
              borderWidth: 1,
              borderColor: filter === label ? c.gold : c.border,
            }}
          >
            <Text
              style={{
                fontFamily: f.semibold,
                color: filter === label ? c.bg : c.muted,
                fontSize: 12,
              }}
            >
              {label}
            </Text>
          </MotionPressable>
        ))}
      </ScrollView>
      <FlatList
        data={conversations}
        keyExtractor={(chat) => chat.id}
        contentContainerStyle={{
          paddingHorizontal: 18,
          paddingBottom: 30,
          flexGrow: 1,
        }}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          social.loading ? (
            <Busy />
          ) : (
            <Notice
              title={
                social.error
                  ? 'Your messages couldn’t load.'
                  : search
                    ? 'No conversations found.'
                    : filter === 'Unread'
                      ? 'All caught up.'
                      : 'Say something good.'
              }
              detail={
                social.error ||
                'Start with a friend, a favourite creator, or a circle of your own.'
              }
              action="New conversation"
              onAction={() => setCreating(true)}
            />
          )
        }
        renderItem={({ item: chat }) => {
          const other = chat.participants.find((id) => id !== uid) ?? uid,
            unread = chat.unreadCounts?.[uid] ?? 0,
            muted = chat.mutedBy?.[uid],
            title = conversationTitle(chat, uid);
          return (
            <MotionPressable
              accessibilityLabel={`${title}. ${unread ? `${unread} unread messages. ` : ''}${chat.lastMessage}`}
              onPress={() =>
                router.push({ pathname: '/chat/[id]', params: { id: chat.id } })
              }
              onLongPress={() => setSelected(chat)}
              style={s.row}
            >
              <View>
                <ProfileAvatar uid={chat.type === 'group' ? undefined : other}
                  name={title}
                  uri={
                    chat.type === 'group'
                      ? chat.photoURL
                      : chat.participantPhotos?.[other]
                  }
                  size={62}
                  radius={24}
                />
                {chat.type === 'group' && (
                  <View style={s.circle}>
                    <Ionicons name="people" color={c.bg} size={12} />
                  </View>
                )}
              </View>
              <View style={{ flex: 1, gap: 7 }}>
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
                >
                  <View style={{ flex: 1, flexDirection: 'row' }}>
                    <FlairName uid={chat.type === 'group' ? undefined : other} style={s.name}>
                      {title}
                    </FlairName>
                  </View>
                  <Text
                    style={{
                      color: unread ? c.gold : c.dim,
                      fontFamily: f.body,
                      fontSize: 10,
                    }}
                  >
                    {shortDate(chat.lastMessageAt)}
                  </Text>
                </View>
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}
                >
                  {chat.lastSenderId === uid && (
                    <Ionicons
                      name={
                        chat.lastMessageSeenBy?.length
                          ? 'checkmark-done'
                          : 'checkmark'
                      }
                      color={chat.lastMessageSeenBy?.length ? '#80c4f5' : c.dim}
                      size={15}
                    />
                  )}
                  <Text
                    style={{
                      flex: 1,
                      color: unread ? c.text : c.muted,
                      fontFamily: unread ? f.semibold : f.body,
                      fontSize: 12,
                    }}
                    numberOfLines={1}
                  >
                    {chat.lastMessage || 'Your next conversation starts here'}
                  </Text>
                  {muted &&
                    (muted.until === 'forever' ||
                      Date.parse(muted.until) > now) && (
                      <Ionicons
                        name="notifications-off-outline"
                        size={13}
                        color={c.dim}
                      />
                    )}
                  {unread > 0 && (
                    <View style={s.count}>
                      <Text
                        style={{
                          color: c.bg,
                          fontFamily: f.semibold,
                          fontSize: 10,
                        }}
                      >
                        {unread > 99 ? '99+' : unread}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            </MotionPressable>
          );
        }}
      />
      {creating && <NewConversation close={() => setCreating(false)} />}
      {selected && (
        <NativeSheet
          title={conversationTitle(selected, uid)}
          close={() => setSelected(null)}
        >
          <Button
            secondary
            title={
              selected.archivedBy?.[uid]
                ? 'Move to conversations'
                : 'Archive conversation'
            }
            onPress={() => {
              void act(() =>
                selected.archivedBy?.[uid]
                  ? unarchiveConversation(selected.id, uid)
                  : archiveConversation(selected.id, uid),
              );
            }}
          />
          <Button
            secondary
            title={selected.mutedBy?.[uid] ? 'Unmute' : 'Mute for 8 hours'}
            onPress={() => {
              void act(() =>
                selected.mutedBy?.[uid]
                  ? unmuteConversation(selected.id, uid)
                  : muteConversation(selected.id, uid, 8 * 3600000),
              );
            }}
          />
          <Button
            secondary
            title="Hide from my inbox"
            onPress={() => {
              void act(() => hideConversationForUser(selected.id, uid));
            }}
          />
        </NativeSheet>
      )}
    </SafeAreaView>
  );
}
function shortDate(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const elapsed = Date.now() - date.getTime();
  return elapsed < 86400000
    ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}
const createS = (c: Colors) => StyleSheet.create({
  header: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0c0a07aa',
    borderRadius: 18,
    paddingHorizontal: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: c.gold + '30',
  },
  row: {
    paddingVertical: 17,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderBottomWidth: 1,
    borderColor: '#34291b88',
  },
  name: { color: c.text, fontFamily: f.title, fontSize: 16 },
  count: {
    minWidth: 21,
    height: 21,
    borderRadius: 11,
    backgroundColor: c.gold,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 5,
  },
  circle: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    backgroundColor: c.gold,
    width: 23,
    height: 23,
    borderRadius: 12,
    borderWidth: 3,
    borderColor: c.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
