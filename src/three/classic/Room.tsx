import { useMemo } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { ceilingH, openings, wallFrame } from '../../model/geom';
import type { Opening } from '../../model/geom';
import type { LightState, PaintState, RoomSpec, WallId } from '../../model/types';
import { WALLS } from '../../model/types';
import { CUT } from '../shared';
import { Bx, carpetTexture, Cy, Ghost, PanelDoor } from './shared';

const T = 4.5;
const ROUGH = { flat: 0.97, eggshell: 0.84, satin: 0.6 };

function Casing({ o, trim }: { o: Opening; trim: string }) {
  const w = o.u1 - o.u0, c = o.c, win = o.id === 'window', bottom = win ? o.v0 - c : 0, top = o.v1 + c;
  return (
    <group>
      <Bx s={[c, top - bottom, 0.8]} p={[o.u0 - c / 2, (top + bottom) / 2, 0.4]} c={trim} r={0.45} />
      <Bx s={[c, top - bottom, 0.8]} p={[o.u1 + c / 2, (top + bottom) / 2, 0.4]} c={trim} r={0.45} />
      <Bx s={[w + 2 * c, c, 0.8]} p={[(o.u0 + o.u1) / 2, o.v1 + c / 2, 0.4]} c={trim} r={0.45} />
      {win && <Bx s={[w + 2 * c, c, 0.8]} p={[(o.u0 + o.u1) / 2, o.v0 - c / 2, 0.4]} c={trim} r={0.45} />}
      <Bx s={[0.6, o.v1 - o.v0, T]} p={[o.u0 + 0.3, (o.v0 + o.v1) / 2, -T / 2]} c={trim} r={0.5} cast={false} />
      <Bx s={[0.6, o.v1 - o.v0, T]} p={[o.u1 - 0.3, (o.v0 + o.v1) / 2, -T / 2]} c={trim} r={0.5} cast={false} />
      <Bx s={[w, 0.6, T]} p={[(o.u0 + o.u1) / 2, o.v1 - 0.3, -T / 2]} c={trim} r={0.5} cast={false} />
      {win && <Bx s={[w + 2 * c + 1.5, 0.8, T + 1.6]} p={[(o.u0 + o.u1) / 2, o.v0 - 0.4, -T / 2 + 0.8]} c={trim} r={0.45} />}
    </group>
  );
}

function WindowUnit({ o, blinds, sky, inside }: { o: Opening; blinds: [number, number]; sky: string; inside: boolean }) {
  const w = o.u1 - o.u0, h = o.v1 - o.v0, mid = (o.u0 + o.u1) / 2, half = w / 2;
  return (
    <group>
      <Bx s={[2.4, h, 1.6]} p={[mid, (o.v0 + o.v1) / 2, -T / 2]} c="#f4f4f1" r={0.4} cast={false} />
      <Bx s={[w, 1.4, 1.4]} p={[mid, o.v0 + 1.3, -T / 2]} c="#f4f4f1" r={0.4} cast={false} />
      <Bx s={[w, 1.4, 1.4]} p={[mid, o.v1 - 1.3, -T / 2]} c="#f4f4f1" r={0.4} cast={false} />
      {inside ? (
        <>
          <mesh position={[mid, (o.v0 + o.v1) / 2, -T / 2 - 0.4]}>
            <planeGeometry args={[w, h]} />
            <meshStandardMaterial color="#dbe9f2" transparent opacity={0.12} roughness={0.05} metalness={0.2} />
          </mesh>
          <mesh position={[mid, (o.v0 + o.v1) / 2, -T - 30]}>
            <planeGeometry args={[w * 5, h * 5]} />
            <meshBasicMaterial color={sky} toneMapped={false} />
          </mesh>
        </>
      ) : (
        <mesh position={[mid, (o.v0 + o.v1) / 2, -T / 2 - 0.4]}>
          <planeGeometry args={[w, h]} />
          <meshBasicMaterial color={sky} toneMapped={false} />
        </mesh>
      )}
      {[0, 1].map(i => blinds[i] > 0.01 && (
        <Bx key={i} s={[half - 1.6, Math.max(1.5, blinds[i] * (h - 1)), 1.1]} p={[o.u0 + half / 2 + i * half + (i ? 0.4 : -0.4), o.v1 - 0.6 - Math.max(1.5, blinds[i] * (h - 1)) / 2, -1.2]} c="#e9e6df" r={0.95} />
      ))}
    </group>
  );
}

