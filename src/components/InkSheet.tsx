import { useCallback, useEffect, useRef, useState } from 'react';
import { getStroke } from 'perfect-freehand';
import type { Stroke } from '../db';
import { IconEraser, IconExpand, IconMarker, IconPen, IconRedo, IconUndo, IconClose } from './Icons';

/** Strokes live in a fixed logical space 1000 units wide, so drawings look identical on tablet and phone. */
const W = 1000;
const INKS = ['#2C1810', '#9E3B2F', '#B89A9E', '#111111'];
type Tool = 'pen' | 'marker' | 'eraser';
/** Three nib sizes for each tool: fine, medium, bold. */
const SIZES = { pen: [2.2, 4.2, 7.5], marker: [12, 22, 34] } as const;

const PEN_SEEN_KEY = 'pen-seen';
/** A touch wider than this (CSS px) is a palm or the side of a hand, not a stylus tip or fingertip. */
const PALM_PX = 56;

export function svgPath(pts: number[][]) {
  if (!pts.length) return '';
  const d = pts.reduce(
    (acc: (string | number)[], [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      return acc;
    },
    ['M', ...pts[0], 'Q'],
  );
  d.push('Z');
  return d.map((v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v)).join(' ');
}

export function strokeOutline(s: Stroke, live = false) {
  const marker = s.tool === 'marker';
  return getStroke(s.points, {
    size: s.size,
    thinning: marker ? 0 : 0.62,
    smoothing: 0.55,
    streamline: marker ? 0.4 : 0.45,
    simulatePressure: s.points.every((p) => p[2] === 0.5),
    last: !live,
    start: { taper: marker ? 0 : 6, cap: true },
    end: { taper: marker ? 0 : 10, cap: true },
  });
}

export function StrokePaths({ strokes }: { strokes: Stroke[] }) {
  return (
    <>
      {strokes.map((s, i) => (
        <path key={i} d={svgPath(strokeOutline(s))} fill={s.colour} opacity={s.tool === 'marker' ? 0.35 : 1} />
      ))}
    </>
  );
}

export default function InkSheet({ strokes: initial, height: initialH, onChange, full, onExpand, onCloseFull }: {
  strokes: Stroke[];
  height: number;
  onChange: (strokes: Stroke[], height: number) => void;
  full?: boolean;
  onExpand?: () => void;
  onCloseFull?: () => void;
}) {
  const [strokes, setStrokes] = useState<Stroke[]>(initial);
  const [height, setHeight] = useState(Math.max(initialH, full ? 1400 : 400));
  const [tool, setTool] = useState<Tool>('pen');
  const [colour, setColour] = useState(INKS[0]);
  const [sizeIx, setSizeIx] = useState<{ pen: number; marker: number }>(() => {
    try { return JSON.parse(localStorage.getItem('ink-sizes') || '') ?? { pen: 1, marker: 1 }; } catch { return { pen: 1, marker: 1 }; }
  });
  const pickSize = (i: number) => {
    const t = tool === 'marker' ? 'marker' : 'pen';
    const next = { ...sizeIx, [t]: i };
    setSizeIx(next);
    localStorage.setItem('ink-sizes', JSON.stringify(next));
    if (tool === 'eraser') setTool('pen');
  };
  const [active, setActive] = useState(!!full);
  // Writing mode: for styluses the tablet sees as a finger. One touch writes, two fingers scroll, palms are ignored.
  const [writeMode, setWriteMode] = useState(!!full);
  const [penSeen, setPenSeen] = useState(() => localStorage.getItem(PEN_SEEN_KEY) === '1');
  const redo = useRef<Stroke[][]>([]);
  const undo = useRef<Stroke[][]>([]);
  const dirty = useRef(false);
  const drawing = useRef(false);
  const drawId = useRef<number | null>(null);
  const touches = useRef(new Map<number, number>());
  const twoFinger = useRef<number | null>(null);
  const live = useRef<Stroke | null>(null);
  const livePath = useRef<SVGPathElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const raf = useRef(0);
  const saveTimer = useRef(0);
  const latest = useRef({ strokes, height });
  latest.current = { strokes, height };
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // Adopt outside changes (e.g. from her other device) when we are not mid-edit.
  useEffect(() => {
    if (!dirty.current && !drawing.current) {
      setStrokes(initial);
      setHeight((h) => Math.max(h, initialH));
    }
  }, [initial, initialH]);

  const commit = useCallback((_next: Stroke[], _h: number) => {
    dirty.current = true;
    clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      onChangeRef.current(latest.current.strokes, latest.current.height);
      dirty.current = false;
    }, 500);
  }, []);

  // flush on unmount
  useEffect(() => () => {
    if (dirty.current) { clearTimeout(saveTimer.current); onChangeRef.current(latest.current.strokes, latest.current.height); }
  }, []);

  // In writing mode (or with an active pen) touches on the paper must not scroll the page natively.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onTouch = (e: TouchEvent) => {
      const t = e.touches[0] as Touch & { touchType?: string };
      if (t?.touchType === 'stylus' || writeMode) e.preventDefault();
    };
    el.addEventListener('touchstart', onTouch, { passive: false });
    el.addEventListener('touchmove', onTouch, { passive: false });
    return () => { el.removeEventListener('touchstart', onTouch); el.removeEventListener('touchmove', onTouch); };
  }, [writeMode]);

  const toLocal = (e: PointerEvent | React.PointerEvent): [number, number, number] => {
    const r = svgRef.current!.getBoundingClientRect();
    const k = W / r.width;
    const pressure = e.pointerType === 'pen' ? Math.max(0.05, e.pressure || 0.5) : 0.5;
    return [(e.clientX - r.left) * k, (e.clientY - r.top) * k, pressure];
  };

  const isPalm = (e: PointerEvent | React.PointerEvent) => e.pointerType === 'touch' && Math.max(e.width || 0, e.height || 0) > PALM_PX;

  const scrollBy = (dy: number) => {
    const box = wrapRef.current?.closest('.overlay') as HTMLElement | null;
    if (box) box.scrollBy(0, dy); else window.scrollBy(0, dy);
  };

  const eraseAt = (x: number, y: number) => {
    const R = 14;
    const keep = latest.current.strokes.filter((s) => !s.points.some(([px, py]) => Math.abs(px - x) < R + s.size / 2 && Math.abs(py - y) < R + s.size / 2));
    if (keep.length !== latest.current.strokes.length) {
      setStrokes(keep);
      commit(keep, latest.current.height);
    }
  };

  const cancelLive = () => {
    drawing.current = false;
    drawId.current = null;
    live.current = null;
    if (livePath.current) livePath.current.setAttribute('d', '');
  };

  const onDown = (e: React.PointerEvent) => {
    const touch = e.pointerType === 'touch';
    if (e.pointerType === 'pen' && !penSeen) { localStorage.setItem(PEN_SEEN_KEY, '1'); setPenSeen(true); }
    if (touch && !writeMode) return; // fingers scroll normally outside writing mode
    if (touch) {
      touches.current.set(e.pointerId, e.clientY);
      if (touches.current.size >= 2) {
        // Two fingers: this is a scroll, not a stroke.
        if (drawing.current && drawId.current !== null && e.pointerType === 'touch') cancelLive();
        twoFinger.current = avgY();
        return;
      }
      if (isPalm(e)) return;
    }
    if (drawing.current) {
      if (e.pointerType === 'pen') cancelLive(); // a real pen always wins
      else return;
    }
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    setActive(true);
    drawing.current = true;
    drawId.current = e.pointerId;
    const p = toLocal(e);
    if (tool === 'eraser') {
      undo.current.push(latest.current.strokes);
      redo.current = [];
      eraseAt(p[0], p[1]);
      return;
    }
    live.current = tool === 'marker'
      ? { points: [p], colour, size: SIZES.marker[sizeIx.marker], tool: 'marker' }
      : { points: [p], colour, size: SIZES.pen[sizeIx.pen], tool: 'pen' };
  };

  const avgY = () => {
    const v = [...touches.current.values()];
    return v.reduce((a, b) => a + b, 0) / v.length;
  };

  const onMove = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch' && touches.current.has(e.pointerId)) {
      touches.current.set(e.pointerId, e.clientY);
      if (twoFinger.current !== null && touches.current.size >= 2) {
        const y = avgY();
        scrollBy(twoFinger.current - y);
        twoFinger.current = y;
        return;
      }
    }
    if (!drawing.current || e.pointerId !== drawId.current) return;
    if (isPalm(e)) { cancelLive(); return; }
    const evs = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [e.nativeEvent];
    if (tool === 'eraser') {
      for (const ev of evs) { const p = toLocal(ev); eraseAt(p[0], p[1]); }
      return;
    }
    if (!live.current) return;
    for (const ev of evs) live.current.points.push(toLocal(ev));
    if (!raf.current) {
      raf.current = requestAnimationFrame(() => {
        raf.current = 0;
        if (live.current && livePath.current) livePath.current.setAttribute('d', svgPath(strokeOutline(live.current, true)));
      });
    }
  };

  const onUp = (e: React.PointerEvent) => {
    touches.current.delete(e.pointerId);
    if (touches.current.size < 2) twoFinger.current = null;
    if (!drawing.current || e.pointerId !== drawId.current) return;
    drawing.current = false;
    drawId.current = null;
    const s = live.current;
    live.current = null;
    if (livePath.current) livePath.current.setAttribute('d', '');
    if (!s || tool === 'eraser') return;
    if (s.points.length === 1) s.points.push([s.points[0][0] + 0.5, s.points[0][1] + 0.5, s.points[0][2]]);
    undo.current.push(latest.current.strokes);
    redo.current = [];
    const next = [...latest.current.strokes, s];
    const maxY = Math.max(...s.points.map((p) => p[1]));
    const h = maxY > latest.current.height - 160 ? latest.current.height + 400 : latest.current.height;
    setStrokes(next);
    setHeight(h);
    commit(next, h);
  };

  const doUndo = () => {
    const prev = undo.current.pop();
    if (!prev) return;
    redo.current.push(latest.current.strokes);
    setStrokes(prev);
    commit(prev, height);
  };
  const doRedo = () => {
    const nxt = redo.current.pop();
    if (!nxt) return;
    undo.current.push(latest.current.strokes);
    setStrokes(nxt);
    commit(nxt, height);
  };

  const startWriting = () => { setActive(true); setWriteMode(true); };
  const stopWriting = () => { cancelLive(); setWriteMode(false); setActive(false); };

  const palette = (
    <div className={`ink-palette ${full ? 'full' : ''}`} onPointerDown={(e) => e.stopPropagation()}>
      <button className={`iconbtn ${tool === 'pen' ? 'on' : ''}`} onClick={() => setTool('pen')} aria-label="Pen"><IconPen /></button>
      <button className={`iconbtn ${tool === 'marker' ? 'on' : ''}`} onClick={() => setTool('marker')} aria-label="Marker"><IconMarker /></button>
      <button className={`iconbtn ${tool === 'eraser' ? 'on' : ''}`} onClick={() => setTool('eraser')} aria-label="Eraser"><IconEraser /></button>
      <span className="pal-sep" />
      {[0, 1, 2].map((i) => {
        const t = tool === 'marker' ? 'marker' : 'pen';
        const on = tool !== 'eraser' && sizeIx[t] === i;
        return (
          <button key={i} className={`size-btn ${on ? 'on' : ''}`} onClick={() => pickSize(i)} aria-label={['Fine', 'Medium', 'Bold'][i]}>
            <span style={{ width: [5, 9, 14][i], height: [5, 9, 14][i], background: tool === 'eraser' ? 'var(--ink-faint)' : colour, opacity: tool === 'marker' ? 0.5 : 1 }} />
          </button>
        );
      })}
      <span className="pal-sep" />
      {INKS.map((c) => (
        <button key={c} className={`ink-dot ${colour === c && tool !== 'eraser' ? 'on' : ''}`} style={{ background: c }}
          onClick={() => { setColour(c); if (tool === 'eraser') setTool('pen'); }} aria-label="Ink colour" />
      ))}
      <span className="pal-sep" />
      <button className="iconbtn" onClick={doUndo} aria-label="Undo"><IconUndo /></button>
      <button className="iconbtn" onClick={doRedo} aria-label="Redo"><IconRedo /></button>
      {writeMode && <span className="pal-tip">2 fingers scroll</span>}
      <span style={{ flex: 1 }} />
      {full ? (
        <button className="btn small" onClick={onCloseFull}><IconClose size={18} /> Done</button>
      ) : (
        <>
          <button className="iconbtn" onClick={onExpand} aria-label="Full screen"><IconExpand /></button>
          <button className="btn small" onClick={stopWriting}>Done</button>
        </>
      )}
    </div>
  );

  return (
    <div className={`ink ${active ? 'active' : ''} ${writeMode ? 'writing' : ''} ${full ? 'ink-full' : ''}`}>
      {(active || full) && palette}
      <div
        ref={wrapRef}
        className="ink-paper"
        style={{ aspectRatio: `${W} / ${height}`, touchAction: writeMode ? 'none' : 'pan-y' }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') onUp(e); }}
        onClick={() => { if (!writeMode && !full) startWriting(); }}
      >
        {!writeMode && !full && strokes.length === 0 && <span className="ink-placeholder"><IconPen size={18} /> Tap to write</span>}
        <svg ref={svgRef} viewBox={`0 0 ${W} ${height}`} width="100%" height="100%" className={tool === 'eraser' ? 'erasing' : ''}>
          <StrokePaths strokes={strokes} />
          <path ref={livePath} fill={colour} opacity={tool === 'marker' ? 0.35 : 1} />
        </svg>
      </div>
    </div>
  );
}
