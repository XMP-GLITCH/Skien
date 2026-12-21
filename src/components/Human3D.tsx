import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import FigureWait from './FigureWait';
import { prettyIn } from '../lib/measure';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { labelFor, type Age, type Body, type Build } from '../presets';

/*
 * A realistic human figure (MakeHuman base body, CC0) with measuring tapes that follow the real surface.
 * Tapes are found by slicing the mesh with planes at the places a tailor measures.
 * Units: centimetres. y up, the figure faces +z, its left side is +x (the viewer's right).
 */

type Meta = { vertexCount: number; indexCount: number; figures: Record<string, { joints: Record<string, number[]>; height: number }> };
// One small file per figure, so a screen only fetches the body it shows (cached for offline after).
let metaP: Promise<Meta> | null = null;
let indexP: Promise<ArrayBuffer> | null = null;
const figP = new Map<string, Promise<ArrayBuffer>>();
const getBuf = (u: string) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.arrayBuffer(); });
export const loadMeta = () => (metaP ??= fetch('/models/body.json').then((r) => r.json()));
const loadIndex = () => (indexP ??= getBuf('/models/body-index.bin'));
const loadFigure = (name: string) => { let p = figP.get(name); if (!p) { p = getBuf(`/models/body-${name}.bin`); figP.set(name, p); } return p; };
/** Warm the cache ahead of time (called when the app is idle). */
export const prefetchFigure = (name: string) => Promise.all([loadMeta(), loadIndex(), loadFigure(name)]).catch(() => {});

export const figureName = (body: Body, age: Age, build: Build) =>
  age === 'adult' ? `${body}-adult${build === 'average' ? '' : `-${build}`}` : `${body}-${age}`;

// ---------- slicing ----------

type V3 = THREE.Vector3;
interface Mesh { pos: Float32Array; idx: Uint16Array; }
type Loop = V3[];

function slice(m: Mesh, p: V3, n: V3): Loop[] {
  const { pos, idx } = m;
  const nv = pos.length / 3;
  const d = new Float32Array(nv);
  for (let i = 0; i < nv; i++) d[i] = (pos[i * 3] - p.x) * n.x + (pos[i * 3 + 1] - p.y) * n.y + (pos[i * 3 + 2] - p.z) * n.z;
  const pts = new Map<string, V3>();
  const adj = new Map<string, string[]>();
  const key = (a: number, b: number) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  const point = (a: number, b: number) => {
    const k = key(a, b);
    let v = pts.get(k);
    if (!v) {
      const t = d[a] / (d[a] - d[b]);
      v = new THREE.Vector3(
        pos[a * 3] + (pos[b * 3] - pos[a * 3]) * t,
        pos[a * 3 + 1] + (pos[b * 3 + 1] - pos[a * 3 + 1]) * t,
        pos[a * 3 + 2] + (pos[b * 3 + 2] - pos[a * 3 + 2]) * t,
      );
      pts.set(k, v);
    }
    return k;
  };
  const link = (a: string, b: string) => {
    if (a === b) return;
    (adj.get(a) ?? adj.set(a, []).get(a)!).push(b);
    (adj.get(b) ?? adj.set(b, []).get(b)!).push(a);
  };
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const s = [a, b, c];
    const cross: string[] = [];
    for (let e = 0; e < 3; e++) {
      const i = s[e], j = s[(e + 1) % 3];
      if ((d[i] > 0) !== (d[j] > 0)) cross.push(point(i, j));
    }
    if (cross.length === 2) link(cross[0], cross[1]);
  }
  const seen = new Set<string>();
  const loops: Loop[] = [];
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const loop: V3[] = [];
    let prev = '', cur = start;
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      loop.push(pts.get(cur)!);
      const next = (adj.get(cur) ?? []).find((x) => x !== prev && !seen.has(x));
      prev = cur;
      cur = next as string;
    }
    if (loop.length > 6) loops.push(loop);
  }
  return loops;
}

const centroid = (l: Loop) => l.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / l.length);
const perimeter = (l: Loop) => l.reduce((s, p, i) => s + p.distanceTo(l[(i + 1) % l.length]), 0);
const UP = new THREE.Vector3(0, 1, 0);
const hslice = (m: Mesh, y: number) => slice(m, new THREE.Vector3(0, y, 0), UP);

/** The horizontal loop around the trunk (it surrounds the body's centre line). */
function trunk(m: Mesh, y: number, zc: number) {
  const loops = hslice(m, y);
  let best: Loop | null = null;
  for (const l of loops) {
    // point-in-polygon test for (0, zc) in the xz plane
    let inside = false;
    for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
      const a = l[i], b = l[j];
      if ((a.z > zc) !== (b.z > zc) && 0 < ((b.x - a.x) * (zc - a.z)) / (b.z - a.z) + a.x) inside = !inside;
    }
    if (inside && (!best || perimeter(l) > perimeter(best))) best = l;
  }
  return best;
}

function nearestLoop(loops: Loop[], p: V3) {
  let best: Loop | null = null, bd = 1e9;
  for (const l of loops) { const d = centroid(l).distanceTo(p); if (d < bd) { bd = d; best = l; } }
  return best;
}

