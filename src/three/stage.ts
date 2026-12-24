import * as THREE from 'three';
import type { RootState, ThreeEvent } from '@react-three/fiber';
import { ceilingH, clamp, surfaceAt, TABLETOP, wallFrame } from '../model/geom';
import { snapFloor, snapWall } from '../model/snap';
import { freeSpot } from '../model/spot';
import type { Obj, RoomSpec, WallId } from '../model/types';
import { WALLS } from '../model/types';
import type { Frame } from '../place';
import { pickable } from '../shell';
import { activeOf, shellOf, useStore, withChildren } from '../store';
import type { Vis } from './shared';

export const stage: { get: (() => RootState) | null; vis: { current: Vis } | null } = { get: null, vis: null };
export const grab = { active: false };
export const held = new Set<string>();
export const camSync = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 40, zoom: 1, frame: { s: 1, x: 0, y: 0 } as Frame };

const ndc = new THREE.Vector2(), tmp = new THREE.Vector3(), FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function rayAt(clientX: number, clientY: number): THREE.Ray | null {
  if (!stage.get) return null;
  const { camera, gl, raycaster } = stage.get(), r = gl.domElement.getBoundingClientRect();
  ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  return raycaster.ray;
}
export function floorPoint(clientX: number, clientY: number, plane = FLOOR): THREE.Vector3 | null {
  const ray = rayAt(clientX, clientY);
  return ray ? ray.intersectPlane(plane, tmp) : null;
}
export function wallHit(clientX: number, clientY: number, room: RoomSpec): { wall: WallId; u: number; v: number } | null {
  const ray = rayAt(clientX, clientY);
  if (!ray) return null;
  let best: { wall: WallId; u: number; v: number; t: number } | null = null;
  for (const wall of WALLS) {
    if (stage.vis && stage.vis.current.walls[wall]) continue;
    const f = wallFrame(room, wall), denom = ray.direction.x * f.nx + ray.direction.z * f.nz;
    if (denom >= -1e-4) continue;
    const t = ((f.ox - ray.origin.x) * f.nx + (f.oz - ray.origin.z) * f.nz) / denom;
    if (t <= 0 || (best && t > best.t)) continue;
    const x = ray.origin.x + ray.direction.x * t, y = ray.origin.y + ray.direction.y * t, z = ray.origin.z + ray.direction.z * t;
    const u = (x - f.ox) * f.dx + (z - f.oz) * f.dz;
    if (u < 0 || u > f.len || y < 0 || y > ceilingH(room)) continue;
    best = { wall, u, v: y, t };
  }
  return best;
}

export const canPick = () => pickable(shellOf(useStore.getState()));

export function clickRoom(clientX: number, clientY: number) {
  const st = useStore.getState(), hit = st.view.mode === 'plan' || st.view.compare ? null : wallHit(clientX, clientY, st.design.room);
  if (st.open === 'paint') { if (hit) useStore.setState({ target: hit.wall }); return; }
  if (hit && !st.open && !st.selection.length) { useStore.setState({ target: hit.wall }); st.act({ do: 'open', what: 'paint' }); return; }
  st.select([]);
}

