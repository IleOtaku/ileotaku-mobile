import { useSyncExternalStore } from 'react';
import { DeviceEventEmitter } from 'react-native';

/** Feed display modes from the website's options sheet, shared across the feed, its header and
 * the Worlds launcher: "Clear display" hides everything but the media (tap to bring it back), and
 * "Auto scroll" moves to the next post when a video ends. Both last for the session. */
export const FEED_MODES = 'ileotaku:feed-modes';
export type FeedModes = { clear: boolean; autoScroll: boolean };
let modes: FeedModes = { clear: false, autoScroll: false };
export const getFeedModes = () => modes;
export function setFeedModes(patch: Partial<FeedModes>) {
  const next = { ...modes, ...patch };
  if (next.clear === modes.clear && next.autoScroll === modes.autoScroll) return;
  modes = next;
  DeviceEventEmitter.emit(FEED_MODES, modes);
}
function subscribe(changed: () => void) { const sub = DeviceEventEmitter.addListener(FEED_MODES, changed); return () => sub.remove(); }
export function useFeedModes() { return useSyncExternalStore(subscribe, getFeedModes, getFeedModes); }
