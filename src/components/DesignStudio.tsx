import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DesignFill, DesignStroke } from '../db';
import { strokeOutline, svgPath } from './InkSheet';
import { allStrokes, canFill, centreX, loadFigure, PAGE_H, PATTERNS, renderDesign, starter, STARTERS, strokesKey, tileURL, type Figure } from '../lib/design';
import { YARN_PALETTE } from '../lib/yarn3d';
import { toast } from './ui';
import FigureWait from './FigureWait';

const DesignOn3D = lazy(() => import('./DesignOn3D'));

type Tool = 'pen' | 'fill' | 'erase';
type Snap = { strokes: DesignStroke[]; fills: DesignFill[] };
const INK = ['#1F1612', '#6B5B50', '#C8553D', '#FBF8F3'];
const SIZES = [2.4, 3.6, 6];

/** Ready-made looks: a starting outline already dressed in a stitch and her colour. */
const LOOKS: { id: string; name: string; shape: string; pattern: string; two?: boolean }[] = [
  { id: 'shell-bikini', name: 'Shell bikini', shape: 'bikini', pattern: 'shell' },
  { id: 'granny-crop', name: 'Granny crop top', shape: 'crop', pattern: 'granny' },
  { id: 'mesh-dress', name: 'Mesh beach dress', shape: 'dress', pattern: 'mesh' },
  { id: 'stripe-skirt', name: 'Striped skirt', shape: 'skirt', pattern: 'stripes', two: true },
  { id: 'rib-shorts', name: 'Ribbed shorts', shape: 'shorts', pattern: 'rib' },
  { id: 'bobble-cardi', name: 'Bobble cardigan', shape: 'cardigan', pattern: 'bobble' },
];

/** Spots safely inside each closed shape of a starter (for its ready-made fills). */
function insidePoints(f: Figure, strokes: DesignStroke[]) {
  const cx = centreX(f);
  const out: [number, number][] = [];
  for (const s of strokes) {
    let sx = 0, sy = 0;
    for (const [x, y] of s.points) { sx += x; sy += y; }
    const n = s.points.length;
    const cands: [number, number][] = [[(sx / n + cx) / 2, sy / n], [sx / n, sy / n], [cx - 6, sy / n]];
    const hit = cands.find(([x, y]) => canFill(f, strokes, x, y));
    if (hit && !out.some(([x, y]) => regionId(f, strokes, x, y) === regionId(f, strokes, hit[0], hit[1]))) out.push(hit);
  }
  return out;
}
const lookFills = (f: Figure, strokes: DesignStroke[], look: { pattern: string; two?: boolean }, yarn: string, yarn2: string): DesignFill[] =>
  insidePoints(f, strokes).map(([x, y]) => ({ x, y, colour: yarn, colour2: look.two || look.pattern === 'granny' ? yarn2 : undefined, pattern: look.pattern, mirror: true }));

