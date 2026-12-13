import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { CoverStyleId, UserProfile } from '@/shared/webTypes';
import { safeMediaUrl } from '@/lib/policy';
export const coverStyles: { id: CoverStyleId; label: string; colors: [string, string, string] }[] = [
  { id: 'default', label: 'Default', colors: ['#c4622d', '#121009', '#3d6b4f'] },
  { id: 'clay', label: 'Clay', colors: ['#e07840', '#c4622d', '#1a1510'] },
  { id: 'gold', label: 'Gold', colors: ['#f0c96a', '#d4a843', '#1a1510'] },
  { id: 'green', label: 'Green', colors: ['#4e8a64', '#3d6b4f', '#1a1510'] },
  { id: 'plat', label: 'Platinum', colors: ['#c8e8f8', '#9ecfef', '#1a1510'] },
  { id: 'purple', label: 'Deep Purple', colors: ['#a78bfa', '#6d28d9', '#1a1510'] },
];
export function ProfileCover({ profile }: { profile: Pick<UserProfile, 'coverPhotoURL' | 'coverStyle'> }) {
  const image = safeMediaUrl(profile.coverPhotoURL), colors = coverStyles.find(style => style.id === profile.coverStyle)?.colors ?? coverStyles[0]!.colors;
  return <View style={{ height: 140, borderRadius: 24, overflow: 'hidden' }}><LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />{image && <Image source={image} contentFit="cover" accessibilityLabel="Profile cover" style={StyleSheet.absoluteFill} />}</View>;
}
