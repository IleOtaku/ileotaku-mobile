import { GiftCard } from './gifts/GiftCard';
import { AuraFor } from './flair/Aura';
import { FlairName } from './flair/FlairName';
import { VerificationBadge } from '@/components/VerificationBadge';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useSession } from '@/providers/Session';
import { useExperience } from '@/providers/Experience';
import { addComment, blockedAuthors, likeComment, removeComment, subscribeComments } from '@/lib/social';
import { useColors, fonts as f } from '@/lib/theme';
import { readableError } from '@/lib/policy';
import { Busy, Button, type } from './ui';
import { Avatar } from './Avatar';
import { MotionPressable } from './Motion';
import { Image } from 'expo-image';
import { NativeSheet } from './NativeSheet';
import { GifPicker } from './GifPicker';
import { StickerPicker } from './messages/StickerPicker';
import { VoicePlayer } from './messages/VoicePlayer';
import { VoiceRecorder } from './messages/VoiceRecorder';
import { uploadMessageAttachment, type MessageAttachment } from '@/lib/messageMedia';
import { commentWaveform, playerWaveform } from '@/lib/commentVoice';
import { GiftSheet } from './gifts/GiftSheet';
import { recordFeedSignal } from '@/lib/feedPreferences';
import type { CreatorPost, FeedComment, FeedCommentMedia } from '@/shared/webTypes';

const COMPOSER_TOOLS: readonly (readonly ['gif' | 'sticker' | 'gift', 'GIF' | 'happy-outline' | 'gift-outline', string])[] = [['gif', 'GIF', 'Add a GIF'], ['sticker', 'happy-outline', 'Add a sticker'], ['gift', 'gift-outline', 'Send the creator a gift']];

