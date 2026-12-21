import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_PREFS, getSetting, type Prefs } from '../db';
import { Sheet } from '../components/ui';
import { ArtCircle, ArtConvert, ArtEvenly, ArtFit, ArtGranny, ArtStitches, ArtYarn } from '../components/ToolArt';
import { YarnImage } from '../components/YarnBall';
import {
  EASE, HOOK_TABLE, US_UK, circleRounds, evenly, finishedSize, gaugeSpan, grannySquares, stitchesAndRows, yarnNeeded, type Unit,
} from '../lib/calc';

type Calc = 'stitches' | 'fit' | 'evenly' | 'circle' | 'yarn' | 'granny' | 'convert';
const LIST: { id: Calc; name: string; hint: string; Art: () => ReactElement; tint: string }[] = [
  { id: 'stitches', name: 'How many stitches?', hint: 'Swatch to a width and length', Art: ArtStitches, tint: '#E6E9D8' },
  { id: 'fit', name: 'Fit and ease', hint: 'Body to finished size', Art: ArtFit, tint: '#F1E3D6' },
  { id: 'evenly', name: 'Spread evenly', hint: 'Increase or decrease across a row', Art: ArtEvenly, tint: '#EEE7DD' },
  { id: 'circle', name: 'Circles', hint: 'Every round, amigurumi too', Art: ArtCircle, tint: '#F6ECCF' },
  { id: 'yarn', name: 'How much yarn?', hint: 'From a weighed swatch', Art: ArtYarn, tint: '#DEE6EE' },
  { id: 'granny', name: 'Granny squares', hint: 'How many for a blanket or bag', Art: ArtGranny, tint: '#F1E1E5' },
  { id: 'convert', name: 'Converter', hint: 'in and cm, hooks, US and UK', Art: ArtConvert, tint: '#F3EAD3' },
];

const num = (v: string) => Number(v.replace(',', '.')) || 0;

export default function Tools() {
  const q = new URLSearchParams(location.search);
  const pieceId = q.get('piece') || undefined;
  const piece = useLiveQuery(() => (pieceId ? db.pieces.get(pieceId) : undefined), [pieceId]);
  const prefs = useLiveQuery(() => getSetting<Prefs>('prefs', DEFAULT_PREFS), []) ?? DEFAULT_PREFS;
  const [open, setOpen] = useState<Calc | null>(null);
  const [unit, setUnit] = useState<Unit>(prefs.units);
  useEffect(() => setUnit(prefs.units), [prefs.units]);

  // Numbers from the piece she came from, so she doesn't retype them.
  const g = piece?.gauge;
  const bust = piece?.measurementSnapshot?.entries.find((e) => e.key === 'bust')?.value;
  const seed = {
    gSts: g?.stitches ? String(g.stitches) : '',
    gRows: g?.rows ? String(g.rows) : '',
    bust: bust ? String(bust) : '',
  };

  return (
    <div className="wrap">
      <header className="screen-head">
        <h1>Calcu<em>lators</em></h1>
        <div className="seg small-seg">
          <button className={unit === 'in' ? 'on' : ''} onClick={() => setUnit('in')}>inches</button>
          <button className={unit === 'cm' ? 'on' : ''} onClick={() => setUnit('cm')}>cm</button>
        </div>
      </header>
      {piece && <p className="muted" style={{ margin: '6px 0 0' }}>Using numbers from {piece.title}</p>}
      <div className="sk-tools">
        {LIST.map((c, i) => (
          <button key={c.id} className={`sk-tool ${i === 0 ? 'wide' : ''}`} onClick={() => setOpen(c.id)}>
            <span className="sk-tool-art" style={{ background: c.tint }}><c.Art /></span>
            <span className="sk-tool-name">{c.name}</span>
            <span className="sk-tool-hint">{c.hint}</span>
          </button>
        ))}
      </div>

      {open && (
        <Sheet open onClose={() => setOpen(null)} title={LIST.find((c) => c.id === open)!.name} center>
          {open === 'stitches' && <StitchesCalc unit={unit} seed={seed} />}
          {open === 'fit' && <FitCalc unit={unit} seed={seed} />}
          {open === 'evenly' && <EvenlyCalc />}
          {open === 'circle' && <CircleCalc />}
          {open === 'yarn' && <YarnCalc unit={unit} />}
          {open === 'granny' && <GrannyCalc unit={unit} />}
          {open === 'convert' && <Converter />}
        </Sheet>
      )}
    </div>
  );
}

