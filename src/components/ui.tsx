import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { cachedUrl } from '../lib/images';
import { IconClose } from './Icons';
import { requestAsset } from '../lib/sync';

export function Sheet({ open, onClose, title, children, center, wide }: {
  open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; center?: boolean; wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  // Keep the sheet on screen for a moment after closing so it can slide away instead of vanishing.
  const [prev, setPrev] = useState(open);
  const [leaving, setLeaving] = useState(false);
  if (prev !== open) {
    setPrev(open);
    if (!open && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) setLeaving(true);
  }
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setLeaving(false), 200);
    return () => clearTimeout(t);
  }, [leaving]);
  const last = useRef<{ title?: ReactNode; children: ReactNode }>({ title, children });
  if (open) last.current = { title, children };

  // Drag down to dismiss, like a real sheet of paper: it follows the finger, and either
  // slides away (far or fast enough) or springs back.
  const sheetRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const el = sheetRef.current;
    if (!open || !el) return;
    let y0 = 0, x0 = 0, t0 = 0, dy = 0, dragging = false, decided = false, fromGrip = false;
    const centered = () => center && window.matchMedia('(min-width: 900px) and (min-height: 700px)').matches;
    const set = (d: number) => {
      el.style.transform = `translate(-50%, ${d}px)`;
      if (scrimRef.current) scrimRef.current.style.opacity = String(Math.max(0, 1 - d / (el.offsetHeight || 400)));
    };
    const start = (e: TouchEvent) => {
      if (centered() || e.touches.length !== 1) return;
      y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = performance.now(); dy = 0; dragging = false; decided = false;
      fromGrip = !!(e.target as HTMLElement).closest('.grip, .sheet-head');
    };
    const move = (e: TouchEvent) => {
      if (centered()) return;
      const d = e.touches[0].clientY - y0, dx = e.touches[0].clientX - x0;
      if (!decided) {
        if (Math.abs(d) < 6 && Math.abs(dx) < 6) return;
        decided = true;
        // only take over when pulling down from the top (or from the handle); otherwise let it scroll
        dragging = d > 0 && Math.abs(d) > Math.abs(dx) && (fromGrip || el.scrollTop <= 0)
          && !(e.target as HTMLElement).closest('input, textarea, .ink, canvas, [data-no-drag]');
        if (dragging) { el.classList.remove('snap'); el.classList.add('dragging'); }
      }
      if (!dragging) return;
      e.preventDefault();
      dy = d > 0 ? d : d * 0.25;
      set(dy);
    };
    const end = () => {
      if (!dragging) return;
      dragging = false;
      el.classList.remove('dragging');
      const v = dy / Math.max(1, performance.now() - t0);
      el.classList.add('snap');
      if (dy > Math.min(160, el.offsetHeight * 0.3) || (v > 0.5 && dy > 40)) {
        skipLeave.current = true;
        set(el.offsetHeight + 40);
        setTimeout(() => closeRef.current(), 230);
      } else {
        el.style.transform = '';
        if (scrimRef.current) scrimRef.current.style.opacity = '';
      }
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, [open, center]);
  const skipLeave = useRef(false);
  if (!open && leaving && skipLeave.current) { skipLeave.current = false; setLeaving(false); return null; }
  if (!open && !leaving) return null;
  if (!open) { title = last.current.title; children = last.current.children; }
  return (
    <>
      <div ref={scrimRef} className={`scrim ${open ? '' : 'leaving'}`} onClick={open ? onClose : undefined} />
      <div ref={sheetRef} className={`sheet ${center ? 'center' : ''} ${open ? '' : 'leaving'}`} style={wide ? { width: 'min(980px, 100%)' } : undefined} role="dialog" aria-modal="true">
        <div className="grip" />
        {title !== undefined && (
          <div className="sheet-head">
            <h2>{title}</h2>
            <button className="iconbtn" onClick={onClose} aria-label="Close"><IconClose /></button>
          </div>
        )}
        {children}
      </div>
    </>
  );
}

// ---------- toast ----------
let pushToast: (m: string) => void = () => {};
export const toast = (m: string) => pushToast(m);
export function ToastHost() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    let t: number;
    pushToast = (m) => { setMsg(m); clearTimeout(t); t = window.setTimeout(() => setMsg(null), 2600); };
  }, []);
  return msg ? <div className="toast" role="status">{msg}</div> : null;
}

// ---------- confirm ----------
type Ask = { text: string; yes: string; danger?: boolean; resolve: (v: boolean) => void };
let pushAsk: (a: Ask) => void = () => {};
export const ask = (text: string, yes = 'Yes', danger = false) =>
  new Promise<boolean>((resolve) => pushAsk({ text, yes, danger, resolve }));
export function ConfirmHost() {
  const [a, setA] = useState<Ask | null>(null);
  useEffect(() => { pushAsk = setA; }, []);
  if (!a) return null;
  const done = (v: boolean) => { a.resolve(v); setA(null); };
  return (
    <Sheet open onClose={() => done(false)} center>
      <p style={{ fontSize: 19, margin: '6px 0 22px', fontFamily: 'var(--serif)' }}>{a.text}</p>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn ghost" onClick={() => done(false)}>Cancel</button>
        <button className={`btn ${a.danger ? 'danger' : ''}`} onClick={() => done(true)}>{a.yes}</button>
      </div>
    </Sheet>
  );
}

// ---------- images ----------
export function AssetImg({ id, full, alt = '', className, style, onClick }: {
  id?: string; full?: boolean; alt?: string; className?: string; style?: React.CSSProperties; onClick?: () => void;
}) {
  const asset = useLiveQuery(() => (id ? db.assets.get(id) : undefined), [id]);
  useEffect(() => {
    if (!id) return;
    if (asset === undefined || (full && !asset?.full) || (!asset?.thumb && !asset?.full)) {
      void requestAsset(id, full ? 'full' : 'thumb');
    }
  }, [id, asset, full]);
  const blob = full ? asset?.full ?? asset?.thumb : asset?.thumb ?? asset?.full;
  if (!id || !blob) return <div className={`imgph ${className ?? ''}`} style={style} onClick={onClick} />;
  const key = `${id}:${blob === asset?.full ? 'f' : 't'}`;
  return <img src={cachedUrl(key, blob)} alt={alt} className={className} style={style} onClick={onClick} draggable={false} />;
}

export function Loop({ size = 64 }: { size?: number }) {
  return (
    <svg className="loop" width={size} height={size} viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
      <path className="thread" d="M6 44c10 0 14-8 18-16s10-16 18-14 6 14-2 18-16-2-12-10 16-8 26 2" />
    </svg>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <Loop />
      <p className="serif" style={{ fontSize: 21, margin: '0 0 6px', color: 'var(--ink)' }}>{title}</p>
      {children}
    </div>
  );
}

export function ChipToggle({ on, onClick, children, title }: { on?: boolean; onClick?: () => void; children: ReactNode; title?: string }) {
  return (
    <button type="button" className={`chip ${on ? 'on' : ''}`} onClick={onClick} aria-pressed={!!on} title={title}>
      {children}
    </button>
  );
}

export function AddChip({ label = 'my own', onAdd }: { label?: string; onAdd: (v: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState('');
  if (!editing)
    return <button type="button" className="chip add" onClick={() => setEditing(true)}>+ {label}</button>;
  const commit = () => { if (v.trim()) onAdd(v.trim()); setV(''); setEditing(false); };
  return (
    <input
      className="input" autoFocus value={v} placeholder="Type and press enter"
      style={{ width: 220, minHeight: 42, padding: '8px 12px' }}
      onChange={(e) => setV(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false); }}
    />
  );
}
