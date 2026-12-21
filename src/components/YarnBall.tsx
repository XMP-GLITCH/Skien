import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { hasWebGL, makeStage, yarnSnapshot } from '../lib/yarn3d';

export type YarnBallHandle = {
  /** a row was added: the ball rolls forward a little, like yarn being pulled */
  wind: () => void;
  /** a happy hop, for finishing something */
  celebrate: () => void;
};

const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * A live yarn ball. It drops in and settles with a soft bounce, breathes while idle,
 * leans with the phone, and spins under the finger with real momentum.
 */
const YarnBall = forwardRef<YarnBallHandle, {
  colour: string; className?: string; drop?: boolean; label?: string; onTap?: () => void;
}>(function YarnBall({ colour, className, drop = true, label, onTap }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<YarnBallHandle & { setColour: (c: string) => void } | null>(null);
  const [failed, setFailed] = useState(!hasWebGL);

  useImperativeHandle(ref, () => ({ wind: () => api.current?.wind(), celebrate: () => api.current?.celebrate() }), []);

  useEffect(() => {
    const el = host.current;
    if (!el || failed) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch { setFailed(true); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:pan-y';
    el.appendChild(renderer.domElement);
    const st = makeStage(renderer, colour);
    const still = reduce();

    // ---- state ----
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0.8, 0.1));
    const spin = new THREE.Vector3(0, still ? 0 : 0.35, 0);   // rad/s, world axes
    const idleSpin = new THREE.Vector3(0.05, still ? 0 : 0.32, 0.02);
    let y = drop && !still ? 2.6 : 0, vy = 0;                // drop-in spring
    let pop = 1, vpop = 0;                                    // scale spring
    let tiltX = 0, tiltY = 0, tX = 0, tY = 0;                 // phone tilt
    let dragging = false, lastX = 0, lastY = 0, lastT = 0, moved = 0;
    let visible = true, raf = 0, prev = performance.now(), t0 = prev;

    const size = () => {
      const w = el.clientWidth || 200, h = el.clientHeight || 200;
      renderer.setSize(w, h, false);
      st.camera.aspect = w / h;
      st.camera.updateProjectionMatrix();
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      // spring the drop: stiff enough to land quickly, loose enough to bounce twice
      const ay = -170 * y - 13 * vy;
      vy += ay * dt; y += vy * dt;
      const ap = -260 * (pop - 1) - 16 * vpop;
      vpop += ap * dt; pop += vpop * dt;
      // momentum slowly hands back to the idle turn
      if (!dragging) spin.lerp(idleSpin, 1 - Math.exp(-dt * 1.6));
      const w = spin.length();
      if (w > 1e-5) q.premultiply(new THREE.Quaternion().setFromAxisAngle(spin.clone().normalize(), w * dt));
      tiltX += (tX - tiltX) * (1 - Math.exp(-dt * 6));
      tiltY += (tY - tiltY) * (1 - Math.exp(-dt * 6));
      const breathe = still ? 0 : Math.sin((now - t0) / 1000 * 1.4) * 0.025;
      st.yarn.quaternion.copy(q);
      st.yarn.position.set(0, y + breathe, 0);
      // squash on landing, stretch while falling
      const sq = Math.max(-0.12, Math.min(0.1, -vy * 0.012));
      st.yarn.scale.set(pop * (1 - sq * 0.5), pop * (1 + sq), pop * (1 - sq * 0.5));
      st.tailMesh.visible = y < 0.3;
      st.shadow.scale.setScalar(Math.max(0.35, 1 - Math.max(0, y) * 0.3));
      (st.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.2, 1 - Math.max(0, y) * 0.35);
      st.camera.position.set(0.1 + tiltY * 0.5, 0.55 - tiltX * 0.35, 5.6);
      st.camera.lookAt(0.12, -0.1, 0);
      renderer.render(st.scene, st.camera);
      if (visible && !document.hidden) raf = requestAnimationFrame(frame);
    };
    const start = () => { cancelAnimationFrame(raf); prev = performance.now(); raf = requestAnimationFrame(frame); };
    start();

    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); });
    io.observe(el);
    const onVis = () => { if (!document.hidden && visible) start(); };
    document.addEventListener('visibilitychange', onVis);

    // ---- touch: spin with the finger, keep the momentum ----
    const cv = renderer.domElement;
    const down = (e: PointerEvent) => {
      dragging = true; moved = 0; lastX = e.clientX; lastY = e.clientY; lastT = performance.now();
      cv.setPointerCapture(e.pointerId);
      spin.multiplyScalar(0.2);
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      const now = performance.now(), dt = Math.max(8, now - lastT) / 1000;
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      moved += Math.abs(dx) + Math.abs(dy);
      lastX = e.clientX; lastY = e.clientY; lastT = now;
      const k = 0.012;
      // follow the finger 1:1, and remember its speed
      const target = new THREE.Vector3(dy * k / dt, dx * k / dt, 0);
      spin.lerp(target, 0.6);
      if (Math.abs(dx) > Math.abs(dy) * 1.2) e.preventDefault();
    };
    const up = () => {
      if (!dragging) return;
      dragging = false;
      if (spin.length() > 14) spin.setLength(14);
      if (moved < 6) { vpop -= 3.2; onTap?.(); }
    };
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);

    // ---- lean with the phone ----
    const orient = (e: DeviceOrientationEvent) => {
      if (still || e.beta == null || e.gamma == null) return;
      tX = Math.max(-1, Math.min(1, (e.beta - 40) / 40)) * 0.5;
      tY = Math.max(-1, Math.min(1, e.gamma / 35)) * 0.5;
    };
    window.addEventListener('deviceorientation', orient);

    api.current = {
      setColour: (c) => st.setColour(c),
      wind: () => { if (!still) { spin.add(new THREE.Vector3(5.5, 0.6, 0)); vpop += 1.6; } },
      celebrate: () => { if (!still) { vy += 9; spin.add(new THREE.Vector3(0, 16, 2)); vpop += 2.5; } },
    };

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect(); ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('deviceorientation', orient);
      st.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      cv.remove();
      api.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failed]);

  useEffect(() => { api.current?.setColour(colour); }, [colour]);

  return (
    <div ref={host} className={`yarnball ${className ?? ''}`} role={label ? 'img' : undefined} aria-label={label}>
      {failed && <YarnImage colour={colour} />}
    </div>
  );
});
export default YarnBall;

