import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown, ReduceMotion, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { useExperience } from '@/providers/Experience';
import { myCreatorPacks, submitPack, type MyCreatorPack } from '@/lib/flair';
import { canReceiveGifts } from '@/lib/gifts';
import { CREATOR_SHARE_BPS } from '@/lib/payouts';
import { readableError } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { Avatar } from '@/components/Avatar';
import { Button, Label, Notice, type } from '@/components/ui';
import { MotionPressable, Reveal } from '@/components/Motion';
import { AuraFrame } from '@/components/flair/Aura';
import { StyledName } from '@/components/flair/FlairName';
import { Entrance } from '@/components/flair/Entrance';
import {
  CREATOR_AURA_MOTIONS, CREATOR_ENTRANCE_STYLES, CREATOR_NAME_STYLES, CREATOR_PACK_PRICE_COINS, STYLE_LABELS, isEmojiToken, validCreatorPackDraft,
  type PackAuraMotion, type PackEntranceStyle, type PackNameStyle,
} from '@/shared/packs';

const SWATCHES = ['#ff3b3b', '#ff8a3d', '#ffd76a', '#2ecc71', '#3fe0b0', '#4da3ff', '#9b6bff', '#ff6bd6', '#ffffff', '#c9d6e8'];
const EMOJI_IDEAS = ['✨', '🔥', '🌸', '⚡', '💎', '🌙', '⭐', '🦋', '🍥', '🐉', '👑', '💜', '🌊', '🍀', '🎵', '🪷'];
const HEX = /^#[0-9a-f]{6}$/i;

function Card({ title, children, delay }: { title: string; children: ReactNode; delay: number }) {
  const c = useColors();
  return <Animated.View entering={FadeInDown.delay(delay).springify().damping(17).reduceMotion(ReduceMotion.System)} style={{ gap: 14, padding: 18, borderRadius: 22, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }}>
    <Text style={[type.label, { color: c.gold }]}>{title.toUpperCase()}</Text>{children}
  </Animated.View>;
}

function Input({ label, value, onChange, max, placeholder }: { label: string; value: string; onChange: (v: string) => void; max: number; placeholder?: string }) {
  const c = useColors();
  return <View style={{ gap: 6 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={type.small}>{label}</Text><Text style={[type.small, { fontSize: 10 }]}>{value.length}/{max}</Text></View>
    <TextInput value={value} onChangeText={onChange} maxLength={max} placeholder={placeholder} placeholderTextColor={c.dim} accessibilityLabel={label} style={{ color: c.text, fontFamily: f.body, fontSize: 15, borderRadius: 14, borderWidth: 1, borderColor: c.border, padding: 13, backgroundColor: c.bg }} />
  </View>;
}

function Choices<T extends string>({ label, options, value, onChange }: { label: string; options: readonly T[]; value: T; onChange: (v: T) => void }) {
  const c = useColors();
  return <View style={{ gap: 8 }}><Text style={type.small}>{label}</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{options.map(o => <MotionPressable key={o} accessibilityRole="button" accessibilityState={{ selected: value === o }} onPress={() => onChange(o)} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: value === o ? c.gold : c.border, backgroundColor: value === o ? `${c.gold}22` : c.raised }}>
      <Text style={{ fontFamily: f.semibold, fontSize: 13, color: value === o ? c.text : c.muted }}>{STYLE_LABELS[o] ?? o}</Text>
    </MotionPressable>)}</View>
  </View>;
}

