import { Suspense, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { createPortal, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Obj } from '../model/types';
import type { PieceBody } from './InRoom';

export type Sitter = Pick<Obj, 'kind' | 'w' | 'd' | 'h' | 'props'> & { wall?: Obj['wall'] };
const SIZE = { w: 176, h: 136 }, done = new Map<string, string>(), queue = new Map<string, Sitter>(), listeners = new Set<() => void>();
let version = 0;
const changed = () => { version++; for (const l of listeners) l(); };
const watch = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const keyOf = (s: Sitter) => JSON.stringify([s.kind, s.w, s.d, s.h, s.props]);

export function usePortrait(s: Sitter): string | null {
  const key = keyOf(s);
  useSyncExternalStore(watch, () => done.get(key) || '');
  useEffect(() => { if (!done.has(key) && !queue.has(key)) { queue.set(key, s); changed(); } }, [key]);
  return done.get(key) || null;
}

const BULB = { color: '#fff1dc', power: 0.9 }, HANGS = new Set(['art', 'wallShelf', 'mirror', 'vines']);
const srgb = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055);

function develop(gl: THREE.WebGLRenderer, rt: THREE.WebGLRenderTarget): string {
  const { w, h } = SIZE, raw = new Uint16Array(w * h * 4), cv = document.createElement('canvas');
  gl.readRenderTargetPixels(rt, 0, 0, w, h, raw);
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d')!, img = c.createImageData(w, h), half = THREE.DataUtils.fromHalfFloat;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((h - 1 - y) * w + x) * 4, o = (y * w + x) * 4, a = Math.min(1, half(raw[i + 3]));
    for (let k = 0; k < 3; k++) img.data[o + k] = a ? srgb(Math.max(0, half(raw[i + k]) / a)) : 0;
    img.data[o + 3] = a * 255;
  }
  c.putImageData(img, 0, 0);
  return cv.toDataURL('image/png');
}

function Sat({ onReady }: { onReady: () => void }) {
  useEffect(onReady, []);
  return null;
}

export function Portraits({ Body }: { Body: PieceBody }) {
  useSyncExternalStore(watch, () => version);
  const kit = useMemo(() => {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, SIZE.w / SIZE.h, 0.5, 4000), key = new THREE.DirectionalLight('#fff6ea', 2.6), back = new THREE.DirectionalLight('#cfdcff', 0.9);
    key.position.set(3, 5, 4); back.position.set(-4, 2, -2);
    scene.add(new THREE.HemisphereLight('#ffffff', '#8b8494', 1.7), key, back);
    return { scene, camera, rt: new THREE.WebGLRenderTarget(SIZE.w, SIZE.h, { type: THREE.HalfFloatType, samples: 4 }) };
  }, []);
  useEffect(() => () => kit.rt.dispose(), [kit]);
  const next = queue.entries().next().value as [string, Sitter] | undefined, posed = useRef<string | null>(null), body = useRef<THREE.Group>(null);
  useFrame(({ gl }) => {
    const key = posed.current;
    if (!key || !body.current || !next || next[0] !== key) return;
    posed.current = null;
    kit.scene.updateMatrixWorld(true);
    const ball = new THREE.Box3().setFromObject(body.current).getBoundingSphere(new THREE.Sphere());
    if (ball.radius > 0) {
      const away = (ball.radius * 0.94) / Math.sin((kit.camera.fov * Math.PI) / 360), dir = HANGS.has(next[1].kind) ? new THREE.Vector3(0.35, 0.18, 1) : new THREE.Vector3(0.62, 0.5, 0.95);
      kit.camera.position.copy(ball.center).addScaledVector(dir.normalize(), away);
      kit.camera.lookAt(ball.center);
      const was = gl.getRenderTarget(), alpha = gl.getClearAlpha(), tone = new THREE.Color(), auto = gl.shadowMap.needsUpdate, clip = gl.clippingPlanes;
      gl.getClearColor(tone);
      gl.clippingPlanes = [];
      gl.setRenderTarget(kit.rt); gl.setClearColor(0x000000, 0); gl.clear(); gl.render(kit.scene, kit.camera);
      done.set(key, develop(gl, kit.rt));
      gl.setRenderTarget(was); gl.setClearColor(tone, alpha); gl.shadowMap.needsUpdate = auto; gl.clippingPlanes = clip;
    } else done.set(key, '');
    queue.delete(key);
    changed();
  });
  if (!next) return null;
  const [key, s] = next, o = { id: 'portrait', name: '', x: 0, z: 0, rot: 0, ...s, props: { ...s.props, ...('on' in s.props ? { on: false } : {}) } } as Obj;
  return createPortal(<group ref={body} key={key}><Suspense fallback={null}><Body o={o} bulb={BULB} /><Sat onReady={() => { posed.current = key; }} /></Suspense></group>, kit.scene);
}
