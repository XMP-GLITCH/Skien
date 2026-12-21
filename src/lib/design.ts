import * as THREE from 'three';
import type { DesignFill, DesignStroke } from '../db';
import { strokeOutline, svgPath } from '../components/InkSheet';

/**
 * The Design studio's engine.
 *  - The figure: the real 3D body for this person, flattened into a soft fashion figure (croquis).
 *  - Her lines, with optional mirror.
 *  - Bucket fills: tap inside a shape, it fills with a yarn colour in a crochet stitch texture.
 * Everything is drawn in "design units": the page is W x 1000, mapped 1:1 onto the body's front,
 * so the very same picture can be wrapped onto the 3D body.
 */

export type Bounds = { x0: number; x1: number; y0: number; y1: number };
export type Figure = { name: string; W: number; H: number; bounds: Bounds; pos: Float32Array; idx: Uint16Array; croquis: HTMLCanvasElement };
export const PAGE_H = 1000;
const RES = 1.4; // pixels per design unit in the finished picture

// ---------- loading the body (same files the 3D view uses; cached by the service worker) ----------
type Meta = { vertexCount: number; indexCount: number; figures: Record<string, { height: number }> };
let metaP: Promise<Meta> | null = null;
let idxP: Promise<ArrayBuffer> | null = null;
const figs = new Map<string, Promise<Figure>>();
const buf = (u: string) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.arrayBuffer(); });

export function loadFigure(name: string): Promise<Figure> {
  let p = figs.get(name);
  if (p) return p;
  p = (async () => {
    metaP ??= fetch('/models/body.json').then((r) => r.json());
    idxP ??= buf('/models/body-index.bin');
    const [meta, ib, fb] = await Promise.all([metaP, idxP, buf(`/models/body-${name}.bin`)]);
    const idx = new Uint16Array(ib, 0, meta.indexCount);
    const q = new Int16Array(fb, 0, meta.vertexCount * 3);
    const pos = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) pos[i] = q[i] / 100;
    let minX = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < pos.length; i += 3) { minX = Math.min(minX, pos[i]); maxX = Math.max(maxX, pos[i]); maxY = Math.max(maxY, pos[i + 1]); }
    const H = meta.figures[name]?.height ?? maxY;
    smoothChest(pos, idx, H);
    const pad = H * 0.03;
    const half = Math.max(-minX, maxX) + pad;
    const bounds = { x0: -half, x1: half, y0: -pad * 0.6, y1: maxY + pad };
    const W = Math.round(((bounds.x1 - bounds.x0) / (bounds.y1 - bounds.y0)) * PAGE_H);
    const fig: Figure = { name, W, H, bounds, pos, idx, croquis: document.createElement('canvas') };
    drawCroquis(fig);
    return fig;
  })();
  figs.set(name, p);
  return p;
}

/** Relax the front of the chest (several Laplacian passes) so the figure reads as a dress form. */
function smoothChest(pos: Float32Array, idx: Uint16Array, H: number) {
  const n = pos.length / 3;
  const nb: number[][] = Array.from({ length: n }, () => []);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    nb[a].push(b, c); nb[b].push(a, c); nb[c].push(a, b);
  }
  const lo = H * 0.64, hi = H * 0.78, half = H * 0.13;
  const sel: number[] = [];
  for (let i = 0; i < n; i++) { const y = pos[i * 3 + 1], x = pos[i * 3], z = pos[i * 3 + 2]; if (y > lo && y < hi && Math.abs(x) < half && z > 0) sel.push(i); }
  for (let it = 0; it < 44; it++) {
    const lam = it % 2 ? -0.64 : 0.62; // Taubin: smooth without shrinking her shape
    const next = new Float32Array(sel.length * 3);
    sel.forEach((i, k) => {
      const ns = nb[i];
      let sx = 0, sy = 0, sz = 0;
      for (const j of ns) { sx += pos[j * 3]; sy += pos[j * 3 + 1]; sz += pos[j * 3 + 2]; }
      const m = ns.length || 1;
      const y = pos[i * 3 + 1];
      const w = lam * Math.min(1, Math.max(0, Math.min(y - lo, hi - y)) / (H * 0.03)); // fade out at the band's edges
      next[k * 3] = pos[i * 3] + (sx / m - pos[i * 3]) * w;
      next[k * 3 + 1] = pos[i * 3 + 1] + (sy / m - pos[i * 3 + 1]) * w;
      next[k * 3 + 2] = pos[i * 3 + 2] + (sz / m - pos[i * 3 + 2]) * w;
    });
    sel.forEach((i, k) => { pos[i * 3] = next[k * 3]; pos[i * 3 + 1] = next[k * 3 + 1]; pos[i * 3 + 2] = next[k * 3 + 2]; });
  }
}