function Colours({ label, value, onChange, min, max }: { label: string; value: string[]; onChange: (v: string[]) => void; min: number; max: number }) {
  const c = useColors(), [active, setActive] = useState(0), [hex, setHex] = useState('');
  const setAt = (i: number, colour: string) => onChange(value.map((v, j) => (j === i ? colour : v)));
  return <View style={{ gap: 10 }}><Text style={type.small}>{label}</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
      {value.map((colour, i) => <View key={i}>
        <MotionPressable accessibilityRole="button" accessibilityLabel={`Colour ${i + 1}, ${colour}`} accessibilityState={{ selected: active === i }} onPress={() => { setActive(i); setHex(colour); }} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colour, borderWidth: 3, borderColor: active === i ? c.text : 'transparent' }} />
        {value.length > min ? <MotionPressable accessibilityRole="button" accessibilityLabel={`Remove colour ${i + 1}`} onPress={() => { onChange(value.filter((_, j) => j !== i)); setActive(0); }} style={{ position: 'absolute', right: -5, top: -5, width: 18, height: 18, borderRadius: 9, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="close" size={12} color={c.muted} /></MotionPressable> : null}
      </View>)}
      {value.length < max ? <MotionPressable accessibilityRole="button" onPress={() => { onChange([...value, '#ffffff']); setActive(value.length); }} style={{ height: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderStyle: 'dashed', borderColor: c.border, justifyContent: 'center' }}><Text style={type.small}>+ colour</Text></MotionPressable> : null}
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{SWATCHES.map(s => <MotionPressable key={s} accessibilityRole="button" accessibilityLabel={`Use ${s}`} onPress={() => setAt(active, s)} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: s, borderWidth: 1, borderColor: '#ffffff22' }} />)}</View>
    <TextInput value={hex} onChangeText={t => { const v = t.trim(); setHex(v); if (HEX.test(v)) setAt(active, v.toLowerCase()); }} autoCapitalize="none" autoCorrect={false} maxLength={7} placeholder="Or type a hex colour, like #9b6bff" placeholderTextColor={c.dim} accessibilityLabel="Hex colour" style={{ color: c.text, fontFamily: f.body, fontSize: 14, borderRadius: 12, borderWidth: 1, borderColor: hex && !HEX.test(hex) ? c.danger : c.border, padding: 11, backgroundColor: c.bg }} />
  </View>;
}

function Emojis({ label, value, onChange, max }: { label: string; value: string[]; onChange: (v: string[]) => void; max: number }) {
  const c = useColors(), [typed, setTyped] = useState('');
  const add = (raw: string) => {
    const t = raw.trim();
    if (!t) return;
    if (!isEmojiToken(t)) { Alert.alert('One emoji at a time', 'Each particle is a single emoji.'); return; }
    if (value.length >= max) return;
    onChange([...value, t]); setTyped('');
  };
  return <View style={{ gap: 10 }}><Text style={type.small}>{label}</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
      {value.map((e, i) => <MotionPressable key={`${e}-${i}`} accessibilityRole="button" accessibilityLabel={`Remove ${e}`} onPress={() => onChange(value.filter((_, j) => j !== i))} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, borderWidth: 1, borderColor: `${c.gold}66`, backgroundColor: `${c.gold}18` }}><Text style={{ fontSize: 20 }}>{e}</Text></MotionPressable>)}
      {value.length < max ? <TextInput value={typed} onChangeText={setTyped} onSubmitEditing={() => add(typed)} returnKeyType="done" placeholder="type an emoji" placeholderTextColor={c.dim} accessibilityLabel={`${label}: add an emoji`} style={{ minWidth: 120, color: c.text, fontFamily: f.body, fontSize: 14, borderRadius: 12, borderWidth: 1, borderColor: c.border, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: c.bg }} /> : null}
    </View>
    {value.length < max ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>{EMOJI_IDEAS.map(e => <MotionPressable key={e} accessibilityRole="button" accessibilityLabel={`Add ${e}`} onPress={() => add(e)} style={{ padding: 6, borderRadius: 10 }}><Text style={{ fontSize: 22 }}>{e}</Text></MotionPressable>)}</View> : null}
  </View>;
}

const STATUS: Record<string, { text: string; tone: 'green' | 'danger' | 'muted' }> = { approved: { text: 'ON SALE', tone: 'green' }, rejected: { text: 'NOT APPROVED', tone: 'danger' }, pending: { text: 'IN REVIEW', tone: 'muted' }, delisted: { text: 'OFF SALE', tone: 'muted' } };

