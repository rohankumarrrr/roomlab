import { Suspense, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { matOutline } from '../../model/geom';
import type { Bulb } from '../shared';
import { asset } from '../../io';
import type { Obj } from '../../model/types';
import { DeskE7, DeskPad, LaptopOnStand, MODELS, WalkingPadT10 } from './Gadgets';
import { Bx, Cy, Rb } from './shared';
import { VinesPiece } from './Vines';


function Bed({ o }: { o: Obj }) {
  const p = o.props, W = o.w, D = o.d, top = o.h, mt = Math.min(p.mattress ?? 10, top - 2), deck = top - mt;
  const legs = p.base === 'legs' ? Math.min(p.legH ?? 7, deck - 2) : 0, hb = p.headboard || 0;
  const soft = p.headStyle === 'upholstered', malm = p.headStyle === 'malm';
  const hbT = hb ? (malm ? 2 : 2.5) : 0, fbT = malm ? 1.75 : 2, railT = malm ? 1.85 : 1.4;
  const foot = Math.max(0, Math.min(p.foot || (malm ? 15 : 0), top + 14));
  const mW = malm ? W - 2 * railT - 0.6 : W - 2, mD = malm ? D - hbT - fbT - 0.6 : D - hbT - 1, mz = malm ? (hbT - fbT) / 2 : (hbT - 1) / 2;
  const n = p.pillows ?? 2, pw = (mW - 4) / n - 1.5, sideLen = D - hbT - fbT, sideZ = (hbT - fbT) / 2, railH = Math.max(4, foot - legs);
  const drapeH = malm ? Math.max(1.2, Math.min(mt * 0.55, top - foot - 0.35)) : mt * 0.55;
  return (
    <group>
      {malm ? (
        <>
          {hb > 0 && <Bx s={[W, hb, hbT]} p={[0, hb / 2, -D / 2 + hbT / 2]} c={p.headColor || p.frame} r={0.58} />}
          {foot > 0 && <Bx s={[W, foot, fbT]} p={[0, foot / 2, D / 2 - fbT / 2]} c={p.frame} r={0.58} />}
          {[-1, 1].map(s => <Bx key={s} s={[railT, railH, sideLen]} p={[s * (W / 2 - railT / 2), legs + railH / 2, sideZ]} c={p.frame} r={0.58} />)}
          <Bx s={[W - 2 * railT, 1.2, sideLen]} p={[0, deck - 0.6, sideZ]} c={p.frame} r={0.6} cast={false} />
        </>
      ) : (
        <>
          <Bx s={[W, deck - legs, D - hbT]} p={[0, (deck + legs) / 2, hbT / 2]} c={p.frame} r={0.6} />
          {legs > 0 && [-1, 1].map(x => [-1, 1].map(z => <Bx key={`${x}${z}`} s={[2.4, legs, 2.4]} p={[x * (W / 2 - 2), legs / 2, z * (D / 2 - 2.5)]} c={p.frame} r={0.6} />))}
          {hb > 0 && (soft
            ? <Rb s={[W, hb - 3, hbT + 1]} p={[0, (hb + 3) / 2, -D / 2 + hbT / 2]} rad={1.2} c={p.headColor || p.frame} r={0.9} />
            : <Bx s={[W, hb, hbT]} p={[0, hb / 2, -D / 2 + hbT / 2]} c={p.headColor || p.frame} r={0.6} />)}
        </>
      )}
      {p.base === 'storage' && [-1, 1].map(x => [-1, 1].map(z => (
        <group key={`${x}${z}`}>
          <Bx s={[0.5, deck - 5, (D - hbT) / 2 - 5]} p={[x * (W / 2 + 0.15), deck / 2, hbT / 2 + z * (D - hbT) / 4]} c={p.frame} r={0.5} cast={false} />
          <Bx s={[0.5, 0.8, 6]} p={[x * (W / 2 + 0.6), deck / 2, hbT / 2 + z * (D - hbT) / 4]} c="#b9b6ae" m={0.7} r={0.4} cast={false} />
        </group>
      )))}
      <Rb s={[mW, mt, mD]} p={[0, deck + mt / 2, mz]} rad={2} c={p.sheet} r={0.95} />
      <Rb s={[mW + (malm ? 1.2 : 2.4), 2.6, mD - 19]} p={[0, top + 0.5, mz + 9.5]} rad={1.2} c={p.duvet} r={1} />
      <Rb s={[mW + (malm ? 1.4 : 2.6), drapeH, mD - 19]} p={[0, top - drapeH / 2, mz + 9.5]} rad={0.8} c={p.duvet} r={1} />
      {Array.from({ length: n }, (_, i) => (
        <Rb key={i} s={[pw, 4.6, 15]} p={[(i - (n - 1) / 2) * (pw + 1.5), top + 2, mz - mD / 2 + 9]} rad={2.2} c={p.pillow} r={1} />
      ))}
      {p.throw && <Rb s={[mW + (malm ? 1.8 : 3), 1.2, 17]} p={[0, top + 2.1, mz + mD / 2 - 11]} rad={0.55} c={p.throw} r={1} />}
    </group>
  );
}

function Desk({ o }: { o: Obj }) {
  const c = o.props.color, W = o.w, D = o.d, H = o.h, ped = Math.min(16, W * 0.34);
  return (
    <group>
      <Bx s={[W, 1.5, D]} p={[0, H - 0.75, 0]} c={c} r={0.55} />
      <Bx s={[ped, H - 1.5, D - 1]} p={[-W / 2 + ped / 2, (H - 1.5) / 2, 0]} c={c} r={0.55} />
      <Bx s={[1.4, H - 1.5, D - 1]} p={[W / 2 - 0.7, (H - 1.5) / 2, 0]} c={c} r={0.55} />
      <Bx s={[W - ped, H * 0.45, 0.75]} p={[ped / 2, H - 1.5 - H * 0.225, -D / 2 + 0.9]} c={c} r={0.55} />
      {[0, 1, 2].map(i => <Bx key={i} s={[ped - 3, 0.5, 0.5]} p={[-W / 2 + ped / 2, H - 6 - i * 7.5, D / 2 - 0.3]} c="#b9b6ae" m={0.8} r={0.35} cast={false} />)}
    </group>
  );
}

function Chair({ o }: { o: Obj }) {
  const c = o.props.color, H = o.h, seat = Math.min(19, H * 0.44), W = Math.min(o.w, 24);
  return (
    <group>
      {[0, 1, 2, 3, 4].map(i => <group key={i} rotation-y={(i * 2 * Math.PI) / 5}><Bx s={[11.5, 1.1, 1.8]} p={[5.8, 2.6, 0]} c="#1a1a1c" r={0.5} /></group>)}
      <Cy r={1.2} h={seat - 5} p={[0, (seat - 2) / 2 + 1, 0]} c="#2a2a2d" m={0.6} />
      <Rb s={[W - 4, 4, W - 5]} p={[0, seat - 1, -0.5]} rad={1.6} c={c} r={0.8} />
      <Rb s={[W - 5, H - seat - 2, 3.6]} p={[0, seat + (H - seat) / 2, W / 2 - 3.5]} rot={[0.1, 0, 0]} rad={1.6} c={c} r={0.8} />
      {[-1, 1].map(s => (
        <group key={s}>
          <Bx s={[2.2, 1.4, 11]} p={[s * (W / 2 - 1.6), seat + 7.5, 0.5]} c="#1a1a1c" r={0.6} />
          <Bx s={[1.4, 7.5, 1.6]} p={[s * (W / 2 - 1.6), seat + 3.4, 3]} c="#1a1a1c" r={0.6} />
        </group>
      ))}
    </group>
  );
}

function Cabinet({ o }: { o: Obj }) {
  const p = o.props, W = o.w, D = o.d, H = o.h, legs = Math.min(p.legH || 0, H - 6), n = p.drawers || 2, bh = H - legs;
  if (p.pulls === 'integrated') {
    const t = 0.72, plinth = legs > 0 ? 0.6 : Math.min(2.1, bh * 0.14), innerW = Math.max(2, W - 2 * t);
    const y0 = legs + plinth, span = Math.max(2, H - t - y0), slot = span / n, gap = Math.min(1.05, slot * 0.14);
    const fh = Math.max(1.2, slot - gap - 0.14), fw = Math.max(1.5, innerW - 0.18), ft = 0.72;
    return (
      <group>
        {[-1, 1].map(s => <Bx key={s} s={[t, bh - t, D]} p={[s * (W / 2 - t / 2), legs + (bh - t) / 2, 0]} c={p.color} r={0.58} />)}
        <Bx s={[W, t, D]} p={[0, H - t / 2, 0]} c={p.color} r={0.56} />
        <Bx s={[innerW, bh - t, Math.max(1, D - 1.25)]} p={[0, legs + (bh - t) / 2, -0.625]} c={p.color} r={0.6} />
        {plinth > 0 && <Bx s={[innerW, plinth, 0.72]} p={[0, legs + plinth / 2, D / 2 - 1.12]} c={p.color} r={0.6} cast={false} />}
        {Array.from({ length: n }, (_, i) => {
          const base = y0 + i * slot;
          return (
            <group key={i}>
              <Bx s={[fw + 0.08, gap + 0.18, 0.14]} p={[0, base + slot - gap / 2, D / 2 - 1.14]} c="#211b17" r={0.8} cast={false} />
              <Bx s={[fw, fh, ft]} p={[0, base + fh / 2 + 0.07, D / 2 - ft / 2]} c={p.color} r={0.56} cast={false} />
              <Bx s={[fw, 0.34, 0.5]} p={[0, base + fh + 0.12, D / 2 - 0.44]} rot={[-0.65, 0, 0]} c={p.color} r={0.56} cast={false} />
            </group>
          );
        })}
        {legs > 0 && [-1, 1].map(x => [-1, 1].map(z => <Bx key={`${x}${z}`} s={[1.6, legs, 1.6]} p={[x * (W / 2 - 1.4), legs / 2, z * (D / 2 - 1.6)]} c={p.color} r={0.6} />))}
      </group>
    );
  }
  const dh = (bh - 1.2) / n;
  return (
    <group>
      <Bx s={[W, bh, D - 0.6]} p={[0, legs + bh / 2, -0.3]} c={p.color} r={0.6} />
      {Array.from({ length: n }, (_, i) => (
        <group key={i}>
          <Bx s={[W - 1.4, dh - 0.9, 0.7]} p={[0, legs + 0.6 + dh * (i + 0.5), D / 2 - 0.35]} c={p.color} r={0.55} cast={false} />
          <Bx s={[Math.min(8, W * 0.3), 0.6, 0.6]} p={[0, legs + 0.6 + dh * (i + 0.5) + dh * 0.22, D / 2 + 0.3]} c="#b9b6ae" m={0.8} r={0.35} cast={false} />
        </group>
      ))}
      {legs > 0 && [-1, 1].map(x => [-1, 1].map(z => <Bx key={`${x}${z}`} s={[1.6, legs, 1.6]} p={[x * (W / 2 - 1.4), legs / 2, z * (D / 2 - 1.6)]} c={p.color} r={0.6} />))}
    </group>
  );
}

function Bookshelf({ o }: { o: Obj }) {
  const p = o.props, W = o.w, D = o.d, H = o.h, n = p.shelves || 4;
  return (
    <group>
      {[-1, 1].map(s => <Bx key={s} s={[0.9, H, D]} p={[s * (W / 2 - 0.45), H / 2, 0]} c={p.color} r={0.6} />)}
      <Bx s={[W, H, 0.4]} p={[0, H / 2, -D / 2 + 0.2]} c={p.color} r={0.6} />
      {Array.from({ length: n + 1 }, (_, i) => <Bx key={i} s={[W - 1.8, 0.9, D - 0.4]} p={[0, 1.5 + (i * (H - 2)) / n, 0.2]} c={p.color} r={0.6} />)}
    </group>
  );
}

function Bench({ o }: { o: Obj }) {
  const c = o.props.color, W = o.w, D = o.d, H = o.h;
  return (
    <group>
      <Bx s={[W, 1.6, D]} p={[0, H - 0.8, 0]} c={c} r={0.6} />
      {[-1, 1].map(x => [-1, 1].map(z => <Bx key={`${x}${z}`} s={[1.8, H - 1.6, 1.8]} p={[x * (W / 2 - 1.6), (H - 1.6) / 2, z * (D / 2 - 1.6)]} c={c} r={0.6} />))}
    </group>
  );
}

function Rug({ o }: { o: Obj }) {
  const p = o.props, clear = !!p.clear, t = clear ? 0.14 : 0.3, plain = (p.shape || 'rect') === 'rect' && !clear && o.w > 14 && o.d > 14;
  const cut = (w: number, d: number, depth: number) => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(matOutline(w, d, p).map(([x, z]) => new THREE.Vector2(x, -z))), { depth, bevelEnabled: false, curveSegments: 6 });
    g.rotateX(-Math.PI / 2);
    return g;
  };
  const outer = useMemo(() => cut(o.w, o.d, t), [o.w, o.d, t, p.shape, p.lipW, p.lipD, p.radius, clear]);
  const inner = useMemo(() => (plain ? cut(o.w - 6, o.d - 6, 0.1) : null), [o.w, o.d, plain, p.radius]);
  const rim = useMemo(() => new THREE.BufferGeometry().setFromPoints(matOutline(o.w, o.d, p).map(([x, z]) => new THREE.Vector3(x, t + 0.03, z))), [o.w, o.d, t, p.shape, p.lipW, p.lipD, p.radius]);
  return (
    <group>
      <mesh geometry={outer} receiveShadow>
        {clear
          ? <meshStandardMaterial color="#eef5f8" transparent opacity={0.4} roughness={0.1} metalness={0.15} depthWrite={false} />
          : <meshStandardMaterial color={plain ? p.border || p.color : p.color} roughness={1} />}
      </mesh>
      {inner && <mesh geometry={inner} position={[0, 0.3, 0]} receiveShadow><meshStandardMaterial color={p.color} roughness={1} /></mesh>}
      {clear && <lineLoop geometry={rim}><lineBasicMaterial color="#f4fbff" transparent opacity={0.85} /></lineLoop>}
    </group>
  );
}