export const toPage = (f: Figure, x: number, y: number) => [((x - f.bounds.x0) / (f.bounds.x1 - f.bounds.x0)) * f.W, ((f.bounds.y1 - y) / (f.bounds.y1 - f.bounds.y0)) * PAGE_H];
export const centreX = (f: Figure) => toPage(f, 0, 0)[0];

/** Flatten the 3D body into a soft, shaded fashion figure (front view), drawn once on the GPU. */
let gl: THREE.WebGLRenderer | null = null;
function drawCroquis(f: Figure) {
  const c = f.croquis;
  c.width = Math.round(f.W * RES); c.height = Math.round(PAGE_H * RES);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  try {
    gl ??= new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    gl.setPixelRatio(1);
    gl.setSize(c.width, c.height, false);
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xfff8f0, 0xb8a594, 2.1));
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(-0.5, 0.6, 1);
    scene.add(key);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(f.pos, 3));
    geo.setIndex(new THREE.BufferAttribute(f.idx, 1));
    geo.computeVertexNormals();
    const mat = new THREE.MeshLambertMaterial({ color: 0xd9cbbb });
    scene.add(new THREE.Mesh(geo, mat));
    const { x0, x1, y0, y1 } = f.bounds;
    const cam = new THREE.OrthographicCamera(x0, x1, y1, y0, -500, 500);
    cam.position.set(0, 0, 200);
    gl.render(scene, cam);
    g.drawImage(gl.domElement, 0, 0);
    geo.dispose(); mat.dispose();
  } catch {
    // no WebGL: a flat silhouette still works for drawing on
    g.scale(RES, RES);
    g.fillStyle = '#e6d9ca';
    const { pos, idx } = f;
    g.beginPath();
    for (let t = 0; t < idx.length; t += 3) {
      const p = [idx[t], idx[t + 1], idx[t + 2]].map((i) => toPage(f, pos[i * 3], pos[i * 3 + 1]));
      g.moveTo(p[0][0], p[0][1]); g.lineTo(p[1][0], p[1][1]); g.lineTo(p[2][0], p[2][1]); g.closePath();
    }
    g.fill();
  }
}

/** Torso half-width (design units) at a height, read from the figure: used for starting shapes. */
export function widthAt(f: Figure, fracY: number) {
  const g = f.croquis.getContext('2d')!;
  const y = Math.round((1 - fracY) * PAGE_H * RES);
  const cx = Math.round(centreX(f) * RES);
  const row = g.getImageData(0, Math.max(0, Math.min(f.croquis.height - 1, y)), f.croquis.width, 1).data;
  let r = cx;
  while (r < f.croquis.width - 1 && row[r * 4 + 3] > 0) r++;
  return (r - cx) / RES;
}

// ---------- lines ----------
const mirrorPts = (s: DesignStroke, cx: number): DesignStroke => ({ ...s, points: s.points.map(([x, y, p]) => [2 * cx - x, y, p] as [number, number, number]) });
export function allStrokes(strokes: DesignStroke[], cx: number) {
  const out: DesignStroke[] = [];
  for (const s of strokes) { out.push(s); if (s.mirror) out.push(mirrorPts(s, cx)); }
  return out;
}
const path = (s: DesignStroke) => new Path2D(svgPath(strokeOutline(s)));

// ---------- fills: flood a closed shape, then dress it in a stitch ----------
const FR = 0.5; // the fill map is worked out at half resolution; plenty for shapes and much faster
const maskCache = new Map<string, HTMLCanvasElement | null>();

