import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, remove, save, today, uid, type Block, type Piece, type StitchEntry } from '../db';
import { MADE_FOR, MONTHS, PIECE_DIMENSIONS, STATUSES, type MadeFor } from '../presets';
import { back, navigate, vt } from '../router';
import { addImage } from '../lib/images';
import { captureLink } from '../lib/capture';
import { parseLink } from '../lib/links';
import { fmtDate } from '../lib/format';
import { AssetImg, Empty, Sheet, ask, toast } from '../components/ui';
import {
  IconBack, IconCalc, IconCamera, IconExpand, IconCounter, IconDown, IconImage, IconLink, IconMore, IconNote, IconPen, IconPlay, IconPlus, IconTrash, IconUp,
} from '../components/Icons';
import InkSheet from '../components/InkSheet';
import DesignCard from '../components/DesignCard';
import { figureName } from '../components/Human3D';
const DesignStudio = lazy(() => import('../components/DesignStudio'));
import StripSheet, { stripItems } from '../components/StripSheet';
import MeasurePanel from '../components/MeasurePanel';
import RowCounter from '../components/RowCounter';
import { LinkViewer, PhotoViewer } from '../components/Viewer';
import { coverOf } from './Home';
import YarnBall, { type YarnBallHandle } from '../components/YarnBall';
import Celebrate from '../components/Celebrate';
import { tint, yarnColourFor } from '../lib/yarn3d';
import { YARN_WEIGHTS } from '../presets';

type InkBlock = Extract<Block, { kind: 'ink' }>;
type DesignBlock = Extract<Block, { kind: 'design' }>;

