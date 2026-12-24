import { useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { matOutline } from '../../model/geom';
import type { Obj } from '../../model/types';
import { DockDL7400, LedClock } from '../Gadgets';
import { Bx, Cy, Rb } from './shared';

type P = { o: Obj };

const cache = new Map<string, THREE.CanvasTexture>();
function drawn(key: string, w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  let t = cache.get(key);
  if (!t) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    paint(cv.getContext('2d')!);
    t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    cache.set(key, t);
  }
  return t;
}
const desktop = (wide: boolean) => drawn(wide ? 'desk-wide' : 'desk', wide ? 1024 : 640, wide ? 430 : 400, c => {
  const W = c.canvas.width, H = c.canvas.height;
  c.fillStyle = '#0b0a12'; c.fillRect(0, 0, W, H);
  const g = c.createRadialGradient(W / 2, H * 1.25, H * 0.2, W / 2, H * 1.25, H * 1.05);
  g.addColorStop(0, '#ff4fb8'); g.addColorStop(0.3, '#805cff'); g.addColorStop(0.55, '#45cfff55'); g.addColorStop(1, '#0b0a1200');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  const win = (x: number, y: number, w: number, h: number) => {
    c.fillStyle = '#14121bee'; c.beginPath(); c.roundRect(x, y, w, h, 10); c.fill();
    c.fillStyle = '#241f2e'; c.fillRect(x, y + 22, w, 1);
    ['#ff7a9a', '#f3e6a8', '#7fe3c4'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(x + 14 + i * 14, y + 11, 4, 0, 7); c.fill(); });
    const cols = ['#b9a6ff', '#7fd6ff', '#e7e4ec', '#7fe3c4', '#a09aad'];
    for (let i = 0; i < Math.floor((h - 40) / 13); i++) { c.fillStyle = cols[(i * 7 + Math.round(x)) % cols.length] + 'cc'; c.fillRect(x + 14 + (i % 3) * 12, y + 34 + i * 13, w * (0.25 + ((i * 37) % 50) / 100), 4); }
  };
  if (wide) { win(W * 0.05, H * 0.1, W * 0.42, H * 0.68); win(W * 0.5, H * 0.1, W * 0.27, H * 0.68); win(W * 0.79, H * 0.1, W * 0.16, H * 0.4); }
  else win(W * 0.08, H * 0.1, W * 0.84, H * 0.66);
  c.fillStyle = '#ffffff1c'; c.beginPath(); c.roundRect(W / 2 - 110, H - 36, 220, 26, 10); c.fill();
  ['#45cfff', '#805cff', '#ff4fb8', '#7fe3c4', '#f3e6a8', '#b9a6ff', '#e7e4ec'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.roundRect(W / 2 - 98 + i * 29, H - 31, 16, 16, 4); c.fill(); });
});
const clockFace = () => drawn('maclock', 160, 120, c => {
  c.fillStyle = '#dfe6d8'; c.fillRect(0, 0, 160, 120);
  const D: Record<string, string[]> = { '1': ['010', '110', '010', '010', '111'], '0': ['111', '101', '101', '101', '111'], '4': ['101', '101', '111', '001', '001'], '2': ['111', '001', '111', '100', '111'], ':': ['0', '1', '0', '1', '0'] };
  let x = 18;
  c.fillStyle = '#23262b';
  for (const ch of '10:42') { const rows = D[ch]; rows.forEach((r, j) => [...r].forEach((b, i) => { if (b === '1') c.fillRect(x + i * 9, 34 + j * 10, 8, 9); })); x += rows[0].length * 9 + 7; }
});
const grain = () => {
  const t = drawn('grain', 512, 256, c => {
    c.fillStyle = '#f0e9df'; c.fillRect(0, 0, 512, 256);
    let s = 11;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 150; i++) {
      const y = rnd() * 256, shade = 150 + Math.floor(rnd() * 85);
      c.strokeStyle = `rgba(${shade},${shade - 12},${shade - 30},${0.1 + rnd() * 0.3})`; c.lineWidth = 0.5 + rnd() * 2.2;
      c.beginPath(); c.moveTo(0, y);
      for (let x = 0; x <= 512; x += 64) c.lineTo(x, y + Math.sin(x / 90 + i) * 3 + (rnd() - 0.5) * 2);
      c.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

export function DeskE7({ o }: P) {
  const p = o.props, W = o.w, D = o.d, H = o.h, x = W / 2 - Math.min(8, W * 0.13), frame = p.frame || '#1b1b1d';
  const wood = useMemo(grain, []);
  const col = H - 1.6;
  return (
    <group>
      <mesh position={[0, H - 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[W, 1, D]} />
        <meshStandardMaterial color={p.top || '#b48a5e'} map={wood} roughness={0.62} />
      </mesh>
      <Bx s={[2 * x, 1.4, 3]} p={[0, H - 1.7, -1]} c={frame} r={0.5} m={0.4} />
      {[-1, 1].map(s => (
        <group key={s}>
          <Bx s={[2.2, 1.1, D - 5]} p={[s * x, H - 1.55, 0]} c={frame} r={0.5} m={0.4} />
          <Bx s={[3.4, col * 0.42, 2.6]} p={[s * x, col - col * 0.21, -1]} c={frame} r={0.45} m={0.45} />
          <Bx s={[2.9, col * 0.36, 2.2]} p={[s * x, col * 0.58 - col * 0.18, -1]} c={frame} r={0.45} m={0.45} />
          <Bx s={[2.4, col * 0.26, 1.8]} p={[s * x, col * 0.24 - col * 0.13 + 0.9, -1]} c={frame} r={0.45} m={0.45} />
          <Rb s={[3.2, 1.1, Math.min(27.5, D - 2)]} p={[s * x, 0.85, 0]} rad={0.45} c={frame} r={0.45} m={0.45} />
          {[-1, 1].map(e => <Cy key={e} r={0.75} h={0.3} p={[s * x, 0.15, e * (Math.min(27.5, D - 2) / 2 - 1.6)]} c="#0f0f11" cast={false} />)}
        </group>
      ))}
      <Bx s={[6.4, 0.9, 1.5]} p={[W / 2 - 10, H - 1.45, D / 2 - 0.9]} c="#111113" r={0.5} cast={false} />
      <Bx s={[1.6, 0.5, 0.06]} p={[W / 2 - 11.6, H - 1.4, D / 2 - 0.12]} c="#0b0b0d" e="#7fd6ff" ei={0.9} cast={false} />
      {[0, 1, 2, 3].map(i => <Bx key={i} s={[0.55, 0.4, 0.06]} p={[W / 2 - 9.9 + i * 0.85, H - 1.4, D / 2 - 0.12]} c="#2a2a2e" cast={false} />)}
    </group>
  );
}

function curved(W: number, H: number, R: number, t: number, bezel: number, n = 28) {
  const body: number[] = [], bi: number[] = [], scr: number[] = [], suv: number[] = [], si: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n - 0.5) * (W / R), sx = Math.sin(a), cz = Math.cos(a), x = R * sx, z = R * (1 - cz);
    body.push(x, 0, z, x, H, z, x + sx * t, 0, z - cz * t, x + sx * t, H, z - cz * t);
    const b = (i / n - 0.5) * ((W - 2 * bezel) / R), bx = R * Math.sin(b) - Math.sin(b) * 0.04, bz = R * (1 - Math.cos(b)) + Math.cos(b) * 0.04;
    scr.push(bx, bezel, bz, bx, H - bezel, bz); suv.push(i / n, 0, i / n, 1);
    if (i < n) {
      const k = i * 4, m = k + 4;
      bi.push(k, m, m + 1, k, m + 1, k + 1, k + 2, k + 3, m + 3, k + 2, m + 3, m + 2, k + 1, m + 1, m + 3, k + 1, m + 3, k + 3, k, k + 2, m + 2, k, m + 2, m);
      const q = i * 2;
      si.push(q, q + 2, q + 3, q, q + 3, q + 1);
    }
  }
  const e = n * 4;
  bi.push(0, 1, 3, 0, 3, 2, e, e + 2, e + 3, e, e + 3, e + 1);
  const g1 = new THREE.BufferGeometry(), g2 = new THREE.BufferGeometry();
  g1.setAttribute('position', new THREE.Float32BufferAttribute(body, 3)); g1.setIndex(bi); g1.computeVertexNormals();
  g2.setAttribute('position', new THREE.Float32BufferAttribute(scr, 3)); g2.setAttribute('uv', new THREE.Float32BufferAttribute(suv, 2)); g2.setIndex(si); g2.computeVertexNormals();
  return [g1, g2] as const;
}

export function MonitorLG({ o }: P) {
  const W = o.w, H = o.h, ph = Math.min(o.props.panelH || 14.5, H - 2), R = o.props.radius || 70.9;
  const [body, screen] = useMemo(() => curved(W, ph, R, 0.9, 0.32), [W, ph, R]);
  const tex = useMemo(() => desktop(true), []);
  const sag = R * (1 - Math.cos(W / (2 * R)));
  return (
    <group>
      <Rb s={[9, 0.5, 7.4]} p={[0, 0.25, -0.6]} rad={0.2} c="#1d1d20" r={0.45} m={0.5} />
      <Bx s={[2.6, H - ph * 0.5, 1.1]} p={[0, (H - ph * 0.5) / 2, -sag * 0.5 - 2.6]} c="#1d1d20" r={0.45} m={0.5} />
      <Bx s={[4.4, 4.4, 1]} p={[0, H - ph * 0.5, -sag * 0.5 - 2.05]} c="#17171a" r={0.5} />
      <group position={[0, H - ph, -sag * 0.5 - 0.6]}>
        <mesh geometry={body} castShadow><meshStandardMaterial color="#141416" roughness={0.5} side={THREE.DoubleSide} /></mesh>
        <mesh geometry={screen}><meshStandardMaterial color="#ffffff" map={tex} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={0.62} roughness={0.3} /></mesh>
      </group>
    </group>
  );
}

const ROWS: [number, string][][] = [
  [[1, 'x'], ...Array.from({ length: 4 }, () => [1, 'm'] as [number, string]), ...Array.from({ length: 4 }, () => [1, 'a'] as [number, string]), ...Array.from({ length: 4 }, () => [1, 'm'] as [number, string]), [1, 'm'], [1, 'm'], [1, 'x']],
  [...Array.from({ length: 13 }, () => [1, 'a'] as [number, string]), [2, 'm'], [1, 'm']],
  [[1.5, 'm'], ...Array.from({ length: 12 }, () => [1, 'a'] as [number, string]), [1.5, 'm'], [1, 'm']],
  [[1.75, 'm'], ...Array.from({ length: 11 }, () => [1, 'a'] as [number, string]), [2.25, 'x'], [1, 'm']],
  [[2.25, 'm'], ...Array.from({ length: 10 }, () => [1, 'a'] as [number, string]), [1.75, 'm'], [1, 'x'], [1, 'm']],
  [[1.25, 'm'], [1.25, 'm'], [1.25, 'm'], [6.25, 'a'], [1, 'm'], [1, 'm'], [1, 'm'], [1, 'x'], [1, 'x'], [1, 'x']],
];
export function KeyboardK2({ o }: P) {
  const p = o.props, W = o.w, D = o.d, H = o.h, side = 0.42, u = (W - 2 * side - 0.2) / 16, pitch = (D - 0.5) / 6, base = H * 0.5;
  const caps = useMemo(() => {
    const groups: Record<string, THREE.BufferGeometry[]> = { a: [], m: [], x: [] };
    ROWS.forEach((row, r) => {
      let x = -W / 2 + side + 0.1;
      for (const [wu, kind] of row) {
        const kw = wu * u, g = new THREE.BoxGeometry(kw - 0.07, H * 0.3, pitch - 0.07);
        g.translate(x + kw / 2, 0, -D / 2 + 0.25 + (r + 0.5) * pitch);
        groups[kind].push(g);
        x += kw;
      }
    });
    return { a: mergeGeometries(groups.a), m: mergeGeometries(groups.m), x: mergeGeometries(groups.x) };
  }, [W, D, H, u, pitch]);
  return (
    <group rotation-x={0.07} position={[0, 0.12, 0]}>
      <Rb s={[W, base, D]} p={[0, base / 2, 0]} rad={0.22} c={p.color || '#1e1e21'} r={0.45} m={0.55} />
      {[-1, 1].map(s => <Bx key={s} s={[side - 0.08, base * 0.9, D - 0.3]} p={[s * (W / 2 - side / 2 + 0.06), base * 0.52, 0]} c={p.wood || '#7a4a2f'} r={0.55} cast={false} />)}
      <group position={[0, base + H * 0.17, 0]}>
        <mesh geometry={caps.a} castShadow><meshStandardMaterial color={p.capAlpha || '#3a3a3f'} roughness={0.7} /></mesh>
        <mesh geometry={caps.m} castShadow><meshStandardMaterial color={p.capMod || '#27272b'} roughness={0.7} /></mesh>
        <mesh geometry={caps.x} castShadow><meshStandardMaterial color={p.capAccent || '#d8643c'} roughness={0.7} /></mesh>
      </group>
    </group>
  );
}

export function Mouse({ o }: P) {
  const W = o.w, D = o.d, H = o.h;
  return (
    <group>
      <mesh position={[0, H * 0.42, 0]} scale={[W / 2, H * 0.6, D / 2]} castShadow>
        <sphereGeometry args={[1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
        <meshStandardMaterial color={o.props.color || '#161618'} roughness={0.5} />
      </mesh>
      <Cy r={H * 0.16} h={W * 0.12} p={[0, H * 0.86, -D * 0.2]} rot={[0, 0, Math.PI / 2]} c="#3a3a3e" cast={false} />
    </group>
  );
}

export function WristRest({ o }: P) {
  return <Rb s={[o.w, o.h, o.d]} p={[0, o.h / 2, 0]} rad={Math.min(o.h * 0.45, 0.35)} c={o.props.color || '#1b1b1d'} r={0.85} />;
}

export function DeskPad({ o }: P) {
  const t = Math.max(0.1, o.h);
  const [pad, stitch] = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(matOutline(o.w, o.d, { radius: 0.9 }).map(([x, z]) => new THREE.Vector2(x, -z))), { depth: t, bevelEnabled: false, curveSegments: 6 });
    g.rotateX(-Math.PI / 2);
    return [g, new THREE.BufferGeometry().setFromPoints(matOutline(o.w - 0.9, o.d - 0.9, { radius: 0.6 }).map(([x, z]) => new THREE.Vector3(x, t + 0.02, z)))];
  }, [o.w, o.d, t]);
  return (
    <group>
      <mesh geometry={pad} receiveShadow><meshStandardMaterial color={o.props.color || '#9ca98c'} roughness={0.82} /></mesh>
      <lineLoop geometry={stitch}><lineBasicMaterial color="#ffffff" transparent opacity={0.28} /></lineLoop>
    </group>
  );
}

export function LaptopOnStand({ o }: P) {
  const W = o.w, D = o.d, lift = Math.max(0, o.props.stand || 0), tilt = lift ? 0.3 : 0, metal = '#3b3d42';
  const tex = useMemo(() => desktop(false), []);
  return (
    <group>
      {lift > 0 && (
        <>
          <Cy r={Math.min(4.3, D * 0.48)} h={0.35} p={[0, 0.18, 0.6]} c={metal} m={0.75} />
          <Cy r={1.5} h={0.5} p={[0, 0.5, 0.6]} c="#c9743c" m={0.5} cast={false} />
          {[-1, 1].map(s => (
            <group key={s}>
              <Bx s={[0.55, 0.4, lift * 0.95]} p={[s * W * 0.2, lift * 0.3, -0.3]} rot={[0.62, 0, 0]} c={metal} m={0.75} r={0.4} />
              <Bx s={[0.55, 0.4, lift * 0.95]} p={[s * W * 0.2, lift * 0.72, -0.4]} rot={[-0.62, 0, 0]} c={metal} m={0.75} r={0.4} />
            </group>
          ))}
          <group position={[0, lift, 0]} rotation-x={tilt}>
            <Rb s={[W * 0.84, 0.22, D * 0.98]} p={[0, -0.14, 0]} rad={0.1} c={metal} m={0.75} r={0.4} />
            {[-1, 1].map(s => <Bx key={s} s={[1.1, 0.7, 0.3]} p={[s * W * 0.3, 0.2, D * 0.49]} c={metal} m={0.75} r={0.4} cast={false} />)}
          </group>
        </>
      )}
      <group position={[0, lift, 0]} rotation-x={tilt}>
        <Rb s={[W, 0.45, D * 0.95]} p={[0, 0.23, 0]} rad={0.18} c="#b9bcc2" m={0.65} r={0.35} />
        <Bx s={[W * 0.86, 0.03, D * 0.42]} p={[0, 0.47, -D * 0.12]} c="#1d1d20" r={0.6} cast={false} />
        <Bx s={[W * 0.36, 0.03, D * 0.24]} p={[0, 0.47, D * 0.28]} c="#aeb1b7" m={0.6} r={0.3} cast={false} />
        <group position={[0, 0.45, -D * 0.47]} rotation-x={-0.32}>
          <Rb s={[W, D * 0.93, 0.28]} p={[0, D * 0.465, 0]} rad={0.12} c="#b9bcc2" m={0.65} r={0.35} />
          <mesh position={[0, D * 0.465, 0.15]}>
            <planeGeometry args={[W - 0.5, D * 0.93 - 0.5]} />
            <meshStandardMaterial color="#ffffff" map={tex} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={0.6} roughness={0.3} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

export function Dock({ o }: P) {
  const W = o.w, D = o.d, H = o.h;
  const wedge = useMemo(() => {
    const s = new THREE.Shape([new THREE.Vector2(-D / 2, 0), new THREE.Vector2(D / 2, 0), new THREE.Vector2(-D / 2 + D * 0.22, H)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: W, bevelEnabled: false });
    g.translate(0, 0, -W / 2); g.rotateY(-Math.PI / 2);
    return g;
  }, [W, D, H]);
  const slope = Math.atan2(H, D * 0.78), len = Math.hypot(H, D * 0.78);
  return (
    <group>
      <mesh geometry={wedge} castShadow receiveShadow><meshStandardMaterial color={o.props.color || '#c9ccd1'} metalness={0.7} roughness={0.32} /></mesh>
      <group position={[0, H / 2, D * 0.11]} rotation-x={-(Math.PI / 2 - slope)}>
        {[0, 1, 2, 3, 4, 5].map(i => <Bx key={i} s={[0.24, len * 0.34, 0.05]} p={[-W * 0.4 + i * W * 0.085, 0, 0.03]} c="#2f6fe0" r={0.4} cast={false} />)}
        {[0, 1, 2, 3].map(i => <Bx key={i} s={[0.38, 0.16, 0.05]} p={[W * 0.16 + i * W * 0.075, 0, 0.03]} c={i === 2 ? '#c9743c' : '#1b1b1d'} r={0.4} cast={false} />)}
      </group>
    </group>
  );
}

export function MicMV6({ o }: P) {
  const H = o.h, r = Math.min(o.w, o.d) / 2, body = Math.min(1.3, r * 0.75), len = Math.min(4.6, H * 0.55), top = H - body - 0.2;
  return (
    <group>
      <Cy r={r * 0.92} h={0.45} p={[0, 0.23, 0]} c="#151517" m={0.5} />
      <Cy r={0.32} h={top - 0.4} p={[0, (top + 0.4) / 2, -0.4]} c="#1d1d20" m={0.5} />
      <Bx s={[body * 2.5, 0.35, 0.5]} p={[0, top - body * 0.9, -0.4]} c="#1d1d20" m={0.5} cast={false} />
      {[-1, 1].map(s => <Bx key={s} s={[0.22, body * 1.5, 0.5]} p={[s * body * 1.2, top - body * 0.2, -0.4]} c="#1d1d20" m={0.5} cast={false} />)}
      <group position={[0, top, -0.4]} rotation-x={Math.PI / 2 - 0.5}>
        <Cy r={body} h={len} p={[0, 0, 0]} c="#17171a" m={0.35} />
        <mesh position={[0, len / 2 + body * 0.3, 0]} castShadow><sphereGeometry args={[body * 1.12, 20, 14]} /><meshStandardMaterial color="#0e0e10" roughness={1} /></mesh>
        <Cy r={body * 1.03} h={0.18} p={[0, -len * 0.18, 0]} c="#0b0b0d" e="#5cf29a" ei={1.1} cast={false} />
        <Cy r={body * 0.7} h={0.3} p={[0, -len / 2 - 0.1, 0]} c="#232327" cast={false} />
      </group>
    </group>
  );
}

export function Maclock({ o }: P) {
  const W = o.w, D = o.d, H = o.h, beige = o.props.color || '#e6dcc6';
  const face = useMemo(clockFace, []);
  return (
    <group>
      <Rb s={[W * 0.86, H * 0.13, D * 0.9]} p={[0, H * 0.065, -D * 0.02]} rad={0.1} c={beige} r={0.7} />
      <Rb s={[W, H * 0.87, D]} p={[0, H * 0.13 + H * 0.435, 0]} rad={0.16} c={beige} r={0.7} />
      <Rb s={[W * 0.74, H * 0.5, 0.1]} p={[0, H * 0.66, D / 2 + 0.01]} rad={0.04} c="#cfc5ae" r={0.7} />
      <mesh position={[0, H * 0.66, D / 2 + 0.07]}>
        <planeGeometry args={[W * 0.62, H * 0.4]} />
        <meshStandardMaterial color="#ffffff" map={face} emissive="#ffffff" emissiveMap={face} emissiveIntensity={0.45} roughness={0.4} />
      </mesh>
      <Bx s={[W * 0.3, 0.07, 0.05]} p={[W * 0.14, H * 0.3, D / 2 + 0.02]} c="#3a372f" cast={false} />
      {['#5cb85c', '#f0c040', '#e2553a', '#8a4cc8', '#3a8ee0'].map((c, i) => <Bx key={c} s={[W * 0.06, 0.05, 0.04]} p={[-W * 0.32, H * 0.335 - i * 0.055, D / 2 + 0.02]} c={c} cast={false} />)}
    </group>
  );
}

export function Webcam({ o }: P) {
  const W = o.w, D = o.d, H = o.h;
  return (
    <group>
      <Rb s={[W, H * 0.62, D * 0.7]} p={[0, H * 0.69, D * 0.1]} rad={H * 0.2} c="#19191c" r={0.5} />
      <Cy r={H * 0.2} h={0.12} p={[0, H * 0.69, D * 0.47]} rot={[Math.PI / 2, 0, 0]} c="#0a0a0c" m={0.6} cast={false} />
      <Bx s={[W * 0.5, H * 0.38, D * 0.9]} p={[0, H * 0.19, -D * 0.05]} c="#232327" r={0.6} cast={false} />
    </group>
  );
}

export function WalkingPadT10({ o }: P) {
  const W = o.w, D = o.d, H = o.h, deck = H * 0.6, hood = Math.min(9, D * 0.2);
  return (
    <group>
      <Rb s={[W, deck, D]} p={[0, deck / 2 + 0.15, 0]} rad={0.8} c="#1d1d20" r={0.55} />
      <Bx s={[W - 3.6, 0.2, D - hood - 1.5]} p={[0, deck + 0.22, hood / 2 - 0.2]} c="#0c0c0e" r={0.95} cast={false} />
      {[-1, 1].map(s => <Bx key={s} s={[1.5, 0.35, D - hood - 1]} p={[s * (W / 2 - 0.95), deck + 0.25, hood / 2]} c="#2a2b30" r={0.5} cast={false} />)}
      <Rb s={[W, H, hood]} p={[0, H / 2 + 0.1, -D / 2 + hood / 2]} rad={1} c="#222327" r={0.45} />
      <Bx s={[W * 0.42, 0.06, hood * 0.32]} p={[0, H + 0.12, -D / 2 + hood * 0.5]} c="#08080a" e="#7fd6ff" ei={0.5} cast={false} />
      <Bx s={[W * 0.8, 0.3, 0.2]} p={[0, H * 0.3, -D / 2 + hood + 0.05]} c="#b8532e" e="#e2643a" ei={0.35} cast={false} />
      {[-1, 1].map(s => <Cy key={s} r={0.95} h={0.9} p={[s * (W / 2 - 1.2), 0.95, -D / 2 + 1.2]} rot={[0, 0, Math.PI / 2]} c="#101012" cast={false} />)}
    </group>
  );
}

const nebula = () => drawn('nebula', 512, 512, c => {
  c.fillStyle = '#000'; c.fillRect(0, 0, 512, 512);
  c.globalCompositeOperation = 'lighter';
  const cloud = (x: number, y: number, r: number, col: string) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 512, 512); };
  cloud(190, 215, 215, 'rgba(50,90,255,0.8)'); cloud(335, 300, 205, 'rgba(190,60,255,0.62)'); cloud(265, 150, 150, 'rgba(40,205,225,0.45)'); cloud(150, 365, 145, 'rgba(255,70,170,0.42)');
  let s = 5;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  c.fillStyle = '#ffffff';
  for (let i = 0; i < 300; i++) { const a = rnd() * 7, r = Math.sqrt(rnd()) * 240; c.globalAlpha = 0.5 + rnd() * 0.5; c.beginPath(); c.arc(256 + Math.cos(a) * r, 256 + Math.sin(a) * r, 0.7 + rnd() * 1.6, 0, 7); c.fill(); }
  c.globalAlpha = 1; c.globalCompositeOperation = 'multiply';
  const edge = c.createRadialGradient(256, 256, 150, 256, 256, 256);
  edge.addColorStop(0, '#fff'); edge.addColorStop(1, '#000');
  c.fillStyle = edge; c.fillRect(0, 0, 512, 512);
});
const starGeo = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.42 : 1; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  return new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: false });
})();

