import type { UserProfile } from '@/shared/webTypes';
export function adminAccess(profile: UserProfile | null, now = Date.now()) {
  const active =
    !!profile?.isAdmin &&
    !profile.isBanned &&
    !(Date.parse(profile.suspendedUntil ?? '') > now);
  const role = profile?.adminType ?? 'super',
    superAdmin = active && role === 'super',
    moderation = active && (role === 'super' || role === 'sub');
  return {
    active,
    role,
    superAdmin,
    moderation,
    finance: active && (role === 'super' || role === 'accountant'),
    technical:
      active && (role === 'super' || role === 'sub' || role === 'technical'),
    community: active && role === 'community',
  };
}
