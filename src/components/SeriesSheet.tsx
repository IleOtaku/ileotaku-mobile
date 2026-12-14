import { useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { followSeries, NEW_PART_DAYS, partDuration, partLabel, seriesDetail, type SeriesDetail } from '@/lib/shortSeries';
import { readableError } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { NativeSheet } from './NativeSheet';
import { MotionPressable } from './Motion';
import { Busy, Button, type } from './ui';

export const openSeries = (seriesId: string, part?: number | null) => router.push({ pathname: '/series/[id]', params: part ? { id: seriesId, part: String(part) } : { id: seriesId } });

/** Everything about one AI Shorts series (web SeriesSheet): parts in order, what you've watched, resume and follow. */
export function SeriesSheet({ seriesId, currentPart, close }: { seriesId: string; currentPart?: number | null; close: () => void }) {
  const c = useColors(), { user } = useSession();
  const [state, setState] = useState<{ detail?: SeriesDetail; error?: string; openedAt: number }>({ openedAt: 0 }), [following, setFollowing] = useState<boolean | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    void seriesDetail(seriesId).then(detail => { if (alive) setState({ detail, openedAt: Date.now() }); }).catch(e => { if (alive) setState({ error: readableError(e), openedAt: 0 }); });
    return () => { alive = false; };
  }, [seriesId, user?.uid]);
  const { detail, error, openedAt } = state, series = detail?.series;
  const isFollowing = following ?? detail?.viewer.following ?? false;
  const watched = new Set(detail?.viewer.watched ?? []), furthest = watched.size ? Math.max(...watched) : 0, resume = detail?.viewer.resumePart ?? 1, started = watched.size > 0;
  const owner = !!user && series?.ownerUid === user.uid, newCutoff = openedAt - NEW_PART_DAYS * 86_400_000;
  function play(part: number) { close(); openSeries(seriesId, part); }
  async function toggleFollow() {
    if (!user) { Alert.alert('Sign in to follow series'); return; }
    setBusy(true);
    try { setFollowing(await followSeries(seriesId, !isFollowing)); } catch (e) { Alert.alert('Couldn’t update', readableError(e)); } finally { setBusy(false); }
  }
  return <NativeSheet title="Series" close={close}>
    {!detail && !error && <Busy />}
    {!!error && <Text style={type.body}>{error}</Text>}
    {series && detail && <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ width: 72, height: 96, borderRadius: 12, overflow: 'hidden', backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>{series.coverUrl ? <Image source={series.coverUrl} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : <Ionicons name="albums-outline" size={24} color={c.muted} />}</View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text accessibilityRole="header" style={[type.heading, { fontSize: 18 }]}>{series.title}</Text>
          <Text style={type.small}>{series.ownerName} · {detail.parts.length} {detail.parts.length === 1 ? 'part' : 'parts'}{series.followerCount > 0 ? ` · ${series.followerCount} following` : ''}</Text>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            <Text style={{ fontFamily: f.semibold, fontSize: 10, color: series.complete ? '#7fd49b' : c.goldLight, backgroundColor: series.complete ? '#7fd49b22' : '#e0a95a22', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: 'hidden' }}>{series.complete ? 'Complete' : 'Ongoing'}</Text>
            {series.aiGenerated && <Text style={{ fontFamily: f.body, fontSize: 10, color: c.text, backgroundColor: '#ffffff18', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: 'hidden' }}>AI-generated</Text>}
          </View>
        </View>
      </View>
      {!!series.description && <Text style={type.body}>{series.description}</Text>}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {detail.parts.length > 0 && <View style={{ flex: 1 }}><Button title={started ? `Continue · Part ${resume}` : 'Watch from Part 1'} onPress={() => play(started ? resume : 1)} /></View>}
        {!owner && <Button secondary title={isFollowing ? 'Following' : 'Follow'} loading={busy} onPress={() => { void toggleFollow(); }} />}
      </View>
      {started && resume !== 1 && <MotionPressable accessibilityLabel="Start again from Part 1" onPress={() => play(1)} style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' }}><Text style={[type.small, { textDecorationLine: 'underline' }]}>Start again from Part 1</Text></MotionPressable>}
      {detail.parts.map(part => {
        const seen = watched.has(part.part), fresh = !seen && started && part.part > furthest && new Date(part.createdAt).getTime() > newCutoff, current = currentPart === part.part, length = partDuration(part.duration);
        return <MotionPressable key={part.postId} accessibilityLabel={`${partLabel(part.part)}${seen ? ', watched' : ''}${part.paidAccess === 'locked' ? ', paid' : ''}`} onPress={() => play(part.part)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, borderRadius: 14, backgroundColor: current ? '#ffffff12' : 'transparent', borderWidth: current ? 1 : 0, borderColor: c.gold }}>
          <View style={{ width: 48, height: 64, borderRadius: 8, overflow: 'hidden', backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>{part.posterUrl ? <Image source={part.posterUrl} style={{ width: '100%', height: '100%', opacity: seen ? 0.6 : 1 }} contentFit="cover" /> : <Ionicons name="play" size={16} color={c.muted} />}{!!length && <Text style={{ position: 'absolute', bottom: 2, right: 2, fontSize: 9, color: '#fff', backgroundColor: '#000b', paddingHorizontal: 3, borderRadius: 3, overflow: 'hidden' }}>{length}</Text>}</View>
          <View style={{ flex: 1, gap: 3 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Text style={{ fontFamily: f.title, color: c.text, fontSize: 14 }}>{partLabel(part.part)}</Text>{current && <Text style={{ fontFamily: f.body, color: c.gold, fontSize: 10 }}>Watching</Text>}{fresh && <Text style={{ fontFamily: f.semibold, color: '#fff', fontSize: 9, backgroundColor: '#c8643c', paddingHorizontal: 6, borderRadius: 8, overflow: 'hidden' }}>New</Text>}</View>
            {!!part.caption && <Text numberOfLines={2} style={type.small}>{part.caption}</Text>}
          </View>
          {part.paidAccess === 'locked' && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Ionicons name="lock-closed" size={12} color={c.gold} /><Text style={{ fontFamily: f.semibold, color: c.gold, fontSize: 10 }}>{part.paidPrice ?? 0}</Text></View>}
          {seen && <Ionicons name="checkmark" size={16} color="#7fd49b" />}
        </MotionPressable>;
      })}
      {detail.parts.length === 0 && <Text style={[type.body, { textAlign: 'center' }]}>No parts yet.</Text>}
    </View>}
  </NativeSheet>;
}

/** The "Series · Part N" pill on a feed post. */
export function SeriesPill({ seriesId, title, part }: { seriesId: string; title?: string; part?: number }) {
  const c = useColors(), [open, setOpen] = useState(false);
  return <>
    <MotionPressable accessibilityLabel={`${title || 'Series'}${part ? `, ${partLabel(part)}` : ''}. Open series`} onPress={() => setOpen(true)} style={{ alignSelf: 'flex-start', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 16, backgroundColor: '#0009' }}>
      <Ionicons name="albums" size={13} color={c.gold} />
      <Text numberOfLines={1} style={{ flexShrink: 1, color: c.text, fontFamily: f.semibold, fontSize: 12 }}>{title || 'Series'}</Text>
      {!!part && <Text style={{ color: '#ffffffbb', fontFamily: f.body, fontSize: 12 }}>· {partLabel(part)}</Text>}
      <Text style={{ color: '#ffffff99', fontSize: 12 }}>›</Text>
    </MotionPressable>
    {open && <SeriesSheet seriesId={seriesId} currentPart={part} close={() => setOpen(false)} />}
  </>;
}
