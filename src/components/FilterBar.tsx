import type { ReactNode } from 'react';
import { ScrollView, type StyleProp, type ViewStyle } from 'react-native';

export function FilterBar({ children, contentContainerStyle }: { children: ReactNode; contentContainerStyle?: StyleProp<ViewStyle> }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
    style={{ flexGrow: 0, flexShrink: 0 }}
    contentContainerStyle={[{ alignItems: 'center', gap: 8, paddingVertical: 4 }, contentContainerStyle]}>
    {children}
  </ScrollView>;
}
