import { memo, useEffect, useMemo, useRef } from 'react';
import type { ComponentType } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import { entryById, fromEntry } from '../model/catalog';
import { baseY, ceilingH, corners, rad, wallFrame, wallPoint } from '../model/geom';
import type { LightState, Obj, RoomSpec, Scenario, WallId } from '../model/types';
import { anchor, spread, untangle } from '../place';
import type { Rect } from '../place';
import { activeOf, useStore } from '../store';
import { Ico } from '../ui/kit';
import type { IconName } from '../ui/kit';
import { CUT, OVERLAY, stopAtPiece, useVis } from './shared';
import type { Bulb } from './shared';
import { canPick, clickRoom, dropPiece, startDrag } from './stage';

export const TONE = { sel: '#A48CFF', bad: '#FF97B1', look: '#F3E6A8', hover: '#C9C5D3' };
export type Tone = keyof typeof TONE;
const DRAG = 'application/x-roomlab';

function Outline({ o, tone }: { o: Obj; tone: Tone }) {
  const geo = useMemo(() => {
    const x = o.w / 2 + 0.25, y = o.h / 2 + 0.25, z = o.d / 2 + 0.25, p: number[] = [];
    for (const a of [-1, 1]) for (const b of [-1, 1]) p.push(-x, a * y, b * z, x, a * y, b * z, a * x, -y, b * z, a * x, y, b * z, a * x, b * y, -z, a * x, b * y, z);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    return g;
  }, [o.w, o.h, o.d]);
  return (
    <lineSegments geometry={geo} position={o.wall ? [0, 0, o.d / 2] : [0, o.h / 2, 0]} renderOrder={996} layers={OVERLAY}>
      <lineBasicMaterial color={TONE[tone]} depthTest={false} transparent opacity={tone === 'hover' ? 0.55 : 1} />
    </lineSegments>
  );
}

export function PlanCut({ on }: { on: boolean }) {
  const gl = useThree(s => s.gl);
  useEffect(() => {
    gl.clippingPlanes = on ? [new THREE.Plane(new THREE.Vector3(0, -1, 0), CUT)] : [];
    return () => { gl.clippingPlanes = []; };
  }, [gl, on]);
  return null;
}

export function OverlayView() {
  const o = useStore(s => s.overlay);
  useEffect(() => { if (o) o.material.opacity = o.opacity; }, [o]);
  return o ? <primitive object={o.object} position={[o.x, 0, o.z]} rotation-y={rad(o.rot)} scale={o.scale} userData={{ only: 'raster' }} /> : null;
}

const lampLike = (o: Obj) => o.kind === 'lamp' || o.kind === 'floorLamp' || o.props.model === 'astronaut';
const lit = (o: Obj) => (o.props.model === 'astronaut' ? o.props.on !== false : !!o.props.on);
const looksLit = (o: Obj, light: LightState) => !light.studio && lit(o);
function flip(o: Obj) {
  const { design, editScene, patchObj } = useStore.getState(), { light } = activeOf(design), on = !looksLit(o, light);
  if (light.studio) editScene(s => { s.light.studio = false; });
  patchObj(o.id, {}, { on }, light.studio ? 'hand' : 'step');
}

export type PieceBody = ComponentType<{ o: Obj; bulb: Bulb }>;
export const Piece = memo(function Piece({ o, y, room, bulb, tone, live, Body }: { o: Obj; y: number; room: RoomSpec; bulb: Bulb; tone: Tone | null; live: boolean; Body: PieceBody }) {
  const vis = useVis(), ref = useRef<THREE.Group>(null!);
  useFrame(() => { if (o.wall) ref.current.visible = !vis.current.walls[o.wall]; });
  const f = o.wall ? wallFrame(room, o.wall) : null, stop = stopAtPiece(() => !!o.wall && vis.current.walls[o.wall]);
  const hidden = () => !!o.wall && vis.current.walls[o.wall];
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (hidden()) return;
    stop(e);
    const open = useStore.getState().open;
    if (e.delta > 4) return;
    if (open === 'paint') clickRoom(e.clientX, e.clientY);
    else if (open === 'light' && lampLike(o)) flip(o);
  };
  return (
    <group ref={ref} userData={{ piece: o.id }}
      position={f ? [f.ox + f.dx * o.u!, o.v!, f.oz + f.dz * o.u!] : [o.x, y, o.z]}
      rotation-y={f ? f.rotY : rad(o.rot)}
      onPointerDown={live ? (e: ThreeEvent<PointerEvent>) => { if (!hidden()) startDrag(e, o); } : undefined}
      onClick={live ? click : undefined}
      onPointerOver={live ? (e: ThreeEvent<PointerEvent>) => { if (hidden() || !canPick()) return; e.stopPropagation(); useStore.setState({ hover: o.id }); document.body.style.cursor = 'grab'; } : undefined}
      onPointerOut={live ? () => { if (useStore.getState().hover === o.id) useStore.setState({ hover: null }); document.body.style.cursor = ''; } : undefined}>
      <Body o={o} bulb={bulb} />
      {tone && <Outline o={o} tone={tone} />}
    </group>
  );
});

