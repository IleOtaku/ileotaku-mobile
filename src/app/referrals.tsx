import { useEffect, useState } from 'react';
import { ScrollView, Share, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { useExperience } from '@/providers/Experience';
import { referralCode, referralLink } from '@/lib/members';
import { readableError } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { Busy, Button, Label, Notice, type } from '@/components/ui';
import { MotionPressable, Reveal } from '@/components/Motion';

/** Your personal invite link. Referrals are recorded by the server and never mint coins. */
export default function Referrals() {
  const c = useColors(), { user, profile } = useSession(), { haptic, reducedMotion } = useExperience();
  const [code, setCode] = useState(''), [error, setError] = useState(''), [copied, setCopied] = useState(false);
  const uid = user?.uid;
  useEffect(() => {
    if (!uid) return;
    let live = true;
    referralCode().then(next => { if (live) setCode(next); }).catch(e => { if (live) setError(readableError(e)); });
    return () => { live = false; };
  }, [uid]);
  // The envelope floats and turns a little in 3D, waiting to be sent.
  const float = useSharedValue(0);
  useEffect(() => {
    if (reducedMotion) return;
    float.set(withRepeat(withSequence(withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.sin) }), withTiming(-1, { duration: 2400, easing: Easing.inOut(Easing.sin) })), -1, true));
    return () => cancelAnimation(float);
  }, [float, reducedMotion]);
  const envelope = useAnimatedStyle(() => ({ transform: [{ perspective: 600 }, { translateY: float.get() * -8 }, { rotateY: `${float.get() * 18}deg` }, { rotateX: `${8 - float.get() * 6}deg` }] }));
  if (!user) return <Notice title="Sign in to invite your friends." action="Step inside" onAction={() => router.push('/auth')} />;
  if (error && !code) return <Notice title="Your invite link couldn’t load." detail={error} />;
  if (!code) return <Busy />;
  const link = referralLink(code), joined = profile?.referralCount ?? 0;
  async function copy() { await Clipboard.setStringAsync(link); haptic('success'); setCopied(true); setTimeout(() => setCopied(false), 1800); }
  return <ScrollView contentContainerStyle={{ padding: 24, gap: 22, paddingBottom: 80 }}>
    <Reveal><Label>BRING YOUR PEOPLE</Label><Text style={[type.title, { marginTop: 10 }]}>Invite a friend<Text style={{ color: c.gold }}>.</Text></Text><Text style={[type.body, { marginTop: 8 }]}>Share your link. When a friend joins with it, they’re connected to you from day one.</Text></Reveal>
    <Animated.View style={[{ alignSelf: 'center', width: 150, height: 104, borderRadius: 16, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center', shadowColor: c.gold, shadowOpacity: 0.45, shadowRadius: 22, elevation: 10 }, envelope]}>
      <Ionicons name="mail-open" size={54} color={c.bg} />
    </Animated.View>
    <View style={{ padding: 18, gap: 8, borderRadius: 20, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
      <Label>YOUR CODE</Label>
      <Text selectable style={{ color: c.text, fontFamily: f.title, fontSize: 26, letterSpacing: 3 }}>{code}</Text>
      <MotionPressable accessibilityLabel="Copy your invite link" onPress={() => { void copy(); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text style={[type.small, { flex: 1 }]} numberOfLines={1}>{link}</Text><Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={17} color={copied ? c.green : c.gold} /></MotionPressable>
    </View>
    <Button title="Share my invite" onPress={() => { void Share.share({ message: `Come read, watch and chat with me on IleOtaku: ${link}` }); }} />
    <Button secondary title={copied ? 'Copied ✓' : 'Copy link'} onPress={() => { void copy(); }} />
    {joined > 0 && <Text style={[type.body, { textAlign: 'center' }]}>{joined.toLocaleString()} {joined === 1 ? 'friend has' : 'friends have'} joined with your link.</Text>}
  </ScrollView>;
}
