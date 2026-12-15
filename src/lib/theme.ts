import { createContext, useContext } from 'react';
import { baseColors } from './themePalette';
export type { Colors } from './themePalette';
export const colors = baseColors;
export const ColorsContext = createContext(baseColors);
export function useColors() { return useContext(ColorsContext); }
export const fonts = { title: 'Syne_700Bold', medium: 'Syne_500Medium', body: 'NotoSans_400Regular', semibold: 'NotoSans_600SemiBold' };
/** A display font size that shrinks on narrow phones (designed at 412 dp wide) instead of wrapping awkwardly. */
export function displaySize(base: number, width: number) {
  const w = Number.isFinite(width) && width > 0 ? width : 412;
  return Math.round(Math.min(base, Math.max(base * 0.7, (base * w) / 412)));
}
