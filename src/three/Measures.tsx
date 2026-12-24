import { Line } from '@react-three/drei';
import { gap } from '../model/checks';
import { aabb, bounds, corners, FLAT, feet, inches, openings, rad, wallFrame, wallPoint } from '../model/geom';
import type { P2 } from '../model/geom';
import type { RoomSpec, Scenario } from '../model/types';
import { useStore, withChildren } from '../store';
import { OVERLAY } from './shared';

type P3 = [number, number, number];
export interface TagAt { key: string; at: P3; text: string; value?: number; label?: string; set?: (v: number) => void; small?: boolean }
interface LineAt { key: string; points: P3[]; color: string; width: number; dash?: [number, number]; order: number; opacity: number }
interface Dim extends Omit<TagAt, 'at' | 'key'> { a: P3; b: P3; quiet?: boolean }
const NAMES = { window: 'Window', closet: 'Closet', door: 'Door' } as const;
const mid = (a: P3, b: P3): P3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

export function useMeasures(room: RoomSpec, sc: Scenario): { lines: LineAt[]; tags: TagAt[] } {
  const selection = useStore(s => s.selection), on = useStore(s => s.view.measure), guides = useStore(s => s.guides), plan = useStore(s => s.view.mode === 'plan');
  const busy = useStore(s => s.dragging || !!s.view.compare || s.open === 'render'), y = plan ? 57 : 1.2, lines: LineAt[] = [], tags: TagAt[] = [];
  if (busy && !guides.length && !selection.length) return { lines, tags };
  const go = (dx: number, dz: number) => { if (dx || dz) useStore.getState().nudge(dx, dz); }, moves = (set: (v: number) => void) => (busy ? undefined : set);
  const dim = (key: string, { a, b, quiet, ...tag }: Dim) => {
    lines.push({ key, points: [a, b], color: quiet ? '#7D7689' : '#FFFFFF', width: 1.5, dash: quiet ? undefined : [1.6, 1.4], order: 998, opacity: 1 });
    tags.push({ key, at: mid(a, b), ...tag });
  };

  for (const g of guides) lines.push({ key: `g${g.axis}${g.at}`, points: g.axis === 'x' ? [[g.at, y, 0], [g.at, y, room.depth]] : [[0, y, g.at], [room.width, y, g.at]], color: '#A48CFF', width: 1, order: 997, opacity: 0.8 });

  if (plan) {
    const size = (fn: (r: RoomSpec, v: number) => void) => (v: number) => useStore.getState().edit(d => fn(d.room, v));
    dim('rw', { quiet: true, a: [0, y, -11], b: [room.width, y, -11], text: feet(room.width), value: room.width, label: 'Room width', set: size((r, v) => { r.width = Math.max(60, v); }) });
    dim('rd', { quiet: true, a: [-11, y, 0], b: [-11, y, room.depth], text: feet(room.depth), value: room.depth, label: 'Room depth', set: size((r, v) => { r.depth = r.measuredDepth = Math.max(60, v); }) });
    if (!selection.length) for (const o of openings(room)) { const [x, z] = wallPoint(room, o.wall, (o.u0 + o.u1) / 2, 7); tags.push({ key: o.id, small: true, at: [x, y, z], text: `${NAMES[o.id]} ${inches(o.u1 - o.u0)}`, value: o.u1 - o.u0, label: `${NAMES[o.id]} opening`, set: size((r, v) => { r[o.id].opening = v; }) }); }
    const door = openings(room).find(o => o.id === 'door')!, [hx, hz] = wallPoint(room, 'door', door.u1, 0), R = door.u1 - door.u0;
    lines.push({ key: 'swing', points: Array.from({ length: 19 }, (_, i) => { const a = rad((90 * i) / 18); return [hx + R * Math.cos(a), y, hz - R * Math.sin(a)] as P3; }), color: '#A09AAD', width: 1, dash: [2.5, 2.5], order: 995, opacity: 0.7 });
  }

  const picked = sc.objects.filter(o => selection.includes(o.id));
  if (!on || !picked.length) return { lines, tags };
  const floor = picked.filter(o => !o.wall && !o.on);
  if (floor.length) {
    const all = withChildren(selection, sc.objects), r = bounds(floor.flatMap(o => corners(o)) as P2[]);
    const obs = sc.objects.filter(o => !o.wall && !o.on && !FLAT.has(o.kind) && !all.has(o.id)).map(o => ({ r: aabb(o), o }));
    for (let dir = 0; dir < 4; dir++) {
      const g = gap(r, dir, obs, room);
      if (g.d < 0.75) continue;
      const b = g.id ? obs.find(z => z.o.id === g.id)!.r : null;
      const zc = b ? (Math.max(r.z0, b.z0) + Math.min(r.z1, b.z1)) / 2 : (r.z0 + r.z1) / 2, xc = b ? (Math.max(r.x0, b.x0) + Math.min(r.x1, b.x1)) / 2 : (r.x0 + r.x1) / 2;
      const from: P3 = dir === 0 ? [r.x1, y, zc] : dir === 1 ? [r.x0, y, zc] : dir === 2 ? [xc, y, r.z1] : [xc, y, r.z0];
      const to: P3 = dir === 0 ? [r.x1 + g.d, y, zc] : dir === 1 ? [r.x0 - g.d, y, zc] : dir === 2 ? [xc, y, r.z1 + g.d] : [xc, y, r.z0 - g.d];
      const by = (v: number) => g.d - v;
      dim(`d${dir}`, { a: from, b: to, text: inches(g.d), value: g.d, label: `To the ${g.to.replace(/^the /, '')}`, set: moves(v => go(dir === 0 ? by(v) : dir === 1 ? -by(v) : 0, dir === 2 ? by(v) : dir === 3 ? -by(v) : 0)) });
    }
  } else if (picked.length === 1 && picked[0].wall) {
    const o = picked[0], wall = o.wall!, f = wallFrame(room, wall), u0 = o.u! - o.w / 2, u1 = o.u! + o.w / 2, v0 = o.v! - o.h / 2, v1 = o.v! + o.h / 2;
    const mates = sc.objects.filter(z => z.wall === wall && z.id !== o.id && z.v! + z.h / 2 > v0 && z.v! - z.h / 2 < v1);
    const left = Math.max(0, ...mates.filter(z => z.u! < o.u!).map(z => z.u! + z.w / 2)), right = Math.min(f.len, ...mates.filter(z => z.u! > o.u!).map(z => z.u! - z.w / 2));
    const at = (u: number, v: number): P3 => { const [x, z] = wallPoint(room, wall, u, o.d + 1.5); return [x, v, z]; };
    if (u0 - left > 0.75) dim('wl', { a: at(left, o.v!), b: at(u0, o.v!), text: inches(u0 - left), value: u0 - left, label: 'Space on its left', set: moves(v => go(v - (u0 - left), 0)) });
    if (right - u1 > 0.75) dim('wr', { a: at(u1, o.v!), b: at(right, o.v!), text: inches(right - u1), value: right - u1, label: 'Space on its right', set: moves(v => go(right - u1 - v, 0)) });
    dim('wd', { a: at(o.u!, 0), b: at(o.u!, v0), text: `${inches(v0)} up`, value: v0, label: 'Its bottom, from the floor', set: moves(v => go(0, v0 - v)) });
    if (room.wallHeight - v1 > 0.75) dim('wu', { a: at(o.u!, v1), b: at(o.u!, room.wallHeight), text: inches(room.wallHeight - v1), value: room.wallHeight - v1, label: 'Space above it', set: moves(v => go(0, v - (room.wallHeight - v1))) });
  }
  return { lines, tags };
}

export function Measures({ room, sc }: { room: RoomSpec; sc: Scenario }) {
  const { lines } = useMeasures(room, sc);
  return <>{lines.map(l => <Line key={`${l.key}${l.dash ? 'd' : ''}`} points={l.points} color={l.color} lineWidth={l.width} dashed={!!l.dash} dashSize={l.dash?.[0]} gapSize={l.dash?.[1]} depthTest={false} renderOrder={l.order} transparent opacity={l.opacity} layers={OVERLAY} />)}</>;
}
