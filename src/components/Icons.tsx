import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 24) => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true,
});

export const IconJournal = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H18v15H6.5A1.5 1.5 0 0 0 5 19.5z" /><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H18v-3" /><path d="M9 7h5M9 10h3" /></svg>
);
export const IconPeople = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M2 20c0-3 3-5 6-5s6 2 6 5" /><circle cx="8" cy="8.5" r="3.2" /><path d="M16 4.5a3 3 0 0 1 0 6M18 14.5c2 .6 4 2.2 4 5" /></svg>
);
export const IconTape = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="9" cy="10" r="6" /><circle cx="9" cy="10" r="1.6" /><path d="M15 10v6h6" /><path d="M17 16v-2M19 16v-2" /></svg>
);
export const IconStitch = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="8" /><path d="M6.5 8.5c3 1 8 1 11 0M5 12.5c4 1.4 10 1.4 14 0M6.5 16.5c3-1 8-1 11 0" /></svg>
);
export const IconInbox = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M3 13l2.5-8h13L21 13v6H3z" /><path d="M3 13h5l1.5 2.5h5L16 13h5" /></svg>
);
export const IconSettings = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
);
export const IconPlus = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M12 5v14M5 12h14" /></svg>);
export const IconBack = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M15 5l-7 7 7 7" /></svg>);
export const IconClose = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M6 6l12 12M18 6L6 18" /></svg>);
export const IconCamera = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 8h3l2-2.5h6L17 8h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
);
export const IconImage = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="9.5" r="1.8" /><path d="M21 16l-5-5-9 9" /></svg>
);
export const IconLink = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg>
);
export const IconNote = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M5 4h14v16H5z" /><path d="M8 8h8M8 12h8M8 16h5" /></svg>
);
export const IconPen = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 20l1.2-4.4L16.5 4.3a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.4 18.8z" /><path d="M14.5 6.3l3.2 3.2" /></svg>
);
export const IconMarker = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M9 14l-2 6h4l1-2" /><path d="M9 14l7.5-9.5a2 2 0 0 1 3 2.5L12 18" /><path d="M3 21h8" /></svg>
);
export const IconEraser = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M8 20l-4-4a2 2 0 0 1 0-2.8l9.2-9.2a2 2 0 0 1 2.8 0l4 4a2 2 0 0 1 0 2.8L11 20z" /><path d="M8 20h12M9.5 9.5l5 5" /></svg>
);
export const IconUndo = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M9 14L4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>);
export const IconRedo = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M15 14l5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></svg>);
export const IconExpand = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>);
export const IconSearch = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></svg>);
export const IconTrash = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>);
export const IconPlay = ({ size, ...p }: P) => (<svg {...base(size)} {...p} fill="currentColor" stroke="none"><path d="M8 5.5v13l11-6.5z" /></svg>);
export const IconMore = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><circle cx="5" cy="12" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="19" cy="12" r="1" fill="currentColor" /></svg>);
export const IconUp = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M6 15l6-6 6 6" /></svg>);
export const IconDown = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M6 9l6 6 6-6" /></svg>);
export const IconCheck = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>);
export const IconCounter = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M9 9h1.5v6M14 9h2l-2 3h1.2a1.5 1.5 0 0 1 0 3H14" /></svg>
);
export const IconPhone = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><rect x="7" y="3" width="10" height="18" rx="2" /><path d="M11 18h2" /></svg>);
export const IconCloud = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M7 18a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.5 1.6A3.8 3.8 0 0 1 17.5 18z" /></svg>);
export const IconWhatsApp = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 20l1.3-3.8A8 8 0 1 1 8 19z" /><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8c-1-.4-2-1.4-2.4-2.4l.8-1-1-2z" /></svg>
);
export const IconYarn = ({ size = 24, ...p }: P) => (
  <svg width={size} height={size} viewBox="60 60 440 420" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}>
    <path d="M318 248 L418 84" strokeWidth="22" />
    <path d="M418 84 C 426 66, 452 64, 456 84 C 458 96, 446 104, 436 98" strokeWidth="18" />
    <circle cx="226" cy="292" r="138" strokeWidth="18" />
    <path d="M100 232 C 170 198, 280 198, 356 236M90 280 C 160 242, 290 240, 366 282M100 326 C 166 290, 290 288, 356 330M150 170 C 116 246, 128 340, 186 412M206 158 C 174 250, 190 352, 252 426" strokeWidth="11" />
    <path d="M334 380 C 372 420, 420 404, 446 436" strokeWidth="12" />
  </svg>
);
export const IconCalc = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="5" y="3" width="14" height="18" rx="2.5" /><path d="M8 7h8M8.5 11h.01M12 11h.01M15.5 11h.01M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01M8.5 18h.01M12 18h.01M15.5 18h.01" strokeWidth="2.2" /></svg>
);