export default function PiecePage({ id }: { id: string }) {
  const piece = useLiveQuery(() => db.pieces.get(id), [id]);
  const stitchMap = useLiveQuery(async () => Object.fromEntries((await db.stitches.toArray()).map((s) => [s.id, s])), []) as Record<string, StitchEntry> | undefined;
  const person = useLiveQuery(() => (piece?.personId ? db.people.get(piece.personId) : undefined), [piece?.personId]);
  const [strip, setStrip] = useState(false);
  const [counter, setCounter] = useState(false);
  const [coverSheet, setCoverSheet] = useState(false);
  const [madeForSheet, setMadeForSheet] = useState(false);
  const [moreSheet, setMoreSheet] = useState(false);
  const [statusSheet, setStatusSheet] = useState(false);
  const [fullInk, setFullInk] = useState<string | null>(null);
  const [studio, setStudio] = useState<string | null>(null);
  const me = useLiveQuery(() => db.people.filter((x) => !!x.isMe).first(), []);
  const [viewer, setViewer] = useState<{ url: string; title?: string; thumbAssetId?: string } | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [party, setParty] = useState(false);
  const [rollDir, setRollDir] = useState<'up' | 'down'>('up');
  const ball = useRef<YarnBallHandle>(null);

  const update = useCallback(async (patch: Partial<Piece> | ((p: Piece) => Partial<Piece>)) => {
    const cur = await db.pieces.get(id);
    if (!cur) return;
    const next = { ...cur, ...(typeof patch === 'function' ? patch(cur) : patch) };
    await save('pieces', next);
  }, [id]);

  const setBlocks = (fn: (b: Block[]) => Block[]) => update((p) => ({ blocks: fn(p.blocks) }));
  const patchBlock = (bid: string, patch: Partial<Block>) =>
    setBlocks((bs) => bs.map((b) => (b.id === bid ? ({ ...b, ...patch } as Block) : b)));

  if (piece === undefined) return <div className="wrap" />;
  if (!piece || piece.deleted) {
    return <div className="wrap"><Empty title="This page isn't here anymore."><button className="btn" onClick={() => navigate('/')}>Back to my journal</button></Empty></div>;
  }
  const p = piece;
  const mf = MADE_FOR.find((m) => m.id === p.madeFor)!;
  const items = stripItems(p, stitchMap ?? {});
  const cover = coverOf(p);
  const firstInk = p.blocks.find((b) => b.kind === 'ink') as InkBlock | undefined;
  // who wears it: the client or gift person when there is one, otherwise Sabi herself
  const wearer = person ?? me;
  const wearerFigure = figureName(wearer?.body ?? 'female', wearer?.age ?? 'adult', wearer?.build ?? 'average');
  const wearerName = wearer ? (wearer.isMe ? 'Me' : wearer.name) : 'Me';
  const studioBlock = studio ? (p.blocks.find((b) => b.id === studio) as DesignBlock | undefined) : undefined;

  const setStatus = async (s: Piece['status']) => {
    await update((cur) => ({
      status: s,
      startedOn: s === 'making' || s === 'finished' ? cur.startedOn ?? today() : cur.startedOn,
      finishedOn: s === 'finished' ? cur.finishedOn ?? today() : s === 'making' ? undefined : cur.finishedOn,
    }));
    if (s === 'finished' && p.status !== 'finished') {
      setParty(true);
      ball.current?.celebrate();
      try { navigator.vibrate?.([12, 60, 18]); } catch { /* */ }
    }
  };

  const insertAt = async (index: number, kind: Block['kind'], files?: FileList | null) => {
    if (kind === 'photo') {
      if (!files?.length) return;
      const ids: string[] = [];
      for (const f of Array.from(files)) {
        try { ids.push(await addImage(f)); } catch { toast("Couldn't add that photo."); }
      }
      const tag = p.status === 'finished' ? 'finished' : undefined;
      const newBlocks: Block[] = ids.map((assetId) => ({ id: uid(), kind: 'photo', assetId, tag }));
      await setBlocks((bs) => [...bs.slice(0, index), ...newBlocks, ...bs.slice(index)]);
      return;
    }
    const b: Block = kind === 'ink' ? { id: uid(), kind: 'ink', strokes: [], height: 700 }
      : kind === 'design' ? { id: uid(), kind: 'design', figure: wearerFigure, personId: wearer?.id, strokes: [], fills: [] }
      : { id: uid(), kind: 'note', text: '' };
    await setBlocks((bs) => [...bs.slice(0, index), b, ...bs.slice(index)]);
    if (kind === 'design') setStudio(b.id);
    if (kind === 'note') setTimeout(() => document.getElementById(`note-${b.id}`)?.focus(), 80);
  };

  const addLink = async (index: number, url: string) => {
    const parsed = parseLink(url);
    const b: Block = { id: uid(), kind: 'link', url: parsed.url, site: parsed.label };
    await setBlocks((bs) => [...bs.slice(0, index), b, ...bs.slice(index)]);
    const cap = await captureLink(parsed.url);
    await setBlocks((bs) => bs.map((x) => (x.id === b.id ? { ...x, title: cap.title, thumbAssetId: cap.thumbAssetId } : x)));
  };

  const moveBlock = (bid: string, dir: -1 | 1) => setBlocks((bs) => {
    const i = bs.findIndex((b) => b.id === bid);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= bs.length) return bs;
    const c = [...bs];
    [c[i], c[j]] = [c[j], c[i]];
    return c;
  });
  const deleteBlock = async (bid: string) => {
    if (await ask('Remove this from the page?', 'Remove', true)) setBlocks((bs) => bs.filter((b) => b.id !== bid));
  };

  const colour = yarnColourFor(p.id, p.colours);
  const addRow = (d: number) => {
    const n = Math.max(0, p.rowCounter + d);
    if (n === p.rowCounter) return;
    setRollDir(d > 0 ? 'up' : 'down');
    update({ rowCounter: n });
    if (d > 0) ball.current?.wind();
    try { navigator.vibrate?.(10); } catch { /* */ }
  };
  const yarnLine = [p.yarnTypes[0], p.yarnWeight !== undefined ? YARN_WEIGHTS[p.yarnWeight]?.name : ''].filter(Boolean)[0];
  const stitchAbbr = p.stitches.map((sid) => stitchMap?.[sid]?.abbr).filter(Boolean) as string[];

  const fullBlock = fullInk ? (p.blocks.find((b) => b.id === fullInk) as InkBlock | undefined) : undefined;

  return (
    <div className="piece-page sk-piece" style={{ ['--yarn' as any]: colour }}>
      <div className="sk-cover" style={{ background: cover ? undefined : tint(colour, 0.74) }}>
        {cover ? (
          <div className="sk-cover-photo" style={vt(`cover-${p.id}`)} onClick={() => setCoverSheet(true)}><AssetImg id={cover} full /></div>
        ) : (
          <div className="sk-cover-ball" style={vt(`cover-${p.id}`)}><YarnBall ref={ball} colour={colour} label="Yarn ball, drag to spin" /></div>
        )}
        <button className="iconbtn sk-float sk-back" onClick={() => back('/')} aria-label="Back"><IconBack size={24} /></button>
        <button className="iconbtn sk-float sk-more" onClick={() => setMoreSheet(true)} aria-label="More"><IconMore size={24} /></button>
        {!cover && <button className="sk-addphoto" onClick={() => setCoverSheet(true)}><IconCamera size={16} /> Add photo</button>}
      </div>

      <article className="paper-page sk-paper">
        <div className="page-head">
          <input className="title-input" style={vt(`title-${p.id}`)} defaultValue={p.title} key={p.title}
            onBlur={(e) => { const v = e.target.value.trim() || 'Untitled piece'; if (v !== p.title) update({ title: v }); }}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} aria-label="Title" />
          <div className="sk-meta">
            <button className="sk-pill" onClick={() => setMadeForSheet(true)}>
              {person && !person.isMe && <span className="sk-initial">{person.name.slice(0, 1)}</span>}
              {person && !person.isMe ? `For ${person.name}` : `For ${mf.id === 'me' ? 'me' : mf.label.toLowerCase()}`}
            </button>
            {person && !person.isMe && <button className="sk-pill" onClick={() => setMadeForSheet(true)}>{mf.label}</button>}
            <button className={`sk-pill sk-status st-${p.status}`} onClick={() => setStatusSheet(true)}><span className="sk-dot" />{STATUSES.find((x) => x.id === p.status)?.label}</button>
            {p.madeFor === 'class' && (
              <input className="meta-input" placeholder="which lesson?" defaultValue={p.classNote ?? ''}
                onBlur={(e) => update({ classNote: e.target.value || undefined })} />
            )}
          </div>
        </div>

        <button className="sk-materials" onClick={() => setStrip(true)} aria-label="Yarn, hook and stitches">
          <span className="sk-mat">
            <span className="label">Yarn</span>
            <span className="sk-swatches">{(p.colours.length ? p.colours : [colour]).slice(0, 4).map((c) => <span key={c} style={{ background: c }} />)}</span>
            <span className="sk-mat-v">{yarnLine || <span className="muted">Add</span>}</span>
          </span>
          <span className="sk-mat">
            <span className="label">Hook</span>
            <span className="sk-mat-big">{p.hookMm ? <>{p.hookMm}<small> mm</small></> : <span className="muted">—</span>}</span>
          </span>
          <span className="sk-mat">
            <span className="label">Stitches</span>
            <span className="sk-abbrs">{stitchAbbr.length ? stitchAbbr.slice(0, 4).map((a) => <span key={a}>{a}</span>) : <span className="muted">Add</span>}</span>
          </span>
        </button>
        {items.filter((it) => !it.colour && !it.key.startsWith('yt') && !it.key.startsWith('s') && it.key !== 'h' && it.key !== 'yw').length > 0 && (
          <div className="sk-extra">{items.filter((it) => !it.colour && !it.key.startsWith('yt') && !it.key.startsWith('s') && it.key !== 'h' && it.key !== 'yw').map((it) => <span key={it.key}>{it.text}</span>)}</div>
        )}

        <Details piece={p} update={update} />

        <div className="blocks">
          {p.blocks.map((b, i) => (
            <div key={b.id}>
              <div className="block">
                <BlockMenu onUp={() => moveBlock(b.id, -1)} onDown={() => moveBlock(b.id, 1)} onDelete={() => deleteBlock(b.id)} first={i === 0} last={i === p.blocks.length - 1}
                  onExpand={b.kind === 'ink' ? () => setFullInk(b.id) : undefined} />
                {b.kind === 'ink' && (
                  <InkSheet strokes={b.strokes} height={b.height}
                    onChange={(strokes, height) => patchBlock(b.id, { strokes, height })}
                    onExpand={() => setFullInk(b.id)} />
                )}
                {b.kind === 'photo' && (
                  <PhotoBlock b={b} isCover={p.coverAssetId === b.assetId} onOpen={() => setPhoto(b.assetId)}
                    onPatch={(x) => patchBlock(b.id, x)} onCover={() => update({ coverAssetId: b.assetId })} />
                )}
                {b.kind === 'link' && <LinkCard url={b.url} title={b.title} thumbAssetId={b.thumbAssetId} onOpen={() => setViewer(b)} />}
                {b.kind === 'design' && <DesignCard figure={wearerFigure} who={wearerName} strokes={b.strokes} fills={b.fills} onOpen={() => setStudio(b.id)} />}
                {b.kind === 'note' && <NoteBlock id={b.id} text={b.text} onChange={(text) => patchBlock(b.id, { text })} />}
              </div>
            </div>
          ))}
          <InsertBar index={p.blocks.length} onInsert={insertAt} onLink={addLink} />
        </div>
      </article>

      <div className="sk-dock" role="group" aria-label="Row counter">
        <button className="sk-dock-n" onClick={() => setCounter(true)} aria-label={`Row ${p.rowCounter}, open the big counter`}>
          <span className="label">Row</span>
          <span className="sk-dock-window"><span key={p.rowCounter} className={`serif roll-${rollDir}`}>{p.rowCounter}</span></span>
        </button>
        <button className="sk-dock-minus" onClick={() => addRow(-1)} aria-label="Take one row off" disabled={p.rowCounter === 0}>−</button>
        <button className="sk-dock-plus" onClick={() => addRow(1)} aria-label="Add one row">+1</button>
      </div>
      {party && <Celebrate colours={p.colours.length ? p.colours : [colour]} onDone={() => { setParty(false); if (!cover) toast('Add a photo of it?'); }} />}

      <StripSheet piece={p} open={strip} onClose={() => setStrip(false)} update={update} />
      {counter && <RowCounter title={p.title} value={p.rowCounter} onChange={(n) => update({ rowCounter: n })} onClose={() => setCounter(false)} />}
      {fullBlock && (
        <div className="overlay ink-overlay">
          <InkSheet full strokes={fullBlock.strokes} height={Math.max(fullBlock.height, 1400)}
            onChange={(strokes, height) => patchBlock(fullBlock.id, { strokes, height })} onCloseFull={() => setFullInk(null)} />
        </div>
      )}
      {studioBlock && (
        <Suspense fallback={null}>
          <DesignStudio figureName={wearerFigure} who={wearerName} strokes={studioBlock.strokes} fills={studioBlock.fills}
            yarns={p.colours.length ? p.colours : [colour]} onChange={(strokes, fills) => patchBlock(studioBlock.id, { strokes, fills, figure: wearerFigure })} onClose={() => setStudio(null)} />
        </Suspense>
      )}
      {viewer && (
        <LinkViewer {...viewer} onClose={() => setViewer(null)}
          side={firstInk ? <InkSheet strokes={firstInk.strokes} height={firstInk.height} onChange={(strokes, height) => patchBlock(firstInk.id, { strokes, height })} /> : undefined} />
      )}
      {photo && <PhotoViewer assetId={photo} onClose={() => setPhoto(null)} />}

      <CoverSheet open={coverSheet} onClose={() => setCoverSheet(false)} piece={p} update={update} />
      <MadeForSheet open={madeForSheet} onClose={() => setMadeForSheet(false)} piece={p} update={update} />
      <Sheet open={statusSheet} onClose={() => setStatusSheet(false)} center>
        <div className="menu-list">
          {STATUSES.map((x) => (
            <button key={x.id} className={p.status === x.id ? 'on' : ''} onClick={() => { setStatus(x.id); setStatusSheet(false); }}>{x.label}</button>
          ))}
        </div>
      </Sheet>
      <Sheet open={moreSheet} onClose={() => setMoreSheet(false)} center>
        <div className="menu-list">
          <button onClick={() => { setMoreSheet(false); setCoverSheet(true); }}><IconImage size={20} /> Cover photo</button>
          <button onClick={() => { setMoreSheet(false); setCounter(true); }}><IconCounter size={20} /> Row counter</button>
          <button onClick={() => { setMoreSheet(false); navigate(`/tools?piece=${p.id}`); }}><IconCalc size={20} /> Calculators</button>
        </div>
        <button className="textbtn" onClick={async () => {
          if (await ask('Delete this page? This can\'t be undone.', 'Delete', true)) {
            await remove('pieces', p.id);
            setMoreSheet(false);
            navigate('/', true);
          }
        }} style={{ marginTop: 14, color: 'var(--brick)' }}><IconTrash size={20} /> Delete this page</button>
      </Sheet>
    </div>
  );
}

