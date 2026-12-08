import { Text } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { membership } from '@/lib/accountPreferences';
import { fonts as f } from '@/lib/theme';
import type { UserProfile } from '@/shared/webTypes';

/** The one membership pill for an account: Oba (gold) outranks Platinum (silver); never both. */
export function MembershipBadge({ profile, compact = false }: { profile: Pick<UserProfile, 'isPlatinum' | 'platinumUntil' | 'obaUntil'> | null | undefined; compact?: boolean }) {
  const kind = membership(profile);
  if (!kind) return null;
  const oba = kind === 'oba';
  return <LinearGradient accessibilityRole="text" accessibilityLabel={oba ? 'Oba member' : 'Platinum member'} colors={oba ? ['#8a6414', '#ffd76a', '#b8860b'] : ['#6f7c91', '#e6edfa', '#8d9ab0']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
    style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: compact ? 7 : 10, paddingVertical: compact ? 2 : 4, borderRadius: 999, alignSelf: 'flex-start' }}>
    <MaterialCommunityIcons name={oba ? 'crown' : 'diamond-stone'} size={compact ? 10 : 12} color="#1a1408" />
    <Text style={{ color: '#1a1408', fontFamily: f.title, fontSize: compact ? 9 : 11, letterSpacing: 1 }}>{oba ? 'OBA' : 'PLATINUM'}</Text>
  </LinearGradient>;
}
