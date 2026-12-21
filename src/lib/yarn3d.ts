import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * A wound ball of yarn, built from real strands.
 * Patches of parallel wraps cross each other like a hand-wound ball; every strand is a tube
 * with a two-ply twist painted along it, and the material has a fabric sheen so it catches
 * light like cotton instead of plastic. Geometry is built once and shared.
 */

export const YARN_PALETTE = ['#C8553D', '#8A9A5B', '#E3B448', '#7A93AC', '#8E4A5A', '#D98E6A', '#5E7D6E', '#B9799A'];

export function yarnColourFor(id: string, colours?: string[]) {
  if (colours && colours.length) return colours[0];
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return YARN_PALETTE[Math.abs(h) % YARN_PALETTE.length];
}

/** Mix a colour toward paper, for the soft card behind a ball. */
export function tint(hex: string, amount = 0.8, paper = '#FBF8F3') {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = p(hex.length === 4 ? '#' + [...hex.slice(1)].map((c) => c + c).join('') : hex), b = p(paper);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, '0')).join('');
}

function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Paint a two-ply twist along a tube, as vertex shading. */
function twist(geo: THREE.TubeGeometry, tubular: number, radial: number, cycles: number, base = 1) {
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const t = Math.floor(i / (radial + 1)), r = i % (radial + 1);
    const phase = (t / tubular) * cycles + (r / radial) * 2;
    const s = 0.5 + 0.5 * Math.cos(phase * Math.PI * 2);
    const shade = base * (0.74 + 0.26 * Math.pow(s, 0.6));
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = shade;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

let shared: { ball: THREE.BufferGeometry; tail: THREE.BufferGeometry } | null = null;

export function yarnGeometry() {
  if (shared) return shared;
  const rand = mulberry32(11);
  const parts: THREE.BufferGeometry[] = [];

  const core = new THREE.SphereGeometry(0.93, 36, 24);
  const cc = new Float32Array(core.attributes.position.count * 3).fill(0.32);
  core.setAttribute('color', new THREE.BufferAttribute(cc, 3));
  core.deleteAttribute('uv');
  parts.push(core);

  // A hand-wound ball is made of bands: a dozen strands laid side by side, wrapped around,
  // then the ball is turned and the next band goes on top at a new angle.
  const bands = 16, perBand = 10, TUB = 76, RAD = 4, tubeR = 0.031, gap = 0.061;
  for (let b = 0; b < bands; b++) {
    const axis = new THREE.Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize();
    const u = new THREE.Vector3().crossVectors(axis, Math.abs(axis.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
    const v = new THREE.Vector3().crossVectors(axis, u).normalize();
    const R = 0.952 + b * 0.0056;
    const off = rand() * Math.PI * 2;
    for (let k = 0; k < perBand; k++) {
      const h = (k - (perBand - 1) / 2) * gap + (rand() - 0.5) * 0.012;
      const r = Math.sqrt(Math.max(0.01, R * R - h * h));
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < 64; i++) {
        const t = off + (i / 64) * Math.PI * 2;
        const w = 1 + 0.004 * Math.sin(t * 7 + k * 1.7 + b);
        pts.push(axis.clone().multiplyScalar(h).add(u.clone().multiplyScalar(Math.cos(t) * r * w)).add(v.clone().multiplyScalar(Math.sin(t) * r * w)));
      }
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), TUB, tubeR, RAD, true);
      tube.deleteAttribute('uv');
      parts.push(twist(tube, TUB, RAD, 58, 0.9 + rand() * 0.12));
    }
  }
  const ball = mergeGeometries(parts, false)!;

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.52, -0.78, 0.42), new THREE.Vector3(0.86, -0.98, 0.62), new THREE.Vector3(1.22, -1.07, 0.5),
    new THREE.Vector3(1.6, -1.08, 0.72), new THREE.Vector3(1.95, -1.08, 0.55),
  ]);
  const tail = twist(new THREE.TubeGeometry(tailCurve, 80, 0.031, 4, false), 80, 4, 46, 1);
  tail.deleteAttribute('uv');
  shared = { ball, tail };
  return shared;
}

