import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Avatar } from '@/components/Avatar';
import { useExperience } from '@/providers/Experience';
import { fonts as f } from '@/lib/theme';
import { ACCENTS, AURAS, NAME_EFFECTS } from '@/shared/oba';
import { AuraFrame } from './Aura';
import { ObaCrown, StyledName } from './FlairName';

/** A live preview that cycles through the Oba effects with the viewer's own name and picture. */
export function ObaShowcase({ name, photoURL }: { name: string; photoURL?: string | null }) {
  const { reducedMotion } = useExperience();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reducedMotion) return;
    const timer = setInterval(() => setI(n => n + 1), 2600);
    return () => clearInterval(timer);
  }, [reducedMotion]);
  const effect = NAME_EFFECTS[i % NAME_EFFECTS.length] ?? NAME_EFFECTS[0];
  const aura = AURAS[i % AURAS.length] ?? AURAS[0];
  const accent = ACCENTS[i % ACCENTS.length] ?? ACCENTS[0];
  return <LinearGradient colors={['#2a1d08', '#120e08']} style={{ borderRadius: 26, padding: 24, alignItems: 'center', gap: 14, borderWidth: 1, borderColor: '#d4a84366' }}>
    <AuraFrame look={{ aura: aura.id, accent }} size={88}><Avatar name={name} uri={photoURL} size={88} /></AuraFrame>
    <Animated.View key={i} entering={reducedMotion ? undefined : FadeIn.duration(350)} exiting={reducedMotion ? undefined : FadeOut.duration(200)} style={{ alignItems: 'center', gap: 6, marginTop: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><StyledName look={{ name: effect.id, accent }} style={{ fontFamily: f.title, fontSize: 26 }}>{name}</StyledName><ObaCrown size={18} /></View>
      <Text style={{ color: '#f5ede0aa', fontFamily: f.body, fontSize: 12 }}>{effect.label} · {aura.label} aura</Text>
    </Animated.View>
  </LinearGradient>;
}
