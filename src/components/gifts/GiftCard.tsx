import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useExperience } from '@/providers/Experience';
import { fonts as f } from '@/lib/theme';
import { GIFTER_LEVELS, giftById, giftLabel, type GiftStamp } from '@/shared/gifts';

/** "Lv 3 · Patron", shown wherever a gift appears. */
export function GifterLevelChip({ level }: { level: number }) {
  if (!level) return null;
  const title = GIFTER_LEVELS.find(l => l.level === level)?.title ?? '';
  const hot = level >= 6;
  return <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: hot ? '#ffd76a' : '#ffffff1a' }}><Text style={{ color: hot ? '#1a1408' : '#ffd76a', fontFamily: f.title, fontSize: 9, letterSpacing: 0.5 }}>LV {level} · {title.toUpperCase()}</Text></View>;
}

/** How a gift looks inside a comment thread or chat: its colours, emoji, combo and the sender's note. */
export function GiftCard({ gift, note }: { gift: GiftStamp; note?: string }) {
  const { reducedMotion } = useExperience();
  const def = giftById(gift.id);
  const [c1, c2] = def?.colors ?? ['#b8860b', '#ffd76a'];
  const big = gift.tier === 'legend' || gift.tier === 'mythic';
  const shine = useSharedValue(0), w = useSharedValue(260);
  useEffect(() => {
    if (!big || reducedMotion) return;
    shine.set(withRepeat(withTiming(1, { duration: 2400, easing: Easing.linear }), -1));
    return () => cancelAnimation(shine);
  }, [big, reducedMotion, shine]);
  const sweep = useAnimatedStyle(() => ({ transform: [{ translateX: -120 + shine.get() * (w.get() + 240) }, { rotate: '20deg' }] }));
  const text = note ?? gift.note;
  return <LinearGradient onLayout={e => w.set(e.nativeEvent.layout.width)} colors={[`${c1}dd`, `${c2}99`]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: '#ffffff26', marginTop: 4 }}>
    {big && <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: -40, bottom: -40, width: 60, backgroundColor: '#ffffff33' }, sweep]} />}
    <Text style={{ fontSize: 38 }}>{gift.emoji}</Text>
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={{ color: '#fff', fontFamily: f.title, fontSize: 14, textShadowColor: '#0008', textShadowRadius: 4 }}>sent {giftLabel(gift, gift.quantity)}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Text style={{ color: '#ffffffcc', fontFamily: f.semibold, fontSize: 11 }}>🪙 {(gift.coins * gift.quantity).toLocaleString()}</Text><GifterLevelChip level={gift.gifterLevel} /></View>
      {!!text && <Text style={{ color: '#fff', fontFamily: f.body, fontSize: 12 }}>“{text}”</Text>}
    </View>
  </LinearGradient>;
}
