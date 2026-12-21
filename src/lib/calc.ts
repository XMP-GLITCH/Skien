// Crochet calculators. Pure functions, so they are easy to check.

export type Unit = 'in' | 'cm';
/** Gauge is measured over 4 inches or 10 cm. */
export const gaugeSpan = (u: Unit) => (u === 'in' ? 4 : 10);

export function stitchesAndRows(o: { gSts: number; gRows: number; width: number; length: number; unit: Unit }) {
  const span = gaugeSpan(o.unit);
  const stitches = o.gSts > 0 && o.width > 0 ? Math.round((o.width * o.gSts) / span) : 0;
  const rows = o.gRows > 0 && o.length > 0 ? Math.ceil((o.length * o.gRows) / span) : 0;
  return { stitches, rows };
}

/** Craft Yarn Council fit guide (bust/chest ease), in inches. */
export const EASE = [
  { id: 'veryclose', label: 'Very close', range: '2 to 4" smaller', inches: -2 },
  { id: 'close', label: 'Close', range: 'same as body', inches: 0 },
  { id: 'classic', label: 'Classic', range: '2 to 4" bigger', inches: 3 },
  { id: 'loose', label: 'Loose', range: '4 to 6" bigger', inches: 5 },
  { id: 'oversized', label: 'Oversized', range: '6" or more bigger', inches: 7 },
] as const;

export function finishedSize(body: number, easeInches: number, unit: Unit) {
  const ease = unit === 'in' ? easeInches : Math.round(easeInches * 2.54);
  return Math.round((body + ease) * 10) / 10;
}

const part = (n: number, st: string) => (n > 0 ? `${st} ${n}, ` : '');

/** "Increase/decrease N stitches evenly across a row of M stitches." */
export function evenly(n: number, change: number, st = 'sc'): { text: string; result: number } | { error: string } {
  const k = Math.abs(Math.round(change));
  n = Math.round(n);
  if (n <= 0 || k === 0) return { error: 'Enter your stitch count and how many to change.' };
  if (change > 0) {
    if (k > n) return { error: `That's more increases than stitches. Try ${n} or fewer.` };
    if (k === n) return { text: `inc in every stitch`, result: n * 2 };
    const base = Math.floor(n / k);
    const rem = n % k;
    const big = `*${part(base, st)}inc* ${rem} time${rem > 1 ? 's' : ''}`;
    const small = `*${part(base - 1, st)}inc* ${k - rem} time${k - rem > 1 ? 's' : ''}`;
    return { text: rem ? `${big}, then ${small}` : `*${part(base - 1, st)}inc* ${k} times`, result: n + k };
  }
  if (n / k < 2) return { error: `Too many decreases. You can decrease at most ${Math.floor(n / 2)} here.` };
  const base = Math.floor(n / k);
  const rem = n % k;
  const big = `*${part(base - 1, st)}dec* ${rem} time${rem > 1 ? 's' : ''}`;
  const small = `*${part(base - 2, st)}dec* ${k - rem} time${k - rem > 1 ? 's' : ''}`;
  return { text: rem ? `${big}, then ${small}` : `*${part(base - 2, st)}dec* ${k} times`, result: n - k };
}

/** Flat circle / amigurumi rounds: start with S stitches, add S every round. */
export function circleRounds(start: number, rounds: number, st = 'sc') {
  const out: { round: number; stitches: number; how: string }[] = [];
  for (let r = 1; r <= rounds; r++) {
    const how = r === 1 ? `${start} ${st} in magic circle` : r === 2 ? `inc in every stitch` : `*${st} ${r - 2}, inc* ${start} times`;
    out.push({ round: r, stitches: start * r, how });
  }
  return out;
}

/** Yarn from a weighed swatch, plus 10% to be safe. */
export function yarnNeeded(o: { sw: number; sh: number; sg: number; pw: number; ph: number; ball: number }) {
  if (!(o.sw > 0 && o.sh > 0 && o.sg > 0 && o.pw > 0 && o.ph > 0)) return null;
  const grams = Math.ceil(((o.pw * o.ph) / (o.sw * o.sh)) * o.sg * 1.1);
  const balls = o.ball > 0 ? Math.ceil(grams / o.ball) : 0;
  return { grams, balls };
}

export function grannySquares(w: number, h: number, sq: number) {
  if (!(w > 0 && h > 0 && sq > 0)) return null;
  const across = Math.ceil(w / sq);
  const down = Math.ceil(h / sq);
  return { across, down, total: across * down };
}

/** Craft Yarn Council hook sizes. */
export const HOOK_TABLE: [number, string][] = [
  [2.25, 'B-1'], [2.75, 'C-2'], [3.25, 'D-3'], [3.5, 'E-4'], [3.75, 'F-5'], [4, 'G-6'], [4.5, '7'], [5, 'H-8'],
  [5.5, 'I-9'], [6, 'J-10'], [6.5, 'K-10½'], [8, 'L-11'], [9, 'M/N-13'], [10, 'N/P-15'], [15, 'P/Q'], [16, 'Q'], [19, 'S'],
];

export const US_UK: [string, string][] = [
  ['ch (chain)', 'ch (chain)'], ['sl st (slip stitch)', 'ss (slip stitch)'], ['sc (single crochet)', 'dc (double crochet)'],
  ['hdc (half double)', 'htr (half treble)'], ['dc (double crochet)', 'tr (treble)'], ['tc / tr (treble)', 'dtr (double treble)'],
  ['skip', 'miss'], ['gauge', 'tension'], ['yarn over', 'yarn over hook'],
];
