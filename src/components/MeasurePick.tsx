import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getSetting, type Templates } from '../db';
import { BODY_GROUPS, DEFAULT_TEMPLATES, EXTRA_PRESETS, inBodyOrder, labelFor, type Age, type Body } from '../presets';
import { Sheet } from './ui';

/** "What are you measuring?" Pick a ready-made set or tap body parts, then measure only those. */
export default function MeasurePick({ open, onClose, onStart, allowed, values, body, age, personId, preset }: {
  open: boolean; onClose: () => void; onStart: (keys: string[]) => void;
  allowed: string[]; values: Record<string, string>; body: Body; age: Age; personId: string; preset?: string;
}) {
  const templates = useLiveQuery(() => getSetting<Templates>('templates', { list: DEFAULT_TEMPLATES }), []) ?? { list: DEFAULT_TEMPLATES };
  const fit = (keys: string[]) => keys.filter((k) => allowed.includes(k));
  const presets = [
    ...(age === 'adult' ? templates.list.map((t) => ({ name: t.name, keys: fit(t.keys), types: t.types })) : []),
    ...EXTRA_PRESETS.filter((p) => p.ages.includes(age) && !templates.list.some((t) => age === 'adult' && t.name === p.name)).map((p) => ({ name: p.name, keys: fit(p.keys), types: [p.name] })),
  ].filter((p) => p.keys.length);
  const missing = allowed.filter((k) => !values[k]);
  const [sel, setSel] = useState<string[]>([]);
  // Start empty so she chooses on purpose; a piece ("Measure for this dress") pre-picks its parts.
  useEffect(() => {
    if (!open) return;
    const fromPreset = preset ? presets.find((p) => p.name === preset || p.types.includes(preset)) : undefined;
    setSel(fromPreset ? fromPreset.keys : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const same = (keys: string[]) => keys.length === sel.length && keys.every((k) => sel.includes(k));
  const pick = (keys: string[]) => setSel(same(keys) ? [] : keys);
  const toggle = (k: string) => setSel((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]));
  const start = () => onStart(inBodyOrder(sel));

  return (
    <Sheet open={open} onClose={onClose} title="What are you measuring?">
      <div className="pick">
        <p className="muted pick-sub">Choose what you're making, or tap the body parts you need.</p>
        <div className="chips pick-quick">
          {missing.length > 0 && missing.length < allowed.length && (
            <button className={`chip ${same(missing) ? 'on' : ''}`} onClick={() => pick(missing)}>What's missing ({missing.length})</button>
          )}
          <button className={`chip ${same(allowed) ? 'on' : ''}`} onClick={() => pick(allowed)}>Everything</button>
          {presets.map((p) => (
            <button key={p.name} className={`chip ${same(p.keys) ? 'on' : ''}`} onClick={() => pick(p.keys)}>{p.name}</button>
          ))}
        </div>

        <div className="pick-groups">
          {BODY_GROUPS.map((g) => {
            const keys = fit(g.keys);
            if (!keys.length) return null;
            return (
              <div key={g.name} className="pick-group">
                <div className="label">{g.name}</div>
                <div className="pick-parts">
                  {keys.map((k) => (
                    <button key={k} className={`part ${sel.includes(k) ? 'on' : ''}`} onClick={() => toggle(k)} aria-pressed={sel.includes(k)}>
                      <span className="tick" aria-hidden="true" />
                      <span className="name">{labelFor(k, body, age)}</span>
                      {values[k] && <span className="has">{values[k]}</span>}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="pick-go">
        {sel.length > 0 && <button className="textbtn" onClick={() => setSel([])}>Clear</button>}
        <button className="btn" disabled={!sel.length} onClick={start}>
          {sel.length === 0 ? 'Pick what to measure' : sel.length === 1 ? 'Measure 1 part' : `Measure ${sel.length} parts`}
        </button>
      </div>
    </Sheet>
  );
}
