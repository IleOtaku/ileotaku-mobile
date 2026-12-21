import type { VideoPlayer } from 'expo-video';

/** Player commands kept outside components, so event handlers can move or mute a player
 * without React treating it as state changed during render. */
export function seekPlayer(player: VideoPlayer, seconds: number) { player.currentTime = Math.max(0, seconds); }
export function mutePlayer(player: VideoPlayer, muted: boolean) { player.muted = muted; }
