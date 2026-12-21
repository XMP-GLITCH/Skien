// Seed vocabulary, taken from Sabi's own course curriculum (US terms).

export const GOAL_YEAR = 2027;

export const STITCHES: { id: string; name: string; abbr: string }[] = [
  { id: 'st-ch', name: 'Chain', abbr: 'ch' },
  { id: 'st-slst', name: 'Slip stitch', abbr: 'sl st' },
  { id: 'st-sc', name: 'Single crochet', abbr: 'sc' },
  { id: 'st-hdc', name: 'Half double crochet', abbr: 'hdc' },
  { id: 'st-dc', name: 'Double crochet', abbr: 'dc' },
  { id: 'st-tc', name: 'Treble crochet', abbr: 'tc' },
  { id: 'st-granny', name: 'Granny stitch', abbr: 'granny' },
  { id: 'st-mesh', name: 'Mesh stitch', abbr: 'mesh' },
  { id: 'st-rib', name: 'Rib stitch', abbr: 'rib' },
  { id: 'st-puff', name: 'Puff stitch', abbr: 'puff' },
  { id: 'st-houndstooth', name: 'Houndstooth stitch', abbr: 'houndstooth' },
  { id: 'st-lemonpeel', name: 'Lemon peel stitch', abbr: 'lemon peel' },
];

export const TECHNIQUES: { id: string; name: string; abbr: string }[] = [
  { id: 'tq-magic', name: 'Magic circle', abbr: 'mc' },
  { id: 'tq-inc', name: 'Increase', abbr: 'inc' },
  { id: 'tq-dec-inv', name: 'Decrease (invisible)', abbr: 'inv dec' },
  { id: 'tq-dec-skip', name: 'Decrease (skip)', abbr: 'sk dec' },
  { id: 'tq-colour', name: 'Colour change', abbr: 'cc' },
  { id: 'tq-fringe', name: 'Fringing', abbr: 'fringe' },
  { id: 'tq-ruffle', name: 'Ruffle edge', abbr: 'ruffle' },
  { id: 'tq-hand', name: 'Hand stitching', abbr: 'hand st' },
  { id: 'tq-lining', name: 'Lining', abbr: 'lining' },
  { id: 'tq-blocking', name: 'Blocking', abbr: 'blocking' },
  { id: 'tq-flo', name: 'Front loop only', abbr: 'FLO' },
  { id: 'tq-blo', name: 'Back loop only', abbr: 'BLO' },
];

export const PROJECT_TYPES = [
  'Headband', 'Scrunchie', 'Skull cap', 'Bucket hat', 'Bra / bikini top', 'Bikini bottom',
  'Beach skirt / cover-up', 'Top', 'Crop top', 'Shrug', 'Kimono', 'Cardigan', 'Shorts', 'Dress',
  'Tote bag', 'Bag', 'Pouch', 'Granny square', 'Flower', 'Blanket', 'Home decor', 'Accessory', 'Other',
];

export const YARN_WEIGHTS: { n: number; name: string; hook: string; hookMin: number; hookMax: number }[] = [
  { n: 0, name: 'Lace', hook: '1.4 to 2.25 mm', hookMin: 1.4, hookMax: 2.25 },
  { n: 1, name: 'Super fine', hook: '2.25 to 3.5 mm', hookMin: 2.25, hookMax: 3.5 },
  { n: 2, name: 'Fine', hook: '3.5 to 4.5 mm', hookMin: 3.5, hookMax: 4.5 },
  { n: 3, name: 'Light', hook: '4.5 to 5.5 mm', hookMin: 4.5, hookMax: 5.5 },
  { n: 4, name: 'Medium', hook: '5.5 to 6.5 mm', hookMin: 5.5, hookMax: 6.5 },
  { n: 5, name: 'Bulky', hook: '6.5 to 9 mm', hookMin: 6.5, hookMax: 9 },
  { n: 6, name: 'Super bulky', hook: '9 to 15 mm', hookMin: 9, hookMax: 15 },
  { n: 7, name: 'Jumbo', hook: '15 mm and up', hookMin: 15, hookMax: 99 },
];

export const HOOKS = [2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0, 6.5, 7.0, 8.0, 9.0, 10.0, 12.0, 15.0];

export const YARN_TYPES = ['Milk cotton', 'Acrylic', 'Cotton', 'Velvet / chenille', 'T-shirt yarn', 'Raffia', 'Wool', 'Blend', 'Other'];
export const PLIES = ['3ply', '4ply', '5ply', '8ply'];

export const PATTERN_SOURCES = ['My own design', 'YouTube', 'Pinterest', 'Instagram / TikTok', 'Written pattern / PDF', 'Freestyle'];

