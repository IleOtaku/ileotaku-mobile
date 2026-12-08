import { useEffect, useRef } from 'react';
import { Modal, Pressable, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, interpolate, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { LinearGradient } from 'expo-linear-gradient';
import { Avatar } from '@/components/Avatar';
import { useExperience } from '@/providers/Experience';
import { fonts as f } from '@/lib/theme';
import { ENTRANCES } from '@/shared/oba';
import type { ResolvedFlair } from '@/shared/packs';
import { AuraFrame } from './Aura';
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
  const glyphs = pack ? pack.emojis : kind === 'crown' ? ['✦', '✨', '👑', '✦'] : kind === 'thunder' ? ['⚡'] : kind === 'petals' ? ['🌸', '🌸', '✿', '🌺'] : kind === 'drums' ? ['🥁'] : ['✨', '🔥', '✦'];
  const accent = pack ? '#ffd76a' : flair.accent;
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
        {!reducedMotion && Array.from({ length: count }, (_, i) => <Bit key={i} i={i} n={count} kind={kind} glyph={kind === 'sleigh' && i % 3 ? '❄️' : glyphs[i % glyphs.length] ?? '✦'} width={width} height={height} progress={progress} accent={accent} />)}
        {!reducedMotion && kind === 'drums' && [0, 1, 2].map(i => <Ripple key={i} i={i} progress={progress} accent={accent} width={width} height={height} />)}
        {!reducedMotion && (kind === 'dragon' || kind === 'sleigh') && <Crosser emoji={kind === 'dragon' ? '🐉' : '🛷🦌🦌'} progress={progress} width={width} height={height} />}
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', inset: 0, backgroundColor: '#fffbe8' }, flashStyle]} />
        <View pointerEvents="none" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 }}>
          {!reducedMotion && <Portal accent={accent} second={pack ? accent : flair.accent} card={card} progress={progress} />}
          <Animated.View style={[{ alignItems: 'center', gap: 16 }, cardStyle]}>
            {kind === 'sleigh' && <Text style={{ fontSize: 44, marginBottom: -26, zIndex: 2, transform: [{ rotate: '-12deg' }] }}>🎅</Text>}
            {kind === 'crown' && <Animated.Text style={[{ fontSize: 46, marginBottom: -20, zIndex: 2 }, crownStyle]}>👑</Animated.Text>}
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

function Bit({ i, n, kind, glyph, width, height, progress, accent }: { i: number; n: number; kind: Kind; glyph: string; width: number; height: number; progress: SharedValue<number>; accent: string }) {
  const r1 = rand(i, 1), r2 = rand(i, 2), r3 = rand(i, 3);
  // Each bit sits at its own depth: near ones are bigger, brighter and quicker, far ones small and dim.
  const depth = kind === 'thunder' || kind === 'drums' ? 1 : 0.45 + rand(i, 4) * 1.1;
  const size = (kind === 'thunder' ? 54 + r1 * 30 : kind === 'drums' ? 46 : 18 + r2 * 22) * depth, dim = 0.45 + 0.55 * Math.min(1, depth);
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
    return { opacity: (t > 0 && t < 1 ? (t < 0.1 ? t * 10 : 1) : 0) * dim, transform: [{ perspective: 400 }, { translateX: r2 * (width - size) + sway }, { translateY: -50 + t * (height + 100) }, { rotateX: `${t * 300 * r1}deg` }, { rotateY: `${t * 360 * (r3 - 0.5)}deg` }, { rotate: `${t * 360 * (r3 - 0.5)}deg` }] };
  });
  return <Animated.Text accessible={false} style={[{ position: 'absolute', left: 0, top: 0, fontSize: size, color: accent, textShadowColor: accent, textShadowRadius: kind === 'crown' ? 8 : 0, textShadowOffset: { width: 0, height: 0 } }, style]}>{glyph}</Animated.Text>;
}

function Ripple({ i, progress, accent, width, height }: { i: number; progress: SharedValue<number>; accent: string; width: number; height: number }) {
  const d = Math.min(width, height) * 0.9;
  const style = useAnimatedStyle(() => { const t = (progress.get() * 3 + i / 3) % 1; return { opacity: (1 - t) * 0.7, transform: [{ scale: 0.2 + t }] }; });
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: (width - d) / 2, top: (height - d) / 2, width: d, height: d, borderRadius: d / 2, borderWidth: 3, borderColor: accent }, style]} />;
}

function Crosser({ emoji, progress, width, height }: { emoji: string; progress: SharedValue<number>; width: number; height: number }) {
  const style = useAnimatedStyle(() => { const t = Math.min(1, progress.get() / 0.55); return { opacity: t < 1 ? 1 : 0, transform: [{ translateX: -200 + t * (width + 400) }, { translateY: height * 0.22 + Math.sin(t * Math.PI * 2) * 30 }, { rotate: `${Math.sin(t * Math.PI * 2) * -8}deg` }] }; });
  return <Animated.Text accessible={false} style={[{ position: 'absolute', left: 0, top: 0, fontSize: emoji.length > 2 ? 46 : 90 }, style]}>{emoji}</Animated.Text>;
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
