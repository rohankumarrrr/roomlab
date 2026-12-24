import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import type { WallId } from '../../model/types';

import { useVis } from '../shared';

export function Ghost({ wall, ceiling, children }: { wall?: WallId; ceiling?: boolean; children: any }) {
  const ref = useRef<THREE.Group>(null!);
  const vis = useVis();
  useFrame(() => {
    const show = !(wall ? vis.current.walls[wall] : ceiling ? vis.current.ceiling : false);
    ref.current.traverse((m: any) => {
      if (!m.isMesh && !m.isLine) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) if (mat && mat.colorWrite !== show) { mat.colorWrite = show; mat.depthWrite = show && !mat.transparent; }
    });
  });
  return <group ref={ref}>{children}</group>;
}

type V3 = [number, number, number];
interface MatProps { c: string; r?: number; m?: number; e?: string; ei?: number }
const Mat = ({ c, r = 0.78, m = 0, e, ei = 0 }: MatProps) => <meshStandardMaterial color={c} roughness={r} metalness={m} emissive={e || '#000000'} emissiveIntensity={ei} />;

export const Bx = ({ s, p, cast = true, rot, ...mat }: { s: V3; p: V3; cast?: boolean; rot?: V3 } & MatProps) => (
  <mesh position={p} rotation={rot} castShadow={cast} receiveShadow>
    <boxGeometry args={s} />
    <Mat {...mat} />
  </mesh>
);
export const Rb = ({ s, p, rad = 1, rot, ...mat }: { s: V3; p: V3; rad?: number; rot?: V3 } & MatProps) => (
  <RoundedBox args={s} radius={Math.max(0.05, Math.min(rad, Math.min(...s) / 2 - 0.01))} smoothness={3} position={p} rotation={rot} castShadow receiveShadow>
    <Mat {...mat} />
  </RoundedBox>
);
export const Cy = ({ r, r2, h, p, cast = true, rot, seg = 28, ...mat }: { r: number; r2?: number; h: number; p: V3; cast?: boolean; rot?: V3; seg?: number } & MatProps) => (
  <mesh position={p} rotation={rot} castShadow={cast} receiveShadow>
    <cylinderGeometry args={[r, r2 ?? r, h, seg]} />
    <Mat {...mat} />
  </mesh>
);

export function PanelDoor({ w, h, t = 1.35, c = '#f1f0ec' }: { w: number; h: number; t?: number; c?: string }) {
  const stile = Math.min(4.5, w * 0.15), pw = (w - 3 * stile) / 2;
  const rows: [number, number][] = [[h * 0.07, h * 0.3], [h * 0.36, h * 0.62], [h * 0.68, h * 0.94]];
  return (
    <group>
      <Bx s={[w, h, t]} p={[0, 0, 0]} c={c} r={0.5} />
      {rows.map(([a, b], i) => [-1, 1].map(side => [1, -1].map(face => (
        <Bx key={`${i}${side}${face}`} s={[pw, b - a, 0.2]} p={[side * (pw / 2 + stile / 2), (a + b) / 2 - h / 2, face * (t / 2 + 0.05)]} c={c} r={0.5} cast={false} />
      ))))}
    </group>
  );
}

let carpet: THREE.CanvasTexture | null = null;
export function carpetTexture(): THREE.CanvasTexture {
  if (carpet) return carpet;
  const n = 256, cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const ctx = cv.getContext('2d')!, img = ctx.createImageData(n, n);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n * n; i++) { const v = 214 + Math.floor(rnd() * 41); img.data.set([v, v, v, 255], i * 4); }
  ctx.putImageData(img, 0, 0);
  carpet = new THREE.CanvasTexture(cv);
  carpet.wrapS = carpet.wrapT = THREE.RepeatWrapping;
  carpet.colorSpace = THREE.SRGBColorSpace;
  carpet.anisotropy = 4;
  return carpet;
}
