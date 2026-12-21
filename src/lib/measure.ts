import { BODY_KEYS } from '../presets';
import type { MeasurementEntry } from '../db';

export const toUnit = (v: number, from: 'cm' | 'in', to: 'cm' | 'in') =>
  from === to ? v : to === 'in' ? v / 2.54 : v * 2.54;

export const round1 = (v: number) => Math.round(v * 10) / 10;

const ALIASES: Record<string, string[]> = {
  underbust: ['under bust', 'underbust', 'under-bust', 'rib cage', 'ribcage'],
  bust: ['bust', 'chest', 'boobs'],
  cup: ['cup size', 'cup', 'bra size'],
  waist: ['waist'],
  highhip: ['high hip', 'highhip', 'upper hip'],
  hips: ['hips', 'hip', 'bum', 'butt'],
  shoulder: ['shoulder width', 'shoulders', 'shoulder'],
  neck: ['neck'],
  armhole: ['armhole', 'arm hole'],
  upperarm: ['upper arm', 'bicep', 'biceps', 'arm round', 'round arm'],
  wrist: ['wrist'],
  armlength: ['arm length', 'sleeve length', 'sleeve'],
  torso: ['torso', 'shoulder to waist', 'bodice length', 'front length'],
  backlength: ['back length', 'back'],
  thigh: ['thigh', 'laps', 'lap'],
  waistknee: ['waist to knee', 'knee length', 'knee'],
  waistankle: ['waist to ankle', 'full length', 'ankle', 'length'],
  inseam: ['inseam', 'inside leg'],
  rise: ['total rise', 'crotch length', 'navel to back', 'front to back', 'rise', 'crotch'],
  torsogirth: ['torso girth', 'body girth', 'torso loop', 'girth'],
  head: ['head circumference', 'head'],
};

/** Pull measurement names and numbers out of a pasted WhatsApp message. */
export function parseMeasurements(text: string): MeasurementEntry[] {
  const found: MeasurementEntry[] = [];
  let rest = ' ' + text.toLowerCase().replace(/[\u2013\u2014]/g, '-') + ' ';
  // Longest aliases first so "under bust" wins over "bust".
  const pairs = Object.entries(ALIASES).flatMap(([key, al]) => al.map((a) => ({ key, a }))).sort((x, y) => y.a.length - x.a.length);
  for (const { key, a } of pairs) {
    if (found.some((f) => f.key === key)) continue;
    const esc = a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const isText = BODY_KEYS.find((b) => b.key === key)?.text;
    const re = isText
      ? new RegExp(`\\b${esc}\\b\\s*[:=\\-]?\\s*([0-9]{2,3}\\s*[a-h]{1,2}|[a-h]{1,3})\\b`)
      : new RegExp(`\\b${esc}\\b\\s*(?:is|=|:|-)?\\s*([0-9]+(?:[.,][0-9]+)?)`);
    const m = rest.match(re);
    if (m) {
      const label = BODY_KEYS.find((b) => b.key === key)!.label;
      found.push(isText ? { key, label, text: m[1].toUpperCase().replace(/\s+/g, '') } : { key, label, value: Number(m[1].replace(',', '.')) });
      rest = rest.replace(m[0], ' ');
    }
  }
  return found;
}

export const FRACTIONS: [string, number][] = [['¼', 0.25], ['½', 0.5], ['¾', 0.75]];

/** 36.5 → 36½ (inches only) */
export function prettyIn(v: string) {
  const n = Number(v);
  if (!v || isNaN(n)) return v;
  const whole = Math.floor(n);
  const f = FRACTIONS.find(([, x]) => Math.abs(n - whole - x) < 0.001);
  return f ? `${whole || ''}${f[0]}` : v;
}

