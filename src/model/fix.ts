import { checksOf, partOf, runChecks, toFix } from './checks';
import type { Check } from './checks';
import { aabb, inches } from './geom';
import type { Obj, RoomSpec, Scenario } from './types';

export interface Fix { label: string; run(objects: Obj[]): void }

const REACH = [2, 4, 6, 9, 12, 16, 20, 26, 32], WAYS: [number, number, string][] = [[-1, 0, 'left'], [1, 0, 'right'], [0, -1, 'toward the window'], [0, 1, 'away from the window']];
const onto = (id: string, objects: Obj[]): Set<string> => {
  const all = new Set([id]);
  for (let grew = true; grew;) { grew = false; for (const o of objects) if (o.on && all.has(o.on) && !all.has(o.id)) { all.add(o.id); grew = true; } }
  return all;
};
const shift = (id: string, dx: number, dz: number) => (objects: Obj[]) => { const all = onto(id, objects); for (const o of objects) if (all.has(o.id) && !o.wall) { o.x += dx; o.z += dz; } };
const after = (sc: Scenario, run: Fix['run']): Scenario => { const objects = sc.objects.map(o => ({ ...o })); run(objects); return { ...sc, objects }; };

function mends(c: Check, room: RoomSpec, sc: Scenario, run: Fix['run']): boolean {
  const was = new Set(toFix(checksOf(room, sc)).map(x => x.id)), next = after(sc, run), own = partOf(c.id), walkway = (part: string) => part.startsWith('path-');
  const wrong = (asked: (part: string) => boolean) => toFix(runChecks(room, next, asked)).some(x => x.id === c.id || !was.has(x.id));
  return !wrong(part => part === own) && !wrong(part => part !== own && !walkway(part)) && !wrong(part => part !== own && walkway(part));
}

function raise(c: Check, room: RoomSpec, sc: Scenario): Fix | null {
  const hung = sc.objects.filter(o => o.wall && c.ids!.includes(o.id));
  if (!hung.length || c.above == null) return null;
  const by = Math.ceil(c.above - Math.min(...hung.map(o => o.v! - o.h / 2))), ids = new Set(hung.map(o => o.id));
  if (Math.max(...hung.map(o => o.v! + o.h / 2)) + by > room.wallHeight) return null;
  const wall = sc.objects.filter(o => o.wall === hung[0].wall && !ids.has(o.id));
  if (hung.some(o => wall.some(z => Math.abs(z.u! - o.u!) < (z.w + o.w) / 2 && Math.abs(z.v! - (o.v! + by)) < (z.h + o.h) / 2))) return null;
  const what = hung.length === 1 ? hung[0].name : hung.every(o => o.kind === 'art') ? 'the prints' : 'what’s on the wall';
  return { label: `Raise ${what} ${inches(by)}`, run: objects => { for (const o of objects) if (ids.has(o.id)) o.v = o.v! + by; } };
}

function backInside(c: Check, room: RoomSpec, sc: Scenario): Fix | null {
  const o = sc.objects.find(z => z.id === c.ids![0]);
  if (!o) return null;
  const b = aabb(o);
  if (b.x1 - b.x0 > room.width || b.z1 - b.z0 > room.depth) return null;
  const dx = b.x0 < 0 ? -b.x0 : Math.min(0, room.width - b.x1), dz = b.z0 < 0 ? -b.z0 : Math.min(0, room.depth - b.z1);
  return { label: 'Move it back inside', run: shift(o.id, dx, dz) };
}

function moveClear(c: Check, room: RoomSpec, sc: Scenario): Fix | null {
  const who = c.ids!.map(id => sc.objects.find(o => o.id === id)!).filter(o => o && !o.wall).sort((a, b) => a.w * a.d - b.w * b.d).slice(0, 2);
  for (const by of REACH) for (const o of who) for (const [x, z, way] of WAYS) {
    const b = aabb(o);
    if (b.x0 + x * by < 0 || b.x1 + x * by > room.width || b.z0 + z * by < 0 || b.z1 + z * by > room.depth) continue;
    const run = shift(o.id, x * by, z * by);
    if (mends(c, room, sc, run)) return { label: `Move ${o.name} ${inches(by)} ${way}`, run };
  }
  return null;
}

export function fixFor(c: Check, room: RoomSpec, sc: Scenario): Fix | null {
  if (!c.ids || !c.ids.length || (c.level !== 'fail' && c.level !== 'warn')) return null;
  if (c.id.startsWith('stand-')) { const f = raise(c, room, sc); return f && mends(c, room, sc, f.run) ? f : null; }
  if (c.id.startsWith('out-')) { const f = backInside(c, room, sc); return f && mends(c, room, sc, f.run) ? f : moveClear(c, room, sc); }
  return moveClear(c, room, sc);
}
