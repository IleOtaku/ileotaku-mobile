import { useState, type ReactNode } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useSession } from '@/providers/Session';
import { useExperience } from '@/providers/Experience';
import { useFlairRecord, saveFlair } from '@/lib/flair';
import { readableError } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { Avatar } from '@/components/Avatar';
import { Button, Label, Notice, type } from '@/components/ui';
import { MotionPressable, Reveal } from '@/components/Motion';
import { FxSprite } from '@/components/flair/FxSprite';
import { AuraFrame } from '@/components/flair/Aura';
import { ObaCrown, StyledName } from '@/components/flair/FlairName';
import { Entrance } from '@/components/flair/Entrance';
import { ObaShowcase } from '@/components/flair/ObaShowcase';
import { ACCENTS, AURAS, DEFAULT_FLAIR, ENTRANCES, NAME_EFFECTS, obaActiveNow, type AuraEffect, type EntranceEffect, type NameEffect } from '@/shared/oba';
import { resolveFlair } from '@/shared/packs';

type Choice = { name: NameEffect; aura: AuraEffect; entrance: EntranceEffect; accent: string };

/** The Oba flair studio: pick a name effect, an aura, an entrance and an accent, with a live preview. */
export default function FlairStudio() {
  const c = useColors(), { user, profile } = useSession(), { haptic } = useExperience();
  const record = useFlairRecord(user?.uid);
  const saved: Choice = { name: record?.name ?? DEFAULT_FLAIR.name, aura: record?.aura ?? DEFAULT_FLAIR.aura, entrance: record?.entrance ?? DEFAULT_FLAIR.entrance, accent: record?.accent ?? DEFAULT_FLAIR.accent };
  const [draft, setDraft] = useState<Partial<Choice>>({}), [busy, setBusy] = useState(false), [preview, setPreview] = useState(false);
  const choice: Choice = { ...saved, ...draft };
  const dirty = (Object.keys(draft) as (keyof Choice)[]).some(key => draft[key] !== saved[key]);
  if (!user || !profile) return <Notice title="Sign in to dress your name." action="Step inside" onAction={() => router.push('/auth')} />;
  const name = profile.displayName || 'You';
  if (!obaActiveNow(profile)) return <ScrollView contentContainerStyle={{ padding: 24, gap: 20, paddingBottom: 80 }}>
    <Reveal><Label>THE FLAIR STUDIO</Label><Text style={[type.title, { marginTop: 10 }]}>Be seen<Text style={{ color: c.gold }}>.</Text></Text><Text style={[type.body, { marginTop: 8 }]}>Animated names, auras and entrances are Oba perks. Flair packs work for Platinum members too.</Text></Reveal>
    <ObaShowcase name={name} photoURL={profile.photoURL} />
    <Button title="Become Oba" onPress={() => router.push('/pricing')} />
    <Button secondary title="Browse flair packs" onPress={() => router.push('/packs')} />
  </ScrollView>;
  const set = (patch: Partial<Choice>) => { haptic(); setDraft(d => ({ ...d, ...patch })); };
  async function save() {
    setBusy(true);
    try { await saveFlair(draft); setDraft({}); haptic('success'); }
    catch (e) { Alert.alert('Couldn’t save your flair', readableError(e)); } finally { setBusy(false); }
  }
  // Pack items being worn still win their slot, exactly as everyone else will see you.
  const look = resolveFlair({ ...(record ?? {}), ...choice, uid: user.uid, until: profile.obaUntil });
  return <>
    <ScrollView contentContainerStyle={{ padding: 24, gap: 26, paddingBottom: 120 }}>
      <Reveal><Label>THE FLAIR STUDIO</Label><Text style={[type.title, { marginTop: 10 }]}>How you arrive<Text style={{ color: c.gold }}>.</Text></Text></Reveal>
      <LinearGradient colors={[`${choice.accent}33`, c.surface]} style={{ borderRadius: 26, padding: 28, alignItems: 'center', gap: 16, borderWidth: 1, borderColor: `${choice.accent}66` }}>
        <AuraFrame look={{ aura: choice.aura, accent: choice.accent, packAura: record?.packAura }} size={96}><Avatar name={name} uri={profile.photoURL} size={96} /></AuraFrame>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}><StyledName look={{ name: choice.name, accent: choice.accent, packName: record?.packName }} style={{ fontFamily: f.title, fontSize: 26 }}>{name}</StyledName><ObaCrown size={18} /></View>
        <MotionPressable accessibilityLabel="Preview your entrance" onPress={() => setPreview(true)} style={{ paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, backgroundColor: '#0006' }}><Text style={{ color: c.goldLight, fontFamily: f.semibold, fontSize: 12 }}>▶ Preview entrance</Text></MotionPressable>
        {(record?.packName || record?.packAura || record?.packEntrance) && <Text style={[type.small, { textAlign: 'center' }]}>You’re wearing pack items; they show instead of the matching Oba effect. Change them in Flair packs.</Text>}
      </LinearGradient>

      <Section title="NAME EFFECT">{NAME_EFFECTS.map(e => <Chip key={e.id} on={choice.name === e.id} accent={choice.accent} onPress={() => set({ name: e.id })} hint={e.hint}><StyledName look={{ name: e.id, accent: choice.accent }} style={{ fontFamily: f.title, fontSize: 16 }}>{e.label}</StyledName></Chip>)}</Section>
      <Section title="AURA">{AURAS.map(a => <Chip key={a.id} on={choice.aura === a.id} accent={choice.accent} onPress={() => set({ aura: a.id })} hint={a.hint} row><AuraFrame look={{ aura: a.id, accent: choice.accent }} size={34}><Avatar name={name} uri={profile.photoURL} size={34} /></AuraFrame><Text style={{ color: c.text, fontFamily: f.semibold, fontSize: 14 }}>{a.label}</Text></Chip>)}</Section>
      <Section title="ENTRANCE">{ENTRANCES.map(e => <Chip key={e.id} on={choice.entrance === e.id} accent={choice.accent} onPress={() => set({ entrance: e.id })} hint={e.hint} row><FxSprite token={e.sprite} size={26} accent={choice.accent} /><Text style={{ color: c.text, fontFamily: f.semibold, fontSize: 14 }}>{e.label}</Text></Chip>)}</Section>
      <View style={{ gap: 12 }}><Label>ACCENT</Label><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{ACCENTS.map(a => <MotionPressable key={a} accessibilityLabel={`Accent ${a}`} accessibilityState={{ selected: choice.accent === a }} onPress={() => set({ accent: a })} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: a, borderWidth: 3, borderColor: choice.accent === a ? c.text : 'transparent' }} />)}</View></View>
      <Button secondary title="Flair packs" onPress={() => router.push('/packs')} />
    </ScrollView>
    {dirty && <View style={{ position: 'absolute', left: 20, right: 20, bottom: 28, flexDirection: 'row', gap: 10 }}><Button style={{ flex: 1 }} secondary title="Undo" disabled={busy} onPress={() => setDraft({})} /><Button style={{ flex: 2 }} title="Save my flair" loading={busy} onPress={() => { void save(); }} /></View>}
    {preview && look && <Entrance flair={look} name={name} photoURL={profile.photoURL} onDone={() => setPreview(false)} />}
  </>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <View style={{ gap: 12 }}><Label>{title}</Label><View style={{ gap: 10 }}>{children}</View></View>;
}

function Chip({ on, accent, onPress, hint, row, children }: { on: boolean; accent: string; onPress: () => void; hint: string; row?: boolean; children: ReactNode }) {
  const c = useColors();
  return <MotionPressable accessibilityState={{ selected: on }} accessibilityHint={hint} onPress={onPress} style={{ padding: 14, borderRadius: 18, borderWidth: on ? 2 : 1, borderColor: on ? accent : c.border, backgroundColor: on ? `${accent}18` : c.surface, gap: 6 }}>
    <View style={{ flexDirection: row ? 'row' : 'column', alignItems: row ? 'center' : 'flex-start', gap: 12 }}>{children}</View>
    <Text style={type.small}>{hint}</Text>
  </MotionPressable>;
}