function Monitor({ o }: { o: Obj }) {
  const W = o.w, H = o.h, ph = Math.min(o.props.panelH || W * 0.45, H - 2);
  return (
    <group>
      <Bx s={[Math.min(11, W * 0.4), 0.6, Math.min(o.d, 8)]} p={[0, 0.3, 0]} c="#1b1b1e" r={0.5} m={0.4} />
      <Bx s={[2, H - ph / 2, 1.2]} p={[0, (H - ph / 2) / 2, -1.2]} c="#1b1b1e" r={0.5} m={0.4} />
      <Bx s={[W, ph, 1.1]} p={[0, H - ph / 2, 0]} c="#151517" r={0.5} />
      <mesh position={[0, H - ph / 2, 0.58]}>
        <planeGeometry args={[W - 0.7, ph - 0.7]} />
        <meshStandardMaterial color="#0b0c10" emissive="#2b3350" emissiveIntensity={0.55} roughness={0.25} />
      </mesh>
    </group>
  );
}

function Lamp({ o, bulb, floor }: { o: Obj; bulb: Bulb; floor?: boolean }) {
  const H = o.h, c = o.props.color, on = !!o.props.on, sr = floor ? 6 : 3.1, sh = floor ? 10 : 4.6;
  if (o.props.style === 'globe') {
    const r = Math.min(o.w, o.d) / 2, bh = H * 0.3, gh = H - bh;
    return (
      <group>
        <Cy r={r * 0.88} h={bh} p={[0, bh / 2, 0]} c={c} />
        <mesh position={[0, bh + gh / 2 - 0.2, 0]} scale={[1, gh / (2 * r), 1]}>
          <sphereGeometry args={[r, 28, 18]} />
          <meshStandardMaterial color="#fbf8f0" emissive={bulb.color} emissiveIntensity={on ? 0.55 + 0.75 * bulb.power : 0} roughness={0.35} />
        </mesh>
        {on && <pointLight position={[0, bh + gh / 2, 0]} color={bulb.color} intensity={bulb.power * 2400} distance={170} decay={2} />}
      </group>
    );
  }
  return (
    <group>
      <Cy r={floor ? 5 : 2.8} h={0.8} p={[0, 0.4, 0]} c={c} m={0.6} />
      <Cy r={floor ? 0.5 : 0.35} h={H - sh} p={[0, (H - sh) / 2, 0]} c={c} m={0.6} />
      <Cy r={sr * 0.7} r2={sr} h={sh} p={[0, H - sh / 2, 0]} c={floor ? '#efe9dc' : c} e={bulb.color} ei={on ? 0.5 + 0.7 * bulb.power : 0} m={floor ? 0 : 0.5} cast={false} />
      {on && <pointLight position={[0, H - sh * 0.4, 0]} color={bulb.color} intensity={bulb.power * (floor ? 5200 : 2600)} distance={170} decay={2} />}
    </group>
  );
}