function Field({ label, value, set, suffix }: { label: string; value: string; set: (v: string) => void; suffix?: string }) {
  return (
    <label className="calc-field">
      <span>{label}</span>
      <span className="calc-input">
        <input className="input" inputMode="decimal" value={value} onChange={(e) => set(e.target.value)} />
        {suffix && <em>{suffix}</em>}
      </span>
    </label>
  );
}
function Answer({ children }: { children: ReactNode }) {
  return <div className="calc-answer">{children}</div>;
}
const u = (unit: Unit) => (unit === 'in' ? 'in' : 'cm');

function StitchesCalc({ unit, seed }: { unit: Unit; seed: { gSts: string; gRows: string } }) {
  const [gSts, setGSts] = useState(seed.gSts);
  const [gRows, setGRows] = useState(seed.gRows);
  const [w, setW] = useState('');
  const [l, setL] = useState('');
  const r = stitchesAndRows({ gSts: num(gSts), gRows: num(gRows), width: num(w), length: num(l), unit });
  const span = gaugeSpan(unit);
  return (
    <>
      <p className="calc-note">Your swatch: how many stitches and rows fit in {span} {u(unit)}?</p>
      <div className="calc-grid">
        <Field label="Stitches" value={gSts} set={setGSts} suffix={`per ${span} ${u(unit)}`} />
        <Field label="Rows" value={gRows} set={setGRows} suffix={`per ${span} ${u(unit)}`} />
        <Field label="Width you want" value={w} set={setW} suffix={u(unit)} />
        <Field label="Length you want" value={l} set={setL} suffix={u(unit)} />
      </div>
      <SwatchPreview cols={r.stitches} rows={r.rows} w={num(w)} l={num(l)} unit={unit} />
      {(r.stitches > 0 || r.rows > 0) && (
        <Answer>
          {r.stitches > 0 && <div><strong>{r.stitches}</strong> stitches across <small>(chain {r.stitches} plus your turning chain)</small></div>}
          {r.rows > 0 && <div><strong>{r.rows}</strong> rows</div>}
        </Answer>
      )}
    </>
  );
}

function FitCalc({ unit, seed }: { unit: Unit; seed: { gSts: string; bust: string } }) {
  const [body, setBody] = useState(seed.bust);
  const [fit, setFit] = useState<string>('classic');
  const [gSts, setGSts] = useState(seed.gSts);
  const ease = EASE.find((e) => e.id === fit)!;
  const finished = num(body) > 0 ? finishedSize(num(body), ease.inches, unit) : 0;
  const around = finished && num(gSts) ? Math.round((finished * num(gSts)) / gaugeSpan(unit)) : 0;
  return (
    <>
      <div className="calc-grid">
        <Field label="Bust or chest" value={body} set={setBody} suffix={u(unit)} />
        <Field label="Gauge (optional)" value={gSts} set={setGSts} suffix={`sts per ${gaugeSpan(unit)} ${u(unit)}`} />
      </div>
      <div className="chips" style={{ marginTop: 12 }}>
        {EASE.map((e) => (
          <button key={e.id} className={`chip ${fit === e.id ? 'on' : ''}`} onClick={() => setFit(e.id)}>
            {e.label} <small>{e.range}</small>
          </button>
        ))}
      </div>
      <EasePreview body={num(body)} finished={finished} unit={unit} />
      {finished > 0 && (
        <Answer>
          <div>Make it <strong>{finished} {u(unit)}</strong> around</div>
          {around > 0 && <div><strong>{around}</strong> stitches around, or <strong>{Math.round(around / 2)}</strong> each for front and back</div>}
        </Answer>
      )}
      <p className="calc-note">Fit guide from the Craft Yarn Council.</p>
    </>
  );
}