export function Pieces({ sc, room, bulb, live, bad, Body }: { sc: Scenario; room: RoomSpec; bulb: Bulb; live: boolean; bad: Set<string>; Body: PieceBody }) {
  const selection = useStore(s => s.selection), hover = useStore(s => s.hover), spot = useStore(s => s.spot);
  const toneOf = (id: string): Tone | null => (!live ? null : selection.includes(id) ? 'sel' : spot.includes(id) ? 'look' : bad.has(id) ? 'bad' : hover === id ? 'hover' : null);
  return <>{sc.objects.map(o => <Piece key={o.id} o={o} y={o.wall ? 0 : baseY(o, sc.objects)} room={room} bulb={bulb} live={live} tone={toneOf(o.id)} Body={Body} />)}</>;
}

export function useSceneOf(id: string) {
  const design = useStore(s => (s.before && s.trial ? s.trial : s.design));
  return { room: design.room, sc: design.scenarios.find(s => s.id === id) || design.scenarios[0] };
}

export const floorEvents = (room: RoomSpec, live: boolean) => ({
  click: (e: ThreeEvent<MouseEvent>) => { if (live && e.delta < 4) useStore.getState().select([]); },
  dbl: (e: ThreeEvent<MouseEvent>) => {
    if (!live || !canPick()) return;
    const st = useStore.getState(), dx = room.width / 2 - e.point.x, dz = room.depth / 2 - e.point.z, at = { x: e.point.x, y: null, z: e.point.z };
    st.setView({ mode: 'walk', photo: null, walk: st.view.mode === 'walk' ? { ...st.view.walk, ...at } : { ...at, yaw: Math.atan2(dx, -dz), pitch: -0.12 } });
  },
});
export const missed = (e: MouseEvent) => { if (e.button === 0) clickRoom(e.clientX, e.clientY); };
export const dropTarget = (live: boolean) => ({
  onDragOver: (e: React.DragEvent) => { if (live && e.dataTransfer.types.includes(DRAG)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } },
  onDrop: (e: React.DragEvent) => {
    const entry = entryById(e.dataTransfer.getData(DRAG));
    if (!live || !entry) return;
    e.preventDefault();
    dropPiece(fromEntry(entry), !!entry.wall, e.clientX, e.clientY);
  },
});
export const dragsPiece = (id: string) => ({ draggable: true, onDragStart: (e: React.DragEvent) => { e.dataTransfer.setData(DRAG, id); e.dataTransfer.effectAllowed = 'copy'; } });

export function WallMark({ room }: { room: RoomSpec }) {
  const open = useStore(s => s.open), target = useStore(s => s.target), vis = useVis(), ref = useRef<THREE.Group>(null!);
  const wall = target === 'all' || target === 'ceiling' || target === 'trim' ? null : target as WallId;
  useFrame(() => { if (ref.current && wall) ref.current.visible = !vis.current.walls[wall]; });
  if (open !== 'paint' || !wall) return null;
  const len = wallFrame(room, wall).len, top = room.wallHeight, at = (u: number, v: number) => { const [x, z] = wallPoint(room, wall, u, 0.8); return [x, v, z] as [number, number, number]; };
  return <group ref={ref}><Line points={[at(0.8, 0.8), at(len - 0.8, 0.8), at(len - 0.8, top), at(0.8, top), at(0.8, 0.8)]} color="#FFFFFF" lineWidth={1.6} dashed dashSize={3} gapSize={2.5} depthTest={false} renderOrder={994} layers={OVERLAY} /></group>;
}

