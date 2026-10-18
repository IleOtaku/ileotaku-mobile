import media from '../../config/media.public.json';
/** Browser recordings may be WebM/Opus. Deliver our public Cloudinary voice assets as M4A for native playback. Signed and non-Cloudinary URLs stay intact. */
export function voicePlaybackUrl(uri: string) {
  try {
    const url = new URL(uri);
    if (
      url.protocol === 'https:' &&
      url.hostname === 'res.cloudinary.com' &&
      url.pathname.startsWith(`/${media.cloudName}/video/upload/`) &&
      !/\/s--[^/]+--\//.test(url.pathname) &&
      !url.searchParams.has('__cld_token__') &&
      /\.(webm|ogg|opus)$/i.test(url.pathname)
    ) {
      url.pathname = url.pathname.replace(/\.(webm|ogg|opus)$/i, '.m4a');
      return url.href;
    }
  } catch {
    /* Local recorder preview URIs do not need a remote transform. */
  }
  return uri;
}
