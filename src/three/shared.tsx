import { createContext, useContext, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { WallId } from '../model/types';
import { boxGeo, panelFaceGeo, softBoxGeo } from './geo';
import { brushed, carpet, embossed, leather, orangePeel, satin, trueColor, wood, woven, wrinkled } from './textures';
import type { Surface } from './textures';

export const OVERLAY = 1;
export const CUT = 58;
export interface Bulb { color: string; power: number }

export interface Vis { walls: Record<WallId, boolean>; ceiling: boolean }
export const VisCtx = createContext<{ current: Vis }>({ current: { walls: { window: false, right: false, door: false, left: false }, ceiling: false } });
export const useVis = () => useContext(VisCtx);

function showGhost(g: THREE.Object3D, show: boolean) {
  g.traverse((m: any) => {
    if (!m.isMesh && !m.isLine) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) if (mat && mat.colorWrite !== show) { mat.colorWrite = show; mat.depthWrite = show && !mat.transparent; }
  });
}
export function Ghost({ wall, ceiling, children }: { wall?: WallId; ceiling?: boolean; children: any }) {
  const ref = useRef<THREE.Group>(null!);
  const vis = useVis();
  useFrame(() => showGhost(ref.current, !(wall ? vis.current.walls[wall] : ceiling ? vis.current.ceiling : false)));
  return <group ref={ref} userData={{ ghost: wall || 'ceiling' }}>{children}</group>;
}
export const ghostHidden = (g: THREE.Object3D, vis: Vis) => (g.userData.ghost === 'ceiling' ? vis.ceiling : !!vis.walls[g.userData.ghost as WallId]);
export function withAllWalls(scene: THREE.Object3D, vis: Vis, run: () => void) {
  const hidden: THREE.Object3D[] = [];
  scene.traverse(o => { if (o.userData.ghost && ghostHidden(o, vis)) hidden.push(o); });
  for (const g of hidden) showGhost(g, true);
  try { run(); } finally { for (const g of hidden) showGhost(g, false); }
}

export interface Glow { studio: boolean; lamp: number; screen: number }
export const GlowCtx = createContext<Glow>({ studio: false, lamp: 3, screen: 2 });
export const useGlow = () => useContext(GlowCtx);
export const glowOf = (studio: boolean, exposure: number): Glow => ({ studio, lamp: studio ? 0.9 : 2.2 / exposure, screen: studio ? 0.6 : 2 });

type V3 = [number, number, number];

export type Finish = 'none' | 'paint' | 'trim' | 'door' | 'wood' | 'laminate' | 'metal' | 'brushed' | 'plastic' | 'fabric' | 'cloth' | 'leather' | 'carpet';
const FINISH: Record<Finish, { s?: () => Surface; r: number; m?: number; k?: number }> = {
  none: { r: 0.78 }, paint: { s: orangePeel, r: 0.84 }, trim: { r: 0.42 }, door: { s: embossed, r: 0.46 },
  wood: { s: wood, r: 0.6 }, laminate: { s: satin, r: 0.5 }, metal: { r: 0.32, m: 1 }, brushed: { s: brushed, r: 0.42, m: 1 },
  plastic: { s: satin, r: 0.5 }, fabric: { s: woven, r: 0.95 }, cloth: { s: wrinkled, r: 0.97 }, leather: { s: leather, r: 0.48 },
  carpet: { s: carpet, r: 1 },
};
const scaledCache = new Map<string, THREE.Texture>();
function scaled(t: THREE.Texture | undefined, uv?: [number, number]): THREE.Texture | undefined {
  if (!t || !uv) return t;
  const key = `${t.uuid}|${uv[0].toFixed(1)}|${uv[1].toFixed(1)}`;
  let c = scaledCache.get(key);
  if (!c) { c = t.clone(); c.repeat.set(t.repeat.x * uv[0], t.repeat.y * uv[1]); c.needsUpdate = true; scaledCache.set(key, c); }
  return c;
}
export interface MatProps { c: string; r?: number; m?: number; e?: string; ei?: number; em?: THREE.Texture; f?: Finish; uv?: [number, number]; bump?: number; side?: THREE.Side; skin?: boolean }
export const SKIN_FLAG = 'matte';
const asSkin = (m: any) => { if (m) m[SKIN_FLAG] = true; };
export const stopAtPiece = (hidden: () => boolean) => (e: ThreeEvent<MouseEvent>) => { if (!hidden()) e.stopPropagation(); };
const PAINTED = new Set<Finish>(['paint', 'trim', 'door']);
export function Mat({ c, r, m, e, ei = 0, em, f = 'none', uv, bump = 1, side, skin }: MatProps) {
  const fin = FINISH[f], s = fin.s ? fin.s() : null, studio = useGlow().studio;
  const color = useMemo(() => (s && s.map ? trueColor(c, s.mean) : new THREE.Color(c)), [c, s]);
  const ns = useMemo(() => { const k = (s?.normalScale ?? 1) * bump; return new THREE.Vector2(k, k); }, [s, bump]);
  if (studio && PAINTED.has(f)) return <meshPhysicalMaterial color={color} roughness={1} metalness={0} specularIntensity={0} side={side ?? THREE.FrontSide} />;
  return (
    <meshStandardMaterial ref={skin ? asSkin : undefined} color={color} roughness={r ?? fin.r} metalness={m ?? fin.m ?? 0} emissive={e || '#000000'} emissiveIntensity={ei} emissiveMap={em || null} side={side ?? THREE.FrontSide}
      map={scaled(s?.map, uv) || null} normalMap={scaled(s?.normalMap, uv) || null} normalScale={ns} roughnessMap={scaled(s?.roughnessMap, uv) || null} />
  );
}

