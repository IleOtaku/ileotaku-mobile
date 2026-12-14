import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { openBrowserAsync } from 'expo-web-browser';
import { useColors, fonts as f } from '@/lib/theme';
import { storeDistribution } from '@/lib/distribution';
import { paidPartLink, paidPartPrice, type PaidPart } from '@/lib/paidParts';
import { Button } from './ui';

/** Paid AI Shorts series part: its video is private, so the feed shows the cover and how to watch. */
export function PaidPartCard({ part, cover, bottom }: { part: PaidPart; cover?: string; bottom: number }) {
  const c = useColors();
  const title = part.part ? `Part ${part.part} is paid` : 'This part is paid';
  return <View testID="paid-part" style={{ flex: 1, justifyContent: 'center' }}>
    {!!cover && <Image source={cover} contentFit="cover" blurRadius={18} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.55 }} accessibilityIgnoresInvertColors />}
    <LinearGradient pointerEvents="none" colors={['#080705aa', '#080705dd']} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
    <View style={{ padding: 32, paddingRight: 78, paddingBottom: bottom, gap: 12 }}>
      <Ionicons name="lock-closed" size={30} color={c.gold} />
      <Text accessibilityRole="header" style={{ color: c.text, fontFamily: f.title, fontSize: 24 }}>{title}</Text>
      <Text style={{ color: c.goldLight, fontFamily: f.semibold, fontSize: 14 }}>{paidPartPrice(part.coins)}</Text>
      {storeDistribution
        ? <Text style={{ color: c.text, fontFamily: f.body, fontSize: 13, lineHeight: 20, opacity: 0.85 }}>Paid series parts can’t be watched in this version of the app yet.</Text>
        : <>
          <Text style={{ color: c.text, fontFamily: f.body, fontSize: 13, lineHeight: 20, opacity: 0.85 }}>Paid parts play in the series player on the ÍléOtaku website for now. Coins you spend there support the creator.</Text>
          <Button title="Watch on the website" onPress={() => { void openBrowserAsync(paidPartLink(part)).catch(() => {}); }} style={{ alignSelf: 'flex-start', paddingHorizontal: 22 }} />
        </>}
    </View>
  </View>;
}
