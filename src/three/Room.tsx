import { useMemo } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { ceilingH, openings, wallFrame } from '../model/geom';
import type { Opening } from '../model/geom';
import type { LightState, PaintState, RoomSpec, WallId } from '../model/types';
import { WALLS } from '../model/types';
import { boxGeo, mouldingGeo } from './geo';
import { fanKit } from './Lights';
import type { LightModel } from './Lights';
import { Bx, CUT, Cy, Ghost, Mat, NICKEL, PanelDoor, useGlow } from './shared';
import { pleats } from './textures';

const T = 4.5;
const ROUGH = { flat: 0.96, eggshell: 0.8, satin: 0.56 };
const SHEEN = { flat: 0.6, eggshell: 1, satin: 1.15 };
const VINYL = '#f4f4f1', PLEAT = new THREE.Vector2(0.6, 0.6);

function Casing({ o, trim }: { o: Opening; trim: string }) {
  const w = o.u1 - o.u0, c = o.c, win = o.id === 'window', bottom = win ? o.v0 - c : 0, top = o.v1 + c, band = Math.min(0.7, c * 0.28);
  const board = (s: [number, number, number], p: [number, number, number], k: string) => <Bx key={k} s={s} p={p} c={trim} f="trim" ease={0.14} cast={false} />;
  return (
    <group>
      {board([c, top - bottom, 0.7], [o.u0 - c / 2, (top + bottom) / 2, 0.35], 'l')}
      {board([c, top - bottom, 0.7], [o.u1 + c / 2, (top + bottom) / 2, 0.35], 'r')}
      {board([w + 2 * c, c, 0.7], [(o.u0 + o.u1) / 2, o.v1 + c / 2, 0.35], 't')}
      {win && board([w + 2 * c, c, 0.7], [(o.u0 + o.u1) / 2, o.v0 - c / 2, 0.35], 'b')}
      {board([band, top - bottom, 1.05], [o.u0 - c + band / 2, (top + bottom) / 2, 0.52], 'bl')}
      {board([band, top - bottom, 1.05], [o.u1 + c - band / 2, (top + bottom) / 2, 0.52], 'br')}
      {board([w + 2 * c, band, 1.05], [(o.u0 + o.u1) / 2, top - band / 2, 0.52], 'bt')}
      {win && board([w + 2 * c, band, 1.05], [(o.u0 + o.u1) / 2, bottom + band / 2, 0.52], 'bb')}
      <Bx s={[0.6, o.v1 - o.v0, T]} p={[o.u0 + 0.3, (o.v0 + o.v1) / 2, -T / 2]} c={trim} f="trim" ease={0} cast={false} />
      <Bx s={[0.6, o.v1 - o.v0, T]} p={[o.u1 - 0.3, (o.v0 + o.v1) / 2, -T / 2]} c={trim} f="trim" ease={0} cast={false} />
      <Bx s={[w, 0.6, T]} p={[(o.u0 + o.u1) / 2, o.v1 - 0.3, -T / 2]} c={trim} f="trim" ease={0} cast={false} />
      {win && <Bx s={[w, 0.6, T]} p={[(o.u0 + o.u1) / 2, o.v0 + 0.3, -T / 2]} c={trim} f="trim" ease={0} cast={false} />}
    </group>
  );
}

