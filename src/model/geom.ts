import type { Obj, RoomSpec, WallId } from './types';

export type P2 = [number, number];
export const rad = (deg: number) => (deg * Math.PI) / 180;
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const uid = (p = 'o') => p + Math.random().toString(36).slice(2, 9);
export const norm360 = (d: number) => ((d % 360) + 360) % 360;

export const ceilingH = (r: RoomSpec) => r.wallHeight + r.crown;
const EYE_LEVEL_PER_HEIGHT = 0.936;
export const eyeLevel = (r: RoomSpec) => Math.round(r.person * EYE_LEVEL_PER_HEIGHT * 2) / 2;

export interface Frame { ox: number; oz: number; dx: number; dz: number; nx: number; nz: number; len: number; rotY: number }
export function wallFrame(r: RoomSpec, wall: WallId): Frame {
  switch (wall) {
    case 'window': return { ox: 0, oz: 0, dx: 1, dz: 0, nx: 0, nz: 1, len: r.width, rotY: 0 };
    case 'door': return { ox: r.width, oz: r.depth, dx: -1, dz: 0, nx: 0, nz: -1, len: r.width, rotY: Math.PI };
    case 'left': return { ox: 0, oz: r.depth, dx: 0, dz: -1, nx: 1, nz: 0, len: r.depth, rotY: Math.PI / 2 };
    default: return { ox: r.width, oz: 0, dx: 0, dz: 1, nx: -1, nz: 0, len: r.depth, rotY: -Math.PI / 2 };
  }
}
export function wallPoint(r: RoomSpec, wall: WallId, u: number, n = 0): P2 {
  const f = wallFrame(r, wall);
  return [f.ox + f.dx * u + f.nx * n, f.oz + f.dz * u + f.nz * n];
}

export interface Opening { id: 'window' | 'closet' | 'door'; wall: WallId; u0: number; u1: number; v0: number; v1: number; c: number }
export function openings(r: RoomSpec): Opening[] {
  const w = r.window, c = r.closet, d = r.door;
  const wc = (w.outer - w.opening) / 2, cc = (c.outer - c.opening) / 2, dc = (d.outer - d.opening) / 2;
  const dU0 = c.fromRight + c.outer + d.gap + dc;
  return [
    { id: 'window', wall: 'window', u0: w.fromLeft + wc, u1: w.fromLeft + wc + w.opening, v0: w.bottom + wc, v1: w.bottom + wc + w.height, c: wc },
    { id: 'closet', wall: 'door', u0: c.fromRight + cc, u1: c.fromRight + cc + c.opening, v0: 0, v1: r.wallHeight - c.top - cc, c: cc },
    { id: 'door', wall: 'door', u0: dU0, u1: dU0 + d.opening, v0: 0, v1: r.wallHeight - d.top - dc, c: dc },
  ];
}

export function reconcile(r: RoomSpec) {
  const w = r.window, c = r.closet, d = r.door;
  const windowSum = w.fromLeft + w.outer + w.fromRight;
  const doorSum = c.fromRight + c.outer + c.toLeft;
  const corner = r.width - c.fromRight - c.outer - d.gap - d.outer;
  const [tape, drawn, atWindow, atDoor] = [r.measuredWidth, r.width, windowSum, doorSum].map(v => inches(v)), wallsAgree = atWindow === atDoor && atWindow === drawn;
  const sums = atWindow === atDoor ? `Both walls add up to ${atWindow}` : `The window wall adds up to ${atWindow} and the door wall to ${atDoor}`;
  const said = !wallsAgree ? `The room is drawn ${drawn} wide. The tape says ${tape} across. ${sums}.`
    : tape === drawn ? `The walls add up: ${drawn} across.` : `The tape says ${tape} across, but both walls add up to ${atWindow}, so the room is drawn ${drawn} wide.`;
  return { windowSum, doorSum, agrees: wallsAgree && tape === drawn, said, corner, widthOff: r.width - r.measuredWidth, depthOff: r.depth - r.measuredDepth };
}

export interface Box { x: number; z: number; w: number; d: number; rot: number }
export function corners(o: Box, grow = 0): P2[] {
  const t = rad(o.rot), c = Math.cos(t), s = Math.sin(t), hw = o.w / 2 + grow, hd = o.d / 2 + grow;
  return ([[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]] as P2[]).map(([lx, lz]) => [o.x + lx * c + lz * s, o.z - lx * s + lz * c]);
}
export function local(o: Box, lx: number, lz: number): P2 {
  const t = rad(o.rot), c = Math.cos(t), s = Math.sin(t);
  return [o.x + lx * c + lz * s, o.z - lx * s + lz * c];
}
export interface Rect { x0: number; x1: number; z0: number; z1: number }
export function bounds(pts: P2[]): Rect {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  return { x0, x1, z0, z1 };
}
export const aabb = (o: Box) => bounds(corners(o));

