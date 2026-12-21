import { useEffect, useRef, useState, type ReactNode } from 'react';
import { embedUrl, parseLink } from '../lib/links';
import { AssetImg } from './ui';
import { IconBack } from './Icons';

/** Opens a link inside the journal, so she never lands in an endless feed. */
export function LinkViewer({ url, title, thumbAssetId, onClose, side }: {
  url: string; title?: string; thumbAssetId?: string; onClose: () => void; side?: ReactNode;
}) {
  const p = parseLink(url);
  const [online, setOnline] = useState(navigator.onLine);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [showSide, setShowSide] = useState(!!side && window.innerWidth > 1100);
  const [rate, setRate] = useState(1);
  const frame = useRef<HTMLIFrameElement>(null);
  const posKey = p.site === 'youtube' && p.id ? `yt-pos:${p.id}` : '';
  const start = posKey ? Math.max(0, Math.floor(Number(localStorage.getItem(posKey) || 0)) - 2) : 0;

  // Pinterest: the captured picture is the inspiration. Only embed if we have nothing.
  const preferImage = p.site === 'pinterest' && !!thumbAssetId;
  let src = !preferImage ? embedUrl(p) : undefined;
  if (src && p.site === 'youtube' && start > 5) src += `&start=${start}`;

  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('online', on); window.removeEventListener('offline', off);
      window.removeEventListener('keydown', k);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  useEffect(() => {
    if (!src || !online) return;
    const t = window.setTimeout(() => { if (!loaded) setFailed(true); }, 8000);
    return () => clearTimeout(t);
  }, [src, online, loaded]);

  // YouTube: listen for the player's time so she can resume where she stopped.
  useEffect(() => {
    if (p.site !== 'youtube') return;
    const onMsg = (e: MessageEvent) => {
      if (!/youtube/.test(e.origin)) return;
      try {
        const d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
        const t = d?.info?.currentTime;
        if (typeof t === 'number' && posKey) localStorage.setItem(posKey, String(t));
      } catch { /* ignore */ }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [p.site, posKey]);

  const yt = (func: string, args: unknown[] = []) =>
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), '*');

  const onLoad = () => {
    setLoaded(true);
    if (p.site === 'youtube') {
      frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1 }), '*');
    }
  };

  const fallback = (
    <div className="viewer-fallback">
      {thumbAssetId ? <AssetImg id={thumbAssetId} full className="viewer-img" /> : null}
      {title && <p className="serif" style={{ fontSize: 22, margin: '16px 0 4px' }}>{title}</p>}
      {!online && src && <p className="muted">Watch when you're back online.</p>}
    </div>
  );

  return (
    <div className="viewer" role="dialog" aria-modal="true">
      <div className="viewer-bar">
        <button className="btn soft" onClick={onClose}><IconBack size={20} /> Back to my page</button>
        <div className="viewer-title">{title || p.label}</div>
        {p.site === 'youtube' && loaded && (
          <div className="row speed">
            {[0.5, 0.75, 1].map((r) => (
              <button key={r} className={`chip ${rate === r ? 'on' : ''}`} style={{ minHeight: 38 }} onClick={() => { setRate(r); yt('setPlaybackRate', [r]); }}>
                {r}x
              </button>
            ))}
          </div>
        )}
        {side && <button className={`chip ${showSide ? 'on' : ''}`} style={{ minHeight: 40 }} onClick={() => setShowSide(!showSide)}>My notes</button>}
      </div>
      <div className={`viewer-body ${showSide ? 'split' : ''}`}>
        <div className={`viewer-main ${p.site}`}>
          {src && online && !failed ? (
            <iframe
              ref={frame}
              src={src}
              title={title || p.label}
              onLoad={onLoad}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : fallback}
        </div>
        {showSide && <div className="viewer-side">{side}</div>}
      </div>
      <div className="viewer-out">
        <a href={p.url} target="_blank" rel="noopener noreferrer" className="muted">Open in {p.label}</a>
      </div>
    </div>
  );
}

/** Full-screen photo with pinch zoom and pan. */
export function PhotoViewer({ assetId, onClose }: { assetId: string; onClose: () => void }) {
  const [t, setT] = useState({ s: 1, x: 0, y: 0 });
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ d: number; s: number; cx: number; cy: number; x: number; y: number } | null>(null);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', k); };
  }, [onClose]);

  const begin = () => {
    const v = [...pts.current.values()];
    if (v.length === 2) {
      const d = Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y);
      start.current = { d, s: t.s, cx: (v[0].x + v[1].x) / 2, cy: (v[0].y + v[1].y) / 2, x: t.x, y: t.y };
    } else if (v.length === 1) {
      start.current = { d: 0, s: t.s, cx: v[0].x, cy: v[0].y, x: t.x, y: t.y };
    }
  };
  return (
    <div className="photo-viewer"
      onPointerDown={(e) => { (e.target as Element).setPointerCapture(e.pointerId); pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); begin(); }}
      onPointerMove={(e) => {
        if (!pts.current.has(e.pointerId) || !start.current) return;
        pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const v = [...pts.current.values()];
        const st = start.current;
        if (v.length >= 2 && st.d) {
          const d = Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y);
          const cx = (v[0].x + v[1].x) / 2, cy = (v[0].y + v[1].y) / 2;
          setT({ s: Math.min(6, Math.max(1, (st.s * d) / st.d)), x: st.x + cx - st.cx, y: st.y + cy - st.cy });
        } else if (v.length === 1 && t.s > 1) {
          setT({ s: t.s, x: st.x + v[0].x - st.cx, y: st.y + v[0].y - st.cy });
        }
      }}
      onPointerUp={(e) => { pts.current.delete(e.pointerId); begin(); if (t.s <= 1.02) setT({ s: 1, x: 0, y: 0 }); }}
      onPointerCancel={(e) => { pts.current.delete(e.pointerId); begin(); }}
      onDoubleClick={() => setT(t.s > 1 ? { s: 1, x: 0, y: 0 } : { s: 2.5, x: 0, y: 0 })}
    >
      <div style={{ transform: `translate(${t.x}px, ${t.y}px) scale(${t.s})` }} className="pv-inner">
        <AssetImg id={assetId} full />
      </div>
      <button className="btn soft pv-close" onClick={onClose} onPointerDown={(e) => e.stopPropagation()}><IconBack size={20} /> Back</button>
    </div>
  );
}
