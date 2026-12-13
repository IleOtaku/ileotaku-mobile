import { Text } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors, fonts } from '@/lib/theme';
import { MotionPressable } from './Motion';

/** Fixed contrast and intrinsic sizing keep short selected labels visible on Android. */
export function FilterChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const c = useColors(), ink = selected ? '#130f09' : c.muted;
  return <MotionPressable accessibilityLabel={label} accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
    style={{ flexShrink: 0, minWidth: 64, minHeight: 44, paddingHorizontal: 16, paddingVertical: 11, borderRadius: 24, borderWidth: 1, borderColor: selected ? c.goldLight : c.border, backgroundColor: selected ? c.gold : c.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
    {selected && <Ionicons name="checkmark" color={ink} size={14} />}
    <Text style={{ color: ink, fontFamily: fonts.semibold, fontSize: 12, lineHeight: 18, includeFontPadding: false, flexShrink: 0 }}>{label}</Text>
  </MotionPressable>;
}
