import { plainEntry } from './catalog';
import { uid } from './geom';
import type { Kind, Obj, RoomSpec } from './types';

const IN = 39.3701;

export interface ScanBox { kind: string; id: string; parent?: string; w: number; h: number; d: number; x: number; y: number; z: number; ax: number; az: number }
export interface Scan { walls: ScanBox[]; doors: ScanBox[]; windows: ScanBox[]; openings: ScanBox[]; objects: ScanBox[] }

const keyOf = (c: any): string => (typeof c === 'string' ? c : c && typeof c === 'object' ? Object.keys(c)[0] || 'unknown' : 'unknown');
const columnOf = (transform: number[], n: number) => transform.slice(n * 4, n * 4 + 3);
function box(raw: any, kind: string): ScanBox | null {
  const t: number[] = Array.isArray(raw.transform) ? (Array.isArray(raw.transform[0]) ? raw.transform.flat() : raw.transform) : [];
  const dim: number[] = Array.isArray(raw.dimensions) ? raw.dimensions : raw.dimensions && typeof raw.dimensions === 'object' ? [raw.dimensions.x, raw.dimensions.y, raw.dimensions.z] : [];
  if (t.length < 16 || dim.length < 2) return null;
  const [ax, , az] = columnOf(t, 0), [x, y, z] = columnOf(t, 3), len = Math.hypot(ax, az) || 1;
  return { kind, id: String(raw.identifier || uid('w')), parent: raw.parentIdentifier ? String(raw.parentIdentifier) : undefined,
    w: dim[0] * IN, h: dim[1] * IN, d: (dim[2] || 0) * IN, x: x * IN, y: y * IN, z: z * IN, ax: ax / len, az: az / len };
}

export function parseRoomPlan(json: any): Scan {
  const room = json && json.walls ? json : json && json.rooms && json.rooms[0] ? json.rooms[0] : json && json.capturedRoom ? json.capturedRoom : null;
  if (!room || !Array.isArray(room.walls) || !room.walls.length) throw new Error('This doesn’t look like a RoomPlan export: it has no walls.');
  const list = (arr: any, kind: (r: any) => string) => (Array.isArray(arr) ? arr.map(r => box(r, kind(r))).filter(Boolean) as ScanBox[] : []);
  return {
    walls: list(room.walls, () => 'wall'), doors: list(room.doors, () => 'door'), windows: list(room.windows, () => 'window'),
    openings: list(room.openings, () => 'opening'), objects: list(room.objects, r => keyOf(r.category)),
  };
}

export interface Fit {
  width: number; depth: number; ceiling: number;
  window?: { fromLeft: number; width: number; height: number; sill: number };
  door?: { width: number; height: number; fromLeft: number };
  closet?: { width: number; height: number; fromRight: number };
  objects: { kind: Kind; name: string; w: number; d: number; h: number; x: number; z: number; rot: number }[];
  turned: number; note: string;
}

const KIND: Record<string, Kind> = { bed: 'bed', table: 'desk', chair: 'chair', storage: 'dresser', sofa: 'bench', television: 'monitor' };

