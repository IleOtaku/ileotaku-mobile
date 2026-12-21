/** Where the feed's "Full screen" button goes: just under a landscape video, as on TikTok.
 * Only horizontal videos get one, which are the ones that leave empty space above and below on a
 * portrait screen. Returns null when there should be no button. */
export function fullscreenButtonTop(card: { width: number; height: number }, aspect: number): number | null {
  if (!(aspect > 1.05) || !(card.width > 0) || !(card.height > 0)) return null;
  const shown = card.width / aspect;
  if (shown >= card.height * 0.92) return null;
  const below = card.height / 2 + shown / 2 + 14;
  return Math.round(Math.min(below, card.height * 0.68));
}