// ---------------- pieces of the page ----------------

function InsertBar({ index, onInsert, onLink }: {
  index: number; onInsert: (i: number, k: Block['kind'], f?: FileList | null) => void; onLink: (i: number, url: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState('');
  const cam = useRef<HTMLInputElement>(null);
  const gal = useRef<HTMLInputElement>(null);
  return (
    <div className={`insert ${open ? 'open' : ''}`}>
      {!open ? (
        <button className="insert-add" onClick={() => setOpen(true)}><IconPlus size={18} /> Add</button>
      ) : (
        <div className="insert-menu">
          <button className="chip chip-design" onClick={() => { onInsert(index, 'design'); setOpen(false); }}><IconDress /> Design it</button>
          <button className="chip" onClick={() => { onInsert(index, 'ink'); setOpen(false); }}><IconPen size={18} /> Paper</button>
          <button className="chip" onClick={() => cam.current?.click()}><IconCamera size={18} /> Camera</button>
          <button className="chip" onClick={() => gal.current?.click()}><IconImage size={18} /> Photos</button>
          <button className="chip" onClick={() => setLinkOpen(true)}><IconLink size={18} /> Link</button>
          <button className="chip" onClick={() => { onInsert(index, 'note'); setOpen(false); }}><IconNote size={18} /> Note</button>
          <button className="textbtn" onClick={() => setOpen(false)}>Close</button>
        </div>
      )}
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onInsert(index, 'photo', e.target.files); e.target.value = ''; setOpen(false); }} />
      <input ref={gal} type="file" accept="image/*" multiple hidden onChange={(e) => { onInsert(index, 'photo', e.target.files); e.target.value = ''; setOpen(false); }} />
      <Sheet open={linkOpen} onClose={() => setLinkOpen(false)} title="Add a link" center>
        <input className="input" autoFocus placeholder="Paste a YouTube, Pinterest, Instagram or TikTok link" value={url}
          onChange={(e) => setUrl(e.target.value)} inputMode="url" />
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 16 }}>
          <button className="chip" onClick={async () => {
            try { const t = await navigator.clipboard.readText(); if (t) setUrl(t.trim()); } catch { toast('Long-press the box to paste.'); }
          }}>Paste</button>
          <button className="btn" disabled={!url.trim()} onClick={() => { onLink(index, url); setUrl(''); setLinkOpen(false); setOpen(false); }}>Add</button>
        </div>
      </Sheet>
    </div>
  );
}

