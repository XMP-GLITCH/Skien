import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';

/**
 * Tiny router with intentional motion.
 * Every screen change runs inside a View Transition (when the browser has it), so going deeper
 * slides forward, going back slides back, switching tabs cross-fades, and anything that carries
 * the same view-transition-name on both screens (a piece's cover and title) travels between them.
 */
type Dir = 'forward' | 'back' | 'tab';
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

let idx: number = history.state?.idx ?? 0;
if (history.state?.idx === undefined) history.replaceState({ ...(history.state ?? {}), idx }, '');

const canAnimate = () =>
  typeof (document as any).startViewTransition === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function transition(update: () => void, dir: Dir) {
  if (!canAnimate()) { update(); return; }
  document.documentElement.dataset.nav = dir;
  try {
    const t = (document as any).startViewTransition(() => flushSync(update));
    t.finished.finally(() => { delete document.documentElement.dataset.nav; });
  } catch { update(); }
}

export function navigate(to: string, replace = false, dir: Dir = 'forward') {
  if (to === location.pathname + location.search) return;
  transition(() => {
    if (replace) history.replaceState({ idx }, '', to);
    else { idx += 1; history.pushState({ idx }, '', to); }
    notify();
    window.scrollTo(0, 0);
  }, dir);
}

export function back(fallback = '/') {
  if (idx > 0) {
    history.back(); // popstate runs the transition
  } else navigate(fallback, true, 'back');
}

// Browser / Android back button
window.addEventListener('popstate', (e) => {
  const to: number = e.state?.idx ?? 0;
  const dir: Dir = to < idx ? 'back' : 'forward';
  idx = to;
  transition(notify, dir);
});

export function usePath() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const f = () => setPath(location.pathname);
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  return path;
}

/** A name for elements that should travel between screens, e.g. a piece's cover. */
export const vt = (name: string) => ({ viewTransitionName: name.replace(/[^a-zA-Z0-9_-]/g, '-') } as React.CSSProperties);
