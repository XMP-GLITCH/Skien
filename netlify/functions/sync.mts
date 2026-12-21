import { getStore } from '@netlify/blobs';
import { handleSync, type Store } from '../../server/sync.js';

export default async (req: Request) => {
  const s = getStore({ name: 'journals', consistency: 'strong' });
  const store: Store = {
    get: async (k) => ((await s.get(k, { type: 'text' })) as string | null) ?? null,
    getJSON: async (k) => (await s.get(k, { type: 'json' })) ?? null,
    getBuf: async (k) => (await s.get(k, { type: 'arrayBuffer' })) ?? null,
    has: async (k) => !!(await s.getMetadata(k)),
    set: async (k, v) => { await s.set(k, v); },
    setJSON: async (k, v) => { await s.setJSON(k, v); },
    keys: async (prefix) => (await s.list({ prefix })).blobs.map((b) => b.key),
    del: async (keys) => { for (const k of keys) await s.delete(k); },
  };
  return handleSync(req, store);
};
