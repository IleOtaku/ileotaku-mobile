export type BadgeTier =
  'founder' | 'admin' | 'publisher' | 'creator' | 'verified';
export type BadgeSource = {
  isFounder?: boolean;
  isAdmin?: boolean;
  isVerified?: boolean;
  verifiedType?: string | null;
  isPublisher?: boolean;
  isPlatinum?: boolean;
  verificationExpiresAt?: string | null;
};
const badges = {
  founder: { color: '#d4a843', label: 'Founder' },
  admin: { color: '#9ecfef', label: 'Admin' },
  publisher: { color: '#a855f7', label: 'Verified Publisher' },
  creator: { color: '#3b82f6', label: 'Verified Creator' },
  verified: { color: '#ffffff', label: 'Verified Member' },
} as const;
/** Same hierarchy and expiry policy as the website's lib/verification.ts. */
export function verificationBadge(source: BadgeSource, now = Date.now()) {
  const type = source.verifiedType ?? (source.isPublisher ? 'publisher' : null);
  let tier: BadgeTier | null = source.isFounder
    ? 'founder'
    : source.isAdmin
      ? 'admin'
      : source.isVerified
        ? type === 'publisher'
          ? 'publisher'
          : type === 'creator'
            ? 'creator'
            : 'verified'
        : null;
  if (
    tier === 'verified' &&
    !source.isPlatinum &&
    !source.isPublisher &&
    source.verificationExpiresAt &&
    Date.parse(source.verificationExpiresAt) <= now
  )
    tier = null;
  return tier ? { tier, ...badges[tier] } : null;
}
export function badgeSnapshot(
  tier?: string | null,
  verified = false,
): BadgeSource {
  return tier === 'founder'
    ? { isFounder: true }
    : tier === 'admin'
      ? { isAdmin: true }
      : tier === 'publisher' || tier === 'creator'
        ? { isVerified: true, verifiedType: tier }
        : { isVerified: verified || tier === 'verified' };
}
