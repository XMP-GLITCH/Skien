
// Encrypted sync store. Every record body is ciphertext produced on Sabi's device.
// Layout under <journalId>/:  auth | r/<table>/<id> | b/<time>-<rand> | a/<assetKey> | old/<day>/<table>/<id>

type Wire = { t: string; id: string; u: string; d: 0 | 1; c: string };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

async function sha256(s: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, '0')).join('');
}

const validId = (s: string | null) => !!s && /^[A-Za-z0-9_-]{20,64}$/.test(s);
const safePart = (s: string) => /^[A-Za-z0-9_.:-]{1,80}$/.test(s);
const batchKey = () => `${String(Date.now()).padStart(15, '0')}-${Math.random().toString(36).slice(2, 8)}`;
const MAX_RESPONSE = 4_000_000;

/** Storage the sync needs; Netlify Blobs and Vercel Blob each provide one. */
export interface Store {
  get(key: string): Promise<string | null>;
  getJSON<T>(key: string): Promise<T | null>;
  getBuf(key: string): Promise<ArrayBuffer | null>;
  has(key: string): Promise<boolean>;
  set(key: string, v: string | ArrayBuffer): Promise<void>;
  setJSON(key: string, v: unknown): Promise<void>;
  keys(prefix: string): Promise<string[]>;
  del(keys: string[]): Promise<void>;
}

export async function handleSync(req: Request, store: Store): Promise<Response> {
  const url = new URL(req.url);
  const op = url.searchParams.get('op');
  const jid = req.headers.get('x-journal');
  const token = req.headers.get('x-auth') || '';
  if (!validId(jid) || token.length < 32) return json({ error: 'bad request' }, 400);

  const root = `${jid}/`;
  const authHash = await sha256(token);
  const stored = await store.get(`${root}auth`);
  const isWrite = req.method === 'POST' || req.method === 'PUT';

  if (!stored) {
    if (!isWrite) return json({ error: 'not found' }, 404);
    await store.set(`${root}auth`, authHash);
  } else if (stored !== authHash) {
    return json({ error: 'unauthorised' }, 401);
  }

  if (op === 'check') return json({ ok: true });

  if (op === 'push' && req.method === 'POST') {
    const body = (await req.json()) as { records: Wire[] };
    if (!Array.isArray(body.records) || body.records.length > 500) return json({ error: 'bad batch' }, 400);
    const day = new Date().toISOString().slice(0, 10);
    const accepted: Wire[] = [];
    for (const w of body.records) {
      if (!safePart(w.t) || !safePart(w.id) || typeof w.c !== 'string' || typeof w.u !== 'string') continue;
      const key = `${root}r/${w.t}/${w.id}`;
      const existing = await store.getJSON<Wire>(key);
      if (existing && existing.u > w.u) continue; // server already has something newer
      if (existing) {
        const oldKey = `${root}old/${day}/${w.t}/${w.id}`;
        if (!(await store.has(oldKey))) await store.setJSON(oldKey, existing);
      }
      await store.setJSON(key, w);
      accepted.push(w);
    }
    if (accepted.length) await store.setJSON(`${root}b/${batchKey()}`, accepted);
    if (Math.random() < 0.05) await prune(store, root);
    return json({ ok: true, accepted: accepted.length });
  }

  if (op === 'pull') {
    const since = url.searchParams.get('since');
    const page = url.searchParams.get('page');
    const bkeys = (await store.keys(`${root}b/`)).sort();
    const latest = bkeys[bkeys.length - 1]?.slice(root.length + 2);

    if (!since) {
      // Full download for a new device, paged by size.
      const keys = (await store.keys(`${root}r/`)).sort();
      if (!keys.length && !stored) return json({ error: 'not found' }, 404);
      let i = Number(page || 0);
      const out: Wire[] = [];
      let size = 0;
      for (; i < keys.length; i++) {
        const w = await store.getJSON<Wire>(keys[i]);
        if (!w) continue;
        if (size + w.c.length > MAX_RESPONSE && out.length) break;
        out.push(w);
        size += w.c.length;
      }
      return json(i < keys.length ? { records: out, page: String(i) } : { records: out, cursor: latest });
    }

    // Incremental: batches after the cursor, with a 60s overlap so nothing written concurrently is missed.
    const sinceMs = Number(since.split('-')[0]);
    const from = page ?? `${String(Math.max(0, sinceMs - 60_000)).padStart(15, '0')}`;
    const todo = bkeys.map((k) => k.slice(root.length + 2)).filter((k) => (page ? k > from : k >= from));
    const out: Wire[] = [];
    let size = 0;
    let last: string | undefined;
    for (const k of todo) {
      const arr = await store.getJSON<Wire[]>(`${root}b/${k}`);
      if (!arr) continue;
      const add = arr.reduce((s, w) => s + w.c.length, 0);
      if (size + add > MAX_RESPONSE && out.length) return json({ records: out, page: last });
      out.push(...arr);
      size += add;
      last = k;
    }
    return json({ records: out, cursor: latest ?? since });
  }

  if (op === 'asset') {
    const k = url.searchParams.get('k') || '';
    if (!safePart(k)) return json({ error: 'bad key' }, 400);
    if (req.method === 'PUT') {
      const buf = await req.arrayBuffer();
      if (buf.byteLength > 5_500_000) return json({ error: 'too big' }, 413);
      await store.set(`${root}a/${k}`, buf);
      return json({ ok: true });
    }
    const data = await store.getBuf(`${root}a/${k}`);
    if (!data) return json({ error: 'not found' }, 404);
    return new Response(data, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'private, max-age=31536000, immutable' } });
  }

  return json({ error: 'unknown op' }, 400);
}

/** Keep 7 days of earlier versions, drop the rest. */
async function prune(store: Store, root: string) {
  const cutoff = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
  const old = await store.keys(`${root}old/`);
  const drop = old.filter((k) => k.slice(`${root}old/`.length, `${root}old/`.length + 10) < cutoff);
  if (drop.length) await store.del(drop);
}
