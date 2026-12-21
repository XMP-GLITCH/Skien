import { db, onLocalChange, SYNC_TABLES, type SyncTable } from '../db';
import { decryptBytes, decryptJson, deriveKeys, encryptBytes, encryptJson, randomBytes, b64url, unb64url } from './crypto';
import { getSyncState, setSyncState } from './syncState';

interface Cred { journalId: string; salt: string; key: CryptoKey; token: string }
interface Wire { t: SyncTable; id: string; u: string; d: 0 | 1; c: string }

let cred: Cred | null = null;
let running = false;
let again = false;
let timer = 0;

const API = '/api/sync';

async function loadCred(): Promise<Cred | null> {
  if (cred) return cred;
  const m = await db.meta.get('sync');
  cred = m?.value ?? null;
  return cred;
}

const headers = (c: Cred, extra: Record<string, string> = {}) => ({ 'X-Journal': c.journalId, 'X-Auth': c.token, ...extra });

export async function isSyncOn() { return !!(await loadCred()); }
export async function getPairing() {
  const c = await loadCred();
  return c ? { journalId: c.journalId, salt: c.salt } : null;
}

/** First device: choose a passphrase, create the journal, queue everything for upload. */
export async function setupSync(passphrase: string) {
  const journalId = b64url(randomBytes(32));
  const saltBytes = randomBytes(16);
  const { key, token } = await deriveKeys(passphrase, saltBytes);
  const c: Cred = { journalId, salt: b64url(saltBytes), key, token };
  await db.transaction('rw', [db.meta, db.pending, ...SYNC_TABLES.map((t) => db.table(t))], async () => {
    for (const t of SYNC_TABLES) {
      const ids = (await db.table(t).toCollection().primaryKeys()) as string[];
      await db.pending.bulkPut(ids.map((id) => ({ key: `${t}:${id}`, table: t, id })));
    }
    await db.meta.put({ key: 'sync', value: c });
    await db.meta.delete('cursor');
  });
  await db.assets.toCollection().modify({ uploaded: 0 });
  cred = c;
  setSyncState({ enabled: true });
  await runSync();
}

/** Second device: join with the journal id + salt from the QR code and the passphrase. */
export async function joinSync(journalId: string, salt: string, passphrase: string): Promise<'ok' | 'wrong' | 'offline' | 'missing'> {
  if (!navigator.onLine) return 'offline';
  const { key, token } = await deriveKeys(passphrase, unb64url(salt));
  const c: Cred = { journalId, salt, key, token };
  const r = await fetch(`${API}?op=check`, { headers: headers(c) });
  if (r.status === 401) return 'wrong';
  if (r.status === 404) return 'missing';
  if (!r.ok) return 'offline';
  // Trial decrypt to be sure the passphrase is right.
  await db.meta.put({ key: 'sync', value: c });
  await db.meta.delete('cursor');
  cred = c;
  setSyncState({ enabled: true });
  await runSync();
  return 'ok';
}

export async function turnOffSync() {
  await db.meta.delete('sync');
  await db.meta.delete('cursor');
  cred = null;
  setSyncState({ enabled: false, state: 'idle' });
}

export function startSync() {
  void loadCred().then((c) => {
    if (!c) return;
    setSyncState({ enabled: true, state: navigator.onLine ? 'idle' : 'offline' });
    void runSync();
  });
  onLocalChange(() => schedule(5000));
  window.addEventListener('online', () => schedule(500));
  window.addEventListener('offline', () => cred && setSyncState({ state: 'offline' }));
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && schedule(300));
  window.setInterval(() => document.visibilityState === 'visible' && schedule(0), 45_000);
}

function schedule(ms: number) {
  clearTimeout(timer);
  timer = window.setTimeout(() => void runSync(), ms);
}

export async function runSync() {
  const c = await loadCred();
  if (!c) return;
  if (running) { again = true; return; }
  if (!navigator.onLine) { setSyncState({ state: 'offline' }); return; }
  running = true;
  setSyncState({ state: 'saving' });
  try {
    await push(c);
    await pull(c);
    await uploadAssets(c);
    setSyncState({ state: 'idle', lastAt: new Date().toISOString() });
    await db.meta.put({ key: 'lastSync', value: new Date().toISOString() });
  } catch (e) {
    console.warn('sync', e);
    setSyncState({ state: navigator.onLine ? 'error' : 'offline' });
    schedule(30_000);
  } finally {
    running = false;
    if (again) { again = false; schedule(500); }
  }
}

