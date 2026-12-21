import { labelFor } from '../presets';

/*
 * A front-view fashion croquis (about 7.5 heads tall) with tape lines at the real measuring points.
 * Left half of the body is drawn once and mirrored, so the figure stays symmetrical.
 * viewBox 0 0 320 640, centre line x = 150.
 */
const FEMALE_HALF = [
  'M150 82',
  'C146 82 141 84 140 90',            // jaw to neck
  'L139 101',
  'C128 106 108 108 93 114',          // trapezius slope to shoulder tip
  'C82 118 77 130 76 146',            // shoulder cap
  'C74 170 72 196 69 222',            // upper arm outer
  'C67 236 66 246 64 258',            // elbow
  'C62 284 60 306 59 326',            // forearm
  'C57 336 53 346 53 358',            // hand
  'C53 370 57 380 63 382',
  'C67 383 69 378 69 372',
  'C70 360 72 346 72 334',            // wrist inner
  'C75 312 79 286 82 258',            // forearm inner
  'C84 240 86 220 89 200',            // upper arm inner
  'C91 184 94 168 98 158',            // armpit
  'C97 168 95 176 96 184',            // side of bust
  'C98 196 104 210 107 226',          // ribcage to waist
  'C109 238 108 246 106 254',         // waist (narrowest about y 238)
  'C101 270 92 284 89 300',           // high hip to full hip
  'C87 314 88 328 92 344',            // hip to upper thigh
  'C96 372 102 404 106 432',          // outer thigh
  'C108 446 108 458 107 470',         // knee
  'C104 494 104 520 108 546',         // calf
  'C111 566 114 580 116 592',         // ankle
  'C116 600 110 606 108 612',         // foot
  'C108 618 120 620 128 616',
  'C132 612 132 604 131 594',         // inner ankle
  'C132 570 134 540 135 512',         // inner calf
  'C136 494 137 482 137 470',         // inner knee
  'C138 440 141 400 144 372',         // inner thigh
  'C146 356 148 346 150 344',         // crotch
].join(' ');

const MALE_HALF = [
  'M150 84', 'C146 84 140 86 139 92', 'L138 104',
  'C126 108 104 110 86 116',          // broad shoulder slope
  'C74 120 69 134 68 150',            // deltoid
  'C66 176 64 200 61 226',            // upper arm outer
  'C59 240 58 250 57 262',            // elbow
  'C55 288 54 310 53 330',            // forearm
  'C51 340 48 350 48 362',            // hand
  'C48 374 52 384 58 386', 'C62 387 64 382 64 376',
  'C65 364 66 350 67 338',            // wrist inner
  'C70 314 74 288 77 262',            // forearm inner
  'C79 242 82 222 85 202',            // upper arm inner
  'C87 186 90 170 94 160',            // armpit
  'C94 176 96 196 99 214',            // chest to lats
  'C101 230 103 244 104 256',         // straight waist
  'C103 272 100 288 99 304',          // narrow hip
  'C98 318 98 332 101 348',
  'C104 376 106 406 108 434',         // thigh
  'C110 448 110 460 109 472',         // knee
  'C106 496 106 522 109 548',         // calf
  'C112 568 114 582 116 594',         // ankle
  'C116 602 108 608 106 614', 'C106 620 120 622 128 618', 'C132 614 132 606 131 596',
  'C132 572 134 542 135 514', 'C136 496 137 484 137 472', 'C138 442 141 402 144 374',
  'C146 358 148 348 150 346',
].join(' ');

type Line = { key: string; d: string; lx: number; ly: number; anchor: 'start' | 'end'; vertical?: boolean };

// Tape lines placed where a tailor actually measures.
const FEMALE_LINES: Line[] = [
  { key: 'head', d: 'M123 34 C132 28 168 28 177 34', lx: 184, ly: 37, anchor: 'start' },
  { key: 'neck', d: 'M139 96 C146 99 154 99 161 96', lx: 168, ly: 100, anchor: 'start' },
  { key: 'shoulder', d: 'M93 114 L207 114', lx: 214, ly: 112, anchor: 'start' },
  { key: 'armhole', d: 'M100 118 L100 156', lx: 94, ly: 142, anchor: 'end', vertical: true },
  { key: 'bust', d: 'M96 176 C120 182 180 182 204 176', lx: 214, ly: 180, anchor: 'start' },
  { key: 'underbust', d: 'M101 198 C124 202 176 202 199 198', lx: 210, ly: 203, anchor: 'start' },
  { key: 'upperarm', d: 'M71 188 L91 192', lx: 64, ly: 192, anchor: 'end' },
  { key: 'torso', d: 'M124 110 L124 240', lx: 118, ly: 226, anchor: 'end', vertical: true },
  { key: 'waist', d: 'M107 240 C126 244 174 244 193 240', lx: 204, ly: 245, anchor: 'start' },
  { key: 'highhip', d: 'M100 268 C122 273 178 273 200 268', lx: 208, ly: 273, anchor: 'start' },
  { key: 'hips', d: 'M89 302 C116 309 184 309 211 302', lx: 218, ly: 307, anchor: 'start' },
  { key: 'wrist', d: 'M58 330 L73 333', lx: 52, ly: 334, anchor: 'end' },
  { key: 'armlength', d: 'M42 116 L40 330', lx: 36, ly: 228, anchor: 'end', vertical: true },
  { key: 'thigh', d: 'M94 372 C108 376 132 376 145 372', lx: 88, ly: 376, anchor: 'end' },
  { key: 'inseam', d: 'M150 350 L150 592', lx: 157, ly: 520, anchor: 'start', vertical: true },
  { key: 'waistknee', d: 'M254 240 L254 470', lx: 260, ly: 462, anchor: 'start', vertical: true },
  { key: 'waistankle', d: 'M282 240 L282 594', lx: 288, ly: 590, anchor: 'start', vertical: true },
];