function BlockMenu({ onUp, onDown, onDelete, onExpand, first, last }: { onUp: () => void; onDown: () => void; onDelete: () => void; onExpand?: () => void; first: boolean; last: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="block-menu">
      {open ? (
        <div className="block-menu-items">
          {onExpand && <button className="iconbtn" onClick={() => { setOpen(false); onExpand(); }} aria-label="Full screen"><IconExpand /></button>}
          {!first && <button className="iconbtn" onClick={onUp} aria-label="Move up"><IconUp /></button>}
          {!last && <button className="iconbtn" onClick={onDown} aria-label="Move down"><IconDown /></button>}
          <button className="iconbtn" onClick={() => { setOpen(false); onDelete(); }} aria-label="Remove"><IconTrash /></button>
          <button className="iconbtn" onClick={() => setOpen(false)} aria-label="Close menu"><IconMore /></button>
        </div>
      ) : (
        <button className="iconbtn" onClick={() => setOpen(true)} aria-label="Options"><IconMore /></button>
      )}
    </div>
  );
}

function PhotoBlock({ b, isCover, onOpen, onPatch, onCover }: {
  b: Extract<Block, { kind: 'photo' }>; isCover: boolean; onOpen: () => void; onPatch: (p: Partial<Block>) => void; onCover: () => void;
}) {
  const tags = [['inspiration', 'Inspiration'], ['progress', 'Progress'], ['finished', 'Finished']] as const;
  return (
    <figure className="photo-block">
      <AssetImg id={b.assetId} full onClick={onOpen} className="photo-img" />
      <div className="photo-foot">
        <div className="chips">
          {tags.map(([k, l]) => (
            <button key={k} className={`chip ${b.tag === k ? 'on' : ''}`} style={{ minHeight: 36 }} onClick={() => onPatch({ tag: b.tag === k ? undefined : k })}>{l}</button>
          ))}
          {!isCover && <button className="chip" style={{ minHeight: 36 }} onClick={onCover}>Make cover</button>}
        </div>
        <input className="caption" placeholder="Add a caption" defaultValue={b.caption ?? ''} onBlur={(e) => onPatch({ caption: e.target.value || undefined })} />
      </div>
    </figure>
  );
}