export default function DesignStudio({ figureName, who, strokes: s0, fills: f0, yarns, onChange, onClose }: {
  figureName: string; who: string; strokes: DesignStroke[]; fills: DesignFill[]; yarns: string[];
  onChange: (strokes: DesignStroke[], fills: DesignFill[]) => void; onClose: () => void;
}) {
  const [fig, setFig] = useState<Figure | null>(null);
  const [doc, setDoc] = useState<Snap>({ strokes: s0, fills: f0 });
  const past = useRef<Snap[]>([]);
  const future = useRef<Snap[]>([]);
  const [, bump] = useState(0);
  const [tool, setTool] = useState<Tool>(s0.length ? 'fill' : 'pen');
  const [mirror, setMirror] = useState(true);
  const [ink, setInk] = useState(INK[0]);
  const [size, setSize] = useState(1);
  const palette = useMemo(() => [...new Set([...yarns, ...YARN_PALETTE])].slice(0, 10), [yarns]);
  const [yarn, setYarn] = useState(palette[0]);
  const [yarn2, setYarn2] = useState('#FBF8F3');
  const [pattern, setPattern] = useState('sc');
  const [sheet, setSheet] = useState<null | 'start'>(s0.length ? null : 'start');
  const [show3d, setShow3d] = useState(false);
  const [pour, setPour] = useState<{ x: number; y: number; k: number } | null>(null);

  const art = useRef<HTMLCanvasElement>(null);
  const live = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ z: 1, x: 0, y: 0 });

  useEffect(() => { let on = true; loadFigure(figureName).then((f) => on && setFig(f)).catch(() => toast("Couldn't load the figure.")); return () => { on = false; }; }, [figureName]);

  // repaint the finished picture whenever the design changes
  useEffect(() => { if (fig && art.current) renderDesign(fig, doc.strokes, doc.fills, art.current); }, [fig, doc]);

  const commit = useCallback((next: Snap) => {
    past.current.push(doc);
    if (past.current.length > 80) past.current.shift();
    future.current = [];
    setDoc(next);
    onChange(next.strokes, next.fills);
  }, [doc, onChange]);
  const undo = () => { const p = past.current.pop(); if (!p) return; future.current.push(doc); setDoc(p); onChange(p.strokes, p.fills); bump((n) => n + 1); };
  const redo = () => { const n = future.current.pop(); if (!n) return; past.current.push(doc); setDoc(n); onChange(n.strokes, n.fills); bump((k) => k + 1); };

  // ---------- pointer: one finger or the pen draws; two fingers move and zoom ----------
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const drawing = useRef<{ id: number; s: DesignStroke } | null>(null);
  const pinch = useRef<{ d: number; mx: number; my: number; v: typeof view } | null>(null);
  const sawPen = useRef(false);

  const toPageXY = (e: { clientX: number; clientY: number }) => {
    const r = page.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * fig!.W, ((e.clientY - r.top) / r.height) * PAGE_H] as const;
  };

  const paintLive = () => {
    const c = live.current;
    if (!c || !fig) return;
    const g = c.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    const d = drawing.current;
    if (!d) return;
    g.setTransform(c.width / fig.W, 0, 0, c.height / PAGE_H, 0, 0);
    g.fillStyle = d.s.colour;
    for (const s of allStrokes([d.s], centreX(fig))) g.fill(new Path2D(svgPath(strokeOutline(s, true))));
  };

  const down = (e: React.PointerEvent) => {
    if (!fig) return;
    if (e.pointerType === 'pen') sawPen.current = true;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2 || (e.pointerType === 'touch' && sawPen.current)) {
      // second finger: stop drawing, start moving the page
      drawing.current = null; paintLive();
      const [a, b] = [...pts.current.values()];
      if (a && b) pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, v: view };
      return;
    }
    const [x, y] = toPageXY(e);
    if (tool === 'fill') return doFill(x, y);
    if (tool === 'erase') return eraseAt(x, y);
    drawing.current = { id: e.pointerId, s: { points: [[x, y, e.pointerType === 'pen' ? e.pressure || 0.5 : 0.6]], colour: ink, size: SIZES[size], tool: 'pen', mirror } };
    paintLive();
  };
  const move = (e: React.PointerEvent) => {
    if (!pts.current.has(e.pointerId)) return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pc = pinch.current;
    if (pc && pts.current.size >= 2) {
      const [a, b] = [...pts.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const z = Math.max(1, Math.min(5, pc.v.z * (d / pc.d)));
      setView({ z, x: pc.v.x + ((a.x + b.x) / 2 - pc.mx), y: pc.v.y + ((a.y + b.y) / 2 - pc.my) });
      return;
    }
    const d = drawing.current;
    if (d && d.id === e.pointerId) {
      const evs = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [e.nativeEvent];
      for (const ev of evs) { const [x, y] = toPageXY(ev); d.s.points.push([x, y, e.pointerType === 'pen' ? ev.pressure || 0.5 : 0.6]); } // fingers draw an even line
      paintLive();
    } else if (tool === 'erase' && e.buttons) {
      const [x, y] = toPageXY(e);
      eraseAt(x, y, true);
    }
  };
  const up = (e: React.PointerEvent) => {
    pts.current.delete(e.pointerId);
    if (pts.current.size < 2) pinch.current = null;
    const d = drawing.current;
    if (d && d.id === e.pointerId) {
      drawing.current = null;
      if (d.s.points.length > 1) commit({ ...doc, strokes: [...doc.strokes, d.s] });
      requestAnimationFrame(paintLive);
    }
  };

  const doFill = (x: number, y: number) => {
    if (!fig) return;
    if (!canFill(fig, doc.strokes, x, y)) {
      toast(doc.strokes.length ? 'That shape has a gap. Close it with the pen, then tap inside.' : 'Draw a shape first, or pick a starting shape.');
      return;
    }
    const cx = centreX(fig);
    const nf: DesignFill = { x, y, colour: yarn, colour2: PATTERNS.find((p) => p.id === pattern)?.two || pattern === 'granny' ? yarn2 : undefined, pattern, mirror: mirror && Math.abs(x - cx) > 4 };
    // tapping a filled shape again re-dresses it, rather than stacking fills
    const rest = doc.fills.filter((f) => !sameRegion(fig, doc.strokes, f, x, y));
    commit({ ...doc, fills: [...rest, nf] });
    setPour({ x, y, k: Date.now() });
    try { navigator.vibrate?.(8); } catch { /* */ }
  };

  const eraseAt = (x: number, y: number, dragging = false) => {
    if (!fig) return;
    const g = (live.current ?? document.createElement('canvas')).getContext('2d')!;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.lineWidth = 14;
    const cx = centreX(fig);
    const hit = doc.strokes.findIndex((s) => allStrokes([s], cx).some((t) => { const p = new Path2D(svgPath(strokeOutline(t))); return g.isPointInPath(p, x, y) || g.isPointInStroke(p, x, y); }));
    g.restore();
    if (hit >= 0) { commit({ ...doc, strokes: doc.strokes.filter((_, i) => i !== hit) }); return; }
    if (dragging) return;
    const fi = [...doc.fills].reverse().findIndex((f) => sameRegion(fig, doc.strokes, f, x, y));
    if (fi >= 0) commit({ ...doc, fills: doc.fills.filter((_, i) => i !== doc.fills.length - 1 - fi) });
  };

  const addShape = (kind: string, look?: (typeof LOOKS)[number]) => {
    if (!fig) return;
    const s = starter(fig, kind);
    if (!s.length) return;
    const next: Snap = { strokes: [...doc.strokes, ...s], fills: doc.fills };
    if (look) {
      const add = lookFills(fig, s, look, yarn, yarn2);
      next.fills = [...next.fills, ...add];
      setPattern(look.pattern);
      if (add[0]) setPour({ x: add[0].x, y: add[0].y, k: Date.now() });
    }
    commit(next);
    setMirror(true);
    setTool(look ? 'fill' : 'pen');
    setSheet(null);
  };

  // keep the drawing layer the size of the page on screen
  useEffect(() => {
    const el = page.current, c = live.current;
    if (!el || !c || !fig) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.round((r.width / view.z) * dpr);
      c.height = Math.round((r.height / view.z) * dpr);
      paintLive();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fig, view.z]);

  const empty = !doc.strokes.length;
  const pat = PATTERNS.find((p) => p.id === pattern)!;
  const needs2 = !!pat.two || pattern === 'granny';

  return (
    <div className="ds" role="dialog" aria-label="Design studio">
      <header className="ds-top">
        <button className="sk-float" onClick={onClose} aria-label="Done">Done</button>
        <div className="ds-title"><span className="label">Design for</span><span className="serif">{who}</span></div>
        <div className="ds-undo">
          <button onClick={undo} disabled={!past.current.length} aria-label="Undo">↶</button>
          <button onClick={redo} disabled={!future.current.length} aria-label="Redo">↷</button>
        </div>
      </header>

      <div className="ds-stage" ref={stage} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        style={{ touchAction: 'none' }} data-tool={tool}>
        {!fig ? <FigureWait gone={false} /> : (
          <div className="ds-page" ref={page}
            style={{ aspectRatio: `${fig.W} / ${PAGE_H}`, transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }}>
            <CroquisLayer fig={fig} />
            {mirror && <div className="ds-axis" style={{ left: `${(centreX(fig) / fig.W) * 100}%` }} />}
            <canvas ref={art} className="ds-art" />
            <canvas ref={live} className="ds-live" />
            {pour && <span key={pour.k} className="ds-pour" style={{ left: `${(pour.x / fig.W) * 100}%`, top: `${(pour.y / PAGE_H) * 100}%`, background: yarn }} onAnimationEnd={() => setPour(null)} />}
          </div>
        )}
        {view.z > 1.01 && <button className="ds-fit" onClick={() => setView({ z: 1, x: 0, y: 0 })}>Fit</button>}
        {empty && fig && !sheet && <p className="ds-hint">Draw on her with one finger. Two fingers move and zoom.</p>}
      </div>

      <div className="ds-dock">
        <div className="ds-ctx" key={tool}>
          {tool === 'pen' && (
            <>
              <div className="ds-swatches">
                {[...INK, ...palette.slice(0, 4)].map((c) => <button key={c} className={`ds-sw ${ink === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setInk(c)} aria-label={`Pen colour ${c}`} />)}
              </div>
              <div className="ds-sizes">
                {SIZES.map((s, i) => <button key={s} className={size === i ? 'on' : ''} onClick={() => setSize(i)} aria-label={['Fine', 'Medium', 'Bold'][i]}><span style={{ width: s * 2.2, height: s * 2.2 }} /></button>)}
              </div>
            </>
          )}
          {tool === 'fill' && (
            <>
              <div className="ds-patterns">
                {PATTERNS.map((p) => (
                  <button key={p.id} className={`ds-pat ${pattern === p.id ? 'on' : ''}`} onClick={() => setPattern(p.id)}>
                    <span className="ds-pat-tile" style={{ backgroundImage: `url(${tileURL(p.id, yarn, yarn2)})` }} />
                    <span>{p.name}</span>
                  </button>
                ))}
              </div>
              <div className="ds-swatches">
                {palette.map((c) => <button key={c} className={`ds-sw ${yarn === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setYarn(c)} aria-label={`Yarn ${c}`} />)}
                <label className="ds-sw ds-sw-add" aria-label="Another yarn colour"><input type="color" value={yarn} onChange={(e) => setYarn(e.target.value)} />+</label>
                {needs2 && (
                  <span className="ds-second"><span className="label">and</span>
                    <label className="ds-sw on" style={{ background: yarn2 }} aria-label="Second colour"><input type="color" value={yarn2} onChange={(e) => setYarn2(e.target.value)} /></label>
                  </span>
                )}
              </div>
            </>
          )}
          {tool === 'erase' && <p className="ds-tip">Tap a line to take it away. Tap inside a shape to take its colour off.</p>}
        </div>

        <nav className="ds-tools">
          <button className={tool === 'pen' ? 'on' : ''} onClick={() => setTool('pen')}><ToolIcon k="pen" />Pen</button>
          <button className={tool === 'fill' ? 'on' : ''} onClick={() => setTool('fill')}><ToolIcon k="fill" />Yarn</button>
          <button className={tool === 'erase' ? 'on' : ''} onClick={() => setTool('erase')}><ToolIcon k="erase" />Erase</button>
          <button className={mirror ? 'on soft' : ''} onClick={() => setMirror((m) => !m)} aria-pressed={mirror}><ToolIcon k="mirror" />Mirror</button>
          <button onClick={() => setSheet('start')}><ToolIcon k="shapes" />Shapes</button>
        </nav>
        <button className="btn ds-3d" disabled={!fig || empty} onClick={() => setShow3d(true)}>See it on {who === 'Me' ? 'me' : who.split(' ')[0]}</button>
      </div>

      {sheet === 'start' && fig && (
        <div className="ds-sheet" onClick={(e) => { if (e.target === e.currentTarget) setSheet(null); }}>
          <div className="ds-sheet-card">
            <div className="grip" />
            <h3>Start from a <em>look</em></h3>
            <p className="muted">Shaped to {who === 'Me' ? 'your' : `${who.split(' ')[0]}'s`} body, in your yarn. Change anything after.</p>
            <div className="ds-looks">
              {LOOKS.map((l) => <LookCard key={l.id} fig={fig} look={l} yarn={yarn} yarn2={yarn2} onPick={() => addShape(l.shape, l)} />)}
            </div>
            <div className="label" style={{ marginTop: 18 }}>Or just the outline</div>
            <div className="ds-outlines">
              {STARTERS.map((s) => <button key={s.id} className="chip" onClick={() => addShape(s.id)}>{s.name}</button>)}
              <button className="chip" onClick={() => { setSheet(null); setTool('pen'); }}>Draw my own</button>
            </div>
          </div>
        </div>
      )}

      {show3d && fig && (
        <Suspense fallback={<div className="d3"><FigureWait gone={false} /></div>}>
          <DesignOn3D fig={fig} strokes={doc.strokes} fills={doc.fills} who={who} onClose={() => setShow3d(false)} />
        </Suspense>
      )}
    </div>
  );
}

function sameRegion(fig: Figure, strokes: DesignStroke[], f: DesignFill, x: number, y: number) {
  // two taps are the same shape when filling from one reaches the other
  const cx = centreX(fig);
  const seeds = f.mirror ? [[f.x, f.y], [2 * cx - f.x, f.y]] : [[f.x, f.y]];
  return seeds.some(([sx, sy]) => regionId(fig, strokes, sx, sy) === regionId(fig, strokes, x, y));
}
const regions = new Map<string, Int32Array>();
function regionId(fig: Figure, strokes: DesignStroke[], x: number, y: number) {
  // label every closed area once per drawing, then look up by point
  const k = `${fig.name}|${strokesKey(strokes)}`;
  let lab = regions.get(k);
  const S = 0.25;
  const w = Math.ceil(fig.W * S), h = Math.ceil(PAGE_H * S);
  if (!lab) {
    regions.clear();
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.scale(S, S); g.fillStyle = '#000'; g.strokeStyle = '#000'; g.lineWidth = 5;
    for (const s of allStrokes(strokes, centreX(fig))) { const p = new Path2D(svgPath(strokeOutline(s))); g.fill(p); g.stroke(p); }
    const d = g.getImageData(0, 0, w, h).data;
    lab = new Int32Array(w * h).fill(-1);
    let id = 0;
    for (let i = 0; i < w * h; i++) {
      if (lab[i] !== -1 || d[i * 4 + 3] > 60) continue;
      const st = [i];
      while (st.length) {
        const j = st.pop()!;
        if (lab[j] !== -1 || d[j * 4 + 3] > 60) continue;
        lab[j] = id;
        const xx = j % w;
        if (xx > 0) st.push(j - 1);
        if (xx < w - 1) st.push(j + 1);
        if (j >= w) st.push(j - w);
        if (j + w < w * h) st.push(j + w);
      }
      id++;
    }
    regions.set(k, lab);
  }
  const ix = Math.max(0, Math.min(w - 1, Math.floor(x * S))), iy = Math.max(0, Math.min(h - 1, Math.floor(y * S)));
  return lab[iy * w + ix];
}

function LookCard({ fig, look, yarn, yarn2, onPick }: { fig: Figure; look: (typeof LOOKS)[number]; yarn: string; yarn2: string; onPick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const s = starter(fig, look.shape);
    const out = renderDesign(fig, s, lookFills(fig, s, look, yarn, yarn2), undefined, 0.6);
    const c = ref.current!;
    // crop to the garment, with the figure faintly behind
    let minY = Infinity, maxY = -Infinity;
    for (const st of s) for (const [, py] of st.points) { minY = Math.min(minY, py); maxY = Math.max(maxY, py); }
    const pad = 40, R = out.height / PAGE_H;
    const y0 = Math.max(0, (minY - pad) * R), y1 = Math.min(out.height, (maxY + pad) * R);
    const hgt = y1 - y0, wdt = out.width;
    c.width = 220; c.height = 220;
    const g = c.getContext('2d')!;
    const k = Math.min(220 / wdt, 220 / hgt);
    const dx = (220 - wdt * k) / 2, dy = (220 - hgt * k) / 2;
    g.globalAlpha = 0.55;
    g.drawImage(fig.croquis, 0, y0, wdt, hgt, dx, dy, wdt * k, hgt * k);
    g.globalAlpha = 1;
    g.drawImage(out, 0, y0, wdt, hgt, dx, dy, wdt * k, hgt * k);
  }, [fig, look, yarn, yarn2]);
  return (
    <button className="ds-look" onClick={onPick}>
      <canvas ref={ref} />
      <span>{look.name}</span>
    </button>
  );
}