function RoomDoor({ o, deg, floor, hall }: { o: Opening; deg: number; floor: string; hall: boolean }) {
  const w = o.u1 - o.u0, h = o.v1 - o.v0;
  return (
    <group>
      <group position={[o.u1 - 0.4, 0, 0.2]} rotation-y={(deg * Math.PI) / 180}>
        <group position={[-w / 2 + 0.4, h / 2, 0.7]}>
          <PanelDoor w={w - 0.8} h={h - 0.6} />
          <Cy r={1.1} h={0.5} p={[-w / 2 + 3.4, 36 - h / 2, 0.95]} rot={[Math.PI / 2, 0, 0]} c="#b9b6ae" r2={1.1} m={0.8} cast={false} />
          <Bx s={[4.2, 0.7, 0.7]} p={[-w / 2 + 5.2, 36 - h / 2, 1.5]} c="#b9b6ae" m={0.8} r={0.35} cast={false} />
          <Cy r={1.1} h={0.5} p={[-w / 2 + 3.4, 36 - h / 2, -0.95]} rot={[Math.PI / 2, 0, 0]} c="#b9b6ae" r2={1.1} m={0.8} cast={false} />
          <Bx s={[4.2, 0.7, 0.7]} p={[-w / 2 + 5.2, 36 - h / 2, -1.5]} c="#b9b6ae" m={0.8} r={0.35} cast={false} />
        </group>
      </group>
      {hall && <>
        <mesh position={[(o.u0 + o.u1) / 2, 48, -T - 38]}>
          <planeGeometry args={[w * 3, 110]} />
          <meshBasicMaterial color="#5d564b" />
        </mesh>
        <mesh position={[(o.u0 + o.u1) / 2, 0.02, -T - 19]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[w * 3, 38]} />
          <meshStandardMaterial color={floor} roughness={1} />
        </mesh>
      </>}
    </group>
  );
}

function Closet({ o, depth, open, floor }: { o: Opening; depth: number; open: number; floor: string }) {
  const w = o.u1 - o.u0, h = o.v1, mid = (o.u0 + o.u1) / 2, iw = w + 6, back = -T - depth, leaf = w / 2 + 1.5, tower = Math.min(26, w * 0.38);
  const inside = '#e9e7e1';
  const clothes = ['#2b2f3a', '#7c2f3a', '#d9d5cb', '#3d5a4c', '#b98f8a', '#1f2126', '#6d7f93', '#c9b188'];
  return (
    <group>
      <Bx s={[iw, h + 8, 0.6]} p={[mid, (h + 8) / 2, back - 0.3]} c={inside} cast={false} />
      <Bx s={[0.6, h + 8, depth]} p={[mid - iw / 2, (h + 8) / 2, -T - depth / 2]} c={inside} cast={false} />
      <Bx s={[0.6, h + 8, depth]} p={[mid + iw / 2, (h + 8) / 2, -T - depth / 2]} c={inside} cast={false} />
      <Bx s={[iw, 0.6, depth]} p={[mid, h + 8, -T - depth / 2]} c={inside} cast={false} />
      <mesh position={[mid, 0.02, -T - depth / 2]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[iw, depth]} />
        <meshStandardMaterial color={floor} roughness={1} />
      </mesh>
      <Bx s={[0.75, h - 6, depth - 3]} p={[o.u0 + tower, (h - 6) / 2, -T - depth / 2 - 1]} c="#f3f2ee" cast={false} />
      {[10, 22, 34, 46, 58, 70].map(y => <Bx key={y} s={[tower + 2, 0.75, depth - 3]} p={[o.u0 + tower / 2 - 1, y, -T - depth / 2 - 1]} c="#f3f2ee" cast={false} />)}
      {[14, 26, 38, 50].map((y, i) => <Bx key={y} s={[tower * 0.55, 3.2, depth * 0.55]} p={[o.u0 + tower * 0.42, y - 1.6, -T - depth / 2 - 1]} c={clothes[(i * 3 + 1) % clothes.length]} r={1} cast={false} />)}
      <Cy r={0.6} h={w - tower + 2} p={[o.u0 + tower + (w - tower) / 2 + 1, 66, -T - depth / 2]} rot={[0, 0, Math.PI / 2]} c="#c9c9cc" m={0.7} cast={false} />
      <Bx s={[w - tower + 2, 0.75, depth - 3]} p={[o.u0 + tower + (w - tower) / 2 + 1, 70, -T - depth / 2 - 1]} c="#f3f2ee" cast={false} />
      {clothes.map((c, i) => <Bx key={i} s={[1.5, 30 + (i % 3) * 4, depth * 0.72]} p={[o.u0 + tower + 5 + i * ((w - tower - 8) / clothes.length), 65 - (30 + (i % 3) * 4) / 2, -T - depth / 2]} c={c} r={1} cast={false} />)}
      <group position={[o.u1 - leaf / 2, h / 2, -2.9]}><PanelDoor w={leaf} h={h - 0.8} t={1.2} /></group>
      <group position={[o.u0 + leaf / 2 + open * (w - leaf), h / 2, -1.2]}><PanelDoor w={leaf} h={h - 0.8} t={1.2} /></group>
    </group>
  );
}

