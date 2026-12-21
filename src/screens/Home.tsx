import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_PREFS, getSetting, monthOf, type Piece, type Prefs } from '../db';
import { GOAL_YEAR, MADE_FOR, MONTHS, STATUSES, type MadeFor } from '../presets';
import { navigate, vt } from '../router';
import { AssetImg } from '../components/ui';
import { IconPlus, IconSearch, IconClose } from '../components/Icons';
import NewPieceSheet from '../components/NewPieceSheet';
import { SyncDot } from '../components/SyncDot';
import YarnBall, { YarnImage } from '../components/YarnBall';
import { tint, yarnColourFor } from '../lib/yarn3d';

export function coverOf(p: Piece): string | undefined {
  if (p.coverAssetId) return p.coverAssetId;
  const photos = p.blocks.filter((b) => b.kind === 'photo') as Extract<Piece['blocks'][number], { kind: 'photo' }>[];
  return (photos.find((b) => b.tag === 'finished') ?? photos.find((b) => b.tag === 'progress') ?? photos[0])?.assetId;
}

const FOR_SHORT: Record<MadeFor, string> = { me: 'Me', gift: 'Gift', client: 'Client', sell: 'Sell', class: 'Class' };
const statusLabel = (p: Piece) => STATUSES.find((s) => s.id === p.status)?.label ?? '';

/** Split a title so its last word can sit in italic, the way the mockup reads. */
export function TitleWords({ text }: { text: string }) {
  const parts = text.trim().split(/\s+/);
  if (parts.length < 2) return <>{text}</>;
  const last = parts.pop();
  return <>{parts.join(' ')} <em>{last}</em></>;
}

export function PieceCard({ p, personName }: { p: Piece; personName?: string }) {
  const cover = coverOf(p);
  const colour = yarnColourFor(p.id, p.colours);
  const meta = [p.madeFor === 'client' || p.madeFor === 'gift' ? personName : MADE_FOR.find((m) => m.id === p.madeFor)?.label, statusLabel(p)].filter(Boolean).join(' · ');
  let pose = 0;
  for (const ch of p.id) pose += ch.charCodeAt(0);
  return (
    <button className="sk-card" onClick={() => navigate(`/piece/${p.id}`)}>
      <div className="sk-card-top" style={{ ...vt(`cover-${p.id}`), background: cover ? undefined : tint(colour, 0.8) }}>
        {cover ? <AssetImg id={cover} /> : <YarnImage colour={colour} pose={pose} />}
        <span className="sk-card-tag">{FOR_SHORT[p.madeFor]}</span>
        {p.status === 'finished' && <span className="sk-card-done" aria-label="Finished">✓</span>}
      </div>
      <div className="sk-card-body">
        <div className="sk-card-title"><span style={vt(`title-${p.id}`)}>{p.title}</span></div>
        {meta && <div className="sk-card-meta">{meta}</div>}
      </div>
    </button>
  );
}

const WORDS = ['No pieces', 'One piece', 'Two pieces', 'Three pieces', 'Four pieces', 'Five pieces', 'Six pieces', 'Seven pieces', 'Eight pieces', 'Nine pieces'];

