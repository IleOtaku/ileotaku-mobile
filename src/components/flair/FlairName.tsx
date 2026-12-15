import { useEffect, useId, useState, type ReactNode } from 'react';
import { Text, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedProps, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, LinearGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useFlair } from '@/lib/flair';
import { fonts as f } from '@/lib/theme';
import { useExperience } from '@/providers/Experience';
import type { NameEffect } from '@/shared/oba';
import type { PackNameItem } from '@/shared/packs';
import { FxSprite } from './FxSprite';

const AnimatedRect = Animated.createAnimatedComponent(Rect);

/** How each name effect paints: a moving gradient (stops repeat so the loop is seamless), or a
 * glow / glitch drawn with text shadows. Mirrors the website's .oba-name-* and .pack-name-*. */
type Paint =
  | { kind: 'gradient'; stops: string[]; duration: number; hard?: boolean; diagonal?: boolean; glow?: string; flicker?: boolean; pulse?: boolean; twinkle?: boolean }
  | { kind: 'neon'; color: string }
  | { kind: 'glitch' };

const OBA_PAINT: Record<NameEffect, (accent: string) => Paint> = {
  gold: () => ({ kind: 'gradient', stops: ['#b8860b', '#ffd76a', '#fff4c2', '#ffd76a', '#b8860b'], duration: 3200, glow: '#ffd76a' }),
  aurora: () => ({ kind: 'gradient', stops: ['#3fe0b0', '#5aa9ff', '#9b6bff', '#ff6bd6', '#3fe0b0'], duration: 5000, glow: '#5aa9ff' }),
  fire: () => ({ kind: 'gradient', stops: ['#ff3d00', '#ff8a3d', '#ffd76a', '#ff8a3d', '#ff3d00'], duration: 2000, glow: '#ff6a00', flicker: true }),
  sakura: () => ({ kind: 'gradient', stops: ['#e05a8a', '#ffc2e0', '#fff0f6', '#ffc2e0', '#e05a8a'], duration: 4500, glow: '#ff9ccc' }),
  kente: () => ({ kind: 'gradient', stops: ['#d4a843', '#d4a843', '#1f8a4c', '#d4a843', '#c0392b', '#111111'], duration: 2500, hard: true }),
  neon: accent => ({ kind: 'neon', color: accent }),
  glitch: () => ({ kind: 'glitch' }),
};

function packPaint(item: PackNameItem): Paint {
  const c = item.colors, c1 = c[0] ?? '#d4a843', c2 = c[1] ?? c1, c3 = c[2] ?? c1, c4 = c[3] ?? c2;
  switch (item.style) {
    case 'shimmer': return { kind: 'gradient', stops: [c1, c2, '#ffffff', c2, c3, c1], duration: 2400, glow: c2 };
    case 'pulse': return { kind: 'gradient', stops: [c1, c2, c3, c4, c1], duration: 5000, glow: c1, pulse: true };
    case 'lights': return { kind: 'gradient', stops: [c1, c2, c3, c4], duration: 1600, hard: true, glow: '#ffd76a', twinkle: true };
    case 'candycane': return { kind: 'gradient', stops: ['#ff3b3b', '#ffffff', '#ff3b3b', '#ffffff'], duration: 1200, hard: true, diagonal: true, glow: '#ff3b3b' };
    default: return { kind: 'gradient', stops: [c1, c2, c3, c4, c1], duration: 4000, glow: c1 };
  }
}

export interface NameLook { name: NameEffect; accent: string; packName?: PackNameItem }

/**
 * A display name in its owner's flair: an Oba member's effect or a pack's, then the pack badge and
 * the Oba crown. Everyone else gets the plain text in `style`, exactly as before.
 */
export function FlairName({ uid, children, style, numberOfLines = 1, crown = true }: { uid: string | null | undefined; children: string; style?: StyleProp<TextStyle>; numberOfLines?: number; crown?: boolean }) {
  const flair = useFlair(uid);
  if (!flair?.nameOn) return <Text style={style} numberOfLines={numberOfLines}>{children}</Text>;
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 }}>
    <StyledName look={flair} style={style}>{children}</StyledName>
    {flair.packName?.badge ? <Bob><View accessible accessibilityLabel={`${flair.packName.label} badge`}><FxSprite token={flair.packName.badge} size={15} accent={flair.packName.colors[0]} second={flair.packName.colors[1]} /></View></Bob> : null}
    {crown && flair.oba ? <ObaCrown size={14} /> : null}
  </View>;
}

