/** Only known first-party destinations can enter the native router. */
export function appDestination(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw, 'https://ileotaku.com');
  } catch {
    return null;
  }
  if (
    url.protocol !== 'https:' ||
    !['ileotaku.com', 'www.ileotaku.com'].includes(url.hostname) ||
    url.username ||
    url.password
  )
    return null;
  const parts = url.pathname.split('/').filter(Boolean);
  const id = parts[1];
  if (parts[0] === 'invite' && id) return `/invite/${encodeURIComponent(id)}`;
  const conversation =
    url.searchParams.get('open') || url.searchParams.get('conversation');
  if (parts[0] === 'messages')
    return conversation
      ? `/chat/${encodeURIComponent(conversation)}`
      : '/messages';
  if (parts[0] === 'feed' && id === 'tag' && parts[2]) return `/tag/${encodeURIComponent(parts[2])}`;
  if (parts[0] === 'feed' && id === 'search') return '/feed-search';
  if (parts[0] === 'sound' && id) return `/sound/${encodeURIComponent(id)}`;
  if (parts[0] === 'collection' && id) return `/reading-list/${encodeURIComponent(id)}`;
  if (parts[0] === 'packs') return id === 'create' ? '/pack-create' : '/packs';
  if (parts[0] === 'stickers') return id === 'my' ? '/my-stickers' : '/stickers';
  if (parts[0] === 'members') return '/members';
  if (parts[0] === 'pricing') return '/pricing';
  if (parts[0] === 'help') return '/help';
  if (parts[0] === 'profile' && id) return `/creator/${encodeURIComponent(id)}`;
  if (parts[0] === 'feed')
    return id ? `/moment/${encodeURIComponent(id)}` : '/(tabs)/feed';
  if (parts[0] === 'animation') return id ? `/animation/${encodeURIComponent(id)}` : '/animations';
  if (
    (parts[0] === 'manga' || parts[0] === 'novel' || parts[0] === 'work') &&
    id
  )
    return `/work/${encodeURIComponent(id)}`;
  if (parts[0] === 'read' && id && parts[2])
    return `/read/${encodeURIComponent(id)}/${encodeURIComponent(parts[2])}`;
  if (parts[0] === 'collection' && id) return `/collection/${encodeURIComponent(id)}`;
  if (parts[0] === 'delete-account') return '/delete-account';
  if (parts[0] === 'classics') return '/classics';
  if (parts[0] === 'collections') return '/collections';
  if (parts[0] === 'help' || parts[0] === 'contact') return '/support';
  if (parts[0] === 'admin') return '/admin';
  if (parts[0] === 'verification') return '/verification';
  if (parts[0] === 'notifications') return '/notifications';
  if (parts[0] === 'profile' || parts[0] === 'settings')
    return '/(tabs)/profile';
  if (parts[0] === 'library') return '/(tabs)/library';
  if (parts[0] === 'creator' && id && !['studio', 'upload', 'new'].includes(id)) return `/creator/${encodeURIComponent(id)}`;
  if (parts[0] === 'creator' && !id) return '/creator-studio';
  if (!parts.length || parts[0] === 'browse' || parts[0] === 'explore')
    return '/(tabs)';
  return null;
}

export function groupInviteCode(input: string): string | null {
  const raw = input.trim();
  if (/^[A-Za-z0-9_-]{6,64}$/.test(raw)) return raw;
  try {
    const url = new URL(raw, 'https://ileotaku.com');
    if (
      url.protocol !== 'https:' ||
      !['ileotaku.com', 'www.ileotaku.com'].includes(url.hostname) ||
      url.username ||
      url.password
    )
      return null;
    const parts = url.pathname.split('/').filter(Boolean);
    const code =
      parts[0] === 'invite' && parts.length === 2
        ? parts[1]
        : parts[0] === 'messages'
          ? url.searchParams.get('join')
          : null;
    return code && /^[A-Za-z0-9_-]{6,64}$/.test(code) ? code : null;
  } catch {
    return null;
  }
}

