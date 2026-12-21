import { TapHeart, type TapHeartSpot } from './TapHeart';
import { RichCaption } from './discovery/RichCaption';
import { SoundRow } from './discovery/SoundRow';
import { Vinyl } from './discovery/Vinyl';
import { hasReposted, setRepost } from '@/lib/reposts';
import { GiftSheet } from './gifts/GiftSheet';
import { creatorCanEarn } from '@/lib/gifts';
import { FlairName } from './flair/FlairName';
import { FeedActions } from './FeedActions';
import { FeedPoll } from './FeedPoll';
import { VerificationBadge } from '@/components/VerificationBadge';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { useExperience } from '@/providers/Experience';
import { toggleLike, subscribePost } from '@/lib/data';
import { followCreator, saveFeedPost } from '@/lib/social';
import { useColors, fonts as f } from '@/lib/theme';
import { isPublicContent, readableError, safeMediaUrl } from '@/lib/policy';
import { Notice, type } from './ui';
import { MotionPressable } from './Motion';
import { ProfileAvatar } from './ProfileAvatar';
import { FeedVideo, type FeedVideoHandle } from './FeedVideo';
import { FeedOptions } from './FeedOptions';
import { GestureDetector } from 'react-native-gesture-handler';
import { useFeedGestures } from '@/hooks/useFeedGestures';
import { getFeedModes, setFeedModes, useFeedModes } from '@/lib/feedModes';
import { markSeen, recordDwell, recordFeedSignal } from '@/lib/feedPreferences';
import { reportEngagement } from '@/lib/feedEngage';
import { PaidPartCard } from './PaidPartCard';
import { SeriesPill } from './SeriesSheet';
import { paidPart } from '@/lib/paidParts';
import { postThumbnail } from '@/lib/discovery';
import { fullscreenButtonTop } from '@/lib/feedLayout';
import { viewerSees } from '@/shared/feedAlgorithm';
import type { CreatorPost } from '@/shared/webTypes';
const iconGlow = { textShadowColor: '#000b', textShadowRadius: 7, textShadowOffset: { width: 0, height: 1 } };
const compactCoins = (n: number) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}K` : `${n}`;
export function FeedCard({ post: initialPost, active, muted, saved, openComments, withWorlds = false, onSeeking, respectReach = true, onEnded, autoNext = false }: { post: CreatorPost; active: boolean; muted: boolean; saved: boolean; openComments: () => void; withWorlds?: boolean; onSeeking?: (value: boolean) => void; respectReach?: boolean; onEnded?: () => void; autoNext?: boolean }) {
  const c = useColors();

  const { user, profile } = useSession(), { haptic, reducedMotion } = useExperience(), insets = useSafeAreaInsets();
  const [actions, setActions] = useState<'menu' | 'share' | 'report' | 'edit' | null>(null), [options, setOptions] = useState(false);
  const modes = useFeedModes(), clear = modes.clear;
  const videoHandle = useRef<FeedVideoHandle | null>(null);
  const [speed, setSpeed] = useState(1), [aspect, setAspect] = useState(0), [clearHint, setClearHint] = useState(0), [followed, setFollowed] = useState<{ uid: string; on: boolean } | null>(null), [following, setFollowing] = useState(false);
  const [override, setOverride] = useState<{ uid: string; liked: boolean } | null>(null), [saving, setSaving] = useState(false), [busy, setBusy] = useState(false), [mediaWidth, setMediaWidth] = useState(1), [imageIndex, setImageIndex] = useState(0), [expanded, setExpanded] = useState(false);
  const [live, setLive] = useState<{ post: CreatorPost | null; error: boolean } | null>(null);
  const [giftable, setGiftable] = useState<{ uid: string; ok: boolean } | null>(null), [gifting, setGifting] = useState(false);
  const [hearts, setHearts] = useState<TapHeartSpot[]>([]), [cardHeight, setCardHeight] = useState(0), [reposted, setReposted] = useState<{ key: string; on: boolean } | null>(null), [reposting, setReposting] = useState(false);
  const repostKey = `${initialPost.id}:${user?.uid ?? ''}`;
  // For You learning (lib/feedPreferences.ts) and ranking counters (/api/feed/engage): how long this
  // card stayed on screen, how far its video got, finishes and rewatches, and watch time.
  const watch = useRef({ shownAt: 0, furthest: 0, last: 0, seconds: 0, completed: false, replayed: false, viewed: false });
  const viewerRef = useRef(user?.uid);
  useEffect(() => { viewerRef.current = user?.uid; }, [user?.uid]);
  const own = !!user && user.uid === initialPost.uid;
  const isVideo = !!safeMediaUrl(initialPost.videoUrl);
  function flushWatch() {
    const seconds = Math.min(60, Math.round(watch.current.seconds * 10) / 10);
    watch.current.seconds = 0;
    if (seconds >= 1 && !own) reportEngagement(initialPost.id, 'watch', seconds);
  }
  useEffect(() => {
    if (!active) return;
    const w = watch.current;
    w.shownAt = Date.now(); w.furthest = 0; w.last = 0;
    markSeen(viewerRef.current, initialPost.id);
    const view = setTimeout(() => { if (!own && !w.viewed) { w.viewed = true; reportEngagement(initialPost.id, 'view'); } }, 1000);
    return () => {
      clearTimeout(view);
      if (!own && w.shownAt) recordDwell(viewerRef.current, initialPost, Date.now() - w.shownAt, { video: isVideo, fraction: w.furthest });
      w.shownAt = 0;
      flushWatch();
    };
    // Runs per activation; the post and viewer are read through refs and the stable initial post.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  function onProgress(time: number, duration: number) {
    const w = watch.current;
    const delta = time - w.last;
    if (delta > 0 && delta < 1.5) w.seconds += delta;
    // Back to the start after most of it: a rewatch.
    if (w.completed && w.last > duration * 0.65 && time < 0.5 && !w.replayed && !own) {
      w.replayed = true;
      recordFeedSignal(viewerRef.current, initialPost, 'replay');
      reportEngagement(initialPost.id, 'replay');
    }
    w.last = time;
    w.furthest = Math.max(w.furthest, Math.min(1, time / duration));
    if (!w.completed && time / duration >= 0.8 && !own) {
      w.completed = true;
      recordFeedSignal(viewerRef.current, initialPost, 'completion');
      reportEngagement(initialPost.id, 'complete');
    }
    if (w.seconds >= 15) flushWatch();
  }
  useEffect(() => {
    if (!active || !user || user.uid === initialPost.uid) return;
    let alive = true;
    void hasReposted(initialPost.id, user.uid).then(on => { if (alive) setReposted(prev => prev?.key === repostKey ? prev : { key: repostKey, on }); }).catch(() => {});
    return () => { alive = false; };
  }, [active, initialPost.id, initialPost.uid, repostKey, user]);
  const isReposted = reposted?.key === repostKey && reposted.on;
  async function repost() {
    if (!user) { router.push('/auth'); return; }
    if (reposting) return;
    const next = !isReposted;
    setReposting(true); setReposted({ key: repostKey, on: next }); haptic(next ? 'success' : 'selection');
    try { await setRepost(post.id, next); if (next) recordFeedSignal(user.uid, post, 'share'); } catch (e) { setReposted({ key: repostKey, on: !next }); Alert.alert(next ? 'Couldn’t repost this' : 'Couldn’t undo your repost', readableError(e)); } finally { setReposting(false); }
  }
  useEffect(() => {
    if (!active || !user || user.uid === initialPost.uid) return;
    let alive = true;
    void creatorCanEarn(initialPost.uid).then(ok => { if (alive) setGiftable({ uid: initialPost.uid, ok }); });
    return () => { alive = false; };
  }, [active, initialPost.uid, user]);
  const canGift = giftable?.uid === initialPost.uid && giftable.ok && user?.uid !== initialPost.uid;
  const post = live?.post ?? initialPost;
  useEffect(() => {
    if (!active) return;
    return subscribePost(initialPost.id, value => {
      setLive({ post: value, error: false });
      setOverride(previous => previous && value?.likes.includes(previous.uid) === previous.liked ? null : previous);
    }, () => setLive({ post: null, error: true }));
  }, [active, initialPost.id]);
  const lock = useRef(false), saveLock = useRef(false);
  const liked = override?.uid === user?.uid ? override?.liked ?? false : post.likes.includes(user?.uid ?? '');
  const heartId = useRef(0);
  const dropHeart = useCallback((id: number) => setHearts(list => list.filter(h => h.id !== id)), []);
  /** Double-tap like: a heart pops where the finger landed (centre for the like button). */
  function celebrate(at?: { x: number; y: number }) {
    if (reducedMotion) return;
    const id = ++heartId.current;
    const spot = { id, x: at?.x ?? mediaWidth / 2, y: at?.y ?? (cardHeight || 600) * 0.42, tilt: ((id * 37) % 31) - 15 };
    setHearts(list => [...list.slice(-3), spot]);
  }
  async function like(onlyLike = false, at?: { x: number; y: number }) {
    if (!user) { router.push('/auth'); return; }
    if (lock.current) return;
    if (onlyLike && liked) { celebrate(at); haptic(); return; }
    lock.current = true; setBusy(true);
    const next = onlyLike || !liked;
    setOverride({ uid: user.uid, liked: next }); if (next) celebrate(onlyLike ? at : undefined); haptic();
    try { await toggleLike(user.uid, { ...post, likes: liked ? [...new Set([...post.likes, user.uid])] : post.likes.filter(id => id !== user.uid) }); }
    catch (e) { setOverride({ uid: user.uid, liked }); Alert.alert('Couldn’t like this post', readableError(e)); } finally { lock.current = false; setBusy(false); }
  }
  async function save() {
    if (!user) { router.push('/auth'); return; }
    if (saveLock.current) return;
    saveLock.current = true; setSaving(true);
    try { await saveFeedPost(user.uid, post, saved); if (!saved) recordFeedSignal(user.uid, post, 'save'); haptic('success'); }
    catch (e) { Alert.alert('Couldn’t save this post', readableError(e)); } finally { saveLock.current = false; setSaving(false); }
  }
  function openProfile() {
    if (!own) { recordFeedSignal(user?.uid, post, 'profileVisit'); reportEngagement(post.id, 'profileVisit'); }
    router.push({ pathname: '/creator/[uid]', params: { uid: post.uid } });
  }
  const followsAuthor = followed && followed.uid === user?.uid ? followed.on : profile?.following?.includes(initialPost.uid) ?? false;
  async function follow() {
    if (!user) { router.push('/auth'); return; }
    if (following) return;
    setFollowing(true); setFollowed({ uid: user.uid, on: true }); haptic('success');
    try { await followCreator(user.uid, post.uid, false); recordFeedSignal(user.uid, post, 'follow'); }
    catch (e) { setFollowed({ uid: user.uid, on: false }); Alert.alert('Couldn’t follow right now', readableError(e)); }
    finally { setFollowing(false); }
  }
  /** A tap while the display is cleared brings it back instead of pausing (as on the website). */
  function leaveClear() { if (!getFeedModes().clear) return false; setFeedModes({ clear: false }); return true; }
  /** Pinch out clears the display (media only), pinch in brings it back. */
  function pinch(direction: 'out' | 'in') {
    const isClear = getFeedModes().clear;
    if (direction === 'out' && !isClear) { setFeedModes({ clear: true }); setClearHint(n => n + 1); haptic(); }
    else if (direction === 'in' && isClear) { setFeedModes({ clear: false }); haptic(); }
  }
  useEffect(() => {
    if (!clearHint) return;
    const timer = setTimeout(() => setClearHint(0), 2200);
    return () => clearTimeout(timer);
  }, [clearHint]);
  const still = useFeedGestures({
    onTap: () => { leaveClear(); },
    onDoubleTap: at => { void like(true, at); },
    onHold: () => { haptic(); setOptions(true); },
    onSwipeLeft: openProfile,
    onPinch: pinch,
    swipe: initialPost.attachments.length <= 1,
  });
  if ((live && !live.post) || !isPublicContent(post, profile?.isAdult) || (respectReach && !viewerSees(post, user?.uid, profile?.following?.includes(post.uid) ?? false))) return <Notice title={live?.error ? 'This moment couldn’t refresh.' : 'This moment has moved on.'} detail="Swipe for another discovery, or pull down to refresh." />;
  const fullscreenTop = fullscreenButtonTop({ width: mediaWidth, height: cardHeight }, aspect);
  const video = safeMediaUrl(post.videoUrl), locked = paidPart(post), images = locked ? [] : post.attachments.map(safeMediaUrl).filter((url): url is string => !!url);
  // In the Watch tab the tab bar already sits below the post and owns the bottom inset.
  // Elsewhere a video's speed pill and seek bar sit 30–72pt up, so the caption starts above them.
  const bottom = withWorlds ? 62 : video && !locked ? Math.max(insets.bottom, 8) + 70 : Math.max(insets.bottom, 12) + 26;
  return <View onLayout={e => { setMediaWidth(e.nativeEvent.layout.width); setCardHeight(e.nativeEvent.layout.height); }} style={{ flex: 1, backgroundColor: '#080705' }}>
    {locked ? <PaidPartCard part={locked} cover={postThumbnail(post)} bottom={bottom} /> : video ? <FeedVideo edge={withWorlds ? 10 : undefined} handle={videoHandle} onSeeking={onSeeking} onProgress={onProgress} url={video} active={active && !actions && !options} muted={muted} onDoubleTap={at => { void like(true, at); }} onHold={() => setOptions(true)} onSwipeLeft={openProfile} onTap={leaveClear} onEnded={modes.autoScroll || autoNext ? onEnded : undefined} autoScroll={modes.autoScroll || autoNext} clear={clear} speed={speed} onSpeed={setSpeed} onAspect={setAspect} onPinch={pinch} title={post.displayName} /> : images.length ? <GestureDetector gesture={still.gesture}><View collapsable={false} style={{ flex: 1 }}><ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={event => setImageIndex(Math.round(event.nativeEvent.contentOffset.x / mediaWidth))} contentContainerStyle={{ flexGrow: 1 }} style={{ flex: 1 }}>{images.map((url, index) => <Image key={`${url}:${index}`} source={url} accessibilityLabel={`Post image ${index + 1} of ${images.length}`} style={{ width: mediaWidth, height: '100%' }} contentFit="contain" />)}</ScrollView></View></GestureDetector> : <GestureDetector gesture={still.gesture}><View collapsable={false} style={{ flex: 1, padding: 35, paddingRight: 78, justifyContent: 'center' }}><View style={{ maxHeight: '70%' }}>{post.type === 'poll' && post.options?.length ? <FeedPoll post={post} /> : <><Ionicons name="sparkles-outline" size={28} color={c.gold} /><RichCaption text={post.content} style={[type.title, { fontSize: 27, marginTop: 24 }]} numberOfLines={expanded ? undefined : 8} /></>}</View></View></GestureDetector>}
    {!clear && fullscreenTop !== null && !!video && <MotionPressable accessibilityLabel="Watch full screen" onPress={() => videoHandle.current?.fullscreen()} style={{ position: 'absolute', top: fullscreenTop, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 8, backgroundColor: '#ffffff1f', borderWidth: StyleSheet.hairlineWidth, borderColor: '#ffffff55' }}><Ionicons name="phone-landscape-outline" size={16} color="#fff" /><Text style={{ color: '#fff', fontFamily: f.semibold, fontSize: 13 }}>Full screen</Text></MotionPressable>}
    {clear && clearHint > 0 && <View pointerEvents="none" style={{ position: 'absolute', bottom: bottom + 10, alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: '#000a' }}><Text style={{ color: '#fff', fontFamily: f.semibold, fontSize: 12 }}>Pinch in or tap to bring everything back</Text></View>}
    {!clear && <>{(video || images.length > 0) && <LinearGradient pointerEvents="none" colors={['transparent', '#08070520', '#080705ee']} style={{ position: 'absolute', left: 0, right: 0, bottom: 24, height: '47%' }} />}
    {hearts.map(spot => <TapHeart key={spot.id} spot={spot} onDone={dropHeart} />)}
    {post.aiGenerated === true && <View pointerEvents="none" accessibilityLabel="AI-generated video" style={{ position: 'absolute', top: 18, left: 18, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: '#000a', borderRadius: 20 }}><Ionicons name="sparkles" size={11} color={c.goldLight} /><Text style={{ color: c.text, fontFamily: f.semibold, fontSize: 10 }}>AI-generated</Text></View>}
    {images.length > 1 && <View pointerEvents="none" style={{ position: 'absolute', top: 18, right: 18, paddingHorizontal: 11, paddingVertical: 6, backgroundColor: '#0009', borderRadius: 20 }}><Text style={{ color: c.text, fontFamily: f.semibold, fontSize: 11 }}>{imageIndex + 1}/{images.length}</Text></View>}
    <View pointerEvents="box-none" style={{ position: 'absolute', bottom, left: 20, right: 78, gap: 9 }}>{!!post.seriesId && /^[A-Za-z0-9_-]{1,128}$/.test(post.seriesId) && <SeriesPill seriesId={post.seriesId} title={post.seriesTitle} part={post.seriesPart} />}<MotionPressable accessibilityLabel={`View ${post.displayName}'s profile`} onPress={openProfile} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}><ProfileAvatar uid={post.uid} name={post.displayName} uri={post.photoURL} size={34} /><FlairName uid={post.uid} style={{ fontFamily: f.title, color: c.text, fontSize: 15, flexShrink: 1 }}>{post.displayName}</FlairName><VerificationBadge user={post} size={16} />{!own && !followsAuthor && <MotionPressable accessibilityLabel={`Follow ${post.displayName}`} disabled={following} onPress={() => { void follow(); }} style={{ marginLeft: 4, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, borderWidth: 1, borderColor: c.goldLight }}><Text style={{ color: c.goldLight, fontFamily: f.semibold, fontSize: 11 }}>Follow</Text></MotionPressable>}</MotionPressable>{!!post.remixOf && <MotionPressable accessibilityLabel={`Open the original post`} onPress={() => router.push({ pathname: '/moment/[id]', params: { id: post.remixOf!.postId } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 14, backgroundColor: '#000a' }}><Ionicons name={post.remixOf.type === 'duet' ? 'people-outline' : 'cut-outline'} size={12} color={c.goldLight} /><Text style={{ color: c.text, fontFamily: f.semibold, fontSize: 11 }}>{post.remixOf.type === 'duet' ? 'Duet' : 'Stitch'} with {post.remixOf.handle ? `@${post.remixOf.handle}` : 'the original'}</Text></MotionPressable>}{(video || images.length > 0 || locked) && <MotionPressable feedback={false} accessibilityLabel={expanded ? 'Show less caption' : 'Expand caption'} onPress={() => setExpanded(!expanded)}><RichCaption text={post.content} style={{ color: c.text, fontFamily: f.body, fontSize: 13, lineHeight: 21, textShadowColor: '#000', textShadowRadius: 8 }} numberOfLines={expanded ? 10 : 3} />{post.content.length > 120 && <Text style={{ color: c.goldLight, fontFamily: f.semibold, fontSize: 10, marginTop: 5 }}>{expanded ? 'Less' : 'Read more'}</Text>}</MotionPressable>}{!!post.soundId && <SoundRow id={post.soundId} title={post.soundTitle} artist={post.soundArtist} playing={active && !muted && !!video} />}</View>
    <View style={{ position: 'absolute', right: 12, bottom: bottom - 6, gap: 14, alignItems: 'center' }}><MotionPressable feedback={false} accessibilityLabel={liked ? 'Unlike post' : 'Like post'} accessibilityState={{ selected: liked }} onPress={() => { void like(); }} disabled={busy} style={{ alignItems: 'center', minWidth: 48, minHeight: 48, gap: 3 }}><Ionicons style={iconGlow} name={liked ? 'heart' : 'heart-outline'} color={liked ? '#f18273' : c.text} size={30} /><Text style={{ fontFamily: f.semibold, color: c.text, fontSize: 11, ...iconGlow }}>{post.likes.length + (liked ? 1 : 0) - (post.likes.includes(user?.uid ?? '') ? 1 : 0)}</Text></MotionPressable><MotionPressable accessibilityLabel="Open comments" onPress={openComments} style={{ minWidth: 48, minHeight: 48, alignItems: 'center', gap: 3 }}><Ionicons style={iconGlow} name="chatbubble-ellipses-outline" color={c.text} size={27} /><Text style={{ fontFamily: f.semibold, color: c.text, fontSize: 11, ...iconGlow }}>{post.commentCount}</Text></MotionPressable><MotionPressable feedback={false} accessibilityLabel={saved ? 'Unsave post' : 'Save post'} accessibilityState={{ selected: saved }} onPress={() => { void save(); }} disabled={saving} style={{ padding: 11 }}><Ionicons style={iconGlow} name={saved ? 'bookmark' : 'bookmark-outline'} color={saved ? c.gold : c.text} size={26} /></MotionPressable>{canGift && <MotionPressable accessibilityLabel={`Send ${post.displayName} a gift`} onPress={() => setGifting(true)} style={{ minWidth: 48, minHeight: 48, alignItems: 'center', gap: 3 }}><Text style={{ fontSize: 27 }}>🎁</Text>{(post.giftCoins ?? 0) > 0 && <Text style={{ fontFamily: f.semibold, color: c.goldLight, fontSize: 10 }}>{compactCoins(post.giftCoins ?? 0)}</Text>}</MotionPressable>}{user?.uid !== post.uid && <MotionPressable feedback={false} accessibilityLabel={isReposted ? 'Undo repost' : 'Repost to your followers'} accessibilityState={{ selected: isReposted }} disabled={reposting} onPress={() => { void repost(); }} style={{ minWidth: 48, minHeight: 48, alignItems: 'center', gap: 3 }}><Ionicons style={iconGlow} name="repeat" color={isReposted ? c.green : c.text} size={28} /><Text style={{ fontFamily: f.semibold, color: isReposted ? c.green : c.text, fontSize: 11, ...iconGlow }}>{post.repostCount ?? 0}</Text></MotionPressable>}<MotionPressable accessibilityLabel="Share post with your people" style={{ padding: 11 }} onPress={() => setActions('share')}><Ionicons style={iconGlow} name="paper-plane-outline" color={c.text} size={25} /></MotionPressable><MotionPressable accessibilityLabel="More post options" style={{ padding: 11 }} onPress={() => setOptions(true)}><Ionicons style={iconGlow} name="ellipsis-horizontal" color={c.text} size={25} /></MotionPressable>{!!post.soundId && <MotionPressable feedback={false} accessibilityLabel="Open this sound" onPress={() => router.push({ pathname: '/sound/[id]', params: { id: post.soundId! } })} style={{ marginTop: 4, padding: 3, borderRadius: 30, backgroundColor: '#0008' }}><Vinyl size={40} art={post.photoURL} spinning={active && !!video} /></MotionPressable>}</View>
    </>}
    {options && <FeedOptions post={post} saved={saved} onSave={() => { void save(); }} speed={speed} onSpeed={setSpeed} onFullscreen={fullscreenTop !== null ? () => videoHandle.current?.fullscreen() : undefined} onFloating={() => videoHandle.current?.floating()} currentTime={() => videoHandle.current?.time() ?? 0} duration={() => videoHandle.current?.duration() ?? 0} photoIndex={imageIndex} close={() => setOptions(false)} more={panel => { setOptions(false); setActions(panel); }} />}
    {actions && <FeedActions post={post} initialPanel={actions} close={() => setActions(null)} />}
    {gifting && <GiftSheet recipient={{ uid: post.uid, name: post.displayName }} context={{ type: 'post', postId: post.id }} close={() => setGifting(false)} />}
  </View>;
}
