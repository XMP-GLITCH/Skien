import Dexie, { type Table } from 'dexie';
import {
  STITCHES, TECHNIQUES, DEFAULT_TEMPLATES, type MadeFor, type Status,
} from './presets';

export interface Synced {
  id: string;
  updatedAt: string;
  deleted?: 0 | 1;
}

export interface Stroke {
  points: [number, number, number][];
  colour: string;
  size: number;
  tool: 'pen' | 'marker';
}

export type Block =
  | { id: string; kind: 'ink'; strokes: Stroke[]; height: number }
  | { id: string; kind: 'photo'; assetId: string; caption?: string; tag?: 'inspiration' | 'progress' | 'finished' }
  | { id: string; kind: 'link'; url: string; title?: string; thumbAssetId?: string; site?: string }
  | { id: string; kind: 'note'; text: string }
  | { id: string; kind: 'design'; figure: string; personId?: string; strokes: DesignStroke[]; fills: DesignFill[] };

/** A pen line in the Design studio; mirror means it was drawn with mirror mode on. */
export interface DesignStroke extends Stroke { mirror?: boolean }
/** A tap of the fill bucket: the spot she tapped, and the yarn and stitch to fill with. */
export interface DesignFill { x: number; y: number; colour: string; colour2?: string; pattern: string; mirror?: boolean }

export interface MeasurementEntry { key: string; label: string; value?: number; text?: string }
export interface MeasurementSet { id: string; takenOn: string; unit: 'cm' | 'in'; entries: MeasurementEntry[]; note?: string }

export interface Piece extends Synced {
  title: string;
  madeFor: MadeFor;
  personId?: string;
  sizeLabel?: string;
  classNote?: string;
  status: Status;
  projectType?: string;
  yarnWeight?: number;
  yarnTypes: string[];
  ply?: string;
  colours: string[];
  hookMm?: number;
  stitches: string[];
  techniques: string[];
  patternSource?: string;
  startedOn?: string;
  targetDate?: string;
  finishedOn?: string;
  coverAssetId?: string;
  measurementSnapshot?: { fromSetId?: string; takenOn?: string; unit: 'cm' | 'in'; entries: MeasurementEntry[] };
  pieceDimensions: { label: string; value?: number; unit: 'cm' | 'in' }[];
  gauge?: { stitches?: number; rows?: number; per: '10cm' | '4in' };
  rowCounter: number;
  blocks: Block[];
  createdAt: string;
}

export interface Person extends Synced {
  name: string;
  isMe: 0 | 1;
  body?: 'female' | 'male';
  age?: 'adult' | 'toddler' | 'infant';
  build?: 'slim' | 'average' | 'full';
  phone?: string;
  note?: string;
  measurementSets: MeasurementSet[];
  createdAt: string;
}

export interface StitchEntry extends Synced {
  name: string;
  abbr: string;
  kind: 'stitch' | 'technique';
  isPreset: 0 | 1;
  howTo?: string;
  links: { url: string; title?: string; thumbAssetId?: string; site?: string }[];
  photoAssetIds: string[];
}

export interface InboxItem extends Synced {
  receivedAt: string;
  url?: string;
  text?: string;
  title?: string;
  assetId?: string;
  thumbAssetId?: string;
  site?: string;
  captured?: 0 | 1;
}

/** Synced metadata about an image. The bytes live in `assets` (local only, uploaded separately). */
export interface AssetMeta extends Synced { mime: string; width: number; height: number }
export interface Asset { id: string; full?: Blob; thumb?: Blob; uploaded?: 0 | 1 }

export interface Prefs {
  units: 'cm' | 'in';
  goalCounts: 'me' | 'me_gift';
  customProjectTypes: string[];
  customYarnTypes: string[];
}
export interface Templates { list: { id: string; name: string; types: string[]; keys: string[] }[] }
export interface SizeChart { rows: { size: string; entries: MeasurementEntry[] }[] }
export interface SettingRow extends Synced { value: any }

export interface Pending { key: string; table: SyncTable; id: string }
export interface Meta { key: string; value: any }

export type SyncTable = 'pieces' | 'people' | 'stitches' | 'inbox' | 'assetMeta' | 'settings';
export const SYNC_TABLES: SyncTable[] = ['pieces', 'people', 'stitches', 'inbox', 'assetMeta', 'settings'];

class JournalDB extends Dexie {
  pieces!: Table<Piece, string>;
  people!: Table<Person, string>;
  stitches!: Table<StitchEntry, string>;
  inbox!: Table<InboxItem, string>;
  assetMeta!: Table<AssetMeta, string>;
  settings!: Table<SettingRow, string>;
  assets!: Table<Asset, string>;
  pending!: Table<Pending, string>;
  meta!: Table<Meta, string>;