export function fitScan(scan: Scan): Fit {
  const longest = scan.walls.reduce((a, b) => (b.w > a.w ? b : a));
  const base = Math.atan2(longest.az, longest.ax);
  const sides = (q: number) => {
    const t = -base + (q * Math.PI) / 2, c = Math.cos(t), s = Math.sin(t);
    const turn = (b: ScanBox): ScanBox => ({ ...b, x: b.x * c - b.z * s, z: b.x * s + b.z * c, ax: b.ax * c - b.az * s, az: b.ax * s + b.az * c });
    const walls = scan.walls.map(turn), across = walls.filter(w => Math.abs(w.ax) >= Math.abs(w.az)), along = walls.filter(w => Math.abs(w.ax) < Math.abs(w.az));
    const xs = along.length ? along.map(w => w.x) : walls.flatMap(w => [w.x - w.w / 2, w.x + w.w / 2]);
    const zs = across.length ? across.map(w => w.z) : walls.flatMap(w => [w.z - w.w / 2, w.z + w.w / 2]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const side = (b: ScanBox) => (Math.abs(b.ax) >= Math.abs(b.az) ? (Math.abs(b.z - z0) < Math.abs(b.z - z1) ? 'window' : 'door') : Math.abs(b.x - x0) < Math.abs(b.x - x1) ? 'left' : 'right');
    return { turn, x0, x1, z0, z1, side, floor: Math.min(...walls.map(w => w.y - w.h / 2)), ceiling: Math.max(...walls.map(w => w.h)) };
  };
  let best = sides(0), bestScore = -1, turned = 0;
  for (let q = 0; q < 4; q++) {
    const f = sides(q);
    const score = (scan.windows.some(w => f.side(f.turn(w)) === 'window') ? 2 : 0) + (scan.doors.concat(scan.openings).some(d => f.side(f.turn(d)) === 'door') ? 1 : 0);
    if (score > bestScore) { best = f; bestScore = score; turned = q; }
  }
  const f = best, out: Fit = { width: f.x1 - f.x0, depth: f.z1 - f.z0, ceiling: f.ceiling, objects: [], turned: turned * 90,
    note: bestScore >= 3 ? '' : bestScore === 2 ? 'The scan has no door on the wall opposite the window, so only the room’s size and window were matched.' : 'The scan has no window, so it couldn’t be turned to match: its width and depth may be swapped.' };
  const win = scan.windows.map(f.turn).filter(w => f.side(w) === 'window').sort((a, b) => b.w - a.w)[0];
  if (win) out.window = { fromLeft: win.x - win.w / 2 - f.x0, width: win.w, height: win.h, sill: win.y - win.h / 2 - f.floor };
  const gaps = scan.doors.concat(scan.openings).map(f.turn).filter(d => f.side(d) === 'door').sort((a, b) => b.w - a.w);
  const door = gaps.length > 1 ? gaps[gaps.length - 1] : gaps[0], closet = gaps.length > 1 ? gaps[0] : undefined;
  if (door) out.door = { width: door.w, height: door.h, fromLeft: door.x - door.w / 2 - f.x0 };
  if (closet) out.closet = { width: closet.w, height: closet.h, fromRight: f.x1 - (closet.x + closet.w / 2) };
  for (const o of scan.objects.map(b => ({ b, t: f.turn(b) }))) {
    const kind = KIND[o.b.kind] || 'box', yaw = Math.atan2(-o.t.az, o.t.ax);
    out.objects.push({ kind, name: `${o.b.kind.charAt(0).toUpperCase()}${o.b.kind.slice(1)} (scanned)`, w: o.t.w, d: o.t.d || 12, h: o.t.h, x: o.t.x - f.x0, z: o.t.z - f.z0, rot: Math.round((yaw * 180) / Math.PI + 360) % 360 });
  }
  return out;
}

export interface ScanRow { label: string; scan: number; tape: number; set?: (r: RoomSpec, v: number) => void }
export function compare(fit: Fit, r: RoomSpec): ScanRow[] {
  const rows: ScanRow[] = [
    { label: 'Window and door walls', scan: fit.width, tape: r.width, set: (x, v) => { x.width = v; } },
    { label: 'Left and right walls', scan: fit.depth, tape: r.depth, set: (x, v) => { x.depth = v; } },
    { label: 'Floor to ceiling', scan: fit.ceiling, tape: r.wallHeight + r.crown, set: (x, v) => { x.wallHeight = v - x.crown; } },
  ];
  const wc = (r.window.outer - r.window.opening) / 2;
  if (fit.window) rows.push(
    { label: 'Window width', scan: fit.window.width, tape: r.window.opening },
    { label: 'Window height', scan: fit.window.height, tape: r.window.height },
    { label: 'Left corner to the glass', scan: fit.window.fromLeft, tape: r.window.fromLeft + wc },
    { label: 'Floor to the glass', scan: fit.window.sill, tape: r.window.bottom + wc });
  if (fit.door) rows.push({ label: 'Door width', scan: fit.door.width, tape: r.door.opening });
  if (fit.closet) rows.push({ label: 'Closet width', scan: fit.closet.width, tape: r.closet.opening }, { label: 'Right corner to the closet', scan: fit.closet.fromRight, tape: r.closet.fromRight + (r.closet.outer - r.closet.opening) / 2 });
  return rows;
}

export function scanPieces(fit: Fit): Obj[] {
  return fit.objects.map(o => {
    const base = plainEntry(o.kind);
    return { id: uid(), kind: o.kind, name: o.name, w: o.w, d: o.d, h: o.kind === 'bed' ? Math.max(o.h, 14) : o.h, x: o.x, z: o.z, rot: o.rot, props: { ...(base.props || { color: '#8f8a96' }) } };
  });
}
