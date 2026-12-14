/**
 * Comment voice notes share one waveform format with the website: up to 64 levels from 0 to 1.
 * The app's recorder (and its VoicePlayer) work in 0–100, so convert at the edges.
 */
export function commentWaveform(levels: number[] | undefined): number[] {
  const values = (levels ?? []).filter(v => typeof v === 'number' && Number.isFinite(v));
  if (!values.length) return [];
  const step = values.length / Math.min(64, values.length);
  return Array.from({ length: Math.min(64, values.length) }, (_, i) => {
    const v = values[Math.floor(i * step)] ?? 0;
    return Math.round(Math.min(1, Math.max(0, v / 100)) * 100) / 100;
  });
}

/** For the player: a 0–1 waveform (website or app comments) back to the player's 0–100 scale. */
export function playerWaveform(levels: number[] | undefined): number[] | undefined {
  if (!levels?.length) return undefined;
  const unit = levels.every(v => typeof v === 'number' && v >= 0 && v <= 1);
  return unit ? levels.map(v => Math.round(v * 100)) : levels;
}
