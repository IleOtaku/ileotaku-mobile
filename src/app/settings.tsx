import { useState } from 'react';
import { Modal } from 'react-native';
import { LaunchScreen } from '@/components/LaunchScreen';
import { router } from 'expo-router';
import { useMemo } from 'react';
import Constants from 'expo-constants';
import { Alert, ScrollView, Switch, Text, View } from 'react-native';
import Slider from '@react-native-community/slider';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useExperience } from '@/providers/Experience';
import { useSounds } from '@/providers/Sounds';
import { defaultPreferences } from '@/lib/experience';
import { type Colors, useColors, fonts as f } from '@/lib/theme';
import { Button, Label, type } from '@/components/ui';
import { PushSettings } from '@/components/PushSettings';
import { BlockedAccounts } from '@/components/BlockedAccounts';
import { AccountSettings } from '@/components/AccountSettings';
import { AppAccentSettings } from '@/components/AppAccentSettings';
import { MicrophoneCheck } from '@/components/MicrophoneCheck';
import { ReaderAppearance } from '@/components/ReaderSheet';
import { Reveal } from '@/components/Motion';
export default function Settings() {
  const c = useColors();
  const [previewLaunch, setPreviewLaunch] = useState(false);
  const card = useMemo(() => createCard(c), [c]);

  const { preferences, reducedMotion, ready, storageError, update, haptic } = useExperience(), sound = useSounds();
  const rows = [
    { icon: 'sparkles-outline' as const, title: 'Gentler motion', detail: 'Reduce movement and spring effects. Your system preference is always respected.', value: preferences.motion === 'reduced', set: (value: boolean) => update({ motion: value ? 'reduced' : 'system' }) },
    { icon: 'finger-print-outline' as const, title: 'Haptic feedback', detail: 'Soft feedback when you choose, save and explore.', value: preferences.haptics, set: (value: boolean) => { update({ haptics: value }); if (value) haptic(); } },
    { icon: 'play-circle-outline' as const, title: 'Autoplay feed clips', detail: 'Play the visible clip automatically.', value: preferences.autoplay, set: (value: boolean) => update({ autoplay: value }) },
    { icon: 'volume-high-outline' as const, title: 'Feed sound on by default', detail: 'Your feed starts with sound. Mute it at any time in Watch.', value: preferences.feedSound, set: (value: boolean) => update({ feedSound: value }) },
    { icon: 'volume-medium-outline' as const, title: 'Volume up turns feed sound on', detail: 'Increasing media volume unmutes the feed while you watch.', value: preferences.volumeUnmutes, set: (value: boolean) => update({ volumeUnmutes: value }) },
    { icon: 'musical-notes-outline' as const, title: 'IleOtaku sounds', detail: 'The familiar web sounds for messages, activity, stories and calls.', value: preferences.interfaceSounds, set: (value: boolean) => update({ interfaceSounds: value }) },
    { icon: 'chatbubbles-outline' as const, title: 'Compact conversations', detail: 'Use less space between message bubbles.', value: preferences.compactChats, set: (value: boolean) => update({ compactChats: value }) },
  ];
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 24, gap: 24, paddingBottom: 80 }}>
    <Reveal><Label>THE WAY YOU LIKE IT</Label><Text style={[type.title, { marginTop: 10 }]}>A little more{'\n'}you<Text style={{ color: c.gold }}>.</Text></Text><Text style={[type.body, { marginTop: 14 }]}>Your rhythm, your reading room, your conversations.</Text></Reveal>
    <View style={{ borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}>{rows.map((row, i) => <View key={row.title} style={{ padding: 20, gap: 10, borderTopWidth: i ? 1 : 0, borderColor: c.border }}><View style={{ flexDirection: 'row', gap: 13, alignItems: 'center' }}><Ionicons name={row.icon} color={c.gold} size={23} /><Text style={{ flex: 1, color: c.text, fontFamily: f.title, fontSize: 15 }}>{row.title}</Text><Switch accessibilityLabel={row.title} value={row.value} disabled={!ready} onValueChange={row.set} trackColor={{ false: c.border, true: c.gold + '80' }} thumbColor={row.value ? c.goldLight : c.muted} /></View><Text style={type.small}>{row.detail}</Text></View>)}</View>
    <View style={card}><Label>SOUND & MICROPHONE</Label><Text style={type.small}>Interface sound level · {Math.round(preferences.soundVolume * 100)}%</Text><Slider accessibilityLabel="Interface sound volume" minimumValue={0} maximumValue={1} value={preferences.soundVolume} disabled={!ready} onSlidingComplete={soundVolume => update({ soundVolume })} minimumTrackTintColor={c.gold} thumbTintColor={c.goldLight} /><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{(['incoming', 'outgoing', 'notification', 'story', 'ended'] as const).map(kind => <Button key={kind} secondary title={`♪ ${kind}`} disabled={!preferences.interfaceSounds} onPress={() => sound(kind)} />)}</View><Text style={type.body}>Recording input</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{([{ value: 'automatic', label: 'Automatic / headset' }, { value: 'device', label: 'Phone microphone' }] as const).map(item => <Button key={item.value} secondary title={`${preferences.microphoneInput === item.value ? '✓ ' : ''}${item.label}`} disabled={!ready} onPress={() => update({ microphoneInput: item.value })} />)}</View><Text style={type.small}>If a headset is quiet, choose Phone microphone and try the check below.</Text><MicrophoneCheck /></View>
    <View style={card}><Label>CONVERSATION COMFORT</Label><Text style={type.body}>Message text size · {preferences.chatTextSize}</Text><Slider accessibilityLabel="Message text size" minimumValue={13} maximumValue={22} step={1} value={preferences.chatTextSize} disabled={!ready} onSlidingComplete={chatTextSize => update({ chatTextSize })} minimumTrackTintColor={c.gold} thumbTintColor={c.goldLight} /><View style={{ alignSelf: 'flex-end', borderRadius: 22, borderBottomRightRadius: 5, backgroundColor: c.bubble, padding: 16 }}><Text style={{ color: c.text, fontFamily: f.body, fontSize: preferences.chatTextSize, lineHeight: preferences.chatTextSize * 1.5 }}>Your next adventure starts here ✨</Text></View></View>
    <View style={card}><Label>YOUR READING ROOM</Label><ReaderAppearance /></View>
    <AppAccentSettings /><PushSettings /><AccountSettings /><BlockedAccounts /><Button secondary title="Help, feedback & legal" onPress={() => router.push('/support')} />
    <View style={card}><Text style={type.small}>{reducedMotion ? 'Gentler motion is active.' : 'Motion follows your system setting.'}</Text><Button secondary title="Reset this device’s appearance & sound preferences" onPress={() => Alert.alert('Reset preferences?', 'Your account, conversations and library stay as they are.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Reset', onPress: () => update(defaultPreferences) }])} /></View>
    <Button secondary title="Replay the eye opening" onPress={() => setPreviewLaunch(true)} /><Modal visible={previewLaunch} animationType="none" onRequestClose={() => setPreviewLaunch(false)}>{previewLaunch && <LaunchScreen ready onFinish={() => setPreviewLaunch(false)} />}</Modal>
    <View style={{ alignItems: 'center', gap: 6, paddingVertical: 10 }}><Label>ILEOTAKU · {Constants.expoConfig?.version || 'NATIVE'}</Label><Text style={type.small}>Made for your phone. Connected to your world.</Text></View>
    {storageError && <Text accessibilityRole="alert" style={[type.small, { color: c.danger }]}>Your latest device preferences couldn’t be saved. Changes still apply for this session.</Text>}
  </ScrollView>;
}
const createCard = (c: Colors) => ({ padding: 20, gap: 16, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border });
