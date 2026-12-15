import { useEffect, useId, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, interpolate, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Stop } from 'react-native-svg';
import { useFlair } from '@/lib/flair';
import { FxSprite } from './FxSprite';
import { useExperience } from '@/providers/Experience';
import type { AuraEffect } from '@/shared/oba';
import type { PackAuraItem } from '@/shared/packs';

type Motion = 'orbit' | 'rise' | 'flicker' | 'none' | 'snow';
// Particles are Ileotaku's own drawings (src/shared/fxArt.ts), never emoji.
const PARTICLES: Record<AuraEffect, { sprites: string[]; count: number; motion: Motion }> = {
  halo: { sprites: ['spark', 'sparkle'], count: 3, motion: 'orbit' },
  embers: { sprites: ['ember', 'ember', 'spark'], count: 6, motion: 'rise' },
  petals: { sprites: ['petal', 'blossom', 'petal'], count: 4, motion: 'orbit' },
  lightning: { sprites: ['bolt'], count: 3, motion: 'flicker' },
  stars: { sprites: ['star', 'spark', 'sparkle'], count: 5, motion: 'orbit' },
  kente: { sprites: ['kenteCrown'], count: 1, motion: 'none' },
};
const KENTE = ['#d4a843', '#1f8a4c', '#d4a843', '#c0392b', '#111111'];

export interface AuraLook { aura: AuraEffect; accent: string; packAura?: PackAuraItem }

/** Wraps an avatar in its owner's aura, if they have one. Everyone else's avatar is unchanged. */
export function AuraFor({ uid, size, children }: { uid: string | null | undefined; size: number; children: ReactNode }) {
  const flair = useFlair(uid);
  if (!flair?.auraOn) return <>{children}</>;
  return <AuraFrame look={flair} size={size}>{children}</AuraFrame>;
}

/**
 * A turning ring of light, a breathing glow and particles (orbiting petals, rising embers, falling
 * snow, crackling lightning). Native, so it runs on the UI thread at 60fps; tiny avatars get the
 * ring only, and it holds still for people who ask for reduced motion.
 */
