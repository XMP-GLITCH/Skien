import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { BODY_GROUPS, BODY_KEYS, inBodyOrder, labelFor, type Age, type Body, type Build } from '../presets';
import { IconBack, IconClose, IconDown } from './Icons';
import { Sheet } from './ui';
import TextMorph from './TextMorph';
import BodyOutline from './BodyOutline';
import { FRACTIONS, prettyIn } from '../lib/measure';
export { prettyIn };

const Human3D = lazy(() => import('./Human3D'));
const has3D = (() => {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
})();

/** One-line "how to measure" for each tape. */
export function tipFor(key: string, age: Age): string {
  const kid = age !== 'adult';
  const tips: Record<string, string> = {
    bust: kid ? 'Around the chest, under the arms. Keep the tape level.' : 'Around the fullest part of the bust. Keep the tape level across the back.',
    underbust: 'Snug around the ribs, right under the bust.',
    cup: 'Her bra size, like 34B.',
    waist: kid ? 'Around the tummy, at the navel.' : 'Around the narrowest part, usually just above the navel.',
    highhip: 'Halfway between waist and hips, over the top of the hip bones.',
    hips: kid ? 'Around the widest part of the bottom, over the diaper or pants.' : 'Around the fullest part of the bottom, feet together.',
    shoulder: kid ? 'Across the back, from one shoulder to the other.' : 'Across the back, from one shoulder point to the other.',
    neck: "Around the base of the neck. Leave one finger's space.",
    armhole: 'Around the arm where it joins the body, over the shoulder point.',
    upperarm: 'Around the fullest part of the upper arm, arm relaxed.',
    wrist: 'Around the wrist bone.',
    armlength: 'From the shoulder point, over a slightly bent elbow, to the wrist.',
    torso: 'From the top of the shoulder, over the bust point, down to the waist.',
    backlength: 'From the bump at the base of the neck, down the spine to the waist.',
    thigh: 'Around the fullest part of the thigh.',
    waistknee: 'From the waist, down the side of the leg to the knee.',
    waistankle: 'From the waist, down the side of the leg to the ankle bone.',
    inseam: 'From the crotch, down the inside of the leg to the ankle.',
    rise: 'From the navel, down between the legs, up to the back waist.',
    torsogirth: 'From the top of one shoulder, down the front, between the legs and up the back to the same shoulder.',
    head: 'Around the head, across the forehead and just above the ears.',
    height: age === 'infant' ? 'Lying down, from the top of the head to the heel.' : 'Standing straight without shoes, floor to the top of the head.',
    foot: 'From the back of the heel to the tip of the longest toe.',
  };
  return tips[key] ?? '';
}