const MALE_LINES: Line[] = [
  { key: 'head', d: 'M123 34 C132 28 168 28 177 34', lx: 184, ly: 37, anchor: 'start' },
  { key: 'neck', d: 'M138 98 C146 101 154 101 162 98', lx: 169, ly: 102, anchor: 'start' },
  { key: 'shoulder', d: 'M86 116 L214 116', lx: 220, ly: 114, anchor: 'start' },
  { key: 'armhole', d: 'M96 120 L96 158', lx: 90, ly: 144, anchor: 'end', vertical: true },
  { key: 'bust', d: 'M95 182 C120 188 180 188 205 182', lx: 214, ly: 186, anchor: 'start' },
  { key: 'upperarm', d: 'M64 196 L86 200', lx: 58, ly: 200, anchor: 'end' },
  { key: 'torso', d: 'M124 112 L124 254', lx: 118, ly: 240, anchor: 'end', vertical: true },
  { key: 'waist', d: 'M104 254 C126 258 174 258 196 254', lx: 204, ly: 259, anchor: 'start' },
  { key: 'highhip', d: 'M101 280 C124 284 176 284 199 280', lx: 207, ly: 285, anchor: 'start' },
  { key: 'hips', d: 'M99 306 C122 311 178 311 201 306', lx: 209, ly: 311, anchor: 'start' },
  { key: 'wrist', d: 'M52 334 L67 337', lx: 46, ly: 338, anchor: 'end' },
  { key: 'armlength', d: 'M36 118 L34 334', lx: 30, ly: 230, anchor: 'end', vertical: true },
  { key: 'thigh', d: 'M99 378 C112 382 133 382 145 378', lx: 92, ly: 382, anchor: 'end' },
  { key: 'inseam', d: 'M150 352 L150 594', lx: 157, ly: 520, anchor: 'start', vertical: true },
  { key: 'waistknee', d: 'M254 254 L254 472', lx: 260, ly: 464, anchor: 'start', vertical: true },
  { key: 'waistankle', d: 'M282 254 L282 596', lx: 288, ly: 592, anchor: 'start', vertical: true },
];

export default function BodyOutline({ values, unit, onPick, body = 'female' }: {
  values: Record<string, string>; unit: string; onPick: (key: string) => void; body?: 'female' | 'male';
}) {
  const male = body === 'male';
  const HALF = male ? MALE_HALF : FEMALE_HALF;
  const LINES = male ? MALE_LINES : FEMALE_LINES;
  const mark = unit === 'in' ? '"' : '';
  const cup = values.cup;
  return (
    <svg viewBox="0 0 320 640" className="body-outline" role="img" aria-label="Body measurement guide">
      <defs>
        <linearGradient id="skin" x1="0" x2="1">
          <stop offset="0" stopColor="#EADFD2" />
          <stop offset="0.5" stopColor="#F3EBE1" />
          <stop offset="1" stopColor="#EADFD2" />
        </linearGradient>
      </defs>

      {/* figure */}
      <g fill="url(#skin)" stroke="none">
        <path d={HALF + ' Z'} />
        <path d={HALF + ' Z'} transform="translate(300 0) scale(-1 1)" />
      </g>
      <g stroke="#7A5240" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" fill="none">
        <path d={HALF} />
        <path d={HALF} transform="translate(300 0) scale(-1 1)" />
        <ellipse cx="150" cy="48" rx="25" ry="33" fill="url(#skin)" />
      </g>
      {/* soft anatomy guides: hairline, collarbones, bust, navel, knees */}
      <g fill="none" stroke="#7A5240" strokeWidth="1" strokeLinecap="round" opacity="0.55">
        {male ? (
          <>
            <path d="M116 116 C128 112 140 111 148 113 M152 113 C160 111 172 112 184 116" />
            <path d="M106 196 C120 206 138 206 147 198 M153 198 C162 206 180 206 194 196" />
            <path d="M150 264 v3" strokeWidth="1.6" />
            <path d="M112 466 C118 472 126 472 134 466 M166 466 C174 472 182 472 188 466" />
          </>
        ) : (
          <>
            <path d="M120 112 C130 109 140 108 148 110 M152 110 C160 108 170 109 180 112" />
            <path d="M108 178 C114 194 136 196 146 186 M154 186 C164 196 186 194 192 178" />
            <path d="M150 256 v3" strokeWidth="1.6" />
            <path d="M110 464 C116 470 124 470 132 464 M168 464 C176 470 184 470 190 464" />
          </>
        )}
      </g>

      {/* tape lines */}
      {LINES.map((l) => {
        const v = values[l.key];
        const has = v !== undefined && v !== '';
        return (
          <g key={l.key} className={`tape ${has ? 'has' : ''}`} onClick={() => onPick(l.key)} role="button"
            aria-label={`${labelFor(l.key, body)}${has ? ` ${v}${mark}` : ''}`}>
            <path d={l.d} className="tape-hit" />
            <path d={l.d} className="tape-line" />
            {l.vertical && <path d={l.d} className="tape-ends" />}
            {has && <text x={l.lx} y={l.ly} textAnchor={l.anchor} className="tape-label">{`${v}${mark}`}</text>}
          </g>
        );
      })}
      {!male && <g className={`tape ${cup ? 'has' : ''}`} onClick={() => onPick('cup')} role="button" aria-label={`Cup size${cup ? ` ${cup}` : ''}`}>
        <rect x="134" y="150" width="32" height="18" rx="9" className="cup-pill" />
        <text x="150" y="163" textAnchor="middle" className="cup-text">{cup || 'cup'}</text>
      </g>}
    </svg>
  );
}
