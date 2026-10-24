import { useOutbox } from '@/providers/Outbox';
import { useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { useSession } from '@/providers/Session';
import { useSocial } from '@/providers/Social';
import { startConversation, type SendDMOptions } from '@/lib/messages';
import { conversationTitle } from '@/lib/messagePresentation';
import { readableError } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import type {
  CreatorPost,
  DMMessage,
  PublishedSeries,
} from '@/shared/webTypes';
import { NativeSheet } from '../NativeSheet';
import { Avatar } from '../Avatar';
import { MotionPressable } from '../Motion';
import { Button, type } from '../ui';
import { NewConversation } from './NewConversation';
export function ShareToChat({
  post,
  work,
  message,
  close,
}: {
  post?: CreatorPost;
  work?: PublishedSeries;
  message?: DMMessage;
  close: () => void;
}) {
  const c = useColors(), outbox = useOutbox();

  const { user } = useSession(),
    social = useSocial(),
    [busy, setBusy] = useState(''),
    [person, setPerson] = useState(false),
    ids = useRef(new Map<string, string>());
  async function share(id: string) {
    if (!user || busy) return;
    setBusy(id);
    try {
      if (
        message?.viewSettings ||
        message?.privateMedia?.length ||
        message?.isDeleted
      )
        throw Error('Protected messages cannot be forwarded.');
      let options: SendDMOptions = {};
      if (post)
        options = {
          mediaType: 'post',
          sharedPostId: post.id,
          sharedPostAuthorName: post.displayName,
          sharedPostPreviewText: post.content.slice(0, 300),
          ...(post.videoCoverUrl || post.attachments[0]
            ? { sharedPostMediaUrl: post.videoCoverUrl || post.attachments[0] }
            : {}),
        };
      if (work)
        options = {
          mediaType: 'manga',
          sharedMangaId: work.id,
          sharedMangaTitle: work.title,
          sharedMangaCoverURL: work.coverImage,
        };
      if (message) {
        const {
          mediaType,
          mediaUrl,
          mediaUrls,
          mediaDuration,
          mediaFileName,
          mediaSize,
          mediaWidth,
          mediaHeight,
          mediaWaveform,
          sharedMangaId,
          sharedMangaTitle,
          sharedMangaCoverURL,
          sharedPostId,
          sharedPostAuthorName,
          sharedPostPreviewText,
          sharedPostMediaUrl,
        } = message;
        options = {
          mediaType,
          mediaUrl,
          mediaUrls,
          mediaDuration,
          mediaFileName,
          mediaSize,
          mediaWidth,
          mediaHeight,
          mediaWaveform,
          sharedMangaId,
          sharedMangaTitle,
          sharedMangaCoverURL,
          sharedPostId,
          sharedPostAuthorName,
          sharedPostPreviewText,
          sharedPostMediaUrl,
          forwardedFrom: {
            originalSenderName:
              message.forwardedFrom?.originalSenderName ||
              social.conversations.find(
                (chat) => chat.id === message.conversationId,
              )?.participantNames?.[message.senderId] ||
              'Reader',
            originalSenderUid:
              message.forwardedFrom?.originalSenderUid || message.senderId,
            forwardCount: (message.forwardedFrom?.forwardCount ?? 0) + 1,
          },
        };
      }
      if (!ids.current.has(id)) ids.current.set(id, randomUUID());
      outbox.enqueue({ id: ids.current.get(id)!, conversationId: id, senderId: user.uid, text: message?.text ?? '', options, createdAt: new Date().toISOString() });
      Alert.alert('Added to conversation', 'Your message is sending. You can check its progress in the chat.');
      close();
    } catch (e) {
      Alert.alert('Couldn’t share this moment', readableError(e));
    } finally {
      setBusy('');
    }
  }
  if (person)
    return (
      <NewConversation
        close={() => setPerson(false)}
        onPick={async (uid) => {
          if (!user) return;
          const id = await startConversation(user.uid, uid);
          setPerson(false);
          await share(id);
        }}
      />
    );
  return (
    <NativeSheet
      title={message ? 'Pass the moment on' : 'Send to your people'}
      close={busy ? () => {} : close}
    >
      <Text style={type.body}>Good things are better when they’re shared.</Text>
      <Button
        secondary
        title="Find someone"
        disabled={!!busy}
        onPress={() => setPerson(true)}
      />
      {social.conversations.map((chat) => {
        const title = conversationTitle(chat, user?.uid ?? ''),
          other = chat.participants.find((uid) => uid !== user?.uid);
        return (
          <MotionPressable
            key={chat.id}
            accessibilityLabel={`Send to ${title}`}
            disabled={!!busy}
            onPress={() => {
              void share(chat.id);
            }}
            style={{
              flexDirection: 'row',
              gap: 13,
              alignItems: 'center',
              paddingVertical: 9,
            }}
          >
            <Avatar
              name={title}
              uri={
                chat.type === 'group'
                  ? chat.photoURL
                  : chat.participantPhotos?.[other ?? '']
              }
              size={45}
            />
            <View style={{ flex: 1 }}>
              <Text style={[type.heading, { fontSize: 15 }]}>{title}</Text>
              <Text style={type.small}>
                {chat.type === 'group' ? 'Circle' : 'Conversation'}
              </Text>
            </View>
            <Text style={{ color: c.gold }}>
              {busy === chat.id ? 'Sending…' : 'Send ↗'}
            </Text>
          </MotionPressable>
        );
      })}
    </NativeSheet>
  );
}
