import { addImage } from './images';
import { parseLink, youtubeThumb } from './links';

export interface Captured { title?: string; site: string; thumbAssetId?: string }

/** Grab a link's title and picture once, and keep the picture on the device. Best effort. */
export async function captureLink(url: string): Promise<Captured> {
  const p = parseLink(url);
  const out: Captured = { site: p.label };
  if (!navigator.onLine) return out;
  let image: string | undefined;
  try {
    const r = await fetch(`/api/preview?url=${encodeURIComponent(p.url)}`);
    if (r.ok) {
      const j = await r.json();
      out.title = j.title || undefined;
      image = j.image || undefined;
    }
  } catch { /* offline or blocked */ }
  if (p.site === 'youtube' && p.id) image = youtubeThumb(p.id);
  if (image) {
    try {
      const r = await fetch(`/api/preview?img=${encodeURIComponent(image)}`);
      if (r.ok) {
        const blob = await r.blob();
        if (blob.type.startsWith('image/')) out.thumbAssetId = await addImage(blob);
      }
    } catch { /* ignore */ }
  }
  return out;
}
