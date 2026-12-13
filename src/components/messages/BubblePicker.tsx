import { useState } from 'react';
import { Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { bubbleAppearance, bubbleColors, bubbleGradient, bubbleStyles, normalizeBubbleColor, validHex } from '@/lib/dmAppearance';
import { useColors, fonts as f } from '@/lib/theme';
import { MotionPressable } from '../Motion';
import { Button, Field, Label, type } from '../ui';
import { BubbleSurface } from './BubbleSurface';

type Props = { shape: number; color?: string; disabled?: boolean; onShape: (value: number) => void; onColor: (value: string) => void };
export function BubblePicker(props: Props) { return <Palette key={props.color || 'default'} {...props} />; }
function Palette({ shape, color = '#c4622d', disabled, onShape, onColor }: Props) {
  const c = useColors();
  const [tab, setTab] = useState<'solid' | 'gradient'>(bubbleGradient(color) ? 'gradient' : 'solid');
  const [hex, setHex] = useState(bubbleGradient(color)?.[0] || (validHex(color) ? color : '#c4622d')), [end, setEnd] = useState(bubbleGradient(color)?.[1] || '#d4a843');
  const custom = tab === 'solid' ? hex : `linear-gradient(135deg,${hex},${end})`;
  const customValid = validHex(hex) && (tab === 'solid' || validHex(end));
  return <View style={{ gap: 18 }}>
    <View style={{ padding: 20, gap: 10, borderRadius: 20, backgroundColor: c.bg, borderWidth: 1, borderColor: c.border }}>
      <Text style={type.small}>Your messages will look like this</Text>
      <BubbleSurface shape={shape} color={color} style={{ alignSelf: 'flex-end', maxWidth: '94%' }}><Text style={{ color: bubbleAppearance(shape, color).ink, fontFamily: f.body, fontSize: 15 }}>A little closer. ✨</Text><Text style={{ color: bubbleAppearance(shape, color).muted, textAlign: 'right', fontSize: 10, marginTop: 6 }}>8:30  ✓✓</Text></BubbleSurface>
    </View>
    <Label>BUBBLE SHAPE</Label>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {bubbleStyles.map(item => <MotionPressable key={item.id} accessibilityLabel={`${item.label}, style ${item.id}`} accessibilityState={{ selected: shape === item.id, disabled }} disabled={disabled} onPress={() => onShape(item.id)} style={{ width: '47%', minHeight: 94, padding: 12, gap: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 16, borderWidth: shape === item.id ? 2 : 1, borderColor: shape === item.id ? c.gold : c.border, backgroundColor: c.bg }}>
        <BubbleSurface shape={item.id} color={color} style={{ minWidth: 76, alignItems: 'center', paddingVertical: 8 }}><Text style={{ fontSize: 11, color: bubbleAppearance(item.id, color).ink, fontFamily: f.semibold }}>Hello</Text></BubbleSurface>
        <Text style={type.small}>{shape === item.id ? '✓ ' : ''}{item.label}</Text>
      </MotionPressable>)}
    </View>
    <Label>BUBBLE COLOR</Label>
    <View style={{ flexDirection: 'row', gap: 8 }}><Button title="Solid" secondary={tab !== 'solid'} onPress={() => setTab('solid')} /><Button title="Gradient" secondary={tab !== 'gradient'} onPress={() => setTab('gradient')} /></View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {bubbleColors.filter(item => item.kind === tab).map(item => {
        const selected = normalizeBubbleColor(item.value) === normalizeBubbleColor(color);
        return <MotionPressable key={item.value} disabled={disabled} accessibilityLabel={`${item.label} ${item.kind}`} accessibilityState={{ selected, disabled }} onPress={() => onColor(item.value)} style={{ width: '30%', padding: 6, gap: 6, borderRadius: 14, borderWidth: selected ? 2 : 1, borderColor: selected ? c.gold : c.border, alignItems: 'stretch' }}>
          <BubbleSurface shape={shape} color={item.value} style={{ height: 42, paddingHorizontal: 4, justifyContent: 'center', alignItems: 'center' }}>{selected ? <Ionicons name="checkmark" size={20} color={bubbleAppearance(shape, item.value).ink} /> : <Text style={{ color: bubbleAppearance(shape, item.value).ink, fontSize: 13, fontFamily: f.semibold }}>Aa</Text>}</BubbleSurface>
          {[6, 7, 10].includes(shape) && <BubbleSurface shape={1} color={item.value} style={{ height: 7, paddingHorizontal: 0, paddingVertical: 0 }} />}
          <Text numberOfLines={1} style={[type.small, { textAlign: 'center', fontSize: 10 }]}>{item.label}</Text>
        </MotionPressable>;
      })}
    </View>
    <View style={{ flexDirection: 'row', gap: 10 }}><View style={{ flex: 1 }}><Field label={tab === 'solid' ? 'Custom hex color' : 'Gradient start'} value={hex} onChangeText={setHex} autoCapitalize="none" maxLength={7} editable={!disabled} /></View>{tab === 'gradient' && <View style={{ flex: 1 }}><Field label="Gradient end" value={end} onChangeText={setEnd} autoCapitalize="none" maxLength={7} editable={!disabled} /></View>}</View>
    {customValid && <BubbleSurface shape={shape} color={custom}><Text style={{ color: bubbleAppearance(shape, custom).ink, fontFamily: f.body, textAlign: 'center' }}>Your custom color</Text></BubbleSurface>}
    <Button secondary title={tab === 'solid' ? 'Use custom color' : 'Use custom gradient'} disabled={disabled || !customValid} onPress={() => onColor(custom)} />
  </View>;
}
