import { ActivityIndicator, Text } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { MotionPressable } from './Motion';
import { fonts } from '@/lib/theme';

export function GoogleButton({ onPress, busy, disabled, title = 'Continue with Google' }: { onPress: () => void; busy?: boolean; disabled?: boolean; title?: string }) {
  return <MotionPressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy} onPress={onPress} style={{ minHeight: 52, borderRadius: 16, paddingHorizontal: 18, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: '#f2f2f2', borderWidth: 1, borderColor: '#747775', opacity: disabled || busy ? 0.55 : 1 }}>
    {busy ? <ActivityIndicator color="#1f1f1f" /> : <Svg width={20} height={20} viewBox="0 0 48 48" accessible={false}><Path fill="#4285F4" d="M43.61 24.46c0-1.36-.12-2.66-.35-3.92H24.82v7.42h10.53a9 9 0 0 1-3.9 5.9v4.91h6.32c3.7-3.4 5.84-8.43 5.84-14.31Z" /><Path fill="#34A853" d="M24.82 43.6c5.28 0 9.7-1.75 12.94-4.83l-6.32-4.91c-1.75 1.18-4 1.89-6.62 1.89-5.1 0-9.43-3.44-10.98-8.08H7.31v5.06A19.57 19.57 0 0 0 24.82 43.6Z" /><Path fill="#FBBC05" d="M13.84 27.67a11.74 11.74 0 0 1 0-7.34v-5.06H7.31a19.57 19.57 0 0 0 0 17.46l6.53-5.06Z" /><Path fill="#EA4335" d="M24.82 12.25c2.87 0 5.44.99 7.47 2.93l5.6-5.6A18.77 18.77 0 0 0 24.82 4.4 19.57 19.57 0 0 0 7.31 15.27l6.53 5.06c1.55-4.64 5.88-8.08 10.98-8.08Z" /></Svg>}
    <Text style={{ color: '#1f1f1f', fontFamily: fonts.semibold, fontSize: 14 }}>{title}</Text>
  </MotionPressable>;
}
