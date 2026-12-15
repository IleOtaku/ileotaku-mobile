import { API_ORIGIN } from './config';
import { apiUrl } from './policy';

/**
 * Update checks for the Android app people install from ileotaku.com. There is no store to update
 * it for them, so the app asks the website for the newest build and offers it.
 */
export interface VersionInfo { latest: { version: string; versionCode: number } | null; minimumVersionCode: number }
export type UpdateState = { kind: 'none' } | { kind: 'available' | 'required'; version: string; versionCode: number };

/** How often an open app asks again. */
export const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
export const DISMISSED_KEY = 'ileotaku.update.dismissed';

const code = (value: unknown) => (typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null);

/** Read the website's answer, refusing anything malformed rather than nagging on bad data. */
export function parseVersionInfo(value: unknown): VersionInfo | null {
  const android = (value as { android?: unknown } | null)?.android as { latest?: unknown; minimumVersionCode?: unknown } | undefined;
  if (!android || typeof android !== 'object') return null;
  const minimumVersionCode = code(android.minimumVersionCode);
  if (!minimumVersionCode) return null;
  const raw = android.latest as { version?: unknown; versionCode?: unknown } | null | undefined;
  if (raw == null) return { latest: null, minimumVersionCode };
  const versionCode = code(raw.versionCode);
  if (!versionCode || typeof raw.version !== 'string' || !/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(raw.version)) return null;
  return { latest: { version: raw.version, versionCode }, minimumVersionCode };
}

/** This build's version code, or null in development and Expo Go, which never get prompted. */
export function installedVersionCode(nativeBuildVersion: string | null | undefined): number | null {
  return nativeBuildVersion && /^[1-9]\d*$/.test(nativeBuildVersion) ? Number(nativeBuildVersion) : null;
}

/**
 * What to show: nothing, a banner they can dismiss (until the next release), or a full-screen
 * prompt when this build is older than the server supports. Only ever points at a build that is
 * actually on the website.
 */
export function updateState(installed: number | null, info: VersionInfo | null, dismissed: number | null): UpdateState {
  if (installed === null || !info?.latest || info.latest.versionCode <= installed) return { kind: 'none' };
  const { version, versionCode } = info.latest;
  if (installed < info.minimumVersionCode) return { kind: 'required', version, versionCode };
  return dismissed === versionCode ? { kind: 'none' } : { kind: 'available', version, versionCode };
}

/** Always the website's own download link, never one taken from a response. */
export function downloadUrl(): string {
  return apiUrl('/api/app/download', API_ORIGIN);
}