export function Astronaut({ o }: P) {
  const W = o.w, D = o.d, H = o.h, white = o.props.color || '#f4f4f2', on = o.props.on !== false;
  const tex = useMemo(nebula, []), target = useMemo(() => new THREE.Object3D(), []);
  const aim = ((o.props.aim ?? 15) * Math.PI) / 180, headY = H * 0.74, r = Math.min(W * 0.34, H * 0.24);
  return (
    <group>
      {[-1, 1].map(s => <Rb key={s} s={[W * 0.2, H * 0.17, D * 0.62]} p={[s * W * 0.15, H * 0.085, D * 0.14]} rad={H * 0.07} c={white} r={0.45} />)}
      <Rb s={[W * 0.5, H * 0.38, D * 0.5]} p={[0, H * 0.34, -D * 0.06]} rad={H * 0.09} c={white} r={0.45} />
      <Rb s={[W * 0.44, H * 0.3, D * 0.2]} p={[0, H * 0.38, -D * 0.36]} rad={H * 0.04} c="#dcdcd8" r={0.5} />
      {[-1, 1].map(s => <Rb key={s} s={[W * 0.14, H * 0.27, D * 0.22]} p={[s * W * 0.3, H * 0.37, D * 0.06]} rot={[-0.5, 0, s * 0.25]} rad={H * 0.05} c={white} r={0.45} />)}
      <mesh position={[0, headY, 0]} castShadow><sphereGeometry args={[r, 24, 18]} /><meshStandardMaterial color={white} roughness={0.4} /></mesh>
      <mesh position={[0, headY + r * 0.08, r * 0.42]} scale={[0.82, 0.66, 0.66]}><sphereGeometry args={[r, 24, 18]} /><meshStandardMaterial color="#0d1022" roughness={0.12} metalness={0.5} emissive="#5a6cff" emissiveIntensity={on ? 0.6 : 0} /></mesh>
      <mesh geometry={starGeo} position={[0, H * 0.36, D * 0.3]} scale={W * 0.16} castShadow><meshStandardMaterial color="#f6c945" roughness={0.5} emissive="#f6c945" emissiveIntensity={on ? 0.5 : 0} /></mesh>
      <primitive object={target} position={[0, headY + Math.cos(aim) * 50, Math.sin(aim) * 50]} />
      {on && <spotLight position={[0, headY, 0]} target={target} map={tex} castShadow angle={0.92} penumbra={0.3} intensity={(o.props.power ?? 1) * 16000} decay={2}
        shadow-mapSize={[512, 512]} shadow-camera-near={4} shadow-camera-far={320} shadow-bias={-0.002} />}
    </group>
  );
}

export const MODELS: Record<string, (p: P) => any> = {
  e7: DeskE7, lgUltrawide: MonitorLG, k2he: KeyboardK2, mouse: Mouse, wristrest: WristRest, lamicall: LaptopOnStand,
  dock: Dock, dl7400: DockDL7400, mv6: MicMV6, maclock: Maclock, webcam: Webcam, t10: WalkingPadT10, deskpad: DeskPad, astronaut: Astronaut, ledclock: LedClock,
};
