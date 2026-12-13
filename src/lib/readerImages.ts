/** Use the same Cloudinary quality choices as web; saved chapters keep their original pages. */
export function readerImage(url: string, hd: boolean) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'res.cloudinary.com' || !parsed.pathname.includes('/image/upload/')) return url;
    return url.replace('/image/upload/', `/image/upload/f_auto,q_${hd ? '100,w_1920,c_limit' : 'auto'}/`);
  } catch { return url; }
}
