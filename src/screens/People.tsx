import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, nowIso, save, uid, type Person } from '../db';
import { navigate, vt } from '../router';
import { fmtDate } from '../lib/format';
import { Sheet } from '../components/ui';
import { IconPlus, IconSearch } from '../components/Icons';

export default function People() {
  const people = useLiveQuery(() => db.people.filter((p) => !p.deleted).toArray(), []) ?? [];
  const pieces = useLiveQuery(() => db.pieces.filter((p) => !p.deleted).toArray(), []) ?? [];
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const me = people.find((p) => p.isMe);
  const others = people.filter((p) => !p.isMe && p.name.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="wrap">
      <header className="screen-head">
        <h1>People</h1>
        <button className="btn small" onClick={() => setAdding(true)}><IconPlus size={18} /> Add</button>
      </header>
      {me && <div style={{ marginTop: 22 }}><PersonCard p={me} pieces={pieces.filter((x) => x.madeFor === 'me').length} /></div>}

      <div className="section">
        <div className="section-head">
          <h2>Others</h2>
          {people.length > 9 && (
            <label className="search" style={{ maxWidth: 280 }}>
              <IconSearch size={20} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find someone" />
            </label>
          )}
        </div>
        {others.length === 0 ? (
          <p className="muted">{q ? 'No one by that name.' : 'No one yet.'}</p>
        ) : (
          <div className="people-grid">
            {others.map((p) => <PersonCard key={p.id} p={p} pieces={pieces.filter((x) => x.personId === p.id).length} />)}
          </div>
        )}
      </div>
      <AddPersonSheet open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

function PersonCard({ p, pieces }: { p: Person; pieces: number }) {
  const latest = p.measurementSets[0];
  const filled = latest?.entries.filter((e) => e.value !== undefined || e.text).length ?? 0;
  return (
    <button className={`person-card card ${p.isMe ? 'me' : ''}`} onClick={() => navigate(`/person/${p.id}`)}>
      <div className="avatar" style={vt(`avatar-${p.id}`)}>{p.isMe ? <span className="script" style={{ fontSize: 30 }}>S</span> : p.name.slice(0, 1).toUpperCase()}</div>
      <div style={{ minWidth: 0, flex: 1, textAlign: 'left' }}>
        <div className="serif person-name" style={vt(`pname-${p.id}`)}>{p.isMe ? 'My measurements' : p.name}</div>
        <div className="muted" style={{ fontSize: 14.5 }}>
          {latest ? `${filled} measurements · ${fmtDate(latest.takenOn)}` : 'No measurements yet'}
        </div>
      </div>
    </button>
  );
}

export function AddPersonSheet({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded?: (id: string) => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [body, setBody] = useState<'female' | 'male'>('female');
  const [age, setAge] = useState<'adult' | 'toddler' | 'infant'>('adult');
  const add = async () => {
    if (!name.trim()) return;
    const p: Person = { id: uid(), name: name.trim(), body, age, phone: phone.trim() || undefined, note: note.trim() || undefined, isMe: 0, measurementSets: [], createdAt: nowIso(), updatedAt: '' };
    await save('people', p);
    setName(''); setPhone(''); setNote('');
    onClose();
    if (onAdded) onAdded(p.id); else navigate(`/person/${p.id}`);
  };
  return (
    <Sheet open={open} onClose={onClose} title="Add someone" center>
      <div className="field"><span className="label">Name</span><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="seg" style={{ marginTop: 14 }} role="group" aria-label="Figure">
        <button className={body === 'female' ? 'on' : ''} onClick={() => setBody('female')}>{age === 'adult' ? 'Female' : 'Girl'}</button>
        <button className={body === 'male' ? 'on' : ''} onClick={() => setBody('male')}>{age === 'adult' ? 'Male' : 'Boy'}</button>
      </div>
      <div className="seg" style={{ marginTop: 10, marginLeft: 8 }} role="group" aria-label="Age">
        {(['adult', 'toddler', 'infant'] as const).map((a) => (
          <button key={a} className={age === a ? 'on' : ''} onClick={() => setAge(a)}>{a === 'adult' ? 'Adult' : a === 'toddler' ? 'Toddler' : 'Infant'}</button>
        ))}
      </div>
      <div className="field" style={{ marginTop: 14 }}><span className="label">Phone / WhatsApp (optional)</span><input className="input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+237…" /></div>
      <div className="field" style={{ marginTop: 14 }}><span className="label">Note (optional)</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Likes a loose fit" /></div>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 22 }}>
        <button className="btn" disabled={!name.trim()} onClick={add}>Save</button>
      </div>
    </Sheet>
  );
}
