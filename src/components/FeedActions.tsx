import { useState } from 'react';
import { Alert, Share, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useSession } from '@/providers/Session';
import { blockCreator, followCreator } from '@/lib/social';
import { recordFeedSignal } from '@/lib/feedPreferences';
import { reportEngagement } from '@/lib/feedEngage';
import {
  editFeedPost,
  hideFeedPost,
  removeFeedPost,
  reportFeedPost,
} from '@/lib/feedActions';
import { readableError } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import type { CreatorPost, ReportReason } from '@/shared/webTypes';
import { NativeSheet } from './NativeSheet';
import { ShareToChat } from './messages/ShareToChat';
import { Button, Field, type } from './ui';
export function FeedActions({
  post,
  close,
  shareFirst = false,
  initialPanel,
}: {
  post: CreatorPost;
  close: () => void;
  shareFirst?: boolean;
  initialPanel?: 'menu' | 'share' | 'report' | 'edit';
}) {
  const c = useColors();

  const { user, profile } = useSession(),
    [panel, setPanel] = useState<'menu' | 'share' | 'report' | 'edit'>(
      initialPanel ?? (shareFirst ? 'share' : 'menu'),
    ),
    [reason, setReason] = useState<ReportReason>('spam'),
    [details, setDetails] = useState(''),
    [caption, setCaption] = useState(post.content),
    [busy, setBusy] = useState(false);
  // A completed share teaches the For You model and counts once toward the post's ranking.
  function shared() {
    recordFeedSignal(user?.uid, post, 'share');
    reportEngagement(post.id, 'share');
  }
  async function act(operation: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try {
      await operation();
      close();
    } catch (e) {
      Alert.alert('Couldn’t finish this action', readableError(e));
    } finally {
      setBusy(false);
    }
  }
  if (panel === 'share')
    return user ? (
      <ShareToChat post={post} close={close} />
    ) : (
      <NativeSheet title="Share this moment" close={close}>
        <Button
          title="Sign in to share with your people"
          onPress={() => {
            close();
            router.push('/auth');
          }}
        />
        <Button
          secondary
          title="Share a link"
          onPress={() => {
            void Share.share({
              message: `https://ileotaku.com/feed/${encodeURIComponent(post.id)}`,
            }).then((result) => { if (result.action === Share.sharedAction) shared(); });
          }}
        />
      </NativeSheet>
    );
  return (
    <NativeSheet
      title={
        panel === 'report'
          ? 'Help keep this place good'
          : panel === 'edit'
            ? 'Edit your moment'
            : 'A moment worth more'
      }
      close={busy ? () => {} : close}
    >
      {panel === 'menu' && (
        <>
          <Text style={type.body}>
            More ways to connect with {post.displayName}’s moment.
          </Text>
          <Button
            title="Send to your people"
            onPress={() => setPanel('share')}
          />
          <Button
            secondary
            title="Share outside IleOtaku"
            onPress={() => {
              void Share.share({
                message: `Discover this on IleOtaku: https://ileotaku.com/feed/${encodeURIComponent(post.id)}`,
              }).then((result) => { if (result.action === Share.sharedAction) shared(); }).catch((e) => Alert.alert('Couldn’t share', readableError(e)));
            }}
          />
          <Button
            secondary
            title="Copy link"
            onPress={() => {
              void act(() =>
                Clipboard.setStringAsync(
                  `https://ileotaku.com/feed/${encodeURIComponent(post.id)}`,
                ),
              );
            }}
          />
          {user && user.uid !== post.uid && (
            <>
              <Button
                secondary
                title={
                  profile?.following?.includes(post.uid)
                    ? 'Unfollow creator'
                    : 'Follow creator'
                }
                disabled={busy}
                onPress={() => {
                  if (!profile?.following?.includes(post.uid)) recordFeedSignal(user.uid, post, 'follow');
                  void act(() =>
                    followCreator(
                      user.uid,
                      post.uid,
                      profile?.following?.includes(post.uid) ?? false,
                    ),
                  );
                }}
              />
              <Button
                secondary
                title="Not interested in this moment"
                disabled={busy}
                onPress={() => {
                  recordFeedSignal(user.uid, post, 'notInterested');
                  void act(() => hideFeedPost(user.uid, post.id));
                }}
              />
              <Button
                secondary
                title="Report post"
                onPress={() => setPanel('report')}
              />
              <Button
                secondary
                title="Block account"
                onPress={() =>
                  Alert.alert(
                    `Block ${post.displayName}?`,
                    'Their posts and conversations will no longer be available to you.',
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Block',
                        style: 'destructive',
                        onPress: () => {
                          void act(() => blockCreator(user.uid, post.uid));
                        },
                      },
                    ],
                  )
                }
              />
            </>
          )}
          {user?.uid === post.uid && (
            <Button
              secondary
              title="Edit caption"
              onPress={() => setPanel('edit')}
            />
          )}
          {user && (user.uid === post.uid || profile?.isAdmin) && (
            <Button
              secondary
              title="Delete post"
              onPress={() =>
                Alert.alert(
                  'Delete this moment?',
                  'This removes it from the shared feed.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Delete',
                      style: 'destructive',
                      onPress: () => {
                        void act(() =>
                          removeFeedPost(user.uid, post.id, profile?.isAdmin),
                        );
                      },
                    },
                  ],
                )
              }
            />
          )}
        </>
      )}
      {panel === 'report' && (
        <>
          <Text style={type.body}>
            Tell the moderation team what needs attention.
          </Text>
          <View style={{ gap: 8, flexDirection: 'row', flexWrap: 'wrap' }}>
            {(
              [
                'spam',
                'harassment',
                'inappropriate',
                'copyright',
                'underage',
                'other',
              ] as const
            ).map((value) => (
              <Button
                key={value}
                secondary={reason !== value}
                title={value}
                disabled={busy}
                onPress={() => setReason(value)}
              />
            ))}
          </View>
          <Field
            label="Details for the moderation team"
            value={details}
            onChangeText={setDetails}
            multiline
            maxLength={1500}
            placeholder="What happened?"
          />
          <Button
            title="Send report"
            loading={busy}
            disabled={
              !profile || (reason === 'other' && details.trim().length < 10)
            }
            onPress={() => {
              if (profile)
                void act(async () => {
                  await reportFeedPost(profile, post, reason, details);
                  Alert.alert(
                    'Report received',
                    'The moderation team can now review it.',
                  );
                });
            }}
          />
        </>
      )}
      {panel === 'edit' && (
        <>
          <Field
            label="Your caption"
            value={caption}
            onChangeText={setCaption}
            multiline
            maxLength={500}
          />
          <Text style={{ color: c.dim }}>{caption.length}/500</Text>
          <Button
            title="Save changes"
            disabled={!caption.trim()}
            loading={busy}
            onPress={() => {
              if (user)
                void act(() => editFeedPost(user.uid, post.id, caption));
            }}
          />
        </>
      )}
    </NativeSheet>
  );
}
