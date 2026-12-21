import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, remove, save, type StitchEntry } from '../db';
import { back, navigate, vt } from '../router';
import { addImage } from '../lib/images';
import { captureLink } from '../lib/capture';
import { parseLink } from '../lib/links';
import { AssetImg, Empty, Sheet, ask, toast } from '../components/ui';
import { IconBack, IconImage, IconLink, IconTrash, IconClose } from '../components/Icons';
import { LinkViewer, PhotoViewer } from '../components/Viewer';
import { LinkCard } from './PiecePage';
import { PieceCard } from './Home';

export default function StitchPage({ id }: { id: string }) {
  const s = useLiveQuery(() => db.stitches.get(id), [id]);
  const pieces = useLiveQuery(() => db.pieces.filter((p) => !p.deleted && (p.stitches.includes(id) || p.techniques.includes(id))).toArray(), [id]) ?? [];
  const [viewer, setViewer] = useState<StitchEntry['links'][number] | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState('');
  const gal = useRef<HTMLInputElement>(null);

  if (s === undefined) return <div className="wrap" />;
  if (!s || s.deleted) return <div className="wrap"><Empty title="This stitch isn't here anymore."><button className="btn" onClick={() => navigate('/stitches')}>Back</button></Empty></div>;

  const patch = async (fn: (cur: StitchEntry) => Partial<StitchEntry>) => {
    const cur = await db.stitches.get(id);
    if (cur) await save('stitches', { ...cur, ...fn(cur) });
  };

  const addLink = async (raw: string) => {
    const p = parseLink(raw);
    await patch((c) => ({ links: [...c.links, { url: p.url, site: p.label }] }));
    const cap = await captureLink(p.url);
    await patch((c) => ({ links: c.links.map((l) => (l.url === p.url ? { ...l, title: cap.title, thumbAssetId: cap.thumbAssetId } : l)) }));
  };

  return (
    <div className="wrap stitch-page">
      <div className="page-bar" style={{ padding: 0, marginBottom: 8 }}>
        <button className="iconbtn" onClick={() => back('/stitches')} aria-label="Back"><IconBack size={26} /></button>
      </div>
      <div className="label">{s.kind === 'stitch' ? 'Stitch' : 'Technique'}</div>
      <input className="title-input" style={vt(`sname-${s.id}`)} defaultValue={s.name} key={s.name} onBlur={(e) => e.target.value.trim() && e.target.value !== s.name && patch(() => ({ name: e.target.value.trim() }))} aria-label="Name" />
      <div className="row" style={{ marginTop: 4 }}>
        <span className="label">Short form</span>
        <input className="input inline-input" defaultValue={s.abbr} key={s.abbr} onBlur={(e) => e.target.value.trim() && patch(() => ({ abbr: e.target.value.trim() }))} />
      </div>

      <section className="section">
        <div className="label" style={{ marginBottom: 8 }}>How I do it</div>
        <textarea className="textarea howto" rows={5} defaultValue={s.howTo ?? ''} placeholder="Write it the way you'd explain it to a student…"
          onBlur={(e) => e.target.value !== (s.howTo ?? '') && patch(() => ({ howTo: e.target.value || undefined }))} />
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Favourite tutorials</h2>
          <button className="btn small ghost" onClick={() => setLinkOpen(true)}><IconLink size={18} /> Add link</button>
        </div>
        {s.links.length === 0 ? <p className="muted">Save the videos that explain it best. They open right here.</p> : (
          <div className="link-list">
            {s.links.map((l) => (
              <div key={l.url} className="link-row">
                <LinkCard url={l.url} title={l.title} thumbAssetId={l.thumbAssetId} onOpen={() => setViewer(l)} />
                <button className="iconbtn" aria-label="Remove link" onClick={async () => { if (await ask('Remove this tutorial?', 'Remove', true)) patch((c) => ({ links: c.links.filter((x) => x.url !== l.url) })); }}><IconClose /></button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <h2>My swatches</h2>
          <button className="btn small ghost" onClick={() => gal.current?.click()}><IconImage size={18} /> Add photos</button>
        </div>
        {s.photoAssetIds.length === 0 ? <p className="muted">Photos of your swatches, or screenshots of the stitch.</p> : (
          <div className="swatch-photos">
            {s.photoAssetIds.map((a) => (
              <div key={a} className="sp">
                <AssetImg id={a} onClick={() => setPhoto(a)} />
                <button className="sp-x" aria-label="Remove photo" onClick={async () => { if (await ask('Remove this photo?', 'Remove', true)) patch((c) => ({ photoAssetIds: c.photoAssetIds.filter((x) => x !== a) })); }}><IconClose size={16} /></button>
              </div>
            ))}
          </div>
        )}
        <input ref={gal} type="file" accept="image/*" multiple hidden onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          const ids: string[] = [];
          for (const f of files) { try { ids.push(await addImage(f)); } catch { toast("Couldn't add that photo."); } }
          if (ids.length) await patch((c) => ({ photoAssetIds: [...c.photoAssetIds, ...ids] }));
        }} />
      </section>

      <section className="section">
        <div className="section-head"><h2>Used in</h2></div>
        {pieces.length === 0 ? <p className="muted">Pieces that use this will show up here.</p> : (
          <div className="grid">{pieces.map((p) => <PieceCard key={p.id} p={p} />)}</div>
        )}
      </section>

      {!s.isPreset && (
        <section className="section">
          <button className="textbtn" style={{ color: 'var(--brick)' }} onClick={async () => {
            if (await ask(`Delete ${s.name}?`, 'Delete', true)) { await remove('stitches', s.id); navigate('/stitches', true); }
          }}><IconTrash size={18} style={{ verticalAlign: -3 }} /> Delete this {s.kind}</button>
        </section>
      )}

      <Sheet open={linkOpen} onClose={() => setLinkOpen(false)} title="Add a tutorial" center>
        <input className="input" autoFocus placeholder="Paste a YouTube, Pinterest, Instagram or TikTok link" value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" />
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 16 }}>
          <button className="chip" onClick={async () => { try { setUrl((await navigator.clipboard.readText()).trim()); } catch { toast('Long-press the box to paste.'); } }}>Paste</button>
          <button className="btn" disabled={!url.trim()} onClick={() => { void addLink(url); setUrl(''); setLinkOpen(false); }}>Add</button>
        </div>
      </Sheet>
      {viewer && <LinkViewer url={viewer.url} title={viewer.title} thumbAssetId={viewer.thumbAssetId} onClose={() => setViewer(null)} />}
      {photo && <PhotoViewer assetId={photo} onClose={() => setPhoto(null)} />}
    </div>
  );
}