export default function Home() {
  const pieces = useLiveQuery(() => db.pieces.filter((p) => !p.deleted).toArray(), []) ?? [];
  const prefs = useLiveQuery(() => getSetting<Prefs>('prefs', DEFAULT_PREFS), []) ?? DEFAULT_PREFS;
  const people = useLiveQuery(() => db.people.toArray(), []) ?? [];
  const stitchNames = useLiveQuery(async () => Object.fromEntries((await db.stitches.toArray()).map((s) => [s.id, `${s.name} ${s.abbr}`])), []) ?? {};
  const [filter, setFilter] = useState<MadeFor | 'all'>('all');
  const [month, setMonth] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [newOpen, setNewOpen] = useState<false | 'me' | 'any'>(false);

  const now = new Date();
  const year = Math.max(GOAL_YEAR, now.getFullYear());
  const thisKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const counts = (p: Piece) => p.madeFor === 'me' || (prefs.goalCounts === 'me_gift' && p.madeFor === 'gift');

  const sorted = useMemo(() => [...pieces].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [pieces]);
  const making = sorted.filter((p) => p.status === 'making');
  const personal = sorted.filter(counts);
  const current = making[0] ?? personal.find((p) => p.status !== 'finished' && (p.startedOn || p.createdAt).slice(0, 7) === thisKey);

  const ribbon = MONTHS.map((name, i) => {
    const key = `${year}-${String(i + 1).padStart(2, '0')}`;
    const done = personal.find((p) => p.status === 'finished' && p.finishedOn?.slice(0, 7) === key);
    return { name, key, done: done ? yarnColourFor(done.id, done.colours) : null, current: key === thisKey };
  });
  const madeCount = ribbon.filter((r) => r.done).length;

  const ql = q.trim().toLowerCase();
  const personName = (id?: string) => people.find((x) => x.id === id && !x.isMe)?.name;
  const shown = sorted.filter((p) => {
    if (p.id === current?.id && filter === 'all' && !month && !ql) return false;
    if (filter !== 'all' && p.madeFor !== filter) return false;
    if (month && monthOf(p) !== month) return false;
    if (!ql) return true;
    const hay = [
      p.title, p.projectType, personName(p.personId), p.patternSource, p.classNote,
      ...p.stitches.map((s) => stitchNames[s]), ...p.techniques.map((s) => stitchNames[s]), ...p.yarnTypes,
      ...p.blocks.map((b) => (b.kind === 'note' ? b.text : b.kind === 'link' ? b.title : b.kind === 'photo' ? b.caption : '')),
    ].join(' ').toLowerCase();
    return hay.includes(ql);
  });

  const monthName = MONTHS[now.getMonth()];
  const heroColour = current ? yarnColourFor(current.id, current.colours) : '#C8553D';
  const heroMeta = current ? [
    current.madeFor === 'client' || current.madeFor === 'gift' ? personName(current.personId) && `For ${personName(current.personId)}` : MADE_FOR.find((m) => m.id === current.madeFor)?.hint,
    current.yarnTypes[0], current.hookMm ? `${current.hookMm} mm` : '',
  ].filter(Boolean).join(' · ') : '';
  const n = sorted.filter((p) => p.status === 'making' || p.status === 'idea').length;

  return (
    <div className="wrap sk-home">
      <header className="sk-top">
        <div className="sk-wordmark">Skein</div>
        <SyncDot />
        <span style={{ flex: 1 }} />
        <button className="iconbtn" onClick={() => setSearching(true)} aria-label="Search"><IconSearch size={20} /></button>
        <button className="sk-avatar" onClick={() => window.dispatchEvent(new Event('open-settings'))} aria-label="Settings">S</button>
      </header>

      <div className="sk-intro">
        <div className="sk-studio">Sabi's studio</div>
        <h1 className="sk-headline">{n === 0 ? 'Nothing' : WORDS[Math.min(n, 9)]}<br /><em>on the hook</em></h1>
      </div>

      <section className="sk-hero" style={{ ['--yarn' as any]: heroColour }}>
        <div className="sk-hero-ball"><YarnBall colour={heroColour} label="Yarn ball" onTap={() => current && navigate(`/piece/${current.id}`)} /></div>
        <div className="sk-hero-kicker">On the hook · {monthName}</div>
        {current ? (
          <>
            <button className="sk-hero-title" onClick={() => navigate(`/piece/${current.id}`)}>
              <span style={vt(`title-${current.id}`)}><TitleWords text={current.title} /></span>
            </button>
            {heroMeta && <div className="sk-hero-meta">{heroMeta}</div>}
            <div className="sk-hero-foot">
              <div className="sk-hero-rows"><span className="serif">{current.rowCounter}</span> rows so far</div>
              <button className="sk-hero-btn" onClick={() => navigate(`/piece/${current.id}`)}>Open</button>
            </div>
          </>
        ) : (
          <>
            <div className="sk-hero-title">What will you <em>make?</em></div>
            <div className="sk-hero-meta">One piece a month, just for you.</div>
            <div className="sk-hero-foot">
              <span />
              <button className="sk-hero-btn" onClick={() => setNewOpen('me')}>Start {monthName}'s piece</button>
            </div>
          </>
        )}
      </section>

      <section className="sk-year">
        <div className="sk-year-head">
          <h2>{year}, <em>one a month</em></h2>
          <span className="muted">{madeCount} of 12 made</span>
        </div>
        <div className="sk-months" role="group" aria-label={`${year}: ${madeCount} of 12 months`}>
          {ribbon.map((r, i) => (
            <button key={r.key} className={`sk-month ${r.done ? 'done' : ''} ${r.current ? 'current' : ''} ${month === r.key ? 'picked' : ''}`}
              style={{ ['--c' as any]: r.done ?? 'transparent', ['--i' as any]: i }}
              onClick={() => setMonth(month === r.key ? null : r.key)} aria-label={r.name} aria-pressed={month === r.key}>
              <span className="sk-month-dot" />
              <span className="sk-month-l">{r.name[0]}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="sk-pieces">
        <div className="sk-pieces-head">
          <h2>My <em>pieces</em></h2>
          <button className="sk-newpill" onClick={() => setNewOpen('any')}><IconPlus size={18} /> New piece</button>
        </div>
        {searching ? (
          <label className="search sk-search">
            <IconSearch size={20} />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search pieces, stitches, people" />
            <button className="iconbtn" style={{ width: 36, height: 36 }} onClick={() => { setQ(''); setSearching(false); }} aria-label="Close search"><IconClose size={18} /></button>
          </label>
        ) : (
          <div className="sk-filters" role="group" aria-label="Show">
            {month && <button className="chip on" onClick={() => setMonth(null)}>{MONTHS[Number(month.slice(5)) - 1]} <IconClose size={14} /></button>}
            <button className={`chip ${filter === 'all' ? 'on' : ''}`} onClick={() => setFilter('all')}>All</button>
            {MADE_FOR.map((m) => (
              <button key={m.id} className={`chip ${filter === m.id ? 'on' : ''}`} onClick={() => setFilter(filter === m.id ? 'all' : m.id)}>{m.id === 'me' ? 'For me' : m.id === 'class' ? 'Class' : m.label + (m.id === 'gift' || m.id === 'client' ? 's' : '')}</button>
            ))}
          </div>
        )}
        {pieces.length === 0 ? (
          <div className="sk-empty"><p className="serif">Your first page is <em>waiting.</em></p></div>
        ) : shown.length === 0 ? (
          <div className="sk-empty"><p className="serif">Nothing <em>here</em> yet.</p></div>
        ) : (
          <div className="grid sk-grid">{shown.map((p) => <PieceCard key={p.id} p={p} personName={personName(p.personId)} />)}</div>
        )}
      </section>

      <NewPieceSheet open={!!newOpen} preset={newOpen === 'me' ? 'me' : undefined} startMaking={newOpen === 'me'} onClose={() => setNewOpen(false)} />
    </div>
  );
}
