import { BrandMark } from './BrandMark';
import { useEffect, useState } from 'react';
import { DeviceEventEmitter, Modal, Pressable, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { doc, updateDoc } from 'firebase/firestore';
import { useSession } from '@/providers/Session';
import { firebase } from '@/lib/firebase';
import { shouldOfferTour } from '@/lib/policy';
import { useExperience } from '@/providers/Experience';
import { Reveal } from './Motion';
import { Button, Label, type } from './ui';
import { useColors, fonts as f } from '@/lib/theme';
export const TOUR_EVENT = 'ileotaku:mobile-tour';
let tourIsOpen = false;
export const getTourOpen = () => tourIsOpen;
const steps = [
  { icon: 'planet-outline' as const, label: 'WELCOME TO YOUR WORLD', title: 'A little curiosity.\nA whole new world.', body: 'Discover stories, comics and the people behind them. The bar at the bottom takes you between Home, Watch, Library and You, and the + button is where you make things.' },
  { icon: 'book-outline' as const, label: 'KEEP YOUR PLACE', title: 'Your stories\ncome with you.', body: 'Save a title to your Library. Use your existing IleOtaku account to sync saves and reading progress with the website.' },
  { icon: 'cut-outline' as const, label: 'MAKE SOMETHING YOURS', title: 'Your spark.\nYour studio.', body: 'Tap + in the feed for photos, polls and Clip Studio. Import an exported video, trim it, choose a frame and save a draft. Find your native writing room in your profile.' },
  { icon: 'play-circle-outline' as const, label: 'FIND YOUR PEOPLE', title: 'One swipe.\nA fresh perspective.', body: 'Drag the seek bar, skip ten seconds or change playback speed. Open Your people for conversations, circles, voice notes and animated emoji. Videos pause when you leave.' },
];
export function Onboarding() {
  const c = useColors();

  const { reducedMotion } = useExperience();
  const { user, profile, loading } = useSession();
  const [open, setOpen] = useState(false), [index, setIndex] = useState(0);
  const key = `ileotaku:mobile:onboarding:1:${user?.uid ?? 'guest'}`;
  useEffect(() => { const event = DeviceEventEmitter.addListener(TOUR_EVENT, () => { setIndex(0); setOpen(true); }); return () => event.remove(); }, []);
  useEffect(() => {
    let active = true;
    if (loading || (user && !profile)) return;
    void AsyncStorage.getItem(key).then(done => {
      if (active && shouldOfferTour(user?.metadata.creationTime ?? null, !!done || (profile?.onboardingVersion ?? 0) >= 1)) { setIndex(0); setOpen(true); }
    }).catch(() => {});
    return () => { active = false; };
  }, [key, loading, user, profile]);
  async function finish() {
    setOpen(false); await AsyncStorage.setItem(key, 'done').catch(() => {});
    if (user) await updateDoc(doc(firebase().db, 'users', user.uid), { onboardingVersion: 1 }).catch(() => {});
  }
  useEffect(() => { tourIsOpen = open; DeviceEventEmitter.emit('ileotaku:mobile-tour-visibility', open); return () => { tourIsOpen = false; DeviceEventEmitter.emit('ileotaku:mobile-tour-visibility', false); }; }, [open]);
  const step = steps[index]!;
  return <Modal visible={open} transparent animationType={reducedMotion ? 'none' : 'fade'} onRequestClose={() => { void finish(); }}><View accessibilityViewIsModal style={{ flex: 1, backgroundColor: '#000c', justifyContent: 'center', padding: 22 }}><View style={{ borderRadius: 30, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, padding: 30, gap: 24, maxWidth: 480, alignSelf: 'center', width: '100%' }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={[type.small, { color: c.gold }]}>{String(index + 1).padStart(2, '0')} / {String(steps.length).padStart(2, '0')}</Text><Pressable accessibilityRole="button" onPress={() => { void finish(); }} style={{ padding: 10 }}><Text style={type.small}>Skip</Text></Pressable></View>
    <Reveal key={index} style={{ gap: 24 }}><View style={{ width: 84, height: 84, borderRadius: 26, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}>{index === 0 ? <BrandMark size={64} /> : <Ionicons name={step.icon} size={40} color={c.gold} />}</View><Label>{step.label}</Label><Text style={type.title}>{step.title}</Text><Text style={type.body}>{step.body}</Text></Reveal><View style={{ flexDirection: 'row', gap: 7 }}>{steps.map((_, i) => <View key={i} style={{ height: 3, width: i === index ? 32 : 14, backgroundColor: i === index ? c.gold : c.border, borderRadius: 2 }} />)}</View><Button title={index === steps.length - 1 ? 'Make yourself at home' : 'Show me around'} onPress={() => { if (index === steps.length - 1) void finish(); else setIndex(index + 1); }} /><Text style={{ fontFamily: f.body, color: c.dim, textAlign: 'center', fontSize: 10 }}>Replay anytime from your profile.</Text>
  </View></View></Modal>;
}
