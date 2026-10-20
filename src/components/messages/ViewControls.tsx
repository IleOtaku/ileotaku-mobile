import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { newViewChoice, viewChoiceLabel, type ViewChoice } from '@/lib/viewControls';
import { readableError } from '@/lib/policy';
import { Button, Field, type } from '../ui';
export function ViewControls({ value, choose, disabled }: { value: ViewChoice; choose: (value: ViewChoice) => void; disabled: boolean }) {
  const [open, setOpen] = useState(false), [minutes, setMinutes] = useState('30'), [views, setViews] = useState('3');
  const pick = (operation: () => ViewChoice) => { try { choose(operation()); setOpen(false); } catch (error) { Alert.alert('Check your view settings', readableError(error)); } };
  return <View style={{ gap: 12 }}><Button secondary title={`View controls · ${viewChoiceLabel(value)}`} disabled={disabled} onPress={() => setOpen(!open)} />
    {open && <><Text style={type.small}>Protected media cannot be saved or forwarded. Daily access resets at midnight UTC.</Text>
      <Button secondary title="Standard · keep in chat" disabled={disabled} onPress={() => pick(() => undefined)} />
      <Button secondary title="View once · one open per person" disabled={disabled} onPress={() => pick(() => newViewChoice('view_once'))} />
      <Field label="Timer after first open · minutes" keyboardType="number-pad" value={minutes} onChangeText={setMinutes} maxLength={5} editable={!disabled} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[{ label: '5 min', value: 5 }, { label: '1 hour', value: 60 }, { label: '1 day', value: 1440 }, { label: '7 days', value: 10080 }].map(item => <Button secondary key={item.value} title={item.label} disabled={disabled} onPress={() => setMinutes(String(item.value))} />)}</View>
      <Button secondary title="Apply timer" disabled={disabled} onPress={() => pick(() => newViewChoice('timed', Number(minutes)))} />
      <Field label="Total opens across recipients · 1–10" keyboardType="number-pad" value={views} onChangeText={setViews} maxLength={2} editable={!disabled} />
      <Button secondary title="Apply view limit" disabled={disabled} onPress={() => pick(() => newViewChoice('multi_view', Number(views)))} />
      <Button secondary title="Once every day" disabled={disabled} onPress={() => pick(() => newViewChoice('daily'))} />
    </>}
  </View>;
}