function fillMask(f: Figure, strokes: DesignStroke[], x: number, y: number, key: string): HTMLCanvasElement | null {
  const k = `${f.name}|${key}|${Math.round(x)}|${Math.round(y)}`;
  if (maskCache.has(k)) return maskCache.get(k)!;
  const w = Math.ceil(f.W * FR), h = Math.ceil(PAGE_H * FR);
  const bc = document.createElement('canvas');
  bc.width = w; bc.height = h;
  const g = bc.getContext('2d', { willReadFrequently: true })!;
  g.scale(FR, FR);
  g.fillStyle = '#000'; g.strokeStyle = '#000'; g.lineWidth = 5; g.lineJoin = 'round';
  for (const s of allStrokes(strokes, centreX(f))) { const p = path(s); g.fill(p); g.stroke(p); }
  const data = g.getImageData(0, 0, w, h).data;
  const sx = Math.floor(x * FR), sy = Math.floor(y * FR);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h || data[(sy * w + sx) * 4 + 3] > 60) { maskCache.set(k, null); return null; }
  const seen = new Uint8Array(w * h);
  const stack = [sy * w + sx];
  let n = 0;
  const limit = w * h * 0.55;
  while (stack.length) {
    const i = stack.pop()!;
    if (seen[i]) continue;
    // scanline: walk left and right, then queue the rows above and below
    let l = i, r = i;
    const row = Math.floor(i / w) * w;
    while (l > row && !seen[l - 1] && data[(l - 1) * 4 + 3] <= 60) l--;
    while (r < row + w - 1 && !seen[r + 1] && data[(r + 1) * 4 + 3] <= 60) r++;
    for (let j = l; j <= r; j++) {
      seen[j] = 1; n++;
      if (j - w >= 0 && !seen[j - w] && data[(j - w) * 4 + 3] <= 60) stack.push(j - w);
      if (j + w < w * h && !seen[j + w] && data[(j + w) * 4 + 3] <= 60) stack.push(j + w);
    }
    if (n > limit) { maskCache.set(k, null); return null; } // not a closed shape: it leaked everywhere
  }
  const mc = document.createElement('canvas');
  mc.width = w; mc.height = h;
  const mg = mc.getContext('2d')!;
  const img = mg.createImageData(w, h);
  // grow so the fill tucks under her line (never past its middle), no paper gap
  let cur = seen;
  for (let pass = 0; pass < 2; pass++) {
    const nx = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) nx[i] = cur[i] || cur[i - 1] || cur[i + 1] || cur[i - w] || cur[i + w] ? 1 : 0;
    cur = nx;
  }
  for (let i = 0; i < w * h; i++) if (cur[i]) img.data[i * 4 + 3] = 255;
  mg.putImageData(img, 0, 0);
  maskCache.set(k, mc);
  return mc;
}

/** Can a fill go here? (false when the shape isn't closed) */
export function canFill(f: Figure, strokes: DesignStroke[], x: number, y: number) {
  return !!fillMask(f, strokes, x, y, strokesKey(strokes));
}
export const strokesKey = (s: DesignStroke[]) => `${s.length}:${s.reduce((a, x) => a + x.points.length, 0)}`;

// ---------- stitch textures (drawn as tiles, shaded so they read as real crochet) ----------
export const PATTERNS: { id: string; name: string; two?: boolean }[] = [
  { id: 'plain', name: 'Plain' },
  { id: 'sc', name: 'Single crochet' },
  { id: 'hdc', name: 'Half double' },
  { id: 'shell', name: 'Shell' },
  { id: 'granny', name: 'Granny' },
  { id: 'rib', name: 'Ribbing' },
  { id: 'mesh', name: 'Mesh' },
  { id: 'bobble', name: 'Bobble' },
  { id: 'stripes', name: 'Stripes', two: true },
];

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

