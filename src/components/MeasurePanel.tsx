import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getSetting, type MeasurementEntry, type Piece, type SizeChart, type Templates } from '../db';
import { BODY_KEYS, DEFAULT_TEMPLATES, keysFor, labelFor } from '../presets';
import { navigate } from '../router';
import { fmtDate } from '../lib/format';

export function templateKeys(list: Templates['list'], projectType?: string) {
  return list.find((t) => projectType && t.types.includes(projectType))?.keys;
}

export default function MeasurePanel({ piece, update }: { piece: Piece; update: (p: Partial<Piece>) => void }) {
  const p = piece;
  const personId = p.madeFor === 'me' ? 'me' : p.personId;
  const person = useLiveQuery(() => (personId ? db.people.get(personId) : undefined), [personId]);
  const templates = useLiveQuery(() => getSetting<Templates>('templates', { list: DEFAULT_TEMPLATES }), []) ?? { list: DEFAULT_TEMPLATES };
  const chart = useLiveQuery(() => getSetting<SizeChart>('sizechart', { rows: [] }), []) ?? { rows: [] };
  const [editing, setEditing] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const latest = person?.measurementSets?.[0];
  const snap = p.measurementSnapshot;
  const tKeys = templateKeys(templates.list, p.projectType);
  const body = person?.body ?? 'female';
  const age = person?.age ?? 'adult';
  const allowed = keysFor(body, age).map((b) => b.key);
  const keys = (showAll || !tKeys ? allowed : tKeys).filter((k) => allowed.includes(k));

  const useLatest = () => {
    if (!latest) return;
    update({ measurementSnapshot: { fromSetId: latest.id, takenOn: latest.takenOn, unit: latest.unit, entries: latest.entries.map((e) => ({ ...e })) } });
  };

  const setEntry = (key: string, raw: string) => {
    const base = snap ?? { unit: latest?.unit ?? 'in', entries: [] as MeasurementEntry[] };
    const isText = BODY_KEYS.find((b) => b.key === key)?.text;
    const entries = base.entries.filter((e) => e.key !== key);
    if (raw.trim() !== '') {
      entries.push(isText ? { key, label: labelFor(key, body, age), text: raw } : { key, label: labelFor(key, body, age), value: Number(raw) });
    }
    update({ measurementSnapshot: { ...base, fromSetId: undefined, entries } });
  };

  const valueOf = (key: string) => {
    const e = snap?.entries.find((x) => x.key === key);
    return e ? (e.text ?? e.value ?? '') : '';
  };

  const newer = snap && latest && snap.fromSetId !== latest.id && (!snap.takenOn || latest.takenOn > snap.takenOn);
  const shownKeys = editing ? keys : keys.filter((k) => valueOf(k) !== '');
  const unit = snap?.unit ?? latest?.unit ?? 'in';

  return (
    <div className="panel">
      <div className="spread">
        <div>
          <div className="label">Measurements</div>
          {p.madeFor === 'sell' ? (
            <div className="muted" style={{ fontSize: 15 }}>From my size chart</div>
          ) : person ? (
            <button className="textbtn" style={{ padding: 0, minHeight: 32 }} onClick={() => navigate(`/person/${person.id}`)}>
              {person.isMe ? 'My measurements' : `${person.name}'s measurements`}
            </button>
          ) : (
            <div className="muted" style={{ fontSize: 15 }}>Choose who it's for to use their measurements</div>
          )}
        </div>
        {(snap || editing) && (
          <button className="chip" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit for this piece'}</button>
        )}
      </div>

      {p.madeFor === 'sell' && (
        <div className="chips" style={{ marginTop: 12 }}>
          {chart.rows.map((r) => (
            <button key={r.size} className={`chip ${p.sizeLabel === r.size ? 'on' : ''}`}
              onClick={() => update({ sizeLabel: r.size, measurementSnapshot: { unit: 'in', entries: r.entries.map((e) => ({ ...e })) } })}>
              {r.size}
            </button>
          ))}
        </div>
      )}

      {newer && (
        <div className="note-banner">
          Measurements updated on {fmtDate(latest!.takenOn)}. Use the new ones?
          <button className="chip on" onClick={useLatest}>Use new</button>
        </div>
      )}

      {!snap && !editing && p.madeFor !== 'sell' && (
        <div className="row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
          {latest ? (
            <button className="btn small" onClick={useLatest}>Use {person?.isMe ? 'my' : `${person?.name}'s`} measurements</button>
          ) : person ? (
            <button className="btn small ghost" onClick={() => navigate(`/person/${person.id}${p.projectType ? `?for=${encodeURIComponent(p.projectType)}` : ''}`)}>Measure {person.isMe ? 'me' : person.name}{p.projectType ? ` for this ${p.projectType.toLowerCase()}` : ''}</button>
          ) : null}
          <button className="chip" onClick={() => setEditing(true)}>Write them just for this piece</button>
        </div>
      )}

      {(snap || editing) && (
        <>
          {snap?.takenOn && !editing && <div className="muted" style={{ fontSize: 14, marginTop: 6 }}>Taken {fmtDate(snap.takenOn)}</div>}
          <div className="measure-grid">
            {shownKeys.map((k) => (
              <label key={k} className="measure-cell">
                <span>{labelFor(k, body, age)}</span>
                {editing ? (
                  <input className="input" inputMode={BODY_KEYS.find((b) => b.key === k)?.text ? 'text' : 'decimal'} defaultValue={String(valueOf(k))}
                    onBlur={(e) => setEntry(k, e.target.value)} />
                ) : (
                  <strong>{valueOf(k)}{BODY_KEYS.find((b) => b.key === k)?.text ? '' : unit === 'in' ? '"' : ' cm'}</strong>
                )}
              </label>
            ))}
            {!editing && shownKeys.length === 0 && <span className="muted">No numbers yet.</span>}
          </div>
          {tKeys && (
            <button className="textbtn" onClick={() => setShowAll(!showAll)}>{showAll ? `Show ${p.projectType} only` : 'Show all measurements'}</button>
          )}
        </>
      )}
    </div>
  );
}