  constructor() {
    super('sabi-crochet-journal');
    this.version(1).stores({
      pieces: 'id, madeFor, status, personId, updatedAt',
      people: 'id, isMe, name, updatedAt',
      stitches: 'id, kind, updatedAt',
      inbox: 'id, receivedAt, updatedAt',
      assetMeta: 'id, updatedAt',
      settings: 'id, updatedAt',
      assets: 'id, uploaded',
      pending: 'key',
      meta: 'key',
    });
  }
}

export const db = new JournalDB();

export const uid = () => {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 20);
};
export const nowIso = () => new Date().toISOString();
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ---------- writes that sync ----------

type Listener = () => void;
const changeListeners = new Set<Listener>();
export const onLocalChange = (fn: Listener) => { changeListeners.add(fn); return () => changeListeners.delete(fn); };
const notify = () => changeListeners.forEach((f) => f());

export async function save<T extends Synced>(table: SyncTable, rec: T): Promise<T> {
  rec.updatedAt = nowIso();
  const t = db.table(table);
  await db.transaction('rw', t, db.pending, async () => {
    await t.put(rec);
    await db.pending.put({ key: `${table}:${rec.id}`, table, id: rec.id });
  });
  notify();
  return rec;
}

export async function remove(table: SyncTable, id: string) {
  const t = db.table(table);
  const rec = await t.get(id);
  if (!rec) return;
  await save(table, { ...rec, deleted: 1 });
}

export const alive = <T extends { deleted?: 0 | 1 }>(r: T | undefined): r is T => !!r && !r.deleted;

// ---------- settings ----------

const SEED_TIME = '2000-01-01T00:00:00.000Z';

export const DEFAULT_PREFS: Prefs = { units: 'in', goalCounts: 'me_gift', customProjectTypes: [], customYarnTypes: [] };

export async function getSetting<T>(id: string, fallback: T): Promise<T> {
  const row = await db.settings.get(id);
  return row && !row.deleted ? { ...fallback, ...row.value } : fallback;
}
export async function setSetting(id: string, value: any) {
  await save('settings', { id, value, updatedAt: '' });
}

// ---------- first launch seed ----------
// Seeds use fixed ids and an old timestamp so a paired device's real data always wins.

export async function seedIfNeeded() {
  const seeded = await db.meta.get('seeded');
  if (seeded) return;
  await db.transaction('rw', [db.people, db.stitches, db.settings, db.meta], async () => {
    if (!(await db.people.get('me'))) {
      await db.people.put({ id: 'me', name: 'Me', isMe: 1, measurementSets: [], createdAt: nowIso(), updatedAt: SEED_TIME });
    }
    for (const s of STITCHES) {
      if (!(await db.stitches.get(s.id)))
        await db.stitches.put({ ...s, kind: 'stitch', isPreset: 1, links: [], photoAssetIds: [], updatedAt: SEED_TIME });
    }
    for (const s of TECHNIQUES) {
      if (!(await db.stitches.get(s.id)))
        await db.stitches.put({ ...s, kind: 'technique', isPreset: 1, links: [], photoAssetIds: [], updatedAt: SEED_TIME });
    }
    if (!(await db.settings.get('prefs'))) await db.settings.put({ id: 'prefs', value: DEFAULT_PREFS, updatedAt: SEED_TIME });
    if (!(await db.settings.get('templates'))) await db.settings.put({ id: 'templates', value: { list: DEFAULT_TEMPLATES }, updatedAt: SEED_TIME });
    if (!(await db.settings.get('sizechart')))
      await db.settings.put({
        id: 'sizechart',
        value: { rows: ['S', 'M', 'L', 'XL'].map((size) => ({ size, entries: [] })) },
        updatedAt: SEED_TIME,
      });
    await db.meta.put({ key: 'seeded', value: true });
  });
}

export function newPiece(madeFor: MadeFor, title: string, personId?: string): Piece {
  const t = nowIso();
  return {
    id: uid(), title: title.trim() || 'Untitled piece', madeFor, personId, status: 'idea',
    yarnTypes: [], colours: [], stitches: [], techniques: [], pieceDimensions: [], rowCounter: 0,
    blocks: [{ id: uid(), kind: 'ink', strokes: [], height: 700 }],
    createdAt: t, updatedAt: t,
  };
}

export const monthOf = (p: Piece) => (p.finishedOn || p.startedOn || p.createdAt).slice(0, 7);