export function LinkCard({ url, title, thumbAssetId, onOpen }: { url: string; title?: string; thumbAssetId?: string; onOpen: () => void }) {
  const p = parseLink(url);
  return (
    <button className={`link-card site-${p.site}`} onClick={onOpen}>
      <div className="link-thumb">
        {thumbAssetId ? <AssetImg id={thumbAssetId} /> : <div className="link-site-big">{p.label}</div>}
        {thumbAssetId && (p.site === 'youtube' || p.site === 'tiktok' || (p.site === 'instagram' && p.id?.startsWith('reel'))) && <span className="play"><IconPlay size={28} /></span>}
      </div>
      <div className="link-text">
        <span className="label">{p.label}</span>
        <span className="link-title">{title || (p.site === 'web' ? p.host : `${p.label} link`)}</span>
      </div>
    </button>
  );
}

function NoteBlock({ id, text, onChange }: { id: string; text: string; onChange: (t: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const t = useRef(0);
  const grow = () => { const el = ref.current; if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } };
  useEffect(grow, []);
  return (
    <textarea id={`note-${id}`} ref={ref} className="note-block" defaultValue={text} placeholder="Type a note…"
      onChange={(e) => { grow(); clearTimeout(t.current); const v = e.target.value; t.current = window.setTimeout(() => onChange(v), 600); }}
      onBlur={(e) => { clearTimeout(t.current); if (e.target.value !== text) onChange(e.target.value); }} />
  );
}

function SizePanel({ piece, update }: { piece: Piece; update: (p: Partial<Piece>) => void }) {
  const p = piece;
  const unit = p.pieceDimensions[0]?.unit ?? 'in';
  const setDim = (label: string, raw: string) => {
    const rest = p.pieceDimensions.filter((d) => d.label !== label);
    update({ pieceDimensions: raw === '' ? rest : [...rest, { label, value: Number(raw), unit }] });
  };
  const used = p.pieceDimensions.map((d) => d.label);
  return (
    <div className="panel">
      <span className="label">Finished size of the piece</span>
      {(
        <>
          <div className="measure-grid">
            {p.pieceDimensions.map((d) => (
              <label key={d.label} className="measure-cell">
                <span>{d.label}</span>
                <input className="input" inputMode="decimal" defaultValue={d.value ?? ''} onBlur={(e) => setDim(d.label, e.target.value)} />
              </label>
            ))}
          </div>
          <div className="chips" style={{ marginTop: 10 }}>
            {PIECE_DIMENSIONS.filter((l) => !used.includes(l)).map((l) => (
              <button key={l} className="chip add" onClick={() => update({ pieceDimensions: [...p.pieceDimensions, { label: l, unit }] })}>+ {l}</button>
            ))}
            <button className="chip" onClick={() => update({ pieceDimensions: p.pieceDimensions.map((d) => ({ ...d, unit: unit === 'cm' ? 'in' : 'cm' })) })}>
              In {unit === 'in' ? 'inches' : 'cm'}
            </button>
          </div>
          <div className="gauge">
            <span className="label">Gauge</span>
            <input className="input" inputMode="numeric" placeholder="sts" defaultValue={p.gauge?.stitches ?? ''}
              onBlur={(e) => update({ gauge: { ...(p.gauge ?? { per: '4in' }), stitches: e.target.value ? Number(e.target.value) : undefined } })} />
            <span>stitches ×</span>
            <input className="input" inputMode="numeric" placeholder="rows" defaultValue={p.gauge?.rows ?? ''}
              onBlur={(e) => update({ gauge: { ...(p.gauge ?? { per: '4in' }), rows: e.target.value ? Number(e.target.value) : undefined } })} />
            <span>rows in {(p.gauge?.per ?? '4in') === '4in' ? '4 inches' : '10 cm'}</span>
          </div>
        </>
      )}
    </div>
  );
}

function Details({ piece, update }: { piece: Piece; update: (p: Partial<Piece>) => void }) {
  const [open, setOpen] = useState<null | 'm' | 's' | 'd'>(null);
  const p = piece;
  const short = (iso?: string) => (iso ? `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1].slice(0, 3)}` : '');
  const nM = p.measurementSnapshot?.entries.length ?? 0;
  const mText = p.madeFor === 'sell' ? (p.sizeLabel ? `Size ${p.sizeLabel}` : 'Pick a size') : nM ? `${nM} measurements` : 'Add';
  const sText = p.pieceDimensions.filter((d) => d.value !== undefined).map((d) => `${d.label} ${d.value}`).join(' · ') || 'Add';
  const dText = p.finishedOn ? `Finished ${short(p.finishedOn)}` : p.startedOn ? `Started ${short(p.startedOn)}${p.targetDate ? ` · by ${short(p.targetDate)}` : ''}` : p.targetDate ? `By ${short(p.targetDate)}` : 'Add';
  const tab = (k: 'm' | 's' | 'd', label: string, text: string) => (
    <button className={`detail-link ${open === k ? 'on' : ''} ${text === 'Add' ? 'is-empty' : ''}`} onClick={() => setOpen(open === k ? null : k)} aria-expanded={open === k}>
      {text === 'Add' ? label : text}
    </button>
  );
  return (
    <div className="page-panels">
      <div className="detail-links">
        {p.madeFor !== 'class' && tab('m', 'Measurements', mText)}
        {tab('s', 'Piece size', sText)}
        {tab('d', 'Dates', dText)}
      </div>
      {open === 'm' && <MeasurePanel piece={p} update={update} />}
      {open === 's' && <SizePanel piece={p} update={update} />}
      {open === 'd' && <DatesPanel piece={p} update={update} />}
    </div>
  );
}

function DatesPanel({ piece, update }: { piece: Piece; update: (p: Partial<Piece>) => void }) {
  const p = piece;
  const field = (label: string, key: 'startedOn' | 'targetDate' | 'finishedOn') => (
    <label className="date-cell">
      <span className="label">{label}</span>
      <input type="date" className="input" value={p[key] ?? ''} onChange={(e) => update({ [key]: e.target.value || undefined } as Partial<Piece>)} />
    </label>
  );
  return (
    <div className="panel dates">
      {field('Started', 'startedOn')}
      {field('Hoping to finish by', 'targetDate')}
      {field('Finished', 'finishedOn')}
    </div>
  );
}

function CoverSheet({ open, onClose, piece, update }: { open: boolean; onClose: () => void; piece: Piece; update: (p: Partial<Piece>) => void }) {
  const photos = piece.blocks.filter((b) => b.kind === 'photo') as Extract<Block, { kind: 'photo' }>[];
  const input = useRef<HTMLInputElement>(null);
  return (
    <Sheet open={open} onClose={onClose} title="Cover photo">
      <div className="cover-pick">
        {photos.map((b) => (
          <button key={b.id} className={piece.coverAssetId === b.assetId ? 'on' : ''} onClick={() => { update({ coverAssetId: b.assetId }); onClose(); }}>
            <AssetImg id={b.assetId} />
          </button>
        ))}
        <button className="cover-add" onClick={() => input.current?.click()}><IconPlus /> New photo</button>
      </div>
      <input ref={input} type="file" accept="image/*" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const assetId = await addImage(f);
        await update({ coverAssetId: assetId, blocks: [...piece.blocks, { id: uid(), kind: 'photo', assetId, tag: piece.status === 'finished' ? 'finished' : 'progress' }] });
        onClose();
      }} />
    </Sheet>
  );
}

