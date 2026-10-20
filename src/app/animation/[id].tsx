import { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import {
  animationDetail,
  animationEpisodes,
  reportAnimation,
} from '@/lib/animation';
import { readableError, safeMediaUrl } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import { MotionPressable, Reveal } from '@/components/Motion';
import { NativeSheet } from '@/components/NativeSheet';
import { AnimationPlayer } from '@/components/animation/AnimationPlayer';
import { Busy, Button, Field, Label, Notice, type } from '@/components/ui';

export default function AnimationDetail() {
  const c = useColors();

  const { id } = useLocalSearchParams<{ id: string }>(),
    { user } = useSession();
  const scope = `${user?.uid ?? 'guest'}:${id}`;
  const load = useLoad(async (signal) => {
    const [series, episodes] = await Promise.all([
      animationDetail(id, signal),
      animationEpisodes(id, undefined, signal),
    ]);
    return { series, episodes };
  }, scope);
  const [selected, setSelected] = useState({ scope: '', id: '' }),
    [reporting, setReporting] = useState(false),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  if (load.loading && !load.data) return <Busy />;
  if (!load.data)
    return (
      <Notice
        title="This animation is unavailable."
        detail={load.error}
        action="Try again"
        onAction={() => {
          void load.reload();
        }}
      />
    );
  const { series, episodes } = load.data;
  const episode =
    episodes.find(
      (item) => item.id === (selected.scope === scope ? selected.id : ''),
    ) ?? episodes[0];
  const video = safeMediaUrl(episode?.videoUrl),
    official = safeMediaUrl(episode?.officialUrl);
  const openLink = (url: string) => {
    void openBrowserAsync(url).catch((e) =>
      Alert.alert('Link couldn’t open', readableError(e)),
    );
  };
  async function sendReport() {
    if (!user || busy) return;
    setBusy(true);
    setError('');
    try {
      await reportAnimation(user.uid, id, episode?.id ?? '', reason);
      setReporting(false);
      setReason('');
      Alert.alert('Report sent', 'The team will review your report.');
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <ScrollView
      contentContainerStyle={{ padding: 24, paddingBottom: 60, gap: 24 }}
    >
      <Reveal>
        <Label>
          {series.source === 'official_external'
            ? 'OFFICIAL STREAM'
            : 'THE SCREENING ROOM'}
        </Label>
        <Text style={[type.title, { marginTop: 9 }]}>{series.title}</Text>
        <Text style={[type.small, { marginTop: 7 }]}>
          By {series.creatorName}
        </Text>
      </Reveal>
      {video && episode ? (
        <AnimationPlayer
          key={`${scope}:${episode.id}`}
          url={video}
          visible={!reporting}
          receipt={
            user && series.source === 'creator' && series.authorId !== user.uid
              ? { uid: user.uid, seriesId: id, episodeId: episode.id }
              : undefined
          }
        />
      ) : official ? (
        <View
          style={{
            borderRadius: 25,
            padding: 24,
            gap: 17,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.border,
          }}
        >
          <Ionicons name="play-circle-outline" size={43} color={c.gold} />
          <Text style={type.body}>
            Watch on the creator’s official platform. Availability depends on
            the provider and your region.
          </Text>
          <Button
            title="Open official stream ↗"
            onPress={() => openLink(official)}
          />
        </View>
      ) : (
        <Notice
          title="New episodes are on their way."
          detail="Approved episodes will appear here."
        />
      )}
      {episode && (
        <View style={{ gap: 8 }}>
          <Text style={type.heading}>
            {episode.externalPlaylist || episode.episodeNumber === 0
              ? episode.title
              : `Episode ${episode.episodeNumber} · ${episode.title}`}
          </Text>
          <Text style={type.small}>
            {episode.externalPlaylist ? 'Official playlist' : 'Free to watch'}
          </Text>
        </View>
      )}
      <Text style={type.body}>{series.synopsis}</Text>
      <View style={{ gap: 11 }}>
        <Label>
          {episodes.length} {episodes.length === 1 ? 'EPISODE' : 'EPISODES'}
        </Label>
        {episodes.map((item) => (
          <MotionPressable
            key={item.id}
            accessibilityLabel={`Select ${item.title}`}
            accessibilityState={{ selected: episode?.id === item.id }}
            onPress={() => setSelected({ scope, id: item.id })}
            style={{
              padding: 18,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: item.id === episode?.id ? c.gold : c.border,
              backgroundColor:
                item.id === episode?.id ? c.gold + '0e' : c.surface,
              flexDirection: 'row',
              gap: 13,
              alignItems: 'center',
            }}
          >
            <Ionicons
              name={
                item.id === episode?.id ? 'play-circle' : 'play-circle-outline'
              }
              size={27}
              color={c.gold}
            />
            <Text style={[type.body, { flex: 1, color: c.text }]}>
              {item.episodeNumber > 0 ? `${item.episodeNumber}. ` : ''}
              {item.title}
            </Text>
            {item.durationSeconds > 0 && (
              <Text style={type.small}>
                {Math.ceil(item.durationSeconds / 60)}m
              </Text>
            )}
          </MotionPressable>
        ))}
      </View>
      <View
        style={{
          backgroundColor: c.surface,
          borderRadius: 22,
          padding: 20,
          gap: 12,
        }}
      >
        <Label>THE PEOPLE BEHIND THE WORLD</Label>
        <Text style={type.body}>
          {series.attribution || series.creatorName}
        </Text>
        <Text style={type.small}>
          {series.license ||
            (series.rightsBasis === 'original'
              ? 'Original creator-owned animation'
              : series.rightsBasis)}
        </Text>
        {safeMediaUrl(series.licenseUrl) && (
          <Button
            secondary
            title="License details ↗"
            onPress={() => openLink(safeMediaUrl(series.licenseUrl)!)}
          />
        )}
      </View>
      <Button
        secondary
        title="Report a rights issue"
        onPress={() => {
          if (!user) {
            router.push('/auth');
            return;
          }
          setReporting(true);
        }}
      />
      {reporting && user && (
        <NativeSheet
          title="Report a rights issue"
          close={() => {
            if (!busy) setReporting(false);
          }}
        >
          <Text style={type.body}>
            Identify the work and include a link or details that help the team
            review the issue.
          </Text>
          <Field
            label="Report details"
            multiline
            value={reason}
            maxLength={2500}
            onChangeText={setReason}
            style={{ minHeight: 150, textAlignVertical: 'top' }}
          />
          {error && (
            <Text accessibilityRole="alert" style={{ color: c.danger }}>
              {error}
            </Text>
          )}
          <Button
            title="Send report"
            loading={busy}
            disabled={reason.trim().length < 15}
            onPress={() => {
              void sendReport();
            }}
          />
        </NativeSheet>
      )}
    </ScrollView>
  );
}
