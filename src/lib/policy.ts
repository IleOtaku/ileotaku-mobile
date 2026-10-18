export function apiUrl(path: string, origin: string) {
  const base = new URL(origin);
  if (base.protocol !== 'https:' || base.username || base.password || base.pathname !== '/' || base.search || base.hash)
    throw new Error('The API must use a secure origin.');
  if (!path.startsWith('/api/') || path.includes('\\') || /[\r\n]/.test(path)) throw new Error('Invalid API path.');
  const url = new URL(path, base);
  if (url.origin !== base.origin) throw new Error('Invalid API origin.');
  return url.href;
}
export function isPublicContent(value: { isHidden?: unknown; isDeleted?: unknown; isDraft?: unknown; status?: unknown; visibility?: unknown; ageRating?: unknown; contentRating?: unknown; isAdult?: unknown }, isAdult = false) {
  return value.isHidden !== true && value.isDeleted !== true && value.isDraft !== true
    && value.status !== 'draft' && value.visibility !== 'private'
    && (isAdult || (value.ageRating !== 'R' && value.contentRating !== 'R' && value.isAdult !== true));
}
export function safeMediaUrl(value: unknown) {
  if (typeof value !== 'string') return undefined;
  try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password ? u.href : undefined; }
  catch { return undefined; }
}
export function shouldOfferTour(createdAt: string | null, completed: boolean, now = Date.now()) {
  if (completed) return false;
  if (createdAt === null) return true;
  const age = now - Date.parse(createdAt);
  return Number.isFinite(age) && age >= 0 && age <= 30 * 86400000;
}
export function readableError(error: unknown) {
  const code = (error as { code?: string })?.code ?? '';
  if (['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password'].includes(code)) return 'Check your login details and try again.';
  if (code === 'auth/invalid-email') return 'Enter a valid email address.';
  if (code === 'auth/weak-password') return 'Choose a stronger password and try again.';
  if (code === 'auth/email-already-in-use') return 'This email already has an account. Sign in instead.';
  if (code === 'auth/account-exists-with-different-credential') return 'Sign in with your existing email or username first, then connect Google from your profile.';
  if (code === 'auth/credential-already-in-use') return 'That Google account is already connected to another IleOtaku account. Sign in to that account, or choose a different Google account.';
  if (code === 'auth/provider-already-linked') return 'Google is already connected to your account.';
  if (code === 'auth/requires-recent-login') return 'Sign in again before changing your account connections.';
  if (code === 'auth/too-many-requests') return 'Too many attempts. Please try again later.';
  if (code === 'auth/network-request-failed' || code === 'unavailable') return 'Check your connection and try again.';
  if (code === 'permission-denied') return 'You do not have access to this action.';
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}