function MadeForSheet({ open, onClose, piece, update }: { open: boolean; onClose: () => void; piece: Piece; update: (p: Partial<Piece>) => void }) {
  const people = useLiveQuery(() => db.people.filter((x) => !x.deleted && !x.isMe).toArray(), []) ?? [];
  const [name, setName] = useState('');
  const needs = piece.madeFor === 'client' || piece.madeFor === 'gift';
  return (
    <Sheet open={open} onClose={onClose} title="Made for" center>
      <div className="madefor-grid">
        {MADE_FOR.map((m) => (
          <button key={m.id} className={`madefor ${piece.madeFor === m.id ? 'on' : ''}`}
            onClick={() => update({ madeFor: m.id as MadeFor, personId: m.id === 'me' ? 'me' : m.id === 'client' || m.id === 'gift' ? (piece.personId === 'me' ? undefined : piece.personId) : undefined })}>
            <strong>{m.label}</strong><span>{m.hint}</span>
          </button>
        ))}
      </div>
      {needs && (
        <div style={{ marginTop: 18 }}>
          <span className="label">Who is it for?</span>
          <div className="chips" style={{ marginTop: 10 }}>
            {people.map((x) => (
              <button key={x.id} className={`chip ${piece.personId === x.id ? 'on' : ''}`} onClick={() => update({ personId: x.id })}>{x.name}</button>
            ))}
            <input className="input" style={{ width: 210, minHeight: 42, padding: '8px 12px' }} placeholder="+ New person's name" value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={async (e) => {
                if (e.key === 'Enter' && name.trim()) {
                  const pid = uid();
                  await save('people', { id: pid, name: name.trim(), isMe: 0, measurementSets: [], createdAt: new Date().toISOString(), updatedAt: '' });
                  await update({ personId: pid });
                  setName('');
                }
              }} />
          </div>
        </div>
      )}
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 22 }}>
        <button className="btn" onClick={onClose}>Done</button>
      </div>
    </Sheet>
  );
}

function IconDress() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9 3l1.2 2.4h3.6L15 3M10.2 5.4L8.6 10 5 20h14l-3.6-10-1.6-4.6" /><path d="M8.6 10h6.8" />
    </svg>
  );
}
