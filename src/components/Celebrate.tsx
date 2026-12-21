import { useEffect, useRef } from 'react';

/**
 * Finishing a piece deserves a moment: snippets of her yarn burst up and drift down,
 * and one word writes itself across the screen. It's over in under two seconds.
 */
export default function Celebrate({ colours, word = 'Finished', onDone }: { colours: string[]; word?: string; onDone: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const cols = useRef(colours);
  useEffect(() => {
    const colours = cols.current;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const c = cv.current!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth, H = window.innerHeight;
    c.width = W * dpr; c.height = H * dpr;
    const g = c.getContext('2d')!;
    g.scale(dpr, dpr);
    const palette = [...colours, '#E8B84A', '#FBF8F3'];
    const bits = reduce ? [] : Array.from({ length: 90 }, () => {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const sp = 9 + Math.random() * 11;
      return {
        x: W / 2 + (Math.random() - 0.5) * 60, y: H * 0.62,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.4,
        len: 10 + Math.random() * 16, curl: (Math.random() - 0.5) * 1.6,
        col: palette[Math.floor(Math.random() * palette.length)], w: 2.4 + Math.random() * 1.6,
      };
    });
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = now - start;
      g.clearRect(0, 0, W, H);
      for (const b of bits) {
        b.vy += 0.38; b.vx *= 0.985; b.vy *= 0.985;
        b.x += b.vx; b.y += b.vy; b.rot += b.vr;
        g.save();
        g.translate(b.x, b.y); g.rotate(b.rot);
        g.globalAlpha = Math.max(0, 1 - Math.max(0, t - 1100) / 600);
        g.strokeStyle = b.col; g.lineWidth = b.w; g.lineCap = 'round';
        g.beginPath();
        g.moveTo(-b.len / 2, 0);
        g.quadraticCurveTo(0, b.curl * b.len, b.len / 2, 0);
        g.stroke();
        g.restore();
      }
      if (t < 1800) raf = requestAnimationFrame(tick); else done.current();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="celebrate" aria-live="polite">
      <canvas ref={cv} />
      <div className="celebrate-word" aria-label={word}>
        {[...word].map((ch, i) => <span key={i} style={{ ['--i' as any]: i }}>{ch}</span>)}
        <span className="celebrate-dot" style={{ ['--i' as any]: word.length }}>.</span>
      </div>
    </div>
  );
}
