import { useEffect, useState } from 'react';

export type SyncStatus = { enabled: boolean; state: 'idle' | 'saving' | 'offline' | 'error'; lastAt?: string };
let status: SyncStatus = { enabled: false, state: 'idle' };
const subs = new Set<(s: SyncStatus) => void>();
export const getSyncState = () => status;
export function setSyncState(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  subs.forEach((f) => f(status));
}
export function useSyncState() {
  const [s, setS] = useState(status);
  useEffect(() => { subs.add(setS); return () => { subs.delete(setS); }; }, []);
  return s;
}
