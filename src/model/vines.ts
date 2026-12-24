import { openings, wallFrame } from './geom';
import type { Obj, RoomSpec, Scenario, WallId } from './types';

export const STRAND = 84, STRANDS = 12, LEAVES_PER_STRAND = 80, LIGHT_STRING = 394, LEDS = 80;
export type VineLayout = 'run' | 'swag' | 'curtain' | 'frame';
export type Pt = [number, number];

export function rng(seed: string) {
  let s = 0;
  for (let i = 0; i < seed.length; i++) s = (s * 31 + seed.charCodeAt(i)) % 2147483647;
  s = s || 7;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

export function vinePaths(o: Pick<Obj, 'w' | 'h' | 'props' | 'id'>): Pt[][] {
  const w = o.w, h = o.h, top = h / 2 - 0.8, layout: VineLayout = o.props.layout || 'run', rnd = rng(o.id + layout);
  const arc = (x0: number, x1: number, drop: number, n = 18): Pt[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [x0 + (x1 - x0) * t, top - drop * 4 * t * (1 - t)] as Pt; });
  if (layout === 'swag') {
    const n = Math.max(1, Math.round(o.props.swags || w / 42));
    return Array.from({ length: n }, (_, i) => arc(-w / 2 + (i * w) / n, -w / 2 + ((i + 1) * w) / n, Math.max(1, h - 2)));
  }
  if (layout === 'curtain') {
    const n = Math.max(2, Math.round(o.props.strands || w / 8));
    return Array.from({ length: n }, (_, j) => {
      const x = -w / 2 + ((j + 0.5) * w) / n + (rnd() - 0.5) * 1.5, len = h * (0.72 + 0.28 * rnd()), k = 12, phase = rnd() * 6;
      return Array.from({ length: k + 1 }, (_, i) => [x + Math.sin(phase + i * 0.9) * 0.7, h / 2 - (len * i) / k] as Pt);
    });
  }
  if (layout === 'frame') {
    const side = (x: number, up: boolean): Pt[] => Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [x + Math.sin(i * 1.1) * 0.5, up ? -h / 2 + (h - 0.8) * t : top - (h - 0.8) * t] as Pt; });
    return [[...side(-w / 2 + 0.6, true), ...arc(-w / 2 + 0.6, w / 2 - 0.6, 1.2, 16).slice(1), ...side(w / 2 - 0.6, false).slice(1)]];
  }
  return [arc(-w / 2, w / 2, Math.max(0.6, h - 2))];
}
export const pathLength = (p: Pt[]) => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
export const vineLength = (o: Pick<Obj, 'w' | 'h' | 'props' | 'id'>) => vinePaths(o).reduce((s, p) => s + pathLength(p), 0) * 1.04;

export function vineTotals(sc: Scenario) {
  const pieces = sc.objects.filter(o => o.kind === 'vines');
  const inches = pieces.reduce((s, o) => s + vineLength(o), 0), lit = pieces.filter(o => o.props.lights).reduce((s, o) => s + vineLength(o), 0);
  return { pieces: pieces.length, inches, strands: Math.ceil(inches / STRAND - 0.05), lit };
}

type Piece = Omit<Obj, 'id'>;
const vine = (wall: WallId, u: number, v: number, w: number, h: number, layout: VineLayout, more: Record<string, any> = {}): Piece =>
  ({ kind: 'vines', name: 'Ivy vines', w, d: 2, h, x: 0, z: 0, rot: 0, wall, u, v, props: { layout, lights: false, fullness: 1, arranged: true, ...more } });

function behind(room: RoomSpec, o: Obj): { wall: WallId; u: number } {
  const t = (o.rot * Math.PI) / 180, bx = -Math.sin(t), bz = -Math.cos(t);
  const wall: WallId = Math.abs(bx) > Math.abs(bz) ? (bx > 0 ? 'right' : 'left') : bz > 0 ? 'door' : 'window', f = wallFrame(room, wall);
  return { wall, u: (o.x - f.ox) * f.dx + (o.z - f.oz) * f.dz };
}

export interface Arrangement { id: string; name: string; about: string; pieces: Piece[] }
export function arrangements(room: RoomSpec, sc: Scenario): Arrangement[] {
  const top = room.wallHeight, ops = openings(room), win = ops.find(o => o.id === 'window')!, closet = ops.find(o => o.id === 'closet')!, door = ops.find(o => o.id === 'door')!;
  const len = (w: WallId) => wallFrame(room, w).len;
  const bed = sc.objects.find(o => o.kind === 'bed'), desk = sc.objects.find(o => o.kind === 'standingDesk' || o.kind === 'desk');
  const fit = (wall: WallId, u: number, w: number) => { const L = len(wall), half = Math.min(w, L - 2) / 2; return { u: Math.min(L - half - 1, Math.max(half + 1, u)), w: half * 2 }; };
  const out: Arrangement[] = [
    { id: 'crown', name: 'Along the ceiling, all four walls', about: 'A line of ivy under the crown moulding, right round the room.',
      pieces: (['window', 'right', 'door', 'left'] as WallId[]).map(w => vine(w, len(w) / 2, top - 3.5, len(w) - 2, 5, 'run')) },
    { id: 'swags', name: 'Swags on the window and right walls', about: 'Deep scallops along the two walls you see from the door.',
      pieces: (['window', 'right'] as WallId[]).map(w => vine(w, len(w) / 2, top - 8.5, len(w) - 4, 15, 'swag', { swags: 3 })) },
    { id: 'window', name: 'Framing the window', about: 'Up both sides of the window and across its top.',
      pieces: [vine('window', (win.u0 + win.u1) / 2, (win.v1 + win.c + 3 + win.v0 - win.c) / 2, win.u1 - win.u0 + 2 * win.c + 6, win.v1 + win.c + 3 - (win.v0 - win.c), 'frame')] },
    { id: 'closet', name: 'Around the closet and the door', about: 'A frame of ivy round each opening on the door wall.',
      pieces: [closet, door].map(o => vine('door', (o.u0 + o.u1) / 2, (o.v1 + o.c + 3) / 2, o.u1 - o.u0 + 2 * o.c + 5, o.v1 + o.c + 3, 'frame')) },
  ];
  if (bed) {
    const b = behind(room, bed), f = fit(b.wall, b.u, bed.w + 12), head = Math.max(bed.h + 4, bed.props.headboard || 0);
    out.splice(2, 0, { id: 'bed', name: 'A curtain of ivy behind the bed', about: 'Strands hanging from near the ceiling down to the headboard, the width of the bed.',
      pieces: [vine(b.wall, f.u, (top - 2 + head - 6) / 2, f.w, top - 2 - (head - 6), 'curtain', { strands: Math.round(f.w / 6.5) })] });
  }
  if (desk) {
    const b = behind(room, desk), f = fit(b.wall, b.u, desk.w + 10);
    out.splice(3, 0, { id: 'desk', name: 'A canopy over the desk', about: 'Across the wall above the desk, hanging a little way down each side.',
      pieces: [vine(b.wall, f.u, top - 14, f.w, 24, 'frame'), vine(b.wall, f.u, top - 7, f.w - 6, 9, 'swag', { swags: 2 })] });
  }
  for (const a of out) { let left = LIGHT_STRING; for (const p of a.pieces) { const need = vineLength({ ...p, id: a.id }); if (need <= left + 6) { p.props.lights = true; left -= need; } } }
  return out;
}