function Plant({ o }: { o: Obj }) {
  const H = o.h, r = Math.min(o.w, o.d) / 2, ph = Math.max(2.5, H * 0.3);
  const leaves = useMemo(() => {
    let s = Math.round(o.w * 31 + o.h * 17) || 5;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    return Array.from({ length: 7 }, () => ({ p: [(rnd() - 0.5) * r * 1.3, ph + (H - ph) * (0.25 + rnd() * 0.6), (rnd() - 0.5) * r * 1.3] as [number, number, number], s: r * (0.45 + rnd() * 0.4), c: ['#4d7a4a', '#3f6b42', '#5f8f52'][Math.floor(rnd() * 3)] }));
  }, [o.w, o.h, r, ph, H]);
  return (
    <group>
      <Cy r={r * 0.75} r2={r * 0.6} h={ph} p={[0, ph / 2, 0]} c={o.props.pot} />
      {leaves.map((l, i) => (
        <mesh key={i} position={l.p} scale={[1, (H - ph) / (r * 2.4), 1]} castShadow>
          <icosahedronGeometry args={[l.s, 1]} />
          <meshStandardMaterial color={l.c} roughness={0.9} flatShading />
        </mesh>
      ))}
    </group>
  );
}

function Picture({ url, w, h, z }: { url: string; w: number; h: number; z: number }) {
  const tex = useLoader(THREE.TextureLoader, asset(url));
  tex.colorSpace = THREE.SRGBColorSpace;
  return <mesh position={[0, 0, z]}><planeGeometry args={[w, h]} /><meshStandardMaterial map={tex} roughness={0.9} /></mesh>;
}
function Art({ o }: { o: Obj }) {
  const p = o.props, b = p.border || 0, iw = o.w - 2 * b, ih = o.h - 2 * b;
  return (
    <group>
      <Bx s={[o.w, o.h, o.d]} p={[0, 0, o.d / 2]} c={b ? p.frame || '#111113' : p.color} r={b ? 0.5 : 0.9} />
      {b > 0 && !p.image && <Bx s={[iw, ih, 0.05]} p={[0, 0, o.d + 0.02]} c={p.color} r={0.9} cast={false} />}
      {p.image && <Suspense fallback={null}><Picture url={p.image} w={iw} h={ih} z={o.d + 0.06} /></Suspense>}
    </group>
  );
}

