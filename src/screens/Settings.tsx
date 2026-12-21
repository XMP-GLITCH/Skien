import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import QRCode from 'qrcode';
import { db, DEFAULT_PREFS, getSetting, setSetting, type MeasurementEntry, type Prefs, type SizeChart, type Templates } from '../db';
import { BODY_KEYS, DEFAULT_TEMPLATES, bodyLabel } from '../presets';
import { getPairing, joinSync, runSync, setupSync, turnOffSync } from '../lib/sync';
import { useSyncState } from '../lib/syncState';
import { exportAll, importAll } from '../lib/exporter';
import { ago } from '../lib/format';
import { Sheet, ask, toast } from '../components/ui';
import { IconCloud, IconPhone } from '../components/Icons';

type Tab = 'sync' | 'prefs' | 'templates' | 'sizes' | 'about';

export default function SettingsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('sync');
  return (
    <Sheet open={open} onClose={onClose} title="Settings" wide>
      <div className="chips" style={{ marginBottom: 20 }}>
        {([['sync', 'My devices'], ['prefs', 'Preferences'], ['templates', 'Measurement sets'], ['sizes', 'My size chart'], ['about', 'About']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'sync' && <SyncSection />}
      {tab === 'prefs' && <PrefsSection />}
      {tab === 'templates' && <TemplatesSection />}
      {tab === 'sizes' && <SizesSection />}
      {tab === 'about' && <AboutSection />}
    </Sheet>
  );
}

function SyncSection() {
  const s = useSyncState();
  const [pair, setPair] = useState<{ journalId: string; salt: string } | null>(null);
  const [qr, setQr] = useState<string>('');
  const [showQr, setShowQr] = useState(false);
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [busy, setBusy] = useState(false);
  const [joining, setJoining] = useState(false);
  const [code, setCode] = useState('');
  const [jp, setJp] = useState('');
  const lastSync = useLiveQuery(() => db.meta.get('lastSync'), [])?.value as string | undefined;

  useEffect(() => { void getPairing().then(setPair); }, [s.enabled]);
  useEffect(() => {
    if (!pair) return;
    const url = `${location.origin}/pair#j=${pair.journalId}&s=${pair.salt}`;
    void QRCode.toDataURL(url, { margin: 1, width: 560, color: { dark: '#2C1810', light: '#F5EDE0' } }).then(setQr);
  }, [pair]);

  if (s.enabled && pair) {
    return (
      <div>
        <div className="sync-status">
          <IconCloud size={28} />
          <div>
            <strong>{s.state === 'saving' ? 'Saving…' : s.state === 'offline' ? 'Will save when you\'re online' : s.state === 'error' ? 'Couldn\'t save right now. I\'ll try again soon.' : 'All saved'}</strong>
            <div className="muted" style={{ fontSize: 14.5 }}>Your journal is kept safe and private on your devices{lastSync ? `. Last saved ${ago(lastSync)}` : ''}.</div>
          </div>
          <button className="btn small soft" style={{ marginLeft: 'auto' }} onClick={() => runSync()}>Save now</button>
        </div>

        <h3 style={{ marginTop: 24 }}><IconPhone size={20} style={{ verticalAlign: -3 }} /> Add my phone</h3>
        {!showQr ? (
          <>
            <p className="muted">Show a code here, scan it with your phone's camera, then type your passphrase on the phone.</p>
            <button className="btn" onClick={() => setShowQr(true)}>Show the code</button>
          </>
        ) : (
          <div className="qr-box">
            {qr && <img src={qr} alt="Pairing code" />}
            <ol>
              <li>Open your phone's camera and point it at this code.</li>
              <li>Tap the link that appears.</li>
              <li>Type your journal passphrase.</li>
            </ol>
            <details>
              <summary className="muted">Camera not working? Type this code instead</summary>
              <code className="pair-code">{pair.journalId}.{pair.salt}</code>
            </details>
          </div>
        )}

        <div style={{ marginTop: 28 }}>
          <button className="textbtn" style={{ color: 'var(--brick)' }} onClick={async () => {
            if (await ask('Stop saving this device\'s journal to your other devices? Nothing is deleted.', 'Stop', true)) await turnOffSync();
          }}>Stop syncing on this device</button>
        </div>
      </div>
    );
  }

  if (joining) {
    const [j, sl] = code.trim().split('.');
    return (
      <div>
        <h3>Join my journal from another device</h3>
        <div className="field" style={{ marginTop: 12 }}><span className="label">Code from your other device</span><input className="input" value={code} onChange={(e) => setCode(e.target.value)} /></div>
        <div className="field" style={{ marginTop: 12 }}><span className="label">Journal passphrase</span><input className="input" type="password" value={jp} onChange={(e) => setJp(e.target.value)} /></div>
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 18 }}>
          <button className="textbtn" onClick={() => setJoining(false)}>Back</button>
          <button className="btn" disabled={busy || !j || !sl || !jp} onClick={async () => {
            setBusy(true);
            const r = await joinSync(j, sl, jp);
            setBusy(false);
            if (r === 'ok') toast('Joined. Your pages are coming across.');
            else toast(r === 'wrong' ? 'That passphrase doesn\'t match.' : r === 'missing' ? 'That code wasn\'t found.' : 'You\'re offline. Try again when connected.');
          }}>{busy ? 'Joining…' : 'Join'}</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="sync-status"><IconCloud size={28} /><div>
        <strong>Keep your journal on your tablet and your phone</strong>
        <div className="muted" style={{ fontSize: 14.5 }}>Everything is locked with a passphrase only you know, before it leaves this device. It also keeps your journal safe if a device is lost.</div>
      </div></div>
      <div className="field" style={{ marginTop: 18 }}><span className="label">Choose a passphrase</span><input className="input" type="password" value={p1} onChange={(e) => setP1(e.target.value)} placeholder="At least 8 characters" /></div>
      <div className="field" style={{ marginTop: 12 }}><span className="label">Type it again</span><input className="input" type="password" value={p2} onChange={(e) => setP2(e.target.value)} /></div>
      <p className="muted" style={{ fontSize: 14.5 }}>Write it down somewhere safe. Without it, your phone can't open your journal, and no one can recover it for you.</p>
      <div className="row" style={{ justifyContent: 'space-between', marginTop: 8, flexWrap: 'wrap' }}>
        <button className="textbtn" onClick={() => setJoining(true)}>I already use it on another device</button>
        <button className="btn" disabled={busy || p1.length < 8 || p1 !== p2} onClick={async () => {
          setBusy(true);
          try { await setupSync(p1); toast('Done. Your journal is safe.'); } catch { toast('Couldn\'t set that up right now.'); }
          setBusy(false);
        }}>{busy ? 'Setting up…' : 'Turn on'}</button>
      </div>
    </div>
  );
}