export function startDrag(e: ThreeEvent<PointerEvent>, o: Obj) {
  if (e.button !== 0 || !canPick()) return;
  e.stopPropagation();
  grab.active = true;
  const st = useStore.getState(), add = e.shiftKey || e.metaKey;
  if (add) st.select([o.id], true);
  else if (!st.selection.includes(o.id)) st.select([o.id]);
  const sel = useStore.getState().selection;
  const sx = e.nativeEvent.clientX, sy = e.nativeEvent.clientY, start = e.point.clone();
  const scene0 = activeOf(st.design), ids = withChildren(sel, scene0.objects);
  const orig = new Map(scene0.objects.filter(x => ids.has(x.id)).map(x => [x.id, { x: x.x, z: x.z, u: x.u || 0, v: x.v || 0, wall: x.wall }]));
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -start.y);
  const me = orig.get(o.id);
  const f0 = o.wall ? wallFrame(st.design.room, o.wall) : null;
  const grabU = f0 ? (start.x - f0.ox) * f0.dx + (start.z - f0.oz) * f0.dz - (o.u || 0) : 0, grabV = o.wall ? start.y - (o.v || 0) : 0;
  let moved = false;
  const controls = stage.get ? (stage.get().controls as any) : null;
  if (controls) controls.enabled = false;

  const move = (ev: PointerEvent) => {
    if (!me || !sel.includes(o.id)) return;
    if (!moved) {
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
      moved = true; st.checkpoint(); useStore.setState({ dragging: true });
    }
    const now = useStore.getState(), room = now.design.room, cur = activeOf(now.design);
    if (o.wall) {
      const hit = wallHit(ev.clientX, ev.clientY, room);
      if (!hit) return;
      const same = hit.wall === me.wall, f = wallFrame(room, hit.wall);
      let u = clamp(hit.u - (same ? grabU : 0), o.w / 2, f.len - o.w / 2), v = clamp(hit.v - (same ? grabV : 0), o.h / 2, ceilingH(room) - o.h / 2);
      if (!ev.altKey) ({ u, v } = snapWall(room, hit.wall, u, v, o, cur.objects.filter(x => !ids.has(x.id))));
      const du = u - me.u, dv = v - me.v;
      st.editScene(s => {
        for (const x of s.objects) {
          const p = orig.get(x.id);
          if (!p || !x.wall) continue;
          if (x.id === o.id) { x.wall = hit.wall; x.u = u; x.v = v; }
          else if (same && p.wall === me.wall) { x.u = p.u + du; x.v = p.v + dv; }
        }
      }, 'none');
      return;
    }
    const hit = floorPoint(ev.clientX, ev.clientY, plane);
    if (!hit) return;
    let dx = hit.x - start.x, dz = hit.z - start.z;
    const small = TABLETOP.has(o.kind) && !(o.on && ids.has(o.on));
    const rest = cur.objects.filter(x => !ids.has(x.id));
    let guides: { axis: 'x' | 'z'; at: number }[] = [];
    if (!ev.altKey && !small) { const s = snapFloor(room, { ...o, x: me.x + dx, z: me.z + dz }, rest); dx += s.dx; dz += s.dz; guides = s.guides; }
    const support = small ? surfaceAt(me.x + dx, me.z + dz, cur.objects, ids) : null;
    useStore.setState({ guides });
    st.editScene(s => {
      for (const x of s.objects) {
        const p = orig.get(x.id);
        if (!p || x.wall) continue;
        x.x = p.x + dx; x.z = p.z + dz;
        if (x.id === o.id && small) { if (support) x.on = support.id; else delete x.on; }
      }
    }, 'none');
  };
  const up = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    grab.active = false;
    if (controls) controls.enabled = true;
    useStore.setState({ dragging: false, guides: [] });
    if (moved) st.settle();
    else if (!add && useStore.getState().selection.length > 1) st.select([o.id]);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
}

export function dropPiece(piece: Omit<Obj, 'id' | 'x' | 'z' | 'rot'>, onWall: boolean, clientX: number, clientY: number) {
  const st = useStore.getState(), room = st.design.room, cur = activeOf(st.design);
  if (onWall) {
    const hit = wallHit(clientX, clientY, room) || { wall: 'left' as WallId, u: room.depth / 2, v: 58 };
    const f = wallFrame(room, hit.wall);
    st.addObject({ ...piece, x: 0, z: 0, rot: 0, wall: hit.wall, u: clamp(hit.u, piece.w / 2, f.len - piece.w / 2), v: clamp(hit.v, piece.h / 2, room.wallHeight - piece.h / 2) });
    return;
  }
  const p = floorPoint(clientX, clientY);
  const x = p ? clamp(p.x, piece.w / 2, room.width - piece.w / 2) : room.width / 2, z = p ? clamp(p.z, piece.d / 2, room.depth - piece.d / 2) : room.depth / 2;
  const support = TABLETOP.has(piece.kind) ? surfaceAt(x, z, cur.objects, new Set()) : null;
  st.addObject({ ...piece, x, z, rot: support ? support.rot : 0, ...(support ? { on: support.id } : {}) });
}

export function addToRoom(piece: Omit<Obj, 'id' | 'x' | 'z' | 'rot'>, onWall: boolean): string {
  const st = useStore.getState(), shown = WALLS.filter(w => !(stage.vis && stage.vis.current.walls[w]));
  return st.addObject({ ...piece, ...freeSpot(st.design.room, activeOf(st.design), piece, onWall, shown.length ? shown : WALLS) });
}