const tiles = new Map<string, HTMLCanvasElement>();
export function tile(pattern: string, colour: string, colour2 = '#FBF8F3'): HTMLCanvasElement {
  const key = `${pattern}|${colour}|${colour2}`;
  const hit = tiles.get(key);
  if (hit) return hit;
  const S = 4; // draw big, scale down when filling: crisp at any zoom
  const T = pattern === 'granny' ? 26 : pattern === 'shell' ? 22 : pattern === 'stripes' ? 16 : pattern === 'mesh' ? 12 : 10;
  const c = document.createElement('canvas');
  c.width = c.height = T * S;
  const g = c.getContext('2d')!;
  g.scale(S, S);
  const base = colour, hi = shade(colour, 0.35), lo = shade(colour, -0.32), lo2 = shade(colour, -0.5);
  g.fillStyle = base; g.fillRect(0, 0, T, T);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const v = (x: number, y: number, w: number, h: number) => {
    // one crochet "V": two shaded strands meeting at the bottom
    g.strokeStyle = lo; g.lineWidth = 1.9;
    g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x, y + h); g.lineTo(x + w / 2, y); g.stroke();
    g.strokeStyle = hi; g.lineWidth = 1.1;
    g.beginPath(); g.moveTo(x - w / 2 + 0.3, y - 0.2); g.lineTo(x, y + h - 0.6); g.lineTo(x + w / 2 - 0.3, y - 0.2); g.stroke();
  };
  switch (pattern) {
    case 'sc':
      v(2.5, 0.8, 4, 3.6); v(7.5, 0.8, 4, 3.6); v(0, 5.8, 4, 3.6); v(5, 5.8, 4, 3.6); v(10, 5.8, 4, 3.6);
      break;
    case 'hdc':
      v(2.5, 0.5, 4, 5); v(7.5, 0.5, 4, 5);
      g.strokeStyle = lo2; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 7.2); g.lineTo(10, 7.2); g.stroke();
      g.strokeStyle = hi; g.lineWidth = 0.6; g.beginPath(); g.moveTo(0, 8.4); g.lineTo(10, 8.4); g.stroke();
      break;
    case 'shell': {
      // rows of shells: five stitches fanning up from one base, with the next row tucked between
      const fan = (cx: number, by: number) => {
        for (let k = 0; k < 5; k++) {
          const a = Math.PI * (1.12 + (k / 4) * 0.76);
          const ex = cx + Math.cos(a) * 8.6, ey = by + Math.sin(a) * 8.2;
          g.strokeStyle = lo; g.lineWidth = 2;
          g.beginPath(); g.moveTo(cx, by); g.lineTo(ex, ey); g.stroke();
          g.strokeStyle = hi; g.lineWidth = 0.9;
          g.beginPath(); g.moveTo(cx, by - 0.6); g.lineTo(cx + Math.cos(a) * 8, by + Math.sin(a) * 7.6); g.stroke();
        }
        g.strokeStyle = lo2; g.lineWidth = 0.8;
        g.beginPath(); g.arc(cx, by, 8.6, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
      };
      fan(11, 10.5); fan(0, 21.5); fan(22, 21.5); fan(11, 32.5);
      break;
    }
    case 'granny': {
      g.fillStyle = colour2; g.fillRect(0, 0, T, T);
      g.fillStyle = shade(colour2, -0.12); g.fillRect(0, 12, T, 2); g.fillRect(12, 0, 2, T);
      for (const [x, y] of [[1.5, 1.5], [15.5, 1.5], [1.5, 15.5], [15.5, 15.5]] as const) {
        for (let k = 0; k < 3; k++) {
          g.fillStyle = lo; g.beginPath(); g.ellipse(x + 1.6 + k * 3.2, y + 4.4, 1.5, 4.2, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = base; g.beginPath(); g.ellipse(x + 1.3 + k * 3.2, y + 4, 1.1, 3.6, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = hi; g.beginPath(); g.ellipse(x + 1 + k * 3.2, y + 2.6, 0.5, 1.6, 0, 0, Math.PI * 2); g.fill();
        }
      }
      break;
    }
    case 'rib':
      for (let x = 0; x < T; x += 5) {
        g.fillStyle = lo; g.fillRect(x, 0, 1.6, T);
        g.fillStyle = hi; g.fillRect(x + 2, 0, 1.3, T);
        for (let y = 0; y < T; y += 3.3) { g.strokeStyle = lo2; g.lineWidth = 0.4; g.beginPath(); g.moveTo(x + 2, y); g.lineTo(x + 4.5, y + 1.6); g.stroke(); }
      }
      break;
    case 'mesh': {
      // an open diamond net: chain loops meeting at single crochet knots, the body shows through
      g.clearRect(0, 0, T, T);
      const net = (w: number, col: string) => {
        g.strokeStyle = col; g.lineWidth = w;
        g.beginPath();
        g.moveTo(0, T / 2); g.quadraticCurveTo(T / 4, T / 2 - 1.2, T / 2, 0);
        g.moveTo(T / 2, 0); g.quadraticCurveTo(T * 0.75, T / 2 - 1.2, T, T / 2);
        g.moveTo(0, T / 2); g.quadraticCurveTo(T / 4, T / 2 + 1.2, T / 2, T);
        g.moveTo(T / 2, T); g.quadraticCurveTo(T * 0.75, T / 2 + 1.2, T, T / 2);
        g.stroke();
      };
      net(2.2, lo); net(1.3, base); net(0.45, hi);
      for (const [x, y] of [[0, T / 2], [T, T / 2], [T / 2, 0], [T / 2, T]] as const) { g.fillStyle = lo; g.beginPath(); g.arc(x, y, 1.5, 0, Math.PI * 2); g.fill(); g.fillStyle = base; g.beginPath(); g.arc(x - 0.3, y - 0.3, 1, 0, Math.PI * 2); g.fill(); }
      break;
    }
    case 'bobble':
      for (const [x, y] of [[2.5, 2.5], [7.5, 7.5]] as const) {
        const gr = g.createRadialGradient(x - 0.8, y - 0.8, 0.2, x, y, 2.6);
        gr.addColorStop(0, hi); gr.addColorStop(0.6, base); gr.addColorStop(1, lo2);
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, 2.4, 0, Math.PI * 2); g.fill();
      }
      break;
    case 'stripes':
      g.fillStyle = colour2; g.fillRect(0, 8, T, 8);
      for (const [y, col] of [[0, colour], [8, colour2]] as const) {
        const a = shade(col, -0.3), b = shade(col, 0.3);
        for (let x = 0; x < T; x += 4) {
          g.strokeStyle = a; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y + 1); g.lineTo(x + 2, y + 6); g.lineTo(x + 4, y + 1); g.stroke();
          g.strokeStyle = b; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x + 0.3, y + 0.8); g.lineTo(x + 2, y + 5.4); g.lineTo(x + 3.7, y + 0.8); g.stroke();
        }
      }
      break;
    default: {
      // plain: a soft cotton grain so it still reads as yarn
      for (let i = 0; i < 18; i++) { g.fillStyle = i % 2 ? hi : lo; g.globalAlpha = 0.12; g.fillRect(Math.random() * T, Math.random() * T, 1.4, 0.6); }
      g.globalAlpha = 1;
    }
  }
  tiles.set(key, c);
  return c;
}

