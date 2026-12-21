import { del, get, head, list, put } from '@vercel/blob';
import { handleSync, type Store } from '../server/sync.js';

// Sabi's journal sync on Vercel: private Blob storage, every record already encrypted on her device.
const P = 'journals/';
const read = async (k: string) => {
  const r = await get(P + k, { access: 'private', useCache: false });
  if (!r || r.statusCode !== 200) return null;
  return new Response(r.stream).arrayBuffer();
};
const store: Store = {
  get: async (k) => { const b = await read(k); return b ? new TextDecoder().decode(b) : null; },
  getJSON: async (k) => { const b = await read(k); return b ? JSON.parse(new TextDecoder().decode(b)) : null; },
  getBuf: read,
  has: async (k) => { try { await head(P + k); return true; } catch { return false; } },
  set: async (k, v) => { await put(P + k, v as any, { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/octet-stream', cacheControlMaxAge: 60 }); },
  setJSON: async (k, v) => { await put(P + k, JSON.stringify(v), { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json', cacheControlMaxAge: 60 }); },
  keys: async (prefix) => {
    const out: string[] = [];
    let cursor: string | undefined;
    do {
      const r = await list({ prefix: P + prefix, cursor, limit: 1000 });
      out.push(...r.blobs.map((b) => b.pathname.slice(P.length)));
      cursor = r.hasMore ? r.cursor : undefined;
    } while (cursor);
    return out;
  },
  del: async (keys) => { for (let i = 0; i < keys.length; i += 100) await del(keys.slice(i, i + 100).map((k) => P + k)); },
};

const run = (req: Request) => handleSync(req, store);
export { run as GET, run as POST, run as PUT };