function PrefsSection() {
  const prefs = useLiveQuery(() => getSetting<Prefs>('prefs', DEFAULT_PREFS), []) ?? DEFAULT_PREFS;
  const set = (patch: Partial<Prefs>) => setSetting('prefs', { ...prefs, ...patch });
  return (
    <div className="settings-list">
      <div>
        <div className="label">Measurements in</div>
        <div className="chips" style={{ marginTop: 8 }}>
          <button className={`chip ${prefs.units === 'cm' ? 'on' : ''}`} onClick={() => set({ units: 'cm' })}>Centimetres</button>
          <button className={`chip ${prefs.units === 'in' ? 'on' : ''}`} onClick={() => set({ units: 'in' })}>Inches</button>
        </div>
      </div>
      <div>
        <div className="label">My monthly goal counts</div>
        <div className="chips" style={{ marginTop: 8 }}>
          <button className={`chip ${prefs.goalCounts === 'me_gift' ? 'on' : ''}`} onClick={() => set({ goalCounts: 'me_gift' })}>Pieces for me and gifts</button>
          <button className={`chip ${prefs.goalCounts === 'me' ? 'on' : ''}`} onClick={() => set({ goalCounts: 'me' })}>Only pieces for me</button>
        </div>
      </div>
      <div>
        <div className="label">A copy of everything</div>
        <p className="muted" style={{ margin: '6px 0 10px' }}>Download all your pages and photos as one file, to keep somewhere safe.</p>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn soft" onClick={() => { void exportAll(); }}>Download my journal</button>
          <label className="btn soft">
            Bring in my journal
            <input type="file" accept=".zip,application/zip" hidden onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                const r = await importAll(f);
                toast(`Brought in ${r.pieces} piece${r.pieces === 1 ? '' : 's'} and ${r.photos} photo${r.photos === 1 ? '' : 's'}`);
              } catch {
                toast('That file isn\u2019t a journal download');
              }
            }} />
          </label>
        </div>
        <p className="muted" style={{ margin: '8px 0 0', fontSize: 13 }}>Moving to a new phone or a new address? Download here, then bring the file in there.</p>
      </div>
    </div>
  );
}

