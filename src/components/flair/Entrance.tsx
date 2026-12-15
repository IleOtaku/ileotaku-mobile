import { useEffect, useRef } from 'react';
import { Modal, Pressable, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, { Easing, FadeIn, FadeOut, interpolate, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { LinearGradient } from 'expo-linear-gradient';
import { Avatar } from '@/components/Avatar';
import { useExperience } from '@/providers/Experience';
import { fonts as f } from '@/lib/theme';
import { lightningBranch, lightningPath } from '@/shared/fxArt';
import { ENTRANCES } from '@/shared/oba';
import type { ResolvedFlair } from '@/shared/packs';
import { AuraFrame } from './Aura';
import { FxSprite } from './FxSprite';
import { ObaCrown, StyledName } from './FlairName';

const played = new Set<string>();
/** Each person's entrance plays once per app session per profile, like the website. */
export function entrancePlayed(key: string) { return played.has(key); }
export function markEntrancePlayed(key: string) { played.add(key); }

const rand = (i: number, salt = 0) => { const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); };

type Kind = 'crown' | 'thunder' | 'petals' | 'drums' | 'dragon' | 'rain' | 'burst' | 'sweep' | 'sleigh';

/**
 * The arrival an Oba member (or a pack wearer) makes when someone opens their profile: a coronation,
 * a thunderclap, a petal storm, talking drums, a dragon crossing the screen, or a pack's rain,
 * burst, sweep or Christmas sleigh. Tap anywhere to skip.
 */
export function Entrance({ flair, name, photoURL, onDone }: { flair: ResolvedFlair; name: string; photoURL?: string | null; onDone: () => void }) {
  const { reducedMotion, haptic } = useExperience();
  const { width, height } = useWindowDimensions();
  const pack = flair.packEntrance;
  const kind: Kind = pack ? pack.style : flair.entrance;
  // Ileotaku's own drawings (src/shared/fxArt.ts); a pack's older emoji map to the matching sprite.
  const sprites = pack ? (pack.emojis.length ? pack.emojis : ['sparkle']) : kind === 'crown' ? ['coin', 'sparkle', 'coin', 'spark'] : kind === 'thunder' ? ['bolt'] : kind === 'petals' ? ['petal', 'blossom', 'petal', 'petal'] : kind === 'drums' ? ['drum'] : ['sparkle', 'ember', 'spark'];
  const accent = pack ? '#ffd76a' : flair.accent;
  const second = pack ? flair.packAura?.ring[1] ?? flair.packName?.colors[1] ?? accent : accent;
  const progress = useSharedValue(0), flash = useSharedValue(0), card = useSharedValue(0), shake = useSharedValue(0);
  const done = useRef(false);
  const finish = () => { if (done.current) return; done.current = true; onDone(); };
  useEffect(() => {
    haptic('success');
    const total = reducedMotion ? 1600 : kind === 'sleigh' || kind === 'dragon' ? 3600 : 3000;
    const cardDelay = reducedMotion ? 0 : kind === 'dragon' ? 900 : kind === 'sleigh' ? 1100 : kind === 'thunder' ? 150 : 350;
    progress.set(withTiming(1, { duration: total, easing: Easing.linear, reduceMotion: ReduceMotion.Never }, ok => { if (ok) scheduleOnRN(finish); }));
    card.set(withDelay(cardDelay, withSpring(1, { damping: 14, stiffness: 200, reduceMotion: ReduceMotion.System })));
    if (!reducedMotion && kind === 'thunder') flash.set(withSequence(withTiming(1, { duration: 70 }), withTiming(0.1, { duration: 120 }), withTiming(0.8, { duration: 60 }), withTiming(0, { duration: 500 })));
    if (!reducedMotion && (kind === 'drums' || kind === 'thunder')) shake.set(withDelay(kind === 'thunder' ? 60 : 300, withRepeat(withSequence(withTiming(1, { duration: 60 }), withTiming(-1, { duration: 60 }), withTiming(0, { duration: 60 })), kind === 'drums' ? 6 : 3)));
    // finish is stable for this mount; the animation runs once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The card swings in on a 3D hinge (a coronation drops from above, a dragon or sleigh swings in from
  // the side), then hovers, turning gently, while the rest of the entrance plays out.
  const hinge = kind === 'crown' ? 'x' : 'y', from = kind === 'crown' ? -78 : kind === 'dragon' || kind === 'sleigh' ? -105 : kind === 'thunder' || kind === 'burst' ? 0 : 88;
  const cardStyle = useAnimatedStyle(() => {
    const k = card.get(), hover = Math.sin(progress.get() * Math.PI * 4) * 7 * Math.min(1, k);
    return {
      opacity: Math.min(1, k * 1.4),
      transform: [{ perspective: 1000 }, { translateX: shake.get() * 8 }, { translateY: interpolate(k, [0, 1], [kind === 'crown' ? -80 : 24, 0]) },
        { rotateX: `${hinge === 'x' ? interpolate(k, [0, 1], [from, 0]) : hover * 0.35}deg` }, { rotateY: `${hinge === 'y' ? interpolate(k, [0, 1], [from, 0]) + hover : hover}deg` },
        { scale: interpolate(k, [0, 1], [kind === 'thunder' || kind === 'burst' ? 1.5 : 0.6, 1]) }, { rotate: `${shake.get() * (kind === 'drums' ? 2 : 0)}deg` }],
    };
  });
  // The crown turns on its own axis as it lands.
  const crownStyle = useAnimatedStyle(() => ({ transform: [{ perspective: 500 }, { rotateY: `${(1 - card.get()) * 720}deg` }] }));
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.get() }));
  const veil = useAnimatedStyle(() => ({ opacity: interpolate(progress.get(), [0, 0.06, 0.9, 1], [0, 1, 1, 0]) }));
  const count = kind === 'burst' ? 22 : kind === 'drums' ? 4 : kind === 'thunder' ? 5 : 18;
  const label = pack?.label ?? ENTRANCES.find(e => e.id === flair.entrance)?.label ?? 'Entrance';
  return <Modal transparent visible statusBarTranslucent animationType="none" onRequestClose={finish}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${name} has arrived. Tap to continue.`} onPress={finish} style={{ flex: 1 }}>
      <Animated.View style={[{ flex: 1 }, veil]}>
        <LinearGradient colors={kind === 'sleigh' ? ['#0b1f3acc', '#0c0a07f2'] : [`${accent}33`, '#0c0a07f0', '#0c0a07fa']} style={{ position: 'absolute', inset: 0 }} />
        {!reducedMotion && <Rays accent={kind === 'sleigh' ? '#ffd76a' : accent} progress={progress} width={width} height={height} />}
        {!reducedMotion && kind === 'thunder' && [0, 1, 2].map(i => <Strike key={i} i={i} progress={progress} accent={accent} width={width} height={height} />)}
        {!reducedMotion && Array.from({ length: count }, (_, i) => <Bit key={i} i={i} n={count} kind={kind} token={kind === 'sleigh' && i % 3 ? 'snowflake' : sprites[i % sprites.length]} width={width} height={height} progress={progress} accent={accent} second={second} />)}
        {!reducedMotion && kind === 'drums' && [0, 1, 2].map(i => <Ripple key={i} i={i} progress={progress} accent={accent} width={width} height={height} />)}
        {!reducedMotion && kind === 'dragon' && <Dragon progress={progress} width={width} height={height} accent={accent} />}
        {!reducedMotion && kind === 'sleigh' && <Sleigh progress={progress} width={width} height={height} />}
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', inset: 0, backgroundColor: '#fffbe8' }, flashStyle]} />
        <View pointerEvents="none" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 }}>
          {!reducedMotion && <Portal accent={accent} second={pack ? accent : flair.accent} card={card} progress={progress} />}
          <Animated.View style={[{ alignItems: 'center', gap: 16 }, cardStyle]}>
            {kind === 'sleigh' && <View style={{ marginBottom: -30, zIndex: 2, transform: [{ rotate: '-12deg' }] }}><FxSprite token="hat" size={56} /></View>}
            {kind === 'crown' && <Animated.View style={[{ marginBottom: -24, zIndex: 2 }, crownStyle]}><FxSprite token="crown" size={72} accent={accent} /></Animated.View>}
            {kind !== 'crown' && kind !== 'sleigh' && !pack && <FxSprite token={ENTRANCES.find(e => e.id === flair.entrance)?.sprite} size={34} accent={accent} />}
            <AuraFrame look={flair} size={112}><Avatar name={name} uri={photoURL} size={112} /></AuraFrame>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
              <StyledName look={flair} style={{ fontFamily: f.title, fontSize: 30 }}>{name}</StyledName>
              {flair.oba && <ObaCrown size={22} />}
            </View>
            <Text style={{ color: '#f5ede0cc', fontFamily: f.semibold, fontSize: 12, letterSpacing: 3 }}>HAS ARRIVED</Text>
            {pack?.banner ? <Text style={{ color: kind === 'sleigh' ? '#ff6b6b' : accent, fontFamily: f.title, fontSize: 15, letterSpacing: 4, textAlign: 'center', textShadowColor: '#000', textShadowRadius: 8 }}>{pack.banner.toUpperCase()}</Text> : null}
            <Animated.Text entering={FadeIn.delay(900)} exiting={FadeOut} style={{ color: '#f5ede066', fontFamily: f.body, fontSize: 11, marginTop: 8 }}>{flair.oba ? 'Oba' : 'Flair pack'} · {label}</Animated.Text>
          </Animated.View>
        </View>
      </Animated.View>
    </Pressable>
  </Modal>;
}

function Bit({ i, n, kind, token, width, height, progress, accent, second }: { i: number; n: number; kind: Kind; token: string | undefined; width: number; height: number; progress: SharedValue<number>; accent: string; second: string }) {
  const r1 = rand(i, 1), r2 = rand(i, 2), r3 = rand(i, 3);
  // Each bit sits at its own depth: near ones are bigger, brighter and quicker, far ones small and dim.
  const depth = kind === 'thunder' || kind === 'drums' ? 1 : 0.45 + rand(i, 4) * 1.1;
  const size = (kind === 'thunder' ? 40 + r1 * 24 : kind === 'drums' ? 64 : kind === 'crown' ? 22 + r2 * 20 : 18 + r2 * 22) * depth, dim = 0.45 + 0.55 * Math.min(1, depth);
  const style = useAnimatedStyle(() => {
    const p = progress.get();
    if (kind === 'burst') {
      const t = Math.min(1, Math.max(0, (p - 0.04) / 0.5)), a = (i / n) * Math.PI * 2 + r1 * 0.4, dist = t * (Math.min(width, height) * (0.35 + r2 * 0.25));
      // Bursts fly out toward the viewer, growing as they come.
      return { opacity: (t < 0.85 ? 1 : (1 - t) / 0.15) * dim, transform: [{ perspective: 400 }, { translateX: width / 2 - size / 2 + Math.cos(a) * dist }, { translateY: height / 2 - size / 2 + Math.sin(a) * dist }, { scale: 0.4 + t * (1 + depth * 1.6) }, { rotateY: `${t * 540 * r3}deg` }, { rotate: `${t * r3 * 360}deg` }] };
    }
    if (kind === 'sweep' || kind === 'petals') {
      const t = Math.min(1, Math.max(0, (p - r1 * 0.35) / (0.6 / Math.sqrt(depth))));
      return { opacity: t > 0 && t < 1 ? dim : 0, transform: [{ perspective: 400 }, { translateX: -60 + t * (width + 120) }, { translateY: r2 * height * 0.9 + (kind === 'petals' ? Math.sin(t * Math.PI * 3 + i) * 40 + t * 80 : 0) }, { rotateX: `${t * 420 * (r1 + 0.3)}deg` }, { rotateY: `${t * 300 * r2}deg` }, { rotate: `${t * 540 * (r3 - 0.5)}deg` }] };
    }
    if (kind === 'thunder') {
      const on = (p > r1 * 0.3 && p < r1 * 0.3 + 0.05) || (p > 0.45 + r2 * 0.3 && p < 0.5 + r2 * 0.3);
      return { opacity: on ? 1 : 0, transform: [{ translateX: r2 * (width - size) }, { translateY: r3 * height * 0.7 }, { rotate: `${(r1 - 0.5) * 40}deg` }] };
    }
    if (kind === 'drums') {
      const beat = Math.abs(Math.sin(p * Math.PI * 8 + i));
      const x = i % 2 ? width - size - 24 : 24, y = i < 2 ? height * 0.18 : height * 0.74;
      return { opacity: 1, transform: [{ translateX: x }, { translateY: y }, { scale: 0.9 + beat * 0.35 }, { rotate: `${(beat - 0.5) * 16}deg` }] };
    }
    // crown, dragon trail, rain, sleigh snow: fall from the top.
    const slow = kind === 'sleigh' ? 1.1 : 0.75;
    const t = Math.min(1, Math.max(0, (p - r1 * 0.45) / (slow / Math.sqrt(depth))));
    const sway = kind === 'sleigh' ? Math.sin(t * Math.PI * 4 + i) * 16 : 0;
    // Coins spin flat on their edge as they fall; everything else tumbles.
    const coin = kind === 'crown' && i % 2 === 0;
    return { opacity: (t > 0 && t < 1 ? (t < 0.1 ? t * 10 : 1) : 0) * dim, transform: [{ perspective: 400 }, { translateX: r2 * (width - size) + sway }, { translateY: -50 + t * (height + 100) }, { rotateX: `${coin ? 0 : t * 300 * r1}deg` }, { rotateY: `${coin ? t * 1440 * (0.6 + r3) : t * 360 * (r3 - 0.5)}deg` }, { rotate: `${coin ? 0 : t * 360 * (r3 - 0.5)}deg` }] };
  });
  return <Animated.View pointerEvents="none" accessible={false} style={[{ position: 'absolute', left: 0, top: 0, width: size, height: size }, style]}>
    <FxSprite token={token} size={size} accent={accent} second={second} />
  </Animated.View>;
}

function Ripple({ i, progress, accent, width, height }: { i: number; progress: SharedValue<number>; accent: string; width: number; height: number }) {
  const d = Math.min(width, height) * 0.9;
  const style = useAnimatedStyle(() => { const t = (progress.get() * 3 + i / 3) % 1; return { opacity: (1 - t) * 0.7, transform: [{ scale: 0.2 + t }] }; });
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: (width - d) / 2, top: (height - d) / 2, width: d, height: d, borderRadius: d / 2, borderWidth: 3, borderColor: accent }, style]} />;
}

/** The flight path shared by the dragon and the sleigh: left to right across the top third, swaying. */
function flight(t: number, width: number, height: number) {
  'worklet';
  return { x: -200 + t * (width + 400), y: height * 0.22 + Math.sin(t * Math.PI * 2) * 30, tilt: Math.cos(t * Math.PI * 2) * -10 };
}

/** A serpent dragon: a head and a body of jade scales, each following the head along the same path. */
function Dragon({ progress, width, height, accent }: { progress: SharedValue<number>; width: number; height: number; accent: string }) {
  const segments = 14;
  return <>{Array.from({ length: segments }, (_, k) => { const i = segments - 1 - k; return <DragonPart key={i} i={i} last={i === segments - 1} progress={progress} width={width} height={height} accent={accent} />; })}</>;
}

function DragonPart({ i, last, progress, width, height, accent }: { i: number; last: boolean; progress: SharedValue<number>; width: number; height: number; accent: string }) {
  const head = i === 0, size = head ? 120 : Math.max(28, 78 - i * 3.5);
  const style = useAnimatedStyle(() => {
    const t = Math.min(1.2, progress.get() / 0.55) - i * 0.028;
    const { x, y, tilt } = flight(Math.max(0, t), width, height);
    // A ripple runs down the body so it swims rather than slides.
    const wave = head ? 0 : Math.sin(t * Math.PI * 6 - i * 0.7) * 10;
    return { opacity: t > 0 && t < 1.05 ? 1 : 0, transform: [{ translateX: x - size / 2 }, { translateY: y - size / 2 + wave }, { rotate: `${tilt + (last ? -90 : 0)}deg` }] };
  });
  return <Animated.View pointerEvents="none" accessible={false} style={[{ position: 'absolute', left: 0, top: 0, width: size, height: size }, style]}>
    <FxSprite token={head ? 'dragon' : last ? 'leaf' : 'dragonScale'} size={size} accent={accent} />
  </Animated.View>;
}

/** The Christmas sleigh crossing the sky, trailing gold sparkles. */
function Sleigh({ progress, width, height }: { progress: SharedValue<number>; width: number; height: number }) {
  const style = useAnimatedStyle(() => {
    const t = Math.min(1, progress.get() / 0.55), { x, y, tilt } = flight(t, width, height);
    return { opacity: t < 1 ? 1 : 0, transform: [{ translateX: x - 70 }, { translateY: y - 70 }, { rotate: `${tilt}deg` }, { scaleX: -1 }] };
  });
  return <>
    {Array.from({ length: 8 }, (_, i) => <SleighSpark key={i} i={i} progress={progress} width={width} height={height} />)}
    <Animated.View pointerEvents="none" accessible={false} style={[{ position: 'absolute', left: 0, top: 0, width: 140, height: 140 }, style]}><FxSprite token="sleigh" size={140} /></Animated.View>
  </>;
}

function SleighSpark({ i, progress, width, height }: { i: number; progress: SharedValue<number>; width: number; height: number }) {
  const size = 22 - i * 1.6;
  const style = useAnimatedStyle(() => {
    const t = Math.min(1, progress.get() / 0.55) - (i + 1) * 0.035, { x, y } = flight(Math.max(0, t), width, height);
    return { opacity: t > 0 && t < 0.98 ? 1 - i / 9 : 0, transform: [{ translateX: x - 60 - size / 2 }, { translateY: y + 30 - size / 2 + Math.sin(i * 1.7) * 10 }, { rotate: `${t * 400 + i * 30}deg` }] };
  });
  return <Animated.View pointerEvents="none" accessible={false} style={[{ position: 'absolute', left: 0, top: 0 }, style]}><FxSprite token="sparkle" size={size} accent="#ffd76a" /></Animated.View>;
}

/** A real forked lightning strike (drawn, not an emoji) that cracks down twice. */
function Strike({ i, progress, accent, width, height }: { i: number; progress: SharedValue<number>; accent: string; width: number; height: number }) {
  const w = 120, h = height * 0.78, x = [0.12, 0.62, 0.36][i]! * width, at = [0.03, 0.09, 0.2][i]!;
  const main = lightningPath(i * 7 + 3, w, h, 10), branch = lightningBranch(i * 7 + 3, w, h);
  const style = useAnimatedStyle(() => {
    const p = progress.get(), on = (p > at && p < at + 0.05) || (p > at + 0.4 && p < at + 0.43);
    return { opacity: on ? 1 : 0 };
  });
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x - w / 2, top: 0, width: w, height: h }, style]}>
    <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      <Path d={main} stroke={accent} strokeOpacity={0.35} strokeWidth={14} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <Path d={main} stroke={accent} strokeWidth={5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <Path d={main} stroke="#ffffff" strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <Path d={branch} stroke="#ffffff" strokeOpacity={0.8} strokeWidth={1.5} fill="none" strokeLinejoin="round" />
    </Svg>
  </Animated.View>;
}

/** Slow-turning rays of light behind the avatar. */
function Rays({ accent, progress, width, height }: { accent: string; progress: SharedValue<number>; width: number; height: number }) {
  const d = Math.max(width, height) * 1.4, n = 18;
  const wedges = Array.from({ length: n }, (_, i) => {
    const a0 = (i / n) * Math.PI * 2, a1 = a0 + Math.PI / n * 0.7, r = d / 2, c = d / 2;
    return `M${c} ${c} L${c + Math.cos(a0) * r} ${c + Math.sin(a0) * r} L${c + Math.cos(a1) * r} ${c + Math.sin(a1) * r}Z`;
  }).join(' ');
  const style = useAnimatedStyle(() => ({ opacity: interpolate(progress.get(), [0, 0.1, 0.85, 1], [0, 0.55, 0.55, 0]), transform: [{ rotate: `${progress.get() * 40}deg` }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: (width - d) / 2, top: height * 0.45 - d / 2, width: d, height: d }, style]}>
    <Svg width={d} height={d}><Path d={wedges} fill={accent} fillOpacity={0.14} /></Svg>
  </Animated.View>;
}

/** A glowing portal laid flat on a tilted floor under the avatar, spinning as they arrive. */
function Portal({ accent, second, card, progress }: { accent: string; second: string; card: SharedValue<number>; progress: SharedValue<number> }) {
  const d = 230;
  const floor = useAnimatedStyle(() => ({ opacity: Math.min(1, card.get()) * interpolate(progress.get(), [0.85, 1], [1, 0], 'clamp'), transform: [{ translateY: 64 }, { perspective: 700 }, { rotateX: '72deg' }, { scale: 0.3 + card.get() * 0.7 }, { rotate: `${progress.get() * 540}deg` }] }));
  const inner = useAnimatedStyle(() => ({ transform: [{ rotate: `${-progress.get() * 900}deg` }, { scale: 0.62 + Math.sin(progress.get() * Math.PI * 6) * 0.04 }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: d, height: d, borderRadius: d / 2, alignItems: 'center', justifyContent: 'center' }, floor]}>
    <LinearGradient colors={[`${accent}00`, `${accent}55`, `${second}22`, `${accent}00`]} style={{ position: 'absolute', width: d, height: d, borderRadius: d / 2 }} />
    <View style={{ position: 'absolute', width: d, height: d, borderRadius: d / 2, borderWidth: 3, borderColor: accent, borderStyle: 'dashed', opacity: 0.9 }} />
    <Animated.View style={[{ width: d, height: d, borderRadius: d / 2, borderWidth: 2, borderColor: second, borderStyle: 'dotted', shadowColor: accent, shadowOpacity: 0.9, shadowRadius: 16 }, inner]} />
  </Animated.View>;
}
