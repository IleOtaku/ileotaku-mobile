import { useState } from 'react';
import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { safeMediaUrl } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
export function Avatar({ name, uri, size = 36, radius = size / 2 }: { name: string; uri?: string | null; size?: number; radius?: number }) {
  const c = useColors();

  const url = safeMediaUrl(uri), [failed, setFailed] = useState<string | null>(null);
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0] ?? '').join('').toLocaleUpperCase() || 'Í';
  return <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, borderRadius: radius, backgroundColor: c.raised, borderWidth: 1, borderColor: c.border, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' }}>{url && failed !== url ? <Image source={url} onError={() => setFailed(url)} contentFit="cover" style={{ width: '100%', height: '100%' }} /> : <Text style={{ color: c.goldLight, fontFamily: f.title, fontSize: Math.max(10, size * 0.3) }}>{initials}</Text>}</View>;
}