function TemplatesSection() {
  const t = useLiveQuery(() => getSetting<Templates>('templates', { list: DEFAULT_TEMPLATES }), []) ?? { list: DEFAULT_TEMPLATES };
  const toggle = (id: string, key: string) =>
    setSetting('templates', { list: t.list.map((x) => (x.id !== id ? x : { ...x, keys: x.keys.includes(key) ? x.keys.filter((k) => k !== key) : [...x.keys, key] })) });
  return (
    <div>
      <p className="muted" style={{ marginTop: 0 }}>When a piece is one of these types, only these measurements show first.</p>
      {t.list.map((x) => (
        <div key={x.id} className="panel" style={{ marginBottom: 12 }}>
          <div className="serif" style={{ fontSize: 19, marginBottom: 8 }}>{x.name}</div>
          <div className="chips">
            {BODY_KEYS.map((b) => (
              <button key={b.key} className={`chip ${x.keys.includes(b.key) ? 'on' : ''}`} style={{ minHeight: 36 }} onClick={() => toggle(x.id, b.key)}>{b.label}</button>
            ))}
          </div>
        </div>
      ))}
      <button className="textbtn" onClick={async () => { if (await ask('Put the measurement sets back to how they started?', 'Reset')) setSetting('templates', { list: DEFAULT_TEMPLATES }); }}>Reset to the original sets</button>
    </div>
  );
}

const CHART_KEYS = ['bust', 'underbust', 'waist', 'highhip', 'hips', 'shoulder', 'upperarm', 'armlength', 'torso', 'thigh', 'waistknee', 'waistankle', 'head'];

function SizesSection() {
  const chart = useLiveQuery(() => getSetting<SizeChart>('sizechart', { rows: [] }), []) ?? { rows: [] };
  const [size, setSize] = useState<string>('M');
  const [newSize, setNewSize] = useState('');
  const row = chart.rows.find((r) => r.size === size) ?? chart.rows[0];
  const setVal = (key: string, raw: string) => {
    if (!row) return;
    const entries: MeasurementEntry[] = row.entries.filter((e) => e.key !== key);
    if (raw.trim()) entries.push({ key, label: bodyLabel(key), value: Number(raw.replace(',', '.')) });
    setSetting('sizechart', { rows: chart.rows.map((r) => (r.size === row.size ? { ...r, entries } : r)) });
  };
  return (
    <div>
      <p className="muted" style={{ marginTop: 0 }}>Fill in your sizes once, in inches. Pieces made to sell can then pick a size in one tap.</p>
      <div className="chips">
        {chart.rows.map((r) => <button key={r.size} className={`chip ${row?.size === r.size ? 'on' : ''}`} onClick={() => setSize(r.size)}>{r.size}</button>)}
        <input className="input" style={{ width: 120, minHeight: 42, padding: '8px 12px' }} placeholder="+ Size" value={newSize} onChange={(e) => setNewSize(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && newSize.trim() && !chart.rows.some((r) => r.size === newSize.trim())) {
              setSetting('sizechart', { rows: [...chart.rows, { size: newSize.trim(), entries: [] }] });
              setSize(newSize.trim()); setNewSize('');
            }
          }} />
      </div>
      {row && (
        <div className="measure-grid" style={{ marginTop: 16 }} key={row.size}>
          {CHART_KEYS.map((k) => (
            <label key={k} className="measure-cell">
              <span>{bodyLabel(k)}</span>
              <input className="input" inputMode="decimal" defaultValue={row.entries.find((e) => e.key === k)?.value ?? ''} onBlur={(e) => setVal(k, e.target.value)} />
            </label>
          ))}
        </div>
      )}
      {row && chart.rows.length > 1 && (
        <button className="textbtn" style={{ color: 'var(--brick)', marginTop: 12 }} onClick={async () => {
          if (await ask(`Remove size ${row.size}?`, 'Remove', true)) { setSetting('sizechart', { rows: chart.rows.filter((r) => r.size !== row.size) }); setSize(chart.rows[0].size); }
        }}>Remove size {row.size}</button>
      )}
    </div>
  );
}

function AboutSection() {
  return (
    <div style={{ textAlign: 'center', padding: '10px 0 6px' }}>
      <div className="script" style={{ fontSize: 56, color: 'var(--brown)', lineHeight: 1 }}>Sabi</div>
      <div className="label" style={{ marginTop: 4 }}>Crochet journal</div>
      <p className="serif" style={{ fontSize: 20, marginTop: 22 }}>Made with love by Neville, for Sabi.</p>
    </div>
  );
}
