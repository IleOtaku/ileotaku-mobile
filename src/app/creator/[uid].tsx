import { api } from '@/lib/api';
import { hasPlatinum } from '@/lib/accountPreferences';
import { ReportContent } from '@/components/ReportContent';
import { startConversation } from '@/lib/messages';
import { VerificationBadge } from '@/components/VerificationBadge';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import Animated, { interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { blockCreator, creatorProfile, followCreator } from '@/lib/social';
import { Button, Busy, Label, Notice, type, WorkCard } from '@/components/ui';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { Avatar } from '@/components/Avatar';
import { MotionPressable, Reveal } from '@/components/Motion';
import { useColors, fonts as f } from '@/lib/theme';
import { readableError, safeMediaUrl } from '@/lib/policy';
import { publicCollections } from '@/lib/collections';
import { publishedByCreator } from '@/lib/data';
import { useExperience } from '@/providers/Experience';
import { useFlair } from '@/lib/flair';
import { canReceiveGifts, subscribeGiftStats, topSupporters, type GiftStats, type GiftSupporter } from '@/lib/gifts';
import { FlairName } from '@/components/flair/FlairName';
import { MembershipBadge } from '@/components/flair/MembershipBadge';
import { Entrance, entrancePlayed, markEntrancePlayed } from '@/components/flair/Entrance';
import { ProfilePosts } from '@/components/discovery/ProfilePosts';
import { SeriesShelf } from '@/components/ContinueWatching';
import { NowPlayingCard } from '@/components/NowPlaying';
import { GiftSheet } from '@/components/gifts/GiftSheet';
import { GIFTS, gifterLevel } from '@/shared/gifts';

const PODIUM = ['#ffd76a', '#c9d6e8', '#e0a070'];

export default function Creator() {
  const c = useColors();
  const { uid } = useLocalSearchParams<{ uid: string }>(), { user, profile } = useSession(), { haptic, reducedMotion } = useExperience();
  const [busy, setBusy] = useState(false), [gifting, setGifting] = useState(false), [entrance, setEntrance] = useState(false), [, setPlayedTick] = useState(0);
  const [stats, setStats] = useState<GiftStats | null>(null), [supporters, setSupporters] = useState<GiftSupporter[]>([]);
  const load = useLoad(async () => { const result = await creatorProfile(uid, user?.uid); const [works, collections] = result.profile ? await Promise.all([publishedByCreator(uid, profile?.isAdult), publicCollections(uid).catch(() => [])]) : [[], []]; return { ...result, works, collections }; }, `${uid}:${user?.uid ?? 'guest'}:${profile?.following?.includes(uid)}:${profile?.isAdult}`);
  const creator = load.data?.profile, following = profile?.following?.includes(uid) ?? false;
  const flair = useFlair(uid);
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(e => { scrollY.set(e.contentOffset.y); });
  const cover = useAnimatedStyle(() => ({ transform: [{ translateY: Math.min(0, scrollY.get()) * 0.5 + Math.max(0, scrollY.get()) * 0.4 }, { scale: interpolate(scrollY.get(), [-200, 0], [1.6, 1], 'clamp') }] }));
  // Their entrance plays by itself once per session, the first time you open their profile.
  const entranceKey = `profile:${uid}`;
  const showEntrance = entrance || (!!creator && !!flair?.entranceOn && !entrancePlayed(entranceKey));
  // Counts a profile visit the way the website does (the owner can turn visits off).
  useEffect(() => { if (user && creator && !load.data?.blocked && user.uid !== uid) void api('/api/profile/visitors', { profileUid: uid }).catch(() => {}); }, [user, uid, creator, load.data?.blocked]);
  useEffect(() => {
    if (!uid || !user) return;
    let alive = true;
    const stop = subscribeGiftStats(uid, value => { if (alive) setStats(value); });
    void topSupporters(uid, 8).then(rows => { if (alive) setSupporters(rows); }).catch(() => {});
    return () => { alive = false; stop(); };
  }, [uid, user]);
  async function follow() {
    if (!user) { router.push('/auth'); return; }
    setBusy(true);
    try { await followCreator(user.uid, uid, following); haptic('success'); } catch (e) { Alert.alert('Couldn’t update this follow', readableError(e)); } finally { setBusy(false); }
  }
  function block() {
    if (!user) return;
    Alert.alert(`Block ${creator?.displayName ?? 'this account'}?`, 'Their posts and comments will be hidden for your account. Manage blocked accounts in app preferences.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Block account', style: 'destructive', onPress: () => { setBusy(true); void blockCreator(user.uid, uid).then(() => { router.replace('/(tabs)/feed'); }).catch(e => Alert.alert('Couldn’t block this account', readableError(e))).finally(() => setBusy(false)); } }]);
  }
  if (load.loading) return <Busy />;
  if (load.error) return <Notice title="This profile couldn’t open." detail={load.error} action="Try again" onAction={load.reload} />;
  if (!creator || load.data?.blocked) return <Notice title="This profile isn’t available." detail="Return to the feed to discover more people." />;
  const self = uid === user?.uid, giftable = !self && canReceiveGifts(creator);
  const coverUrl = safeMediaUrl(creator.coverPhotoURL);
  const accent = flair?.packAura?.ring[0] ?? flair?.accent ?? c.gold;
  const received = Object.entries(stats?.byGift ?? {}).flatMap(([id, count]) => { const gift = GIFTS.find(g => g.id === id); return gift && count > 0 ? [{ gift, count }] : []; }).sort((a, b) => b.gift.coins - a.gift.coins);
  const level = gifterLevel(stats?.sentCoins);
  return <>
    <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: 60 }}>
      <View style={{ height: 190, overflow: 'hidden' }}>
        <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, cover]}>
          {coverUrl ? <Image source={coverUrl} contentFit="cover" style={{ width: '100%', height: '100%' }} transition={reducedMotion ? 0 : 250} /> : <LinearGradient colors={[`${accent}66`, `${accent}18`, c.bg]} style={{ flex: 1 }} />}
        </Animated.View>
        <LinearGradient pointerEvents="none" colors={['transparent', c.bg]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 110 }} />
      </View>
      <View style={{ paddingHorizontal: 24, gap: 24, marginTop: -78 }}>
        <Reveal><View style={{ alignItems: 'center', gap: 12 }}>
          {/* With an aura the ring is the frame; a second border around it would overlap it. */}
          <View style={flair?.auraOn ? { padding: 14 } : { padding: 6, borderWidth: 1, borderColor: accent, borderRadius: 40, backgroundColor: c.bg }}><ProfileAvatar uid={uid} name={creator.displayName} uri={creator.photoURL} size={100} radius={32} /></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, maxWidth: '100%' }}><FlairName uid={uid} style={[type.title, { textAlign: 'center' }]}>{creator.displayName}</FlairName><VerificationBadge user={creator} size={22} /></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{creator.handle && <Text style={type.small}>@{creator.handle}</Text>}<MembershipBadge profile={creator} compact /></View>
          {creator.platinumTagline && hasPlatinum(creator) ? <Text style={{ color: c.goldLight, fontFamily: f.semibold, fontSize: 13, textAlign: 'center' }}>“{creator.platinumTagline}”</Text> : null}
          <Text style={[type.body, { textAlign: 'center' }]}>{creator.bio || 'A fellow explorer of stories and imagination.'}</Text>
          <NowPlayingCard uid={uid} profile={creator} />
          {flair?.entranceOn && <MotionPressable accessibilityLabel="Replay their entrance" onPress={() => setEntrance(true)} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: `${accent}88` }}><Text style={{ color: accent, fontFamily: f.semibold, fontSize: 11 }}>✨ Replay entrance</Text></MotionPressable>}
        </View></Reveal>
        <View style={{ flexDirection: 'row', justifyContent: 'space-around', backgroundColor: c.surface, padding: 20, borderWidth: 1, borderColor: c.border, borderRadius: 22 }}>
          <Stat value={creator.followers?.length ?? 0} label="Followers" onPress={() => router.push({ pathname: '/people/[uid]', params: { uid, kind: 'followers' } })} />
          <Stat value={creator.following?.length ?? 0} label="Following" onPress={() => router.push({ pathname: '/people/[uid]', params: { uid, kind: 'following' } })} />
          {(stats?.receivedCount ?? 0) > 0 && <Stat value={stats?.receivedCount ?? 0} label="Gifts" />}
          {level.level > 0 && <Stat value={`Lv ${level.level}`} label={level.title} />}
        </View>
        {!self ? <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button style={{ flex: 1 }} title={following ? 'Following ✓' : 'Follow'} secondary={following} loading={busy} onPress={() => { void follow(); }} />
            <Button style={{ flex: 1 }} secondary title="Message" disabled={busy} onPress={() => { if (!user) { router.push('/auth'); return; } setBusy(true); void startConversation(user.uid, uid).then(id => router.push({ pathname: '/chat/[id]', params: { id } })).catch(error => Alert.alert('Couldn’t open chat', readableError(error))).finally(() => setBusy(false)); }} />
          </View>
          {giftable && <MotionPressable accessibilityLabel={`Send ${creator.displayName} a gift`} onPress={() => { if (!user) { router.push('/auth'); return; } setGifting(true); }} style={{ borderRadius: 16, overflow: 'hidden' }}>
            <LinearGradient colors={['#b8860b', '#ffd76a', '#b8860b']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ minHeight: 50, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}><Text style={{ fontSize: 18 }}>🎁</Text><Text style={{ fontFamily: f.title, color: '#1a1408', fontSize: 14 }}>Send a gift</Text></LinearGradient>
          </MotionPressable>}
          {user && <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}><Button secondary title="Block account" disabled={busy} onPress={block} /><ReportContent targetType="user" targetId={uid} targetUserId={uid} title="Report account" /></View>}
        </View> : <Button title="Your profile" onPress={() => router.push('/(tabs)/profile')} />}
        {received.length > 0 && <View style={{ gap: 12 }}><Label>GIFTS RECEIVED</Label><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>{received.map(row => <LinearGradient key={row.gift.id} colors={[`${row.gift.colors[0]}aa`, c.surface]} style={{ alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 18, gap: 3 }}><Text style={{ fontSize: 30 }}>{row.gift.emoji}</Text><Text style={{ color: c.text, fontFamily: f.title, fontSize: 13 }}>×{row.count}</Text></LinearGradient>)}</ScrollView></View>}
        {supporters.length > 0 && <View style={{ gap: 6 }}><Label>TOP SUPPORTERS</Label>{supporters.map((s, i) => <MotionPressable key={s.id} disabled={!s.uid || s.anonymous} accessibilityLabel={s.anonymous ? 'Anonymous supporter' : `${s.displayName}'s profile`} onPress={() => { if (s.uid && !s.anonymous) router.push({ pathname: '/creator/[uid]', params: { uid: s.uid } }); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
          <Text style={{ width: 24, color: PODIUM[i] ?? c.dim, fontFamily: f.title, fontSize: 15 }}>{i + 1}</Text>
          <Avatar name={s.anonymous ? '?' : s.displayName} uri={s.anonymous ? null : s.photoURL} size={36} />
          <View style={{ flex: 1 }}>{s.anonymous || !s.uid ? <Text style={{ color: c.text, fontFamily: f.semibold }}>Anonymous</Text> : <FlairName uid={s.uid} style={{ color: c.text, fontFamily: f.semibold, fontSize: 14 }}>{s.displayName}</FlairName>}{s.gifterLevel > 0 && <Text style={type.small}>Gifter level {s.gifterLevel}</Text>}</View>
          <Text style={{ color: c.goldLight, fontFamily: f.title, fontSize: 13 }}>🪙 {s.coins.toLocaleString()}</Text>
        </MotionPressable>)}</View>}
        {(load.data?.works.length ?? 0) > 0 && <View style={{ gap: 16 }}><Text style={type.heading}>Worlds they created</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16 }}>{load.data?.works.map(work => <WorkCard key={work.id} work={work} width={145} />)}</ScrollView></View>}
        {!!load.data?.collections.length && <View style={{ gap: 12 }}><Text style={type.heading}>Their public shelves</Text>{load.data.collections.map(shelf => <MotionPressable key={shelf.id} accessibilityLabel={`Open ${shelf.name}`} onPress={() => router.push({ pathname: '/reading-list/[id]', params: { id: shelf.id } })} style={{ padding: 18, borderRadius: 18, backgroundColor: c.surface, gap: 6 }}><Text style={type.heading}>{shelf.name}</Text><Text style={type.small}>{shelf.workIds.length} titles{shelf.description ? ` · ${shelf.description}` : ''}</Text></MotionPressable>)}</View>}
        <SeriesShelf uid={uid} />
        <ProfilePosts uid={uid} pinned={creator.pinnedPosts} />
        <Text style={[type.small, { textAlign: 'center' }]}>Follow a creator, then visit Following in your feed.</Text>
      </View>
    </Animated.ScrollView>
    {gifting && <GiftSheet recipient={{ uid, name: creator.displayName }} context={{ type: 'profile' }} close={() => setGifting(false)} />}
    {showEntrance && flair && <Entrance flair={flair} name={creator.displayName} photoURL={creator.photoURL} onDone={() => { markEntrancePlayed(entranceKey); setEntrance(false); setPlayedTick(n => n + 1); }} />}
  </>;
}

function Stat({ value, label, onPress }: { value: number | string; label: string; onPress?: () => void }) {
  const body = <><Text style={type.heading}>{typeof value === 'number' ? value.toLocaleString() : value}</Text><Text style={type.small}>{label}</Text></>;
  return onPress ? <MotionPressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} onPress={onPress} style={{ alignItems: 'center', gap: 5, minHeight: 44 }}>{body}</MotionPressable> : <View style={{ alignItems: 'center', gap: 5 }}>{body}</View>;
}
