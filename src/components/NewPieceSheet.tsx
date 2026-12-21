import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, newPiece, nowIso, save, today, uid, type Person } from '../db';
import { MADE_FOR, type MadeFor } from '../presets';
import { navigate } from '../router';
import { Sheet } from './ui';

export default function NewPieceSheet({ open, onClose, preset, startMaking, personId: presetPerson }: {
  open: boolean; onClose: () => void; preset?: MadeFor; startMaking?: boolean; personId?: string;
}) {
  const [title, setTitle] = useState('');
  const [madeFor, setMadeFor] = useState<MadeFor>(preset ?? 'me');
  const [personId, setPersonId] = useState<string | undefined>(presetPerson);
  const [newName, setNewName] = useState('');
  const people = useLiveQuery(() => db.people.filter((p) => !p.deleted && !p.isMe).toArray(), []) ?? [];

  useEffect(() => {
    if (open) { setTitle(''); setMadeFor(preset ?? (presetPerson ? 'client' : 'me')); setPersonId(presetPerson); setNewName(''); }
  }, [open, preset, presetPerson]);

  const needsPerson = madeFor === 'client' || madeFor === 'gift';

  const start = async () => {
    let pid = needsPerson ? personId : madeFor === 'me' ? 'me' : undefined;
    if (needsPerson && !pid && newName.trim()) {
      const p: Person = { id: uid(), name: newName.trim(), isMe: 0, measurementSets: [], createdAt: nowIso(), updatedAt: '' };
      await save('people', p);
      pid = p.id;
    }
    const piece = newPiece(madeFor, title, pid);
    if (startMaking) { piece.status = 'making'; piece.startedOn = today(); }
    await save('pieces', piece);
    onClose();
    navigate(`/piece/${piece.id}`);
  };

  return (
    <Sheet open={open} onClose={onClose} title="New piece" center>
      <div className="field" style={{ marginBottom: 20 }}>
        <span className="label">What are you making?</span>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Untitled piece"
          onKeyDown={(e) => e.key === 'Enter' && start()} />
      </div>
      <span className="label">Made for</span>
      <div className="madefor-grid">
        {MADE_FOR.map((m) => (
          <button key={m.id} className={`madefor ${madeFor === m.id ? 'on' : ''}`} onClick={() => setMadeFor(m.id)}>
            <strong>{m.label}</strong><span>{m.hint}</span>
          </button>
        ))}
      </div>
      {needsPerson && (
        <div style={{ marginTop: 18 }}>
          <span className="label">Who is it for?</span>
          <div className="chips" style={{ marginTop: 10 }}>
            {people.map((p) => (
              <button key={p.id} className={`chip ${personId === p.id ? 'on' : ''}`} onClick={() => { setPersonId(personId === p.id ? undefined : p.id); setNewName(''); }}>{p.name}</button>
            ))}
            <input className="input" style={{ width: 210, minHeight: 42, padding: '8px 12px' }} placeholder="+ New person's name"
              value={newName} onChange={(e) => { setNewName(e.target.value); setPersonId(undefined); }} />
          </div>
          <p className="muted" style={{ fontSize: 14, margin: '8px 0 0' }}>You can add measurements later, or skip this.</p>
        </div>
      )}
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 26 }}>
        <button className="btn" onClick={start}>Start</button>
      </div>
    </Sheet>
  );
}
