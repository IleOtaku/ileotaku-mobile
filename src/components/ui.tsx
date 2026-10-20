import { VerificationBadge } from './VerificationBadge';
import { badgeSnapshot } from '@/lib/badges';
import { BrandMark } from './BrandMark';
import { ActivityIndicator, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ComponentProps, PropsWithChildren } from 'react';
import { colors as c, useColors, fonts as f } from '@/lib/theme';
import { safeMediaUrl } from '@/lib/policy';
import { MotionPressable } from './Motion';
import { useExperience } from '@/providers/Experience';
import type { PublishedSeries } from '@/shared/webTypes';
export const type = StyleSheet.create({ title: { fontFamily: f.title, color: c.text, fontSize: 30, lineHeight: 36 }, heading: { fontFamily: f.title, color: c.text, fontSize: 21 }, body: { fontFamily: f.body, color: c.muted, fontSize: 14, lineHeight: 22 }, label: { fontFamily: f.semibold, color: c.gold, fontSize: 10, letterSpacing: 2 }, small: { fontFamily: f.body, color: c.muted, fontSize: 12, lineHeight: 19 } });
export function Label({ children }: PropsWithChildren) {
  const c = useColors();
 return <Text style={{ ...type.label, color: c.gold }}>{children}</Text>; }
export function Button({ title, onPress, disabled, loading, secondary, style }: { title: string; onPress: () => void; disabled?: boolean; loading?: boolean; secondary?: boolean; style?: ViewStyle }) {
  const c = useColors();

  return <MotionPressable accessibilityRole="button" accessibilityState={{ disabled: disabled || loading, busy: loading }} onPress={onPress} disabled={disabled || loading} style={[{ minHeight: 50, paddingHorizontal: 20, paddingVertical: 13, borderRadius: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 9, backgroundColor: secondary ? c.raised : c.gold, borderWidth: 1, borderColor: secondary ? c.border : c.gold, opacity: disabled || loading ? 0.45 : 1 }, style]}>{loading && <ActivityIndicator color={secondary ? c.gold : c.bg} />}<Text style={{ fontFamily: f.title, color: secondary ? c.text : c.bg, fontSize: 14 }}>{title}</Text></MotionPressable>;
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const c = useColors();

  return <View style={{ gap: 8 }}><Text style={[type.small, { color: c.text }]}>{label}</Text><TextInput accessibilityLabel={label} placeholderTextColor={c.dim} selectionColor={c.gold} {...props} style={[{ color: c.text, fontFamily: f.body, fontSize: 15, borderRadius: 14, borderWidth: 1, borderColor: c.border, padding: 15, backgroundColor: c.surface, minHeight: 50 }, props.style]} /></View>;
}
export function IconButton({ name, label, onPress, color, disabled = false }: { name: ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; color?: string; disabled?: boolean }) {
  const c = useColors();

  return <MotionPressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, opacity: disabled ? 0.4 : 1 }}><Ionicons name={name} size={21} color={color ?? c.text} /></MotionPressable>;
}
export function Notice({ title, detail, action, onAction }: { title: string; detail?: string; action?: string; onAction?: () => void }) {
  return <View style={{ padding: 24, gap: 14, alignItems: 'center', justifyContent: 'center', flex: 1 }}><BrandMark size={44} /><Text style={[type.heading, { textAlign: 'center' }]}>{title}</Text>{detail && <Text style={[type.body, { textAlign: 'center' }]}>{detail}</Text>}{action && onAction && <Button title={action} onPress={onAction} />}</View>;
}
export function Busy() {
  const c = useColors();
 return <View style={{ padding: 32, alignItems: 'center', gap: 16 }}><BrandMark size={40} /><ActivityIndicator color={c.gold} accessibilityLabel="Loading" /></View>; }
export function WorkCard({ work, width = 150, progress, onLongPress }: { work: PublishedSeries; width?: number; progress?: number; onLongPress?: () => void }) {
  const c = useColors();

  const { reducedMotion } = useExperience();
  return <MotionPressable accessibilityRole="button" accessibilityLabel={`Read ${work.title} by ${work.authorName}`} accessibilityHint={onLongPress ? "Hold for library options" : undefined} onLongPress={onLongPress} onPress={() => router.push({ pathname: '/work/[id]', params: { id: work.id } })} style={{ width, gap: 9 }}>
    <View style={{ height: width * 1.4, borderRadius: 18, overflow: 'hidden', backgroundColor: c.raised, borderWidth: 1, borderColor: c.border }}>
      <Image source={safeMediaUrl(work.coverImage)} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={reducedMotion ? 0 : 180} recyclingKey={work.id} />
      <View style={{ position: 'absolute', left: 8, bottom: 8, backgroundColor: '#0c0a07dd', borderRadius: 7, paddingHorizontal: 8, paddingVertical: 4 }}><Text style={{ color: c.goldLight, fontSize: 9, fontFamily: f.semibold }}>{work.format === 'prose' ? 'STORY' : 'COMIC'}</Text></View>
      {progress !== undefined && <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 3, backgroundColor: c.border }}><View style={{ height: 3, width: `${Math.max(0, Math.min(100, progress))}%`, backgroundColor: c.gold }} /></View>}
    </View>
    <Text style={{ fontFamily: f.title, color: c.text, fontSize: 14 }} numberOfLines={2}>{work.title}</Text><View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Text style={[type.small, { flexShrink: 1 }]} numberOfLines={1}>{work.authorName}</Text><VerificationBadge user={badgeSnapshot(work.authorVerifiedType, work.authorVerified)} size={12} /></View>
  </MotionPressable>;
}
