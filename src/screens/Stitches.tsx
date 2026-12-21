import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, save, uid, type StitchEntry } from '../db';
import { tint, yarnColourFor } from '../lib/yarn3d';
import { navigate, vt } from '../router';
import { byCourseOrder } from '../presets';
import { AssetImg, Sheet } from '../components/ui';
import { IconPlus, IconStitch } from '../components/Icons';

export default function Stitches() {
  const all = (useLiveQuery(() => db.stitches.filter((s) => !s.deleted).toArray(), []) ?? []).sort(byCourseOrder);
  const pieces = useLiveQuery(() => db.pieces.filter((p) => !p.deleted).toArray(), []) ?? [];
  const [adding, setAdding] = useState<null | 'stitch' | 'technique'>(null);
  const uses = (id: string) => pieces.filter((p) => p.stitches.includes(id) || p.techniques.includes(id)).length;

  const group = (kind: 'stitch' | 'technique') => all.filter((s) => s.kind === kind);

  return (
    <div className="wrap">
      <header className="screen-head">
        <h1>Stitch <em>book</em></h1>
      </header>

      {(['stitch', 'technique'] as const).map((kind) => (
        <section className="section" key={kind}>
          <div className="section-head">
            <h2>{kind === 'stitch' ? 'Stitches' : 'Techniques'}</h2>
            <button className="btn small ghost" onClick={() => setAdding(kind)}><IconPlus size={18} /> Add</button>
          </div>
          <div className="stitch-grid">
            {group(kind).map((s) => <StitchCard key={s.id} s={s} uses={uses(s.id)} />)}
          </div>
        </section>
      ))}
      <AddStitchSheet kind={adding} onClose={() => setAdding(null)} />
    </div>
  );
}

function StitchCard({ s, uses }: { s: StitchEntry; uses: number }) {
  const photo = s.photoAssetIds[0] ?? s.links.find((l) => l.thumbAssetId)?.thumbAssetId;
  return (
    <button className="stitch-card card" onClick={() => navigate(`/stitch/${s.id}`)}>
      <div className="stitch-thumb" style={vt(`sthumb-${s.id}`)}>{photo ? <AssetImg id={photo} /> : <span className="sk-abbr-thumb" style={{ background: tint(yarnColourFor(s.id), 0.7) }}>{s.abbr}</span>}</div>
      <div className="stitch-text">
        <div className="stitch-abbr">{s.abbr}</div>
        <div className="stitch-name"><span style={vt(`sname-${s.id}`)}>{s.name}</span></div>
        <div className="muted" style={{ fontSize: 13 }}>
          {[s.howTo ? 'my notes' : '', s.links.length ? `${s.links.length} tutorial${s.links.length > 1 ? 's' : ''}` : '', uses ? `in ${uses} piece${uses > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ') || 'Nothing saved yet'}
        </div>
      </div>
    </button>
  );
}

function AddStitchSheet({ kind, onClose }: { kind: null | 'stitch' | 'technique'; onClose: () => void }) {
  const [name, setName] = useState('');
  const [abbr, setAbbr] = useState('');
  if (!kind) return null;
  const add = async () => {
    if (!name.trim()) return;
    const rec: StitchEntry = { id: uid(), name: name.trim(), abbr: abbr.trim() || name.trim().toLowerCase(), kind, isPreset: 0, links: [], photoAssetIds: [], updatedAt: '' };
    await save('stitches', rec);
    setName(''); setAbbr('');
    onClose();
    navigate(`/stitch/${rec.id}`);
  };
  return (
    <Sheet open onClose={onClose} title={kind === 'stitch' ? 'New stitch' : 'New technique'} center>
      <div className="field"><span className="label">Name</span><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bobble stitch" /></div>
      <div className="field" style={{ marginTop: 14 }}><span className="label">Short form (optional)</span><input className="input" value={abbr} onChange={(e) => setAbbr(e.target.value)} placeholder="e.g. bob" /></div>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 22 }}><button className="btn" disabled={!name.trim()} onClick={add}>Save</button></div>
    </Sheet>
  );
}