const urls = new Map<string, string>();
export const tileURL = (pattern: string, colour: string, colour2?: string) => {
  const k = `${pattern}|${colour}|${colour2}`;
  let u = urls.get(k);
  if (!u) { u = tile(pattern, colour, colour2).toDataURL(); urls.set(k, u); }
  return u;
};

/** The finished design (fills under lines), at RES pixels per unit, transparent elsewhere. */
export function renderDesign(f: Figure, strokes: DesignStroke[], fills: DesignFill[], target?: HTMLCanvasElement, res = RES) {
  const RES = res;
  const c = target ?? document.createElement('canvas');
  c.width = Math.round(f.W * RES); c.height = Math.round(PAGE_H * RES);
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, c.width, c.height);
  const key = strokesKey(strokes);
  const cx = centreX(f);
  const tmp = document.createElement('canvas');
  tmp.width = c.width; tmp.height = c.height;
  const tg = tmp.getContext('2d')!;
  for (const fl of fills) {
    const spots = fl.mirror ? [[fl.x, fl.y], [2 * cx - fl.x, fl.y]] : [[fl.x, fl.y]];
    for (const [x, y] of spots) {
      const m = fillMask(f, strokes, x, y, key);
      if (!m) continue;
      tg.globalCompositeOperation = 'source-over';
      tg.clearRect(0, 0, tmp.width, tmp.height);
      const t = tile(fl.pattern, fl.colour, fl.colour2);
      const pat = tg.createPattern(t, 'repeat')!;
      pat.setTransform(new DOMMatrix().scale((RES / 4) * 1.35, (RES / 4) * 1.35)); // a touch larger than life, so stitches read on a phone
      tg.fillStyle = pat;
      tg.fillRect(0, 0, tmp.width, tmp.height);
      tg.globalCompositeOperation = 'destination-in';
      tg.imageSmoothingEnabled = true;
      tg.drawImage(m, 0, 0, tmp.width, tmp.height);
      g.drawImage(tmp, 0, 0);
    }
  }
  g.save();
  g.scale(RES, RES);
  for (const s of allStrokes(strokes, cx)) {
    g.fillStyle = s.colour;
    g.globalAlpha = s.tool === 'marker' ? 0.35 : 1;
    g.fill(path(s));
  }
  g.restore();
  return c;
}

