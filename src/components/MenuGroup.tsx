import type { ComponentProps } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors, fonts as f } from '@/lib/theme';
import { MotionPressable } from './Motion';
import { Label } from './ui';

export type MenuRow = { icon: ComponentProps<typeof Ionicons>['name']; title: string; detail?: string; onPress: () => void; accent?: string; badge?: string; danger?: boolean; busy?: boolean; external?: boolean };

/** A titled card of rows, settings-style. Long lists read as a few calm groups instead of a wall. */
export function MenuGroup({ title, rows }: { title?: string; rows: (MenuRow | false | null | undefined)[] }) {
  const c = useColors();
  const visible = rows.filter((row): row is MenuRow => !!row);
  if (!visible.length) return null;
  return <View style={{ gap: 9 }}>
    {title ? <View style={{ paddingHorizontal: 4 }}><Label>{title}</Label></View> : null}
    <View style={{ borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}>
      {visible.map((row, index) => <MotionPressable key={row.title} accessibilityRole={row.external ? 'link' : 'button'} accessibilityLabel={row.detail ? `${row.title}. ${row.detail}` : row.title} disabled={row.busy} onPress={row.onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 15, paddingVertical: 12, minHeight: 58, borderTopWidth: index ? 1 : 0, borderColor: c.border }}>
        <View style={{ width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: (row.danger ? c.danger : row.accent ?? c.gold) + '1c' }}>{row.busy ? <ActivityIndicator size="small" color={row.accent ?? c.gold} /> : <Ionicons name={row.icon} size={18} color={row.danger ? c.danger : row.accent ?? c.goldLight} />}</View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text numberOfLines={1} style={{ fontFamily: f.semibold, fontSize: 13.5, color: row.danger ? c.danger : c.text }}>{row.title}</Text>
          {row.detail ? <Text numberOfLines={2} style={{ fontFamily: f.body, fontSize: 11.5, lineHeight: 16, color: c.muted }}>{row.detail}</Text> : null}
        </View>
        {row.badge ? <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, backgroundColor: c.clay }}><Text style={{ fontFamily: f.semibold, fontSize: 10, color: '#fff' }}>{row.badge}</Text></View> : null}
        <Ionicons name={row.external ? 'open-outline' : 'chevron-forward'} size={16} color={c.dim} />
      </MotionPressable>)}
    </View>
  </View>;
}
