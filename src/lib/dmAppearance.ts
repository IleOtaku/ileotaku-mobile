import type { ViewStyle } from 'react-native';
import type { Conversation, UserProfile } from '@/shared/webTypes';

// IDs and values are the web contract: globals.css and ChatColorPicker.tsx.
export const bubbleStyles = ['Rounded', 'Square', 'Tail', 'Pill', 'Leaf', 'Outline', 'Glass', 'Pop', 'Neon', 'Underline'].map((label, index) => ({ id: index + 1, label }));
const solids = ['#c4622d', '#d4a843', '#3d6b4f', '#9ecfef', '#7c3aed', '#a855f7', '#3b82f6', '#ec4899', '#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#06b6d4', '#6366f1', '#8b5cf6', '#d946ef', '#f43f5e', '#84cc16', '#10b981', '#0ea5e9', '#64748b', '#78716c', '#57534e', '#1c1917', '#292524', '#44403c', '#e7e5e4', '#f5f5f4', '#ffffff'];
const solidNames = ['Clay', 'Gold', 'Forest', 'Sky', 'Violet', 'Orchid', 'Blue', 'Pink', 'Red', 'Orange', 'Yellow', 'Green', 'Teal', 'Cyan', 'Indigo', 'Lavender', 'Magenta', 'Rose', 'Lime', 'Emerald', 'Azure', 'Slate', 'Stone', 'Charcoal', 'Ink', 'Espresso', 'Graphite', 'Pearl', 'Ivory', 'White'];
const pairs = [['#c4622d', '#d4a843'], ['#3d6b4f', '#22c55e'], ['#9ecfef', '#3b82f6'], ['#7c3aed', '#a855f7'], ['#ec4899', '#f43f5e'], ['#c4622d', '#7c3aed'], ['#d4a843', '#ef4444'], ['#3d6b4f', '#9ecfef'], ['#6366f1', '#8b5cf6'], ['#14b8a6', '#3b82f6'], ['#f97316', '#eab308'], ['#d946ef', '#7c3aed'], ['#84cc16', '#22c55e'], ['#0ea5e9', '#6366f1'], ['#c4622d', '#3d6b4f'], ['#f43f5e', '#d4a843'], ['#9ecfef', '#a855f7'], ['#10b981', '#0ea5e9'], ['#292524', '#78716c'], ['#7c3aed', '#3b82f6']];
const gradientNames = ['Sunset', 'Canopy', 'Daybreak', 'Royal', 'Blush', 'Alchemy', 'Flame', 'Lagoon', 'Twilight', 'Tide', 'Citrus', 'Galaxy', 'Spring', 'Nightfall', 'Earth', 'Peach', 'Dream', 'Aurora', 'Smoke', 'Electric'];
export const bubbleColors = [
  ...solids.map((value, index) => ({ value, label: solidNames[index]!, kind: 'solid' as const })),
  ...pairs.map((colors, index) => ({ value: `linear-gradient(135deg,${colors.join(',')})`, label: gradientNames[index]!, kind: 'gradient' as const })),
];
export function validHex(value: string) { return /^#[\da-f]{6}$/i.test(value); }
export function bubbleGradient(value?: string) {
  if (!value || !/^linear-gradient\(\s*(?:[\d.-]+deg\s*,\s*)?#[\da-f]{6}(?:\s*,\s*#[\da-f]{6}){1,4}\s*\)$/i.test(value)) return null;
  return value.match(/#[\da-f]{6}/gi) as [string, string, ...string[]];
}
export function normalizeBubbleColor(value?: string) { return value?.replace(/\s/g, '').toLowerCase(); }
function luminance(hex: string) {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(n => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4);
  return rgb[0]! * 0.2126 + rgb[1]! * 0.7152 + rgb[2]! * 0.0722;
}
/** Pick the stronger minimum contrast across the gradient stops. */
export function bubbleTextColor(value: string) {
  const colors = bubbleGradient(value) ?? [validHex(value) ? value : '#40331d'];
  const levels = colors.map(luminance);
  return Math.min(...levels.map(n => (n + 0.05) / 0.05)) >= Math.min(...levels.map(n => 1.05 / (n + 0.05))) ? '#090909' : '#ffffff';
}
export function bubbleGeometry(id = 1, own = true): ViewStyle {
  switch (id) {
    case 2: return { borderRadius: 2 };
    case 3: return { borderRadius: 18, ...(own ? { borderBottomRightRadius: 4 } : { borderBottomLeftRadius: 4 }) };
    case 4: return { borderRadius: 999, paddingHorizontal: 24 };
    case 5: return { borderTopLeftRadius: own ? 30 : 8, borderTopRightRadius: own ? 8 : 30, borderBottomRightRadius: own ? 30 : 8, borderBottomLeftRadius: own ? 8 : 30 };
    case 6: return { borderRadius: 12, borderWidth: 2 };
    case 7: return { borderRadius: 16, borderWidth: 1, borderColor: '#ffffff26' };
    case 8: return { borderRadius: 4, borderWidth: 2.5, borderColor: '#f5ede0', boxShadow: '4px 4px 0px #f5ede0' };
    case 9: return { borderRadius: 18 };
    case 10: return { borderRadius: 0, borderBottomWidth: 2, paddingHorizontal: 2 };
    default: return { borderRadius: 18 };
  }
}
export function bubbleAppearance(id = 1, color = '#c4622d', own = true) {
  const gradient = bubbleGradient(color);
  const fill = validHex(color) ? color : gradient?.[0] ?? '#c4622d';
  const outline = id === 6 || id === 10, glass = id === 7;
  const ink = outline ? (luminance(fill) < 0.08 ? '#f5ede0' : fill) : glass ? '#f5ede0' : bubbleTextColor(color);
  const style: ViewStyle = {
    backgroundColor: outline ? 'transparent' : glass ? '#ffffff14' : fill,
    borderColor: outline ? ink : '#ffffff18',
    ...bubbleGeometry(id, own),
    ...(id === 9 ? { boxShadow: `0 0 12px ${fill}, 0 0 24px ${fill}` } : {}),
  };
  return { style, ink, muted: ink + 'b8', gradient: outline || glass ? null : gradient };
}
export function messageAppearance(chat: Conversation, uid: string, profile: UserProfile | undefined | null, platinum: boolean) {
  const prefs = platinum && profile?.dmPreferences?.universalBubble !== false ? profile?.dmPreferences : undefined;
  return { shape: chat.participantBubbleStyles?.[uid] ?? prefs?.bubbleStyle ?? 1, color: chat.participantColors?.[uid] ?? prefs?.bubbleColor };
}
