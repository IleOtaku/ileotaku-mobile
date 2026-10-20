import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { MotionPressable } from './Motion';
import { useColors } from '@/lib/theme';

/** An icon-only native back control; titles belong to each screen’s own composition. */
export function BackAffordance() {
  const c = useColors();

  const insets = useSafeAreaInsets();
  return <View style={{ paddingTop: insets.top + 8, paddingBottom: 6, paddingHorizontal: 20, backgroundColor: c.bg }}><MotionPressable accessibilityLabel="Go back" onPress={() => { if (router.canGoBack()) router.back(); else router.replace('/(tabs)'); }} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, borderRadius: 18, borderWidth: 1, borderColor: c.border }}><Ionicons name="arrow-back" size={22} color={c.text} /></MotionPressable></View>;
}