function EvenlyCalc() {
  const [n, setN] = useState('');
  const [k, setK] = useState('');
  const [mode, setMode] = useState<'inc' | 'dec'>('inc');
  const [st, setSt] = useState('sc');
  const r = num(n) && num(k) ? evenly(num(n), mode === 'inc' ? num(k) : -num(k), st) : null;
  return (
    <>
      <div className="seg" style={{ marginBottom: 12 }}>
        <button className={mode === 'inc' ? 'on' : ''} onClick={() => setMode('inc')}>Increase</button>
        <button className={mode === 'dec' ? 'on' : ''} onClick={() => setMode('dec')}>Decrease</button>
      </div>
      <div className="calc-grid">
        <Field label="Stitches in the row now" value={n} set={setN} />
        <Field label={mode === 'inc' ? 'Stitches to add' : 'Stitches to take away'} value={k} set={setK} />
      </div>
      <div className="chips" style={{ marginTop: 12 }}>
        {['sc', 'hdc', 'dc'].map((s) => <button key={s} className={`chip ${st === s ? 'on' : ''}`} onClick={() => setSt(s)}>{s}</button>)}
      </div>
      {r && !('error' in r) && <RowPreview n={num(n)} k={num(k)} mode={mode} />}
      {r && ('error' in r ? <p className="calc-note">{r.error}</p> : (
        <Answer>
          <div className="calc-pattern">{r.text}</div>
          <div>You'll have <strong>{r.result}</strong> stitches.</div>
        </Answer>
      ))}
    </>
  );
}

function CircleCalc() {
  const [start, setStart] = useState(6);
  const [rounds, setRounds] = useState('8');
  const st = start === 6 ? 'sc' : start === 8 ? 'hdc' : 'dc';
  const rows = circleRounds(start, Math.min(40, Math.max(1, num(rounds))), st);
  return (
    <>
      <div className="chips">
        {[[6, '6 sc (amigurumi)'], [8, '8 hdc'], [12, '12 dc']].map(([v, l]) => (
          <button key={v} className={`chip ${start === v ? 'on' : ''}`} onClick={() => setStart(v as number)}>{l}</button>
        ))}
      </div>
      <div className="calc-grid" style={{ marginTop: 12 }}><Field label="Rounds" value={rounds} set={setRounds} /></div>
      <RoundsPreview counts={rows.map((r) => r.stitches)} />
      <div className="round-table">
        {rows.map((r) => (
          <div key={r.round} className="round-row"><span>R{r.round}</span><span>{r.how}</span><strong>{r.stitches}</strong></div>
        ))}
      </div>
      <p className="calc-note">For a ball, stop increasing at the widest point, work even rounds, then decrease the same way.</p>
    </>
  );
}

function YarnCalc({ unit }: { unit: Unit }) {
  const [sw, setSw] = useState('');
  const [sh, setSh] = useState('');
  const [sg, setSg] = useState('');
  const [pw, setPw] = useState('');
  const [ph, setPh] = useState('');
  const [ball, setBall] = useState('50');
  const r = yarnNeeded({ sw: num(sw), sh: num(sh), sg: num(sg), pw: num(pw), ph: num(ph), ball: num(ball) });
  return (
    <>
      <p className="calc-note">Crochet a swatch, weigh it, then add up the size of every panel in your piece.</p>
      <div className="calc-grid">
        <Field label="Swatch width" value={sw} set={setSw} suffix={u(unit)} />
        <Field label="Swatch height" value={sh} set={setSh} suffix={u(unit)} />
        <Field label="Swatch weight" value={sg} set={setSg} suffix="g" />
        <Field label="Piece width" value={pw} set={setPw} suffix={u(unit)} />
        <Field label="Piece length" value={ph} set={setPh} suffix={u(unit)} />
        <Field label="One ball weighs" value={ball} set={setBall} suffix="g" />
      </div>
      {r && r.balls > 0 && <div className="calc-balls">{Array.from({ length: Math.min(r.balls, 12) }, (_, i) => <YarnImage key={i} colour="#7A93AC" pose={i} />)}{r.balls > 12 && <span>+{r.balls - 12}</span>}</div>}
      {r && <Answer><div>About <strong>{r.grams} g</strong>{r.balls ? <> , so <strong>{r.balls}</strong> ball{r.balls > 1 ? 's' : ''}</> : null}</div><small>Includes 10% extra to be safe.</small></Answer>}
    </>
  );
}

