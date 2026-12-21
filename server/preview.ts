// Fetch a shared link's title and picture so the journal can keep them on the device.

const UA = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

function allowed(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (!/^https?:$/.test(u.protocol)) return null;
    const h = u.hostname.toLowerCase();
    if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return null;
    if (/^(\d+\.){3}\d+$/.test(h)) {
      const [a, b] = h.split('.').map(Number);
      if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return null;
    }
    if (h.includes(':')) return null; // raw IPv6
    return u;
  } catch {
    return null;
  }
}

const meta = (html: string, names: string[]) => {
  for (const n of names) {
    const re = new RegExp(`<meta[^>]+(?:property|name)=["']${n}["'][^>]*>`, 'i');
    const tag = html.match(re)?.[0];
    const c = tag?.match(/content=["']([^"']*)["']/i)?.[1];
    if (c) return decode(c);
  }
};
const decode = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();

export async function handlePreview(req: Request): Promise<Response> {
  const q = new URL(req.url).searchParams;
  const img = q.get('img');
  if (img) {
    const u = allowed(img);
    if (!u) return new Response('bad', { status: 400 });
    const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'image/*' }, redirect: 'follow' });
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !type.startsWith('image/')) return new Response('no image', { status: 404 });
    const buf = await r.arrayBuffer();
    if (buf.byteLength > 8_000_000) return new Response('too big', { status: 413 });
    return new Response(buf, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=86400' } });
  }

  const target = allowed(q.get('url') || '');
  if (!target) return Response.json({ error: 'bad url' }, { status: 400 });
  try {
    const r = await fetch(target, { headers: { 'User-Agent': UA, Accept: 'text/html', 'Accept-Language': 'en' }, redirect: 'follow' });
    const html = (await r.text()).slice(0, 600_000);
    let title = meta(html, ['og:title', 'twitter:title']) || decode(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || '');
    let image = meta(html, ['og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src']);
    if (image && image.startsWith('/')) image = new URL(image, r.url).toString();
    if (title.length > 160) title = title.slice(0, 157) + '...';
    return Response.json({ title: title || undefined, image: image || undefined, finalUrl: r.url }, { headers: { 'Cache-Control': 'public, max-age=3600' } });
  } catch {
    return Response.json({ error: 'fetch failed' }, { status: 502 });
  }
}
