import { useEffect, useRef } from 'react';
import { useCompetingGestures, useExclusiveGestures, useLongPressGesture, usePanGesture, useTapGesture } from 'react-native-gesture-handler';

/** The website's TikTok gestures (components/feed/TikTokFeedItem.tsx), for one feed slide:
 *  - tap: play/pause (or leave Clear display), double tap: like
 *  - press and hold: the options sheet, or 2× speed while held near the left/right edge of a video
 *  - swipe left: the creator's profile (off on photo carousels, which swipe between photos)
 * Vertical drags are left to the feed's own scrolling. */
export function useFeedGestures({ onTap, onDoubleTap, onHold, onHoldEdge, onHoldEnd, onSwipeLeft, swipe = true, edgeBoost = false }: {
  onTap: () => void; onDoubleTap: (at: { x: number; y: number }) => void; onHold: () => void; onHoldEdge?: () => void; onHoldEnd?: () => void; onSwipeLeft: () => void; swipe?: boolean; edgeBoost?: boolean;
}) {
  const width = useRef(1);
  const handlers = useRef({ onTap, onDoubleTap, onHold, onHoldEdge, onHoldEnd, onSwipeLeft, edgeBoost });
  useEffect(() => { handlers.current = { onTap, onDoubleTap, onHold, onHoldEdge, onHoldEnd, onSwipeLeft, edgeBoost }; });
  const boosting = useRef(false);
  const singleTap = useTapGesture({ runOnJS: true, maxDistance: 12, maxDuration: 400, onActivate: () => handlers.current.onTap() });
  const doubleTap = useTapGesture({ runOnJS: true, numberOfTaps: 2, maxDelay: 250, maxDistance: 12, onActivate: (event) => handlers.current.onDoubleTap({ x: event.x, y: event.y }) });
  const hold = useLongPressGesture({
    runOnJS: true, minDuration: 450, maxDistance: 12,
    onActivate: (event) => {
      const relative = event.x / Math.max(1, width.current);
      if (handlers.current.edgeBoost && (relative < 0.25 || relative > 0.75) && handlers.current.onHoldEdge) { boosting.current = true; handlers.current.onHoldEdge(); }
      else handlers.current.onHold();
    },
    onFinalize: () => { if (boosting.current) { boosting.current = false; handlers.current.onHoldEnd?.(); } },
  });
  const pan = usePanGesture({
    runOnJS: true, enabled: swipe, activeOffsetX: -30, failOffsetY: [-18, 18],
    onDeactivate: (event) => { if (event.translationX < -70 && Math.abs(event.translationY) < 60) handlers.current.onSwipeLeft(); },
  });
  const taps = useExclusiveGestures(doubleTap, singleTap);
  const gesture = useCompetingGestures(pan, hold, taps);
  return { gesture, onLayout: (e: { nativeEvent: { layout: { width: number } } }) => { width.current = e.nativeEvent.layout.width; } };
}
