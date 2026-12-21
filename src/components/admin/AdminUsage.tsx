import { useState } from 'react';
import { Text, View } from 'react-native';
import { useLoad } from '@/hooks/useLoad';
import { api } from '@/lib/api';
import { fonts as f, useColors } from '@/lib/theme';
import { MotionPressable } from '@/components/Motion';
import { Label, type } from '@/components/ui';

export interface UsageReport {
  windows: Record<'today' | 'week' | 'month', { app: number; web: number; both: number; total: number }>;
  daily: { day: string; app: number; web: number }[];
  appVersions: { version: string; people: number }[];
  everOnApp: number;
  everOnWeb: number;
  registeredUsers: number;
  appInstalls: { devices: number; people: number; activeThisMonth: number };
  trackingSince: string | null;
}
/** Same validated pair as the website's Usage tab. */
export const APP_COLOR = '#c08a24', WEB_COLOR = '#4a9be0';
const RANGES = [{ key: 'today', label: 'Today' }, { key: 'week', label: '7 days' }, { key: 'month', label: '30 days' }] as const;
const n = (value: number) => value.toLocaleString();
export const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export function share(part: number, total: number) { return total > 0 ? `${Math.round((part / total) * 100)}% of people` : ' '; }

/** Admin → Usage: people on the Android app vs the website (same numbers as the website's tab). */
export function AdminUsage({ uid }: { uid: string }) {
  const c = useColors();
  const [range, setRange] = useState<(typeof RANGES)[number]['key']>('week');
  const [picked, setPicked] = useState<number | null>(null);
  const load = useLoad(signal => api<{ report: UsageReport }>('/api/admin/usage', undefined, true, signal).then(r => r.report), `${uid}:usage`);
  const r = load.data, w = r?.windows[range];
  const max = Math.max(1, ...(r?.daily ?? []).flatMap(d => [d.app, d.web]));
  const day = picked === null ? null : r?.daily[picked];
  const card = { borderRadius: 18, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, padding: 14, gap: 8 } as const;
  if (load.error && !r) return <Text style={[type.body, { color: c.danger }]}>{load.error}</Text>;
  return <>
    <Text style={type.small}>People, not visits: each account (or signed-out phone or browser) counts once a day on each.{r?.trackingSince ? ` Counting since ${shortDay(r.trackingSince)}.` : ''}</Text>
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', alignSelf: 'flex-start', borderRadius: 20, borderWidth: 1, borderColor: c.border, padding: 3 }}>
      {RANGES.map(item => <MotionPressable key={item.key} accessibilityRole="radio" accessibilityState={{ checked: range === item.key }} onPress={() => setRange(item.key)}
        style={{ paddingHorizontal: 14, paddingVertical: 6, borderRadius: 16, backgroundColor: range === item.key ? c.gold : 'transparent' }}>
        <Text style={{ fontFamily: f.semibold, fontSize: 12, color: range === item.key ? c.bg : c.muted }}>{item.label}</Text>
      </MotionPressable>)}
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {[
        { title: 'Android app', value: w?.app, note: w ? share(w.app, w.total) : ' ', color: APP_COLOR },
        { title: 'Website', value: w?.web, note: w ? share(w.web, w.total) : ' ', color: WEB_COLOR },
        { title: 'Used both', value: w?.both, note: 'Counted in each' },
        { title: 'People in total', value: w?.total, note: 'Each person once' },
      ].map(tile => <View key={tile.title} style={[card, { flexBasis: '47%', flexGrow: 1, gap: 2 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {tile.color ? <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: tile.color }} /> : null}
          <Text style={[type.small, { fontSize: 11 }]}>{tile.title}</Text>
        </View>
        <Text style={{ fontFamily: f.title, fontSize: 26, color: c.text }}>{tile.value === undefined ? '—' : n(tile.value)}</Text>
        <Text style={[type.small, { fontSize: 11 }]}>{tile.note}</Text>
      </View>)}
    </View>
    {r && <View style={card}>
      <Text style={{ fontFamily: f.semibold, color: c.text }}>People each day, last 14 days</Text>
      <View style={{ flexDirection: 'row', gap: 14 }}>
        {[['Android app', APP_COLOR], ['Website', WEB_COLOR]].map(([label, color]) => <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} /><Text style={type.small}>{label}</Text></View>)}
      </View>
      <Text style={[type.small, { color: day ? c.text : c.muted }]}>{day ? `${shortDay(day.day)}: ${n(day.app)} on the app · ${n(day.web)} on the website` : 'Tap a day for its numbers.'}</Text>
      <View style={{ height: 130, flexDirection: 'row', alignItems: 'flex-end', gap: 3, borderBottomWidth: 1, borderColor: c.border }}>
        {r.daily.map((d, i) => <MotionPressable key={d.day} feedback={false} accessibilityLabel={`${shortDay(d.day)}: ${d.app} on the app, ${d.web} on the website`} onPress={() => setPicked(picked === i ? null : i)}
          style={{ flex: 1, height: '100%', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 2, borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: picked === i ? '#ffffff0d' : 'transparent' }}>
          <View style={{ width: '40%', height: `${(d.app / max) * 100}%`, minHeight: d.app ? 2 : 0, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: APP_COLOR }} />
          <View style={{ width: '40%', height: `${(d.web / max) * 100}%`, minHeight: d.web ? 2 : 0, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: WEB_COLOR }} />
        </MotionPressable>)}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={[type.small, { fontSize: 10 }]}>{r.daily[0] ? shortDay(r.daily[0].day) : ''}</Text><Text style={[type.small, { fontSize: 10 }]}>{r.daily.length ? shortDay(r.daily[r.daily.length - 1]!.day) : ''}</Text></View>
    </View>}
    {r && <View style={card}>
      <Label>APP VERSIONS · LAST 30 DAYS</Label>
      {r.appVersions.length ? r.appVersions.map(v => <View key={v.version} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={type.body}>{v.version === 'unknown' ? 'Older than 0.14.2' : v.version}</Text><Text style={type.body}>{n(v.people)}</Text>
      </View>) : <Text style={type.small}>No app visits recorded yet.</Text>}
    </View>}
    {r && <View style={card}>
      <Label>ALL TIME</Label>
      {[
        ['Registered accounts', r.registeredUsers], ['Ever seen on the app', r.everOnApp], ['Ever seen on the website', r.everOnWeb],
        ['Phones with notifications on', r.appInstalls.devices], ['Accounts on those phones', r.appInstalls.people], ['Phones seen this month', r.appInstalls.activeThisMonth],
      ].map(([label, value]) => <View key={label as string} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={type.small}>{label}</Text><Text style={type.body}>{n(value as number)}</Text></View>)}
      <Text style={[type.small, { fontSize: 11 }]}>Phone counts come from notification sign-ups, so they include app users from before usage counting began.</Text>
    </View>}
  </>;
}
