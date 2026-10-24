import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import * as Apple from 'expo-apple-authentication';
import { appleSignInEnabled } from '@/lib/distribution';
export function AppleButton({ onPress, disabled }: { onPress: () => void; disabled: boolean }) {
  const [available, setAvailable] = useState(false);
  useEffect(() => { let alive = true; if (Platform.OS === 'ios' && appleSignInEnabled) void Apple.isAvailableAsync().then(value => { if (alive) setAvailable(value); }).catch(() => {}); return () => { alive = false; }; }, []);
  if (!available) return null;
  return <View pointerEvents={disabled ? 'none' : 'auto'} accessibilityState={{ disabled }} style={{ opacity: disabled ? 0.5 : 1 }}><Apple.AppleAuthenticationButton buttonType={Apple.AppleAuthenticationButtonType.CONTINUE} buttonStyle={Apple.AppleAuthenticationButtonStyle.WHITE} cornerRadius={16} style={{ height: 52, width: '100%' }} onPress={onPress} /></View>;
}
