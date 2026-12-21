import { useEffect, useState } from 'react';
import { ask } from './ui';
import { IconClose } from './Icons';

export default function RowCounter({ value, onChange, onClose, title }: {
  value: number; onChange: (n: number) => void; onClose: () => void; title: string;
}) {
  const [n, setN] = useState(value);
  const [dir, setDir] = useState<'up' | 'down'>('up');
  const [ripple, setRipple] = useState<{ x: number; y: number; k: number } | null>(null);
  useEffect(() => setN(value), [value]);

  // Keep the screen awake while she counts.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const req = async () => {
      try { lock = await (navigator as any).wakeLock?.request('screen'); } catch { /* not allowed */ }
    };
    void req();
    const vis = () => document.visibilityState === 'visible' && req();
    document.addEventListener('visibilitychange', vis);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('visibilitychange', vis); lock?.release().catch(() => {}); document.body.style.overflow = ''; };
  }, []);

  const set = (v: number) => { const c = Math.max(0, v); setDir(c >= n ? 'up' : 'down'); setN(c); onChange(c); navigator.vibrate?.(12); };

  return (
    <div className="counter" role="dialog" aria-modal="true">
      <div className="spread counter-top">
        <div>
          <div className="label" style={{ color: 'var(--paper)', opacity: 0.8 }}>Row counter</div>
          <div className="serif" style={{ fontSize: 22 }}>{title}</div>
        </div>
        <button className="iconbtn" style={{ color: 'var(--paper)' }} onClick={onClose} aria-label="Close"><IconClose size={28} /></button>
      </div>
      <button className="counter-plus" aria-label="Add one row"
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setRipple({ x: e.clientX - r.left, y: e.clientY - r.top, k: Date.now() }); set(n + 1); }}>
        {ripple && <span key={ripple.k} className="counter-ripple" style={{ left: ripple.x, top: ripple.y }} aria-hidden="true" />}
        <span className="counter-window" aria-live="polite">
          <span key={n} className={`counter-n roll-${dir}`}>{n}</span>
        </span>
        <span className="counter-hint">Tap anywhere here for +1</span>
      </button>
      <div className="row counter-bottom">
        <button className="btn soft" onClick={() => set(n - 1)}>−1</button>
        <button className="btn ghost" style={{ color: 'var(--paper)', boxShadow: 'inset 0 0 0 1.5px rgba(245,237,224,.5)' }}
          onClick={async () => { if (await ask('Reset the counter to 0?', 'Reset')) set(0); }}>Reset</button>
      </div>
    </div>
  );
}