export function overlap(a: P2[], b: P2[], eps = 0.05): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const [x1, z1] = poly[i], [x2, z2] = poly[(i + 1) % poly.length];
      const nx = z2 - z1, nz = x1 - x2, len = Math.hypot(nx, nz) || 1;
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [x, z] of a) { const p = (x * nx + z * nz) / len; a0 = Math.min(a0, p); a1 = Math.max(a1, p); }
      for (const [x, z] of b) { const p = (x * nx + z * nz) / len; b0 = Math.min(b0, p); b1 = Math.max(b1, p); }
      if (a1 - b0 <= eps || b1 - a0 <= eps) return false;
    }
  }
  return true;
}
export function inPoly(p: P2, poly: P2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > p[1] !== zj > p[1] && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export const isWall = (o: Obj) => !!o.wall;
export const TABLETOP = new Set(['monitor', 'laptop', 'keyboard', 'deskMat', 'lamp', 'plant', 'box']);
export const SURFACE = new Set(['desk', 'standingDesk', 'nightstand', 'dresser', 'bookshelf', 'bench']);
export const FLAT = new Set(['rug', 'deskMat']);

export function baseY(o: Obj, all: Obj[]): number {
  if (o.wall) return (o.v || 0) - o.h / 2;
  if (!o.on) return 0;
  const p = all.find(q => q.id === o.on);
  return p && p.id !== o.id ? baseY(p, all) + p.h : 0;
}
export function surfaceAt(x: number, z: number, all: Obj[], skip: Set<string>): Obj | null {
  let best: Obj | null = null;
  for (const o of all) {
    if (skip.has(o.id) || o.wall || !SURFACE.has(o.kind)) continue;
    if (inPoly([x, z], corners(o)) && (!best || o.h > best.h)) best = o;
  }
  return best;
}
export function clearUnder(o: Obj): number {
  if (o.kind === 'standingDesk' || o.kind === 'desk') return Math.max(0, o.h - 3);
  if (o.kind === 'bed') return o.props.base === 'legs' ? o.props.legH ?? 7 : 0;
  if (o.kind === 'bench') return Math.max(0, o.h - 4);
  return 0;
}

export function inches(v: number): string {
  const q = Math.round(Math.abs(v) * 4) / 4, whole = Math.floor(q), f = q - whole;
  const frac = f === 0.25 ? '¼' : f === 0.5 ? '½' : f === 0.75 ? '¾' : '';
  return `${v < -0.12 ? '−' : ''}${whole || !frac ? whole : ''}${frac}″`;
}
export function feet(v: number): string {
  const total = Math.round(v), ft = Math.floor(total / 12), inch = total - ft * 12;
  return inch ? `${ft}′ ${inch}″` : `${ft}′`;
}
export const money = (v: number, cents = false) =>
  (v < 0 ? '−$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });

function rounded(pts: P2[], r: number, steps = 5): P2[] {
  if (r <= 0.01) return pts;
  const out: P2[] = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), k = Math.min(r, la / 2, lb / 2);
    const s: P2 = [p[0] + ((a[0] - p[0]) / la) * k, p[1] + ((a[1] - p[1]) / la) * k], e: P2 = [p[0] + ((b[0] - p[0]) / lb) * k, p[1] + ((b[1] - p[1]) / lb) * k];
    for (let j = 0; j <= steps; j++) { const t = j / steps, u = 1 - t; out.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]]); }
  }
  return out;
}
export function matOutline(w: number, d: number, props: Record<string, any> = {}): P2[] {
  const shape = props.shape || 'rect', hw = w / 2, hd = d / 2;
  if (shape === 'round') return Array.from({ length: 56 }, (_, i) => { const a = (i / 56) * Math.PI * 2; return [Math.cos(a) * hw, Math.sin(a) * hd] as P2; });
  if (shape === 'lip') {
    const lw = Math.min(w, props.lipW ?? Math.round(w * 0.55)) / 2, ld = Math.min(d * 0.6, props.lipD ?? 12), z = -hd + ld;
    return rounded([[-lw, -hd], [lw, -hd], [lw, z], [hw, z], [hw, hd], [-hw, hd], [-hw, z], [-lw, z]], props.radius ?? 1.5);
  }
  return rounded([[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]], props.radius ?? (props.clear ? 1.5 : 0.6));
}
export function matOnFloor(o: Obj): P2[] { return matOutline(o.w, o.d, o.props).map(([x, z]) => local(o, x, z)); }
