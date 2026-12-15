import { GiftCard } from '@/components/gifts/GiftCard';
import { viewChoiceLabel } from '@/lib/viewControls';
import { bubbleAppearance, messageAppearance } from '@/lib/dmAppearance';
import { BubbleSurface } from './BubbleSurface';
import { useMemo, useState, memo } from 'react';
import { useExperience } from '@/providers/Experience';
import { hasPlatinum } from '@/lib/accountPreferences';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  FadeInLeft,
  FadeInRight,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { emojiOnly } from '@/lib/messagePresentation';
import { safeMediaUrl } from '@/lib/policy';
import { type Colors, useColors, fonts as f } from '@/lib/theme';
import type { Conversation, DMMessage, UserProfile } from '@/shared/webTypes';
import { ProfileAvatar } from '../ProfileAvatar';
import { VerificationBadge } from '../VerificationBadge';
import { MotionPressable } from '../Motion';
import { AnimatedEmoji } from './AnimatedEmoji';
import { VoicePlayer } from './VoicePlayer';
export const MessageBubble = memo(function MessageBubble({
  message,
  uid,
  conversation,
  sender,
  visible,
  onReply,
  onActions,
  onMedia,
  onReaction,
}: {
  message: DMMessage;
  uid: string;
  conversation: Conversation;
  sender?: UserProfile;
  visible: boolean;
  onReply: (message: DMMessage) => void;
  onActions: (message: DMMessage) => void;
  onMedia: (message: DMMessage) => void;
  onReaction: (message: DMMessage, emoji: string) => void;
}) {
  const appColors = useColors();
  const selection = messageAppearance(conversation, message.senderId, sender, hasPlatinum(sender));
  const color = selection.color ?? (message.senderId === uid ? '#c4622d' : '#201b17');
  const look = bubbleAppearance(selection.shape, color, message.senderId === uid);
  const plain = !message.isDeleted && !message.mediaType && emojiOnly(message.text).length > 0;
  const c = useMemo(() => plain ? appColors : ({ ...appColors, text: look.ink, muted: look.muted, dim: look.muted, gold: look.ink, goldLight: look.ink }), [appColors, plain, look.ink, look.muted]);
  const s = useMemo(() => createS(c), [c]);

  const { preferences } = useExperience();
  // Only messages that arrive while the thread is open spring in; history renders still.
  const [fresh] = useState(() => Date.now() - Date.parse(message.createdAt) < 15000);
  const own = message.senderId === uid,
    deleted = message.isDeleted,
    emojis = !deleted && !message.mediaType ? emojiOnly(message.text) : [],
    x = useSharedValue(0),
    group = conversation.type === 'group';
  const gesture = usePanGesture({
    runOnJS: true,
    activeOffsetX: 18,
    failOffsetY: [-12, 12],
    onUpdate: (event) => {
      x.set(Math.max(0, Math.min(65, event.translationX)));
    },
    onDeactivate: (event) => {
      if (event.translationX > 48 && !deleted) onReply(message);
      x.set(withSpring(0, { damping: 20, reduceMotion: ReduceMotion.System }));
    },
    onFinalize: () => {
      x.set(withSpring(0, { damping: 20, reduceMotion: ReduceMotion.System }));
    },
  });
  const movement = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }],
  }));
  if (message.isSystem) return <Text style={s.system}>{message.text}</Text>;
  const media = safeMediaUrl(message.mediaUrl),
    privateMedia = !!message.privateMedia?.length || !!message.viewSettings,
    name =
      sender?.displayName ||
      conversation.participantNames?.[message.senderId] ||
      'Reader';
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        collapsable={false}
        entering={fresh ? (own ? FadeInRight : FadeInLeft).springify().damping(17).stiffness(180).reduceMotion(ReduceMotion.System) : undefined}
        style={[
          {
            alignSelf: own ? 'flex-end' : 'flex-start',
            maxWidth: '90%',
            flexDirection: 'row',
            alignItems: 'flex-end',
            gap: 8,
            marginVertical: preferences.compactChats ? 2 : 5,
          },
          movement,
        ]}
      >
        {group && !own && (
          <ProfileAvatar uid={message.senderId}
            name={name}
            uri={
              sender?.photoURL ||
              conversation.participantPhotos?.[message.senderId]
            }
            size={27}
          />
        )}
        <View style={{ flexShrink: 1 }}>
          <Pressable
            accessibilityLabel={`${own ? 'You' : name}: ${deleted ? 'Message removed' : message.privateText ? 'Private message' : message.text || message.mediaType || 'Shared moment'}`}
            accessibilityHint="Hold for replies, reactions and more. Swipe right to reply."
            onLongPress={() => onActions(message)}
            delayLongPress={350}
          >
            <BubbleSurface shape={selection.shape} color={color} own={own} plain={!!emojis.length} style={{ minWidth: 90 }}>
            {group && !own && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  marginBottom: 8,
                }}
              >
                <Text
                  style={{
                    fontFamily: f.semibold,
                    color: c.goldLight,
                    fontSize: 11,
                  }}
                >
                  {name}
                </Text>
                {sender && <VerificationBadge user={sender} size={12} />}
                {conversation.memberTags?.[message.senderId] && (
                  <Text style={{ color: c.dim, fontSize: 9 }}>
                    {conversation.memberTags[message.senderId]}
                  </Text>
                )}
              </View>
            )}
            {message.forwardedFrom && !deleted && (
              <Text style={s.annotation}>
                ↗ Forwarded from {message.forwardedFrom.originalSenderName}
              </Text>
            )}
            {message.replyTo && !deleted && (
              <View style={s.quote}>
                <Text
                  style={{
                    color: c.goldLight,
                    fontFamily: f.semibold,
                    fontSize: 10,
                  }}
                >
                  {message.replyTo.senderName}
                </Text>
                <Text
                  numberOfLines={2}
                  style={{
                    color: c.muted,
                    fontFamily: f.body,
                    fontSize: 11,
                    marginTop: 3,
                  }}
                >
                  {message.replyTo.preview}
                </Text>
              </View>
            )}
            {deleted ? (
              <Text style={[s.body, { fontStyle: 'italic', color: c.dim }]}>
                This message was removed.
              </Text>
            ) : (
              <>
                {privateMedia ? (
                  <MotionPressable
                    accessibilityLabel={message.privateText ? 'Open private message' : 'Open protected media'}
                    onPress={() => onMedia(message)}
                    style={s.private}
                  >
                    <Ionicons name="eye-outline" size={25} color={c.gold} />
                    <View>
                      <Text style={[s.body, { fontSize: 13 }]}>
                        {viewChoiceLabel(message.viewSettings)}
                      </Text>
                      <Text style={s.annotation}>{message.privateText ? 'Message · tap to read privately' : 'Tap to open privately'}</Text>
                    </View>
                  </MotionPressable>
                ) : null}
                {!privateMedia &&
                  (message.mediaType === 'image' ||
                    message.mediaType === 'gif' ||
                    message.mediaType === 'sticker') &&
                  media && (
                    <MotionPressable
                      accessibilityLabel="Open photo"
                      onPress={() => onMedia(message)}
                    >
                      <Image
                        source={media}
                        contentFit={
                          message.mediaType === 'sticker' ? 'contain' : 'cover'
                        }
                        style={{ width: 230, height: 220, borderRadius: 17 }}
                        cachePolicy="disk"
                      />
                      {(message.mediaUrls?.length ?? 0) > 1 && (
                        <Text style={s.annotation}>
                          +{message.mediaUrls!.length - 1} photos · tap to view
                        </Text>
                      )}
                    </MotionPressable>
                  )}
                {!privateMedia && message.mediaType === 'video' && media && (
                  <MotionPressable
                    accessibilityLabel="Play shared video"
                    onPress={() => onMedia(message)}
                    style={{
                      height: 160,
                      width: 230,
                      borderRadius: 17,
                      backgroundColor: '#0c0a07',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 9,
                    }}
                  >
                    <Ionicons
                      name="play-circle"
                      color={c.goldLight}
                      size={49}
                    />
                    <Text style={s.annotation}>Video · tap to play</Text>
                  </MotionPressable>
                )}
                {!privateMedia && message.mediaType === 'voice' && media && (
                  <VoicePlayer
                    active={visible}
                    uri={media}
                    duration={message.mediaDuration}
                    waveform={message.mediaWaveform}
                  />
                )}
                {!privateMedia && message.mediaType === 'file' && media && (
                  <MotionPressable
                    accessibilityLabel={`Open ${message.mediaFileName || 'file'}`}
                    onPress={() => onMedia(message)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                      paddingVertical: 14,
                    }}
                  >
                    <Ionicons
                      name="document-attach-outline"
                      color={c.gold}
                      size={30}
                    />
                    <View style={{ flexShrink: 1 }}>
                      <Text style={[s.body, { fontSize: 12 }]}>
                        {message.mediaFileName || 'Shared file'}
                      </Text>
                      <Text style={s.annotation}>
                        {Math.round((message.mediaSize ?? 0) / 1024)} KB · tap
                        to open
                      </Text>
                    </View>
                  </MotionPressable>
                )}
                {message.sharedMangaId && (
                  <MotionPressable
                    accessibilityLabel={`Read ${message.sharedMangaTitle}`}
                    onPress={() =>
                      router.push({
                        pathname: '/work/[id]',
                        params: { id: message.sharedMangaId! },
                      })
                    }
                    style={s.shared}
                  >
                    {safeMediaUrl(message.sharedMangaCoverURL) && (
                      <Image
                        source={message.sharedMangaCoverURL}
                        style={{ width: 55, height: 78, borderRadius: 10 }}
                      />
                    )}
                    <View style={{ flex: 1, gap: 5 }}>
                      <Text style={s.annotation}>A WORLD FOR YOU</Text>
                      <Text
                        style={[s.body, { fontFamily: f.title, fontSize: 14 }]}
                      >
                        {message.sharedMangaTitle}
                      </Text>
                    </View>
                  </MotionPressable>
                )}
                {message.sharedPostId && (
                  <MotionPressable
                    accessibilityLabel="Open shared post"
                    onPress={() =>
                      router.push({
                        pathname: '/moment/[id]',
                        params: { id: message.sharedPostId! },
                      })
                    }
                    style={[s.quote, { width: 220 }]}
                  >
                    <Text
                      style={{
                        fontFamily: f.semibold,
                        color: c.gold,
                        fontSize: 11,
                      }}
                    >
                      {message.sharedPostAuthorName}
                    </Text>
                    <Text style={s.body} numberOfLines={3}>
                      {message.sharedPostPreviewText ||
                        'A moment worth sharing'}
                    </Text>
                    <Text style={s.annotation}>Open moment ↗</Text>
                  </MotionPressable>
                )}
                {message.gift ? (
                  <GiftCard gift={message.gift} note={message.text} />
                ) : emojis.length ? (
                  <AnimatedEmoji text={message.text} visible={visible} />
                ) : message.text ? (
                  <Text
                    selectable
                    style={[s.body, { fontSize: preferences.chatTextSize, lineHeight: preferences.chatTextSize * 1.5, marginTop: message.mediaType ? 9 : 0 }]}
                  >
                    {message.text}
                  </Text>
                ) : null}
              </>
            )}
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'flex-end',
                alignItems: 'center',
                gap: 4,
                marginTop: 6,
              }}
            >
              {message.isKept && (
                <Ionicons name="bookmark" color={c.gold} size={9} />
              )}
              {message.isEdited && <Text style={s.annotation}>edited</Text>}
              <Text style={s.annotation}>
                {new Date(message.createdAt).toLocaleTimeString([], {
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </Text>
              {own && (
                <Ionicons
                  name={
                    message.seenBy?.some((person) => person.uid !== uid)
                      ? 'checkmark-done'
                      : 'checkmark'
                  }
                  size={14}
                  color={
                    message.seenBy?.some((person) => person.uid !== uid)
                      ? '#80c4f5'
                      : c.dim
                  }
                />
              )}
            </View>
            </BubbleSurface>
          </Pressable>
          {!deleted && !!message.reactions?.length && (
            <View
              style={{
                flexDirection: 'row',
                gap: 5,
                flexWrap: 'wrap',
                paddingHorizontal: 5,
                marginTop: 4,
              }}
            >
              {message.reactions.map((reaction) => (
                <MotionPressable
                  key={reaction.emoji}
                  accessibilityLabel={`${reaction.emoji} ${reaction.uids.length} reactions`}
                  onPress={() => onReaction(message, reaction.emoji)}
                  style={{
                    flexDirection: 'row',
                    gap: 5,
                    paddingHorizontal: 9,
                    paddingVertical: 6,
                    borderRadius: 16,
                    backgroundColor: reaction.uids.includes(uid)
                      ? appColors.gold + '30'
                      : appColors.raised,
                    borderWidth: 1,
                    borderColor: reaction.uids.includes(uid)
                      ? appColors.gold
                      : appColors.border,
                  }}
                >
                  <Text style={{ fontSize: 14 }}>{reaction.emoji}</Text>
                  <Text style={{ color: appColors.muted, fontSize: 11 }}>
                    {reaction.uids.length}
                  </Text>
                </MotionPressable>
              ))}
            </View>
          )}
        </View>
      </Animated.View>
    </GestureDetector>
  );
});
const createS = (c: Colors) => StyleSheet.create({
  bubble: {
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingVertical: 11,
    minWidth: 90,
  },
  body: { color: c.text, fontFamily: f.body, fontSize: 14, lineHeight: 23 },
  annotation: {
    color: c.muted,
    fontFamily: f.body,
    fontSize: 9,
    lineHeight: 15,
  },
  quote: {
    borderLeftWidth: 3,
    borderColor: c.gold,
    backgroundColor: '#0003',
    padding: 10,
    borderRadius: 8,
    marginBottom: 10,
  },
  system: {
    color: c.dim,
    fontFamily: f.body,
    fontSize: 10,
    textAlign: 'center',
    padding: 16,
  },
  private: {
    minWidth: 210,
    flexDirection: 'row',
    gap: 14,
    padding: 15,
    alignItems: 'center',
    backgroundColor: '#0003',
    borderRadius: 14,
  },
  shared: { flexDirection: 'row', gap: 12, alignItems: 'center', width: 220 },
});
