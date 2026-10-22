import { doc, updateDoc } from 'firebase/firestore';
import { firebase } from '@/lib/firebase';
import type { ReaderTheme } from '@/lib/experience';
import { useSession } from '@/providers/Session';
import { hasPlatinum } from '@/lib/accountPreferences';
import { router } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { Alert, Switch, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useExperience } from '@/providers/Experience';
import { readerPalettes } from '@/lib/experience';
import { useColors, fonts as f } from '@/lib/theme';
import { MotionPressable } from './Motion';
export function useReaderPalette() {
  const { preferences } = useExperience(), { profile } = useSession();
  const platinum = hasPlatinum(profile);
  const theme = !platinum && ['midnight', 'sakura', 'matrix'].includes(preferences.readerTheme) ? 'night' : preferences.readerTheme;
  return { theme, palette: readerPalettes[theme], platinum };
}
export function ReaderSheet({ open, title, close, children }: PropsWithChildren<{ open: boolean; title: string; close: () => void }>) {
  const { reducedMotion } = useExperience(), { palette } = useReaderPalette();
  return <Modal visible={open} transparent animationType={reducedMotion ? 'none' : 'slide'} onRequestClose={close}><View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0009' }}><Pressable style={{ flex: 1 }} accessibilityLabel="Close reading controls" accessibilityRole="button" onPress={close} /><SafeAreaView accessibilityViewIsModal edges={['bottom', 'left', 'right']} style={{ backgroundColor: palette.background, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '78%' }}><View style={{ width: 36, height: 4, borderRadius: 4, backgroundColor: palette.border, alignSelf: 'center', marginTop: 12 }} /><View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 12 }}><Text accessibilityRole="header" style={{ fontFamily: f.title, color: palette.text, fontSize: 22, flex: 1 }}>{title}</Text><MotionPressable accessibilityLabel="Close reading controls" onPress={close} style={{ padding: 12 }}><Ionicons name="close" color={palette.text} size={22} /></MotionPressable></View><ScrollView contentContainerStyle={{ padding: 24, paddingTop: 8, gap: 24, paddingBottom: 32 }}>{children}</ScrollView></SafeAreaView></View></Modal>;
}
export function ReaderAppearance() {
  const c = useColors(), { user } = useSession();

  const { preferences, update, ready, storageError } = useExperience(), { palette, platinum } = useReaderPalette();
  function chooseTheme(theme: ReaderTheme) {
    if (!platinum && ['midnight', 'sakura', 'matrix'].includes(theme)) { router.push('/pricing'); return; }
    update({ readerTheme: theme });
    if (user) void updateDoc(doc(firebase().db, 'users', user.uid), { 'preferences.theme': theme === 'night' ? 'dark' : theme === 'paper' ? 'light' : theme }).catch(() => Alert.alert('Theme saved on this phone', 'Your theme could not sync to the website. Try choosing it again when connected.'));
  }
  return <><View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><Text style={{ color: palette.text, fontFamily: f.body, flex: 1 }}>HD comic pages{!platinum ? ' · Platinum' : ''}</Text><Switch accessibilityLabel="HD comic pages" value={platinum && preferences.readerHD} onValueChange={value => { if (!platinum) router.push('/pricing'); else update({ readerHD: value }); }} /></View><Text style={{ fontFamily: f.body, color: palette.muted, fontSize: 13 }}>A reading room that feels like yours.</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{(['night', 'sepia', 'paper', 'midnight', 'sakura', 'matrix'] as const).map(theme => <MotionPressable key={theme} accessibilityLabel={`${theme} reading theme`} accessibilityState={{ selected: preferences.readerTheme === theme }} disabled={!ready} onPress={() => chooseTheme(theme)} style={{ minHeight: 68, width: '30%', flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 16, backgroundColor: readerPalettes[theme].background, borderWidth: 2, borderColor: preferences.readerTheme === theme ? palette.accent : palette.border }}><Text style={{ color: readerPalettes[theme].text, fontFamily: f.title, fontSize: 18 }}>Aa</Text><Text style={{ color: readerPalettes[theme].muted, fontFamily: f.body, fontSize: 10, textTransform: 'capitalize' }}>{theme}{!platinum && ['midnight', 'sakura', 'matrix'].includes(theme) ? ' ✦' : ''}</Text></MotionPressable>)}</View><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: palette.surface, padding: 12, borderRadius: 16 }}><MotionPressable disabled={!ready || preferences.fontSize <= 14} accessibilityLabel="Smaller reading text" onPress={() => update({ fontSize: preferences.fontSize - 1 })} style={{ width: 54, height: 48, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: palette.accent, fontFamily: f.semibold, fontSize: 19 }}>A−</Text></MotionPressable><Text style={{ color: palette.text, fontFamily: f.body, fontSize: 13 }}>Text size · {preferences.fontSize}</Text><MotionPressable disabled={!ready || preferences.fontSize >= 28} accessibilityLabel="Larger reading text" onPress={() => update({ fontSize: preferences.fontSize + 1 })} style={{ width: 54, height: 48, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: palette.accent, fontFamily: f.semibold, fontSize: 24 }}>A+</Text></MotionPressable></View><View style={{ gap: 10 }}><Text style={{ color: palette.muted, fontFamily: f.body, fontSize: 12 }}>Line spacing</Text><View style={{ flexDirection: 'row', gap: 8 }}>{[{ label: 'Cozy', value: 1.5 }, { label: 'Roomy', value: 1.85 }, { label: 'Airy', value: 2.2 }].map(choice => <MotionPressable key={choice.label} disabled={!ready} accessibilityState={{ selected: preferences.lineHeight === choice.value }} onPress={() => update({ lineHeight: choice.value })} style={{ flex: 1, paddingVertical: 14, alignItems: 'center', backgroundColor: preferences.lineHeight === choice.value ? palette.accent : palette.surface, borderRadius: 14 }}><Text style={{ color: preferences.lineHeight === choice.value ? palette.background : palette.text, fontFamily: f.semibold, fontSize: 12 }}>{choice.label}</Text></MotionPressable>)}</View></View><Text style={{ fontFamily: f.body, color: palette.text, fontSize: preferences.fontSize, lineHeight: preferences.fontSize * preferences.lineHeight }}>Somewhere between the first page and the last, another world begins.</Text>{storageError && <Text accessibilityRole="alert" style={{ color: c.danger, fontFamily: f.body, fontSize: 12 }}>These preferences couldn’t be saved on this device.</Text>}</>;
}
