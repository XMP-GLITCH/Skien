import { useLayoutEffect, useRef, useState } from 'react';

/**
 * Words that change in place: letters the old and new word share slide to their new spot,
 * new letters rise in, old ones fade out. ("Skip" → "Next" keeps nothing; "Next" → "Done"
 * keeps the e and the n, and you can see them travel.)
 */
type L = { ch: string; key: string };
const letters = (t: string): L[] => {
  const seen: Record<string, number> = {};
  return [...t].map((ch) => {
    const c = ch.toLowerCase();
    seen[c] = (seen[c] ?? 0) + 1;
    return { ch, key: `${c}${seen[c]}` };
  });
};

export default function TextMorph({ text, className }: { text: string; className?: string }) {
  const host = useRef<HTMLSpanElement>(null);
  const prevPos = useRef<Map<string, number>>(new Map());
  const [gone, setGone] = useState<{ ls: L[]; pos: Map<string, number> } | null>(null);
  const prevText = useRef(text);
  const now = letters(text);

  // remember where every letter sits, before the change paints
  const measure = () => {
    const m = new Map<string, number>();
    host.current?.querySelectorAll<HTMLElement>('[data-k]').forEach((el) => m.set(el.dataset.k!, el.offsetLeft));
    return m;
  };

  if (prevText.current !== text) {
    const old = letters(prevText.current);
    const keep = new Set(now.map((l) => l.key));
    const leaving = old.filter((l) => !keep.has(l.key));
    prevText.current = text;
    if (leaving.length) setTimeout(() => setGone({ ls: leaving, pos: prevPos.current }), 0);
  }

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const before = prevPos.current;
    const after = measure();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.querySelectorAll<HTMLElement>('[data-k]').forEach((s) => {
      const k = s.dataset.k!;
      if (reduce) return;
      if (before.has(k)) {
        const dx = before.get(k)! - after.get(k)!;
        if (dx) s.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.34, 1.3, 0.5, 1)' });
      } else if (before.size) {
        s.animate([{ opacity: 0, transform: 'translateY(0.45em)', filter: 'blur(3px)' }, { opacity: 1, transform: 'none', filter: 'none' }], { duration: 360, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', delay: 60, fill: 'backwards' });
      }
    });
    prevPos.current = after;
  }, [text]);

  return (
    <span ref={host} className={`tmorph ${className ?? ''}`} aria-label={text} style={{ position: 'relative', display: 'inline-block', whiteSpace: 'pre' }}>
      {now.map((l) => <span key={l.key} data-k={l.key} aria-hidden="true" style={{ display: 'inline-block' }}>{l.ch}</span>)}
      {gone && gone.ls.map((l) => (
        <span key={'x' + l.key} aria-hidden="true" className="tmorph-out" style={{ position: 'absolute', left: gone.pos.get(l.key) ?? 0, top: 0 }}
          onAnimationEnd={() => setGone(null)}>{l.ch}</span>
      ))}
    </span>
  );
}