export type MadeFor = 'me' | 'gift' | 'client' | 'sell' | 'class';
export const MADE_FOR: { id: MadeFor; label: string; hint: string }[] = [
  { id: 'me', label: 'Me', hint: 'For myself' },
  { id: 'gift', label: 'Gift', hint: 'For someone I love' },
  { id: 'client', label: 'Client', hint: 'A custom order' },
  { id: 'sell', label: 'To sell', hint: 'Stock, no buyer yet' },
  { id: 'class', label: 'Class sample', hint: 'For teaching' },
];

export type Status = 'idea' | 'making' | 'finished' | 'set_aside';
export const STATUSES: { id: Status; label: string }[] = [
  { id: 'idea', label: 'Idea' },
  { id: 'making', label: 'Making' },
  { id: 'finished', label: 'Finished' },
  { id: 'set_aside', label: 'Set aside' },
];

// Yarn-ish colour swatches for quick picking.
export const SWATCHES = [
  '#FFFFFF', '#F5EDE0', '#E8D9C0', '#D8B894', '#B08463', '#7A5240', '#4A3020', '#1E1A18',
  '#F4C2C2', '#E98A9B', '#C2185B', '#9E3B2F', '#D84315', '#F57C00', '#F9C74F', '#FFF176',
  '#C5E1A5', '#7CB342', '#2E7D32', '#80CBC4', '#00838F', '#90CAF9', '#1565C0', '#283593',
  '#CE93D8', '#7B1FA2', '#B89A9E', '#9E9E9E',
];

export const BODY_KEYS: { key: string; label: string; text?: boolean }[] = [
  { key: 'bust', label: 'Bust' },
  { key: 'underbust', label: 'Under-bust' },
  { key: 'cup', label: 'Cup size', text: true },
  { key: 'waist', label: 'Waist' },
  { key: 'highhip', label: 'High hip' },
  { key: 'hips', label: 'Hips' },
  { key: 'shoulder', label: 'Shoulder width' },
  { key: 'neck', label: 'Neck' },
  { key: 'armhole', label: 'Armhole depth' },
  { key: 'upperarm', label: 'Upper arm' },
  { key: 'wrist', label: 'Wrist' },
  { key: 'armlength', label: 'Arm length' },
  { key: 'torso', label: 'Front torso length' },
  { key: 'backlength', label: 'Back length' },
  { key: 'thigh', label: 'Thigh' },
  { key: 'waistknee', label: 'Waist to knee' },
  { key: 'waistankle', label: 'Waist to ankle' },
  { key: 'inseam', label: 'Inseam' },
  { key: 'rise', label: 'Rise (navel to back)' },
  { key: 'torsogirth', label: 'Torso girth' },
  { key: 'head', label: 'Head circumference' },
  { key: 'height', label: 'Height' },
  { key: 'foot', label: 'Foot length' },
];

export const bodyLabel = (key: string) => BODY_KEYS.find((b) => b.key === key)?.label ?? key;

export type Body = 'female' | 'male';
export type Age = 'adult' | 'toddler' | 'infant';
export type Build = 'slim' | 'average' | 'full';

const KID_KEYS = ['head', 'neck', 'bust', 'waist', 'hips', 'shoulder', 'backlength', 'armlength', 'upperarm', 'wrist', 'thigh', 'inseam', 'rise', 'torsogirth', 'waistknee', 'waistankle', 'height', 'foot'];

/** Which measurements apply: men have no under-bust or cup; babies and toddlers get a simpler set. */
export const keysFor = (body: Body = 'female', age: Age = 'adult') =>
  age !== 'adult'
    ? KID_KEYS.map((k) => BODY_KEYS.find((b) => b.key === k)!)
    : body === 'male' ? BODY_KEYS.filter((b) => b.key !== 'underbust' && b.key !== 'cup') : BODY_KEYS;

export const labelFor = (key: string, body: Body = 'female', age: Age = 'adult') => {
  if (key === 'bust' && (body === 'male' || age !== 'adult')) return 'Chest';
  if (key === 'shoulder' && age !== 'adult') return 'Across back';
  if (key === 'height' && age === 'infant') return 'Length';
  return bodyLabel(key);
};

/**
 * Typical baby and toddler sizes in inches, for when there is no baby to measure.
 * Chest, back waist length and across back from the Craft Yarn Council baby chart;
 * head from common crochet hat charts; waist, hips and height from standard baby clothing charts.
 */
export const TYPICAL_KIDS: { label: string; values: Record<string, number> }[] = [
  { label: '3 months', values: { bust: 16, backlength: 6, shoulder: 7.25, head: 14, waist: 18, hips: 17.5, height: 24 } },
  { label: '6 months', values: { bust: 17, backlength: 7, shoulder: 7.75, head: 15.5, waist: 18.5, hips: 19, height: 26.5 } },
  { label: '12 months', values: { bust: 18, backlength: 7.5, shoulder: 8.25, head: 16.5, waist: 19, hips: 19, height: 30 } },
  { label: '18 months', values: { bust: 19, backlength: 8, shoulder: 8.5, head: 17.5, waist: 20, hips: 20, height: 32 } },
  { label: '24 months', values: { bust: 20, backlength: 8.5, shoulder: 8.75, head: 18, height: 34 } },
];