function ToolIcon({ k }: { k: string }) {
  const p = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (k) {
    case 'pen': return <svg {...p}><path d="M4 20l4-1 11-11-3-3L5 16l-1 4z" /><path d="M14 6l3 3" /></svg>;
    case 'fill': return <svg {...p}><circle cx="12" cy="12" r="7.5" /><path d="M6 9.5c4 1.5 8 1.5 12 0M5.5 14c4.5 1.6 8.5 1.6 13 0M10 4.8c-1.6 4.5-1.6 9.9 0 14.4" /></svg>;
    case 'erase': return <svg {...p}><path d="M8 20h11M5.5 15.5l8-8 5 5-6 6H9z" /></svg>;
    case 'mirror': return <svg {...p}><path d="M12 3v18" strokeDasharray="2 2.5" /><path d="M9 7L4 12l5 5zM15 7l5 5-5 5z" /></svg>;
    default: return <svg {...p}><path d="M7 4h10l3 5-8 11L4 9z" /><path d="M4 9h16M9.5 4L12 20M14.5 4L12 20" /></svg>;
  }
}

function CroquisLayer({ fig }: { fig: Figure }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    c.width = fig.croquis.width; c.height = fig.croquis.height;
    c.getContext('2d')!.drawImage(fig.croquis, 0, 0);
  }, [fig]);
  return <canvas ref={ref} className="ds-croquis" aria-hidden />;
}