/** Where a loop crosses the vertical plane x = X, on the front (+z) or back (-z). */
function crossX(l: Loop, X: number, front: boolean) {
  let best: V3 | null = null;
  for (let i = 0; i < l.length; i++) {
    const a = l[i], b = l[(i + 1) % l.length];
    if ((a.x - X) * (b.x - X) <= 0 && a.x !== b.x) {
      const p = a.clone().lerp(b, (X - a.x) / (b.x - a.x));
      if (!best || (front ? p.z > best.z : p.z < best.z)) best = p;
    }
  }
  return best;
}

const extreme = (l: Loop, f: (p: V3) => number) => l.reduce((a, b) => (f(b) > f(a) ? b : a));
const range = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

/** Push points a little off the skin so the tape sits on top of it. */
function lift(points: V3[], from: (p: V3) => V3, by: number) {
  return points.map((p) => { const c = from(p); const dir = p.clone().sub(c); dir.y = dir.y * 0.2; return p.clone().add(dir.normalize().multiplyScalar(by)); });
}

function resample(l: Loop, n: number, closed: boolean) {
  const curve = new THREE.CatmullRomCurve3(l, closed, 'centripetal');
  return curve.getSpacedPoints(n).slice(0, closed ? n : n + 1);
}

export interface Tape { key: string; points: V3[]; closed: boolean; anchorSide: 'right' | 'left' }
export interface Landmarks { crotch: number; waist: number; hips: number; bust: number; underbust: number; shoulderY: number; zc: number; H: number; bustX: number; hipX: number }

