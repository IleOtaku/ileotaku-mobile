export const baseColors = { bubble: '#40331d', bg: '#0c0a07', surface: '#17130e', raised: '#231c13', border: '#34291b', gold: '#d4a843', goldLight: '#f0c96a', clay: '#c4622d', text: '#f5ede0', muted: '#ab9981', dim: '#7a6a58', green: '#83b797', danger: '#f18e83' };
export type Colors = typeof baseColors;
export const accentChoices = [
  { id: 'gold', label: 'IleOtaku Gold', color: '#d4a843', light: '#f0c96a', bubble: '#40331d' },
  { id: 'purple', label: 'Royal Purple', color: '#b49aff', light: '#d6c7ff', bubble: '#34264e' },
  { id: 'blue', label: 'Moon Blue', color: '#8fc7ff', light: '#c2e2ff', bubble: '#23384c' },
  { id: 'rose', label: 'Rose Quartz', color: '#f2a2c2', light: '#ffd0e1', bubble: '#482c3b' },
  { id: 'emerald', label: 'Emerald', color: '#83d8b7', light: '#baf2dd', bubble: '#203d33' },
  { id: 'silver', label: 'Starlight', color: '#c4d0e4', light: '#e6edfa', bubble: '#303847' },
] as const;
export type Accent = typeof accentChoices[number]['id'];
export function validAccent(value: unknown): Accent {
  return accentChoices.find(choice => choice.id === value)?.id ?? 'gold';
}
export function paletteFor(accent: Accent): Colors {
  const choice = accentChoices.find(item => item.id === accent) ?? accentChoices[0];
  return { ...baseColors, gold: choice.color, goldLight: choice.light, bubble: choice.bubble };
}
