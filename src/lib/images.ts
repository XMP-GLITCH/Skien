import { db, save, uid, type AssetMeta } from '../db';

async function resize(src: Blob, max: number, quality: number): Promise<{ blob: Blob; width: number; height: number }> {
  const bmp = await createImageBitmap(src);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const blob: Blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', quality));
  return { blob, width: w, height: h };
}

/** Store an image: compressed original (2048px) + thumbnail (600px). Returns the asset id. */
export async function addImage(file: Blob): Promise<string> {
  const id = uid();
  const full = await resize(file, 2048, 0.85);
  const thumb = await resize(file, 600, 0.8);
  await db.assets.put({ id, full: full.blob, thumb: thumb.blob, uploaded: 0 });
  const meta: AssetMeta = { id, mime: 'image/jpeg', width: full.width, height: full.height, updatedAt: '' };
  await save('assetMeta', meta);
  return id;
}

const urlCache = new Map<string, string>();
export function cachedUrl(key: string, blob: Blob) {
  let u = urlCache.get(key);
  if (!u) {
    u = URL.createObjectURL(blob);
    urlCache.set(key, u);
  }
  return u;
}

/** Shared images arrive raw from the share menu; shrink them and register them like any other photo. */
export async function finishRawAsset(id: string) {
  const a = await db.assets.get(id);
  if (!a?.full || a.thumb) return;
  const full = await resize(a.full, 2048, 0.85);
  const thumb = await resize(a.full, 600, 0.8);
  await db.assets.put({ id, full: full.blob, thumb: thumb.blob, uploaded: 0 });
  await save('assetMeta', { id, mime: 'image/jpeg', width: full.width, height: full.height, updatedAt: '' });
}