/** The website's comment attachments: a voice note, GIF or sticker, under or instead of the text. */
function CommentMedia({ media }: { media: FeedCommentMedia }) {
  if (media.kind === 'voice') return <VoicePlayer uri={media.url} duration={media.seconds} waveform={playerWaveform(media.waveform)} />;
  const sticker = media.kind === 'sticker', ratio = media.width && media.height ? media.width / media.height : 1;
  return <Image source={media.url} accessibilityLabel={sticker ? 'Sticker' : 'GIF'} contentFit={sticker ? 'contain' : 'cover'} style={{ width: sticker ? 110 : 190, aspectRatio: sticker ? 1 : Math.min(2, Math.max(0.6, ratio)), borderRadius: sticker ? 0 : 12 }} />;
}
export function CommentsSheet({ post, close }: { post: CreatorPost; close: () => void }) {
  const c = useColors();

  const { user, profile } = useSession(), uid = user?.uid, { reducedMotion, haptic } = useExperience();
  const [comments, setComments] = useState<FeedComment[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState(''), [text, setText] = useState(''), [reply, setReply] = useState<FeedComment | null>(null), [sending, setSending] = useState(false), [busyId, setBusyId] = useState(''), [picker, setPicker] = useState<'' | 'gif' | 'sticker' | 'gift'>('');
  const input = useRef<ComponentRef<typeof TextInput>>(null), submitting = useRef(false);
  useEffect(() => {
    let alive = true, generation = 0;
    if (!uid) return;
    const unsubscribe = subscribeComments(post.id, rows => {
      const next = ++generation;
      void blockedAuthors(uid, rows.map(row => row.uid)).then(blocked => { if (alive && next === generation) { setComments(rows.filter(row => !blocked.has(row.uid))); setError(''); setLoading(false); } }).catch(e => { if (alive && next === generation) { setError(readableError(e)); setLoading(false); } });
    }, e => { if (alive) { setError(readableError(e)); setLoading(false); } });
    return () => { alive = false; unsubscribe(); };
  }, [post.id, uid]);
  async function send(media?: FeedCommentMedia) {
    if (!user || !profile || submitting.current || (!text.trim() && !media)) return;
    submitting.current = true; setSending(true);
    try { await addComment(post.id, profile, text, reply?.parentId || reply?.id || null, media); recordFeedSignal(profile.uid, post, 'comment'); setText(''); setReply(null); haptic('success'); input.current?.blur(); }
    catch (e) { Alert.alert('Couldn’t post your comment', readableError(e)); }
    finally { submitting.current = false; setSending(false); }
  }
  // A voice comment: upload the recording (the website signs feedComments/<uid>), then post it.
  async function sendVoice(attachment: MessageAttachment) {
    if (!user || !profile || submitting.current) return;
    setSending(true);
    try {
      const uploaded = await uploadMessageAttachment(user.uid, 'comments', attachment, false, new AbortController().signal, () => {});
      if (!uploaded.mediaUrl) throw Error('The recording could not be uploaded.');
      await send({ kind: 'voice', url: uploaded.mediaUrl, seconds: Math.min(300, Math.max(1, Math.round(attachment.duration || 1))), waveform: commentWaveform(attachment.waveform) });
    } catch (e) { Alert.alert('Couldn’t post your voice comment', readableError(e)); }
    finally { setSending(false); }
  }
  async function toggleLike(comment: FeedComment) {
    if (!user || busyId) return;
    setBusyId(comment.id);
    try { await likeComment(post.id, comment, user.uid); haptic(); } catch (e) { Alert.alert('Couldn’t like this comment', readableError(e)); } finally { setBusyId(''); }
  }
  function remove(comment: FeedComment) {
    Alert.alert('Remove this comment?', 'Replies will keep their place in the conversation.', [{ text: 'Keep it', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => { setBusyId(comment.id); void removeComment(post.id, comment.id).catch(e => Alert.alert('Couldn’t remove comment', readableError(e))).finally(() => setBusyId('')); } }]);
  }
  return <Modal visible transparent animationType={reducedMotion ? 'none' : 'slide'} onRequestClose={close}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: '#0008', justifyContent: 'flex-end' }}><Pressable style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel="Close comments" onPress={close} /><SafeAreaView edges={['bottom', 'left', 'right']} accessibilityViewIsModal style={{ backgroundColor: c.bg, height: '78%', borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderColor: c.border }}><View style={{ width: 36, height: 4, backgroundColor: c.border, borderRadius: 4, alignSelf: 'center', marginTop: 12 }} /><View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 22, paddingVertical: 12 }}><View style={{ flex: 1, gap: 4 }}><Text accessibilityRole="header" style={type.heading}>The conversation</Text><Text style={type.small}>Latest comments · be kind, be curious.</Text></View><MotionPressable accessibilityLabel="Close comments" onPress={close} style={{ padding: 12 }}><Ionicons name="close" color={c.text} size={22} /></MotionPressable></View>
    {!user ? <View style={{ flex: 1, padding: 24, justifyContent: 'center', gap: 18 }}><Text style={[type.body, { textAlign: 'center' }]}>Step inside to join this conversation.</Text><Button title="Sign in to see comments" onPress={() => { close(); router.push('/auth'); }} /></View> : <><FlatList data={comments} keyExtractor={item => item.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 22, gap: 20, flexGrow: 1 }} ListHeaderComponent={error ? <Text accessibilityRole="alert" style={[type.small, { color: c.danger }]}>{error}</Text> : undefined} ListEmptyComponent={loading ? <Busy /> : <Text style={[type.body, { textAlign: 'center', paddingVertical: 25 }]}>Start a conversation worth having.</Text>} renderItem={({ item }) => <View style={{ flexDirection: 'row', gap: 11 }}><MotionPressable accessibilityLabel={`View ${item.displayName}'s profile`} onPress={() => { close(); router.push({ pathname: '/creator/[uid]', params: { uid: item.uid } }); }}><AuraFor uid={item.uid} size={34}><Avatar name={item.displayName} uri={item.photoURL} size={34} /></AuraFor></MotionPressable><View style={{ flex: 1, gap: 6 }}><View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><FlairName uid={item.uid} style={{ fontFamily: f.semibold, color: c.text, fontSize: 12 }}>{item.displayName}</FlairName><VerificationBadge user={item} size={13} />{item.parentId && <Text style={[type.small, { fontSize: 9 }]}>↳ reply</Text>}</View>{item.gift && !item.isDeleted ? <GiftCard gift={item.gift} note={item.text} /> : <>{(item.isDeleted || !!item.text) && <Text selectable style={{ fontFamily: f.body, color: item.isDeleted ? c.dim : c.muted, fontSize: 12, lineHeight: 20 }}>{item.isDeleted ? 'This comment was removed.' : item.text}</Text>}{!item.isDeleted && item.media && <CommentMedia media={item.media} />}</>}{!item.isDeleted && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}><MotionPressable accessibilityLabel={`Reply to ${item.displayName}`} onPress={() => { setReply(item); input.current?.focus(); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ fontFamily: f.semibold, color: c.gold, fontSize: 10 }}>Reply</Text></MotionPressable>{(item.uid === user.uid || post.uid === user.uid || profile?.isAdmin) && <MotionPressable accessibilityLabel="Remove comment" disabled={!!busyId} onPress={() => remove(item)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ fontFamily: f.body, color: c.dim, fontSize: 10 }}>Remove</Text></MotionPressable>}<MotionPressable accessibilityLabel={item.likes?.includes(user.uid) ? 'Unlike comment' : 'Like comment'} disabled={!!busyId} onPress={() => { void toggleLike(item); }} style={{ marginLeft: 'auto', minHeight: 44, flexDirection: 'row', gap: 5, alignItems: 'center' }}><Ionicons name={item.likes?.includes(user.uid) ? 'heart' : 'heart-outline'} color={item.likes?.includes(user.uid) ? '#f18273' : c.muted} size={16} /><Text style={type.small}>{item.likes?.length ?? 0}</Text></MotionPressable></View>}</View></View>} />
      <View style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 12, borderTopWidth: 1, borderColor: c.border, gap: 8 }}>{reply && <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={[type.small, { flex: 1 }]}>Replying to {reply.displayName}</Text><MotionPressable accessibilityLabel="Cancel reply" onPress={() => setReply(null)} style={{ padding: 10 }}><Ionicons name="close" color={c.muted} size={16} /></MotionPressable></View>}<View style={{ flexDirection: 'row', gap: 4 }}>{COMPOSER_TOOLS.filter(([key]) => key !== 'gift' || post.uid !== user.uid).map(([key, icon, label]) => <MotionPressable key={key} accessibilityLabel={label} disabled={sending || !profile} onPress={() => setPicker(key)} style={{ minWidth: 44, minHeight: 36, paddingHorizontal: 10, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>{icon === 'GIF' ? <Text style={{ fontFamily: f.semibold, color: c.text, fontSize: 11 }}>GIF</Text> : <Ionicons name={icon as 'gift-outline'} color={key === 'gift' ? c.gold : c.text} size={18} />}</MotionPressable>)}</View><View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}><TextInput ref={input} accessibilityLabel="Your comment" value={text} onChangeText={setText} editable={!sending} multiline maxLength={500} placeholder="Add your voice…" placeholderTextColor={c.dim} style={{ flex: 1, maxHeight: 100, minHeight: 48, color: c.text, fontFamily: f.body, fontSize: 13, padding: 14, backgroundColor: c.surface, borderRadius: 16, borderWidth: 1, borderColor: c.border }} /><VoiceRecorder hidden={!!text.trim()} disabled={sending || !profile || !!error} ready={value => { void sendVoice(value); }} />{(!!text.trim() || sending) && <MotionPressable accessibilityLabel="Post comment" disabled={sending || !text.trim() || !profile || !!error} onPress={() => { void send(); }} style={{ width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: c.gold, opacity: sending || !text.trim() || !profile || error ? 0.4 : 1 }}><Ionicons name={sending ? 'hourglass-outline' : 'arrow-up'} color={c.bg} size={22} /></MotionPressable>}</View><Text style={[type.small, { alignSelf: 'flex-end', fontSize: 9 }]}>{text.length}/500</Text></View>
    </>}
    {picker === 'gif' && <GifPicker close={() => setPicker('')} pick={gif => { void send({ kind: 'gif', ...gif }); }} />}
    {picker === 'sticker' && user && <NativeSheet title="Add a sticker" close={() => setPicker('')}><StickerPicker uid={user.uid} pick={url => { setPicker(''); void send({ kind: 'sticker', url }); }} /></NativeSheet>}
    {picker === 'gift' && <GiftSheet recipient={{ uid: post.uid, name: post.displayName || 'Creator' }} context={{ type: 'post', postId: post.id }} close={() => setPicker('')} />}
  </SafeAreaView></KeyboardAvoidingView></Modal>;
}