export function yarnMaterial(colour: string) {
  const c = new THREE.Color(colour);
  const sheen = c.clone().lerp(new THREE.Color('#ffffff'), 0.3);
  return new THREE.MeshPhysicalMaterial({
    color: c, vertexColors: true, roughness: 0.9, metalness: 0,
    sheen: 0.7, sheenRoughness: 0.5, sheenColor: sheen,
  });
}

let shadowTex: THREE.Texture | null = null;
export function softShadow() {
  if (shadowTex) return shadowTex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(31,22,18,0.42)');
  gr.addColorStop(0.55, 'rgba(31,22,18,0.14)');
  gr.addColorStop(1, 'rgba(31,22,18,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  shadowTex = new THREE.CanvasTexture(cv);
  return shadowTex;
}

/** A lit little studio: soft room light, a warm key from the top left, a shadow on the floor. */
export function makeStage(renderer: THREE.WebGLRenderer, colour: string) {
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  scene.environmentIntensity = 0.6;
  const key = new THREE.DirectionalLight('#fff4e6', 2.1);
  key.position.set(-3, 4, 5);
  scene.add(key);
  const rim = new THREE.DirectionalLight('#ffffff', 0.9);
  rim.position.set(4, 2, -3);
  scene.add(rim);

  const { ball, tail } = yarnGeometry();
  const mat = yarnMaterial(colour);
  const yarn = new THREE.Group();
  const ballMesh = new THREE.Mesh(ball, mat);
  yarn.add(ballMesh);
  scene.add(yarn);
  const tailMesh = new THREE.Mesh(tail, mat);
  scene.add(tailMesh);

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: softShadow(), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.1;
  scene.add(shadow);

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(0.1, 0.55, 5.6);
  camera.lookAt(0.12, -0.1, 0);

  const setColour = (hex: string) => {
    mat.color.set(hex);
    mat.sheenColor.set(new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.3));
  };
  const dispose = () => { mat.dispose(); (shadow.material as THREE.Material).dispose(); shadow.geometry.dispose(); scene.environment?.dispose(); };
  return { scene, camera, yarn, tailMesh, shadow, mat, setColour, dispose };
}

export const hasWebGL = (() => {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
})();

/* ---------- snapshots: one renderer draws every card's ball, once per colour ---------- */
let snap: { renderer: THREE.WebGLRenderer; stage: ReturnType<typeof makeStage> } | null = null;
const cache = new Map<string, Promise<string>>();
let queue: Promise<unknown> = Promise.resolve();

export function yarnSnapshot(colour: string, pose = 0): Promise<string> {
  const key = `${colour}|${pose % 5}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const job = (queue = queue.then(() => new Promise<string>((resolve, reject) => {
    requestAnimationFrame(() => {
      try {
        if (!snap) {
          const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
          renderer.setPixelRatio(1);
          renderer.setSize(360, 360, false);
          renderer.toneMapping = THREE.ACESFilmicToneMapping;
          renderer.toneMappingExposure = 0.95;
          renderer.outputColorSpace = THREE.SRGBColorSpace;
          snap = { renderer, stage: makeStage(renderer, colour) };
        }
        const { renderer, stage } = snap;
        stage.setColour(colour);
        const r = mulberry32(pose + 3);
        stage.yarn.rotation.set(r() * 6.28, r() * 6.28, r() * 6.28);
        stage.camera.aspect = 1;
        stage.camera.updateProjectionMatrix();
        renderer.render(stage.scene, stage.camera);
        renderer.domElement.toBlob((b) => (b ? resolve(URL.createObjectURL(b)) : reject(new Error('no blob'))), 'image/png');
      } catch (e) { reject(e); }
    });
  }))) as Promise<string>;
  cache.set(key, job);
  return job;
}
