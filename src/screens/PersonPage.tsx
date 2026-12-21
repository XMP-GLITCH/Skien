import { lazy, Suspense, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_PREFS, getSetting, remove, save, today, uid, type MeasurementEntry, type MeasurementSet, type Person, type Prefs } from '../db';
import { BODY_KEYS, TYPICAL_KIDS, bodyLabel, keysFor, labelFor, type Age, type Body, type Build } from '../presets';
import { back, navigate, vt } from '../router';
import { fmtDate } from '../lib/format';
import { parseMeasurements, prettyIn, round1, toUnit } from '../lib/measure';
import { Empty, Sheet, ask, toast } from '../components/ui';
import { IconBack, IconDown, IconMore, IconPlus, IconTrash, IconWhatsApp } from '../components/Icons';

import BodyOutline from '../components/BodyOutline';

const Human3D = lazy(() => import('../components/Human3D'));
const MeasureMode = lazy(() => import('../components/MeasureMode'));
import FigureWait from '../components/FigureWait';
import MeasurePick from '../components/MeasurePick';

function useNarrow() {
  const q = '(max-width: 640px)';
  const [n, setN] = useState(() => window.matchMedia(q).matches);
  useEffect(() => { const m = window.matchMedia(q); const f = () => setN(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return n;
}
const has3D = (() => {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
})();
import NewPieceSheet from '../components/NewPieceSheet';
import { PieceCard } from './Home';

export default function PersonPage({ id }: { id: string }) {
  const person = useLiveQuery(() => db.people.get(id), [id]);
  const pieces = useLiveQuery(() => db.pieces.filter((p) => !p.deleted && (p.personId === id || (id === 'me' && p.madeFor === 'me'))).toArray(), [id]) ?? [];
  const prefs = useLiveQuery(() => getSetting<Prefs>('prefs', DEFAULT_PREFS), []) ?? DEFAULT_PREFS;
  const [unit, setUnit] = useState<'cm' | 'in' | null>(null);
  const [measure, setMeasure] = useState<{ keys: string[]; start: string } | null>(null);
  const [pick, setPick] = useState<string | false>(() => new URLSearchParams(location.search).get('for') ?? false);
  const measureOne = (k: string) => setMeasure({ keys: [k], start: k });
  useEffect(() => { if (location.search.includes('for=')) window.history.replaceState(window.history.state, '', location.pathname); }, []);
  const [figSheet, setFigSheet] = useState(false);
  const [more, setMore] = useState(false);
  const [contact, setContact] = useState(false);
  const narrow = useNarrow();
  const [paste, setPaste] = useState(false);
  const [history, setHistory] = useState(false);
  const [newPiece, setNewPiece] = useState(false);

  if (person === undefined) return <div className="wrap" />;
  if (!person || person.deleted) return <div className="wrap"><Empty title="This person isn't here anymore."><button className="btn" onClick={() => navigate('/people')}>Back to People</button></Empty></div>;

  const p = person;
  const body: Body = p.body ?? 'female';
  const age: Age = p.age ?? 'adult';
  const build: Build = p.build ?? 'average';
  const KEYS = keysFor(body, age);
  const latest = p.measurementSets[0];
  const shownUnit = unit ?? latest?.unit ?? prefs.units;

  const display = (e?: MeasurementEntry, setUnit: 'cm' | 'in' = latest?.unit ?? 'in') => {
    if (!e) return '';
    if (e.text) return e.text;
    if (e.value === undefined) return '';
    return String(round1(toUnit(e.value, setUnit, shownUnit)));
  };
  const values: Record<string, string> = {};
  BODY_KEYS.forEach((b) => { values[b.key] = display(latest?.entries.find((e) => e.key === b.key)); });

  const updatePerson = async (patch: Partial<Person> | ((cur: Person) => Partial<Person>)) => {
    const cur = await db.people.get(id);
    if (!cur) return;
    await save('people', { ...cur, ...(typeof patch === 'function' ? patch(cur) : patch) });
  };

  const setValue = async (key: string, raw: string) => {
    const cur = await db.people.get(id);
    const curLatest = cur?.measurementSets[0];
    const base = curLatest?.entries ?? [];
    const isText = BODY_KEYS.find((b) => b.key === key)?.text;
    const setU = curLatest?.unit ?? shownUnit;
    const rest = base.filter((e) => e.key !== key);
    if (raw.trim() !== '') {
      const num = Number(raw.replace(',', '.'));
      if (!isText && isNaN(num)) { toast('Numbers only for this one.'); return; }
      rest.push(isText ? { key, label: labelFor(key, body, age), text: raw.trim().toUpperCase() } : { key, label: labelFor(key, body, age), value: Math.round(toUnit(num, shownUnit, setU) * 100) / 100 });
    }
    await updatePerson((c) => {
      const sets = [...c.measurementSets];
      if (sets[0]) sets[0] = { ...sets[0], entries: rest };
      else sets.unshift({ id: uid(), takenOn: today(), unit: setU, entries: rest });
      return { measurementSets: sets };
    });
  };

  const remeasure = async () => {
    await updatePerson((c) => {
      const l = c.measurementSets[0];
      const set: MeasurementSet = { id: uid(), takenOn: today(), unit: l?.unit ?? shownUnit, entries: l ? l.entries.map((e) => ({ ...e })) : [] };
      return { measurementSets: [set, ...c.measurementSets] };
    });
    toast('New measurements started. Change only what changed.');
  };

  const filled = KEYS.filter((b) => values[b.key]).length;
  const who = age === 'adult' ? (body === 'female' ? 'Woman' : 'Man') : body === 'female' ? 'Girl' : 'Boy';
  const shape = age === 'adult' ? (build === 'slim' ? 'Slim' : build === 'full' ? 'Full' : 'Average') : age === 'toddler' ? 'Toddler' : 'Infant';
  const fillTypical = async (t: (typeof TYPICAL_KIDS)[number]) => {
    if (latest && !(await ask(`Fill in typical ${t.label} sizes? Numbers you already have stay.`, 'Fill in'))) return;
    await updatePerson((c) => {
      const l = c.measurementSets[0];
      const u = l?.unit ?? 'in';
      const have = new Set((l?.entries ?? []).map((e) => e.key));
      const add = Object.entries(t.values).filter(([k]) => !have.has(k))
        .map(([k, v]) => ({ key: k, label: labelFor(k, body, age), value: u === 'in' ? v : Math.round(v * 2.54 * 10) / 10 }));
      const entries = [...(l?.entries ?? []), ...add];
      const sets = [...c.measurementSets];
      if (sets[0]) sets[0] = { ...sets[0], entries }; else sets.unshift({ id: uid(), takenOn: today(), unit: u, entries });
      return { measurementSets: sets };
    });
    toast(`Typical ${t.label} sizes added.`);
  };
  const waLink = p.phone ? `https://wa.me/${p.phone.replace(/[^\d]/g, '')}` : undefined;

  return (
    <div className="wrap person-page sk-person">
      <div className="sk-person-top">
        <button className="iconbtn" onClick={() => back('/people')} aria-label="Back"><IconBack size={24} /></button>
        <span style={{ flex: 1 }} />
        {waLink && <a className="iconbtn" href={waLink} target="_blank" rel="noopener noreferrer" aria-label="Message on WhatsApp"><IconWhatsApp size={22} /></a>}
        <button className="iconbtn" onClick={() => setMore(true)} aria-label="More"><IconMore /></button>
      </div>
      <header className="sk-person-head">
        {p.isMe ? <h1><span style={vt(`pname-${p.id}`)}>My <em>measurements</em></span></h1> : (
          <input className="title-input" style={vt(`pname-${p.id}`)} defaultValue={p.name} key={p.name} onBlur={(e) => e.target.value.trim() && e.target.value !== p.name && updatePerson({ name: e.target.value.trim() })} aria-label="Name" />
        )}
        {!p.isMe && p.note && <p className="sk-person-note">{p.note}</p>}
      </header>

      <section className="measure-card">
        <div className="fig-bar">
          <button className="pill" onClick={() => setFigSheet(true)}>{who} · {shape} <IconDown size={16} /></button>
          <div className="seg small-seg" role="group" aria-label="Unit">
            <button className={shownUnit === 'in' ? 'on' : ''} onClick={() => setUnit('in')}>in</button>
            <button className={shownUnit === 'cm' ? 'on' : ''} onClick={() => setUnit('cm')}>cm</button>
          </div>
        </div>

        <div className="measure-layout">
          <div className="outline-wrap">
            {has3D ? (
              <Suspense fallback={<div className="human3d"><FigureWait /></div>}>
                <Human3D values={values} unit={shownUnit} onPick={measureOne} body={body} age={age} build={build} labels={narrow ? 'filled' : 'all'} />
              </Suspense>
            ) : <BodyOutline values={values} unit={shownUnit} onPick={measureOne} body={body} />}
          </div>
          <div className="measure-side">
            <div className="measure-status">
              <strong>{filled} of {KEYS.length}</strong> measured{latest ? ` · ${fmtDate(latest.takenOn)}` : ''}
            </div>
            <button className="btn measure-cta" onClick={() => setPick('')}>
              {filled === 0 ? 'Start measuring' : 'Measure'}
            </button>
            {filled > 0 && (
              <div className="measure-list">
                {KEYS.filter((b) => values[b.key]).map((b) => (
                  <button key={b.key} className="mrow has" onClick={() => measureOne(b.key)}>
                    <span>{labelFor(b.key, body, age)}</span>
                    <strong>{b.text ? values[b.key] : `${shownUnit === 'in' ? prettyIn(values[b.key]) : values[b.key]}${shownUnit === 'in' ? '"' : ' cm'}`}</strong>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {p.measurementSets.length > 1 && (
        <section className="section">
          <button className="spread panel-toggle" style={{ width: '100%' }} onClick={() => setHistory(!history)}>
            <h2>Earlier measurements</h2><span className="muted">{history ? 'Hide' : `${p.measurementSets.length - 1} earlier`}</span>
          </button>
          {history && p.measurementSets.slice(1).map((s) => (
            <div key={s.id} className="panel" style={{ marginTop: 12 }}>
              <div className="label">{fmtDate(s.takenOn)}</div>
              <div className="measure-grid">
                {s.entries.map((e) => (
                  <div key={e.key} className="measure-cell"><span>{e.label}</span><strong>{e.text ?? `${round1(toUnit(e.value ?? 0, s.unit, shownUnit))}${shownUnit === 'in' ? '"' : ' cm'}`}</strong></div>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h2>{p.isMe ? 'Pieces for me' : `Pieces for ${p.name}`}</h2>
          <button className="btn small" onClick={() => setNewPiece(true)}><IconPlus size={18} /> New piece</button>
        </div>
        {pieces.length === 0 ? <p className="muted">None yet.</p> : (
          <div className="grid">{pieces.map((x) => <PieceCard key={x.id} p={x} />)}</div>
        )}
      </section>

      {!p.isMe && (
        <section className="section">
          <button className="textbtn" style={{ color: 'var(--brick)' }} onClick={async () => {
            if (await ask(`Delete ${p.name} and their measurements? Their pieces stay in your journal.`, 'Delete', true)) {
              await remove('people', p.id);
              navigate('/people', true);
            }
          }}><IconTrash size={18} style={{ verticalAlign: -3 }} /> Delete {p.name}</button>
        </section>
      )}

      <MeasurePick open={pick !== false} preset={pick || undefined} onClose={() => setPick(false)}
        allowed={KEYS.map((b) => b.key)} values={values} body={body} age={age} personId={p.id}
        onStart={(keys) => { setPick(false); setMeasure({ keys, start: keys.find((k) => !values[k]) ?? keys[0] }); }} />
      {measure && (
        <Suspense fallback={null}>
          <MeasureMode keys={measure.keys} allowed={KEYS.map((b) => b.key)} values={values} unit={shownUnit} body={body} age={age} build={build}
            startKey={measure.start} title={p.isMe ? 'Me' : p.name}
            onSave={setValue}
            onUnit={() => setUnit(shownUnit === 'cm' ? 'in' : 'cm')}
            onClose={(n) => { setMeasure(null); if (n) toast(n === 1 ? 'Saved.' : `${n} measurements saved.`); }} />
        </Suspense>
      )}
      <Sheet open={figSheet} onClose={() => setFigSheet(false)} title="Figure">
        <div className="fig-sheet">
          <div className="seg" role="group" aria-label="Figure">
            <button className={body === 'female' ? 'on' : ''} onClick={() => updatePerson({ body: 'female' })}>{age === 'adult' ? 'Woman' : 'Girl'}</button>
            <button className={body === 'male' ? 'on' : ''} onClick={() => updatePerson({ body: 'male' })}>{age === 'adult' ? 'Man' : 'Boy'}</button>
          </div>
          <div className="seg" role="group" aria-label="Age">
            {(['adult', 'toddler', 'infant'] as Age[]).map((a) => (
              <button key={a} className={age === a ? 'on' : ''} onClick={() => updatePerson({ age: a })}>{a === 'adult' ? 'Adult' : a === 'toddler' ? 'Toddler' : 'Infant'}</button>
            ))}
          </div>
          {age === 'adult' ? (
            <>
              <div className="label">Body shape</div>
              <div className="seg" role="group" aria-label="Body shape">
                {(['slim', 'average', 'full'] as Build[]).map((b) => (
                  <button key={b} className={build === b ? 'on' : ''} onClick={() => updatePerson({ build: b })}>{b === 'slim' ? 'Slim' : b === 'average' ? 'Average' : 'Full'}</button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="label">Fill in a typical size</div>
              <div className="chips">
                {TYPICAL_KIDS.map((t) => <button key={t.label} className="chip" onClick={() => { setFigSheet(false); fillTypical(t); }}>{t.label}</button>)}
              </div>
            </>
          )}
        </div>
      </Sheet>
      <Sheet open={contact} onClose={() => setContact(false)} title="Phone and note">
        <div className="person-info" style={{ display: 'grid', gap: 14 }}>
          <label className="field"><span className="label">Phone / WhatsApp</span>
            <input className="input" inputMode="tel" defaultValue={p.phone ?? ''} onBlur={(e) => updatePerson({ phone: e.target.value.trim() || undefined })} placeholder="+237…" />
          </label>
          <label className="field"><span className="label">Note</span>
            <input className="input" defaultValue={p.note ?? ''} onBlur={(e) => updatePerson({ note: e.target.value.trim() || undefined })} placeholder="Likes a loose fit" />
          </label>
          <button className="btn" onClick={() => setContact(false)}>Done</button>
        </div>
      </Sheet>
      <Sheet open={more} onClose={() => setMore(false)}>
        <div className="menu-list">
          <button onClick={() => { setMore(false); setPaste(true); }}><IconWhatsApp size={20} /> Paste from WhatsApp</button>
          {!p.isMe && <button onClick={() => { setMore(false); setContact(true); }}>Phone and note</button>}
          {latest && <button onClick={() => { setMore(false); remeasure(); }}>Measure again from today</button>}
        </div>
      </Sheet>
      <PasteSheet open={paste} onClose={() => setPaste(false)} unit={shownUnit} onUse={async (entries, u) => {
        const prev = latest?.entries ?? [];
        const merged = [...prev.filter((e) => !entries.some((n) => n.key === e.key)), ...entries.map((e) => (e.value !== undefined ? { ...e, value: round1(toUnit(e.value, u, latest?.unit ?? u)) } : e))];
        const set: MeasurementSet = { id: uid(), takenOn: today(), unit: latest?.unit ?? u, entries: merged };
        await updatePerson((c) => ({ measurementSets: [set, ...c.measurementSets] }));
        setPaste(false);
        toast(`${entries.length} measurements saved.`);
      }} />
      <NewPieceSheet open={newPiece} onClose={() => setNewPiece(false)} preset={p.isMe ? 'me' : 'client'} personId={p.isMe ? undefined : p.id} />
    </div>
  );
}

function PasteSheet({ open, onClose, onUse, unit }: {
  open: boolean; onClose: () => void; onUse: (e: MeasurementEntry[], u: 'cm' | 'in') => void; unit: 'cm' | 'in';
}) {
  const [text, setText] = useState('');
  const [u, setU] = useState<'cm' | 'in'>(unit);
  const found = parseMeasurements(text);
  return (
    <Sheet open={open} onClose={onClose} title="Paste from WhatsApp" center>
      <p className="muted" style={{ marginTop: 0 }}>Paste the message with their measurements, like "bust 92, waist 74, hips 101".</p>
      <textarea className="textarea" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste here" />
      <div className="row" style={{ marginTop: 10, justifyContent: 'space-between' }}>
        <button className="chip" onClick={async () => { try { setText(await navigator.clipboard.readText()); } catch { toast('Long-press the box to paste.'); } }}>Paste</button>
        <div className="seg">
          <button className={u === 'cm' ? 'on' : ''} onClick={() => setU('cm')}>cm</button>
          <button className={u === 'in' ? 'on' : ''} onClick={() => setU('in')}>in</button>
        </div>
      </div>
      {found.length > 0 && (
        <div className="measure-grid" style={{ marginTop: 14 }}>
          {found.map((e) => <div key={e.key} className="measure-cell"><span>{e.label}</span><strong>{e.text ?? `${e.value} ${u}`}</strong></div>)}
        </div>
      )}
      {text && found.length === 0 && <p className="muted">I couldn't find measurements in that message. You can type them in instead.</p>}
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 18 }}>
        <button className="btn" disabled={!found.length} onClick={() => { onUse(found, u); setText(''); }}>Save {found.length || ''} measurements</button>
      </div>
    </Sheet>
  );
}
