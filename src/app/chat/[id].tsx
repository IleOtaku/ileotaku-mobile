import { FlairName } from '@/components/flair/FlairName';
import { NowPlayingCard } from '@/components/NowPlaying';
import { hasPlatinum } from '@/lib/accountPreferences';
import { useOutbox } from '@/providers/Outbox';
import { mergeOutgoing } from '@/lib/outboxCore';
import { PendingMessage } from '@/components/messages/PendingMessage';
import { useMemo , useCallback, useEffect, useRef, useState } from 'react';
import { subscribePresence } from '@/lib/presence';
import { useCalling } from '@/providers/Calling';
import { useClock } from '@/hooks/useClock';
import { Image } from 'expo-image';
import { useLoad } from '@/hooks/useLoad';
import { GifPicker } from '@/components/GifPicker';
import { StickerPicker } from '@/components/messages/StickerPicker';
import {
  Alert,
  DeviceEventEmitter,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Stack,
  router,
  useFocusEffect,
  useLocalSearchParams,
} from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { AudioModule } from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import * as Clipboard from 'expo-clipboard';
import { randomUUID } from 'expo-crypto';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { ChatWallpaper } from '@/components/messages/ChatWallpaper';
import { useSession } from '@/providers/Session';
import { useExperience } from '@/providers/Experience';
import { useConversation } from '@/hooks/useConversation';
import { useOwnBlocks } from '@/hooks/useOwnBlocks';
import {
  addReaction,
  deleteMessage,
  editMessage,
  isAwaitingFirstReply,
  keepMessage,
  markAllMessagesSeen,
  markDMRead,
  removeReaction,
  searchConversationMessages,
  setTyping,
  subscribeToTyping,
  unkeepMessage,
  type SendDMOptions,
} from '@/lib/messages';
import { conversationTitle, safeChatColor } from '@/lib/messagePresentation';
import { doc, onSnapshot } from 'firebase/firestore';
import { firebase } from '@/lib/firebase';
import {
  type MessageAttachment,
} from '@/lib/messageMedia';
import { readableError } from '@/lib/policy';
import { type Colors, useColors, fonts as f } from '@/lib/theme';
import type { DMMessage, UserProfile } from '@/shared/webTypes';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { VerificationBadge } from '@/components/VerificationBadge';
import { NativeSheet } from '@/components/NativeSheet';
import { MotionPressable } from '@/components/Motion';
import { Busy, Button, Notice, type } from '@/components/ui';
import { MessageBubble } from '@/components/messages/MessageBubble';
import { VoiceRecorder, type VoiceRecorderHandle } from '@/components/messages/VoiceRecorder';
import { AttachmentPreview } from '@/components/messages/AttachmentPreview';
import { MediaViewer } from '@/components/messages/MediaViewer';
import { ThreadSettings } from '@/components/messages/ThreadSettings';
import { ShareToChat } from '@/components/messages/ShareToChat';
import { SendOptions } from '@/components/messages/SendOptions';
import { cancelScheduled, formatSendTime, listScheduled, releaseScheduled, scheduleMessage, type ScheduledItem } from '@/lib/scheduledMessages';
import { viewChoiceLabel } from '@/lib/viewControls';
const EMOJIS = [
  '❤️',
  '🔥',
  '😂',
  '😭',
  '🥰',
  '👏',
  '✨',
  '💀',
  '🤯',
  '🙌',
  '💖',
  '🚀',
  '👀',
  '😎',
  '🥳',
  '💯',
  '⚡',
  '🫶',
  '🎉',
  '🤍',
  '🤝',
  '🦋',
  '🌸',
  '😤',
];
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    { user } = useSession();
  return <ConversationScreen key={`${user?.uid}:${id}`} />;
}
function ConversationScreen() {
  const c = useColors();
  const s = useMemo(() => createS(c), [c]);

  const params = useLocalSearchParams<{ id: string }>(),
    id = typeof params.id === 'string' ? params.id : '',
    { user, profile } = useSession(),
    uid = user?.uid,
    { haptic } = useExperience(),
    calling = useCalling(),
    data = useConversation(id, uid),
    chat = data.conversation,
    blocks = useOwnBlocks(uid);
  const outbox = useOutbox();
  const pending = outbox.items.filter(item => item.conversationId === id && item.senderId === uid);
  const combined = mergeOutgoing(data.messages, pending);
  // Firestore can emit a local snapshot before the server acknowledges the write.
  const pendingById = new Map(pending.map(item => [item.id, item]));
  const [text, setText] = useState(''),
    [draftLoaded, setDraftLoaded] = useState(false),
    [reply, setReply] = useState<DMMessage | null>(null),
    [editing, setEditing] = useState<DMMessage | null>(null),
    [actions, setActions] = useState<DMMessage | null>(null),
    [forward, setForward] = useState<DMMessage | null>(null),
    [viewer, setViewer] = useState<DMMessage | null>(null),
    [settings, setSettings] = useState(false),
    [emoji, setEmoji] = useState(false),
    [attachMenu, setAttachMenu] = useState(false),
    [capturing, setCapturing] = useState(false),
    [attachment, setAttachment] = useState<MessageAttachment | null>(null),
    [viewChoice, setViewChoice] = useState<DMMessage['viewSettings']>(),
    [busy, setBusy] = useState(false),
    [sendError, setSendError] = useState(''),
    [typing, setTypingUsers] = useState<string[]>([]),
    [awaiting, setAwaiting] = useState(false),
    [people, setPeople] = useState<Record<string, UserProfile>>({}),
    [visible, setVisible] = useState<Set<string>>(new Set()),
    [active, setActive] = useState(false),
    [searchOpen, setSearchOpen] = useState(false),
    [search, setSearch] = useState(''),
    [atBottom, setAtBottom] = useState(true),
    [presence, setPresence] = useState({ online: false, at: 0 }),
    [sendOptions, setSendOptions] = useState(false),
    [scheduled, setScheduled] = useState<ScheduledItem[]>([]),
    [scheduledOpen, setScheduledOpen] = useState(false),
    [scheduledBusy, setScheduledBusy] = useState('');
  const list = useRef<FlatList<DMMessage>>(null),
    input = useRef<React.ComponentRef<typeof TextInput>>(null),
    typingTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    typingAt = useRef(0),
    lock = useRef(false),
    draftId = useRef(randomUUID());
  const voice = useRef<VoiceRecorderHandle>(null);
  const closeViewer = useCallback(() => setViewer(null), []);
  const [searchTerm, setSearchTerm] = useState(''),
    [sticker, setSticker] = useState<{ kind: 'sticker' | 'gif'; url: string; width?: number; height?: number } | null>(null),
    [gifs, setGifs] = useState(false),
    [pickerTab, setPickerTab] = useState<'emoji' | 'stickers'>('emoji');
  useEffect(() => {
    const timer = setTimeout(
      () => setSearchTerm(searchOpen ? search.trim() : ''),
      350,
    );
    return () => clearTimeout(timer);
  }, [search, searchOpen]);
  const searchResults = useLoad(
    (signal) =>
      searchTerm && uid
        ? searchConversationMessages(id, searchTerm, uid, signal)
        : Promise.resolve([]),
    `${uid}:${id}:${searchTerm}`,
  );
  const now = useClock();
  const key = `ileotaku:message-draft:v1:${uid}:${id}`;
  useFocusEffect(
    useCallback(() => {
      setActive(AppState.currentState === 'active');
      const state = AppState.addEventListener('change', (value) =>
        setActive(value === 'active'),
      );
      return () => {
        setActive(false);
        state.remove();
        if (uid) void setTyping(id, uid, false).catch(() => {});
      };
    }, [id, uid]),
  );
  useEffect(() => {
    let current = true;
    void AsyncStorage.getItem(key)
      .then((value) => {
        if (current) {
          try {
            const draft = value ? JSON.parse(value) : null;
            if (draft?.text && typeof draft.text === 'string')
              setText(draft.text.slice(0, 10000));
            if (typeof draft?.id === 'string') draftId.current = draft.id;
          } catch {}
          setDraftLoaded(true);
        }
      })
      .catch(() => {
        if (current) setDraftLoaded(true);
      });
    return () => {
      current = false;
    };
  }, [key]);
  useEffect(() => {
    if (!draftLoaded || editing) return;
    const timer = setTimeout(() => {
      void AsyncStorage.setItem(
        key,
        JSON.stringify({ text, id: draftId.current }),
      ).catch(() => {});
    }, 450);
    return () => clearTimeout(timer);
  }, [key, text, draftLoaded, editing]);
  useEffect(
    () => () => {
      clearTimeout(typingTimer.current);
    },
    [id, uid],
  );
  useEffect(() => {
    if (!uid) return;
    return subscribeToTyping(id, (ids) =>
      setTypingUsers(ids.filter((person) => person !== uid)),
    );
  }, [id, uid]);
  useEffect(() => {
    if (!typing.length) return;
    const expiry = setTimeout(() => setTypingUsers([]), 5000);
    return () => clearTimeout(expiry);
  }, [typing]);
  const participantKey = chat?.participants.join(',') ?? '';
  useEffect(() => {
    if (!participantKey || !active) return;
    const subscriptions = participantKey.split(',').map(person => onSnapshot(doc(firebase().db, 'users', person), snap => {
      setPeople(previous => ({ ...previous, [person]: snap.exists() ? { ...snap.data(), uid: person } as UserProfile : undefined } as Record<string, UserProfile>));
    }, () => {}));
    return () => subscriptions.forEach(unsubscribe => unsubscribe());
  }, [participantKey, active]);
  const other = chat?.participants.find((person) => person !== uid),
    newest = data.messages[0]?.id;
  useEffect(() => { if (other && chat?.type !== 'group') return subscribePresence(other, setPresence); }, [other, chat?.type]);
  const refreshScheduled = useCallback((signal?: AbortSignal) => {
    if (!uid) return;
    void listScheduled(id, signal).then(setScheduled).catch(() => {});
  }, [id, uid]);
  useEffect(() => {
    const controller = new AbortController();
    refreshScheduled(controller.signal);
    return () => controller.abort();
  }, [refreshScheduled]);
  useEffect(() => {
    if (!uid || !other || chat?.type === 'group') {
      return;
    }
    let current = true;
    void isAwaitingFirstReply(id, uid, other)
      .then((value) => {
        if (current) setAwaiting(value);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [id, uid, other, newest, chat?.type]);
  useEffect(() => {
    if (!uid || !active || !chat) return;
    const seen = data.messages.filter((message) => visible.has(message.id));
    if (seen.length)
      void markAllMessagesSeen(
        id,
        uid,
        [...seen].reverse(),
        () => false,
        !hasPlatinum(profile) || profile?.dmPreferences?.sendReadReceipts !== false,
      ).catch(() => {});
    if (!searchTerm && atBottom && (chat.unreadCounts?.[uid] ?? 0) > 0)
      void markDMRead(id, uid).catch(() => {});
  }, [
    id,
    uid,
    active,
    chat,
    visible,
    data.messages,
    atBottom,
    profile,
    searchTerm,
  ]);
  const onViewable = useCallback(
    ({
      viewableItems,
    }: {
      viewableItems: { isViewable: boolean; item: DMMessage }[];
    }) => {
      const ids = new Set(
        viewableItems
          .filter((item) => item.isViewable)
          .map((item) => item.item.id),
      );
      setVisible((previous) =>
        previous.size === ids.size &&
        [...previous].every((value) => ids.has(value))
          ? previous
          : ids,
      );
    },
    [],
  );
  function change(value: string) {
    if (sendError && value !== text) draftId.current = randomUUID();
    setText(value);
    setSendError('');
    if (!uid || !active) return;
    const now = Date.now();
    if (now - typingAt.current > 2200) {
      typingAt.current = now;
      void setTyping(id, uid, true).catch(() => {});
    }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      void setTyping(id, uid, false).catch(() => {});
    }, 3000);
  }
  async function send() {
    if (!uid || !profile || lock.current || (!text.trim() && !attachment && !sticker)) return;
    lock.current = true;
    setSendError('');
    try {
      if (editing) {
        setBusy(true);
        await editMessage(id, editing.id, text);
      } else {
        const options: SendDMOptions = {
          ...(sticker ? { mediaType: sticker.kind, mediaUrl: sticker.url, ...(sticker.width && sticker.height ? { mediaWidth: sticker.width, mediaHeight: sticker.height } : {}) } : {}),
          ...(viewChoice ? { viewSettings: viewChoice } : {}),
          // View-once text: no attachment, so the words themselves are what's protected.
          ...(viewChoice && !attachment && !sticker ? { privateText: true } : {}),
          ...(reply ? { replyTo: { messageId: reply.id, senderName: chat?.participantNames?.[reply.senderId] || 'Reader', preview: reply.privateText ? 'Private message' : reply.text.slice(0, 150) || reply.mediaType || 'Shared moment' } } : {}),
        };
        // Enqueue synchronously; disk persistence, upload and server validation run behind the bubble.
        outbox.enqueue({ id: draftId.current, conversationId: id, senderId: uid, text: text.trim(), options, ...(attachment ? { attachment } : {}), createdAt: new Date().toISOString() });
      }
      DeviceEventEmitter.emit('ileotaku:sound', 'outgoing');
      setText(''); setReply(null); setEditing(null); setAttachment(null); setSticker(null); setViewChoice(undefined);
      draftId.current = randomUUID();
      haptic();
      void AsyncStorage.removeItem(key).catch(() => {});
      list.current?.scrollToOffset({ offset: 0, animated: true });
      void setTyping(id, uid, false).catch(() => {});
    } catch (error) { setSendError(readableError(error)); }
    finally { lock.current = false; setBusy(false); }
  }
  async function scheduleText(at: Date) {
    if (!uid || !text.trim()) return;
    const item = await scheduleMessage(id, text.trim(), at, viewChoice);
    setScheduled(items => [...items, item].sort((a, b) => a.sendAt.localeCompare(b.sendAt)));
    setText(''); setReply(null); setViewChoice(undefined); setSendOptions(false);
    draftId.current = randomUUID();
    haptic();
    void AsyncStorage.removeItem(key).catch(() => {});
    void setTyping(id, uid, false).catch(() => {});
  }
  async function scheduledAction(item: ScheduledItem, action: 'send' | 'cancel') {
    if (scheduledBusy) return;
    setScheduledBusy(item.id);
    try {
      if (action === 'send') await releaseScheduled(item.id);
      else await cancelScheduled(item.id);
      setScheduled(items => items.filter(row => row.id !== item.id));
      if (action === 'send') DeviceEventEmitter.emit('ileotaku:sound', 'outgoing');
    } catch (error) { Alert.alert(action === 'send' ? 'Message not sent' : 'Couldn’t cancel', readableError(error)); refreshScheduled(); }
    finally { setScheduledBusy(''); }
  }
  async function pick(kind: 'gallery' | 'file' | 'camera-photo' | 'camera-video') {
    setAttachMenu(false);
    setSendError('');
    try {
      if (kind !== 'file') {
        if (kind !== 'gallery' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw Error('Allow camera access in phone settings to capture a moment.');
        if (kind === 'camera-video' && !(await AudioModule.requestRecordingPermissionsAsync()).granted) throw Error('Allow microphone access to record a video.');
        const result = kind === 'gallery' ? await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images', 'videos'],
          quality: 1,
          videoMaxDuration: 180,
        }) : await ImagePicker.launchCameraAsync({ mediaTypes: kind === 'camera-video' ? ['videos'] : ['images'], quality: 1, videoMaxDuration: 180 });
        const asset = result.canceled ? null : result.assets[0];
        if (!asset) return;
        setAttachment({
          uri: asset.uri,
          name:
            asset.fileName ||
            (asset.type === 'video' ? 'clip.mp4' : 'photo.jpg'),
          mimeType:
            asset.mimeType ||
            (asset.type === 'video' ? 'video/mp4' : 'image/jpeg'),
          kind: asset.type === 'video' ? 'video' : 'image',
          width: asset.width,
          height: asset.height,
          ...(asset.duration ? { duration: asset.duration / 1000 } : {}),
        });
      } else {
        const result = await DocumentPicker.getDocumentAsync({
          type: [
            'application/pdf',
            'text/plain',
            'application/zip',
            'image/*',
            'video/*',
            'audio/*',
          ],
          copyToCacheDirectory: true,
        });
        const asset = result.canceled ? null : result.assets[0];
        if (asset)
          setAttachment({
            uri: asset.uri,
            name: asset.name,
            mimeType: asset.mimeType || 'application/octet-stream',
            kind: asset.mimeType?.startsWith('image/')
              ? 'image'
              : asset.mimeType?.startsWith('video/')
                ? 'video'
                : asset.mimeType?.startsWith('audio/')
                  ? 'voice'
                  : 'file',
          });
      }
      setViewChoice(undefined);
    } catch (e) {
      setSendError(readableError(e));
    }
  }
  async function react(message: DMMessage, reaction: string) {
    if (!uid) return;
    setActions(null);
    try {
      await (message.reactions?.some(
        (r) => r.emoji === reaction && r.uids.includes(uid),
      )
        ? removeReaction(id, message.id, uid, reaction)
        : addReaction(id, message.id, uid, reaction));
      haptic();
    } catch (e) {
      Alert.alert('Couldn’t react', readableError(e));
    }
  }
  async function act(operation: () => Promise<unknown>) {
    setActions(null);
    try {
      await operation();
    } catch (e) {
      Alert.alert('Couldn’t update message', readableError(e));
    }
  }
  const replyTo = useCallback(
    (message: DMMessage) => {
      setReply(message);
      setEditing(null);
      haptic();
      input.current?.focus();
    },
    [haptic],
  );
  if (!uid)
    return (
      <Notice
        title="Your conversations are waiting."
        action="Sign in"
        onAction={() => router.push('/auth')}
      />
    );
  if (data.loading && !chat) return <Busy />;
  if (!chat)
    return (
      <Notice
        title="This conversation couldn’t open."
        detail={data.error}
        action="Back to messages"
        onAction={() => router.replace('/messages')}
      />
    );
  const title = conversationTitle(chat, uid),
    blocked = chat.type !== 'group' && other && blocks.ids.has(other),
    unavailable =
      profile?.isBanned || Date.parse(profile?.suspendedUntil ?? '') > now,
    filtered = searchTerm ? (searchResults.data ?? []) : combined;
  return (
    <SafeAreaView
      style={{
        flex: 1,
        backgroundColor: safeChatColor(
          chat.wallpaperType === 'color' ? chat.wallpaperUrl : undefined,
          c.bg,
        ),
      }}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <ChatWallpaper conversation={chat} active={active && !settings && !viewer && !attachment} />
      <Stack.Screen options={{ headerShown: false }} />
      <View style={s.header}>
        <MotionPressable
          accessibilityLabel="Back to inbox"
          onPress={() => router.back()}
          style={s.icon}
        >
          <Ionicons name="arrow-back" color={c.text} size={25} />
        </MotionPressable>
        <MotionPressable
          accessibilityLabel="Conversation details"
          onPress={() => setSettings(true)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 11,
            flex: 1,
          }}
        >
          <ProfileAvatar uid={chat.type === 'group' ? undefined : other}
            name={title}
            uri={
              chat.type === 'group'
                ? chat.photoURL
                : chat.participantPhotos?.[other ?? '']
            }
            size={44}
            radius={17}
          />
          <View style={{ flex: 1, gap: 4 }}>
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <FlairName
                uid={chat.type === 'group' ? undefined : other}
                style={[type.heading, { fontSize: 17, flexShrink: 1 }]}
              >
                {title}
              </FlairName>
              {other && people[other] && chat.type !== 'group' && (
                <VerificationBadge user={people[other]} size={15} />
              )}
            </View>
            <Text
              style={[
                type.small,
                { fontSize: 10, color: typing.length ? c.goldLight : c.dim },
              ]}
            >
              {typing.length
                ? `${typing
                    .slice(0, 2)
                    .map(
                      (person) =>
                        chat.participantNames?.[person]?.split(' ')[0] ||
                        'Someone',
                    )
                    .join(', ')} typing…`
                : chat.type === 'group'
                  ? `${chat.participants.length} people in your circle`
                  : presence.online && now - presence.at < 120000 ? 'Active now' : presence.at ? `Last seen ${new Date(presence.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Your private corner of IleOtaku'}
            </Text>
            {!typing.length && chat.type !== 'group' && other && people[other] && <NowPlayingCard compact uid={other} profile={people[other]} />}
          </View>
        </MotionPressable>
        <MotionPressable accessibilityLabel={chat.type === 'group' ? 'Start or join circle call' : 'Start voice call'} onPress={() => { void calling.start(chat); }} style={s.icon}><Ionicons name="call-outline" color={c.gold} size={23} /></MotionPressable>
        {chat.type !== 'group' && <MotionPressable accessibilityLabel="Start video call" onPress={() => { void calling.start(chat, 'video'); }} style={s.icon}><Ionicons name="videocam-outline" color={c.gold} size={23} /></MotionPressable>}
        <MotionPressable
          accessibilityLabel="Search conversation"
          onPress={() => setSearchOpen(!searchOpen)}
          style={s.icon}
        >
          <Ionicons name="search-outline" color={c.gold} size={23} />
        </MotionPressable>
      </View>
      {searchOpen && (
        <View style={{ padding: 15, gap: 7 }}>
          <TextInput
            accessibilityLabel="Search full conversation"
            value={search}
            onChangeText={setSearch}
            placeholder="Find in your whole conversation…"
            placeholderTextColor={c.dim}
            style={s.search}
          />
          <Text style={type.small}>
            {searchResults.loading
              ? 'Searching your full history…'
              : searchResults.error ||
                (searchTerm
                  ? `${searchResults.data?.length ?? 0} matching moments`
                  : 'Search messages and file names. Protected media stays private.')}
          </Text>
        </View>
      )}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <View pointerEvents="none" style={s.orbit} />
        <FlatList
          ref={list}
          inverted
          data={filtered}
          keyExtractor={(message) => message.id}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingVertical: 16,
            flexGrow: 1,
          }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{
            itemVisiblePercentThreshold: 45,
            minimumViewTime: 300,
          }}
          onScroll={(event) =>
            setAtBottom(event.nativeEvent.contentOffset.y < 100)
          }
          scrollEventThrottle={100}
          onEndReached={() => {
            if (!data.loading && !searchTerm) void data.older();
          }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <View style={{ transform: [{ scaleY: -1 }], padding: 30 }}>
              <Text style={[type.heading, { textAlign: 'center' }]}>
                {search
                  ? 'No matching moments.'
                  : 'Every good conversation\nstarts with a hello.'}
              </Text>
            </View>
          }
          ListFooterComponent={
            !searchTerm && data.hasOlder && data.messages.length ? (
              <View style={{ padding: 18 }}>
                <Button
                  secondary
                  title="Earlier messages"
                  loading={data.olderBusy}
                  onPress={() => {
                    void data.older();
                  }}
                />
              </View>
            ) : undefined
          }
          renderItem={({ item, index }) => {
            const previous = filtered[index + 1],
              date = new Date(item.createdAt).toLocaleDateString([], {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              }),
              showDate =
                !previous ||
                new Date(previous.createdAt).toDateString() !==
                  new Date(item.createdAt).toDateString();
            return (
              <View>
                {showDate && <Text style={s.date}>{date}</Text>}
                {pendingById.has(item.id) ? <PendingMessage conversation={chat} sender={profile} item={pendingById.get(item.id)!} retry={() => outbox.retry(item.id)} cancel={() => outbox.cancel(item.id)} /> : <MessageBubble
                  message={item}
                  uid={uid}
                  conversation={chat}
                  sender={item.senderId === uid ? profile ?? undefined : people[item.senderId]}
                  visible={active && visible.has(item.id)}
                  onReply={replyTo}
                  onActions={setActions}
                  onMedia={setViewer}
                  onReaction={(message, reaction) => {
                    void react(message, reaction);
                  }}
                />}
              </View>
            );
          }}
        />
        {!atBottom && (
          <MotionPressable
            accessibilityLabel="Jump to latest messages"
            onPress={() =>
              list.current?.scrollToOffset({ offset: 0, animated: true })
            }
            style={s.latest}
          >
            <Ionicons name="arrow-down" color={c.bg} size={21} />
          </MotionPressable>
        )}
        {(reply || editing) && (
          <View style={s.reply}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text
                style={{ color: c.gold, fontFamily: f.semibold, fontSize: 11 }}
              >
                {editing
                  ? 'Editing your message'
                  : `Replying to ${chat.participantNames?.[reply!.senderId] || 'Reader'}`}
              </Text>
              <Text style={type.small} numberOfLines={1}>
                {editing?.text || reply?.text || reply?.mediaType}
              </Text>
            </View>
            <MotionPressable
              accessibilityLabel="Cancel reply or edit"
              onPress={() => {
                setReply(null);
                if (editing) {
                  setEditing(null);
                  setText('');
                }
              }}
              style={s.icon}
            >
              <Ionicons name="close" size={20} color={c.muted} />
            </MotionPressable>
          </View>
        )}
        {sendError || outbox.error || data.error ? (
          <Text
            accessibilityRole="alert"
            style={{
              color: c.danger,
              fontFamily: f.body,
              fontSize: 11,
              paddingHorizontal: 22,
              paddingVertical: 10,
            }}
          >
            {sendError || outbox.error || data.error}
          </Text>
        ) : null}
        {(scheduled.length > 0 || (viewChoice && !attachment)) && !blocked && !unavailable ? (
          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 6 }}>
            {scheduled.length > 0 && (
              <MotionPressable accessibilityLabel={`${scheduled.length} scheduled ${scheduled.length === 1 ? 'message' : 'messages'}. Open to send early or cancel.`} onPress={() => setScheduledOpen(true)} style={s.pill}>
                <Ionicons name="time-outline" size={14} color={c.gold} />
                <Text style={s.pillText}>{scheduled.length} scheduled</Text>
              </MotionPressable>
            )}
            {viewChoice && !attachment && (
              <MotionPressable accessibilityLabel={`Next message: ${viewChoiceLabel(viewChoice)}. Tap to send normally.`} onPress={() => setViewChoice(undefined)} style={s.pill}>
                <Ionicons name="eye-outline" size={14} color={c.gold} />
                <Text style={s.pillText}>{viewChoiceLabel(viewChoice)}</Text>
                <Ionicons name="close" size={13} color={c.muted} />
              </MotionPressable>
            )}
          </View>
        ) : null}
        {blocked || unavailable || awaiting ? (
          <View style={{ padding: 20 }}>
            <Text style={[type.small, { textAlign: 'center' }]}>
              {blocked
                ? 'You’ve blocked this account. Manage blocked accounts in Settings.'
                : unavailable
                  ? 'Messaging is unavailable while your account is restricted.'
                  : 'Your hello is on its way. You can send more when they reply.'}
            </Text>
          </View>
        ) : (
          <View style={s.composerWrap}>
            <LinearGradient colors={['#2a2219', '#17130e']} style={s.composer}>
              <MotionPressable
                accessibilityLabel="Attach a moment"
                disabled={busy}
                onPress={() => setAttachMenu(true)}
                style={s.icon}
              >
                <Ionicons name="add" size={27} color={c.gold} />
              </MotionPressable>
              <TextInput
                ref={input}
                accessibilityLabel="Message"
                value={text}
                onChangeText={change}
                placeholder="Make a little connection…"
                placeholderTextColor={c.dim}
                editable={!busy && !capturing}
                multiline
                maxLength={10000}
                style={{
                  flex: 1,
                  maxHeight: 120,
                  fontFamily: f.body,
                  color: c.text,
                  fontSize: 13,
                  paddingVertical: 12,
                }}
              />
              <MotionPressable
                accessibilityLabel="Emoji and stickers"
                onPress={() => setEmoji(true)}
                style={s.icon}
              >
                <Ionicons name="happy-outline" size={23} color={c.muted} />
              </MotionPressable>
              {!!text.trim() && <MotionPressable accessibilityLabel={viewChoice ? 'Send view-once message' : 'Send message'} accessibilityHint={editing ? undefined : 'Hold to schedule or send as view once'} disabled={busy || capturing} onPress={() => { void send(); }} onLongPress={editing || sticker ? undefined : () => { haptic(); setSendOptions(true); }} delayLongPress={320} style={[s.send, { opacity: busy ? .5 : 1 }]}><Ionicons name="arrow-up" color={c.bg} size={23} /></MotionPressable>}
              <VoiceRecorder ref={voice} hidden={!!text.trim()} disabled={busy} capturing={setCapturing} ready={value => { setAttachment(value); setViewChoice(undefined); setSendError(''); }} />
            </LinearGradient>
          </View>
        )}
      </KeyboardAvoidingView>
      {actions && (
        <NativeSheet title="This moment" close={() => setActions(null)}>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              gap: 5,
            }}
          >
            {EMOJIS.slice(0, 6).map((reaction) => (
              <MotionPressable
                key={reaction}
                accessibilityLabel={`React ${reaction}`}
                onPress={() => {
                  void react(actions, reaction);
                }}
                style={{ padding: 8 }}
              >
                <Text style={{ fontSize: 27 }}>{reaction}</Text>
              </MotionPressable>
            ))}
          </View>
          {!actions.isDeleted && (
            <>
              <Button
                secondary
                title="Reply"
                onPress={() => {
                  replyTo(actions);
                  setActions(null);
                }}
              />
              {actions.text && !actions.viewSettings && (
                <Button
                  secondary
                  title="Copy text"
                  onPress={() => {
                    void Clipboard.setStringAsync(actions.text);
                    setActions(null);
                  }}
                />
              )}
              {!actions.viewSettings && !actions.privateMedia?.length && (
                <Button
                  secondary
                  title="Forward"
                  onPress={() => {
                    setForward(actions);
                    setActions(null);
                  }}
                />
              )}
              {actions.senderId === uid && !actions.viewSettings && (
                <Button
                  secondary
                  title="Edit message"
                  onPress={() => {
                    setEditing(actions);
                    setText(actions.text);
                    setReply(null);
                    setActions(null);
                    input.current?.focus();
                  }}
                />
              )}
              {chat.disappearingMessages?.enabled && (
                <Button
                  secondary
                  title={
                    actions.keptBy?.includes(uid)
                      ? 'Stop keeping this message'
                      : 'Keep this message'
                  }
                  onPress={() => {
                    void act(() =>
                      actions.keptBy?.includes(uid)
                        ? unkeepMessage(id, actions.id, uid)
                        : keepMessage(id, actions.id, uid),
                    );
                  }}
                />
              )}
            </>
          )}
          <Button
            secondary
            title="Remove for me"
            onPress={() => {
              void act(() => deleteMessage(id, actions.id, uid, false));
            }}
          />
          {(actions.senderId === uid || chat.adminUids?.includes(uid)) &&
            !actions.isDeleted && (
              <Button
                secondary
                title="Delete for everyone"
                onPress={() =>
                  Alert.alert(
                    'Delete this message?',
                    'Everyone will see that it was removed.',
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: () => {
                          void act(() =>
                            deleteMessage(id, actions.id, uid, true),
                          );
                        },
                      },
                    ],
                  )
                }
              />
            )}
        </NativeSheet>
      )}
      {emoji && (
        <NativeSheet
          title="A little more feeling"
          close={() => setEmoji(false)}
        >
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button
              secondary={pickerTab !== 'emoji'}
              title="Emoji"
              onPress={() => setPickerTab('emoji')}
            />
            <Button
              secondary={pickerTab !== 'stickers'}
              title="Stickers"
              onPress={() => setPickerTab('stickers')}
            />
            <Button
              secondary
              title="GIFs"
              onPress={() => {
                setEmoji(false);
                setGifs(true);
              }}
            />
          </View>
          {pickerTab === 'stickers' ? (
            <StickerPicker
              uid={uid}
              pick={(url) => {
                setSticker({ kind: 'sticker', url });
                setEmoji(false);
                        }}
            />
          ) : (
            <>
              <Text style={type.small}>
                Send one to three emoji on their own to bring them to life.
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {EMOJIS.map((glyph) => (
                  <MotionPressable
                    key={glyph}
                    accessibilityLabel={`Insert ${glyph}`}
                    onPress={() => {
                      change(text + glyph);
                      haptic();
                    }}
                    style={{
                      width: 46,
                      height: 49,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: c.raised,
                      borderRadius: 16,
                    }}
                  >
                    <Text style={{ fontSize: 27 }}>{glyph}</Text>
                  </MotionPressable>
                ))}
              </View>
            </>
          )}
          <Button
            title="Back to my message"
            onPress={() => {
              setEmoji(false);
              input.current?.focus();
            }}
          />
        </NativeSheet>
      )}
      {attachMenu && (
        <NativeSheet
          title="Share a little of your world"
          close={() => setAttachMenu(false)}
        >
          <Button
            secondary
            title="Photos & clips"
            onPress={() => {
              void pick('gallery');
            }}
          />
          <Button secondary title="Take a photo" onPress={() => { void pick('camera-photo'); }} />
          <Button secondary title="Record a video" onPress={() => { void pick('camera-video'); }} />
          <Button
            secondary
            title="A file or audio"
            onPress={() => {
              void pick('file');
            }}
          />
          <Button
            secondary
            title="Record a voice note"
            onPress={() => {
              setAttachMenu(false);
              voice.current?.startLocked();
            }}
          />
        </NativeSheet>
      )}
      {sendOptions && (
        <SendOptions
          text={text.trim()}
          platinum={hasPlatinum(profile)}
          viewChoice={attachment ? undefined : viewChoice}
          setViewChoice={setViewChoice}
          busy={busy}
          sendNow={() => { setSendOptions(false); void send(); }}
          schedule={scheduleText}
          close={() => setSendOptions(false)}
        />
      )}
      {scheduledOpen && (
        <NativeSheet title="Scheduled" close={() => setScheduledOpen(false)}>
          {scheduled.length === 0 && <Text style={type.small}>Nothing scheduled in this chat.</Text>}
          {scheduled.map(item => (
            <View key={item.id} style={{ gap: 8, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: item.status === 'failed' ? c.danger : c.border }}>
              <Text style={[type.small, { color: item.status === 'failed' ? c.danger : c.gold }]}>
                {item.status === 'failed' ? `Not sent · ${item.failure || 'try again'}` : formatSendTime(item.sendAt)}
                {item.viewSettings ? ` · ${viewChoiceLabel(item.viewSettings)}` : ''}
              </Text>
              <Text numberOfLines={4} style={[type.body, { color: c.text }]}>{item.text}</Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button secondary title={item.status === 'failed' ? 'Try again now' : 'Send now'} loading={scheduledBusy === item.id} disabled={!!scheduledBusy} onPress={() => { void scheduledAction(item, 'send'); }} style={{ flex: 1 }} />
                <Button secondary title={item.status === 'failed' ? 'Remove' : 'Cancel'} disabled={!!scheduledBusy} onPress={() => { void scheduledAction(item, 'cancel'); }} style={{ flex: 1 }} />
              </View>
            </View>
          ))}
        </NativeSheet>
      )}
      {attachment && (
        <NativeSheet
          title="Your moment, ready?"
          close={
            busy
              ? () => {}
              : () => {
                  setAttachment(null);
                              setViewChoice(undefined);
                }
          }
        >
          <AttachmentPreview
            attachment={attachment}
            caption={text}
            setCaption={setText}
            viewSettings={viewChoice}
            setViewSettings={(value) => {
              setViewChoice(value);
            }}
            platinum={hasPlatinum(profile)}
            busy={busy}
            progress={0}
            send={() => {
              void send();
            }}
          />
          {sendError && (
            <Text accessibilityRole="alert" style={{ color: c.danger }}>
              {sendError}
            </Text>
          )}
        </NativeSheet>
      )}
      {sticker && (
        <NativeSheet
          title={sticker.kind === 'gif' ? 'Send a GIF' : 'A little more expression'}
          close={
            busy
              ? () => {}
              : () => {
                  setSticker(null);
                            }
          }
        >
          <Image
            source={sticker.url}
            style={{ height: 230 }}
            contentFit="contain"
          />
          <Button
            title={sticker.kind === 'gif' ? 'Send GIF' : 'Send sticker'}
            loading={busy}
            onPress={() => {
              void send();
            }}
          />
          {sendError && <Text style={{ color: c.danger }}>{sendError}</Text>}
        </NativeSheet>
      )}
      {gifs && <GifPicker close={() => setGifs(false)} pick={(gif) => setSticker({ kind: 'gif', ...gif })} />}
      {viewer && <MediaViewer message={viewer} uid={uid} close={closeViewer} />}
      {settings && (
        <ThreadSettings conversation={chat} close={() => setSettings(false)} />
      )}
      {forward && (
        <ShareToChat message={forward} close={() => setForward(null)} />
      )}
    </SafeAreaView>
  );
}
const createS = (c: Colors) => StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 7,
    borderBottomWidth: 1,
    borderColor: '#34291b88',
    backgroundColor: '#0c0a07ee',
  },
  icon: {
    width: 42,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  search: {
    backgroundColor: c.surface,
    color: c.text,
    borderRadius: 15,
    padding: 14,
    fontFamily: f.body,
  },
  composerWrap: { paddingHorizontal: 12, paddingTop: 9, paddingBottom: 9 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  pillText: { fontFamily: f.semibold, fontSize: 11, color: c.goldLight },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    borderWidth: 1,
    borderColor: c.gold + '35',
    borderRadius: 28,
    padding: 5,
  },
  send: {
    width: 43,
    height: 43,
    borderRadius: 22,
    backgroundColor: c.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reply: {
    marginHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderLeftWidth: 3,
    borderColor: c.gold,
    paddingLeft: 12,
    paddingVertical: 8,
  },
  date: {
    alignSelf: 'center',
    color: c.dim,
    fontFamily: f.body,
    fontSize: 10,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 15,
    backgroundColor: '#17130eb0',
    marginVertical: 12,
  },
  orbit: {
    position: 'absolute',
    height: 340,
    width: 340,
    right: -180,
    top: '28%',
    borderRadius: 170,
    borderWidth: 1,
    borderColor: c.gold + '0c',
  },
  latest: {
    position: 'absolute',
    right: 22,
    bottom: 100,
    width: 43,
    height: 43,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.gold,
  },
});
