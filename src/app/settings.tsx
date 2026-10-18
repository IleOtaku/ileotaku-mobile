import { PushSettings } from '@/components/PushSettings';
import Constants from 'expo-constants';
import { ScrollView, Switch, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useExperience } from '@/providers/Experience';
import { colors as c, fonts as f } from '@/lib/theme';
import { Label, type } from '@/components/ui';
import { BlockedAccounts } from '@/components/BlockedAccounts';
import { Reveal } from '@/components/Motion';
export default function Settings() {
  const { preferences, reducedMotion, ready, storageError, update, haptic } = useExperience();
  const rows = [
    { icon: 'sparkles-outline' as const, title: 'Gentler motion', detail: 'Reduce movement and spring effects. Your system’s reduced-motion preference is always respected.', value: preferences.motion === 'reduced', set: (value: boolean) => update({ motion: value ? 'reduced' : 'system' }) },
    { icon: 'finger-print-outline' as const, title: 'A little feedback', detail: 'Soft haptics when you choose, save and explore.', value: preferences.haptics, set: (value: boolean) => { update({ haptics: value }); if (value) haptic(); } },
    { icon: 'play-circle-outline' as const, title: 'Autoplay feed clips', detail: 'Play the visible clip automatically. Turn off to play only when you tap.', value: preferences.autoplay, set: (value: boolean) => update({ autoplay: value }) },
  ];
  return <ScrollView contentContainerStyle={{ padding: 24, gap: 26, paddingBottom: 60 }}><Reveal><Label>THE WAY YOU LIKE IT</Label><Text style={[type.title, { marginTop: 10 }]}>A little more{ '\n' }you<Text style={{ color: c.gold }}>.</Text></Text><Text style={[type.body, { marginTop: 14 }]}>Find your rhythm. These preferences stay on this device.</Text></Reveal><View style={{ borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}>{rows.map((row, i) => <View key={row.title} style={{ padding: 20, gap: 12, borderTopWidth: i ? 1 : 0, borderColor: c.border }}><View style={{ flexDirection: 'row', gap: 13, alignItems: 'center' }}><Ionicons name={row.icon} color={c.gold} size={24} /><Text style={{ flex: 1, color: c.text, fontFamily: f.title, fontSize: 16 }}>{row.title}</Text><Switch accessibilityLabel={row.title} value={row.value} disabled={!ready} onValueChange={row.set} trackColor={{ false: c.border, true: '#8b6a29' }} thumbColor={row.value ? c.goldLight : c.muted} /></View><Text style={type.small}>{row.detail}</Text></View>)}</View><View style={{ padding: 20, borderRadius: 20, backgroundColor: c.raised, gap: 8 }}><Text style={{ fontFamily: f.semibold, color: c.goldLight, fontSize: 12 }}>{reducedMotion ? 'Gentler motion is active.' : 'Motion follows your system setting.'}</Text><Text style={type.small}>Reader colors, text size and spacing are adjustable inside any chapter. Your account syncs books and reading progress across devices.</Text></View><PushSettings /><BlockedAccounts /><View style={{ alignItems: 'center', gap: 6, paddingVertical: 10 }}><Label>ILEOTAKU · {Constants.expoConfig?.version || 'NATIVE'}</Label><Text style={type.small}>Made for your phone. Connected to your world.</Text></View>{storageError && <Text accessibilityRole="alert" style={[type.small, { color: c.danger }]}>Your latest preferences couldn’t be saved to this device. Changes still apply for this session.</Text>}</ScrollView>;
}
