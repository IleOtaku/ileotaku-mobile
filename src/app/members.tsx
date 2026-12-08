import { useCallback, useEffect, useState, type ComponentProps } from 'react';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, FadeInDown, ReduceMotion, useAnimatedProps, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { router, useFocusEffect, type Href } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { useExperience } from '@/providers/Experience';
import { hasPlatinum } from '@/lib/accountPreferences';
import { hasPaidPlatinum, monthlyCredits, type Credits } from '@/lib/members';
import { useColors, fonts as f } from '@/lib/theme';
import { Button, Label, Notice, type } from '@/components/ui';
import { MotionPressable, Reveal } from '@/components/Motion';
import { HoloCard } from '@/components/members/HoloCard';
import { ObaCrown } from '@/components/flair/FlairName';
import { MEMBERSHIP_LIMITS, obaActiveNow } from '@/shared/oba';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const minutes = (s: number) => s % 60 === 0 ? `${s / 60}-minute` : `${s}-second`;
const longDate = (iso?: string | null) => iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '';

/** The members hub: your card, what's left this month, and every perk with a way to use it now. */
export default function Members() {
  const c = useColors(), { user, profile } = useSession(), { width } = useWindowDimensions();
  const [credits, setCredits] = useState<Credits | null>(null);
  const uid = user?.uid, paid = hasPaidPlatinum(profile), obaUntil = profile?.obaUntil;
  useFocusEffect(useCallback(() => {
    if (!uid || !paid) return;
    let live = true;
    void monthlyCredits(uid, { obaUntil }).then(next => { if (live) setCredits(next); });
    return () => { live = false; };
  }, [obaUntil, paid, uid]));
  if (!user || !profile) return <Notice title="Sign in to see your membership." action="Step inside" onAction={() => router.push('/auth')} />;
  const oba = obaActiveNow(profile), member = hasPlatinum(profile) || !!profile.isFounder || !!profile.isAdmin;
  if (!member) return <ScrollView contentContainerStyle={{ padding: 24, gap: 18, paddingBottom: 80 }}>
    <Reveal><Label>THE MEMBERS HUB</Label><Text style={[type.title, { marginTop: 10 }]}>More of everything<Text style={{ color: c.gold }}>.</Text></Text><Text style={[type.body, { marginTop: 8 }]}>Platinum and Oba members manage everything here: monthly chapter credits, early access, offline reading, premium covers and, for Oba, the flair that makes people look twice.</Text></Reveal>
    <Button title="See Platinum" onPress={() => router.push('/pricing')} />
    <Button secondary title="👑 Meet Oba" onPress={() => router.push('/pricing')} />
  </ScrollView>;
  const limits = oba ? MEMBERSHIP_LIMITS.oba : MEMBERSHIP_LIMITS.platinum, complimentary = !paid;
  const until = oba ? profile.obaUntil : profile.platinumUntil;
  const cardWidth = Math.min(width - 48, 420);
  const perks: { icon: ComponentProps<typeof Ionicons>['name']; title: string; body: string; to?: Href; cta?: string }[] = [
    { icon: 'book-outline', title: `${limits.credits.toLocaleString()} credits a month`, body: 'Unlock premium chapters without spending coins.', to: '/(tabs)/library', cta: 'Find something to read' },
    { icon: 'time-outline', title: 'Early access', body: 'Read new chapters before everyone else when creators release them early.', to: '/(tabs)/library', cta: 'Browse' },
    { icon: 'cloud-download-outline', title: 'Offline library', body: 'Download chapters and read them with no connection.', to: '/saved', cta: 'Your saved things' },
    { icon: 'shield-checkmark-outline', title: 'No ads, anywhere', body: 'No ads on any screen or in the reader, for as long as you’re a member.' },
    { icon: 'color-palette-outline', title: 'Reader themes', body: 'Midnight, Sakura, Matrix and more, from the reader’s settings.', to: '/settings', cta: 'Reader appearance' },
    { icon: 'timer-outline', title: `${minutes(limits.storySeconds)} stories`, body: `Longer stories than free accounts (${MEMBERSHIP_LIMITS.free.storySeconds}s).`, to: '/story-create', cta: 'Post a story' },
    { icon: 'mic-outline', title: `${minutes(limits.voiceSeconds)} voice notes`, body: 'Say it all in one voice note.', to: '/messages', cta: 'Open messages' },
    { icon: 'diamond-outline', title: 'Flair packs', body: 'Limited packs like Christmas 2026, and packs made by creators. Yours to wear for good.', to: '/packs', cta: 'Open the pack store' },
    ...(oba ? [{ icon: 'sparkles-outline' as const, title: 'Presence', body: 'Your animated name, aura, crown, profile entrance and live-comment arrivals.', to: '/flair' as Href, cta: 'Open the flair studio' }] : []),
  ];
  return <ScrollView contentContainerStyle={{ padding: 24, gap: 26, paddingBottom: 90 }}>
    <Reveal><Label>YOUR MEMBERSHIP</Label></Reveal>
    <View style={{ alignItems: 'center' }}>
      <HoloCard width={cardWidth} colors={oba ? ['#2a1d06', '#5c4310', '#1a1206'] : ['#1d2328', '#3a4650', '#15191d']} foil={oba ? '#ffd76a' : '#cfe3f0'}>
        <View style={{ flex: 1, justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{oba ? <ObaCrown size={22} /> : <Ionicons name="diamond" size={20} color="#cfe3f0" />}<Text style={{ color: oba ? '#ffd76a' : '#e6f2fa', fontFamily: f.title, fontSize: 24, letterSpacing: 2 }}>{oba ? 'OBA' : 'PLATINUM'}</Text></View>
            <Text style={{ color: '#ffffff99', fontFamily: f.semibold, fontSize: 10, letterSpacing: 2 }}>ÍLÉOTAKU</Text>
          </View>
          <View style={{ gap: 4 }}>
            <Text style={{ color: '#fff', fontFamily: f.title, fontSize: 19 }} numberOfLines={1}>{profile.displayName}</Text>
            <Text style={{ color: '#ffffffaa', fontFamily: f.body, fontSize: 11 }}>{complimentary ? 'Complimentary membership' : until ? `Paid through ${longDate(until)}` : ''}</Text>
          </View>
        </View>
      </HoloCard>
      <Text style={[type.small, { marginTop: 12 }]}>Drag the card to tilt it.</Text>
    </View>
    {!complimentary && <Button secondary title="Add time" onPress={() => router.push('/pricing')} />}
    {credits && <CreditsRing credits={credits} />}
    <View style={{ gap: 12 }}>
      <Label>YOUR PERKS</Label>
      {perks.map((perk, i) => <Animated.View key={perk.title} entering={FadeInDown.delay(80 + i * 55).springify().damping(17).reduceMotion(ReduceMotion.System)}>
        <MotionPressable disabled={!perk.to} accessibilityLabel={perk.cta ? `${perk.title}: ${perk.cta}` : perk.title} onPress={() => { if (perk.to) router.push(perk.to); }} style={{ flexDirection: 'row', gap: 14, padding: 16, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
          <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: `${c.gold}1f`, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={perk.icon} size={20} color={c.gold} /></View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: c.text, fontFamily: f.title, fontSize: 15 }}>{perk.title}</Text>
            <Text style={type.small}>{perk.body}</Text>
            {perk.cta && <Text style={{ color: c.goldLight, fontFamily: f.semibold, fontSize: 11, marginTop: 2 }}>{perk.cta} →</Text>}
          </View>
        </MotionPressable>
      </Animated.View>)}
    </View>
    {!oba && <Button title="👑 Become Oba" onPress={() => router.push('/pricing')} />}
  </ScrollView>;
}

/** Credits left this month as a ring that fills in when the screen opens. */
function CreditsRing({ credits }: { credits: Credits }) {
  const c = useColors(), { reducedMotion } = useExperience();
  const size = 150, stroke = 12, r = (size - stroke) / 2, around = 2 * Math.PI * r;
  const share = credits.allowance > 0 ? credits.left / credits.allowance : 0;
  const fill = useSharedValue(reducedMotion ? share : 0);
  useEffect(() => { fill.set(withDelay(250, withTiming(share, { duration: reducedMotion ? 0 : 1100, easing: Easing.out(Easing.cubic) }))); }, [fill, reducedMotion, share]);
  const arc = useAnimatedProps(() => ({ strokeDashoffset: around * (1 - fill.get()) }));
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20, padding: 20, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.raised} strokeWidth={stroke} fill="none" />
        <AnimatedCircle cx={size / 2} cy={size / 2} r={r} stroke={c.gold} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${around} ${around}`} animatedProps={arc} />
      </Svg>
      <Text style={{ color: c.text, fontFamily: f.title, fontSize: 30 }}>{credits.left.toLocaleString()}</Text>
      <Text style={type.small}>credits left</Text>
    </View>
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={{ color: c.text, fontFamily: f.title, fontSize: 15 }}>{Math.min(credits.used, credits.allowance).toLocaleString()} of {credits.allowance.toLocaleString()} used</Text>
      <Text style={type.small}>Credits refresh on the 1st. Chapters you unlock with them are yours for good, and your credits pay the creators you read.</Text>
    </View>
  </View>;
}