export default function MeasureMode({ keys: startKeys, allowed, values, unit, body, age, build, startKey, title, onSave, onClose, onUnit }: {
  keys: string[]; allowed: string[]; values: Record<string, string>; unit: 'cm' | 'in'; body: Body; age: Age; build: Build;
  startKey: string; title: string;
  onSave: (key: string, raw: string) => Promise<void> | void;
  onClose: (saved: number) => void;
  onUnit: () => void;
}) {
  const [keys, setKeys] = useState(startKeys);
  const [i, setI] = useState(Math.max(0, startKeys.indexOf(startKey)));
  const [hint, setHint] = useState(true);
  useEffect(() => { const t = setTimeout(() => setHint(false), 4200); return () => clearTimeout(t); }, []);
  const key = keys[i];
  const [draft, setDraft] = useState(values[key] ?? '');
  const [list, setList] = useState(false);
  const [dir, setDir] = useState<'next' | 'back'>('next');
  const [leaving, setLeaving] = useState(false);
  const finish = (n: number) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { onClose(n); return; }
    setLeaving(true);
    setTimeout(() => onClose(n), 220);
  };
  const saved = useRef(0);
  const isText = !!BODY_KEYS.find((b) => b.key === key)?.text;

  // When the step changes, show what is already there.
  const shownFor = useRef(key + unit);
  if (shownFor.current !== key + unit) { shownFor.current = key + unit; setDraft(values[key] ?? ''); }

  // Keep the screen awake while measuring.
  useEffect(() => {
    let lock: any;
    (async () => { try { lock = await (navigator as any).wakeLock?.request('screen'); } catch { /* not allowed */ } })();
    document.body.style.overflow = 'hidden';
    return () => { try { lock?.release(); } catch { /* */ } document.body.style.overflow = ''; };
  }, []);

  const commit = async () => {
    const v = draft.trim();
    if (v === (values[key] ?? '')) return;
    if (!isText && v !== '' && isNaN(Number(v))) return;
    await onSave(key, v);
    if (v) saved.current++;
  };
  const go = async (to: number) => {
    await commit();
    if (to >= keys.length) { finish(saved.current); return; }
    setDir(to < i ? 'back' : 'next');
    setI(Math.max(0, to));
  };
  const close = async () => { await commit(); finish(saved.current); };
  /** Go to any body part, adding it to this round if it wasn't picked. */
  const jump = async (k: string) => {
    setHint(false);
    const n = keys.indexOf(k);
    if (n >= 0) { go(n); return; }
    if (!allowed.includes(k)) return;
    await commit();
    const next = [...keys.slice(0, i + 1), k, ...keys.slice(i + 1)];
    setKeys(next);
    setDir('next');
    setI(i + 1);
  };

  const buzz = () => { try { navigator.vibrate?.(8); } catch { /* */ } };
  const press = (k: string) => {
    buzz();
    setDraft((d) => {
      if (k === 'del') return d.slice(0, -1);
      if (k === '.') return d.includes('.') ? d : (d || '0') + '.';
      if (d.includes('.') && d.split('.')[1].length >= 2) return d;
      if (d === '0') return k;
      return d.length >= 6 ? d : d + k;
    });
  };
  const fraction = (f: number) => {
    buzz();
    setDraft((d) => {
      const whole = Math.floor(Number(d) || 0);
      const cur = Number(d) - whole;
      return Math.abs(cur - f) < 0.001 ? String(whole) : String(whole + f);
    });
  };

  // Hardware keyboard (tablet with keyboard, or testing)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (list || isText) { if (e.key === 'Enter' && isText && !list) go(i + 1); return; }
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === '.' || e.key === ',') press('.');
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Enter') go(i + 1);
      else if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const label = labelFor(key, body, age);
  const fmt = (k: string) => {
    const v = { ...values, [key]: draft }[k];
    if (!v) return '';
    const text = BODY_KEYS.find((b) => b.key === k)?.text;
    return text ? v : `${unit === 'in' ? prettyIn(v) : v}${unit === 'in' ? '"' : ' cm'}`;
  };
  const last = i === keys.length - 1;
  const live = { ...values, [key]: draft };
  const shown = isText ? draft : unit === 'in' ? prettyIn(draft) : draft;
  const doneCount = keys.filter((k) => live[k]).length;

  return (
    <div className={`mm ${leaving ? 'leaving' : ''}`} role="dialog" aria-modal="true" aria-label={`Measuring ${title}`}>
      <header className="mm-top">
        <button className="iconbtn" onClick={close} aria-label="Close"><IconClose /></button>
        <button className="mm-title" onClick={() => setList(true)}>
          <span className="mm-who">{title}</span>
          <span className="mm-step">{i + 1} of {keys.length} <IconDown size={14} /></span>
        </button>
        <button className="mm-unit" onClick={async () => { await commit(); onUnit(); }} aria-label="Change unit">{unit === 'in' ? 'inches' : 'cm'}</button>
      </header>
      <div className="mm-progress" aria-hidden="true"><span style={{ width: `${(doneCount / keys.length) * 100}%` }} /></div>

      <div className="mm-figure">
        {has3D ? (
          <Suspense fallback={<div className="h3-loading">Loading figure…</div>}>
            <Human3D values={live} unit={unit} body={body} age={age} build={build} active={key === 'cup' ? 'bust' : key} labels="active" focus
              onPick={jump} />
          </Suspense>
        ) : <BodyOutline values={live} unit={unit} onPick={jump} body={body} />}
        <div className={`mm-hint ${hint ? '' : 'gone'}`} aria-hidden={!hint}>Tap any line on the body to measure it</div>
      </div>

      <div className="mm-panel">
        <div className={`mm-step-anim ${dir}`} key={key}>
        <div className="mm-head">
          <h2 className="mm-name">{label}</h2>
          <p className="mm-tip">{tipFor(key, age)}</p>
        </div>

        {isText && (
          <input className="input mm-text" autoFocus value={draft} onChange={(e) => setDraft(e.target.value.toUpperCase())} placeholder="e.g. 34B" aria-label={label} />
        )}
        {!isText && (
          <div className={`mm-value ${draft ? '' : 'is-empty'}`} aria-live="polite">
            <span key={draft} className="mm-num">{shown || '0'}</span><small>{unit === 'in' ? 'in' : 'cm'}</small>
          </div>
        )}
        </div>

        {isText ? null : (
          <>
            <div className="mm-keys">
              {unit === 'in' && (
                <div className="mm-fr">
                  {FRACTIONS.map(([t, f]) => {
                    const on = draft !== '' && Math.abs(Number(draft) - Math.floor(Number(draft)) - f) < 0.001;
                    return <button key={t} className={on ? 'on' : ''} onClick={() => fraction(f)} aria-label={`plus ${t}`}>{t}</button>;
                  })}
                </div>
              )}
              <div className="mm-pad">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'].map((k) => (
                  <button key={k} onClick={() => press(k)} aria-label={k === 'del' ? 'Delete' : k === '.' ? 'Point' : k}>
                    {k === 'del' ? <IconBack size={22} /> : k}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <div className="mm-nav">
          <button className="btn ghost" onClick={() => go(i - 1)} disabled={i === 0}>Back</button>
          <button className="btn" onClick={() => go(i + 1)}><TextMorph text={last ? 'Done' : draft ? 'Next' : 'Skip'} /></button>
        </div>
      </div>

      <Sheet open={list} onClose={() => setList(false)} title="Jump to">
        <div className="mm-list">
          <div className="label">This round</div>
          {keys.map((k, n) => (
            <button key={k} className={`mrow ${live[k] ? 'has' : ''} ${n === i ? 'here' : ''}`} onClick={() => { setList(false); go(n); }}>
              <span>{labelFor(k, body, age)}</span>
              <strong>{fmt(k)}</strong>
            </button>
          ))}
          {allowed.some((k) => !keys.includes(k)) && <div className="label" style={{ marginTop: 18 }}>Add another part</div>}
          {BODY_GROUPS.map((g) => {
            const extra = inBodyOrder(g.keys.filter((k) => allowed.includes(k) && !keys.includes(k)));
            return extra.map((k) => (
              <button key={k} className={`mrow add ${live[k] ? 'has' : ''}`} onClick={() => { setList(false); jump(k); }}>
                <span>{labelFor(k, body, age)}</span>
                <strong>{live[k] ? fmt(k) : '+'}</strong>
              </button>
            ));
          })}
        </div>
      </Sheet>
    </div>
  );
}
