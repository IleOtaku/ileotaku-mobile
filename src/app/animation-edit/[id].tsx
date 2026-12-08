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
import { MotionPressable, Reveal } from '@/components/Motion';
import { Busy, Button, Label, Notice, type } from '@/components/ui';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Share } from 'react-native';
import { projectStats, runtimeLabel } from '@/lib/animationChecks';
import { clock } from '@/lib/studio';
import { fonts as f } from '@/lib/theme';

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
    stats = projectStats(episodes),
    nextNumber = stats.next;
  const previewEpisode =
    preview?.scope === scope
      ? episodes.find((episode) => episode.id === preview.id)
      : undefined;
  return (
    <ScrollView
      contentContainerStyle={{ padding: 24, paddingBottom: 60, gap: 23 }}
    >
      <Reveal>
        <View style={{ borderRadius: 26, overflow: 'hidden', borderWidth: 1, borderColor: c.border }}>
          {series.posterUrl ? <Image source={safeMediaUrl(series.posterUrl)} contentFit="cover" style={{ position: 'absolute', inset: 0 }} blurRadius={2} /> : null}
          <LinearGradient colors={['#0008', '#000c', c.surface]} style={{ padding: 22, gap: 12 }}>
            <Label>YOUR ANIMATION PROJECT</Label>
            <Text style={[type.title, { fontSize: 28, lineHeight: 34 }]}>{series.title}</Text>
            <AnimationStatusPill status={series.status} />
            <Text style={type.body} numberOfLines={4}>{series.synopsis}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <StatTile label="Live" value={String(stats.live)} tone={c.green} />
              <StatTile label="In review" value={String(stats.waiting)} tone={c.goldLight} />
              <StatTile label="Needs changes" value={String(stats.changes)} tone={stats.changes ? c.danger : c.muted} />
              <StatTile label="Runtime" value={runtimeLabel(stats.runtime)} tone={c.text} />
            </View>
          </LinearGradient>
        </View>
      </Reveal>
      {stats.gaps.length ? (
        <Text style={[type.small, { color: c.goldLight }]}>Missing episode number{stats.gaps.length === 1 ? '' : 's'} {stats.gaps.join(', ')}. Viewers watch in number order.</Text>
      ) : null}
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
        <Button title={`Add episode ${nextNumber}`} onPress={() => setUpload(true)} />
      )}
      {series.status === 'approved' && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Button secondary title="View public page" onPress={() => router.push({ pathname: '/animation/[id]', params: { id } })} /></View>
          <View style={{ flex: 1 }}><Button secondary title="Share" onPress={() => { void Share.share({ message: `${series.title} on IleOtaku\nhttps://ileotaku.com/animation/${id}` }); }} /></View>
        </View>
      )}
      <View style={{ gap: 15 }}>
        <Text style={type.heading}>Your episodes · {episodes.length}</Text>
        {episodes.length === 0 && (
          <Text style={type.body}>
            Your first episode starts here. You can submit it while the series
            is in review.
          </Text>
        )}
        {episodes.map((episode) => {
          const poster = safeMediaUrl(episode.posterUrl), playable = safeMediaUrl(episode.videoUrl);
          return (
            <MotionPressable key={episode.id} accessibilityRole="button" accessibilityLabel={`Episode ${episode.episodeNumber}, ${episode.title}`} disabled={!playable} onPress={() => setPreview({ scope, id: episode.id })}
              style={{ flexDirection: 'row', gap: 14, backgroundColor: c.surface, borderRadius: 20, padding: 12, borderWidth: 1, borderColor: episode.status === 'rejected' ? c.danger + '66' : c.border }}>
              <View style={{ width: 128, aspectRatio: 16 / 9, borderRadius: 12, overflow: 'hidden', backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}>
                {poster ? <Image source={poster} contentFit="cover" style={{ position: 'absolute', inset: 0 }} /> : <Ionicons name="film-outline" size={24} color={c.dim} />}
                {playable ? <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#000a', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="play" size={15} color="#fff" /></View> : null}
                {episode.durationSeconds ? <Text style={{ position: 'absolute', right: 5, bottom: 5, color: '#fff', fontSize: 10, fontFamily: f.semibold, backgroundColor: '#000b', paddingHorizontal: 5, borderRadius: 4 }}>{clock(episode.durationSeconds).replace(/\.\d$/, '')}</Text> : null}
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={{ color: c.text, fontFamily: f.title, fontSize: 14 }} numberOfLines={2}>{episode.episodeNumber}. {episode.title}</Text>
                <AnimationStatusPill status={episode.status} />
                {episode.reviewNote ? <Text style={[type.small, { color: episode.status === 'rejected' ? c.danger : c.muted }]} numberOfLines={3}>Team note: {episode.reviewNote}</Text> : null}
              </View>
            </MotionPressable>
          );
        })}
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

function StatTile({ label, value, tone }: { label: string; value: string; tone: string }) {
  const c = useColors();
  return <View style={{ flex: 1, padding: 10, borderRadius: 14, backgroundColor: '#0006', borderWidth: 1, borderColor: c.border }}>
    <Text numberOfLines={1} style={{ color: c.dim, fontFamily: f.body, fontSize: 9 }}>{label}</Text>
    <Text numberOfLines={1} style={{ color: tone, fontFamily: f.title, fontSize: 15, marginTop: 2 }}>{value}</Text>
  </View>;
}