export function PieceMesh({ o, bulb }: { o: Obj; bulb: Bulb }) {
  const Model = o.props.model ? MODELS[o.props.model] : null;
  if (Model) return <Model o={o} />;
  switch (o.kind) {
    case 'bed': return <Bed o={o} />;
    case 'standingDesk': return <DeskE7 o={o} />;
    case 'desk': return <Desk o={o} />;
    case 'chair': return <Chair o={o} />;
    case 'nightstand': case 'dresser': return <Cabinet o={o} />;
    case 'bookshelf': return <Bookshelf o={o} />;
    case 'bench': return <Bench o={o} />;
    case 'rug': return <Rug o={o} />;
    case 'walkingPad': return <WalkingPadT10 o={o} />;
    case 'monitor': return <Monitor o={o} />;
    case 'laptop': return <LaptopOnStand o={o} />;
    case 'keyboard': return <Rb s={[o.w, o.h, o.d]} p={[0, o.h / 2, 0]} rad={0.3} c={o.props.color || '#2a2a2e'} r={0.7} />;
    case 'deskMat': return <DeskPad o={o} />;
    case 'lamp': return <Lamp o={o} bulb={bulb} />;
    case 'floorLamp': return <Lamp o={o} bulb={bulb} floor />;
    case 'plant': return <Plant o={o} />;
    case 'art': return <Art o={o} />;
    case 'vines': return <VinesPiece o={o} />;
    case 'wallShelf': return <Bx s={[o.w, o.h, o.d]} p={[0, 0, o.d / 2]} c={o.props.color} r={0.6} />;
    case 'mirror': return (
      <group>
        <Bx s={[o.w, o.h, o.d]} p={[0, 0, o.d / 2]} c={o.props.frame} r={0.5} />
        <mesh position={[0, 0, o.d + 0.03]}><planeGeometry args={[o.w - 1.5, o.h - 1.5]} /><meshStandardMaterial color="#cfd6dc" metalness={0.9} roughness={0.08} /></mesh>
      </group>
    );
    default: return <Rb s={[o.w, o.h, o.d]} p={[0, o.h / 2, 0]} rad={0.25} c={o.props.color || '#8f8a96'} r={0.7} />;
  }
}
