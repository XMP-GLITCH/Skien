import { useEffect, useState } from 'react';

let deferred: any = null;
const subs = new Set<() => void>();
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e;
  subs.forEach((f) => f());
});

export const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone;

export function useInstall() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  return {
    canPrompt: !!deferred && !isInstalled(),
    prompt: async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; subs.forEach((f) => f()); },
  };
}
