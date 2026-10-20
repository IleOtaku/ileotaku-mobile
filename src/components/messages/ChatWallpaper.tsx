import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useExperience } from '@/providers/Experience';
import { useAppActive } from '@/hooks/useAppActive';
import { safeMediaUrl } from '@/lib/policy';
import type { Conversation } from '@/shared/webTypes';
function MovingWallpaper({ uri, active }: { uri: string; active: boolean }) {
  const { reducedMotion } = useExperience(), foreground = useAppActive();
  const player = useVideoPlayer(uri, player => { player.muted = true; player.volume = 0; player.loop = true; });
  useEffect(() => { if (active && foreground && !reducedMotion) player.play(); else player.pause(); }, [active, foreground, reducedMotion, player]);
  return <VideoView player={player} nativeControls={false} contentFit="cover" style={StyleSheet.absoluteFill} />;
}
export function ChatWallpaper({ conversation, active }: { conversation: Conversation; active: boolean }) {
  const { reducedMotion } = useExperience(), url = safeMediaUrl(conversation.wallpaperUrl);
  const gradient = conversation.wallpaperType === 'gradient' ? conversation.wallpaperUrl?.match(/#[0-9a-f]{6}/gi) : null;
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    {conversation.wallpaperType === 'video' && url ? <MovingWallpaper uri={url} active={active} /> : conversation.wallpaperType === 'image' && url ? <Image source={url} autoplay={!reducedMotion && active} contentFit="cover" blurRadius={conversation.wallpaperBlur ? 16 : 0} style={StyleSheet.absoluteFill} /> : gradient && gradient.length >= 2 ? <LinearGradient colors={[gradient[0]!, gradient[1]!]} style={StyleSheet.absoluteFill} /> : null}
    {url && <View style={[StyleSheet.absoluteFill, { backgroundColor: '#00000055' }]} />}
  </View>;
}
