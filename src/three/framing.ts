import type * as THREE from 'three';
import type { Frame } from '../place';

const REST: Frame = { s: 1, x: 0, y: 0 }, TAKES = 350;
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const same = (a: Frame, b: Frame) => a.s === b.s && a.x === b.x && a.y === b.y;
let want = REST, from = REST, now = REST, since = 0, started = false, waiting: (() => void)[] = [], homes = 0;

export function reframe(f: Frame) {
  if (same(f, want)) return;
  from = now; want = f; since = performance.now();
  if (!started || calm()) from = now = f;
  started = true;
}
export function whenSettled(run: () => void) { waiting.push(run); }
export const goHome = () => { homes++; };
export const homeCount = () => homes;

export function frameNow(): Frame {
  if (same(now, want)) { if (waiting.length) { const ready = waiting; waiting = []; for (const run of ready) run(); } return now; }
  const k = Math.min(1, (performance.now() - since) / TAKES), e = 1 - (1 - k) ** 3;
  now = k >= 1 ? want : { s: from.s + (want.s - from.s) * e, x: from.x + (want.x - from.x) * e, y: from.y + (want.y - from.y) * e };
  return now;
}

type Framed = THREE.PerspectiveCamera | THREE.OrthographicCamera;
export function applyFrame(camera: Framed, w: number, h: number, f: Frame) {
  const x = w / 2 - (w / 2 + f.x) / f.s, y = h / 2 - (h / 2 + f.y) / f.s, v = camera.view;
  if (v && v.enabled && v.fullWidth === w && v.fullHeight === h && v.offsetX === x && v.offsetY === y && v.width === w / f.s && v.height === h / f.s) return;
  camera.setViewOffset(w, h, x, y, w / f.s, h / f.s);
}
