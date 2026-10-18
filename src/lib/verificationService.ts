import { api } from './api';
import { verificationBadge } from './badges';
import type { UserProfile } from '@/shared/webTypes';
export const verificationRequest = (path: string, body?: unknown) =>
  api<{
    success: boolean;
    patch: Partial<UserProfile>;
    snapshotsSynced?: boolean;
  }>(path, body);
export function computeVerifiedType(profile: UserProfile) {
  return verificationBadge(profile)?.tier ?? null;
}