async function push(c: Cred) {
  for (;;) {
    const pend = await db.pending.limit(150).toArray();
    if (!pend.length) return;
    const batch: Wire[] = [];
    let size = 0;
    const done: { key: string; u: string; t: SyncTable; id: string }[] = [];
    for (const p of pend) {
      const rec = await db.table(p.table).get(p.id);
      if (!rec) { await db.pending.delete(p.key); continue; }
      const w: Wire = { t: p.table, id: p.id, u: rec.updatedAt, d: rec.deleted ? 1 : 0, c: await encryptJson(c.key, rec) };
      if (size + w.c.length > 3_500_000 && batch.length) break;
      batch.push(w);
      size += w.c.length;
      done.push({ key: p.key, u: rec.updatedAt, t: p.table, id: p.id });
    }
    if (!batch.length) return;
    const r = await fetch(`${API}?op=push`, { method: 'POST', headers: headers(c, { 'Content-Type': 'application/json' }), body: JSON.stringify({ records: batch }) });
    if (!r.ok) throw new Error(`push ${r.status}`);
    for (const d of done) {
      const cur = await db.table(d.t).get(d.id);
      if (!cur || cur.updatedAt === d.u) await db.pending.delete(d.key);
    }
  }
}

async function pull(c: Cred) {
  let cursor: string | undefined = (await db.meta.get('cursor'))?.value;
  let page: string | undefined;
  const newAssets: string[] = [];
  for (let guard = 0; guard < 200; guard++) {
    const q = new URLSearchParams({ op: 'pull' });
    if (cursor) q.set('since', cursor);
    if (page) q.set('page', page);
    const r = await fetch(`${API}?${q}`, { headers: headers(c) });
    if (r.status === 404) return; // nothing uploaded yet
    if (!r.ok) throw new Error(`pull ${r.status}`);
    const j: { records: Wire[]; cursor?: string; page?: string } = await r.json();
    for (const w of j.records) {
      const local = await db.table(w.t).get(w.id);
      if (local && local.updatedAt >= w.u) continue;
      const pendingLocal = await db.pending.get(`${w.t}:${w.id}`);
      if (pendingLocal && local && local.updatedAt >= w.u) continue;
      let rec;
      try { rec = await decryptJson<any>(c.key, w.c); } catch { continue; }
      await db.table(w.t).put(rec);
      if (w.t === 'assetMeta' && !rec.deleted) newAssets.push(rec.id);
    }
    if (j.page) { page = j.page; continue; }
    if (j.cursor) { cursor = j.cursor; await db.meta.put({ key: 'cursor', value: cursor }); }
    break;
  }
  // Fetch small thumbnails eagerly in the background; full photos only when opened.
  void (async () => {
    for (const id of newAssets) {
      const a = await db.assets.get(id);
      if (!a?.thumb) await requestAsset(id, 'thumb');
    }
  })();
}

async function uploadAssets(c: Cred) {
  const list = await db.assets.where('uploaded').equals(0).toArray();
  for (const a of list) {
    if (a.thumb) await putAsset(c, `${a.id}.t`, a.thumb);
    if (a.full) await putAsset(c, `${a.id}.f`, a.full);
    if (a.thumb || a.full) await db.assets.update(a.id, { uploaded: 1 });
  }
}

async function putAsset(c: Cred, k: string, blob: Blob) {
  const body = await encryptBytes(c.key, await blob.arrayBuffer());
  const r = await fetch(`${API}?op=asset&k=${encodeURIComponent(k)}`, { method: 'PUT', headers: headers(c, { 'Content-Type': 'application/octet-stream' }), body: body as BodyInit });
  if (!r.ok) throw new Error(`asset ${r.status}`);
}

const inflight = new Map<string, Promise<void>>();
export function requestAsset(id: string, kind: 'thumb' | 'full'): Promise<void> {
  const k = `${id}.${kind === 'thumb' ? 't' : 'f'}`;
  if (inflight.has(k)) return inflight.get(k)!;
  const p = (async () => {
    const c = await loadCred();
    if (!c || !navigator.onLine) return;
    const existing = await db.assets.get(id);
    if (kind === 'thumb' && existing?.thumb) return;
    if (kind === 'full' && existing?.full) return;
    const r = await fetch(`${API}?op=asset&k=${encodeURIComponent(k)}`, { headers: headers(c) });
    if (!r.ok) return;
    const plain = await decryptBytes(c.key, new Uint8Array(await r.arrayBuffer()));
    const blob = new Blob([plain], { type: 'image/jpeg' });
    const cur = await db.assets.get(id);
    await db.assets.put({ id, thumb: kind === 'thumb' ? blob : cur?.thumb, full: kind === 'full' ? blob : cur?.full, uploaded: 1 });
  })().catch(() => {}).finally(() => setTimeout(() => inflight.delete(k), 5000));
  inflight.set(k, p);
  return p;
}

export const syncEnabled = () => getSyncState().enabled;
