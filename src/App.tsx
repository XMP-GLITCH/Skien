import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { navigate, usePath } from './router';
import { TabCalc, TabHook, TabSpool, TabTape, TabTray, TabYarn } from './components/TabIcons';
import { ConfirmHost, ToastHost } from './components/ui';
import Home from './screens/Home';
import PiecePage from './screens/PiecePage';
import People from './screens/People';
import PersonPage from './screens/PersonPage';
import Stitches from './screens/Stitches';
import StitchPage from './screens/StitchPage';
import Inbox from './screens/Inbox';
import SettingsSheet from './screens/Settings';
import Pair from './screens/Pair';
import Tools from './screens/Tools';
import { startSync } from './lib/sync';

const NAV = [
  { to: '/', label: 'Journal', Icon: TabYarn, match: (p: string) => p === '/' || p.startsWith('/piece') },
  { to: '/people', label: 'People', Icon: TabTape, match: (p: string) => p.startsWith('/people') || p.startsWith('/person') },
  { to: '/stitches', label: 'Stitches', Icon: TabHook, match: (p: string) => p.startsWith('/stitch') },
  { to: '/tools', label: 'Tools', Icon: TabCalc, match: (p: string) => p.startsWith('/tools') },
  { to: '/inbox', label: 'Inbox', Icon: TabTray, match: (p: string) => p.startsWith('/inbox') },
];

export default function App() {
  const path = usePath();
  const [settings, setSettings] = useState(false);
  const inboxCount = useLiveQuery(() => db.inbox.filter((i) => !i.deleted).count(), []) ?? 0;

  useEffect(() => { startSync(); }, []);
  // When the app is idle, quietly get the 3D body and measuring screen ready, so they open instantly.
  useEffect(() => {
    const warm = async () => {
      try {
        const [{ prefetchFigure, figureName }] = await Promise.all([import('./components/Human3D'), import('./components/MeasureMode')]);
        const me = await db.people.filter((x) => !!x.isMe).first();
        await prefetchFigure(figureName(me?.body ?? 'female', me?.age ?? 'adult', me?.build ?? 'average'));
      } catch { /* offline or unsupported: it will load when opened */ }
    };
    const w = window as any;
    const id = w.requestIdleCallback ? w.requestIdleCallback(warm, { timeout: 4000 }) : setTimeout(warm, 2500);
    return () => (w.cancelIdleCallback ? w.cancelIdleCallback(id) : clearTimeout(id));
  }, []);
  useEffect(() => { const f = () => setSettings(true); window.addEventListener('open-settings', f); return () => window.removeEventListener('open-settings', f); }, []);

  const nav = NAV.map(({ to, label, Icon, match }) => (
    <button key={to} className={`navbtn ${match(path) ? 'active' : ''}`} onClick={() => navigate(to, false, 'tab')} aria-label={label} aria-current={match(path) ? 'page' : undefined}>
      <Icon size={28} />
      <span className="navlabel">{label}</span>
      {to === '/inbox' && inboxCount > 0 && <span className="badge">{inboxCount}</span>}
    </button>
  ));

  // One ink pill that glides (with a little overshoot) to whichever tab is open.
  const barRef = useRef<HTMLElement>(null);
  const railRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      for (const el of [barRef.current, railRef.current]) {
        const a = el?.querySelector<HTMLElement>('.navbtn.active');
        if (!el) continue;
        if (!a) { el.style.setProperty('--pill-o', '0'); continue; }
        el.style.setProperty('--pill-o', '1');
        el.style.setProperty('--pill-x', `${a.offsetLeft}px`);
        el.style.setProperty('--pill-y', `${a.offsetTop}px`);
        el.style.setProperty('--pill-w', `${a.offsetWidth}px`);
        el.style.setProperty('--pill-h', `${a.offsetHeight}px`);
      }
    };
    place();
    // labels change width as they open; follow them until they settle
    const t1 = setTimeout(place, 180), t2 = setTimeout(place, 420);
    window.addEventListener('resize', place);
    return () => { clearTimeout(t1); clearTimeout(t2); window.removeEventListener('resize', place); };
  }, [path, inboxCount]);

  let screen;
  const seg = path.split('/').filter(Boolean);
  if (seg[0] === 'piece' && seg[1]) screen = <PiecePage key={seg[1]} id={seg[1]} />;
  else if (seg[0] === 'people') screen = <People />;
  else if (seg[0] === 'person' && seg[1]) screen = <PersonPage key={seg[1]} id={seg[1]} />;
  else if (seg[0] === 'stitches') screen = <Stitches />;
  else if (seg[0] === 'stitch' && seg[1]) screen = <StitchPage key={seg[1]} id={seg[1]} />;
  else if (seg[0] === 'inbox') screen = <Inbox />;
  else if (seg[0] === 'tools') screen = <Tools key={location.search} />;
  else if (seg[0] === 'pair') screen = <Pair />;
  else screen = <Home />;

  return (
    <div className={`shell ${/^\/(piece|person|stitch)\//.test(path) ? 'detail' : ''}`}>
      <nav className="rail" ref={railRef}>
        <span className="pill-ink" aria-hidden="true" />
        <div className="mark">Skein</div>
        {nav}
        <div className="spacer" />
        <button className="navbtn" onClick={() => setSettings(true)} aria-label="Settings"><TabSpool size={28} /><span className="navlabel">More</span></button>
      </nav>
      <main className="main"><div className="page-in" key={path}>{screen}</div></main>
      <nav className="bottombar" ref={barRef}>
        <span className="pill-ink" aria-hidden="true" />
        {nav}
        <button className="navbtn" onClick={() => setSettings(true)} aria-label="More"><TabSpool size={28} /><span className="navlabel">More</span></button>
      </nav>
      <SettingsSheet open={settings} onClose={() => setSettings(false)} />
      <ToastHost />
      <ConfirmHost />
    </div>
  );
}
