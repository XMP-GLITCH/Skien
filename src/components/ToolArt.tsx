import { useId } from 'react';

/** Small dimensional pictures, one per calculator, so she can see what each one is for. */
const useU = () => useId().replace(/[^a-zA-Z0-9_-]/g, '');

export function ArtStitches() {
  const u = useU();
  return (
    <svg viewBox="0 0 160 120" aria-hidden="true">
      <defs><linearGradient id={`s${u}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#A9B97C" /><stop offset="1" stopColor="#6F7F45" /></linearGradient></defs>
      <rect x="30" y="36" width="100" height="70" rx="8" fill={`url(#s${u})`} />
      {Array.from({ length: 5 }, (_, r) => Array.from({ length: 8 }, (_, c) => (
        <path key={`${r}${c}`} d={`M${38 + c * 12} ${44 + r * 12}l4 7 4-7`} fill="none" stroke="#EEF2DF" strokeOpacity=".8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      )))}
      <rect x="24" y="14" width="112" height="14" rx="3" fill="#F2D98C" stroke="#C99A2E" />
      {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${30 + i * 9} 14v${i % 2 ? 4 : 7}`} stroke="#7d5a14" strokeWidth="1" />)}
    </svg>
  );
}

export function ArtFit() {
  const u = useU();
  return (
    <svg viewBox="0 0 160 120" aria-hidden="true">
      <defs><linearGradient id={`f${u}`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#6E4330" /><stop offset=".5" stopColor="#9A6446" /><stop offset="1" stopColor="#5E3826" /></linearGradient></defs>
      <path d="M62 8c0 10-2 14-8 17-10 4-18 6-20 14-2 10 2 22 6 30 3 8 4 16 2 26-2 8-2 16-2 25h80c0-9 0-17-2-25-2-10-1-18 2-26 4-8 8-20 6-30-2-8-10-10-20-14-6-3-8-7-8-17z" fill={`url(#f${u})`} />
      <ellipse cx="80" cy="52" rx="44" ry="8" fill="none" stroke="#1F1612" strokeWidth="1.6" strokeDasharray="4 4" />
      <path d="M38 52c8 6 76 6 84 0" fill="none" stroke="#E8B84A" strokeWidth="4" strokeLinecap="round" />
      <path d="M126 46l8-4M126 58l8 4" stroke="#1F1612" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function ArtEvenly() {
  return (
    <svg viewBox="0 0 160 120" aria-hidden="true">
      <rect x="14" y="52" width="132" height="22" rx="11" fill="#E9DFD1" />
      {Array.from({ length: 12 }, (_, i) => {
        const inc = i % 3 === 2;
        return (
          <g key={i}>
            <circle cx={22 + i * 10.5} cy="63" r="4.2" fill={inc ? '#C8553D' : '#8A9A5B'} />
            {inc && <path d={`M${22 + i * 10.5} 34v10M${17 + i * 10.5} 39h10`} stroke="#C8553D" strokeWidth="2.4" strokeLinecap="round" />}
          </g>
        );
      })}
      <path d="M22 88h126" stroke="#1F1612" strokeOpacity=".25" strokeWidth="1.2" strokeDasharray="2 4" />
    </svg>
  );
}

export function ArtCircle() {
  return (
    <svg viewBox="0 0 160 120" aria-hidden="true">
      {[44, 34, 24, 14].map((r, k) => (
        <g key={r}>
          <circle cx="80" cy="60" r={r} fill={['#F0D58C', '#E3B448', '#D7A231', '#C48C1F'][k]} />
          {Array.from({ length: 6 * (4 - k) }, (_, i) => {
            const a = (i / (6 * (4 - k))) * Math.PI * 2;
            return <circle key={i} cx={80 + Math.cos(a) * (r - 5)} cy={60 + Math.sin(a) * (r - 5)} r="1.6" fill="#fff" opacity=".7" />;
          })}
        </g>
      ))}
      <circle cx="80" cy="60" r="3" fill="#7d5a14" />
    </svg>
  );
}

export function ArtYarn() {
  const u = useU();
  return (
    <svg viewBox="0 0 160 120" aria-hidden="true">
      <defs>
        <radialGradient id={`y${u}`} cx="35%" cy="30%" r="70%"><stop offset="0" stopColor="#B9CBE0" /><stop offset="1" stopColor="#4F6C8A" /></radialGradient>
        <linearGradient id={`p${u}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F7F3EC" /><stop offset="1" stopColor="#D9CEBF" /></linearGradient>
      </defs>
      <rect x="40" y="88" width="80" height="20" rx="6" fill={`url(#p${u})`} />
      <rect x="60" y="94" width="40" height="9" rx="2" fill="#1F1612" />
      <text x="80" y="101.5" textAnchor="middle" fontSize="7" fill="#E8B84A" fontFamily="Instrument Sans, sans-serif">50 g</text>
      <ellipse cx="80" cy="86" rx="38" ry="4" fill="#CFC3B3" />
      <circle cx="80" cy="56" r="28" fill={`url(#y${u})`} />
      <path d="M56 46c16 6 32 4 48-6M54 58c18 6 36 2 52-8M58 70c16 3 30-1 44-10" fill="none" stroke="#fff" strokeOpacity=".4" strokeWidth="1.6" />
    </svg>
  );
}

export function ArtGranny() {
  const cols = ['#C8553D', '#E3B448', '#8A9A5B', '#7A93AC', '#B9799A', '#E3B448', '#8A9A5B', '#C8553D', '#7A93AC'];
  return (
    <svg viewBox="0 0 160 120" aria-hidden="true">
      {cols.map((c, i) => {
        const x = 41 + (i % 3) * 27, y = 19 + Math.floor(i / 3) * 27;
        return (
          <g key={i}>
            <rect x={x} y={y} width="25" height="25" rx="3" fill="#FBF8F3" />
            <rect x={x + 4} y={y + 4} width="17" height="17" rx="2" fill={c} />
            <rect x={x + 9} y={y + 9} width="7" height="7" rx="1" fill="#FBF8F3" opacity=".85" />
          </g>
        );
      })}
    </svg>
  );
}

export function ArtConvert() {
  return (
    <svg viewBox="0 0 160 120" aria-hidden="true">
      <rect x="12" y="30" width="136" height="26" rx="4" fill="#F2D98C" stroke="#C99A2E" />
      {Array.from({ length: 14 }, (_, i) => <path key={i} d={`M${18 + i * 9.6} 30v${i % 2 ? 6 : 11}`} stroke="#7d5a14" strokeWidth="1" />)}
      <text x="20" y="52" fontSize="8" fill="#7d5a14" fontFamily="Instrument Sans, sans-serif">in</text>
      <rect x="12" y="62" width="136" height="26" rx="4" fill="#FBF8F3" stroke="#D9CEBF" />
      {Array.from({ length: 28 }, (_, i) => <path key={i} d={`M${16 + i * 4.8} 88v-${i % 5 === 0 ? 11 : 5}`} stroke="#6B5B50" strokeWidth=".9" />)}
      <text x="20" y="74" fontSize="8" fill="#6B5B50" fontFamily="Instrument Sans, sans-serif">cm</text>
      <rect x="112" y="6" width="5" height="108" rx="2.5" fill="#7A93AC" transform="rotate(28 114 60)" />
    </svg>
  );
}