export interface LampAt { id: string; on: boolean; label: string; icon: IconName; at: [number, number, number]; press: () => void }
export function lampsOf(room: RoomSpec, sc: Scenario): LampAt[] {
  const edit = useStore.getState().editScene, vines = sc.objects.filter(o => o.kind === 'vines'), strung = vines.some(o => o.props.lights), v = vines[0], fan = !sc.light.studio && sc.light.fan;
  return [
    ...sc.objects.filter(lampLike).map(o => ({ id: o.id, at: [o.x, baseY(o, sc.objects) + o.h + 7, o.z] as LampAt['at'], on: looksLit(o, sc.light), label: o.name, icon: 'bulb' as IconName, press: () => flip(o) })),
    { id: 'fan', at: [room.width / 2, ceilingH(room) - room.fan.drop - 8, room.depth / 2], on: fan, label: 'Fan lights', icon: 'fan', press: () => edit(s => { s.light.fan = !fan; s.light.studio = false; }) },
    ...(v?.wall ? [{ id: 'ivy', at: (([x, z]) => [x, v.v!, z])(wallPoint(room, v.wall, v.u!, 3)) as LampAt['at'], on: strung, label: 'Ivy light string', icon: 'bulb' as IconName, press: () => edit(s => { for (const o of s.objects) if (o.kind === 'vines') o.props = { ...o.props, lights: !strung }; }) }] : []),
  ];
}
const LAMP = 48, TAG_GAP = 4;

export const tracked: { bar: HTMLElement | null; tags: Map<HTMLElement, LampAt['at']>; lamps: { el: HTMLElement; at: LampAt['at'] }[]; w: number; h: number; clear: Rect; u: number } = { bar: null, tags: new Map(), lamps: [], w: 0, h: 0, clear: { x: 0, y: 0, w: 0, h: 0 }, u: 1 };
const probe = new THREE.Vector3();
export function Track({ room }: { room: RoomSpec }) {
  useFrame(({ camera, size }) => {
    const { bar, lamps, u } = tracked;
    if (lamps.length) {
      const seen = lamps.map(({ at }) => { probe.set(...at).project(camera); return { x: ((probe.x + 1) / 2) * size.width / u, y: ((1 - probe.y) / 2) * size.height / u, ahead: probe.z < 1 && Math.abs(probe.x) < 1.05 && Math.abs(probe.y) < 1.05 }; });
      const shown = lamps.filter((_, i) => seen[i].ahead), put = spread(seen.filter(p => p.ahead), LAMP, tracked.clear);
      for (const [i, { el }] of lamps.entries()) if (!seen[i].ahead) el.style.visibility = 'hidden';
      shown.forEach(({ el }, i) => { el.style.transform = `translate(${(put[i].x * u).toFixed(1)}px, ${(put[i].y * u).toFixed(1)}px)`; el.style.visibility = ''; });
    }
    const clear = (over: Rect[]) => {
      const tags = [...tracked.tags].flatMap(([el, at]) => {
        probe.set(...at).project(camera);
        const w = el.offsetWidth / u, h = el.offsetHeight / u;
        if (probe.z < 1) return [{ el, box: { x: ((probe.x + 1) / 2) * size.width / u - w / 2, y: ((1 - probe.y) / 2) * size.height / u - h / 2, w, h } }];
        el.style.visibility = 'hidden';
        return [];
      });
      const moved = untangle(tags.map(t => t.box), over, TAG_GAP);
      tags.forEach(({ el, box }, i) => { el.style.transform = `translate(${((box.x + moved[i].x) * u).toFixed(1)}px, ${((box.y + moved[i].y) * u).toFixed(1)}px)`; el.style.visibility = ''; });
    };
    if (!bar) { clear([]); return; }
    const st = useStore.getState(), objects = activeOf(st.design).objects, on = objects.filter(o => st.selection.includes(o.id));
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const see = (x: number, y: number, z: number) => {
      probe.set(x, y, z).project(camera);
      if (probe.z > 1) return;
      const px = ((probe.x + 1) / 2) * size.width / u, py = ((1 - probe.y) / 2) * size.height / u;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    };
    for (const o of on) {
      if (o.wall) for (const du of [-0.5, 0.5]) for (const dv of [-0.5, 0.5]) { const [x, z] = wallPoint(room, o.wall, o.u! + du * o.w, o.d); see(x, o.v! + dv * o.h, z); }
      else { const y = baseY(o, objects); for (const [x, z] of corners(o)) { see(x, y, z); see(x, y + o.h, z); } }
    }
    if (x0 === Infinity) { bar.style.visibility = 'hidden'; clear([]); return; }
    const { x, y } = anchor({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, tracked, tracked.clear);
    bar.style.transform = `translate(${(x * u).toFixed(1)}px, ${(y * u).toFixed(1)}px)`;
    bar.style.visibility = '';
    clear([{ x, y, w: tracked.w, h: tracked.h }]);
  });
  return null;
}
