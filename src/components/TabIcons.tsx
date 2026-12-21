import { useId } from 'react';
/** Small dimensional objects for the tab bar: a yarn ball, a tape measure, a hook,
 *  a calculator, an inbox tray and a spool. Shaded like real things, kept tiny. */
type P = { size?: number };

export function TabYarn({ size = 28 }: P) {
  const u = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden="true">
      <defs>
        <radialGradient id={`ty${u}`} cx="35%" cy="30%" r="72%"><stop offset="0" stopColor="#F6C3A6" /><stop offset="1" stopColor="#B9472F" /></radialGradient>
        <clipPath id={`tyc${u}`}><circle cx="15" cy="15" r="11" /></clipPath>
      </defs>
      <circle cx="15" cy="15" r="11" fill={`url(#ty${u})`} />
      <g clipPath={`url(#tyc${u})`} fill="none" stroke="#fff" strokeOpacity=".42" strokeWidth="1.1">
        <path d="M3 11c7 3 15 2 24-5M3 15c8 3 16 1 24-6M4 20c8 2 15 -1 22-8" />
        <path d="M17 4c3 6 3 14 -1 23" strokeOpacity=".25" />
      </g>
    </svg>
  );
}

export function TabTape({ size = 28 }: P) {
  const u = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden="true">
      <defs><linearGradient id={`tt${u}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F4DE97" /><stop offset="1" stopColor="#C99A2E" /></linearGradient></defs>
      <path d="M13 23.5h14v-4.5H16" fill="#F2D98C" stroke="#C99A2E" strokeWidth="1" />
      <path d="M19.5 19v2.2M22.5 19v2.2M25.5 19v1.5" stroke="#7d5a14" strokeWidth="1" />
      <circle cx="13" cy="15" r="9.5" fill={`url(#tt${u})`} />
      <circle cx="13" cy="15" r="3.2" fill="#7d5a14" opacity=".5" />
      <circle cx="10.5" cy="11.5" r="2.4" fill="#fff" opacity=".35" />
    </svg>
  );
}

export function TabHook({ size = 28 }: P) {
  const u = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden="true">
      <defs><linearGradient id={`th${u}`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#8FA4BA" /><stop offset=".45" stopColor="#E9F0F6" /><stop offset="1" stopColor="#62798F" /></linearGradient></defs>
      <rect x="13" y="3.5" width="4.4" height="23.5" rx="2.2" fill={`url(#th${u})`} />
      <path d="M17.4 7.2c2.6-.4 3 2.6.5 3.4" stroke="#62798F" strokeWidth="2" fill="none" strokeLinecap="round" />
      <rect x="11.8" y="15" width="6.8" height="7.5" rx="2.2" fill="#7A93AC" />
      <rect x="12.6" y="15.6" width="1.6" height="6.2" rx=".8" fill="#fff" opacity=".35" />
    </svg>
  );
}

export function TabCalc({ size = 28 }: P) {
  const u = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden="true">
      <defs><linearGradient id={`tc${u}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#BCC9A0" /><stop offset="1" stopColor="#6F7F45" /></linearGradient></defs>
      <rect x="6" y="4" width="18" height="22" rx="5" fill={`url(#tc${u})`} />
      <rect x="9" y="7" width="12" height="5" rx="1.5" fill="#F3EEE6" opacity=".92" />
      {[11, 15, 19].map((x) => [16.5, 21].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.35" fill="#F3EEE6" />))}
    </svg>
  );
}

export function TabTray({ size = 28 }: P) {
  const u = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden="true">
      <defs><linearGradient id={`tr${u}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#C9A2AC" /><stop offset="1" stopColor="#6D3B47" /></linearGradient></defs>
      <path d="M4 16l3.5-9h15L26 16v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z" fill={`url(#tr${u})`} />
      <path d="M4 16h6.5l1.7 2.8h5.6l1.7-2.8H26" fill="none" stroke="#F3EEE6" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M9 9.5h12" stroke="#fff" strokeOpacity=".35" strokeWidth="1.2" />
    </svg>
  );
}

export function TabSpool({ size = 28 }: P) {
  const u = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden="true">
      <defs><linearGradient id={`ts${u}`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#B08463" /><stop offset=".5" stopColor="#E3C7A6" /><stop offset="1" stopColor="#8A6146" /></linearGradient></defs>
      <rect x="6" y="4" width="18" height="4" rx="2" fill={`url(#ts${u})`} />
      <rect x="6" y="22" width="18" height="4" rx="2" fill={`url(#ts${u})`} />
      <rect x="9" y="8" width="12" height="14" rx="1.5" fill="#E8B84A" />
      <path d="M9 11h12M9 14h12M9 17h12M9 20h12" stroke="#B8892A" strokeWidth=".9" />
    </svg>
  );
}
