import { zipSync, strToU8 } from 'fflate';
import { db, SYNC_TABLES } from '../db';

/** Everything in one .zip: data as JSON plus every photo as a file. */
export async function exportAll() {
  const files: Record<string, Uint8Array> = {};
  const data: Record<string, unknown[]> = {};
  for (const t of SYNC_TABLES) data[t] = (await db.table(t).toArray()).filter((r: any) => !r.deleted);
  files['journal.json'] = strToU8(JSON.stringify({ exportedAt: new Date().toISOString(), version: 1, data }, null, 1));
  const assets = await db.assets.toArray();
  for (const a of assets) {
    const blob = a.full ?? a.thumb;
    if (blob) files[`photos/${a.id}.jpg`] = new Uint8Array(await blob.arrayBuffer());
  }
  const zip = zipSync(files, { level: 0 });
  const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: 'application/zip' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `crochet-journal-${new Date().toISOString().slice(0, 10)}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Bring a downloaded journal back in (from another device or the old web address). Newer local copies win. */
export async function importAll(file: File): Promise<{ pieces: number; photos: number }> {
  const { unzipSync, strFromU8 } = await import('fflate');
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()));
  const j = files['journal.json'];
  if (!j) throw new Error('not a journal');
  const { data } = JSON.parse(strFromU8(j)) as { data: Record<string, any[]> };
  let pieces = 0;
  await db.transaction('rw', SYNC_TABLES.map((t) => db.table(t)), async () => {
    for (const t of SYNC_TABLES) {
      const rows = data[t];
      if (!Array.isArray(rows)) continue;
      const have = new Map((await db.table(t).bulkGet(rows.map((r) => r.id))).filter(Boolean).map((r: any) => [r.id, r]));
      const put = rows.filter((r) => !have.has(r.id) || String((have.get(r.id) as any).updatedAt) < String(r.updatedAt));
      await db.table(t).bulkPut(put);
      if (t === 'pieces') pieces = rows.length;
    }
  });
  let photos = 0;
  for (const [name, bytes] of Object.entries(files)) {
    const m = name.match(/^photos\/(.+)\.jpg$/);
    if (!m) continue;
    if (await db.assets.get(m[1])) continue;
    const blob = new Blob([bytes as BlobPart], { type: 'image/jpeg' });
    await db.assets.put({ id: m[1], full: blob, thumb: blob });
    photos++;
  }
  return { pieces, photos };
}
