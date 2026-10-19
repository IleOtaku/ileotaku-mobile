import { useClock } from '@/hooks/useClock';
import { useEffect, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { uploadMessageAttachment } from '@/lib/messageMedia';
import { hasPlatinum } from '@/lib/accountPreferences';
import { Alert, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useSession } from '@/providers/Session';
import {
  clearConversationForUser,
  clearConversationWallpaper,
  setConversationWallpaperBlur,
  addUploadedWallpaper,
  setConversationBubbleStyle,
  leaveGroup,
  makeGroupAdmin,
  muteConversation,
  removeMemberFromGroup,
  setConversationBubbleColor,
  setConversationWallpaper,
  setDisappearingMessages,
  setNickname,
  setUserDmPreference,
  unmuteConversation,
  updateGroupInfo,
} from '@/lib/messages';
import { blockCreator } from '@/lib/social';
import { conversationTitle } from '@/lib/messagePresentation';
import { readableError } from '@/lib/policy';
import { colors as c } from '@/lib/theme';
import type { Conversation } from '@/shared/webTypes';
import { NativeSheet } from '../NativeSheet';
import { Avatar } from '../Avatar';
import { Button, Field, Label, type } from '../ui';
export function ThreadSettings({
  conversation: chat,
  close,
}: {
  conversation: Conversation;
  close: () => void;
}) {
  const { user, profile } = useSession(),
    [busy, setBusy] = useState(false),
    [nickname, setNicknameText] = useState(''),
    [name, setName] = useState(chat.name ?? '');
  const now = useClock();
  const upload = useRef<AbortController | null>(null);
  useEffect(() => () => upload.current?.abort(), []);
  if (!user) return null;
  const uid = user.uid,
    other = chat.participants.find((id) => id !== uid),
    admin = chat.type === 'group' && chat.adminUids?.includes(uid),
    mute = chat.mutedBy?.[uid], muted = !!mute && (mute.until === 'forever' || Date.parse(mute.until) > now);
  async function act(operation: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try {
      await operation();
    } catch (e) {
      Alert.alert('Couldn’t update conversation', readableError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <NativeSheet title={conversationTitle(chat, uid)} close={close}>
      <Button secondary title="Shared media, voice notes, files & kept messages" onPress={() => { close(); router.push(`/chat-media/${chat.id}`); }} />
      <Label>MAKE THIS SPACE YOURS</Label>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={[type.body, { flex: 1 }]}>Send read receipts</Text>
        <Switch
          accessibilityLabel="Send read receipts"
          value={profile?.dmPreferences?.sendReadReceipts !== false}
          onValueChange={(value) => {
            void act(() => setUserDmPreference(uid, 'sendReadReceipts', value));
          }}
          trackColor={{ true: c.gold }}
        />
      </View>
      <Button
        secondary
        title={
          muted ? 'Unmute conversation' : 'Mute conversation'
        }
        disabled={busy}
        onPress={() => {
          if (muted) void act(() => unmuteConversation(chat.id, uid));
          else Alert.alert('Mute for how long?', 'Messages stay in your inbox.', [
            { text: 'One hour', onPress: () => { void act(() => muteConversation(chat.id, uid, 3600000)); } },
            { text: 'Eight hours', onPress: () => { void act(() => muteConversation(chat.id, uid, 8 * 3600000)); } },
            { text: 'Until I turn it on', onPress: () => { void act(() => muteConversation(chat.id, uid, null)); } },
          ]);
        }}
      />
      <Label>DISAPPEARING MESSAGES</Label>
      <Text style={type.small}>
        The timer applies to new messages. A kept message stays in the
        conversation.
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[
          { text: 'Off', value: 0 },
          { text: '1 hour', value: 3600000 },
          { text: '24 hours', value: 86400000 },
          { text: '7 days', value: 604800000 },
        ].map((option) => (
          <Button
            key={option.value}
            secondary
            title={`${(chat.disappearingMessages?.enabled ? chat.disappearingMessages.duration : 0) === option.value ? '✓ ' : ''}${option.text}`}
            disabled={busy}
            onPress={() => {
              void act(() =>
                setDisappearingMessages(
                  chat.id,
                  option.value !== 0,
                  (option.value || 86400000) as 3600000 | 86400000 | 604800000,
                ),
              );
            }}
          />
        ))}
      </View>
      {other && chat.type !== 'group' && (
        <>
          <Field
            label="Private nickname"
            value={nickname}
            onChangeText={setNicknameText}
            placeholder={
              chat.nicknames?.[uid]?.[other] || 'Only you see this name'
            }
            maxLength={40}
          />
          <Button
            secondary
            title="Save nickname"
            disabled={!nickname.trim() || busy}
            onPress={() => {
              void act(() => setNickname(chat.id, uid, other, nickname.trim()));
            }}
          />
          <Button
            secondary
            title="View profile"
            onPress={() => {
              close();
              router.push({
                pathname: '/creator/[uid]',
                params: { uid: other },
              });
            }}
          />
        </>
      )}
      {hasPlatinum(profile) && (
        <>
          <Label>YOUR CONVERSATION PALETTE</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[{ label: 'Soft', id: 1 }, { label: 'Pill', id: 2 }, { label: 'Square', id: 3 }, { label: 'Ticket', id: 4 }].map(shape => <Button key={shape.id} secondary title={`${chat.participantBubbleStyles?.[uid] === shape.id ? '✓ ' : ''}${shape.label}`} disabled={busy} onPress={() => { void act(() => setConversationBubbleStyle(chat.id, uid, shape.id)); }} />)}</View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
            {[
              { label: 'Honey', color: '#40331d' },
              { label: 'Indigo', color: '#292448' },
              { label: 'Forest', color: '#1d3b32' },
              { label: 'Rose', color: '#442a35' },
            ].map((option) => (
              <Button
                key={option.color}
                secondary
                title={option.label}
                disabled={busy}
                style={{ backgroundColor: option.color }}
                onPress={() => {
                  void act(() =>
                    setConversationBubbleColor(chat.id, uid, option.color),
                  );
                }}
              />
            ))}
          </View>
          <Button
            secondary
            title="Midnight wallpaper"
            disabled={busy}
            onPress={() => {
              void act(() =>
                setConversationWallpaper(chat.id, {
                  wallpaperType: 'color',
                  wallpaperUrl: '#111225',
                  wallpaperBlur: false,
                  setBy: uid,
                }),
              );
            }}
          />
          <Button
            secondary
            title="Warm wallpaper"
            disabled={busy}
            onPress={() => {
              void act(() =>
                setConversationWallpaper(chat.id, {
                  wallpaperType: 'color',
                  wallpaperUrl: '#1c140c',
                  wallpaperBlur: false,
                  setBy: uid,
                }),
              );
            }}
          />
        </>
      )}
      {hasPlatinum(profile) && <>
        <Label>WALLPAPER</Label><Text style={type.small}>Everyone in this conversation sees its wallpaper.</Text>
        <Button secondary title="Choose a photo wallpaper" disabled={busy} onPress={() => { void act(async () => {
          const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85, allowsEditing: true });
          const asset = picked.assets?.[0]; if (picked.canceled || !asset) return;
          const controller = new AbortController(); upload.current = controller;
          try {
            const media = await uploadMessageAttachment(uid, chat.id, { kind: 'image', uri: asset.uri, name: asset.fileName || 'wallpaper.jpg', mimeType: asset.mimeType || 'image/jpeg' }, false, controller.signal, () => {});
            if (!media.mediaUrl) throw Error('The wallpaper upload was not confirmed.');
            await setConversationWallpaper(chat.id, { wallpaperType: 'image', wallpaperUrl: media.mediaUrl, wallpaperBlur: false, setBy: uid });
            await addUploadedWallpaper(uid, media.mediaUrl);
          } finally { upload.current = null; }
        }); }} />
        <Button secondary title="Twilight gradient" disabled={busy} onPress={() => { void act(() => setConversationWallpaper(chat.id, { wallpaperType: 'gradient', wallpaperUrl: 'linear-gradient(135deg, #111225, #39244a)', wallpaperBlur: false, setBy: uid })); }} />
        {chat.wallpaperType === 'image' && <Button secondary title={chat.wallpaperBlur ? 'Sharpen wallpaper' : 'Blur wallpaper'} disabled={busy} onPress={() => { void act(() => setConversationWallpaperBlur(chat.id, !chat.wallpaperBlur)); }} />}
        {chat.wallpaperUrl && <Button secondary title="Reset conversation wallpaper" disabled={busy} onPress={() => { void act(() => clearConversationWallpaper(chat.id)); }} />}
      </>}
      {chat.type === 'group' && (
        <>
          <Label>YOUR CIRCLE · {chat.participants.length} PEOPLE</Label>
          {admin && (
            <>
              <Field
                label="Circle name"
                value={name}
                onChangeText={setName}
                maxLength={80}
              />
              <Button
                secondary
                title="Update circle"
                disabled={!name.trim() || busy}
                onPress={() => {
                  void act(() =>
                    updateGroupInfo(chat.id, uid, { name: name.trim() }),
                  );
                }}
              />
            </>
          )}
          {chat.inviteCode && (
            <Button
              secondary
              title="Copy invitation"
              onPress={() => {
                void Clipboard.setStringAsync(
                  `https://ileotaku.com/invite/${encodeURIComponent(chat.inviteCode!)}`,
                ).then(() => Alert.alert('Invitation copied'));
              }}
            />
          )}
          {chat.participants.map((member) => (
            <View key={member} style={{ gap: 8, paddingVertical: 8 }}>
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
              >
                <Avatar
                  uri={chat.participantPhotos?.[member]}
                  name={chat.participantNames?.[member] || 'Reader'}
                  size={36}
                />
                <Text style={[type.body, { flex: 1 }]}>
                  {chat.participantNames?.[member]}
                  {chat.creatorUid === member
                    ? ' · Founder'
                    : chat.adminUids?.includes(member)
                      ? ' · Admin'
                      : ''}
                </Text>
              </View>
              {admin && member !== uid && member !== chat.creatorUid && (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {!chat.adminUids?.includes(member) && (
                    <Button
                      secondary
                      title="Make admin"
                      disabled={busy}
                      onPress={() => {
                        void act(() => makeGroupAdmin(chat.id, uid, member));
                      }}
                    />
                  )}
                  <Button
                    secondary
                    title="Remove"
                    disabled={busy}
                    onPress={() =>
                      Alert.alert(
                        'Remove from circle?',
                        'They will lose access to this conversation.',
                        [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Remove',
                            style: 'destructive',
                            onPress: () => {
                              void act(() =>
                                removeMemberFromGroup(chat.id, uid, member),
                              );
                            },
                          },
                        ],
                      )
                    }
                  />
                </View>
              )}
            </View>
          ))}
          <Button
            secondary
            title="Leave circle"
            disabled={busy}
            onPress={() =>
              Alert.alert(
                'Leave this circle?',
                'You can return with a new invitation.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Leave',
                    style: 'destructive',
                    onPress: () => {
                      void act(async () => {
                        await leaveGroup(chat.id, uid);
                        close();
                        router.replace('/messages');
                      });
                    },
                  },
                ],
              )
            }
          />
        </>
      )}
      <Button
        secondary
        title="Clear my conversation history"
        disabled={busy}
        onPress={() =>
          Alert.alert(
            'Clear your history?',
            'This removes messages from your view. Other people keep their copies.',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Clear',
                style: 'destructive',
                onPress: () => {
                  void act(() => clearConversationForUser(chat.id, uid));
                },
              },
            ],
          )
        }
      />
      {other && chat.type !== 'group' && (
        <Button
          secondary
          title="Block this account"
          disabled={busy}
          onPress={() =>
            Alert.alert(
              'Block account?',
              'You won’t be able to message each other.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Block',
                  style: 'destructive',
                  onPress: () => {
                    void act(async () => {
                      await blockCreator(uid, other);
                      close();
                      router.replace('/messages');
                    });
                  },
                },
              ],
            )
          }
        />
      )}
    </NativeSheet>
  );
}