export const Bx = ({ s, p, cast = true, rot, ease, grain, ...mat }: { s: V3; p: V3; cast?: boolean; rot?: V3; ease?: number; grain?: 0 | 1 | 2 } & MatProps) => (
  <mesh position={p} rotation={rot} castShadow={cast} receiveShadow geometry={boxGeo(s[0], s[1], s[2], ease ?? Math.min(0.09, Math.min(s[0], s[1], s[2]) * 0.18), grain)}>
    <Mat {...mat} />
  </mesh>
);
export const Rb = ({ s, p, rad = 1, rot, cast = true, ...mat }: { s: V3; p: V3; rad?: number; rot?: V3; cast?: boolean } & MatProps) => (
  <mesh position={p} rotation={rot} castShadow={cast} receiveShadow geometry={softBoxGeo(s[0], s[1], s[2], rad)}>
    <Mat {...mat} />
  </mesh>
);
export const Cy = ({ r, r2, h, p, cast = true, rot, seg = 32, open, ...mat }: { r: number; r2?: number; h: number; p: V3; cast?: boolean; rot?: V3; seg?: number; open?: boolean } & MatProps) => (
  <mesh position={p} rotation={rot} castShadow={cast} receiveShadow>
    <cylinderGeometry args={[r, r2 ?? r, h, seg, 1, !!open]} />
    <Mat uv={[2 * Math.PI * Math.max(r, r2 ?? r), h]} {...mat} />
  </mesh>
);

export function PanelDoor({ w, h, t = 1.35, c = '#f1f0ec' }: { w: number; h: number; t?: number; c?: string }) {
  const sink = Math.min(0.32, t * 0.24);
  const face = useMemo(() => {
    const stile = Math.min(4.6, w * 0.15), rail = Math.min(4.3, h * 0.055), pw = (w - 3 * stile) / 2;
    const rows: [number, number][] = [[h * 0.107, h * 0.37], [h * 0.458, h * 0.795], [h * 0.795 + rail, h - rail * 1.05]];
    const panels = rows.flatMap(([a, b]) => [-1, 1].map(side => [side * (pw / 2 + stile / 2) - pw / 2, a - h / 2, side * (pw / 2 + stile / 2) + pw / 2, b - h / 2] as [number, number, number, number]));
    return panelFaceGeo(w, h, panels, sink);
  }, [w, h, sink]);
  return (
    <group>
      <mesh geometry={boxGeo(w - 0.02, h - 0.02, t - 2 * sink, 0)} castShadow receiveShadow><Mat c={c} f="trim" r={0.5} /></mesh>
      {[1, -1].map(side => (
        <mesh key={side} geometry={face} position={[0, 0, side * (t / 2)]} rotation-y={side > 0 ? 0 : Math.PI} receiveShadow><Mat c={c} f="door" /></mesh>
      ))}
    </group>
  );
}

export const NICKEL = '#b8b4ac';