/** Just the styled text: previews, the flair studio and the entrance screen. */
export function StyledName({ look, style, children }: { look: NameLook; style?: StyleProp<TextStyle>; children: string }) {
  const paint = look.packName ? packPaint(look.packName) : OBA_PAINT[look.name]?.(look.accent) ?? OBA_PAINT.gold(look.accent);
  if (paint.kind === 'neon') return <NeonText color={paint.color} style={style}>{children}</NeonText>;
  if (paint.kind === 'glitch') return <GlitchText style={style}>{children}</GlitchText>;
  return <GradientText paint={paint} style={style}>{children}</GradientText>;
}

function useLoop(duration: number) {
  const { reducedMotion } = useExperience();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reducedMotion) { t.set(0); return; }
    t.set(0);
    t.set(withRepeat(withTiming(1, { duration, easing: Easing.linear, reduceMotion: ReduceMotion.System }), -1, false));
    return () => cancelAnimation(t);
  }, [duration, reducedMotion, t]);
  return { t, reducedMotion };
}

function GradientText({ paint, style, children }: { paint: Extract<Paint, { kind: 'gradient' }>; style?: StyleProp<TextStyle>; children: string }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const id = useId().replace(/[^A-Za-z0-9]/g, '');
  const { t, reducedMotion } = useLoop(paint.duration);
  const glow = useSharedValue(1);
  useEffect(() => {
    if (reducedMotion || !(paint.flicker || paint.pulse || paint.twinkle)) { glow.set(1); return; }
    glow.set(paint.pulse
      ? withRepeat(withSequence(withTiming(0.55, { duration: 1100 }), withTiming(1, { duration: 1100 })), -1)
      : paint.twinkle ? withRepeat(withSequence(withTiming(0.7, { duration: 550 }), withTiming(1, { duration: 550 })), -1)
        : withRepeat(withSequence(withTiming(0.86, { duration: 60 }), withTiming(1, { duration: 700 }), withTiming(0.92, { duration: 60 }), withTiming(1, { duration: 700 })), -1));
    return () => cancelAnimation(glow);
  }, [glow, paint.flicker, paint.pulse, paint.twinkle, reducedMotion]);
  const flat = (Array.isArray(style) ? Object.assign({}, ...style.flat(5).filter(Boolean)) : style ?? {}) as TextStyle;
  const fontSize = flat.fontSize ?? 15, fontFamily = flat.fontFamily ?? f.title;
  // Hard (striped) gradients tile at a fixed pixel width; smooth ones span the whole name.
  const period = box ? (paint.hard ? Math.max(24, fontSize * 2.2) : Math.max(box.w, 1)) : 1;
  const sweep = useAnimatedProps(() => ({ x: -t.get() * period }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.get() }));
  const stops = paint.stops, n = stops.length;
  // The stops repeat once per period across a rect `copies` periods wide; sliding it left by one
  // period lands on an identical picture, so the loop is seamless.
  const copies = box ? Math.ceil(box.w / period) + 1 : 2;
  const gradientStops: { offset: number; color: string }[] = [];
  for (let copy = 0; copy < copies; copy++) stops.forEach((color, i) => {
    if (paint.hard) gradientStops.push({ offset: (copy + i / n) / copies, color }, { offset: (copy + (i + 1) / n) / copies, color });
    else gradientStops.push({ offset: (copy + i / (n - 1)) / copies, color });
  });
  return <View style={{ flexShrink: 1 }}>
    <Text accessibilityRole="text" numberOfLines={1} onLayout={e => { const { width, height } = e.nativeEvent.layout; if (!box || Math.abs(box.w - width) > 0.5 || Math.abs(box.h - height) > 0.5) setBox({ w: width, h: height }); }}
      style={[style, { color: box ? 'transparent' : (stops[1] ?? stops[0]) }]}>{children}</Text>
    {box && <>
      {paint.glow && <Animated.Text pointerEvents="none" numberOfLines={1} style={[style, { position: 'absolute', left: 0, top: 0, color: `${paint.glow}26`, textShadowColor: `${paint.glow}aa`, textShadowRadius: Math.max(6, fontSize * 0.45), textShadowOffset: { width: 0, height: 0 } }, glowStyle]}>{children}</Animated.Text>}
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0 }, paint.flicker || paint.twinkle ? glowStyle : null]}>
        <Svg width={box.w} height={box.h}>
          <Defs>
            <LinearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2={paint.diagonal ? '1' : '0'}>
              {gradientStops.map((s, i) => <Stop key={i} offset={s.offset} stopColor={s.color} />)}
            </LinearGradient>
            <ClipPath id={`c${id}`}>
              <SvgText x={0} y={box.h / 2 + fontSize * 0.35} fontSize={fontSize} fontFamily={fontFamily} letterSpacing={flat.letterSpacing}>{children}</SvgText>
            </ClipPath>
          </Defs>
          <AnimatedRect clipPath={`url(#c${id})`} animatedProps={sweep} y={0} width={period * copies} height={box.h} fill={`url(#g${id})`} />
        </Svg>
      </Animated.View>
    </>}
  </View>;
}

