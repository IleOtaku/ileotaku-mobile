import type { ViewStyle } from 'react-native';
export const bubbleColors = [
  { label: 'Honey', value: '#40331d' }, { label: 'Royal', value: '#34264e' },
  { label: 'Ocean', value: '#23384c' }, { label: 'Forest', value: '#203d33' },
  { label: 'Rose', value: '#482c3b' },
  { label: 'Dusk', value: 'linear-gradient(135deg, #34264e, #482c3b)' },
  { label: 'Aurora', value: 'linear-gradient(135deg, #23384c, #203d33)' },
  { label: 'Ember', value: 'linear-gradient(135deg, #40331d, #502a25)' },
];
export function bubbleGradient(value?: string) {
  if (!value || !/^linear-gradient\(\s*(?:[\d.-]+deg\s*,\s*)?#[\da-f]{6}(?:\s*,\s*#[\da-f]{6}){1,4}\s*\)$/i.test(value)) return null;
  return value.match(/#[\da-f]{6}/gi) as [string, string, ...string[]];
}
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
