import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, newPiece, remove, save, uid, type Block, type InboxItem } from '../db';
import { navigate } from '../router';
import { byCourseOrder } from '../presets';
import { ago } from '../lib/format';
import { parseLink } from '../lib/links';
import { processInbox } from '../lib/inbox';
import { AssetImg, Empty, Sheet, toast } from '../components/ui';
import { IconPlus, IconTrash, IconPlay } from '../components/Icons';
import { LinkViewer, PhotoViewer } from '../components/Viewer';

export default function Inbox() {
  const items = useLiveQuery(() => db.inbox.filter((i) => !i.deleted).toArray(), []) ?? [];
  const sorted = [...items].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
  const [toPiece, setToPiece] = useState<InboxItem | null>(null);
  const [toStitch, setToStitch] = useState<InboxItem | null>(null);
  const [open, setOpen] = useState<InboxItem | null>(null);

  useEffect(() => { void processInbox(); }, [items.length]);

  return (
    <div className="wrap">
      <header className="screen-head">
        <h1>Inbox</h1>
      </header>

      {sorted.length === 0 ? (
        <Empty title="Nothing waiting.">
          <p style={{ margin: 0 }}>In Pinterest, YouTube or Instagram, tap <strong>Share</strong>, then <strong>Skein</strong>.</p>
        </Empty>
      ) : (
        <div className="inbox-grid">
          {sorted.map((it) => {
            const p = it.url ? parseLink(it.url) : undefined;
            const img = it.assetId ?? it.thumbAssetId;
            return (
              <div key={it.id} className="inbox-card card">
                <button className="inbox-media" onClick={() => setOpen(it)}>
                  {img ? <AssetImg id={img} /> : <div className="link-site-big">{p?.label ?? 'Note'}</div>}
                  {img && p && (p.site === 'youtube' || p.site === 'tiktok') && <span className="play"><IconPlay size={26} /></span>}
                </button>
                <div className="inbox-body">
                  <span className="label">{p?.label ?? (it.assetId ? 'Photo' : 'Note')} · {ago(it.receivedAt)}</span>
                  <div className="inbox-title">{it.title || (it.url ? p?.host : it.text) || 'Shared picture'}</div>
                  <div className="row" style={{ flexWrap: 'wrap', gap: 8, marginTop: 'auto' }}>
                    <button className="btn small" onClick={() => setToPiece(it)}>Add to a piece</button>
                    <button className="textbtn" onClick={() => setToStitch(it)}>To a stitch</button>
                    <button className="iconbtn" aria-label="Delete" onClick={() => remove('inbox', it.id)}><IconTrash /></button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <PickPiece item={toPiece} onClose={() => setToPiece(null)} />
      <PickStitch item={toStitch} onClose={() => setToStitch(null)} />
      {open?.url && <LinkViewer url={open.url} title={open.title} thumbAssetId={open.thumbAssetId} onClose={() => setOpen(null)} />}
      {open && !open.url && open.assetId && <PhotoViewer assetId={open.assetId} onClose={() => setOpen(null)} />}
    </div>
  );
}

function blockFor(it: InboxItem): Block {
  if (it.url) return { id: uid(), kind: 'link', url: it.url, title: it.title, thumbAssetId: it.thumbAssetId, site: parseLink(it.url).label };
  if (it.assetId) return { id: uid(), kind: 'photo', assetId: it.assetId, tag: 'inspiration' };
  return { id: uid(), kind: 'note', text: [it.title, it.text].filter(Boolean).join('\n') };
}

function PickPiece({ item, onClose }: { item: InboxItem | null; onClose: () => void }) {
  const pieces = useLiveQuery(() => db.pieces.filter((p) => !p.deleted && p.status !== 'finished').toArray(), []) ?? [];
  if (!item) return null;
  const recent = [...pieces].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 12);
  const addTo = async (pieceId?: string) => {
    let target = pieceId ? await db.pieces.get(pieceId) : undefined;
    if (!target) target = newPiece('me', item.title?.slice(0, 60) || 'New idea');
    // Put inspiration near the top, just after the first writing sheet.
    const b = blockFor(item);
    const firstInk = target.blocks.findIndex((x) => x.kind === 'ink');
    const at = firstInk >= 0 ? firstInk + 1 : 0;
    target = { ...target, blocks: [...target.blocks.slice(0, at), b, ...target.blocks.slice(at)] };
    if (!target.coverAssetId && b.kind === 'photo' && !pieceId) target.coverAssetId = b.assetId;
    await save('pieces', target);
    await remove('inbox', item.id);
    onClose();
    toast(`Added to ${target.title}`);
    navigate(`/piece/${target.id}`);
  };
  return (
    <Sheet open onClose={onClose} title="Add to which piece?" center>
      <button className="btn" onClick={() => addTo()}><IconPlus size={18} /> Start a new piece with it</button>
      {recent.length > 0 && (
        <div className="pick-list">
          {recent.map((p) => (
            <button key={p.id} className="pick-row" onClick={() => addTo(p.id)}>
              <span className="serif">{p.title}</span><span className="muted">{p.status === 'making' ? 'Making' : 'Idea'}</span>
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

function PickStitch({ item, onClose }: { item: InboxItem | null; onClose: () => void }) {
  const stitches = (useLiveQuery(() => db.stitches.filter((s) => !s.deleted).toArray(), []) ?? []).sort(byCourseOrder);
  if (!item) return null;
  const addTo = async (id: string) => {
    const s = await db.stitches.get(id);
    if (!s) return;
    if (item.url) s.links = [...s.links, { url: item.url, title: item.title, thumbAssetId: item.thumbAssetId, site: parseLink(item.url).label }];
    else if (item.assetId) s.photoAssetIds = [...s.photoAssetIds, item.assetId];
    else s.howTo = [s.howTo, item.text].filter(Boolean).join('\n\n');
    await save('stitches', s);
    await remove('inbox', item.id);
    onClose();
    toast(`Added to ${s.name}`);
  };
  return (
    <Sheet open onClose={onClose} title="Add to which stitch?" center>
      <div className="chips">
        {stitches.map((s) => <button key={s.id} className="chip" onClick={() => addTo(s.id)}>{s.name}</button>)}
      </div>
    </Sheet>
  );
}
