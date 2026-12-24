import { aabb, FLAT, wallFrame } from './geom';
import type { Obj, RoomSpec, WallId } from './types';

export interface Guide { axis: 'x' | 'z'; at: number }

export function snapFloor(room: RoomSpec, moving: Obj, others: Obj[], reach = 2.5): { dx: number; dz: number; guides: Guide[] } {
  const m = aabb(moving), bb = room.baseboardT;
  const cx: { d: number; at: number }[] = [], cz: { d: number; at: number }[] = [];
  const add = (list: typeof cx, target: number, edge: number) => list.push({ d: target - edge, at: target });
  if (!FLAT.has(moving.kind)) {
    add(cx, bb, m.x0); add(cx, room.width - bb, m.x1); add(cz, bb, m.z0); add(cz, room.depth - bb, m.z1);
  }
  for (const o of others) {
    if (o.wall || o.on) continue;
    const b = aabb(o);
    const nearZ = b.z1 > m.z0 - 24 && b.z0 < m.z1 + 24, nearX = b.x1 > m.x0 - 24 && b.x0 < m.x1 + 24;
    if (nearZ) { add(cx, b.x1, m.x0); add(cx, b.x0, m.x1); add(cx, b.x0, m.x0); add(cx, b.x1, m.x1); add(cx, (b.x0 + b.x1) / 2, (m.x0 + m.x1) / 2); }
    if (nearX) { add(cz, b.z1, m.z0); add(cz, b.z0, m.z1); add(cz, b.z0, m.z0); add(cz, b.z1, m.z1); add(cz, (b.z0 + b.z1) / 2, (m.z0 + m.z1) / 2); }
  }
  const pick = (list: typeof cx) => list.filter(c => Math.abs(c.d) <= reach).sort((a, b) => Math.abs(a.d) - Math.abs(b.d))[0];
  const sx = pick(cx), sz = pick(cz), guides: Guide[] = [];
  if (sx) guides.push({ axis: 'x', at: sx.at });
  if (sz) guides.push({ axis: 'z', at: sz.at });
  return { dx: sx ? sx.d : 0, dz: sz ? sz.d : 0, guides };
}

export function snapWall(room: RoomSpec, wall: WallId, u: number, v: number, moving: Obj, others: Obj[], reach = 1.5): { u: number; v: number } {
  const f = wallFrame(room, wall), us: number[] = [f.len / 2], vs: number[] = [];
  for (const o of others) {
    if (o.id === moving.id) continue;
    if (o.wall === wall) {
      us.push(o.u!); vs.push(o.v!);
      vs.push(o.v! + o.h / 2 - moving.h / 2, o.v! - o.h / 2 + moving.h / 2);
      us.push(o.u! + o.w / 2 + 2 + moving.w / 2, o.u! - o.w / 2 - 2 - moving.w / 2);
    } else if (!o.wall && !o.on) {
      const n = (o.x - f.ox) * f.nx + (o.z - f.oz) * f.nz;
      if (n < 60) us.push((o.x - f.ox) * f.dx + (o.z - f.oz) * f.dz);
    }
  }
  const near = (list: number[], x: number) => { const c = list.filter(t => Math.abs(t - x) <= reach).sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0]; return c == null ? x : c; };
  return { u: near(us, u), v: near(vs, v) };
}