/** Ready-made starting outlines, shaped to this figure. Each is a list of lines (drawn with mirror). */
export function starter(f: Figure, kind: string): DesignStroke[] {
  const cx = centreX(f);
  const yOf = (h: number) => toPage(f, 0, h * f.H)[1];
  const w = (h: number) => widthAt(f, (h * f.H - f.bounds.y0) / (f.bounds.y1 - f.bounds.y0));
  // densified so the pen outline is even; pressure 0.6 keeps the line a steady weight
  const line = (pts: [number, number][]): DesignStroke => {
    const out: [number, number, number][] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 4));
      for (let k = 0; k < n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n, 0.6]);
    }
    const [lx, ly] = pts[pts.length - 1];
    out.push([lx, ly, 0.6]);
    return { points: out, colour: '#1F1612', size: 3.4, tool: 'pen', mirror: true };
  };
  const half = (pts: [number, number][]) => line(pts.map(([dx, y]) => [cx - dx, y] as [number, number]));
  // landmarks as fractions of height (adult proportions; children scale with the figure)
  const bust = 0.72, under = 0.685, waist = 0.62, hip = 0.52, crotch = 0.47, thigh = 0.42, knee = 0.29, shoulder = 0.815, arm = 0.765;
  const sw = w(arm) * 0.98;
  switch (kind) {
    case 'bikini': {
      const cup = w(bust) * 0.9;
      return [
        half([[3, yOf(under)], [cup * 0.95, yOf(under)], [cup * 0.55, yOf(bust + 0.06)], [3, yOf(under)]]),
        half([[cup * 0.55, yOf(bust + 0.06)], [cup * 0.42, yOf(shoulder + 0.03)]]),
        half([[0, yOf(hip + 0.01)], [w(hip) * 0.98, yOf(hip + 0.02)], [w(crotch + 0.02) * 0.5, yOf(crotch + 0.005)], [0, yOf(crotch - 0.005)]]),
      ];
    }
    case 'crop':
      return [half([[0, yOf(shoulder - 0.005)], [sw * 0.42, yOf(shoulder + 0.005)], [sw, yOf(arm)], [w(bust) * 1.05, yOf(bust)], [w(under) * 1.05, yOf(under - 0.02)], [0, yOf(under - 0.02)]])];
    case 'skirt':
      return [half([[0, yOf(waist)], [w(waist) * 1.04, yOf(waist)], [w(hip) * 1.08, yOf(hip)], [w(hip) * 1.32, yOf(knee)], [0, yOf(knee - 0.01)]])];
    case 'dress':
      return [half([[0, yOf(shoulder - 0.02)], [sw * 0.5, yOf(shoulder)], [sw, yOf(arm)], [w(bust) * 1.06, yOf(bust)], [w(waist) * 1.05, yOf(waist)], [w(hip) * 1.1, yOf(hip)], [w(hip) * 1.36, yOf(knee)], [0, yOf(knee - 0.01)]])];
    case 'shorts': {
      const tw = w(thigh);
      return [half([[0, yOf(waist)], [w(waist) * 1.04, yOf(waist)], [w(hip) * 1.08, yOf(hip)], [tw * 1.45, yOf(thigh - 0.01)], [tw * 0.32, yOf(thigh - 0.01)], [6, yOf(crotch - 0.01)], [0, yOf(crotch - 0.01)]])];
    }
    case 'cardigan':
      return [half([[8, yOf(shoulder - 0.01)], [sw * 0.45, yOf(shoulder)], [sw * 1.02, yOf(arm)], [w(bust) * 1.12, yOf(bust)], [w(hip) * 1.15, yOf(hip + 0.02)], [12, yOf(hip + 0.02)], [8, yOf(shoulder - 0.01)]])];
    default:
      return [];
  }
}
export const STARTERS = [
  { id: 'bikini', name: 'Bikini' }, { id: 'crop', name: 'Crop top' }, { id: 'skirt', name: 'Skirt' },
  { id: 'dress', name: 'Dress' }, { id: 'shorts', name: 'Shorts' }, { id: 'cardigan', name: 'Cardigan' },
];
