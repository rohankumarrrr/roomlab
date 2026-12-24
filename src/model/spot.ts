import { bounds, ceilingH, corners, FLAT, openings, overlap, SURFACE, TABLETOP, wallFrame } from './geom';
import type { Obj, RoomSpec, Scenario, WallId } from './types';
import { WALLS } from './types';

type Loose = Omit<Obj, 'id' | 'x' | 'z' | 'rot'>;
export type Put = Pick<Obj, 'x' | 'z' | 'rot'> & Partial<Pick<Obj, 'on' | 'wall' | 'u' | 'v'>>;
const STEP = 4, EYE = 58;

function onWall(room: RoomSpec, sc: Scenario, piece: Loose, shown: WallId[]): Put {
  const holes = openings(room), v = Math.min(EYE, ceilingH(room) - piece.h / 2);
  for (const wall of shown) {
    const len = wallFrame(room, wall).len, taken = [
      ...sc.objects.filter(o => o.wall === wall).map(o => [o.u! - o.w / 2, o.u! + o.w / 2, o.v! - o.h / 2, o.v! + o.h / 2]),
      ...holes.filter(o => o.wall === wall).map(o => [o.u0 - o.c, o.u1 + o.c, o.v0 - o.c, o.v1 + o.c]),
    ];
    for (let off = 0; off <= len / 2; off += STEP) for (const u of [len / 2 + off, len / 2 - off]) {
      const l = u - piece.w / 2, r = u + piece.w / 2;
      if (l >= 0 && r <= len && !taken.some(([a, b, c, d]) => l < b && r > a && v - piece.h / 2 < d && v + piece.h / 2 > c)) return { x: 0, z: 0, rot: 0, wall, u, v };
    }
  }
  const wall = shown[0] || 'left';
  return { x: 0, z: 0, rot: 0, wall, u: wallFrame(room, wall).len / 2, v };
}

export function freeSpot(room: RoomSpec, sc: Scenario, piece: Loose, hangs: boolean, shown: WallId[] = WALLS): Put {
  if (hangs) return onWall(room, sc, piece, shown);
  if (TABLETOP.has(piece.kind)) {
    const top = sc.objects.filter(o => SURFACE.has(o.kind) && !o.wall).sort((a, b) => b.w * b.d - a.w * a.d)[0];
    if (top) return { x: top.x, z: top.z, rot: top.rot, on: top.id };
  }
  const middle = { x: room.width / 2, z: room.depth / 2, rot: 0 };
  if (FLAT.has(piece.kind)) return middle;
  const solid = sc.objects.filter(o => !o.wall && !o.on && !FLAT.has(o.kind)).map(o => corners(o));
  const spots: Put[] = [];
  for (const rot of [0, 90]) for (let x = STEP; x < room.width; x += STEP) for (let z = STEP; z < room.depth; z += STEP) spots.push({ x, z, rot });
  spots.sort((a, b) => Math.hypot(a.x - middle.x, a.z - middle.z) - Math.hypot(b.x - middle.x, b.z - middle.z));
  return spots.find(at => {
    const mine = corners({ ...at, w: piece.w, d: piece.d }), b = bounds(mine);
    return b.x0 >= 1 && b.z0 >= 1 && b.x1 <= room.width - 1 && b.z1 <= room.depth - 1 && !solid.some(other => overlap(mine, other));
  }) || middle;
}
