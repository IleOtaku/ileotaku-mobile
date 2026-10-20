import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { creatorCanPublish } from '@/lib/creatorStudio';
import { animationEpisodes, myAnimations } from '@/lib/animation';
import { safeMediaUrl } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import { EpisodeUpload } from '@/components/animation/AnimationForms';
import { AnimationStatusPill } from '@/components/animation/AnimationCard';
import { AnimationPlayer } from '@/components/animation/AnimationPlayer';
import { NativeSheet } from '@/components/NativeSheet';
import { Reveal } from '@/components/Motion';
import { Busy, Button, Label, Notice, type } from '@/components/ui';

export default function AnimationEdit() {
  const c = useColors();

  const { id } = useLocalSearchParams<{ id: string }>(),
    { user, profile } = useSession(),
    allowed = creatorCanPublish(profile);
  const load = useLoad(async (signal) => {
    if (!user || !allowed) return null;
    const series = (await myAnimations(user.uid, signal)).find(
      (item) => item.id === id,
    );
    if (!series) throw Error('This animation is unavailable for your account.');
    return { series, episodes: await animationEpisodes(id, user.uid, signal) };
  }, `${user?.uid}:${id}:${allowed}`);
  const scope = `${user?.uid}:${id}`;
  const [upload, setUpload] = useState(false),
    [preview, setPreview] = useState<{ scope: string; id: string } | null>(
      null,
    );
  if (!user || !allowed)
    return (
      <Notice
        title="Creator access required."
        action="Your profile"
        onAction={() => router.push('/(tabs)/profile')}
      />
    );
  if (load.loading && !load.data) return <Busy />;
  if (!load.data)
    return (
      <Notice
        title="This project couldn’t load."
        detail={load.error}
        action="Try again"
        onAction={() => {
          void load.reload();
        }}
      />
    );
  const { series, episodes } = load.data,
    nextNumber =
      Math.max(0, ...episodes.map((episode) => episode.episodeNumber)) + 1;
  const previewEpisode =
    preview?.scope === scope
      ? episodes.find((episode) => episode.id === preview.id)
      : undefined;
  return (
    <ScrollView
      contentContainerStyle={{ padding: 24, paddingBottom: 60, gap: 23 }}
    >
      <Reveal>
        <Label>YOUR ANIMATION PROJECT</Label>
        <Text style={[type.title, { marginTop: 9 }]}>{series.title}</Text>
        <View style={{ marginTop: 15 }}>
          <AnimationStatusPill status={series.status} />
        </View>
        <Text style={[type.body, { marginTop: 15 }]}>{series.synopsis}</Text>
      </Reveal>
      {series.reviewNote && (
        <View
          style={{
            padding: 20,
            backgroundColor: c.surface,
            borderRadius: 20,
            gap: 7,
          }}
        >
          <Label>FROM THE TEAM</Label>
          <Text style={type.body}>{series.reviewNote}</Text>
        </View>
      )}
      {series.source === 'creator' && series.status !== 'removed' && (
        <Button title="Add an episode" onPress={() => setUpload(true)} />
      )}
      {series.status === 'approved' && (
        <Button
          secondary
          title="View public animation"
          onPress={() =>
            router.push({ pathname: '/animation/[id]', params: { id } })
          }
        />
      )}
      <View style={{ gap: 15 }}>
        <Text style={type.heading}>Your episodes · {episodes.length}</Text>
        {episodes.length === 0 && (
          <Text style={type.body}>
            Your first episode starts here. You can submit it while the series
            is in review.
          </Text>
        )}
        {episodes.map((episode) => (
          <View
            key={episode.id}
            style={{
              gap: 12,
              backgroundColor: c.surface,
              borderRadius: 22,
              padding: 20,
              borderWidth: 1,
              borderColor: c.border,
            }}
          >
            <Text style={type.heading}>
              {episode.episodeNumber}. {episode.title}
            </Text>
            <AnimationStatusPill status={episode.status} />
            {episode.reviewNote && (
              <Text style={type.small}>Team note: {episode.reviewNote}</Text>
            )}
            {safeMediaUrl(episode.videoUrl) && (
              <Button
                secondary
                title="Preview your episode"
                onPress={() => setPreview({ scope, id: episode.id })}
              />
            )}
          </View>
        ))}
      </View>
      {load.error && (
        <Text accessibilityRole="alert" style={{ color: c.danger }}>
          {load.error}
        </Text>
      )}
      {upload && (
        <EpisodeUpload
          key={`${user.uid}:${id}`}
          uid={user.uid}
          series={series}
          nextNumber={nextNumber}
          close={() => setUpload(false)}
          done={() => {
            setUpload(false);
            void load.reload();
          }}
        />
      )}
      {previewEpisode && (
        <NativeSheet
          title={previewEpisode.title}
          close={() => setPreview(null)}
        >
          <AnimationPlayer
            key={`${scope}:${previewEpisode.id}`}
            url={safeMediaUrl(previewEpisode.videoUrl)!}
          />
        </NativeSheet>
      )}
    </ScrollView>
  );
}