/** A still yarn ball (cards, lists): drawn once per colour by the shared renderer. */
export function YarnImage({ colour, pose = 0, className }: { colour: string; pose?: number; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!hasWebGL) return;
    yarnSnapshot(colour, pose).then((u) => alive && setSrc(u)).catch(() => {});
    return () => { alive = false; };
  }, [colour, pose]);
  if (!hasWebGL) return <FlatYarn colour={colour} className={className} />;
  return src ? <img className={`yarnimg ${className ?? ''}`} src={src} alt="" draggable={false} /> : <span className={`yarnimg loading ${className ?? ''}`} />;
}

/** No WebGL at all: a drawn ball so nothing is ever blank. */
function FlatYarn({ colour, className }: { colour: string; className?: string }) {
  return (
    <svg className={`yarnimg ${className ?? ''}`} viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="58" r="42" fill={colour} />
      <g fill="none" stroke="#fff" strokeOpacity=".3" strokeWidth="1.5">
        <ellipse cx="60" cy="58" rx="42" ry="14" transform="rotate(-30 60 58)" />
        <ellipse cx="60" cy="58" rx="42" ry="26" transform="rotate(-30 60 58)" />
        <ellipse cx="60" cy="58" rx="42" ry="20" transform="rotate(60 60 58)" />
      </g>
    </svg>
  );
}
