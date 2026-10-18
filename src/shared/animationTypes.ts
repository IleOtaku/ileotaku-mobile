/** Shared website contract: lib/animationCatalog.ts, web PR #33 head cd635d9. */
export type AnimationStatus = 'pending' | 'approved' | 'rejected' | 'removed';
export type RightsBasis =
  | 'original'
  | 'licensed'
  | 'cc-by'
  | 'cc-by-sa'
  | 'public-domain';
export interface AnimationSeries {
  id: string;
  title: string;
  synopsis: string;
  posterUrl: string;
  authorId: string;
  creatorName: string;
  status: AnimationStatus;
  rightsBasis: RightsBasis | 'official-link';
  rightsEvidenceUrl: string;
  license: string;
  licenseUrl: string;
  attribution: string;
  createdAt: string;
  updatedAt: string;
  source: 'creator' | 'open_license' | 'official_external';
  reviewNote?: string;
}
export interface AnimationEpisode {
  id: string;
  seriesId: string;
  seriesTitle?: string;
  authorId: string;
  title: string;
  episodeNumber: number;
  videoUrl: string;
  officialUrl?: string;
  externalPlaylist?: boolean;
  posterUrl: string;
  durationSeconds: number;
  status: AnimationStatus;
  coins: number;
  rightsEvidenceUrl: string;
  attribution: string;
  createdAt: string;
  reviewNote?: string;
}
export const VALID_RIGHTS: RightsBasis[] = [
  'original',
  'licensed',
  'cc-by',
  'cc-by-sa',
  'public-domain',
];
export const animationIdIsSafe = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{1,150}$/.test(value);
