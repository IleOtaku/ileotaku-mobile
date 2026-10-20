import { createContext, useContext } from 'react';
import { baseColors } from './themePalette';
export type { Colors } from './themePalette';
export const colors = baseColors;
export const ColorsContext = createContext(baseColors);
export function useColors() { return useContext(ColorsContext); }
export const fonts = { title: 'Syne_700Bold', medium: 'Syne_500Medium', body: 'NotoSans_400Regular', semibold: 'NotoSans_600SemiBold' };
