/**
 * Helper murni untuk mengenali URL postingan platform yang didukung sync
 * otomatis (YouTube, Instagram, TikTok). Tidak menyentuh DOM/jaringan.
 */

export const SYNC_PROVIDERS = Object.freeze(['youtube', 'instagram', 'tiktok']);

export const PROVIDER_LABELS = Object.freeze({
  youtube: 'YouTube',
  instagram: 'Instagram',
  tiktok: 'TikTok',
});

export const PLATFORM_TO_PROVIDER = Object.freeze({
  YouTube: 'youtube',
  Instagram: 'instagram',
  TikTok: 'tiktok',
});

export function providerForPlatform(platform) {
  return PLATFORM_TO_PROVIDER[platform] || null;
}

function safeUrl(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return null;
  }
  const value = raw.trim();
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

function cleanHost(host) {
  return host.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
}

export function extractYouTubeId(raw) {
  const url = safeUrl(raw);
  if (!url) {
    return null;
  }
  const host = cleanHost(url.hostname);
  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0];
    return /^[A-Za-z0-9_-]{11}$/.test(id || '') ? id : null;
  }
  if (host === 'youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') {
      const id = url.searchParams.get('v') || '';
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    const match = /^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})(?:[/?#]|$)/.exec(url.pathname);
    return match ? match[1] : null;
  }
  return null;
}

export function extractInstagramShortcode(raw) {
  const url = safeUrl(raw);
  if (!url) {
    return null;
  }
  const host = cleanHost(url.hostname);
  if (host !== 'instagram.com' && !host.endsWith('.instagram.com')) {
    return null;
  }
  const match = /^\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/.exec(url.pathname);
  return match ? match[1] : null;
}

export function extractTikTokId(raw) {
  const url = safeUrl(raw);
  if (!url) {
    return null;
  }
  const host = cleanHost(url.hostname);
  if (host !== 'tiktok.com' && !host.endsWith('.tiktok.com')) {
    return null;
  }
  const match = /\/video\/(\d{5,25})/.exec(url.pathname);
  return match ? match[1] : null;
}

/**
 * Mengembalikan provider + ID postingan dari URL.
 * `postId` bisa null untuk Instagram (shortcode tetap dipakai untuk matching)
 * atau untuk short link TikTok yang tidak memuat ID video.
 */
export function parsePostUrl(raw) {
  const url = safeUrl(raw);
  if (!url) {
    return null;
  }
  const host = cleanHost(url.hostname);
  if (host === 'youtu.be' || host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
    const postId = extractYouTubeId(raw);
    return postId ? { provider: 'youtube', postId, url: url.href } : null;
  }
  if (host === 'instagram.com' || host.endsWith('.instagram.com')) {
    const postId = extractInstagramShortcode(raw);
    return postId ? { provider: 'instagram', postId, url: url.href } : null;
  }
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
    const postId = extractTikTokId(raw);
    return { provider: 'tiktok', postId, url: url.href };
  }
  return null;
}
