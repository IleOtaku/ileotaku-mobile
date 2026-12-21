import { useState } from 'react';
import { Alert, Pressable, Switch, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useSession } from '@/providers/Session';
import { useExperience } from '@/providers/Experience';
import { recordFeedSignal } from '@/lib/feedPreferences';
import { hideFeedPost } from '@/lib/feedActions';
import { saveSticker } from '@/lib/stickers';
import { activeBoost, boostPost, canDownloadPost, pinPost, postAnalytics, savePostMedia, unpinPost, type BoostLevel } from '@/lib/postTools';
import { BOOST_TIERS } from '@/shared/boostConfig';
import { getFeedModes, setFeedModes, useFeedModes } from '@/lib/feedModes';
import { gifStickerFromVideoUrl, stickerFromImageUrl, stillStickerFromVideoUrl } from '@/shared/postStickers';
import { readableError, safeMediaUrl } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import type { CreatorPost } from '@/shared/webTypes';
import { NativeSheet } from './NativeSheet';
import { type } from './ui';

type IconName = keyof typeof Ionicons.glyphMap;
const SPEEDS = [0.5, 1, 1.5, 2];
const compact = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}K` : `${Math.round(n)}`);

function Row({ icon, title, onPress, danger, right, disabled, busy }: { icon: IconName; title: string; onPress?: () => void; danger?: boolean; right?: React.ReactNode; disabled?: boolean; busy: string }) {
  const c = useColors();
  return <Pressable accessibilityRole={right ? 'switch' : 'button'} accessibilityLabel={title} disabled={disabled || !!busy} onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 50, paddingHorizontal: 6, borderRadius: 14, opacity: disabled ? 0.45 : 1, backgroundColor: pressed ? '#ffffff10' : 'transparent' })}>
    <Ionicons name={icon} size={21} color={danger ? '#f18273' : c.text} />
    <Text style={{ flex: 1, fontFamily: f.semibold, fontSize: 14, color: danger ? '#f18273' : c.text }}>{busy && busy === title ? `${title}…` : title}</Text>
    {right}
  </Pressable>;
}

/** The website's press-and-hold options sheet (TikTokFeedItem), plus the app's own actions. */
export function FeedOptions({ post, close, saved, onSave, speed, onSpeed, onFullscreen, onFloating, currentTime, duration, photoIndex, more }: {
  post: CreatorPost; close: () => void; saved: boolean; onSave: () => void;
  speed: number; onSpeed: (speed: number) => void; onFullscreen?: () => void; onFloating: () => void;
  currentTime: () => number; duration: () => number; photoIndex: number;
  /** Opens the app's existing actions sheet (share, follow, report, block, edit, delete). */
  more: (panel: 'menu' | 'share' | 'report' | 'edit') => void;
}) {
  const c = useColors(), { haptic } = useExperience();
  const { user, profile } = useSession(), modes = useFeedModes();
  const [busy, setBusy] = useState(''), [stats, setStats] = useState(false), [boosting, setBoosting] = useState(false);
  const own = !!user && user.uid === post.uid, video = !!safeMediaUrl(post.videoUrl);
  const pinned = profile?.pinnedPosts?.includes(post.id) ?? false;
  const link = `https://ileotaku.com/feed/${encodeURIComponent(post.id)}`;

  async function run(label: string, work: () => Promise<string | void>) {
    if (busy) return;
    setBusy(label);
    try { const done = await work(); haptic('success'); close(); if (done) Alert.alert(done); }
    catch (e) { Alert.alert('Couldn’t finish that', readableError(e)); }
    finally { setBusy(''); }
  }
  function sticker(animated: boolean) {
    if (!user) { close(); router.push('/auth'); return; }
    const at = currentTime();
    const url = video
      ? (animated ? gifStickerFromVideoUrl(post.videoUrl ?? '', at, duration() || undefined) : stillStickerFromVideoUrl(post.videoUrl ?? '', at))
      : stickerFromImageUrl(post.attachments[photoIndex] ?? post.attachments[0] ?? '');
    if (!url) { Alert.alert('Stickers can’t be made from this post.'); return; }
    void run(animated ? 'gif' : 'sticker', async () => {
      // Cloudinary renders the sticker on first request; make sure it really exists before saving it.
      const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 45000);
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok || !(response.headers.get('content-type') ?? '').startsWith('image/')) throw Error('Couldn’t make that sticker. Try another moment.');
      } finally { clearTimeout(timer); }
      await saveSticker(user.uid, url);
      return 'Saved to your stickers. Use it in comments and messages.';
    });
  }


  if (boosting) {
    const balance = profile?.coins ?? 0, current = activeBoost(post);
    return <NativeSheet title="Boost this post" close={busy ? () => {} : close}>
      <Text style={type.body}>Spend Purchased Coins to lift this post in For You for a while. Your balance: {balance.toLocaleString()} coins.</Text>
      {current && <Text style={type.small}>Already promoted ({BOOST_TIERS[current.level].label}){current.until ? ` until ${new Date(current.until).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}. A new boost replaces it.</Text>}
      {([1, 2, 3] as BoostLevel[]).map(level => {
        const tier = BOOST_TIERS[level], affordable = balance >= tier.cost;
        return <Pressable key={level} accessibilityRole="button" accessibilityLabel={`${tier.label}, ${tier.cost} coins`} disabled={!affordable || !!busy} onPress={() => { void run(tier.label, async () => { await boostPost(post.id, level); return `${tier.label} is on. This post gets ${tier.multiplier}× reach for ${tier.hours} hours.`; }); }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: pressed ? '#ffffff18' : '#ffffff0d', opacity: affordable ? 1 : 0.45 })}>
          <Ionicons name="rocket-outline" size={20} color={c.gold} />
          <View style={{ flex: 1 }}><Text style={{ fontFamily: f.semibold, fontSize: 14, color: c.text }}>{busy === tier.label ? `${tier.label}…` : tier.label}</Text><Text style={type.small}>{tier.multiplier}× reach for {tier.hours} hours</Text></View>
          <Text style={{ fontFamily: f.semibold, fontSize: 14, color: c.gold }}>{tier.cost} coins</Text>
        </Pressable>;
      })}
      {balance < BOOST_TIERS[1].cost && <Pressable accessibilityRole="button" onPress={() => { close(); router.push('/pricing'); }}><Text style={[type.small, { color: c.gold }]}>Get coins</Text></Pressable>}
    </NativeSheet>;
  }

  if (stats) {
    const a = postAnalytics(post);
    const cells: [string, string][] = [
      ['Viewers', compact(a.viewers)], ['Likes', compact(a.likes)], ['Comments', compact(a.comments)], ['Shares', compact(a.shares)],
      ['Reposts', compact(a.reposts)], ['Saves', compact(a.saves)], ['Profile visits', compact(a.profileVisits)], ['Gift coins', compact(a.tips)],
      ['Engagement', `${Math.round(a.engagementRate * 1000) / 10}%`],
      ...(a.avgWatchSeconds !== null ? [['Avg. watch', `${Math.round(a.avgWatchSeconds * 10) / 10}s`] as [string, string]] : []),
      ...(a.completionRate !== null ? [['Watched 80%+', `${Math.round(a.completionRate * 100)}%`] as [string, string]] : []),
    ];
    return <NativeSheet title="Post analytics" close={close}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {cells.map(([label, value]) => <View key={label} style={{ width: '47%', padding: 14, borderRadius: 16, backgroundColor: '#ffffff0d', gap: 4 }}><Text style={{ fontFamily: f.title, fontSize: 22, color: c.text }}>{value}</Text><Text style={type.small}>{label}</Text></View>)}
      </View>
      <Text style={type.small}>Counted by the server from real views. Your own views don’t count.</Text>
    </NativeSheet>;
  }

  return <NativeSheet title="Options" close={busy ? () => {} : close}>
    {video && <View style={{ gap: 8 }}>
      <Text style={type.small}>Playback speed</Text>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {SPEEDS.map(rate => <Pressable key={rate} accessibilityRole="button" accessibilityLabel={`${rate}× speed`} accessibilityState={{ selected: speed === rate }} onPress={() => { onSpeed(rate); haptic(); }} style={{ flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 20, backgroundColor: speed === rate ? c.text : '#ffffff14' }}><Text style={{ fontFamily: f.semibold, fontSize: 12, color: speed === rate ? c.bg : c.text }}>{rate}×</Text></Pressable>)}
      </View>
    </View>}
    <Row busy={busy} icon="eye-off-outline" title="Clear display" onPress={() => { setFeedModes({ clear: true }); close(); }} />
    {video && <Row busy={busy} icon="chevron-down-circle-outline" title="Auto scroll" onPress={() => setFeedModes({ autoScroll: !getFeedModes().autoScroll })} right={<Switch value={modes.autoScroll} onValueChange={value => setFeedModes({ autoScroll: value })} trackColor={{ true: c.gold }} />} />}
    {video && onFullscreen && <Row busy={busy} icon="phone-landscape-outline" title="Full screen" onPress={() => { close(); onFullscreen(); }} />}
    {video && <Row busy={busy} icon="albums-outline" title="Floating player" onPress={() => { close(); onFloating(); }} />}
    {canDownloadPost(post, user?.uid) && <Row busy={busy} icon="download-outline" title={video ? 'Save video' : 'Save photo'} onPress={() => { void run(video ? 'Save video' : 'Save photo', async () => (await savePostMedia(post, user?.uid, photoIndex)) === 'gallery' ? 'Saved to your gallery.' : undefined); }} />}
    {canDownloadPost(post, user?.uid) && (video || post.attachments.length > 0) && <Row busy={busy} icon="happy-outline" title="Make a sticker" onPress={() => sticker(false)} />}
    {canDownloadPost(post, user?.uid) && video && <Row busy={busy} icon="film-outline" title="Make a GIF sticker" onPress={() => sticker(true)} />}
    {video && user && (own || post.disableDownloads !== true) && <Row busy={busy} icon="people-outline" title="Duet" onPress={() => { close(); router.push({ pathname: '/remix/[postId]', params: { postId: post.id, mode: 'duet' } }); }} />}
    {video && user && (own || post.disableDownloads !== true) && <Row busy={busy} icon="cut-outline" title="Stitch" onPress={() => { close(); router.push({ pathname: '/remix/[postId]', params: { postId: post.id, mode: 'stitch' } }); }} />}
    <Row busy={busy} icon={saved ? 'bookmark' : 'bookmark-outline'} title={saved ? 'Remove from favourites' : 'Add to favourites'} onPress={() => { onSave(); close(); }} />
    <Row busy={busy} icon="link-outline" title="Copy link" onPress={() => { void run('Copy link', async () => { await Clipboard.setStringAsync(link); return 'Link copied.'; }); }} />
    <Row busy={busy} icon="paper-plane-outline" title="Share" onPress={() => more('share')} />
    {own ? <>
      <Row busy={busy} icon="bar-chart-outline" title="Post analytics" onPress={() => setStats(true)} />
      <Row busy={busy} icon="rocket-outline" title={activeBoost(post) ? 'Promoted · boost again' : 'Boost this post'} onPress={() => setBoosting(true)} />
      <Row busy={busy} icon={pinned ? 'remove-circle-outline' : 'pin-outline'} title={pinned ? 'Unpin from profile' : 'Pin to profile'} onPress={() => { void run(pinned ? 'Unpin from profile' : 'Pin to profile', async () => { if (pinned) { await unpinPost(user!.uid, post.id); return 'Unpinned from your profile.'; } await pinPost(user!.uid, post.id); return 'Pinned to your profile.'; }); }} />
      <Row busy={busy} icon="create-outline" title="Edit caption" onPress={() => more('edit')} />
      <Row busy={busy} icon="ellipsis-horizontal-circle-outline" title="More actions" onPress={() => more('menu')} />
    </> : <>
      {user && <Row busy={busy} icon="eye-off-outline" title="Not interested" onPress={() => { recordFeedSignal(user.uid, post, 'notInterested'); void run('Not interested', () => hideFeedPost(user.uid, post.id)); }} />}
      <Row busy={busy} icon="flag-outline" title="Report post" danger onPress={() => { if (!user) { close(); router.push('/auth'); return; } more('report'); }} />
      <Row busy={busy} icon="ellipsis-horizontal-circle-outline" title="More actions" onPress={() => more('menu')} />
    </>}
  </NativeSheet>;
}
