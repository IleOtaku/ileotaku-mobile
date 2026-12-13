import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSession } from '@/providers/Session';
import { useAppTheme } from '@/providers/Theme';
import { accentChoices } from '@/lib/themePalette';
import { MotionPressable } from './Motion';
import { bubbleTextColor } from '@/lib/dmAppearance';
import { useColors } from '@/lib/theme';
import { hasPlatinum } from '@/lib/accountPreferences';
import { readableError } from '@/lib/policy';
import { Button, Label, type } from './ui';
export function AppAccentSettings() {
  const c = useColors(), { profile } = useSession(), { accent, ready, error, choose } = useAppTheme();
  const [busy, setBusy] = useState(false), platinum = hasPlatinum(profile);
  return <View style={{ padding: 20, gap: 14, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
    <Label>YOUR SIGNATURE · PLATINUM</Label><Text style={type.heading}>One accent. Your whole world.</Text>
    <Text style={type.small}>Buttons, icons, progress bars and chat accents change together. Saved for your account on this device.</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{accentChoices.map(item => <MotionPressable key={item.id} accessibilityLabel={item.label} accessibilityState={{ selected: accent === item.id, disabled: busy || !ready || !platinum }} disabled={busy || !ready || !platinum} style={{ backgroundColor: item.color, borderColor: accent === item.id ? c.text : item.color, borderWidth: 2, borderRadius: 16, minHeight: 52, padding: 14, width: '47%' }} onPress={() => {
      setBusy(true); void choose(item.id).catch(error => Alert.alert('Accent could not change', readableError(error))).finally(() => setBusy(false));
    }}><Text style={{ color: bubbleTextColor(item.color), fontWeight: '600' }}>{accent === item.id ? '✓ ' : ''}{item.label}</Text></MotionPressable>)}</View>
    {!platinum && <Button secondary title="Explore Platinum" onPress={() => router.push('/pricing')} />}
    {!!error && <Text accessibilityRole="alert" style={{ color: c.danger }}>{error}</Text>}
  </View>;
}