export function AuraFrame({ look, size, children }: { look: AuraLook; size: number; children: ReactNode }) {
  const { reducedMotion } = useExperience();
  const id = useId().replace(/[^A-Za-z0-9]/g, '');
  const pack = look.packAura;
  const spec = pack
    ? { sprites: pack.particles, count: pack.motion === 'snow' ? 6 : Math.max(3, pack.particles.length + 1), motion: pack.motion as Motion }
    : PARTICLES[look.aura] ?? PARTICLES.halo;
  const accent = pack ? pack.ring[0] ?? look.accent : look.accent;
  const second = pack ? pack.ring[1] ?? accent : accent;
  const spin = useSharedValue(0), breathe = useSharedValue(0), zap = useSharedValue(1), loop = useSharedValue(0);
  const fast = !pack && look.aura === 'lightning', slow = (!pack && look.aura === 'kente') || pack?.motion === 'snow';
  useEffect(() => {
    if (reducedMotion) return;
    const linear = { easing: Easing.linear, reduceMotion: ReduceMotion.System };
    spin.set(withRepeat(withTiming(1, { duration: fast ? 1200 : slow ? 6500 : 3000, ...linear }), -1));
    breathe.set(withRepeat(withSequence(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.sin) })), -1));
    loop.set(withRepeat(withTiming(1, { duration: spec.motion === 'rise' ? 2200 : spec.motion === 'snow' ? 3200 : spec.motion === 'flicker' ? 1800 : 5000, ...linear }), -1));
    if (fast) zap.set(withRepeat(withSequence(withTiming(0.3, { duration: 40 }), withTiming(1, { duration: 500 }), withTiming(0.5, { duration: 40 }), withTiming(1, { duration: 600 })), -1));
    return () => { [spin, breathe, loop, zap].forEach(cancelAnimation); };
  }, [breathe, fast, loop, reducedMotion, slow, spec.motion, spin, zap]);
  const ring = useAnimatedStyle(() => ({ opacity: zap.get(), transform: [{ rotate: `${spin.get() * 360}deg` }] }));
  const glow = useAnimatedStyle(() => ({ opacity: interpolate(breathe.get(), [0, 1], [0.5, 1]), transform: [{ scale: interpolate(breathe.get(), [0, 1], [0.95, 1.06]) }] }));
  const ringSize = size * 1.16 + 3, stroke = Math.max(2, size * 0.045), r = (ringSize - stroke) / 2, circumference = 2 * Math.PI * r;
  const glowSize = size * 1.55;
  const kente = !pack && look.aura === 'kente';
  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: glowSize, height: glowSize, left: (size - glowSize) / 2, top: (size - glowSize) / 2 }, glow]}>
      <Svg width={glowSize} height={glowSize}><Defs><RadialGradient id={`r${id}`} cx="50%" cy="50%" r="50%"><Stop offset="0.55" stopColor={second} stopOpacity={0.5} /><Stop offset="1" stopColor={second} stopOpacity={0} /></RadialGradient></Defs><Circle cx={glowSize / 2} cy={glowSize / 2} r={glowSize / 2} fill={`url(#r${id})`} /></Svg>
    </Animated.View>
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: ringSize, height: ringSize, left: (size - ringSize) / 2, top: (size - ringSize) / 2 }, ring]}>
      <Svg width={ringSize} height={ringSize}>
        <Defs><LinearGradient id={`l${id}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={accent} /><Stop offset="0.3" stopColor={second} stopOpacity={0.05} /><Stop offset="0.5" stopColor={accent} /><Stop offset="0.8" stopColor={second} stopOpacity={0.05} /><Stop offset="1" stopColor={accent} /></LinearGradient></Defs>
        {kente
          ? Array.from({ length: 15 }, (_, i) => <Circle key={i} cx={ringSize / 2} cy={ringSize / 2} r={r} stroke={KENTE[i % KENTE.length]} strokeWidth={stroke} fill="none" strokeDasharray={[circumference / 15, circumference]} strokeDashoffset={-i * circumference / 15} />)
          : <Circle cx={ringSize / 2} cy={ringSize / 2} r={r} stroke={`url(#l${id})`} strokeWidth={stroke} fill="none" />}
      </Svg>
    </Animated.View>
    {children}
    {size >= 28 && !reducedMotion && Array.from({ length: spec.count }, (_, i) => <Particle key={i} i={i} n={spec.count} motion={spec.motion} token={spec.sprites[i % spec.sprites.length]} accent={accent} second={second} size={size} loop={loop} />)}
    {size >= 28 && reducedMotion && spec.motion === 'none' && <Particle i={0} n={1} motion="none" token={spec.sprites[0]} accent={accent} second={second} size={size} loop={loop} />}
  </View>;
}

/** Deterministic scatter, so particles don't jump around between renders. */
const scatter = (i: number) => { const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };

function Particle({ i, n, motion, token, accent, second, size, loop }: { i: number; n: number; motion: Motion; token: string | undefined; accent: string; second: string; size: number; loop: SharedValue<number> }) {
  const box = motion === 'none' ? Math.max(12, size * 0.4) : motion === 'snow' ? Math.max(8, size * 0.17) : Math.max(9, size * 0.22);
  const animated = useAnimatedStyle(() => {
    const t = (loop.get() + i / n) % 1;
    if (motion === 'orbit') {
      // A tilted 3D orbit: particles swing in front of the picture (bigger, bright) and slip
      // behind it (smaller, fading out) instead of circling flat on top of the face.
      const a = t * Math.PI * 2, radius = size * 0.66, x0 = Math.cos(a) * radius, y0 = Math.sin(a) * radius * 0.36;
      const tilt = -0.38, x = x0 * Math.cos(tilt) - y0 * Math.sin(tilt), y = x0 * Math.sin(tilt) + y0 * Math.cos(tilt), z = Math.sin(a);
      return { opacity: z > -0.1 ? 1 : Math.max(0, 1 + (z + 0.1) * 3.5), transform: [{ perspective: 300 }, { translateX: x }, { translateY: y }, { scale: 0.62 + 0.5 * (z + 1) / 2 }, { rotateY: `${t * 720}deg` }] };
    }
    if (motion === 'rise') {
      // Up the sides of the ring, left and right in turn, never across the wearer's face.
      const dx = (i % 2 ? 1 : -1) * size * (0.36 + Math.floor(i / 2) * 0.07);
      return { opacity: t < 0.2 ? t * 5 : 1 - (t - 0.2) / 0.8, transform: [{ translateX: dx }, { translateY: size * 0.4 - t * size * 0.95 }, { scale: 0.5 + t * 0.6 }, { rotate: `${Math.sin(t * Math.PI * 3 + i) * 14}deg` }] };
    }
    if (motion === 'snow') {
      const dx = (i - n / 2) * size * 0.2 + Math.sin(t * Math.PI * 4 + i) * size * 0.05;
      return { opacity: t < 0.15 ? t / 0.15 : t > 0.85 ? (1 - t) / 0.15 : 1, transform: [{ translateX: dx }, { translateY: -size * 0.55 + t * size * 1.1 }, { rotate: `${t * 240 + i * 40}deg` }] };
    }
    if (motion === 'flicker') {
      const on = t < 0.12 || (t >= 0.5 && t < 0.62);
      const deg = i * 120 + (t >= 0.5 ? 60 : 0), a = (deg * Math.PI) / 180, radius = size * 0.56;
      return { opacity: on ? 1 : 0, transform: [{ translateX: Math.cos(a) * radius }, { translateY: Math.sin(a) * radius }, { rotate: `${deg + 90}deg` }] };
    }
    const bob = Math.sin(t * Math.PI * 2 * 2);
    return { opacity: 1, transform: [{ translateY: -size * 0.62 + bob * 2 }, { rotate: `${bob * 8}deg` }] };
  });
  const jitter = scatter(i) * 0.3 + 0.85, px = box * jitter;
  return <Animated.View pointerEvents="none" accessible={false} style={[{ position: 'absolute', width: px, height: px }, animated]}>
    <FxSprite token={token} size={px} accent={accent} second={second} />
  </Animated.View>;
}
