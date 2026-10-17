import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, DeviceEventEmitter, FlatList, Pressable, Share, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { doc, setDoc, deleteDoc } from 'firebase/firestore';
import { firebase } from '@/lib/firebase';
import { useSession } from '@/providers/Session';
import { feedPage, toggleLike, subscribeSaved } from '@/lib/data';
import { usePaged } from '@/hooks/usePaged';
import { Button, Busy, Notice, type } from '@/components/ui';
import { FeedVideo } from '@/components/FeedVideo';
import { getTourOpen } from '@/components/Onboarding';
import { colors as c, fonts as f } from '@/lib/theme';
import { readableError, safeMediaUrl } from '@/lib/policy';
import type { CreatorPost } from '@/shared/webTypes';
function FeedCard({ post, active, muted, saved }: { post: CreatorPost; active: boolean; muted: boolean; saved: boolean }) {
  const { user } = useSession();
  const [override, setOverride] = useState<{ uid: string; liked: boolean } | null>(null), [saving, setSaving] = useState(false), [busy, setBusy] = useState(false);
  const liked = override?.uid === user?.uid ? override?.liked ?? false : post.likes.includes(user?.uid ?? '');
  async function like() {
    if (!user) { router.push('/auth'); return; }
    if (busy) return; setBusy(true);
    try { await toggleLike(user.uid, { ...post, likes: liked ? [...new Set([...post.likes, user.uid])] : post.likes.filter(id => id !== user.uid) }); setOverride({ uid: user.uid, liked: !liked }); }
    catch (e) { Alert.alert('Couldn’t like this post', readableError(e)); } finally { setBusy(false); }
  }
  async function save() {
    if (!user) { router.push('/auth'); return; }
    setSaving(true);
    try { if (saved) await deleteDoc(doc(firebase().db, 'users', user.uid, 'savedPosts', post.id)); else await setDoc(doc(firebase().db, 'users', user.uid, 'savedPosts', post.id), { postId: post.id, uid: post.uid, displayName: post.displayName, photoURL: post.photoURL ?? null, content: post.content, mediaType: post.mediaType ?? 'none', attachments: post.attachments ?? [], videoUrl: post.videoUrl ?? null, videoPosterUrl: post.videoPosterUrl ?? null, videoCoverUrl: post.videoCoverUrl ?? null, savedAt: new Date().toISOString() }); }
    catch (e) { Alert.alert('Couldn’t save this post', readableError(e)); } finally { setSaving(false); }
  }
  const video = safeMediaUrl(post.videoUrl), image = safeMediaUrl(post.attachments?.[0]);
  return <View style={{ flex: 1, backgroundColor: '#080705' }}>{video ? <FeedVideo url={video} active={active} muted={muted} /> : image ? <Image source={image} style={{ flex: 1 }} contentFit="contain" /> : <View style={{ flex: 1, padding: 35, justifyContent: 'center' }}><Ionicons name="sparkles-outline" size={28} color={c.gold} /><Text style={[type.title, { fontSize: 27, marginTop: 24 }]}>{post.content}</Text></View>}
    <View pointerEvents="box-none" style={{ position: 'absolute', bottom: 32, left: 20, right: 78, gap: 9 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Image source={safeMediaUrl(post.photoURL)} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.raised }} /><Text style={{ fontFamily: f.title, color: c.text, fontSize: 15 }} numberOfLines={1}>{post.displayName}</Text>{post.isVerified && <Ionicons name="checkmark-circle" size={16} color={post.verifiedType === 'publisher' ? '#a855f7' : '#78b5ef'} />}</View>{(video || image) && <Text style={{ color: c.text, fontFamily: f.body, fontSize: 13, lineHeight: 21, textShadowColor: '#000', textShadowRadius: 8 }} numberOfLines={4}>{post.content}</Text>}</View>
    <View style={{ position: 'absolute', right: 14, bottom: 30, gap: 20, alignItems: 'center' }}><Pressable accessibilityRole="button" accessibilityLabel={liked ? 'Unlike post' : 'Like post'} accessibilityState={{ selected: liked }} onPress={() => { void like(); }} disabled={busy} style={{ alignItems: 'center', minWidth: 44 }}><Ionicons name={liked ? 'heart' : 'heart-outline'} color={liked ? '#f18273' : c.text} size={30} /><Text style={{ fontFamily: f.semibold, color: c.text, fontSize: 11 }}>{post.likes.length + (liked ? 1 : 0) - (post.likes.includes(user?.uid ?? '') ? 1 : 0)}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={saved ? "Unsave post" : "Save post"} accessibilityState={{ selected: saved }} onPress={() => { void save(); }} disabled={saving} style={{ padding: 7 }}><Ionicons name={saved ? "bookmark" : "bookmark-outline"} color={saved ? c.gold : c.text} size={26} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Share post" style={{ padding: 7 }} onPress={() => { void Share.share({ message: `Discover this on IleOtaku: https://ileotaku.com/feed/${encodeURIComponent(post.id)}` }).catch(() => {}); }}><Ionicons name="paper-plane-outline" color={c.text} size={25} /></Pressable></View>
  </View>;
}
export default function Feed() {
  const { user, profile } = useSession();
  const [height, setHeight] = useState(500), [activeId, setActiveId] = useState(''), [focused, setFocused] = useState(false), [foreground, setForeground] = useState(AppState.currentState === 'active'), [tourOpen, setTourOpen] = useState(getTourOpen), [muted, setMuted] = useState(true);
  const [savedState, setSavedState] = useState<{ uid: string; ids: Set<string> } | null>(null);
  useEffect(() => { if (user) return subscribeSaved(user.uid, ids => setSavedState({ uid: user.uid, ids }), error => Alert.alert('Couldn’t load saved posts', readableError(error))); }, [user]);
  const page = usePaged(cursor => feedPage(profile, cursor), `${user?.uid ?? 'guest'}:${profile?.isAdult}:${profile?.following?.join(',') ?? ''}`);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  useEffect(() => { const state = AppState.addEventListener('change', value => setForeground(value === 'active')); const tour = DeviceEventEmitter.addListener('ileotaku:mobile-tour-visibility', setTourOpen); return () => { state.remove(); tour.remove(); }; }, []);
  const seen = useCallback(({ viewableItems }: { viewableItems: { isViewable: boolean; item: CreatorPost }[] }) => { const visible = viewableItems.find(item => item.isViewable); if (visible) setActiveId(visible.item.id); }, []);
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: c.bg }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 22, paddingVertical: 16, alignItems: 'center' }}><Text style={{ fontFamily: f.title, fontSize: 21, color: c.text }}>For you<Text style={{ color: c.gold }}>.</Text></Text><Pressable accessibilityRole="button" accessibilityLabel={muted ? 'Turn sound on' : 'Mute sound'} onPress={() => setMuted(!muted)} style={{ padding: 8 }}><Ionicons name={muted ? 'volume-mute-outline' : 'volume-high-outline'} size={23} color={c.text} /></Pressable></View>
    <View style={{ flex: 1 }} onLayout={event => setHeight(event.nativeEvent.layout.height)}><FlatList data={page.items} keyExtractor={post => post.id} pagingEnabled snapToInterval={height} decelerationRate="fast" showsVerticalScrollIndicator={false} windowSize={3} maxToRenderPerBatch={2} initialNumToRender={1} onViewableItemsChanged={seen} viewabilityConfig={{ itemVisiblePercentThreshold: 70 }} extraData={{ activeId, focused, foreground, tourOpen, muted, savedState }} onEndReached={() => { if (!page.loading && !page.error) void page.more(); }} onEndReachedThreshold={1} onRefresh={page.refresh} refreshing={page.loading && !!page.items.length} getItemLayout={(_, index) => ({ length: height, offset: height * index, index })} renderItem={({ item, index }) => <View style={{ height }}><FeedCard post={item} active={focused && foreground && !tourOpen && (activeId ? item.id === activeId : index === 0)} muted={muted} saved={savedState?.uid === user?.uid && !!savedState?.ids.has(item.id)} /></View>} ListEmptyComponent={page.loading ? <Busy /> : <Notice title="Something good is on its way." detail={page.error || 'Your feed is waiting for its next great discovery.'} action="Refresh feed" onAction={page.refresh} />} ListFooterComponent={page.items.length && page.error ? <View style={{ padding: 24, gap: 12 }}><Text style={type.body}>{page.error}</Text><Button title="Try again" onPress={() => { void page.more(); }} /></View> : undefined} /></View></SafeAreaView>;
}
