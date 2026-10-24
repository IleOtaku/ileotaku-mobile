import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors, fonts as f } from '@/lib/theme';
import type { OutgoingMessage } from '@/lib/outboxCore';
import type { Conversation, UserProfile } from '@/shared/webTypes';
import { hasPlatinum } from '@/lib/accountPreferences';
import { bubbleAppearance, messageAppearance } from '@/lib/dmAppearance';
import { BubbleSurface } from './BubbleSurface';
import { PendingClock } from './PendingClock';
import { MotionPressable } from '../Motion';
export function PendingMessage({ item, conversation, sender, retry, cancel }: { item: OutgoingMessage; conversation: Conversation; sender?: UserProfile | null; retry: () => void; cancel: () => void }) {
  const base = useColors();
  const selection = messageAppearance(conversation, item.senderId, sender, hasPlatinum(sender));
  const look = bubbleAppearance(selection.shape, selection.color);
  const c = { ...base, text: look.ink, muted: look.muted, gold: look.ink };
  const status = item.status === 'failed' ? 'Not sent' : item.status === 'waiting' ? 'Waiting for connection' : item.status === 'saving' ? 'Saving on your phone' : item.status === 'queued' ? 'Pending' : item.attachment && !item.uploaded ? `Uploading ${item.progress ?? 0}%` : 'Sending';
  const preview = item.attachment?.kind === 'image' && !item.options.viewSettings ? item.attachment.uri : item.options.mediaType === 'sticker' ? item.options.mediaUrl : undefined;
  return <View accessibilityLabel={`You: ${item.text || item.attachment?.name || 'Attachment'}. ${status}`} style={{ alignSelf: 'flex-end', maxWidth: '90%', marginVertical: 5 }}><BubbleSurface shape={selection.shape} color={selection.color} style={{ gap: 8 }}>

    {item.options.replyTo && <Text numberOfLines={2} style={{ color: c.muted, fontFamily: f.body, fontSize: 11 }}>{item.options.replyTo.senderName}: {item.options.replyTo.preview}</Text>}
    {preview ? <Image source={preview} contentFit="contain" style={{ width: 220, height: 180, borderRadius: 12 }} /> : item.attachment ? <Text style={{ color: c.gold, fontFamily: f.body }}>{item.options.viewSettings ? 'Protected ' : ''}{item.attachment.kind} · {item.attachment.name}</Text> : null}
    {!!item.text && <Text selectable style={{ color: c.text, fontFamily: f.body, fontSize: 14, lineHeight: 22 }}>{item.text}</Text>}
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}><>{item.status === 'failed' ? <Ionicons name="alert-circle-outline" size={14} color={c.danger} /> : <PendingClock color={c.muted} />}</><Text accessibilityLiveRegion="polite" style={{ color: item.status === 'failed' ? c.danger : c.muted, fontFamily: f.body, fontSize: 10 }}>{status}</Text></View>
    {!!item.error && <Text style={{ color: c.muted, fontFamily: f.body, fontSize: 11 }}>{item.error}</Text>}
    {(item.status === 'failed' || item.status === 'waiting') && <View style={{ flexDirection: 'row', gap: 18 }}><MotionPressable onPress={retry} accessibilityLabel="Retry sending this message" style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: c.gold, fontFamily: f.semibold }}>Retry</Text></MotionPressable><MotionPressable onPress={cancel} accessibilityLabel="Remove this unsent message" style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: c.muted, fontFamily: f.body }}>Remove</Text></MotionPressable></View>}
  </BubbleSurface></View>;
}
