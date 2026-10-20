import type { ViewStyle } from 'react-native';
export const bubbleStyles = ['Soft', 'Pill', 'Square', 'Ticket', 'Leaf', 'Cloud', 'Bevel', 'Frame', 'Arc', 'Capsule'].map((label, index) => ({ id: index + 1, label }));
export function bubbleGeometry(id = 1, own = true): ViewStyle {
  const radius = [24, 32, 8, 20, 26, 30, 12, 18, 30, 28][id - 1] ?? 24;
  const result: { -readonly [K in keyof ViewStyle]: ViewStyle[K] } = { borderRadius: radius, borderBottomRightRadius: own ? 7 : radius, borderBottomLeftRadius: own ? radius : 7 };
  if (id === 2 || id === 10) result.borderBottomLeftRadius = result.borderBottomRightRadius = radius;
  if (id === 4) result.borderTopLeftRadius = result.borderBottomRightRadius = 4;
  if (id === 5) result.borderTopRightRadius = result.borderBottomLeftRadius = 4;
  if (id === 6) result.borderBottomLeftRadius = result.borderBottomRightRadius = 16;
  if (id === 7) result.borderTopLeftRadius = result.borderTopRightRadius = 4;
  if (id === 8) result.borderWidth = 2;
  if (id === 9) result.borderTopLeftRadius = result.borderTopRightRadius = 30;
  return result;
}
