import { useState } from 'react';
import { joinSync } from '../lib/sync';
import { navigate } from '../router';
import { useInstall, isInstalled } from '../lib/install';
import { Loop } from '../components/ui';

export default function Pair() {
  const params = new URLSearchParams(location.hash.slice(1));
  const j = params.get('j') || '';
  const s = params.get('s') || '';
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [done, setDone] = useState(false);
  const install = useInstall();

  if (!j || !s) {
    return (
      <div className="wrap pair">
        <h1>Add this device</h1>
        <p>On your tablet, open Settings, then "My devices", then "Show the code", and scan it with this phone's camera.</p>
        <button className="btn" onClick={() => navigate('/')}>Open my journal</button>
      </div>
    );
  }

  if (done) {
    return (
      <div className="wrap pair">
        <Loop size={80} />
        <h1>You're in.</h1>
        <p>Your pages are coming across now. New photos and sketches appear on both devices.</p>
        {!isInstalled() && (install.canPrompt
          ? <button className="btn" onClick={install.prompt}>Add to Home screen</button>
          : <p className="muted">Tip: in Chrome's menu, choose "Add to Home screen" so the journal opens like an app.</p>)}
        <div style={{ marginTop: 16 }}><button className="btn ghost" onClick={() => navigate('/', true)}>Open my journal</button></div>
      </div>
    );
  }

  return (
    <div className="wrap pair">
      <div className="script" style={{ fontSize: 64, color: 'var(--brown)', lineHeight: 1 }}>Sabi</div>
      <h1>Open my journal on this device</h1>
      <p>Type the passphrase you chose on your tablet.</p>
      <input className="input" type="password" autoFocus value={pass} onChange={(e) => setPass(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} />
      {msg && <p style={{ color: 'var(--brick)' }}>{msg}</p>}
      <div style={{ marginTop: 18 }}>
        <button className="btn" disabled={!pass || busy} onClick={go}>{busy ? 'Opening…' : 'Open'}</button>
      </div>
    </div>
  );

  async function go() {
    setBusy(true);
    setMsg('');
    const r = await joinSync(j, s, pass);
    setBusy(false);
    if (r === 'ok') { history.replaceState(history.state, '', '/pair'); setDone(true); }
    else setMsg(r === 'wrong' ? 'That passphrase doesn\'t match. Try again.' : r === 'missing' ? 'Your tablet hasn\'t saved anything yet. Try again in a minute.' : 'You\'re offline. Try again when connected.');
  }
}