function buildTapes(m: Mesh, J: Record<string, number[]>, H: number, female: boolean, adult: boolean): { tapes: Tape[]; lm: Landmarks } {
  const j = (k: string) => new THREE.Vector3(...(J[k] ?? [0, 0, 0]));
  const s = H / 165; // scale for little bodies
  const zc = (j('pelvis').z + j('spine-3').z) / 2;
  const shoulderY = (j('l-shoulder').y + j('r-shoulder').y) / 2;
  const hipJ = (j('l-upper-leg').y + j('r-upper-leg').y) / 2;

  // crotch: where the trunk splits into two legs
  let lo = hipJ - 25 * s, hi = j('pelvis').y;
  for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; if (trunk(m, mid, zc)) hi = mid; else lo = mid; }
  const crotch = hi;

  const scan = (a: number, b: number, n: number, score: (l: Loop, y: number) => number) => {
    let by = a, bs = -1e9;
    for (const y of range(a, b, n)) { const l = trunk(m, y, zc); if (!l) continue; const sc = score(l, y); if (sc > bs) { bs = sc; by = y; } }
    return by;
  };
  const top = shoulderY - (shoulderY - crotch) * 0.22;
  const waist = scan(crotch + (shoulderY - crotch) * 0.25, crotch + (shoulderY - crotch) * 0.7, 26, (l) => -perimeter(l));
  // hips: fullest part of the seat, seen from the side (not the thigh join)
  const hips = scan(crotch + 3 * s, waist - 0.25 * (waist - crotch), 24, (l) => -extreme(l, (p) => -p.z).z);
  let bust: number;
  let bustX = 0.4 * j('l-shoulder').x;
  if (female && adult) {
    bust = scan(waist + 6 * s, top, 26, (l) => extreme(l, (p) => p.z).z);
    const l = trunk(m, bust, zc);
    if (l) bustX = Math.abs(extreme(l, (p) => p.z).x) || bustX;
  } else {
    bust = shoulderY - (shoulderY - waist) * 0.36;
  }
  const underbust = female && adult ? scan(Math.max(waist + 2 * s, bust - 0.065 * H), bust - 0.03 * H, 16, (l) => -extreme(l, (p) => p.z).z) : bust - (bust - waist) * 0.3;

  const hipL = trunk(m, hips, zc);
  const hipX = hipL ? Math.max(...hipL.map((p) => Math.abs(p.x))) : 0.2 * H;
  const tapes: Tape[] = [];
  const ring = (key: string, y: number) => {
    const l = trunk(m, y, zc);
    if (!l) return;
    const c = centroid(l);
    tapes.push({ key, closed: true, anchorSide: 'right', points: lift(resample(l, 90, true), () => c, 0.35 * s) });
  };
  ring('bust', bust);
  if (female && adult) ring('underbust', underbust);
  ring('waist', waist);
  if (adult) ring('highhip', waist + (hips - waist) * 0.5);
  ring('hips', hips);

  // neck and head
  const neckY = j('neck').y + 2.5 * s;
  const neckL = nearestLoop(hslice(m, neckY), j('neck'));
  if (neckL) { const c = centroid(neckL); tapes.push({ key: 'neck', closed: true, anchorSide: 'right', points: lift(resample(neckL, 60, true), () => c, 0.3 * s) }); }
  const topY = H;
  const eyeY = (j('l-eye').y + j('r-eye').y) / 2;
  const headY = eyeY + (topY - eyeY) * 0.3;
  const headL = nearestLoop(hslice(m, headY), j('head-2'));
  if (headL) { const c = centroid(headL); tapes.push({ key: 'head', closed: true, anchorSide: 'right', points: lift(resample(headL, 70, true), () => c, 0.35 * s) }); }

  // limbs: viewer's right arm = figure's left (+x); viewer's left leg = figure's right (-x)
  const sh = j('l-shoulder'), el = j('l-elbow'), wr = j('l-hand');
  const limbRing = (key: string, p: V3, dir: V3) => {
    const l = nearestLoop(slice(m, p, dir.clone().normalize()), p);
    if (!l) return;
    const c = centroid(l);
    tapes.push({ key, closed: true, anchorSide: 'right', points: lift(resample(l, 60, true), () => c, 0.3 * s) });
  };
  limbRing('upperarm', sh.clone().lerp(el, 0.45), el.clone().sub(sh));
  limbRing('wrist', wr.clone().lerp(el, 0.04), wr.clone().sub(el));
  if (adult) {
    const armDir = el.clone().sub(sh).normalize();
    let ah = nearestLoop(slice(m, sh.clone().add(armDir.clone().multiplyScalar(2.5 * s)), armDir), sh);
    const ua = tapes.find((t) => t.key === 'upperarm');
    if (ah && ua && perimeter(ah) > perimeter(ua.points) * 2.2) ah = null;
    if (ah) { const c = centroid(ah); tapes.push({ key: 'armhole', closed: true, anchorSide: 'right', points: lift(resample(ah, 60, true), () => c, 0.3 * s) }); }
  }
  const rk = j('r-knee'), rUp = j('r-upper-leg');
  const thighY = crotch - 3 * s;
  const thighL = nearestLoop(hslice(m, thighY), new THREE.Vector3(rUp.x, thighY, rUp.z));
  if (thighL) { const c = centroid(thighL); tapes.push({ key: 'thigh', closed: true, anchorSide: 'left', points: lift(resample(thighL, 70, true), () => c, 0.35 * s) }); }

  // lengths
  const lineOnTrunk = (ys: number[], pick: (l: Loop) => V3 | null) => {
    const out: V3[] = [];
    for (const y of ys) { const l = trunk(m, y, zc); if (!l) continue; const p = pick(l); if (p) { const c = centroid(l); out.push(lift([p], () => c, 0.45 * s)[0]); } }
    return out;
  };
  // shoulder width across the back, shoulder point to shoulder point
  {
    const y = shoulderY + 1.5 * s;
    const l = trunk(m, y, zc);
    if (l) {
      const sx = Math.abs(sh.x) + 1.5 * s;
      const pts = l.filter((p) => p.z < zc && Math.abs(p.x) <= sx).sort((a, b) => a.x - b.x);
      if (pts.length > 4) { const c = centroid(l); tapes.push({ key: 'shoulder', closed: false, anchorSide: 'right', points: lift(resample(pts, 40, false), () => c, 0.45 * s) }); }
    }
  }
  const nape = j('neck').y;
  const back = lineOnTrunk(range(nape - 1 * s, waist, 34), (l) => crossX(l, 0, false));
  if (back.length > 4) tapes.push({ key: 'backlength', closed: false, anchorSide: 'left', points: resample(back, 40, false) });
  if (adult) {
    const front = lineOnTrunk(range(nape - 2 * s, waist, 36), (l) => crossX(l, bustX, true));
    if (front.length > 4) tapes.push({ key: 'torso', closed: false, anchorSide: 'left', points: resample(front, 40, false) });
  }
  // side lengths: waist to knee on the figure's left side, waist to ankle on the right side
  const side = (sign: 1 | -1, toY: number) => {
    const pts: V3[] = lineOnTrunk(range(waist, crotch + 2 * s, 10), (l) => extreme(l, (p) => sign * p.x));
    const legJ = sign > 0 ? j('l-upper-leg') : rUp;
    for (const y of range(crotch - 1 * s, toY, 34)) {
      const l = nearestLoop(hslice(m, y), new THREE.Vector3(legJ.x, y, legJ.z));
      if (!l) continue;
      const c = centroid(l);
      pts.push(lift([extreme(l, (p) => sign * p.x)], () => c, 0.45 * s)[0]);
    }
    return pts;
  };
  const lk = j('l-knee'), ra = j('r-ankle');
  const wk = side(1, lk.y);
  if (wk.length > 4) tapes.push({ key: 'waistknee', closed: false, anchorSide: 'right', points: resample(wk, 50, false) });
  const wa = side(-1, ra.y);
  if (wa.length > 4) tapes.push({ key: 'waistankle', closed: false, anchorSide: 'left', points: resample(wa, 60, false) });
  // rise: from the navel, down between the legs, up to the back waist (centre line)
  {
    const mid = slice(m, new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 0));
    const l = nearestLoop(mid, new THREE.Vector3(0, crotch, zc));
    if (l) {
      const cut = waist - 0.5 * s;
      const startAt = l.findIndex((p) => p.y > cut);
      if (startAt >= 0) {
        const ring = [...l.slice(startAt), ...l.slice(0, startAt)];
        const run: V3[] = [];
        let started = false;
        for (const p of ring) {
          if (p.y <= cut) { run.push(p); started = true; } else if (started) break;
        }
        const minY = Math.min(...run.map((p) => p.y));
        if (run.length > 6 && minY < crotch + 2 * s) {
          const c = new THREE.Vector3(0, (cut + crotch) / 2 + 2 * s, zc);
          const pts = lift(run, () => c, 0.4 * s);
          if (pts[0].z < pts[pts.length - 1].z) pts.reverse();
          tapes.push({ key: 'rise', closed: false, anchorSide: 'left', points: resample(pts, 60, false) });
        }
      }
    }
  }
  // torso girth: over the right shoulder, down the front, between the legs and up the back
  {
    const ax = Math.abs(sh.x) * (adult ? 0.6 : 0.75), ay = shoulderY;
    const dx = ax, dy = ay - crotch;
    const normal = new THREE.Vector3(dy, -dx, 0).normalize();
    const loops = slice(m, new THREE.Vector3(0, crotch, zc), normal);
    const near = (l: Loop, y: number) => l.some((p) => Math.abs(p.y - y) < 3 * s);
    const l = loops.filter((x) => near(x, crotch) && near(x, ay)).sort((a, b) => perimeter(a) - perimeter(b))[0];
    if (l && Math.max(...l.map((p) => p.y)) < shoulderY + 0.07 * H) {
      const c = centroid(l);
      tapes.push({ key: 'torsogirth', closed: true, anchorSide: 'right', points: lift(resample(l, 110, true), () => c, 0.35 * s) });
    }
  }
  // inseam on the inside of the right leg
  {
    const pts: V3[] = [];
    for (const y of range(crotch - 1.5 * s, ra.y, 36)) {
      const l = nearestLoop(hslice(m, y), new THREE.Vector3(rk.x, y, rk.z));
      if (!l) continue;
      const c = centroid(l);
      pts.push(lift([extreme(l, (p) => p.x)], () => c, 0.45 * s)[0]);
    }
    if (pts.length > 4) tapes.push({ key: 'inseam', closed: false, anchorSide: 'left', points: resample(pts, 40, false) });
  }
  // arm length along the outside of the arm, shoulder to wrist
  {
    const pts: V3[] = [];
    const seg = (a: V3, b: V3, n: number) => {
      const dir = b.clone().sub(a).normalize();
      const out = new THREE.Vector3(-dir.y, dir.x, 0).normalize();
      if (out.x < 0) out.negate();
      for (const t of range(0, 1, n)) {
        const p = a.clone().lerp(b, t);
        const l = nearestLoop(slice(m, p, dir), p);
        if (!l) continue;
        const c = centroid(l);
        pts.push(lift([extreme(l, (q) => q.clone().sub(c).dot(out))], () => c, 0.45 * s)[0]);
      }
    };
    seg(sh.clone().lerp(el, 0.06), el, 12);
    seg(el, wr, 12);
    if (pts.length > 4) tapes.push({ key: 'armlength', closed: false, anchorSide: 'right', points: resample(pts, 40, false) });
  }
  // height: a straight line beside the body, floor to crown
  {
    const x = -(Math.abs(j('r-hand').x) + 8 * s);
    tapes.push({ key: 'height', closed: false, anchorSide: 'left', points: [new THREE.Vector3(x, 0, zc), new THREE.Vector3(x, H, zc)] });
  }
  // foot length along the outside of the right foot
  {
    const { pos } = m;
    let minZ = 1e9, maxZ = -1e9, xo = 0;
    for (let i = 0; i < pos.length; i += 3) {
      if (pos[i + 1] < ra.y * 0.55 && pos[i] < 0) {
        if (pos[i + 2] < minZ) minZ = pos[i + 2];
        if (pos[i + 2] > maxZ) maxZ = pos[i + 2];
        if (pos[i] < xo) xo = pos[i];
      }
    }
    if (maxZ > minZ) tapes.push({ key: 'foot', closed: false, anchorSide: 'left', points: [new THREE.Vector3(xo - 0.6 * s, 0.6 * s, minZ), new THREE.Vector3(xo - 0.6 * s, 0.6 * s, maxZ)] });
  }
  return { tapes, lm: { crotch, waist, hips, bust, underbust, shoulderY, zc, H, bustX, hipX } };
}

