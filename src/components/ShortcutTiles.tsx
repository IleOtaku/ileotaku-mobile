import type { ComponentProps } from 'react';
import { Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors, fonts as f } from '@/lib/theme';
import { MotionPressable } from './Motion';

export type Shortcut = { icon: ComponentProps<typeof Ionicons>['name']; title: string; onPress: () => void; accent?: string };

/** A row of small, equal icon tiles: the calm replacement for rows of pill buttons. */
export function ShortcutTiles({ items }: { items: Shortcut[] }) {
  const c = useColors();
  return <View style={{ flexDirection: 'row', gap: 8 }}>
    {items.map(item => <MotionPressable key={item.title} accessibilityRole="button" accessibilityLabel={item.title} onPress={item.onPress} style={{ flex: 1, alignItems: 'center', gap: 7, paddingVertical: 12, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
      <Ionicons name={item.icon} size={21} color={item.accent ?? c.goldLight} />
      <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1} style={{ fontFamily: f.semibold, fontSize: 10.5, color: c.text, paddingHorizontal: 4 }}>{item.title}</Text>
    </MotionPressable>)}
  </View>;
}
