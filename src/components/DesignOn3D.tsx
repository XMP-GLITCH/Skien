import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { DesignFill, DesignStroke } from '../db';
import { PAGE_H, renderDesign, type Figure } from '../lib/design';
import { softShadow } from '../lib/yarn3d';

/**
 * Her drawing, worn. The design is wrapped around a dress-form body from the front,
 * stitched on row by row from the hem up, then the figure turns slowly so she can see every side.
 */
export default function DesignOn3D({ fig, strokes, fills, who, onClose }: {
  fig: Figure; strokes: DesignStroke[]; fills: DesignFill[]; who: string; onClose: () => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = useState(false);
  const turnTo = useRef<((deg: number) => void) | null>(null);
  const [side, setSide] = useState<'front' | 'side' | 'back'>('front');

  useEffect(() => {
    const el = wrap.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping; // keeps her yarn colours true
    renderer.toneMappingExposure = 0.95;
    renderer.domElement.className = 'd3-canvas';
    el.prepend(renderer.domElement);

    const scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    scene.environmentIntensity = 0.55;
    const key = new THREE.DirectionalLight('#fff2e2', 2.2);
    key.position.set(-120, 260, 240);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#ffe9d6', 1.1);
    rim.position.set(200, 140, -220);
    scene.add(rim);

    // the design, as a texture laid over the body from the front
    const art = renderDesign(fig, strokes, fills, undefined, 3); // sharper than the page: she'll zoom in
    const tex = new THREE.CanvasTexture(art);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(fig.pos, 3));
    geo.setIndex(new THREE.BufferAttribute(fig.idx, 1));
    geo.computeVertexNormals();

    const { x0, x1, y0, y1 } = fig.bounds;
    const u = {
      uArt: { value: tex },
      uBox: { value: new THREE.Vector4(x0, x1, y0, y1) },
      uReveal: { value: 0 },
      uLift: { value: 0.45 * (fig.H / 165) },
    };
    const mat = new THREE.MeshPhysicalMaterial({ color: '#e7d8c6', roughness: 0.78, sheen: 1, sheenRoughness: 0.7, sheenColor: new THREE.Color('#ffffff') });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
uniform sampler2D uArt; uniform vec4 uBox; uniform float uReveal, uLift;
varying vec3 vBody;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vBody = position;
{
  vec2 auv = vec2((position.x - uBox.x) / (uBox.y - uBox.x), (position.y - uBox.z) / (uBox.w - uBox.z));
  float a = texture2D(uArt, auv).a;
  float shown = smoothstep(auv.y - 0.03, auv.y, uReveal);
  transformed += normal * uLift * a * shown; // the yarn sits a little proud of the body
}`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform sampler2D uArt; uniform vec4 uBox; uniform float uReveal;
varying vec3 vBody;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
float yarnHere = 0.0;
{
  vec2 auv = vec2((vBody.x - uBox.x) / (uBox.y - uBox.x), (vBody.y - uBox.z) / (uBox.w - uBox.z));
  vec4 t = texture2D(uArt, auv);
  float shown = smoothstep(auv.y - 0.025, auv.y, uReveal);
  float edge = smoothstep(auv.y - 0.02, auv.y - 0.004, uReveal) * (1.0 - smoothstep(auv.y - 0.004, auv.y, uReveal));
  yarnHere = t.a * shown;
  diffuseColor.rgb = mix(diffuseColor.rgb, t.rgb, yarnHere);
  diffuseColor.rgb += vec3(0.9, 0.6, 0.3) * edge * t.a * 0.6; // a warm line where the next row is being worked
}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.92, yarnHere);`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
material.sheenColor *= 0.55 * yarnHere; // only the yarn has that soft fuzz`);
    };
    mat.customProgramCacheKey = () => 'design-on-body';

    const body = new THREE.Mesh(geo, mat);
    const turn = new THREE.Group();
    turn.add(body);
    scene.add(turn);

    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(fig.H * 0.55, fig.H * 0.55), new THREE.MeshBasicMaterial({ map: softShadow(), transparent: true, depthWrite: false, opacity: 0.8 }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.2;
    scene.add(shadow);

    // frame the garment: find where the design sits on the body
    let minY = Infinity, maxY = -Infinity;
    for (const s of strokes) for (const [, py] of s.points) { minY = Math.min(minY, py); maxY = Math.max(maxY, py); }
    const toH = (py: number) => y1 - (py / PAGE_H) * (y1 - y0);
    const top = Number.isFinite(minY) ? toH(minY) : fig.H * 0.8;
    const bot = Number.isFinite(maxY) ? toH(maxY) : fig.H * 0.4;
    const span = Math.max(top - bot, fig.H * 0.28) * 1.45;
    const midY = (top + bot) / 2;
    const camera = new THREE.PerspectiveCamera(26, 1, 5, 4000);
    const dist = (span / 2) / Math.tan(THREE.MathUtils.degToRad(13));
    const fromFar = dist * 1.9;
    let camD = fromFar;
    const lookY = midY;

    const resize = () => {
      const r = el.getBoundingClientRect();
      renderer.setSize(r.width, r.height, false);
      camera.aspect = r.width / Math.max(1, r.height);
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    // ---------- motion ----------
    let yaw = -0.55, vel = 0, target: number | null = null;
    let dragging = false, lastX = 0, lastT = 0, idleAt = 0;
    const t0 = performance.now();
    const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
    turnTo.current = (deg: number) => { target = THREE.MathUtils.degToRad(deg); vel = 0; idleAt = performance.now() + 2500; };

    const onDown = (e: PointerEvent) => { dragging = true; lastX = e.clientX; lastT = performance.now(); target = null; vel = 0; renderer.domElement.setPointerCapture(e.pointerId); };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const now = performance.now();
      const d = (e.clientX - lastX) * 0.011;
      yaw += d;
      vel = d / Math.max(8, now - lastT) * 16;
      lastX = e.clientX; lastT = now;
    };
    const onUp = () => { dragging = false; idleAt = performance.now() + 1800; };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('pointercancel', onUp);

    let raf = 0;
    const frame = (now: number) => {
      const t = (now - t0) / 1000;
      // 1. glide in from afar while turning to face her; 2. the yarn is worked on, hem to neckline
      const arrive = ease(t / 1.3);
      camD = fromFar + (dist - fromFar) * arrive;
      u.uReveal.value = ease((t - 0.5) / 1.6) * 1.06;
      if (!dragging) {
        if (target !== null) {
          const diff = Math.atan2(Math.sin(target - yaw), Math.cos(target - yaw));
          yaw += diff * 0.09;
          if (Math.abs(diff) < 0.002) target = null;
        } else if (t < 1.3) {
          yaw = -0.55 * (1 - arrive);
        } else if (Math.abs(vel) > 0.0005) {
          yaw += vel; vel *= 0.94;
        } else if (now > idleAt) {
          yaw += 0.0032; // a slow turn on the stand, like a shop window
        }
      }
      turn.rotation.y = yaw;
      const a = ((yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const s = a < 0.6 || a > 5.7 ? 'front' : a > 2.5 && a < 3.8 ? 'back' : 'side';
      setSide((p) => (p === s ? p : s));
      camera.position.set(0, lookY + camD * 0.06, camD);
      camera.lookAt(0, lookY, 0);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onUp);
      geo.dispose(); mat.dispose(); tex.dispose();
      scene.environment?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [fig, strokes, fills]);

  const close = () => { setLeaving(true); setTimeout(onClose, 280); };
  return (
    <div className={`d3 ${leaving ? 'leaving' : ''}`} ref={wrap}>
      <header className="d3-top">
        <button className="sk-float" onClick={close} aria-label="Back to drawing">Back to drawing</button>
        <span className="d3-who"><span className="label">On</span> <span className="serif">{who === 'Me' ? 'me' : who}</span></span>
      </header>
      <div className="d3-views" role="group" aria-label="Turn the figure">
        {(['front', 'side', 'back'] as const).map((v) => (
          <button key={v} className={side === v ? 'on' : ''} onClick={() => turnTo.current?.(v === 'front' ? 0 : v === 'side' ? 90 : 180)}>{v[0].toUpperCase() + v.slice(1)}</button>
        ))}
      </div>
      <p className="d3-hint">Drag to turn</p>
    </div>
  );
}