function GrannyCalc({ unit }: { unit: Unit }) {
  const [w, setW] = useState('');
  const [h, setH] = useState('');
  const [sq, setSq] = useState('');
  const r = grannySquares(num(w), num(h), num(sq));
  return (
    <>
      <div className="calc-grid">
        <Field label="Width you want" value={w} set={setW} suffix={u(unit)} />
        <Field label="Length you want" value={h} set={setH} suffix={u(unit)} />
        <Field label="One square measures" value={sq} set={setSq} suffix={u(unit)} />
      </div>
      {r && <GrannyPreview across={r.across} down={r.down} />}
      {r && <Answer><div><strong>{r.total}</strong> squares</div><small>{r.across} across and {r.down} down</small></Answer>}
    </>
  );
}

function Converter() {
  const [inch, setInch] = useState('');
  const [cm, setCm] = useState('');
  return (
    <>
      <div className="calc-grid">
        <Field label="Inches" value={inch} set={(v) => { setInch(v); setCm(v ? String(Math.round(num(v) * 2.54 * 10) / 10) : ''); }} suffix="in" />
        <Field label="Centimetres" value={cm} set={(v) => { setCm(v); setInch(v ? String(Math.round((num(v) / 2.54) * 10) / 10) : ''); }} suffix="cm" />
      </div>
      <h3 style={{ margin: '22px 0 8px' }}>Hook sizes</h3>
      <div className="hook-table">
        {HOOK_TABLE.map(([mm, us]) => <div key={mm}><strong>{mm} mm</strong><span>{us}</span></div>)}
      </div>
      <h3 style={{ margin: '22px 0 8px' }}>US and UK terms</h3>
      <div className="round-table">
        <div className="round-row head"><span>US (yours)</span><span>UK patterns say</span></div>
        {US_UK.map(([us, uk]) => <div key={us} className="round-row"><span>{us}</span><span>{uk}</span></div>)}
      </div>
    </>
  );
}


// ---------------- live pictures inside the calculators ----------------

function SwatchPreview({ cols, rows, w, l, unit }: { cols: number; rows: number; w: number; l: number; unit: Unit }) {
  if (!(cols > 0 && rows > 0)) return null;
  const C = Math.min(cols, 34), R = Math.min(rows, 18);
  const aspect = w && l ? Math.min(1.6, Math.max(0.4, l / w)) : R / C;
  const W = 260, H = Math.round(W * aspect);
  return (
    <figure className="calc-fig">
      <svg viewBox={`0 0 ${W + 40} ${H + 34}`} role="img" aria-label={`${cols} stitches by ${rows} rows`}>
        <rect x="30" y="6" width={W} height={H} rx="10" fill="#8A9A5B" />
        {Array.from({ length: R }, (_, r) => Array.from({ length: C }, (_, c) => {
          const x = 30 + (c + 0.5) * (W / C), y = 6 + (r + 0.5) * (H / R), s = Math.min(W / C, H / R) * 0.32;
          return <path key={`${r}-${c}`} d={`M${x - s} ${y - s}l${s} ${s * 1.6}l${s} ${-s * 1.6}`} fill="none" stroke="#EEF2DF" strokeOpacity=".75" strokeWidth="1.3" strokeLinecap="round" />;
        }))}
        <text x={30 + W / 2} y={H + 26} textAnchor="middle" className="calc-fig-t">{cols} sts{w ? ` · ${w} ${unit}` : ''}</text>
        <text x="20" y={6 + H / 2} textAnchor="middle" className="calc-fig-t" transform={`rotate(-90 20 ${6 + H / 2})`}>{rows} rows</text>
      </svg>
    </figure>
  );
}

