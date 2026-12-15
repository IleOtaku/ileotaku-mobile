import { useMemo, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { customTime, formatSendTime, schedulePresets } from '@/lib/scheduledMessages';
import type { ViewChoice } from '@/lib/viewControls';
import { readableError } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { NativeSheet } from '../NativeSheet';
import { MotionPressable } from '../Motion';
import { Button, Label, type } from '../ui';
import { ViewControls } from './ViewControls';

/**
 * Long-press on Send: deliver later, or as view-once text with the same view rules as private
 * photos (view once, timer, limited views, once a day). Both can be combined.
 */
export function SendOptions({ text, platinum, viewChoice, setViewChoice, busy, sendNow, schedule, close }: {
  text: string;
  platinum: boolean;
  viewChoice: ViewChoice;
  setViewChoice: (value: ViewChoice) => void;
  busy: boolean;
  sendNow: () => void;
  schedule: (at: Date) => Promise<void>;
  close: () => void;
}) {
  const c = useColors();
  const presets = useMemo(() => schedulePresets(), []);
  const [when, setWhen] = useState<Date | null>(null),
    [custom, setCustom] = useState(false),
    [day, setDay] = useState(0),
    [clock, setClock] = useState(() => { const next = new Date(Date.now() + 3600_000); return { hour: next.getHours(), minute: Math.ceil(next.getMinutes() / 5) * 5 % 60 }; }),
    [saving, setSaving] = useState(false);
  const days = useMemo(() => Array.from({ length: 8 }, (_, index) => {
    const value = new Date(); value.setDate(value.getDate() + index);
    return { index, label: index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : value.toLocaleDateString([], { weekday: 'short', day: 'numeric' }) };
  }), []);
  const chip = (active: boolean) => ({ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: active ? c.gold : c.border, backgroundColor: active ? c.gold + '22' : 'transparent' });
  const chipText = (active: boolean) => ({ fontFamily: f.semibold, fontSize: 12, color: active ? c.goldLight : c.muted });
  const applyCustom = (nextDay = day, next = clock) => {
    setDay(nextDay); setClock(next);
    try { setWhen(customTime(nextDay, next.hour, next.minute)); } catch { setWhen(null); }
  };
  const step = (hours: number, minutes: number) => {
    const total = ((clock.hour * 60 + clock.minute + hours * 60 + minutes) % 1440 + 1440) % 1440;
    applyCustom(day, { hour: Math.floor(total / 60), minute: total % 60 });
  };
  const clockLabel = new Date(2000, 0, 1, clock.hour, clock.minute).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  async function confirm() {
    if (saving || busy) return;
    if (!when) { sendNow(); return; }
    setSaving(true);
    try {
      if (custom) customTime(day, clock.hour, clock.minute);
      await schedule(when);
    } catch (error) { Alert.alert('Message not scheduled', readableError(error)); }
    finally { setSaving(false); }
  }
  return <NativeSheet title="Send options" close={saving ? () => {} : close}>
    <View style={{ borderRadius: 16, borderWidth: 1, borderColor: c.border, padding: 14, gap: 6 }}>
      <Text style={type.small}>{viewChoice ? 'Only readable through view rules' : 'Your message'}</Text>
      <Text numberOfLines={3} style={[type.body, { color: c.text }]}>{text}</Text>
    </View>
    <Label>PRIVACY</Label>
    {platinum
      ? <ViewControls value={viewChoice} choose={setViewChoice} disabled={saving || busy} />
      : <MotionPressable accessibilityLabel="View-once text is a Platinum feature. See Platinum." onPress={() => { close(); router.push('/pricing'); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: c.border }}>
        <Ionicons name="eye-off-outline" size={20} color={c.gold} />
        <Text style={[type.small, { flex: 1 }]}>Send text as view once, on a timer or with a view limit with Platinum.</Text>
        <Ionicons name="chevron-forward" size={16} color={c.muted} />
      </MotionPressable>}
    <Label>WHEN</Label>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      <MotionPressable accessibilityLabel="Send now" accessibilityState={{ selected: !when && !custom }} onPress={() => { setWhen(null); setCustom(false); }} style={chip(!when && !custom)}><Text style={chipText(!when && !custom)}>Now</Text></MotionPressable>
      {presets.map(preset => {
        const active = !custom && when?.getTime() === preset.at.getTime();
        return <MotionPressable key={preset.label} accessibilityLabel={`Schedule ${preset.label}`} accessibilityState={{ selected: active }} onPress={() => { setCustom(false); setWhen(preset.at); }} style={chip(active)}><Text style={chipText(active)}>{preset.label}</Text></MotionPressable>;
      })}
      <MotionPressable accessibilityLabel="Pick a day and time" accessibilityState={{ selected: custom }} onPress={() => { setCustom(true); applyCustom(); }} style={chip(custom)}><Ionicons name="calendar-outline" size={14} color={custom ? c.goldLight : c.muted} /></MotionPressable>
    </ScrollView>
    {custom && <View style={{ gap: 12 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {days.map(item => <MotionPressable key={item.index} accessibilityLabel={item.label} accessibilityState={{ selected: day === item.index }} onPress={() => applyCustom(item.index)} style={chip(day === item.index)}><Text style={chipText(day === item.index)}>{item.label}</Text></MotionPressable>)}
      </ScrollView>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        <MotionPressable accessibilityLabel="One hour earlier" onPress={() => step(-1, 0)} style={chip(false)}><Text style={chipText(false)}>−1h</Text></MotionPressable>
        <MotionPressable accessibilityLabel="Five minutes earlier" onPress={() => step(0, -5)} style={chip(false)}><Text style={chipText(false)}>−5m</Text></MotionPressable>
        <Text accessibilityLiveRegion="polite" style={{ fontFamily: f.title, fontSize: 24, color: c.text, minWidth: 96, textAlign: 'center' }}>{clockLabel}</Text>
        <MotionPressable accessibilityLabel="Five minutes later" onPress={() => step(0, 5)} style={chip(false)}><Text style={chipText(false)}>+5m</Text></MotionPressable>
        <MotionPressable accessibilityLabel="One hour later" onPress={() => step(1, 0)} style={chip(false)}><Text style={chipText(false)}>+1h</Text></MotionPressable>
      </View>
      {!when && <Text style={[type.small, { textAlign: 'center', color: c.danger }]}>Pick a time at least a minute from now.</Text>}
    </View>}
    <Button
      title={when ? `Schedule · ${formatSendTime(when)}` : viewChoice ? 'Send view once' : 'Send now'}
      loading={saving}
      disabled={busy || (custom && !when)}
      onPress={() => { void confirm(); }}
    />
    {!!when && <Text style={[type.small, { textAlign: 'center' }]}>It goes out within a few minutes of this time, even if your phone is off. You can cancel or send it early from the chat.</Text>}
  </NativeSheet>;
}