function NeonText({ color, style, children }: { color: string; style?: StyleProp<TextStyle>; children: string }) {
  const { reducedMotion } = useExperience();
  const o = useSharedValue(1);
  useEffect(() => {
    if (reducedMotion) return;
    o.set(withRepeat(withSequence(withTiming(1, { duration: 1260 }), withTiming(0.55, { duration: 40 }), withTiming(1, { duration: 40 }), withTiming(0.9, { duration: 800 }), withTiming(1, { duration: 860 })), -1));
    return () => cancelAnimation(o);
  }, [o, reducedMotion]);
  const animated = useAnimatedStyle(() => ({ opacity: o.get() }));
  return <Animated.Text numberOfLines={1} style={[style, { color: '#ffffff', textShadowColor: color, textShadowRadius: 12, textShadowOffset: { width: 0, height: 0 } }, animated]}>{children}</Animated.Text>;
}

function GlitchText({ style, children }: { style?: StyleProp<TextStyle>; children: string }) {
  const { reducedMotion } = useExperience();
  const j = useSharedValue(0);
  useEffect(() => {
    if (reducedMotion) return;
    j.set(withRepeat(withSequence(withTiming(0, { duration: 480 }), withTiming(1, { duration: 30 }), withTiming(-1, { duration: 30 }), withTiming(0, { duration: 30 }), withTiming(0, { duration: 900 }), withTiming(-1, { duration: 30 }), withTiming(0.6, { duration: 30 }), withTiming(0, { duration: 30 }), withTiming(0, { duration: 840 })), -1));
    return () => cancelAnimation(j);
  }, [j, reducedMotion]);
  const red = useAnimatedStyle(() => ({ transform: [{ translateX: 1.5 + j.get() * 2 }] }));
  const cyan = useAnimatedStyle(() => ({ transform: [{ translateX: -1.5 - j.get() * 2 }] }));
  const main = useAnimatedStyle(() => ({ transform: [{ translateX: j.get() * 0.8 }, { skewX: `${j.get() * -8}deg` }] }));
  return <View style={{ flexShrink: 1 }}>
    <Animated.Text numberOfLines={1} style={[style, { position: 'absolute', left: 0, top: 0, color: '#ff2d55', opacity: 0.85 }, red]}>{children}</Animated.Text>
    <Animated.Text numberOfLines={1} style={[style, { position: 'absolute', left: 0, top: 0, color: '#00e5ff', opacity: 0.85 }, cyan]}>{children}</Animated.Text>
    <Animated.Text numberOfLines={1} style={[style, { color: '#ffffff' }, main]}>{children}</Animated.Text>
  </View>;
}

function Bob({ children }: { children: ReactNode }) {
  const { reducedMotion } = useExperience();
  const b = useSharedValue(0);
  useEffect(() => {
    if (reducedMotion) return;
    b.set(withRepeat(withSequence(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.sin) }), withTiming(-1, { duration: 1300, easing: Easing.inOut(Easing.sin) })), -1, true));
    return () => cancelAnimation(b);
  }, [b, reducedMotion]);
  const animated = useAnimatedStyle(() => ({ transform: [{ translateY: -Math.abs(b.get()) * 2 }, { rotate: `${b.get() * 7}deg` }] }));
  return <Animated.View style={animated}>{children}</Animated.View>;
}

export function ObaCrown({ size = 14 }: { size?: number }) {
  return <Bob><MaterialCommunityIcons accessibilityLabel="Oba" name="crown" size={size} color="#ffd76a" style={{ textShadowColor: '#ffd76acc', textShadowRadius: 6, textShadowOffset: { width: 0, height: 0 } }} /></Bob>;
}
