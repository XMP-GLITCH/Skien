import { db, save } from '../db';
import { captureLink } from './capture';
import { finishRawAsset } from './images';
import { firstUrl } from './links';

let running = false;
export async function processInbox() {
  if (running) return;
  running = true;
  try {
    const items = await db.inbox.filter((i) => !i.deleted && !i.captured).toArray();
    for (const it of items) {
      if (it.assetId) {
        try { await finishRawAsset(it.assetId); } catch { /* keep raw */ }
      }
      const url = it.url || firstUrl(it.text);
      if (url && !navigator.onLine) continue;
      let patch: Partial<typeof it> = { captured: 1 };
      if (url) {
        const cap = await captureLink(url);
        patch = { ...patch, url, title: it.title || cap.title, thumbAssetId: cap.thumbAssetId, site: cap.site };
      }
      const cur = await db.inbox.get(it.id);
      if (cur && !cur.deleted) await save('inbox', { ...cur, ...patch });
    }
  } finally {
    running = false;
  }
}