function WindowUnit({ o, blinds, model }: { o: Opening; blinds: [number, number]; model: LightModel }) {
  const w = o.u1 - o.u0, h = o.v1 - o.v0, mid = (o.u0 + o.u1) / 2, half = w / 2, zg = -T / 2 - 0.4;
  const pleat = useMemo(() => pleats(0.75), []);
  const glow = model.studio ? 0 : model.sky.radiance * model.shade * 0.9;
  return (
    <group>
      <Bx s={[2.4, h, 1.6]} p={[mid, (o.v0 + o.v1) / 2, -T / 2]} c={VINYL} f="plastic" r={0.4} ease={0.2} cast={false} />
      <Bx s={[w, 1.5, 1.5]} p={[mid, o.v0 + 1.35, -T / 2]} c={VINYL} f="plastic" r={0.4} ease={0.2} cast={false} />
      <Bx s={[w, 1.5, 1.5]} p={[mid, o.v1 - 1.35, -T / 2]} c={VINYL} f="plastic" r={0.4} ease={0.2} cast={false} />
      {[o.u0 + 1.1, o.u1 - 1.1].map(x => <Bx key={x} s={[1.4, h, 1.5]} p={[x, (o.v0 + o.v1) / 2, -T / 2]} c={VINYL} f="plastic" r={0.4} ease={0.2} cast={false} />)}
      <mesh position={[mid, (o.v0 + o.v1) / 2, zg - 0.5]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial color="#000000" emissive={model.studio ? '#bcd3e6' : model.sky.color} emissiveIntensity={model.studio ? 1 : model.sky.radiance} roughness={1} />
      </mesh>
      <mesh position={[mid, (o.v0 + o.v1) / 2, zg]} userData={{ only: 'raster' }}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial color="#000000" roughness={0.03} metalness={0} transparent blending={THREE.AdditiveBlending} depthWrite={false} envMapIntensity={1.4} />
      </mesh>
      <mesh position={[mid, (o.v0 + o.v1) / 2, zg]} visible={false} userData={{ only: 'still' }}>
        <boxGeometry args={[w, h, 0.12]} />
        <meshPhysicalMaterial color="#ffffff" roughness={0} metalness={0} transmission={1} ior={1.5} thickness={0} />
      </mesh>
      {[0, 1].map(i => {
        if (blinds[i] <= 0.01) return null;
        const drop = Math.max(1.5, blinds[i] * (h - 1)), x = o.u0 + half / 2 + i * half + (i ? 0.4 : -0.4), sw = half - 1.8;
        return (
          <group key={i}>
            <mesh position={[x, o.v1 - 0.6 - drop / 2, -1.2]} geometry={boxGeo(sw, drop, 1.1, 0.05, 0)} castShadow receiveShadow>
              <meshStandardMaterial color="#efede7" roughness={0.9} normalMap={pleat.normalMap!} normalScale={PLEAT} emissive={model.sky.color} emissiveIntensity={glow} />
            </mesh>
            <Bx s={[sw, 0.6, 1.3]} p={[x, o.v1 - 0.6 - drop - 0.2, -1.2]} c="#ecebe6" f="plastic" r={0.45} ease={0.15} cast={false} />
          </group>
        );
      })}
    </group>
  );
}

function RoomDoor({ o, deg, floor, hall, trim }: { o: Opening; deg: number; floor: string; hall: boolean; trim: string }) {
  const w = o.u1 - o.u0, h = o.v1 - o.v0;
  const lever = (z: number) => (
    <group position={[-w / 2 + 3.4, 36 - h / 2, z]}>
      <Cy r={1.25} h={0.45} p={[0, 0, 0]} rot={[Math.PI / 2, 0, 0]} c={NICKEL} f="brushed" cast={false} />
      <Cy r={0.5} h={1.5} p={[0, 0, Math.sign(z) * 0.7]} rot={[Math.PI / 2, 0, 0]} c={NICKEL} f="brushed" cast={false} />
      <Bx s={[4.4, 0.62, 0.55]} p={[2, 0, Math.sign(z) * 1.35]} c={NICKEL} f="brushed" ease={0.2} cast={false} />
    </group>
  );
  return (
    <group>
      <group position={[o.u1 - 0.4, 0, 0.2]} rotation-y={(deg * Math.PI) / 180}>
        <group position={[-w / 2 + 0.4, h / 2, 0.7]}>
          <PanelDoor w={w - 0.8} h={h - 0.6} c={trim} />
          {lever(0.75)}{lever(-0.75)}
        </group>
      </group>
      {hall && <>
        <mesh position={[(o.u0 + o.u1) / 2, 48, -T - 38]} receiveShadow>
          <planeGeometry args={[w * 3, 110]} />
          <meshStandardMaterial color="#b3a48f" roughness={0.9} />
        </mesh>
        <mesh position={[(o.u0 + o.u1) / 2, 0.02, -T - 19]} rotation-x={-Math.PI / 2} receiveShadow>
          <planeGeometry args={[w * 3, 38]} />
          <Mat c={floor} f="carpet" uv={[w * 3, 38]} />
        </mesh>
        <mesh position={[(o.u0 + o.u1) / 2, 0.01, -T / 2]} rotation-x={-Math.PI / 2} receiveShadow>
          <planeGeometry args={[w, T + 0.2]} />
          <Mat c={floor} f="carpet" uv={[w, T]} />
        </mesh>
      </>}
    </group>
  );
}

function Closet({ o, depth, open, floor, trim }: { o: Opening; depth: number; open: number; floor: string; trim: string }) {
  const w = o.u1 - o.u0, h = o.v1, mid = (o.u0 + o.u1) / 2, iw = w + 6, back = -T - depth, leaf = w / 2 + 1.5, tower = Math.min(26, w * 0.38);
  const inside = '#e9e7e1', shelf = '#f3f2ee';
  const clothes = ['#2b2f3a', '#7c2f3a', '#d9d5cb', '#3d5a4c', '#b98f8a', '#1f2126', '#6d7f93', '#c9b188'];
  return (
    <group>
      <Bx s={[iw, h + 8, 0.6]} p={[mid, (h + 8) / 2, back - 0.3]} c={inside} f="paint" ease={0} />
      <Bx s={[0.6, h + 8, depth]} p={[mid - iw / 2, (h + 8) / 2, -T - depth / 2]} c={inside} f="paint" ease={0} />
      <Bx s={[0.6, h + 8, depth]} p={[mid + iw / 2, (h + 8) / 2, -T - depth / 2]} c={inside} f="paint" ease={0} />
      <Bx s={[iw, 0.6, depth]} p={[mid, h + 8, -T - depth / 2]} c={inside} f="paint" ease={0} />
      <mesh position={[mid, 0.02, -T - depth / 2]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[iw, depth]} />
        <Mat c={floor} f="carpet" uv={[iw, depth]} />
      </mesh>
      <Bx s={[0.75, h - 6, depth - 3]} p={[o.u0 + tower, (h - 6) / 2, -T - depth / 2 - 1]} c={shelf} f="laminate" />
      {[10, 22, 34, 46, 58, 70].map(y => <Bx key={y} s={[tower + 2, 0.75, depth - 3]} p={[o.u0 + tower / 2 - 1, y, -T - depth / 2 - 1]} c={shelf} f="laminate" />)}
      {[14, 26, 38, 50].map((y, i) => <Bx key={y} s={[tower * 0.55, 3.2, depth * 0.55]} p={[o.u0 + tower * 0.42, y - 1.6, -T - depth / 2 - 1]} c={clothes[(i * 3 + 1) % clothes.length]} f="fabric" ease={0.5} />)}
      <Cy r={0.6} h={w - tower + 2} p={[o.u0 + tower + (w - tower) / 2 + 1, 66, -T - depth / 2]} rot={[0, 0, Math.PI / 2]} c="#c9c9cc" f="metal" cast={false} />
      <Bx s={[w - tower + 2, 0.75, depth - 3]} p={[o.u0 + tower + (w - tower) / 2 + 1, 70, -T - depth / 2 - 1]} c={shelf} f="laminate" />
      {clothes.map((c, i) => <Bx key={i} s={[1.5, 30 + (i % 3) * 4, depth * 0.72]} p={[o.u0 + tower + 5 + i * ((w - tower - 8) / clothes.length), 65 - (30 + (i % 3) * 4) / 2, -T - depth / 2]} c={c} f="fabric" ease={0.4} />)}
      <group position={[o.u1 - leaf / 2, h / 2, -2.9]}><PanelDoor w={leaf} h={h - 0.8} t={1.2} c={trim} /></group>
      <group position={[o.u0 + leaf / 2 + open * (w - leaf), h / 2, -1.2]}><PanelDoor w={leaf} h={h - 0.8} t={1.2} c={trim} /></group>
    </group>
  );
}

const CROWN: [number, number][] = [[0.015, 0], [0.09, 0], [0.11, 0.07], [0.17, 0.1], [0.2, 0.18], [0.27, 0.36], [0.4, 0.56], [0.58, 0.74], [0.76, 0.84], [0.84, 0.88], [0.86, 0.95], [0.93, 0.97], [0.95, 1], [1, 1]];

function Wall({ id, room, paint, blinds, model, plan }: { id: WallId; room: RoomSpec; paint: PaintState; blinds: [number, number]; model: LightModel; plan: boolean }) {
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
  const crown = useMemo(() => mouldingGeo(CROWN.map(([z, y]) => [z * room.crown * 0.82, room.wallHeight + y * room.crown] as [number, number]), f.len, [1, 4, 10, 12]), [room.crown, room.wallHeight, f.len]);
  const color = paint.walls[id].hex, trim = paint.trim.hex;
  const cut = useMemo(() => new THREE.Color('#2a2634').multiplyScalar(1 / model.exposure), [model.exposure]);
  const wallMat = (uv?: [number, number]) => <Mat c={color} f="paint" r={ROUGH[paint.finish]} bump={model.studio ? 0 : SHEEN[paint.finish]} uv={uv} skin={!!uv} />;
  return (
    <group position={[f.ox, 0, f.oz]} rotation-y={f.rotY}>
      <Ghost wall={id}>
        {panels.map(([u0, u1, v0, v1], i) => (
          <mesh key={i} position={[(u0 + u1) / 2, (v0 + v1) / 2, -T / 2]} castShadow receiveShadow geometry={boxGeo(u1 - u0, v1 - v0, T, 0, 0)}>
            {wallMat()}
          </mesh>
        ))}
        {panels.map(([u0, u1, v0, v1], i) => u1 > 0 && u0 < f.len && (
          <mesh key={`skin${i}`} position={[(Math.max(u0, 0) + Math.min(u1, f.len)) / 2, (v0 + v1) / 2, 0]} visible={false} userData={{ liner: true }}>
            <planeGeometry args={[Math.min(u1, f.len) - Math.max(u0, 0), v1 - v0]} />
            {wallMat([Math.min(u1, f.len) - Math.max(u0, 0), v1 - v0])}
          </mesh>
        ))}
        {base.map(([u0, u1], i) => <Bx key={i} s={[u1 - u0, room.baseboard, room.baseboardT]} p={[(u0 + u1) / 2, room.baseboard / 2, room.baseboardT / 2]} c={trim} f="trim" ease={0.16} cast={false} />)}
        <mesh geometry={crown} receiveShadow>
          <Mat c={trim} f="trim" side={THREE.DoubleSide} />
        </mesh>
        {ops.map(o => <Casing key={o.id} o={o} trim={trim} />)}
        {ops.map(o => o.id === 'window' ? <WindowUnit key="w" o={o} blinds={blinds} model={model} />
          : o.id === 'door' ? <RoomDoor key="d" o={o} deg={room.door.openDeg} floor={room.floor} hall={!plan} trim={trim} />
          : <Closet key="c" o={o} depth={room.closet.depth} open={room.closet.open} floor={room.floor} trim={trim} />)}
        {ops.filter(o => o.id === 'window').map(o => <Bx key="stool" s={[o.u1 - o.u0 + 2 * o.c + 1.5, 0.8, T + 1.6]} p={[(o.u0 + o.u1) / 2, o.v0 - 0.4, -T / 2 + 0.8]} c={trim} f="trim" ease={0.18} />)}
        {panels.map(([u0, u1, v0, v1], i) => {
          const y = plan ? (v0 < CUT && v1 > CUT ? CUT - 0.2 : null) : v1 >= H ? H + 0.8 : null;
          return y == null ? null : (
            <mesh key={`cap${i}`} position={[(u0 + u1) / 2, y, -T / 2]} userData={{ only: 'raster' }}>
              <boxGeometry args={[u1 - u0, 0.3, T]} />
              <meshBasicMaterial color={cut} />
            </mesh>
          );
        })}
      </Ghost>
    </group>
  );
}

const lampPart = (m: any) => { if (m) m.castShadow = false; };
const bladeShape = (len: number, wide: number) => {
  const s = new THREE.Shape(), root = wide * 0.62, r = wide / 2;
  s.moveTo(0, -root / 2); s.bezierCurveTo(len * 0.3, -root / 2, len * 0.45, -r, len - r, -r);
  s.absarc(len - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.bezierCurveTo(len * 0.45, r, len * 0.3, root / 2, 0, root / 2); s.closePath();
  return s;
};
const bellProfile = (len: number, mouth: number) => [[0.95, 0], [1.02, -0.07], [1.3, -0.2], [1.75, -0.42], [2.2, -0.68], [2.45, -0.88], [2.55, -1]].map(([r, y]) => new THREE.Vector2((r / 2.55) * mouth, y * len + len / 2));

export function Fan({ room, on, glow, power }: { room: RoomSpec; on: boolean; glow: string; power: number }) {
  const lamp = useGlow().lamp * (0.6 + 0.4 * power);
  const H = ceilingH(room), { drop, blade, hub } = room.fan, kit = useMemo(() => fanKit(room), [room]), white = '#f2f1ec';
  const wide = Math.min(5.6, blade * 0.36);
  const bladeGeo = useMemo(() => { const g = new THREE.ExtrudeGeometry(bladeShape(blade, wide), { depth: 0.22, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1, curveSegments: 10 }); g.rotateX(Math.PI / 2); return g; }, [blade, wide]);
  const bell = useMemo(() => new THREE.LatheGeometry(bellProfile(kit.shadeLen, kit.mouth), 28), [kit]);
  const cx = room.width / 2, cz = room.depth / 2, drum = Math.max(1, drop - 1.6);
  return (
    <group>
      <group position={[cx, H, cz]}>
        <Cy r={hub * 1.08} r2={hub * 1.02} h={0.9} p={[0, -0.45, 0]} c={white} f="plastic" cast={false} />
        <Cy r={hub} r2={hub * 0.94} h={drum} p={[0, -0.9 - drum / 2, 0]} c={white} f="plastic" />
        {Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5; return <Bx key={i} s={[1.5, 0.42, 0.1]} p={[Math.sin(a) * hub * 0.975, -0.9 - drum * 0.55, Math.cos(a) * hub * 0.975]} rot={[0, a, 0]} c="#3d3d40" ease={0} cast={false} />; })}
        <Cy r={hub * 0.7} h={1.5} p={[0, -drop - 0.1, 0]} c={white} f="plastic" cast={false} />
        {[0, 1, 2, 3, 4].map(i => (
          <group key={i} rotation-y={(i * 2 * Math.PI) / 5 + 0.3}>
            <Bx s={[hub * 0.75, 0.3, 1.5]} p={[hub * 0.7, -drop - 0.25, 0]} c={white} f="plastic" cast={false} />
            <mesh geometry={bladeGeo} position={[hub - 0.6, -drop, 0]} rotation-x={0.14} castShadow receiveShadow><Mat c={white} f="plastic" r={0.55} /></mesh>
          </group>
        ))}
        <Cy r={3.3} r2={2.7} h={2.4} p={[0, -drop - 2.1, 0]} c={white} f="plastic" />
        <Cy r={2.1} r2={1.7} h={1.5} p={[0, -drop - 4, 0]} c={white} f="plastic" cast={false} />
        {[-1, 1].map(s => (
          <group key={s} position={[s * 1.25, -drop - 3.3, 1.9]}>
            <mesh position={[0, -4.3, 0]}><cylinderGeometry args={[0.05, 0.05, 8.6, 6]} /><meshStandardMaterial ref={lampPart} color={on ? '#000000' : '#d9d7d0'} roughness={0.4} metalness={on ? 0 : 1} emissive="#ffffff" emissiveIntensity={on ? lamp * 0.18 : 0} /></mesh>
            <mesh position={[0, -9.2, 0]}><cylinderGeometry args={[0.3, 0.24, 1.35, 12]} /><meshStandardMaterial ref={lampPart} color={on ? '#000000' : white} roughness={0.5} emissive="#ffffff" emissiveIntensity={on ? lamp * 0.2 : 0} /></mesh>
          </group>
        ))}
      </group>
      {kit.shades.map((s, i) => {
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(...s.axis));
        return (
          <group key={i} position={s.pos} quaternion={q}>
            <mesh position={[0, kit.shadeLen / 2 + 0.9, 0]}>
              <cylinderGeometry args={[0.5, 0.5, 2.2, 12]} />
              <meshStandardMaterial ref={lampPart} color={on ? '#000000' : white} roughness={0.5} emissive="#ffffff" emissiveIntensity={on ? lamp * 0.2 : 0} />
            </mesh>
            <mesh geometry={bell}>
              <meshStandardMaterial ref={lampPart} color={on ? '#000000' : '#f6f4ee'} roughness={0.55} side={THREE.DoubleSide} emissive={glow} emissiveIntensity={on ? lamp : 0} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

export function RoomShell({ room, paint, light, model, plan, onFloor }: {
  room: RoomSpec; paint: PaintState; light: LightState; model: LightModel; plan: boolean;
  onFloor?: { click?: (e: ThreeEvent<MouseEvent>) => void; dbl?: (e: ThreeEvent<MouseEvent>) => void };
}) {
  const H = ceilingH(room);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[room.width / 2, 0, room.depth / 2]} receiveShadow onClick={onFloor?.click} onDoubleClick={onFloor?.dbl}>
        <planeGeometry args={[room.width, room.depth]} />
        <Mat c={room.floor} f="carpet" uv={[room.width, room.depth]} />
      </mesh>
      {WALLS.map(id => <Wall key={id} id={id} room={room} paint={paint} blinds={light.blinds} model={model} plan={plan} />)}
      <Ghost ceiling>
        <mesh position={[room.width / 2, H + 0.3, room.depth / 2]} castShadow receiveShadow geometry={boxGeo(room.width + 2 * T, 0.6, room.depth + 2 * T, 0, 0)}>
          <Mat c={paint.ceiling.hex} f="paint" r={0.96} bump={model.studio ? 0 : 0.6} />
        </mesh>
        <mesh position={[room.width / 2, H, room.depth / 2]} rotation-x={Math.PI / 2} visible={false} userData={{ liner: true }}>
          <planeGeometry args={[room.width, room.depth]} />
          <Mat c={paint.ceiling.hex} f="paint" r={0.96} bump={0.6} uv={[room.width, room.depth]} skin />
        </mesh>
      </Ghost>
      {!plan && <Ghost ceiling><Fan room={room} on={model.fan > 0} glow={model.bulb.color} power={light.brightness} /></Ghost>}
    </group>
  );
}
