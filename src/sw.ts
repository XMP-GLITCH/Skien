/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { db, nowIso, save, uid, type InboxItem } from './db';
import { firstUrl } from './lib/links';

declare const self: ServiceWorkerGlobalScope;

self.skipWaiting();
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// The app is a single page: every navigation is served from the cached shell (works offline).
// body models: keep them once fetched, so the 3D figure opens instantly and offline
registerRoute(({ url }) => url.pathname.startsWith('/models/'), new CacheFirst({ cacheName: 'models-v1' }));
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/api\//, /^\/share-receive/] }));

// Android share menu -> Inbox.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === 'POST' && url.pathname === '/share-receive') {
    event.respondWith(receiveShare(event.request));
  }
});

async function receiveShare(req: Request): Promise<Response> {
  try {
    const form = await req.formData();
    const title = (form.get('title') as string | null)?.trim() || undefined;
    const text = (form.get('text') as string | null)?.trim() || undefined;
    const url = (form.get('url') as string | null)?.trim() || firstUrl(text) || undefined;
    const files = form.getAll('images').filter((f): f is File => f instanceof File && f.size > 0);
    const base = { receivedAt: nowIso(), updatedAt: '', captured: 0 as const };

    for (const f of files) {
      const assetId = uid();
      await db.assets.put({ id: assetId, full: f, uploaded: 0 });
      const item: InboxItem = { id: uid(), ...base, assetId, title };
      await save('inbox', item);
    }
    if (url || (!files.length && text)) {
      const cleanText = text && url ? text.replace(url, '').trim() || undefined : text;
      const item: InboxItem = { id: uid(), ...base, url, text: cleanText, title };
      await save('inbox', item);
    }
  } catch (e) {
    console.warn('share failed', e);
  }
  return Response.redirect('/inbox', 303);
}
