import { View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { PropsWithChildren } from 'react';
import { bubbleAppearance } from '@/lib/dmAppearance';

/** One renderer for the picker, pending messages and delivered messages. */
export function BubbleSurface({ shape = 1, color = '#c4622d', own = true, plain = false, style, children }: PropsWithChildren<{ shape?: number; color?: string; own?: boolean; plain?: boolean; style?: StyleProp<ViewStyle> }>) {
  const look = bubbleAppearance(shape, color, own);
  return <View style={[{ paddingHorizontal: 14, paddingVertical: 11 }, !plain && look.style, style]}>
    {!plain && look.gradient && <View pointerEvents="none" style={[StyleSheet.absoluteFill, look.style, { overflow: 'hidden', paddingHorizontal: 0, boxShadow: undefined }]}><LinearGradient colors={look.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} /></View>}
    {children}
  </View>;
}