function Wall({ id, room, paint, sky, blinds, inside, plan }: { id: WallId; room: RoomSpec; paint: PaintState; sky: string; blinds: [number, number]; inside: boolean; plan: boolean }) {
  const f = wallFrame(room, id), H = ceilingH(room), ext = id === 'window' || id === 'door' ? T : 0;
  const ops = useMemo(() => openings(room).filter(o => o.wall === id).sort((a, b) => a.u0 - b.u0), [room, id]);
  const panels = useMemo(() => {
    const out: [number, number, number, number][] = [];
    let u = -ext;
    for (const o of ops) {
      if (o.u0 > u) out.push([u, o.u0, 0, H]);
      if (o.v0 > 0) out.push([o.u0, o.u1, 0, o.v0]);
      if (o.v1 < H) out.push([o.u0, o.u1, o.v1, H]);
      u = o.u1;
    }
    out.push([u, f.len + ext, 0, H]);
    return out;
  }, [ops, H, f.len, ext]);
  const base = useMemo(() => {
    const out: [number, number][] = [];
    let u = 0;
    for (const o of ops.filter(z => z.v0 === 0)) { if (o.u0 - o.c > u) out.push([u, o.u0 - o.c]); u = o.u1 + o.c; }
    if (u < f.len) out.push([u, f.len]);
    return out;
  }, [ops, f.len]);
  const crown = useMemo(() => {
    const g = new THREE.BufferGeometry(), out = room.crown * 0.8;
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, room.wallHeight, 0.05, f.len, room.wallHeight, 0.05, f.len, H, out, 0, H, out], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    return g;
  }, [room.crown, room.wallHeight, f.len, H]);
  const color = paint.walls[id].hex, trim = paint.trim.hex;
  return (
    <group position={[f.ox, 0, f.oz]} rotation-y={f.rotY}>
      <Ghost wall={id}>
        {panels.map(([u0, u1, v0, v1], i) => (
          <mesh key={i} position={[(u0 + u1) / 2, (v0 + v1) / 2, -T / 2]} castShadow receiveShadow>
            <boxGeometry args={[u1 - u0, v1 - v0, T]} />
            <meshStandardMaterial color={color} roughness={ROUGH[paint.finish]} />
          </mesh>
        ))}
        {base.map(([u0, u1], i) => <Bx key={i} s={[u1 - u0, room.baseboard, room.baseboardT]} p={[(u0 + u1) / 2, room.baseboard / 2, room.baseboardT / 2]} c={trim} r={0.45} cast={false} />)}
        <mesh geometry={crown} receiveShadow>
          <meshStandardMaterial color={trim} roughness={0.45} side={THREE.DoubleSide} />
        </mesh>
        <Bx s={[f.len, 0.7, 0.55]} p={[f.len / 2, room.wallHeight + 0.2, 0.28]} c={trim} r={0.45} cast={false} />
        {ops.map(o => <Casing key={o.id} o={o} trim={trim} />)}
        {ops.map(o => o.id === 'window' ? <WindowUnit key="w" o={o} blinds={blinds} sky={sky} inside={inside} />
          : o.id === 'door' ? <RoomDoor key="d" o={o} deg={room.door.openDeg} floor={room.floor} hall={!plan} />
          : <Closet key="c" o={o} depth={room.closet.depth} open={room.closet.open} floor={room.floor} />)}
        {panels.map(([u0, u1, v0, v1], i) => {
          const y = plan ? (v0 < CUT && v1 > CUT ? CUT - 0.2 : null) : v1 >= H ? H + 0.8 : null;
          return y == null ? null : (
            <mesh key={`cap${i}`} position={[(u0 + u1) / 2, y, -T / 2]}>
              <boxGeometry args={[u1 - u0, 0.3, T]} />
              <meshBasicMaterial color="#2a2634" />
            </mesh>
          );
        })}
      </Ghost>
    </group>
  );
}