// ---------- garments (keeps the figure modest, like a fitting model) ----------
// Drawn per pixel in the shader, so the edges stay clean however coarse the mesh is.

function garmentMaterial(lm: Landmarks, female: boolean, age: Age) {
  const H = lm.H;
  const s = H / 165;
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#7f5136'), roughness: 0.6, metalness: 0 });
  const u = {
    gCrotch: { value: lm.crotch },
    gLegCut: { value: (age === 'infant' ? 0.075 : age === 'toddler' ? 0.06 : 0.035) * H },
    gTop: { value: age === 'adult' ? lm.hips + (lm.waist - lm.hips) * 0.4 : lm.waist + (lm.bust - lm.waist) * 0.08 },
    gHalfW: { value: lm.hipX + 0.6 * s },
    gVcut: { value: age === 'adult' ? 2.3 : 3.4 },
    gBraOn: { value: female && age === 'adult' ? 1 : 0 },
    gBraLo: { value: lm.underbust - 1.6 * s },
    gBraHi: { value: lm.bust + 0.052 * H },
    gBraW: { value: lm.bustX * 2.3 },
    gCloth: { value: new THREE.Color(age === 'infant' ? '#f5efe6' : '#e9ddcc') },
    gEdge: { value: 0.35 * Math.max(s, 0.5) },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBodyPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBodyPos = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vBodyPos;
uniform float gCrotch, gLegCut, gTop, gHalfW, gVcut, gBraOn, gBraLo, gBraHi, gBraW, gEdge;
uniform vec3 gCloth;
float band(float v, float lo, float hi) { return smoothstep(lo - gEdge, lo + gEdge, v) * (1.0 - smoothstep(hi - gEdge, hi + gEdge, v)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float y = vBodyPos.y; float ax = abs(vBodyPos.x);
  float brief = band(y, gCrotch - gLegCut, gTop) * (1.0 - smoothstep(gHalfW - gEdge, gHalfW + gEdge, ax));
  float cut = 1.2 + max(0.0, y - (gCrotch - gLegCut)) * gVcut;
  if (y < gCrotch) brief *= 1.0 - smoothstep(cut - gEdge, cut + gEdge, ax);
  float bra = gBraOn * band(y, gBraLo, gBraHi) * (1.0 - smoothstep(gBraW - gEdge, gBraW + gEdge, ax));
  diffuseColor.rgb = mix(diffuseColor.rgb, gCloth, clamp(max(brief, bra), 0.0, 1.0));
}`);
  };
  mat.customProgramCacheKey = () => `garment-${female}-${age}-${Math.round(H)}`;
  return mat;
}

// ---------- component ----------

type Built = { geo: THREE.BufferGeometry; tapes: Tape[]; H: number; mat: THREE.Material };
const builtCache = new Map<string, Built>();

/** Best side to look at each tape from (degrees: 0 front, 90 her left side, 180 back). */
const VIEW_FOR: Record<string, number> = {
  backlength: 180, shoulder: 180, rise: 40, torsogirth: 55, foot: 90,
  armhole: 35, upperarm: 35, wrist: 30, armlength: 30,
  thigh: -20, waistknee: 60, waistankle: -60, inseam: -15,
  head: 20, neck: 15, height: 0,
};

export default function Human3D({ values, unit, onPick, body, age, build, active, labels = 'all', focus = false }: {
  values: Record<string, string>; unit: 'cm' | 'in'; onPick: (key: string) => void; body: Body; age: Age; build: Build; active?: string | null;
  /** which labels to show: every tape, only measured ones (phones), or only the one being measured */
  labels?: 'all' | 'filled' | 'active';
  /** zoom and turn to the active tape */
  focus?: boolean;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const linesRef = useRef<SVGSVGElement>(null);
  const api = useRef<{ show: (name: string) => Promise<void>; paint: (v: Record<string, string>, a?: string | null) => void; view: (deg: number) => void; focusOn: (key: string | null, instant?: boolean) => void } | null>(null);
  const [ready, setReady] = useState(false);
  const [tapes, setTapes] = useState<Tape[]>([]);
  const [failed, setFailed] = useState(false);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;

  useEffect(() => {
    const el = wrap.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch { setFailed(true); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = 'h3-canvas';
    el.prepend(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(24, 1, 5, 3000);
    scene.add(new THREE.HemisphereLight(0xfff3e6, 0x8a6f5c, 1.3));
    const key = new THREE.DirectionalLight(0xffffff, 1.9);
    key.position.set(120, 260, 240);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xffe4cc, 0.9);
    rim.position.set(-200, 150, -220);
    scene.add(rim);

    const sc = document.createElement('canvas');
    sc.width = sc.height = 128;
    const sx = sc.getContext('2d')!;
    const grd = sx.createRadialGradient(64, 64, 2, 64, 64, 64);
    grd.addColorStop(0, 'rgba(60,35,20,0.38)');
    grd.addColorStop(1, 'rgba(60,35,20,0)');
    sx.fillStyle = grd;
    sx.fillRect(0, 0, 128, 128);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    scene.add(shadow);

    const tapeOn = new THREE.MeshStandardMaterial({ color: 0xe8b84a, roughness: 0.45 });
    const tapeOff = new THREE.MeshStandardMaterial({ color: 0xfffaf2, roughness: 0.6, transparent: true, opacity: 0.55 });
    const tapeAct = new THREE.MeshStandardMaterial({ color: 0xd9472f, roughness: 0.45, emissive: 0xff6a3d, emissiveIntensity: 0 });
    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });

    const figure = new THREE.Group();
    scene.add(figure);
    const tapeGroup = new THREE.Group();
    scene.add(tapeGroup);
    let curTapes: Tape[] = [];
    let tapeMeshes: { key: string; mesh: THREE.Mesh }[] = [];
    let hits: THREE.Mesh[] = [];
    let H = 165;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = false;
    controls.minPolarAngle = Math.PI * 0.42;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.rotateSpeed = 0.8;
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
    renderer.domElement.style.touchAction = 'pan-y';

    let w = 1, h = 1, fullDist = 600;
    let focused: string | null = null;
    const frame = (resetAngle: boolean) => {
      w = el.clientWidth || 320;
      h = el.clientHeight || 520;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const half = Math.max(H * 0.56, (H * 0.5) / camera.aspect * 0.85);
      const dist = half / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      controls.target.set(0, H * 0.5, 0);
      fullDist = dist;
      controls.minDistance = dist * 0.12;
      controls.maxDistance = dist * 1.2;
      if (resetAngle) camera.position.set(0, H * 0.52, dist);
      else {
        // keep the current angle and (if zoomed in) the current closeness; measure before moving
        const off = camera.position.clone().sub(controls.target);
        const r = off.length();
        if (r < 1) camera.position.set(0, H * 0.52, dist);
        else camera.position.copy(controls.target).add(off.multiplyScalar(Math.min(dist, r) / r));
      }
      controls.update();
    };

    // ---- labels (screen space, kept from overlapping) ----
    const proj = new THREE.Vector3();
    const toCam = new THREE.Vector3();
    const placeLabels = () => {
      const host = labelsRef.current;
      if (!host) return;
      const items: { el: HTMLElement; x: number; y: number; side: 'left' | 'right'; dim: boolean }[] = [];
      for (const t of curTapes) {
        const e = host.querySelector<HTMLElement>(`[data-k="${t.key}"]`);
        if (!e) continue;
        let bx = 0, by = 0, dim = false;
        const pts = t.points;
        if (t.closed) {
          let best = t.anchorSide === 'right' ? -1e9 : 1e9;
          for (const p of pts) {
            proj.copy(p).project(camera);
            const x = (proj.x * 0.5 + 0.5) * w;
            if (t.anchorSide === 'right' ? x > best : x < best) { best = x; by = (-proj.y * 0.5 + 0.5) * h; }
          }
          bx = best;
        } else {
          const mid = pts[Math.floor(pts.length / 2)];
          proj.copy(mid).project(camera);
          bx = (proj.x * 0.5 + 0.5) * w;
          by = (-proj.y * 0.5 + 0.5) * h;
          if (t.key !== 'height' && t.key !== 'foot' && t.key !== 'rise') {
            toCam.copy(camera.position).sub(mid).setY(0).normalize();
            const out = mid.clone().setY(0).normalize();
            dim = toCam.dot(out) < -0.15;
          }
        }
        items.push({ el: e, x: bx, y: by, side: t.anchorSide, dim });
      }
      // two tidy columns, one each side, with a thin line from every label to its tape
      let paths = '';
      const gap = 28;
      for (const sideName of ['left', 'right'] as const) {
        const col = items.filter((i) => i.side === sideName).sort((a, b) => a.y - b.y);
        if (!col.length) continue;
        const ys = col.map((c) => c.y);
        for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + gap);
        const over = ys[ys.length - 1] - (h - 64);
        if (over > 0) { ys[ys.length - 1] -= over; for (let i = ys.length - 2; i >= 0; i--) ys[i] = Math.min(ys[i], ys[i + 1] - gap); }
        for (let i = 0; i < ys.length; i++) ys[i] = Math.max(ys[i], 16);
        const edge = sideName === 'right' ? Math.max(...col.map((c) => c.x)) + 18 : Math.min(...col.map((c) => c.x)) - 18;
        col.forEach((it, i) => {
          const y = ys[i];
          const lw = it.el.offsetWidth || 90;
          const tx = sideName === 'right' ? Math.min(edge, w - lw - 6) : Math.max(edge, lw + 6);
          it.el.style.transform = `translate(${Math.round(tx)}px, ${Math.round(y - 12)}px) translateX(${sideName === 'right' ? '0' : '-100%'})`;
          it.el.style.opacity = it.dim ? '0.35' : '1';
          const cls = it.el.classList.contains('on') ? 'on' : it.el.classList.contains('has') ? 'has' : '';
          paths += `<path class="${cls}" d="M${it.x.toFixed(1)} ${it.y.toFixed(1)} L${(tx + (sideName === 'right' ? -6 : 6)).toFixed(1)} ${y.toFixed(1)}" opacity="${it.dim ? 0.3 : 1}"/><circle class="${cls}" cx="${it.x.toFixed(1)}" cy="${it.y.toFixed(1)}" r="2.2" opacity="${it.dim ? 0.3 : 1}"/>`;
        });
      }
      if (linesRef.current) linesRef.current.innerHTML = paths;
    };

    let raf = 0;
    const draw = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => { renderer.render(scene, camera); placeLabels(); });
    };
    controls.addEventListener('change', draw);

    const paint = (vals: Record<string, string>, act?: string | null) => {
      for (const { key: k, mesh } of tapeMeshes) {
        const filled = !!vals[k];
        mesh.material = act === k ? tapeAct : filled ? tapeOn : tapeOff;
        mesh.scale.setScalar(1);
      }
      draw();
    };

    const show = async (name: string) => {
      const [meta, ibuf, fbuf] = await Promise.all([loadMeta(), loadIndex(), loadFigure(name)]);
      const fig = meta.figures[name];
      if (!fig) return;
      let built = builtCache.get(name);
      if (!built) {
        const idx = new Uint16Array(ibuf, 0, meta.indexCount);
        const q = new Int16Array(fbuf, 0, meta.vertexCount * 3);
        const pos = new Float32Array(q.length);
        for (let i = 0; i < q.length; i++) pos[i] = q[i] / 100;
        const female = name.startsWith('female');
        const ageName: Age = name.includes('infant') ? 'infant' : name.includes('toddler') ? 'toddler' : 'adult';
        const { tapes, lm } = buildTapes({ pos, idx }, fig.joints, fig.height, female, ageName === 'adult');
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setIndex(new THREE.BufferAttribute(idx, 1));
        geo.computeVertexNormals();
        built = { geo, tapes, H: fig.height, mat: garmentMaterial(lm, female, ageName) };
        builtCache.set(name, built);
      }
      figure.clear();
      figure.add(new THREE.Mesh(built.geo, built.mat));
      tapeGroup.traverse((o) => { if ((o as THREE.Mesh).geometry && o !== tapeGroup) (o as THREE.Mesh).geometry.dispose(); });
      tapeGroup.clear();
      tapeMeshes = [];
      hits = [];
      const s = built.H / 165;
      for (const t of built.tapes) {
        const curve = new THREE.CatmullRomCurve3(t.points, t.closed, 'centripetal');
        const segs = t.points.length > 2 ? t.points.length * 2 : 8;
        const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, 0.32 * Math.max(s, 0.55), 6, t.closed), tapeOff);
        tapeGroup.add(mesh);
        tapeMeshes.push({ key: t.key, mesh });
        const hit = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(8, t.points.length), 2.4 * Math.max(s, 0.6), 5, t.closed), hitMat);
        hit.userData.key = t.key;
        tapeGroup.add(hit);
        hits.push(hit);
      }
      curTapes = built.tapes;
      const firstShow = H === 165 && !ready;
      H = built.H;
      shadow.scale.set(H * 0.42, H * 0.26, 1);
      frame(true);
      void firstShow;
      setTapes(built.tapes);
      setReady(true);
      draw();
    };

    // ---- camera motion ----
    // Every move is one continuous "camera operator" gesture: ease out of where we are,
    // pull back a little when turning or travelling far (so we never swing through the body),
    // turn, then settle in. Longer journeys take a little longer; small hops stay quick.
    const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
    let flyRaf = 0, spinRaf = 0, pulseRaf = 0;
    let flying = false;
    const setFlying = (on: boolean) => { flying = on; el.classList.toggle('flying', on); };

    const fly = (target: THREE.Vector3, azDeg: number, dist: number, onDone?: () => void, quiet = false, instant = false) => {
      cancelAnimationFrame(flyRaf);
      cancelAnimationFrame(spinRaf);
      const fromT = controls.target.clone();
      const d0 = camera.position.clone().sub(fromT);
      const r0 = Math.hypot(d0.x, d0.z), y0 = d0.y;
      const a0 = Math.atan2(d0.x, d0.z);
      let a1 = THREE.MathUtils.degToRad(azDeg);
      while (a1 - a0 > Math.PI) a1 -= Math.PI * 2;
      while (a1 - a0 < -Math.PI) a1 += Math.PI * 2;
      const turn = Math.abs(a1 - a0) / Math.PI;               // 0..1
      const travel = Math.min(1, fromT.distanceTo(target) / H); // 0..1
      const zoom = Math.abs(Math.log(Math.max(dist, 1) / Math.max(r0, 1))); // how much closer/further
      const dur = reduce() || instant ? 0 : Math.min(1150, 360 + turn * 420 + travel * 380 + zoom * 120);
      // pull back mid-way, more for bigger turns and journeys, never past the full-body view
      const lift = Math.min(fullDist * 1.02, Math.max(r0, dist) + fullDist * (0.32 * turn + 0.45 * travel)) - Math.max(r0, dist);
      const y1 = H * 0.02;
      const start = performance.now();
      if (!quiet && dur) setFlying(true);
      const step = () => {
        const u = dur ? Math.min(1, (performance.now() - start) / dur) : 1;
        const e = easeInOut(u);
        // turning starts a beat after the pull-back and lands a beat before the push-in
        const ea = easeInOut(Math.min(1, Math.max(0, (u - 0.08) / 0.84)));
        controls.target.lerpVectors(fromT, target, e);
        const r = r0 + (dist - r0) * e + Math.max(0, lift) * Math.sin(Math.PI * u);
        const a = a0 + (a1 - a0) * ea;
        const yy = y0 + (y1 - y0) * e;
        camera.position.set(controls.target.x + Math.sin(a) * r, controls.target.y + yy, controls.target.z + Math.cos(a) * r);
        camera.lookAt(controls.target);
        draw();
        if (u < 1) flyRaf = requestAnimationFrame(step);
        else { controls.update(); setFlying(false); draw(); onDone?.(); }
      };
      step();
    };

    // Front / side / back buttons: turn in place at the current distance.
    const view = (deg: number) => {
      const d = camera.position.clone().sub(controls.target);
      fly(controls.target.clone(), deg, Math.hypot(d.x, d.z), undefined, true);
    };

    // A soft glow on the tape once the camera has arrived, so the eye lands on it.
    const pulse = () => {
      cancelAnimationFrame(pulseRaf);
      if (reduce()) return;
      const start = performance.now();
      const step = () => {
        const u = Math.min(1, (performance.now() - start) / 700);
        tapeAct.emissiveIntensity = 0.85 * Math.sin(Math.PI * easeOut(u));
        draw();
        if (u < 1) pulseRaf = requestAnimationFrame(step); else { tapeAct.emissiveIntensity = 0; draw(); }
      };
      step();
    };

    // Let a flick keep turning the figure and slow down naturally, like a turntable.
    let samples: { a: number; t: number }[] = [];
    let dragging = false;
    const az = () => { const d = camera.position.clone().sub(controls.target); return Math.atan2(d.x, d.z); };
    controls.addEventListener('start', () => { dragging = true; cancelAnimationFrame(spinRaf); cancelAnimationFrame(flyRaf); setFlying(false); samples = []; });
    controls.addEventListener('change', () => { if (dragging) { samples.push({ a: az(), t: performance.now() }); if (samples.length > 6) samples.shift(); } });
    controls.addEventListener('end', () => {
      dragging = false;
      const now = performance.now();
      const recent = samples.filter((x) => now - x.t < 90);
      if (recent.length < 2 || reduce()) return;
      let da = recent[recent.length - 1].a - recent[0].a;
      if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
      let v = da / Math.max(16, recent[recent.length - 1].t - recent[0].t); // rad per ms
      if (Math.abs(v) < 0.0004) return;
      v = Math.max(-0.006, Math.min(0.006, v));
      let last = now;
      const spin = () => {
        const t = performance.now(), dt = t - last; last = t;
        v *= Math.exp(-dt / 260);
        const d = camera.position.clone().sub(controls.target);
        const r = Math.hypot(d.x, d.z);
        const a = Math.atan2(d.x, d.z) + v * dt;
        camera.position.set(controls.target.x + Math.sin(a) * r, camera.position.y, controls.target.z + Math.cos(a) * r);
        camera.lookAt(controls.target);
        draw();
        if (Math.abs(v) > 0.00004) spinRaf = requestAnimationFrame(spin); else controls.update();
      };
      spinRaf = requestAnimationFrame(spin);
    });

    // Tap a tape to measure it.
    const ray = new THREE.Raycaster();
    let down: { x: number; y: number; t: number } | null = null;
    renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    renderer.domElement.addEventListener('pointerup', (e) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8 || performance.now() - down.t > 450) return;
      const r = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = ray.intersectObjects(hits, false)[0];
      if (hit) pickRef.current(hit.object.userData.key);
    });

    // Zoom in on one tape and turn to the side it is easiest to see from.
    const focusOn = (k: string | null, instant = false) => {
      focused = k;
      const done = instant ? undefined : pulse;
      const t = k ? curTapes.find((x) => x.key === k) : null;
      if (!t || k === 'height') { fly(new THREE.Vector3(0, H * 0.5, 0), 0, fullDist, t ? done : undefined, false, instant); return; }
      const box = new THREE.Box3().setFromPoints(t.points);
      const c = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const target = new THREE.Vector3(c.x * 0.6, c.y, c.z * 0.4);
      const half = Math.max(size.y / 2, Math.max(size.x, size.z) / 2 / camera.aspect) + H * 0.09;
      const dist = Math.min(fullDist, Math.max(half / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), fullDist * 0.16));
      fly(target, VIEW_FOR[k!] ?? 15, dist, done, false, instant);
    };

    const ro = new ResizeObserver(() => { if (flying) return; frame(false); if (focused) focusOn(focused, true); draw(); });
    ro.observe(el);

    api.current = { show, paint, view, focusOn };
    (el as any).__cam = { camera, controls };
    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(flyRaf);
      cancelAnimationFrame(spinRaf);
      cancelAnimationFrame(pulseRaf);
      ro.disconnect();
      controls.dispose();
      tapeGroup.traverse((o) => { if ((o as THREE.Mesh).geometry && o !== tapeGroup) (o as THREE.Mesh).geometry.dispose(); });
      renderer.dispose();
      renderer.domElement.remove();
      api.current = null;
    };
  }, []);

  const name = figureName(body, age, build);
  useEffect(() => {
    let alive = true;
    api.current?.show(name).then(() => { if (!alive) return; api.current?.paint(values, active); if (focus && shownOnce.current) api.current?.focusOn(active ?? null); }).catch(() => setFailed(true));
    return () => { alive = false; };
  }, [name]);
  useEffect(() => { api.current?.paint(values, active); }, [values, active, ready]);
  const shownOnce = useRef(false);
  useEffect(() => {
    if (!ready || !focus) return;
    if (shownOnce.current) { api.current?.focusOn(active ?? null); return; }
    // first time: hold the whole figure for a beat, then glide in
    const t = setTimeout(() => { shownOnce.current = true; api.current?.focusOn(active ?? null); }, 260);
    return () => clearTimeout(t);
  }, [active, focus, ready]);

  if (failed) return null;
  const mark = unit === 'in' ? '"' : ' cm';
  return (
    <div className="human3d" ref={wrap}>
      <FigureWait gone={ready} />
      <svg className="h3-lines" ref={linesRef} aria-hidden="true" />
      <div className="b3-labels" ref={labelsRef}>
        {tapes.filter((t) => labels === 'all' || t.key === active || (labels === 'filled' && values[t.key])).map((t) => {
          const v = values[t.key];
          return (
            <button key={t.key} data-k={t.key} className={`h3-label ${v ? 'has' : ''} ${active === t.key ? 'on' : ''}`} onClick={() => onPick(t.key)}>
              <span>{labelFor(t.key, body, age)}</span>
              {v && <strong>{t.key === 'cup' ? v : unit === 'in' ? prettyIn(v) : v}{t.key === 'cup' ? '' : mark}</strong>}
            </button>
          );
        })}
      </div>
      <div className="h3-views">
        <button onClick={() => api.current?.view(0)}>Front</button>
        <button onClick={() => api.current?.view(90)}>Side</button>
        <button onClick={() => api.current?.view(180)}>Back</button>
      </div>
    </div>
  );
}
