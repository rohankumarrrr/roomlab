import { Suspense, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { matOutline } from '../model/geom';
import { asset } from '../io';
import type { Obj } from '../model/types';
import { DeskE7, DeskPad, LaptopOnStand, MODELS, WalkingPadT10 } from './Gadgets';
import { duvetGeo, pillowGeo, slabGeo } from './geo';
import { FLOOR_LAMP_CD, LAMP_CD } from './Lights';
import { Bx, Cy, Mat, NICKEL, Rb, useGlow } from './shared';
import type { Bulb, Finish } from './shared';
import { wrinkled } from './textures';
import { VinesPiece } from './Vines';

const SOFT = new THREE.Vector2(0.5, 0.5);
const glowing = (m: any) => { if (m) m.castShadow = false; };

let shamTex: THREE.CanvasTexture | null = null;
function shamTexture(w: number, d: number): THREE.Texture {
  const fit = (t: THREE.Texture) => { const c = t.clone(); c.repeat.set(1 / w, 1 / d); c.offset.set(0.5, 0.5); c.needsUpdate = true; return c; };
  if (shamTex) return fit(shamTex);
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 128;
  const c = cv.getContext('2d')!, navy = '#232a40', cyan = '#3aa7cf', lime = '#c3cc2e', grey = '#b3aca2', white = '#ecebe6';
  const band = (x0: number, x1: number, col: string, y0 = 0, y1 = 1) => { c.fillStyle = col; c.fillRect(x0 * 256, y0 * 128, (x1 - x0) * 256 + 1, (y1 - y0) * 128 + 1); };
  band(0, 1, navy); band(0.3, 0.47, cyan); band(0.3, 0.47, lime, 0, 0.38); band(0.47, 0.5, white); band(0.5, 0.6, grey); band(0.6, 0.63, white); band(0.63, 0.8, lime); band(0.63, 0.8, cyan, 0, 0.58);
  shamTex = new THREE.CanvasTexture(cv);
  shamTex.colorSpace = THREE.SRGBColorSpace;
  return fit(shamTex);
}

const frameFinish = (style: string): Finish => (style === 'upholstered' ? 'fabric' : style === 'bars' ? 'plastic' : 'wood');

function Board({ style, w, y0, y1, t, c, soft, floor = true }: { style: string; w: number; y0: number; y1: number; t: number; c: string; soft?: string; floor?: boolean }) {
  const h = y1 - y0, f = frameFinish(style), post = Math.min(3, w * 0.06);
  if (h <= 0.5) return null;
  if (style === 'upholstered') return <Rb s={[w, h, t + 0.8]} p={[0, y0 + h / 2, 0]} rad={1.1} c={soft || c} f="fabric" />;
  if (style === 'bars') {
    const n = Math.max(3, Math.round(w / 7));
    return (
      <group>
        {[-1, 1].map(s => <Cy key={s} r={0.6} h={y1 - (floor ? 0 : y0)} p={[s * (w / 2 - 0.6), (y1 + (floor ? 0 : y0)) / 2, 0]} c={c} f="plastic" seg={12} />)}
        <Cy r={0.6} h={w} p={[0, y1 - 0.6, 0]} rot={[0, 0, Math.PI / 2]} c={c} f="plastic" seg={12} />
        <Cy r={0.45} h={w - 1.2} p={[0, y0 + 1.5, 0]} rot={[0, 0, Math.PI / 2]} c={c} f="plastic" seg={12} />
        {Array.from({ length: n }, (_, i) => <Cy key={i} r={0.3} h={h - 2} p={[(-0.5 + (i + 1) / (n + 1)) * (w - 1.2), y0 + h / 2 + 0.4, 0]} c={c} f="plastic" seg={8} cast={false} />)}
      </group>
    );
  }
  const posts = [-1, 1].map(s => <Bx key={s} s={[post, y1 - (floor ? 0 : y0), t]} p={[s * (w / 2 - post / 2), (y1 + (floor ? 0 : y0)) / 2, 0]} c={c} f={f} grain={1} ease={0.14} />);
  const inner = w - 2 * post;
  if (style === 'framed') {
    const rail = 2.6, slot = Math.min(3.4, h * 0.12), rail2 = 2.2, top = y1, padTop = top - rail - slot - rail2, cols = 6, rows = 2, pw = inner / cols, ph = (padTop - y0) / rows;
    return (
      <group>
        {posts}
        <Bx s={[inner, rail, t]} p={[0, top - rail / 2, 0]} c={c} f="wood" ease={0.14} />
        <Bx s={[post * 0.8, slot, t * 0.8]} p={[0, top - rail - slot / 2, 0]} c={c} f="wood" grain={1} ease={0.1} />
        <Bx s={[inner, rail2, t]} p={[0, top - rail - slot - rail2 / 2, 0]} c={c} f="wood" ease={0.14} />
        <Bx s={[inner, padTop - y0, t * 0.5]} p={[0, (padTop + y0) / 2, -t * 0.2]} c={c} f="wood" ease={0} />
        {Array.from({ length: cols * rows }, (_, i) => (
          <Rb key={i} s={[pw - 0.12, ph - 0.12, t * 0.75]} p={[(-0.5 + ((i % cols) + 0.5) / cols) * inner, y0 + (Math.floor(i / cols) + 0.5) * ph, t * 0.12]} rad={0.5} c={soft || c} f="leather" cast={false} />
        ))}
      </group>
    );
  }
  if (style === 'slats') {
    const rail = Math.min(3.2, h * 0.2), n = Math.max(3, Math.round(inner / 7.2)), sw = Math.min(2.6, (inner / n) * 0.42);
    return (
      <group>
        {posts}
        <Bx s={[inner, rail, t * 0.8]} p={[0, y1 - rail / 2, 0]} c={c} f="wood" ease={0.14} />
        <Bx s={[inner, rail, t * 0.8]} p={[0, y0 + rail / 2, 0]} c={c} f="wood" ease={0.14} />
        {Array.from({ length: n }, (_, i) => <Bx key={i} s={[sw, h - 2 * rail, t * 0.4]} p={[(-0.5 + (i + 0.5) / n) * inner, y0 + h / 2, 0]} c={c} f="wood" grain={1} ease={0.1} />)}
      </group>
    );
  }
  if (style === 'fluted') {
    const n = Math.max(6, Math.round(w / 1.7)), rw = w / n;
    return (
      <group>
        <Bx s={[w, h, t * 0.6]} p={[0, y0 + h / 2, -t * 0.2]} c={c} f="wood" grain={1} ease={0.12} />
        {Array.from({ length: n }, (_, i) => <Cy key={i} r={rw / 2} h={h - 0.4} p={[(-0.5 + (i + 0.5) / n) * w, y0 + h / 2, t * 0.1]} c={c} f="wood" seg={10} cast={false} />)}
      </group>
    );
  }
  return (
    <group>
      {posts}
      <Bx s={[inner + 0.2, h, t * 0.7]} p={[0, y0 + h / 2, 0]} c={c} f="wood" ease={0.14} />
    </group>
  );
}

function Bed({ o }: { o: Obj }) {
  const p = o.props, W = o.w, D = o.d, top = o.h, mt = Math.min(p.mattress ?? 10, top - 2), deck = top - mt;
  const legs = p.base === 'legs' ? Math.min(p.legH ?? 7, deck - 2) : 0, hb = p.headboard || 0;
  const style: string = p.headStyle === 'upholstered' ? 'upholstered' : p.headStyle || 'panel', f = frameFinish(style), tube = style === 'bars', malm = style === 'malm';
  const hbT = hb ? (malm ? 2 : 2.5) : 0, fbT = malm ? 1.75 : 2, railT = malm ? 1.85 : 1.4;
  const foot = Math.max(0, Math.min(p.foot || (malm ? 15 : 0), top + 14));
  const mW = malm ? W - 2 * railT - 0.6 : W - 2, mD = malm ? D - hbT - fbT - 0.6 : D - hbT - 1, mz = malm ? (hbT - fbT) / 2 : (hbT - 1) / 2;
  const n = p.pillows ?? 2, pw = (mW - 4) / n - 1.5;
  const body = deck - legs, railH = tube ? Math.min(body, 1.6) : malm ? Math.max(4, foot - legs) : body;
  const dz = mz - mD / 2 + 19, dl = mD - 19, over = Math.min(mt * 0.72, 8.5);
  const sideOver = malm ? Math.max(1.2, Math.min(over, top - foot - 0.35)) : over;
  const footGap = malm ? sideOver : foot > top ? 0 : over;
  const duvet = useMemo(() => duvetGeo(mW + (malm ? 1.3 : 1.2), dl + (malm ? 0.2 : 0.6), sideOver, footGap, 1.5, 1.5, 3), [mW, dl, sideOver, footGap, malm]);
  const throwGeo = useMemo(() => (p.throw ? duvetGeo(mW + (malm ? 1.8 : 2.6), 17, Math.min(sideOver + (malm ? -0.2 : 1.2), 7), 0, 1.6, 0.7, 7) : null), [mW, sideOver, malm, !!p.throw]);
  const pillow = useMemo(() => pillowGeo(pw, 15.5, 5.6, 2), [pw]), sham = useMemo(() => pillowGeo(pw + 1, 17, 4.6, 5), [pw]), shamMap = useMemo(() => shamTexture(pw + 1, 17), [pw]);
  const sideLen = D - hbT - fbT, sideZ = (hbT - fbT) / 2;
  return (
    <group>
      {malm ? (
        <>
          {hb > 0 && <Bx s={[W, hb, hbT]} p={[0, hb / 2, -D / 2 + hbT / 2]} c={p.headColor || p.frame} f="wood" ease={0.12} />}
          {foot > 0 && <Bx s={[W, foot, fbT]} p={[0, foot / 2, D / 2 - fbT / 2]} c={p.frame} f="wood" ease={0.12} />}
          {[-1, 1].map(s => <Bx key={s} s={[railT, railH, sideLen]} p={[s * (W / 2 - railT / 2), legs + railH / 2, sideZ]} c={p.frame} f="wood" grain={2} ease={0.12} />)}
          <Bx s={[W - 2 * railT, 1.2, sideLen]} p={[0, deck - 0.6, sideZ]} c={p.frame} f="wood" ease={0.05} cast={false} />
          <Bx s={[2, 1.6, sideLen - 1]} p={[0, Math.max(legs + 1.2, deck - 1.8), sideZ]} c="#8a8d92" f="metal" ease={0.05} cast={false} />
        </>
      ) : tube ? (
        <>
          {[-1, 1].map(s => <Bx key={s} s={[1.4, railH, D - hbT]} p={[s * (W / 2 - 0.7), deck - railH / 2, hbT / 2]} c={p.frame} f="plastic" ease={0.2} />)}
          {[-1, 0, 1].map(s => <Bx key={s} s={[W - 2.8, 1.2, 1.4]} p={[0, deck - 0.7, hbT / 2 + s * (D - hbT - 1.4) / 2]} c={p.frame} f="plastic" ease={0.2} />)}
          {Array.from({ length: 7 }, (_, i) => <Bx key={i} s={[W - 2.8, 0.5, 2.6]} p={[0, deck - 0.3, hbT / 2 - (D - hbT) / 2 + ((i + 1) * (D - hbT)) / 8]} c={p.frame} f="plastic" ease={0.1} cast={false} />)}
        </>
      ) : <Bx s={[W, body, D - hbT]} p={[0, (deck + legs) / 2, hbT / 2]} c={p.frame} f={f} ease={0.2} />}
      {!malm && legs > 0 && [-1, 1].map(x => [-1, 1].map(z => (tube
        ? <Cy key={`${x}${z}`} r={0.7} h={legs + (deck - railH - legs)} p={[x * (W / 2 - 0.9), (deck - railH) / 2, z * (D / 2 - 1.4) + (z < 0 ? hbT : 0)]} c={p.frame} f="plastic" seg={12} />
        : <Bx key={`${x}${z}`} s={[2.4, legs, 2.4]} p={[x * (W / 2 - 2), legs / 2, z * (D / 2 - 2.5)]} c={p.frame} f={f} grain={1} ease={0.15} />)))}
      {tube && legs > 0 && [-1, 1].map(x => <Cy key={x} r={0.7} h={deck - railH} p={[x * (W / 2 - 0.9), (deck - railH) / 2, hbT / 2]} c={p.frame} f="plastic" seg={12} />)}
      {p.base === 'storage' && [-1, 1].map(x => [-1, 1].map(z => (
        <group key={`${x}${z}`}>
          <Bx s={[0.6, deck - 5, (D - hbT) / 2 - 5]} p={[x * (W / 2 + 0.2), deck / 2, hbT / 2 + z * (D - hbT) / 4]} c={p.frame} f={f} grain={2} ease={0.12} cast={false} />
          <Bx s={[0.55, 0.8, 6.5]} p={[x * (W / 2 + 0.95), deck / 2, hbT / 2 + z * (D - hbT) / 4]} c={NICKEL} f="brushed" grain={2} ease={0.15} cast={false} />
          {[-1, 1].map(e => <Bx key={e} s={[0.5, 0.5, 0.5]} p={[x * (W / 2 + 0.6), deck / 2, hbT / 2 + z * (D - hbT) / 4 + e * 2.8]} c={NICKEL} f="brushed" ease={0.1} cast={false} />)}
        </group>
      )))}
      {!malm && hb > 0 && <group position={[0, 0, -D / 2 + hbT / 2]}><Board style={style} w={W} y0={style === 'upholstered' ? Math.max(0, legs) : Math.max(0, deck - 3)} y1={hb} t={hbT} c={p.headColor || p.frame} soft={p.headColor || p.frame} /></group>}
      {!malm && foot > deck + 0.5 && <group position={[0, 0, D / 2 - 1]} rotation-y={Math.PI}><Board style={style === 'framed' ? 'panel' : style} w={W} y0={Math.max(0, deck - 3)} y1={foot} t={2} c={p.frame} floor={legs > 0} /></group>}
      <Rb s={[mW, mt, mD]} p={[0, deck + mt / 2, mz]} rad={Math.min(2.2, mt * 0.3)} c={p.sheet} f="cloth" bump={0.5} />
      <mesh geometry={duvet} position={[0, top + 0.12, dz]} castShadow receiveShadow><Mat c={p.duvet} f="cloth" side={THREE.DoubleSide} /></mesh>
      {Array.from({ length: n }, (_, i) => (
        <mesh key={i} geometry={pillow} position={[(i - (n - 1) / 2) * (pw + 1.5), top + 2.5, mz - mD / 2 + 9.4]} rotation={[-0.1, (i - (n - 1) / 2) * 0.05, 0]} castShadow receiveShadow><Mat c={p.pillow} f="cloth" bump={0.7} /></mesh>
      ))}
      {hb > top + 12 && Array.from({ length: p.shams || 0 }, (_, i) => (
        <mesh key={i} geometry={sham} position={[(i - ((p.shams || 0) - 1) / 2) * (pw + 2.4), top + 9.6, mz - mD / 2 + 3.2]} rotation={[-Math.PI / 2 + 0.2, 0, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#ffffff" map={shamMap} roughness={0.95} normalMap={wrinkled().normalMap!} normalScale={SOFT} />
        </mesh>
      ))}
      {throwGeo && <mesh geometry={throwGeo} position={[0, top + 1.75, mz + mD / 2 - (malm ? 19.5 : 21)]} castShadow receiveShadow><Mat c={p.throw} f="cloth" side={THREE.DoubleSide} bump={0.8} /></mesh>}
    </group>
  );
}

function Pull({ w, p }: { w: number; p: [number, number, number] }) {
  return (
    <group position={p}>
      <Bx s={[w, 0.5, 0.5]} p={[0, 0, 0.75]} c={NICKEL} f="brushed" ease={0.14} cast={false} />
      {[-1, 1].map(s => <Bx key={s} s={[0.45, 0.45, 0.6]} p={[s * (w / 2 - 0.7), 0, 0.3]} c={NICKEL} f="brushed" ease={0.1} cast={false} />)}
    </group>
  );
}

function Desk({ o }: { o: Obj }) {
  const c = o.props.color, W = o.w, D = o.d, H = o.h, ped = Math.min(16, W * 0.34);
  return (
    <group>
      <Bx s={[W, 1.5, D]} p={[0, H - 0.75, 0]} c={c} f="wood" ease={0.12} />
      <Bx s={[ped, H - 1.5, D - 1]} p={[-W / 2 + ped / 2, (H - 1.5) / 2, 0]} c={c} f="wood" grain={1} ease={0.1} />
      <Bx s={[1.4, H - 1.5, D - 1]} p={[W / 2 - 0.7, (H - 1.5) / 2, 0]} c={c} f="wood" grain={1} ease={0.1} />
      <Bx s={[W - ped, H * 0.45, 0.75]} p={[ped / 2, H - 1.5 - H * 0.225, -D / 2 + 0.9]} c={c} f="wood" ease={0.08} />
      {[0, 1, 2].map(i => {
        const dh = (H - 3) / 3;
        return (
          <group key={i}>
            <Bx s={[ped - 0.7, dh - 0.35, 0.7]} p={[-W / 2 + ped / 2, H - 1.8 - dh * (i + 0.5), D / 2 - 0.42]} c={c} f="wood" ease={0.1} cast={false} />
            <Pull w={ped - 4} p={[-W / 2 + ped / 2, H - 1.8 - dh * (i + 0.5) + dh * 0.2, D / 2 - 0.08]} />
          </group>
        );
      })}
    </group>
  );
}

function Chair({ o }: { o: Obj }) {
  const c = o.props.color, H = o.h, seat = Math.min(19, H * 0.44), W = Math.min(o.w, 24), back = H - seat - 1, dark = '#19191b';
  return (
    <group>
      {[0, 1, 2, 3, 4].map(i => (
        <group key={i} rotation-y={(i * 2 * Math.PI) / 5}>
          <Bx s={[11.5, 1.1, 1.9]} p={[5.9, 3, 0]} rot={[0, 0, -0.07]} c={dark} f="plastic" ease={0.3} />
          <Cy r={1.05} h={0.9} p={[11.2, 1.05, 0]} rot={[Math.PI / 2, 0, 0]} c="#111112" f="plastic" seg={14} />
        </group>
      ))}
      <Cy r={1.5} r2={1.7} h={3.2} p={[0, 4.6, 0]} c={dark} f="plastic" seg={16} />
      <Cy r={0.95} h={seat - 8.5} p={[0, (seat - 2.5 + 6) / 2, 0]} c="#3a3a3d" f="metal" seg={16} />
      <Bx s={[W * 0.6, 1, W * 0.6]} p={[0, seat - 3.2, 0]} c={dark} f="plastic" />
      <Rb s={[W - 3.5, 4.4, W - 4]} p={[0, seat - 0.6, -0.3]} rad={1.9} c={c} f="leather" />
      <Rb s={[W - 4.5, back * 0.62, 4.2]} p={[0, seat + back * 0.33, W / 2 - 3.6]} rot={[0.12, 0, 0]} rad={1.9} c={c} f="leather" />
      <Rb s={[W - 6, back * 0.4, 4]} p={[0, seat + back * 0.8, W / 2 - 2.2]} rot={[0.02, 0, 0]} rad={1.9} c={c} f="leather" />
      {[-1, 1].map(s => (
        <group key={s}>
          <Rb s={[2.6, 1.7, 11.5]} p={[s * (W / 2 - 1.3), seat + 7.6, 0.4]} rad={0.8} c={c} f="leather" />
          <Bx s={[1.5, 8, 1.8]} p={[s * (W / 2 - 1.3), seat + 3.2, 3.2]} rot={[0.25, 0, 0]} c={dark} f="plastic" ease={0.4} />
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
        {[-1, 1].map(s => <Bx key={s} s={[t, bh - t, D]} p={[s * (W / 2 - t / 2), legs + (bh - t) / 2, 0]} c={p.color} f="wood" grain={1} ease={0.06} />)}
        <Bx s={[W, t, D]} p={[0, H - t / 2, 0]} c={p.color} f="wood" ease={0.07} />
        <Bx s={[innerW, bh - t, Math.max(1, D - 1.25)]} p={[0, legs + (bh - t) / 2, -0.625]} c={p.color} f="wood" grain={1} ease={0.05} />
        {plinth > 0 && <Bx s={[innerW, plinth, 0.72]} p={[0, legs + plinth / 2, D / 2 - 1.12]} c={p.color} f="wood" ease={0.05} cast={false} />}
        {Array.from({ length: n }, (_, i) => {
          const base = y0 + i * slot;
          return (
            <group key={i}>
              <Bx s={[fw + 0.08, gap + 0.18, 0.14]} p={[0, base + slot - gap / 2, D / 2 - 1.14]} c="#211b17" f="wood" ease={0.02} cast={false} />
              <Bx s={[fw, fh, ft]} p={[0, base + fh / 2 + 0.07, D / 2 - ft / 2]} c={p.color} f="wood" ease={0.07} cast={false} />
              <Bx s={[fw, 0.34, 0.5]} p={[0, base + fh + 0.12, D / 2 - 0.44]} rot={[-0.65, 0, 0]} c={p.color} f="wood" ease={0.04} cast={false} />
            </group>
          );
        })}
        {legs > 0 && [-1, 1].map(x => [-1, 1].map(z => <Bx key={`${x}${z}`} s={[1.6, legs, 1.6]} p={[x * (W / 2 - 1.4), legs / 2, z * (D / 2 - 1.6)]} c={p.color} f="wood" grain={1} ease={0.15} />))}
      </group>
    );
  }
  const dh = (bh - 2.2) / n;
  return (
    <group>
      <Bx s={[W - 0.5, bh - 1, D - 0.9]} p={[0, legs + (bh - 1) / 2, -0.45]} c={p.color} f="wood" grain={1} ease={0.1} />
      <Bx s={[W, 1, D]} p={[0, H - 0.5, 0]} c={p.color} f="wood" ease={0.14} />
      {Array.from({ length: n }, (_, i) => (
        <group key={i}>
          <Bx s={[W - 1.3, dh - 0.4, 0.8]} p={[0, legs + 0.9 + dh * (i + 0.5), D / 2 - 0.42]} c={p.color} f="wood" ease={0.12} cast={false} />
          <Pull w={Math.min(9, W * 0.38)} p={[0, legs + 0.9 + dh * (i + 0.5) + dh * 0.18, D / 2 - 0.03]} />
        </group>
      ))}
      {legs > 0 && [-1, 1].map(x => [-1, 1].map(z => <Bx key={`${x}${z}`} s={[1.6, legs, 1.6]} p={[x * (W / 2 - 1.4), legs / 2, z * (D / 2 - 1.6)]} c={p.color} f="wood" grain={1} ease={0.15} />))}
    </group>
  );
}

function Bookshelf({ o }: { o: Obj }) {
  const p = o.props, W = o.w, D = o.d, H = o.h, n = p.shelves || 4;
  return (
    <group>
      {[-1, 1].map(s => <Bx key={s} s={[0.9, H, D]} p={[s * (W / 2 - 0.45), H / 2, 0]} c={p.color} f="laminate" ease={0.08} />)}
      <Bx s={[W, H, 0.4]} p={[0, H / 2, -D / 2 + 0.2]} c={p.color} f="laminate" ease={0} />
      {Array.from({ length: n + 1 }, (_, i) => <Bx key={i} s={[W - 1.8, 0.9, D - 0.4]} p={[0, 1.5 + (i * (H - 2)) / n, 0.2]} c={p.color} f="laminate" ease={0.08} />)}
    </group>
  );
}

function Bench({ o }: { o: Obj }) {
  const c = o.props.color, W = o.w, D = o.d, H = o.h;
  return (
    <group>
      <Bx s={[W, 1.6, D]} p={[0, H - 0.8, 0]} c={c} f="wood" ease={0.18} />
      {[-1, 1].map(x => [-1, 1].map(z => <Bx key={`${x}${z}`} s={[1.8, H - 1.6, 1.8]} p={[x * (W / 2 - 1.6), (H - 1.6) / 2, z * (D / 2 - 1.6)]} c={c} f="wood" grain={1} ease={0.15} />))}
    </group>
  );
}

function Rug({ o }: { o: Obj }) {
  const p = o.props, clear = !!p.clear, t = clear ? 0.14 : 0.3, plain = (p.shape || 'rect') === 'rect' && !clear && o.w > 14 && o.d > 14;
  const outer = useMemo(() => slabGeo(matOutline(o.w, o.d, p), t, clear ? 0.04 : 0), [o.w, o.d, t, p.shape, p.lipW, p.lipD, p.radius, clear]);
  const inner = useMemo(() => (plain ? slabGeo(matOutline(o.w - 6, o.d - 6, p), 0.1) : null), [o.w, o.d, plain, p.radius]);
  const rim = useMemo(() => new THREE.BufferGeometry().setFromPoints(matOutline(o.w, o.d, p).map(([x, z]) => new THREE.Vector3(x, t + 0.03, z))), [o.w, o.d, t, p.shape, p.lipW, p.lipD, p.radius]);
  return (
    <group>
      <mesh geometry={outer} receiveShadow>
        {clear
          ? <meshStandardMaterial color="#eef5f8" transparent opacity={0.32} roughness={0.08} metalness={0} depthWrite={false} envMapIntensity={1.6} />
          : <Mat c={plain ? p.border || p.color : p.color} f="carpet" bump={0.7} />}
      </mesh>
      {inner && <mesh geometry={inner} position={[0, 0.3, 0]} receiveShadow><Mat c={p.color} f="carpet" bump={0.7} /></mesh>}
      {clear && <lineLoop geometry={rim}><lineBasicMaterial color="#f4fbff" transparent opacity={0.5} /></lineLoop>}
    </group>
  );
}

function Monitor({ o }: { o: Obj }) {
  const screen = useGlow().screen;
  const W = o.w, H = o.h, ph = Math.min(o.props.panelH || W * 0.45, H - 2);
  return (
    <group>
      <Bx s={[Math.min(11, W * 0.4), 0.6, Math.min(o.d, 8)]} p={[0, 0.3, 0]} c="#1b1b1e" f="plastic" ease={0.2} />
      <Bx s={[2, H - ph / 2, 1.2]} p={[0, (H - ph / 2) / 2, -1.2]} c="#1b1b1e" f="plastic" ease={0.2} />
      <Bx s={[W, ph, 1.1]} p={[0, H - ph / 2, 0]} c="#151517" f="plastic" ease={0.15} />
      <mesh position={[0, H - ph / 2, 0.58]}>
        <planeGeometry args={[W - 0.7, ph - 0.7]} />
        <meshStandardMaterial color="#07080b" emissive="#2b3350" emissiveIntensity={screen * 0.5} roughness={0.18} />
      </mesh>
    </group>
  );
}

function Lamp({ o, bulb, floor }: { o: Obj; bulb: Bulb; floor?: boolean }) {
  const g = useGlow(), H = o.h, c = o.props.color, on = !!o.props.on && bulb.power > 0, lit = on && !g.studio, shine = g.lamp * (0.6 + 0.4 * bulb.power), sr = floor ? 6 : 3.1, sh = floor ? 10 : 4.6;
  if (o.props.style === 'globe') {
    const r = Math.min(o.w, o.d) / 2, bh = H * 0.3, gh = H - bh;
    return (
      <group>
        <Cy r={r * 0.88} r2={r * 0.92} h={bh} p={[0, bh / 2, 0]} c={c} f="plastic" />
        <mesh position={[0, bh + gh / 2 - 0.2, 0]} scale={[1, gh / (2 * r), 1]}>
          <sphereGeometry args={[r, 32, 20]} />
          <meshStandardMaterial ref={glowing} color="#f4f1e8" emissive={bulb.color} emissiveIntensity={on ? shine : 0} roughness={0.3} />
        </mesh>
        {lit && <pointLight position={[0, bh + gh / 2, 0]} color={bulb.color} intensity={bulb.power * LAMP_CD} decay={2} />}
      </group>
    );
  }
  return (
    <group>
      <Cy r={floor ? 5 : 2.8} h={0.8} p={[0, 0.4, 0]} c={c} f="metal" />
      <Cy r={floor ? 0.5 : 0.35} h={H - sh} p={[0, (H - sh) / 2, 0]} c={c} f="metal" seg={12} />
      <mesh position={[0, H - sh / 2, 0]}>
        <cylinderGeometry args={[sr * 0.7, sr, sh, 32, 1, true]} />
        <meshStandardMaterial ref={glowing} color={on ? '#000000' : floor ? '#efe9dc' : c} emissive={bulb.color} emissiveIntensity={on ? shine * 0.8 : 0} metalness={floor || on ? 0 : 0.5} roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      {lit && <pointLight position={[0, H - sh * 0.4, 0]} color={bulb.color} intensity={bulb.power * (floor ? FLOOR_LAMP_CD : LAMP_CD)} decay={2} />}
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
      <Cy r={r * 0.75} r2={r * 0.6} h={ph} p={[0, ph / 2, 0]} c={o.props.pot} f="plastic" />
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
  return <mesh position={[0, 0, z]} receiveShadow><planeGeometry args={[w, h]} /><meshStandardMaterial map={tex} roughness={0.5} /></mesh>;
}
function Art({ o }: { o: Obj }) {
  const p = o.props, b = p.border || 0, iw = o.w - 2 * b, ih = o.h - 2 * b;
  return (
    <group>
      <Bx s={[o.w, o.h, o.d]} p={[0, 0, o.d / 2]} c={b ? p.frame || '#111113' : p.color} r={b ? 0.5 : 0.9} ease={b ? 0.08 : 0} />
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
    case 'keyboard': return <Rb s={[o.w, o.h, o.d]} p={[0, o.h / 2, 0]} rad={0.3} c={o.props.color || '#2a2a2e'} f="plastic" r={0.7} />;
    case 'deskMat': return <DeskPad o={o} />;
    case 'lamp': return <Lamp o={o} bulb={bulb} />;
    case 'floorLamp': return <Lamp o={o} bulb={bulb} floor />;
    case 'plant': return <Plant o={o} />;
    case 'art': return <Art o={o} />;
    case 'vines': return <VinesPiece o={o} />;
    case 'wallShelf': return <Bx s={[o.w, o.h, o.d]} p={[0, 0, o.d / 2]} c={o.props.color} f="laminate" ease={0.1} />;
    case 'mirror': return (
      <group>
        <Bx s={[o.w, o.h, o.d]} p={[0, 0, o.d / 2]} c={o.props.frame} f="plastic" ease={0.1} />
        <mesh position={[0, 0, o.d + 0.03]}><planeGeometry args={[o.w - 1.5, o.h - 1.5]} /><meshStandardMaterial color="#e9eef0" metalness={1} roughness={0.03} /></mesh>
      </group>
    );
    default: return <Rb s={[o.w, o.h, o.d]} p={[0, o.h / 2, 0]} rad={0.25} c={o.props.color || '#8f8a96'} f="plastic" r={0.7} />;
  }
}