function EasePreview({ body, finished, unit }: { body: number; finished: number; unit: Unit }) {
  if (!(body > 0 && finished > 0)) return null;
  const big = Math.max(body, finished), rb = 70 * (body / big), rf = 70 * (finished / big);
  const ease = Math.round((finished - body) * 10) / 10;
  return (
    <figure className="calc-fig">
      <svg viewBox="0 0 300 170" role="img" aria-label={`Body ${body}, finished ${finished}`}>
        <circle cx="110" cy="85" r={rf} fill="none" stroke="#1F1612" strokeWidth="2" strokeDasharray="5 5" className="calc-grow" />
        <circle cx="110" cy="85" r={rb} fill="#9A6446" opacity=".9" />
        <circle cx="110" cy="85" r={rb} fill="none" stroke="#E8B84A" strokeWidth="5" />
        <text x="200" y="70" className="calc-fig-t">body {body}</text>
        <text x="200" y="92" className="calc-fig-t strong">made {finished}</text>
        <text x="200" y="114" className="calc-fig-t">{ease >= 0 ? '+' : ''}{ease} {unit} ease</text>
      </svg>
    </figure>
  );
}

function RowPreview({ n, k, mode }: { n: number; k: number; mode: 'inc' | 'dec' }) {
  if (!(n > 0 && k > 0) || k > n) return null;
  const N = Math.min(n, 48);
  const every = N / Math.min(k, N);
  const marks = new Set(Array.from({ length: Math.min(k, N) }, (_, i) => Math.floor(every * (i + 0.5))));
  return (
    <figure className="calc-fig">
      <div className="calc-row" role="img" aria-label={`${k} ${mode === 'inc' ? 'increases' : 'decreases'} spread across ${n} stitches`}>
        {Array.from({ length: N }, (_, i) => <span key={i} className={marks.has(i) ? (mode === 'inc' ? 'inc' : 'dec') : ''} style={{ ['--i' as any]: i }} />)}
      </div>
      {n > 48 && <figcaption className="calc-note">Showing the first 48 stitches.</figcaption>}
    </figure>
  );
}

function RoundsPreview({ counts }: { counts: number[] }) {
  const R = counts.length;
  if (!R) return null;
  const max = 78;
  return (
    <figure className="calc-fig">
      <svg viewBox="0 0 180 180" role="img" aria-label={`${R} rounds`}>
        {counts.map((c, i) => {
          const r = (max * (i + 1)) / R;
          const n = Math.min(c, 120);
          return (
            <g key={i} style={{ ['--i' as any]: i }} className="calc-ring">
              {Array.from({ length: n }, (_, j) => {
                const a = (j / n) * Math.PI * 2;
                return <circle key={j} cx={90 + Math.cos(a) * (r - 3)} cy={90 + Math.sin(a) * (r - 3)} r={Math.max(0.9, Math.min(2.6, (Math.PI * r) / n * 0.5))} fill={i % 2 ? '#C48C1F' : '#E3B448'} />;
              })}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

function GrannyPreview({ across, down }: { across: number; down: number }) {
  const A = Math.min(across, 16), D = Math.min(down, 20);
  const cols = ['#C8553D', '#E3B448', '#8A9A5B', '#7A93AC', '#B9799A'];
  return (
    <figure className="calc-fig">
      <div className="calc-granny" style={{ gridTemplateColumns: `repeat(${A}, 1fr)`, aspectRatio: `${A} / ${D}` }} role="img" aria-label={`${across} by ${down} squares`}>
        {Array.from({ length: A * D }, (_, i) => <span key={i} style={{ background: cols[(i * 7 + Math.floor(i / A) * 3) % cols.length], ['--i' as any]: i }} />)}
      </div>
    </figure>
  );
}
