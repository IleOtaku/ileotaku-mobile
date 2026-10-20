import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useAppActive } from '@/hooks/useAppActive';
import { api } from '@/lib/api';
import { assertAnimationAccount, createWatchTracker } from '@/lib/animation';
import { useColors } from '@/lib/theme';
import { Button, type } from '../ui';

type Receipt = { uid: string; seriesId: string; episodeId: string };
export function AnimationPlayer({
  url,
  receipt,
  visible = true,
}: {
  url: string;
  receipt?: Receipt;
  visible?: boolean;
}) {
  const c = useColors();

  const focused = useIsFocused(),
    foreground = useAppActive(),
    active = focused && foreground && visible;
  const [error, setError] = useState(false),
    [loading, setLoading] = useState(true),
    [retrying, setRetrying] = useState(false);
  const enabled = useRef(active);
  const tracker = useRef<ReturnType<typeof createWatchTracker> | null>(null);
  const uid = receipt?.uid,
    seriesId = receipt?.seriesId,
    episodeId = receipt?.episodeId;
  const player = useVideoPlayer(url, (instance) => {
    instance.loop = false;
    instance.timeUpdateEventInterval = 0.5;
  });
  useEffect(() => {
    enabled.current = active;
    if (!active) {
      player.pause();
      tracker.current?.progress(player.currentTime, false);
    }
    return () => {
      enabled.current = false;
      player.pause();
    };
  }, [active, player]);
  useEffect(() => {
    const watch =
      uid && seriesId && episodeId
        ? createWatchTracker((action) => {
            assertAnimationAccount(uid);
            return api('/api/animation/watch', { seriesId, episodeId, action });
          })
        : null;
    tracker.current = watch;
    const state = player.addListener('statusChange', (event) => {
      setLoading(event.status === 'loading');
      setError(event.status === 'error');
    });
    const playing = player.addListener('playingChange', (event) => {
      if (event.isPlaying && !enabled.current) {
        player.pause();
        return;
      }
      if (event.isPlaying) void watch?.start();
      else watch?.progress(player.currentTime, false);
    });
    const time = player.addListener('timeUpdate', (event) => {
      const playingNow = enabled.current && player.playing;
      if (playingNow) void watch?.start();
      watch?.progress(event.currentTime, playingNow);
    });
    return () => {
      state.remove();
      playing.remove();
      time.remove();
      watch?.dispose();
    };
  }, [player, uid, seriesId, episodeId]);
  return (
    <View style={{ gap: 10 }}>
      <View
        style={{
          aspectRatio: 16 / 9,
          backgroundColor: '#000',
          borderRadius: 23,
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: c.border,
        }}
      >
        <VideoView
          accessibilityLabel="Episode player"
          player={player}
          style={StyleSheet.absoluteFill}
          nativeControls
          contentFit="contain"
          fullscreenOptions={{ enable: true }}
          allowsPictureInPicture={false}
        />
        {loading && !error && (
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { alignItems: 'center', justifyContent: 'center' },
            ]}
          >
            <ActivityIndicator color={c.gold} />
          </View>
        )}
      </View>
      {error && (
        <>
          <Text style={[type.small, { color: c.danger }]}>
            This episode couldn’t play. Check your connection and try again.
          </Text>
          <Button
            secondary
            title="Reload episode"
            loading={retrying}
            onPress={() => {
              setRetrying(true);
              void player
                .replaceAsync(url)
                .then(() => setError(false))
                .catch(() => setError(true))
                .finally(() => setRetrying(false));
            }}
          />
        </>
      )}
    </View>
  );
}