export function Fan({ room, on, glow, power }: { room: RoomSpec; on: boolean; glow: string; power: number }) {
  const H = ceilingH(room), { drop, blade, hub } = room.fan, motorTop = -Math.max(1.5, drop - 3);
  return (
    <group position={[room.width / 2, H, room.depth / 2]}>
      <Cy r={3.2} h={1.5} p={[0, -0.75, 0]} c="#f0efeb" cast={false} />
      {motorTop < -1.5 && <Cy r={0.7} h={-motorTop - 1.5} p={[0, (motorTop - 1.5) / 2, 0]} c="#f0efeb" cast={false} />}
      <Cy r={hub} r2={hub * 0.82} h={4.6} p={[0, motorTop - 2.3, 0]} c="#f0efeb" cast={false} />
      {[0, 1, 2, 3, 4].map(i => (
        <group key={i} rotation-y={(i * 2 * Math.PI) / 5 + 0.3}>
          <Bx s={[blade, 0.3, Math.min(5.4, blade * 0.34)]} p={[hub - 0.6 + blade / 2, -drop, 0]} rot={[0.14, 0, 0]} c="#eeede8" cast={false} />
        </group>
      ))}
      <Cy r={3.4} r2={2.6} h={2.4} p={[0, -drop - 3.2, 0]} c="#f0efeb" cast={false} />
      {[0, 1, 2].map(i => (
        <group key={i} rotation-y={(i * 2 * Math.PI) / 3}>
          <group position={[4.6, -drop - 5.4, 0]} rotation-z={0.5}>
            <Cy r={1.3} r2={2.9} h={4.4} p={[0, 0, 0]} c="#fbfaf5" e={glow} ei={on ? 0.9 * power + 0.35 : 0} cast={false} />
          </group>
        </group>
      ))}
    </group>
  );
}

export function RoomShell({ room, paint, light, sky, plan, inside, onFloor }: {
  room: RoomSpec; paint: PaintState; light: LightState; sky: string; plan: boolean; inside: boolean;
  onFloor?: { click?: (e: ThreeEvent<MouseEvent>) => void; dbl?: (e: ThreeEvent<MouseEvent>) => void };
}) {
  const H = ceilingH(room);
  const tex = useMemo(() => { const t = carpetTexture().clone(); t.repeat.set(room.width / 14, room.depth / 14); t.needsUpdate = true; return t; }, [room.width, room.depth]);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[room.width / 2, 0, room.depth / 2]} receiveShadow onClick={onFloor?.click} onDoubleClick={onFloor?.dbl}>
        <planeGeometry args={[room.width, room.depth]} />
        <meshStandardMaterial color={room.floor} map={tex} roughness={1} />
      </mesh>
      {WALLS.map(id => <Wall key={id} id={id} room={room} paint={paint} sky={sky} blinds={light.blinds} inside={inside} plan={plan} />)}
      <Ghost ceiling>
        <mesh position={[room.width / 2, H + 0.3, room.depth / 2]} castShadow>
          <boxGeometry args={[room.width + 2 * T, 0.6, room.depth + 2 * T]} />
          <meshStandardMaterial color={paint.ceiling.hex} roughness={0.97} />
        </mesh>
      </Ghost>
      {!plan && <Ghost ceiling><Fan room={room} on={light.fan && !light.studio} glow={light.tint || '#fff1d6'} power={light.brightness} /></Ghost>}
    </group>
  );
}