export const DEFAULT_TEMPLATES: { id: string; name: string; types: string[]; keys: string[] }[] = [
  { id: 'tpl-bra', name: 'Bra / bikini top', types: ['Bra / bikini top'], keys: ['bust', 'underbust', 'cup', 'torso'] },
  { id: 'tpl-bottom', name: 'Bikini bottom', types: ['Bikini bottom'], keys: ['waist', 'highhip', 'hips'] },
  { id: 'tpl-skirt', name: 'Skirt / cover-up', types: ['Beach skirt / cover-up'], keys: ['waist', 'hips', 'waistknee', 'waistankle'] },
  { id: 'tpl-top', name: 'Top / crop top', types: ['Top', 'Crop top'], keys: ['bust', 'underbust', 'waist', 'shoulder', 'armhole', 'torso'] },
  { id: 'tpl-layer', name: 'Shrug / kimono / cardigan', types: ['Shrug', 'Kimono', 'Cardigan'], keys: ['bust', 'shoulder', 'upperarm', 'wrist', 'armlength', 'backlength'] },
  { id: 'tpl-shorts', name: 'Shorts', types: ['Shorts'], keys: ['waist', 'hips', 'thigh', 'inseam'] },
  { id: 'tpl-dress', name: 'Dress', types: ['Dress'], keys: ['bust', 'waist', 'hips', 'shoulder', 'waistknee', 'waistankle'] },
  { id: 'tpl-head', name: 'Hats and headbands', types: ['Skull cap', 'Bucket hat', 'Headband'], keys: ['head'] },
];

export const PIECE_DIMENSIONS = ['Width', 'Height', 'Depth', 'Length', 'Strap length', 'Circumference'];

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const ORDER = [...STITCHES, ...TECHNIQUES].map((s) => s.id);
/** Her curriculum order first, then her own additions alphabetically. */
export function byCourseOrder<T extends { id: string; name: string }>(a: T, b: T) {
  const ia = ORDER.indexOf(a.id), ib = ORDER.indexOf(b.id);
  if (ia >= 0 && ib >= 0) return ia - ib;
  if (ia >= 0) return -1;
  if (ib >= 0) return 1;
  return a.name.localeCompare(b.name);
}

/** Head-to-toe order, the way you'd naturally move a tape down a body. */
export const MEASURE_ORDER = ['head', 'neck', 'shoulder', 'bust', 'underbust', 'cup', 'armhole', 'upperarm', 'armlength', 'wrist', 'torso', 'backlength',
  'waist', 'highhip', 'hips', 'torsogirth', 'rise', 'thigh', 'inseam', 'waistknee', 'waistankle', 'foot', 'height'];
export const inBodyOrder = (keys: string[]) => [...keys].sort((a, b) => MEASURE_ORDER.indexOf(a) - MEASURE_ORDER.indexOf(b));

/** Body parts grouped the way she'd look for them. */
export const BODY_GROUPS: { name: string; keys: string[] }[] = [
  { name: 'Head and neck', keys: ['head', 'neck'] },
  { name: 'Chest and back', keys: ['bust', 'underbust', 'cup', 'shoulder', 'torso', 'backlength'] },
  { name: 'Arms', keys: ['armhole', 'upperarm', 'armlength', 'wrist'] },
  { name: 'Waist and hips', keys: ['waist', 'highhip', 'hips', 'rise', 'torsogirth'] },
  { name: 'Legs and feet', keys: ['thigh', 'inseam', 'waistknee', 'waistankle', 'foot'] },
  { name: 'Whole body', keys: ['height'] },
];

/** Ready-made "what am I making" picks, on top of her own templates. */
export const EXTRA_PRESETS: { name: string; keys: string[]; ages: Age[] }[] = [
  { name: 'Trousers', keys: ['waist', 'hips', 'rise', 'thigh', 'inseam', 'waistankle'], ages: ['adult', 'toddler', 'infant'] },
  { name: 'One-piece / romper', keys: ['bust', 'waist', 'hips', 'shoulder', 'torsogirth', 'rise'], ages: ['adult', 'toddler', 'infant'] },
  { name: 'Top / cardigan', keys: ['bust', 'shoulder', 'backlength', 'armlength', 'upperarm', 'wrist', 'neck'], ages: ['toddler', 'infant'] },
  { name: 'Dress', keys: ['bust', 'shoulder', 'backlength', 'waist', 'waistknee'], ages: ['toddler', 'infant'] },
  { name: 'Hat', keys: ['head'], ages: ['toddler', 'infant'] },
  { name: 'Booties / socks', keys: ['foot'], ages: ['adult', 'toddler', 'infant'] },
];
