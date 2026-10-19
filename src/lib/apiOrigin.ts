/** Fetch drops bearer headers when the apex redirects across origins to www. */
export function canonicalApiOrigin(value = 'https://www.ileotaku.com') {
  return /^https:\/\/ileotaku\.com\/?$/.test(value) ? 'https://www.ileotaku.com' : value;
}