/** Monetised creators design a flair pack, watch it live on their own name, and send it for review. */
export default function PackCreate() {
  const c = useColors(), { user, profile } = useSession(), { reducedMotion } = useExperience();
  const [name, setName] = useState(''), [tagline, setTagline] = useState('');
  const [nameLabel, setNameLabel] = useState(''), [nameStyle, setNameStyle] = useState<PackNameStyle>('flow'), [nameColors, setNameColors] = useState(['#9b6bff', '#4da3ff', '#3fe0b0']);
  const [auraLabel, setAuraLabel] = useState(''), [ring, setRing] = useState(['#9b6bff', '#3fe0b0']), [particles, setParticles] = useState(['✨', '💜']), [motion, setMotion] = useState<PackAuraMotion>('orbit');
  const [entLabel, setEntLabel] = useState(''), [entStyle, setEntStyle] = useState<PackEntranceStyle>('burst'), [entEmojis, setEntEmojis] = useState(['✨', '💜', '⭐']), [banner, setBanner] = useState('');
  const [sending, setSending] = useState(false), [playing, setPlaying] = useState(false), [mine, setMine] = useState<MyCreatorPack[]>([]);
  const uid = user?.uid;
  const reload = useCallback(() => { if (uid) void myCreatorPacks(uid).then(setMine).catch(() => setMine([])); }, [uid]);
  useFocusEffect(reload);
  const tilt = useSharedValue(0);
  // The preview card turns over a little each time the design changes, so you see it react.
  const design = `${nameStyle}${nameColors.join()}${ring.join()}${particles.join()}${motion}`;
  useEffect(() => {
    if (reducedMotion) return;
    tilt.value = withSequence(withTiming(9, { duration: 140 }), withSpring(0, { damping: 9, stiffness: 140 }));
  }, [design, reducedMotion, tilt]);
  const tiltStyle = useAnimatedStyle(() => ({ transform: [{ perspective: 900 }, { rotateY: `${tilt.value}deg` }, { rotateX: `${tilt.value * -0.4}deg` }] }));
  if (!user || !profile) return <Notice title="Sign in to build a pack." action="Step inside" onAction={() => router.push('/auth')} />;
  const sells = canReceiveGifts(profile), display = profile.displayName || 'Your name';
  const nameItem = { packId: 'draft', label: nameLabel || 'Name', style: nameStyle, colors: nameColors };
  const auraItem = { packId: 'draft', label: auraLabel || 'Aura', ring, particles: particles.length ? particles : ['✨'], motion };
  const entItem = { packId: 'draft', label: entLabel || 'Entrance', style: entStyle, emojis: entEmojis.length ? entEmojis : ['✨'], ...(banner ? { banner } : {}) };
  const accent = nameColors[0] ?? '#9b6bff';
  const send = async () => {
    const checked = validCreatorPackDraft({ name, tagline, items: { name: { label: nameLabel, style: nameStyle, colors: nameColors }, aura: { label: auraLabel, ring, particles, motion }, entrance: { label: entLabel, style: entStyle, emojis: entEmojis, banner } } });
    if (!checked.ok) { Alert.alert('Almost there', checked.message); return; }
    setSending(true);
    try { await submitPack(checked.draft); Alert.alert('Sent for review', 'We’ll let you know when it’s on sale.'); reload(); }
    catch (e) { Alert.alert('Couldn’t send it', readableError(e)); }
    finally { setSending(false); }
  };
  return <>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 22, gap: 18, paddingBottom: 100 }}>
      <Reveal><Label>MAKE A FLAIR PACK</Label><Text style={[type.title, { marginTop: 8 }]}>Design it. Sell it<Text style={{ color: c.gold }}>.</Text></Text>
        <Text style={[type.body, { marginTop: 6 }]}>A name effect, an aura and an entrance. Platinum and Oba members buy it for {CREATOR_PACK_PRICE_COINS.toLocaleString()} coins, the same as every creator pack, and you earn {Math.round(CREATOR_SHARE_BPS.flairPackSale / 100)}% of each sale after VAT and fees. Every pack is checked before it goes on sale.</Text></Reveal>
      {!sells ? <View style={{ padding: 14, borderRadius: 16, backgroundColor: c.raised, flexDirection: 'row', gap: 10 }}><Ionicons name="information-circle-outline" size={18} color={c.gold} /><Text style={[type.small, { flex: 1 }]}>Selling packs is for monetised creators. You can design one now; you’ll be able to send it once your account is monetised.</Text></View> : null}
      <Animated.View style={tiltStyle}>
        <LinearGradient colors={[`${accent}44`, c.surface, c.bg]} style={{ borderRadius: 28, padding: 26, alignItems: 'center', gap: 14, borderWidth: 1, borderColor: `${accent}66` }}>
          <AuraFrame look={{ aura: 'halo', accent, packAura: auraItem }} size={96}><Avatar name={display} uri={profile.photoURL} size={96} /></AuraFrame>
          <StyledName look={{ name: 'gold', accent, packName: nameItem }} style={{ fontFamily: f.title, fontSize: 26 }}>{display}</StyledName>
          <Text style={{ fontFamily: f.title, color: c.text, fontSize: 15 }}>{name || 'Your pack'}</Text>
          <Button secondary title="▶ Play the entrance" onPress={() => setPlaying(true)} />
        </LinearGradient>
      </Animated.View>
      <Card title="The pack" delay={0}>
        <Input label="Pack name" value={name} onChange={setName} max={40} placeholder="Midnight Bloom" />
        <Input label="One line about it (optional)" value={tagline} onChange={setTagline} max={120} placeholder="Purple petals for the night readers." />
      </Card>
      <Card title="Name effect" delay={60}>
        <Input label="Title" value={nameLabel} onChange={setNameLabel} max={24} placeholder="Violet Flow" />
        <Choices label="Style" options={CREATOR_NAME_STYLES} value={nameStyle} onChange={setNameStyle} />
        <Colours label="Colours (2 to 4)" value={nameColors} onChange={setNameColors} min={2} max={4} />
      </Card>
      <Card title="Aura" delay={120}>
        <Input label="Title" value={auraLabel} onChange={setAuraLabel} max={24} placeholder="Night Petals" />
        <Colours label="Ring colours (2)" value={ring} onChange={setRing} min={2} max={2} />
        <Emojis label="Particles (1 to 4 emoji)" value={particles} onChange={setParticles} max={4} />
        <Choices label="Motion" options={CREATOR_AURA_MOTIONS} value={motion} onChange={setMotion} />
      </Card>
      <Card title="Entrance" delay={180}>
        <Input label="Title" value={entLabel} onChange={setEntLabel} max={24} placeholder="Bloom Burst" />
        <Choices label="Style" options={CREATOR_ENTRANCE_STYLES} value={entStyle} onChange={setEntStyle} />
        <Emojis label="Emoji (1 to 5)" value={entEmojis} onChange={setEntEmojis} max={5} />
        <Input label="Banner (optional)" value={banner} onChange={setBanner} max={40} placeholder="The night has arrived" />
      </Card>
      <Button title="Send for review" loading={sending} disabled={!sells} onPress={() => { void send(); }} />
      {mine.length > 0 ? <View style={{ gap: 10 }}>
        <Text style={type.heading}>Your packs</Text>
        {mine.map(p => {
          const s = STATUS[p.status] ?? { text: p.status.toUpperCase(), tone: 'muted' as const }, tone = s.tone === 'green' ? c.green : s.tone === 'danger' ? c.danger : c.muted;
          return <View key={p.id} style={{ padding: 14, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: p.accent ?? c.gold }} /><Text style={{ flex: 1, fontFamily: f.semibold, color: c.text }}>{p.name}</Text><Text style={{ fontFamily: f.semibold, fontSize: 10, letterSpacing: 1, color: tone }}>{s.text}</Text></View>
            {p.status === 'approved' ? <Text style={type.small}>{p.sales ?? 0} sold · {(p.priceCoins ?? CREATOR_PACK_PRICE_COINS).toLocaleString()} coins</Text> : null}
            {p.status === 'rejected' && p.rejectionReason ? <Text style={type.small}>{p.rejectionReason}</Text> : null}
          </View>;
        })}
      </View> : null}
    </ScrollView>
    {playing ? <Entrance flair={{ uid: user.uid, oba: false, accent, name: 'gold', aura: 'halo', entrance: 'crown', packName: nameItem, packAura: auraItem, packEntrance: entItem, nameOn: true, auraOn: true, entranceOn: true }} name={display} photoURL={profile.photoURL} onDone={() => setPlaying(false)} /> : null}
  </>;
}
