export type Site = 'youtube' | 'pinterest' | 'instagram' | 'tiktok' | 'web';

export interface ParsedLink { url: string; site: Site; id?: string; host: string; label: string }

export function firstUrl(text?: string): string | undefined {
  if (!text) return;
  const m = text.match(/https?:\/\/[^\s<>"']+/i);
  return m?.[0];
}

export function parseLink(raw: string): ParsedLink {
  let url = raw.trim();
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  let u: URL;
  try { u = new URL(url); } catch { return { url, site: 'web', host: url, label: url }; }
  const host = u.hostname.replace(/^www\.|^m\./, '');
  // YouTube
  if (/(^|\.)youtube\.com$|(^|\.)youtu\.be$|youtube-nocookie\.com$/.test(host)) {
    let id = '';
    if (host.endsWith('youtu.be')) id = u.pathname.slice(1).split('/')[0];
    else if (u.pathname.startsWith('/watch')) id = u.searchParams.get('v') || '';
    else {
      const m = u.pathname.match(/\/(shorts|embed|live|v)\/([\w-]{6,})/);
      if (m) id = m[2];
    }
    return { url, site: 'youtube', id: id || undefined, host, label: 'YouTube' };
  }
  if (/pinterest\.|pin\.it$/.test(host)) {
    const m = u.pathname.match(/\/pin\/(?:[^/]*--)?(\d+)/);
    return { url, site: 'pinterest', id: m?.[1], host, label: 'Pinterest' };
  }
  if (/instagram\.com$/.test(host)) {
    const m = u.pathname.match(/\/(p|reel|reels|tv)\/([\w-]+)/);
    return { url, site: 'instagram', id: m ? `${m[1] === 'reels' ? 'reel' : m[1]}/${m[2]}` : undefined, host, label: 'Instagram' };
  }
  if (/tiktok\.com$/.test(host)) {
    const m = u.pathname.match(/\/video\/(\d+)/);
    return { url, site: 'tiktok', id: m?.[1], host, label: 'TikTok' };
  }
  return { url, site: 'web', host, label: host };
}

export function embedUrl(p: ParsedLink): string | undefined {
  if (!p.id) return;
  switch (p.site) {
    case 'youtube':
      return `https://www.youtube-nocookie.com/embed/${p.id}?rel=0&modestbranding=1&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;
    case 'pinterest':
      return `https://assets.pinterest.com/ext/embed.html?id=${p.id}`;
    case 'instagram':
      return `https://www.instagram.com/${p.id}/embed`;
    case 'tiktok':
      return `https://www.tiktok.com/embed/v2/${p.id}`;
  }
}

export const youtubeThumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
