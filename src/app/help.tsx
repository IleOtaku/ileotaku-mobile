import { useMemo, useState } from 'react';
import { DeviceEventEmitter, Linking, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition, ReduceMotion, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { openBrowserAsync } from 'expo-web-browser';
import Ionicons from '@expo/vector-icons/Ionicons';
import { FAQS, searchFaqs, type Faq } from '@/lib/help';
import { useColors, fonts as f } from '@/lib/theme';
import { Button, Label, type } from '@/components/ui';
import { MotionPressable, Reveal } from '@/components/Motion';
import { TOUR_EVENT } from '@/components/Onboarding';

const TOPICS = ['All', 'Reading', 'Coins & membership', 'Creators', 'Account'] as const;
const LEGAL = [['About', 'about'], ['Privacy', 'privacy'], ['Terms', 'terms'], ['Creator agreement', 'creator-agreement'], ['Cookies', 'cookies']] as const;

function Question({ faq, index }: { faq: Faq; index: number }) {
  const c = useColors(), [open, setOpen] = useState(false);
  const plus = useAnimatedStyle(() => ({ transform: [{ rotate: withSpring(open ? '45deg' : '0deg', { damping: 14 }) }] }));
  return <Animated.View entering={FadeInDown.delay(Math.min(index, 10) * 35).reduceMotion(ReduceMotion.System)} layout={LinearTransition.springify().damping(18)} style={{ borderRadius: 18, borderWidth: 1, borderColor: open ? `${c.gold}88` : c.border, backgroundColor: c.surface, overflow: 'hidden' }}>
    <MotionPressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(o => !o)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
      <Text style={{ flex: 1, fontFamily: f.semibold, color: c.text, fontSize: 14, lineHeight: 20 }}>{faq.q}</Text>
      <Animated.Text style={[{ fontFamily: f.title, color: c.gold, fontSize: 22 }, plus]}>+</Animated.Text>
    </MotionPressable>
    {open ? <Animated.Text entering={FadeIn.duration(220)} style={[type.body, { paddingHorizontal: 16, paddingBottom: 16 }]}>{faq.a}</Animated.Text> : null}
  </Animated.View>;
}

/** The help centre: searchable questions by topic, the tour, and ways to reach a person. */
export default function Help() {
  const c = useColors(), [term, setTerm] = useState(''), [topic, setTopic] = useState<(typeof TOPICS)[number]>('All');
  const shown = useMemo(() => searchFaqs(term, topic === 'All' ? FAQS : FAQS.filter(q => q.topic === topic)), [term, topic]);
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 22, gap: 16, paddingBottom: 90 }}>
    <Reveal><Label>HELP CENTRE</Label><Text style={[type.title, { marginTop: 8 }]}>How can we help<Text style={{ color: c.gold }}>?</Text></Text></Reveal>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, paddingHorizontal: 14 }}>
      <Ionicons name="search-outline" size={18} color={c.muted} />
      <TextInput value={term} onChangeText={setTerm} placeholder="Search coins, payouts, Oba…" placeholderTextColor={c.dim} accessibilityLabel="Search help" style={{ flex: 1, paddingVertical: 14, color: c.text, fontFamily: f.body }} />
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {TOPICS.map(t => <MotionPressable key={t} accessibilityRole="button" accessibilityState={{ selected: topic === t }} onPress={() => setTopic(t)} style={{ paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, backgroundColor: topic === t ? c.gold : c.raised }}><Text style={{ fontFamily: f.semibold, fontSize: 12, color: topic === t ? '#1a1206' : c.text }}>{t}</Text></MotionPressable>)}
    </ScrollView>
    {shown.length === 0 ? <Text style={[type.body, { textAlign: 'center', paddingVertical: 16 }]}>Nothing matches “{term}”. Try fewer words, or ask us below.</Text> : null}
    {shown.map((faq, i) => <Question key={faq.q} faq={faq} index={i} />)}
    <Button secondary title="Show me around the app" onPress={() => DeviceEventEmitter.emit(TOUR_EVENT)} />
    <View style={{ alignItems: 'center', gap: 10, padding: 22, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
      <Ionicons name="mail-outline" size={24} color={c.gold} />
      <Text style={type.heading}>Still need help?</Text>
      <Text style={[type.body, { textAlign: 'center' }]}>Our team is happy to help with anything not covered here.</Text>
      <Button title="Email hello@ileotaku.com" onPress={() => { void Linking.openURL('mailto:hello@ileotaku.com'); }} />
      <Button secondary title="Contact form ↗" onPress={() => { void openBrowserAsync('https://ileotaku.com/contact'); }} />
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16 }}>
      {LEGAL.map(([label, path]) => <MotionPressable key={path} accessibilityRole="link" onPress={() => { void openBrowserAsync(`https://ileotaku.com/${path}`); }}><Text style={[type.small, { color: c.muted, textDecorationLine: 'underline' }]}>{label}</Text></MotionPressable>)}
    </View>
  </ScrollView>;
}
