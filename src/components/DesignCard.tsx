import { useEffect, useRef, useState } from 'react';
import type { DesignFill, DesignStroke } from '../db';
import { loadFigure, PAGE_H, renderDesign } from '../lib/design';

/** The design as it sits on the journal page: her figure, faint, wearing the piece. */
export default function DesignCard({ figure, who, strokes, fills, onOpen }: {
  figure: string; who: string; strokes: DesignStroke[]; fills: DesignFill[]; onOpen: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let on = true;
    loadFigure(figure).then((fig) => {
      if (!on || !ref.current) return;
      const art = renderDesign(fig, strokes, fills);
      let minY = Infinity, maxY = -Infinity;
      for (const s of strokes) for (const [, y] of s.points) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
      if (!Number.isFinite(minY)) { minY = PAGE_H * 0.12; maxY = PAGE_H * 0.62; }
      const R = art.height / PAGE_H;
      const pad = 70;
      const y0 = Math.max(0, (minY - pad) * R), y1 = Math.min(art.height, (maxY + pad) * R);
      const c = ref.current;
      const W = 640, H = 420;
      c.width = W; c.height = H;
      const g = c.getContext('2d')!;
      const k = Math.min(W / art.width, H / (y1 - y0));
      const dw = art.width * k, dh = (y1 - y0) * k;
      const dx = (W - dw) / 2, dy = (H - dh) / 2;
      g.globalAlpha = 0.6;
      g.drawImage(fig.croquis, 0, y0, art.width, y1 - y0, dx, dy, dw, dh);
      g.globalAlpha = 1;
      g.drawImage(art, 0, y0, art.width, y1 - y0, dx, dy, dw, dh);
      setReady(true);
    }).catch(() => {});
    return () => { on = false; };
  }, [figure, strokes, fills]);
  const empty = !strokes.length;
  return (
    <button className={`dcard ${ready ? 'ready' : ''}`} onClick={onOpen} aria-label="Open the design studio">
      <canvas ref={ref} />
      <span className="dcard-foot">
        <span><span className="label">Design</span> <span className="serif">{empty ? 'Start designing' : `On ${who === 'Me' ? 'me' : who}`}</span></span>
        <span className="dcard-go">{empty ? 'Open' : 'Edit · 3D'}</span>
      </span>
    </button>
  );
}
