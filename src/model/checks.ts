import { aabb, bounds, clearUnder, corners, feet, FLAT, inches, inPoly, local, openings, overlap, rad, wallPoint } from './geom';
import { LIGHT_STRING, STRANDS, vineTotals } from './vines';
import type { P2, Rect } from './geom';
import type { Obj, RoomSpec, Scenario } from './types';

export type Level = 'ok' | 'tight' | 'warn' | 'fail' | 'info';
export interface Fits { label: string; say: string; value: number }
export interface Check { id: string; formerly?: string; level: Level; title: string; detail: string; ids?: string[]; fits?: Fits[]; above?: number }

const MOVABLE = new Set(['chair', 'walkingPad']);
const DIR_WALL = ['the right wall', 'the left wall', 'the door wall', 'the window wall'];

export function dirOf(o: Obj, lx: number, lz: number): number {
  const t = rad(o.rot), vx = lx * Math.cos(t) + lz * Math.sin(t), vz = -lx * Math.sin(t) + lz * Math.cos(t);
  return Math.abs(vx) > Math.abs(vz) ? (vx > 0 ? 0 : 1) : vz > 0 ? 2 : 3;
}
export function gap(r: Rect, dir: number, obs: { r: Rect; o: Obj }[], room: RoomSpec): { d: number; to: string; id?: string } {
  let best = { d: [room.width - r.x1, r.x0, room.depth - r.z1, r.z0][dir], to: DIR_WALL[dir], id: undefined as string | undefined };
  for (const { r: b, o } of obs) {
    const along = dir < 2 ? b.z1 > r.z0 + 1 && b.z0 < r.z1 - 1 : b.x1 > r.x0 + 1 && b.x0 < r.x1 - 1;
    if (!along) continue;
    const d = dir === 0 ? b.x0 - r.x1 : dir === 1 ? r.x0 - b.x1 : dir === 2 ? b.z0 - r.z1 : r.z0 - b.z1;
    if (d > -1 && d < best.d) best = { d: Math.max(0, d), to: o.name, id: o.id };
  }
  return best;
}
function grade(c: number, good: number, min: number, tol: number): Level {
  if (c >= good + tol) return 'ok';
  if (c >= min + tol) return 'tight';
  if (c > min - tol) return 'warn';
  return 'fail';
}
const pm = (v: number, tol: number) => `${inches(v)} ± ${inches(tol)}`;

const WIDTHS = [36, 30, 26, 22, 18];
function pathWidth(room: RoomSpec, polys: (r: number) => P2[][], from: P2, to: P2[]): number {
  const S = 2, nx = Math.ceil(room.width / S), nz = Math.ceil(room.depth / S);
  for (const w of WIDTHS) {
    const r = w / 2, ps = polys(r), boxes = ps.map(bounds);
    const free = (x: number, z: number) => {
      if (x < r || z < r || x > room.width - r || z > room.depth - r) return false;
      for (let i = 0; i < ps.length; i++) { const b = boxes[i]; if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && inPoly([x, z], ps[i])) return false; }
      return true;
    };
    const cell = (p: P2) => {
      let best: number | null = null, bd = 81;
      for (let i = Math.max(0, Math.floor((p[0] - 8) / S)); i <= Math.min(nx - 1, Math.floor((p[0] + 8) / S)); i++)
        for (let j = Math.max(0, Math.floor((p[1] - 8) / S)); j <= Math.min(nz - 1, Math.floor((p[1] + 8) / S)); j++) {
          const x = (i + 0.5) * S, z = (j + 0.5) * S, d = (x - p[0]) ** 2 + (z - p[1]) ** 2;
          if (d < bd && free(x, z)) { bd = d; best = j * nx + i; }
        }
      return best;
    };
    const start = cell(from), goals = new Set(to.map(cell).filter(v => v != null) as number[]);
    if (start == null || !goals.size) continue;
    const seen = new Uint8Array(nx * nz), q = [start];
    seen[start] = 1;
    let hit = false;
    while (q.length && !hit) {
      const c = q.pop()!, i = c % nx, j = (c - i) / nx;
      if (goals.has(c)) { hit = true; break; }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
        const k = b * nx + a;
        if (seen[k] || !free((a + 0.5) * S, (b + 0.5) * S)) continue;
        seen[k] = 1; q.push(k);
      }
    }
    if (hit) return w;
  }
  return 0;
}

const every = () => true;
export const partOf = (id: string) => (id.startsWith('path-') ? id : id.split('-')[0]);
export function runChecks(room: RoomSpec, sc: Scenario, asked: (part: string) => boolean = every): Check[] {
  const out: Check[] = [], tol = room.tol;
  const floor = sc.objects.filter(o => !o.wall && !o.on);
  const solid = floor.filter(o => !FLAT.has(o.kind));
  const fixed = solid.filter(o => !MOVABLE.has(o.kind));
  const rects = fixed.map(o => ({ r: aabb(o), o }));
  const ops = openings(room), door = ops.find(o => o.id === 'door')!, closet = ops.find(o => o.id === 'closet')!, win = ops.find(o => o.id === 'window')!;

  if (asked('out')) for (const o of floor) {
    const b = aabb(o), over = Math.max(-b.x0, b.x1 - room.width, -b.z0, b.z1 - room.depth);
    if (over > 0.25) out.push({ id: `out-${o.id}`, level: 'fail', title: `${o.name} goes through a wall`, detail: `It sticks out of the room by ${inches(over)}.`, ids: [o.id] });
  }

  if (asked('hit')) for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
    const a = solid[i], b = solid[j];
    const tucks = (x: Obj, y: Obj) => x.h <= clearUnder(y) || (x.kind === 'chair' && (y.kind === 'desk' || y.kind === 'standingDesk'));
    if (tucks(a, b) || tucks(b, a)) continue;
    if (overlap(corners(a), corners(b), 0.3)) out.push({ id: `hit-${a.id}-${b.id}`, level: 'fail', title: `${a.name} and ${b.name} overlap`, detail: 'They take up the same floor.', ids: [a.id, b.id] });
  }

  if (asked('door')) {
    const [hx, hz] = wallPoint(room, 'door', door.u1, 0), R = door.u1 - door.u0, arc: P2[] = [[hx, hz]];
    for (let i = 0; i <= 8; i++) { const a = rad((room.door.openDeg * i) / 8); arc.push([hx + R * Math.cos(a), hz - R * Math.sin(a)]); }
    const hits = solid.filter(o => o.h > 1 && overlap(corners(o), arc, 0.2));
    const near = solid.filter(o => o.h > 1 && !hits.includes(o) && overlap(corners(o, tol), arc, 0.2));
    if (hits.length) out.push({ id: 'door', level: 'fail', title: 'The door can’t open all the way', fits: [{ label: 'The door', say: 'blocked', value: 0 }], detail: `${hits.map(o => o.name).join(' and ')} ${hits.length > 1 ? 'are' : 'is'} inside its ${inches(R)} swing.`, ids: hits.map(o => o.id) });
    else if (near.length) out.push({ id: 'door', level: 'warn', title: 'The door may brush something', fits: [{ label: 'The door', say: 'only just', value: 1 }], detail: `${near.map(o => o.name).join(' and ')} is within ${inches(tol)} of the door’s swing, which is inside the measuring error.`, ids: near.map(o => o.id) });
    else out.push({ id: 'door', level: 'ok', title: 'The door opens fully', fits: [{ label: 'The door', say: 'opens fully', value: 2 }], detail: `Nothing is inside its ${inches(R)} swing.` });
  }

  if (asked('closet')) {
    const x0 = room.width - closet.u1, x1 = room.width - closet.u0, boxes = solid.map(o => ({ r: aabb(o), o }));
    let n = 0, free30 = 0, free24 = 0, least = room.depth;
    const who = new Set<Obj>();
    for (let x = x0 + 1; x < x1; x += 2) {
      let c = room.depth;
      for (const { r, o } of boxes) if (r.x1 > x && r.x0 < x && room.depth - r.z1 < c) { c = room.depth - r.z1; if (c < 30 + tol) who.add(o); }
      n++; if (c >= 30 + tol) free30++; if (c >= 24) free24++;
      least = Math.min(least, c);
    }
    const names = [...who].map(o => o.name).join(' and '), share = Math.round((free24 / n) * 100);
    const level: Level = free30 / n > 0.95 ? 'ok' : free24 / n >= 0.95 ? 'tight' : free24 / n >= 0.6 ? 'warn' : 'fail';
    out.push({ id: 'closet', level, fits: [{ label: 'In front of the closet', say: inches(least), value: least }], title: level === 'ok' ? 'The closet is easy to reach' : level === 'fail' ? 'The closet is blocked' : level === 'warn' ? 'Part of the closet is hard to reach' : 'Tight in front of the closet',
      detail: level === 'ok' ? 'There’s 30″ or more to stand in front of all of it.'
        : level === 'tight' ? `${pm(least, tol)} between ${names} and the closet doors; 30″ is comfortable to stand and reach in.`
        : `You can stand in front of ${share}% of the opening. ${names} ${who.size > 1 ? 'are' : 'is'} ${inches(least)} from the doors across the rest.`, ids: [...who].map(o => o.id) });
  }

  {
    const swell = (r: number) => fixed.map(o => corners(o, r - 0.01));
    const start: P2 = wallPoint(room, 'door', (door.u0 + door.u1) / 2, 14);
    const goals: { name: string; what: string; pts: P2[]; ids: string[] }[] = [{ name: 'the closet', what: 'the closet', pts: [wallPoint(room, 'door', (closet.u0 + closet.u1) / 2, 20)], ids: [] }];
    for (const o of floor) {
      if (o.kind === 'desk' || o.kind === 'standingDesk') goals.push({ name: o.name, what: 'the desk', pts: [local(o, 0, o.d / 2 + 16)], ids: [o.id] });
      if (o.kind === 'bed') goals.push({ name: o.name, what: 'the bed', pts: [local(o, o.w / 2 + 14, 0), local(o, -o.w / 2 - 14, 0), local(o, 0, o.d / 2 + 14)], ids: [o.id] });
    }
    for (const g of goals) {
      const id = `path-${g.ids[0] ?? g.name}`;
      if (!asked(id)) continue;
      const w = pathWidth(room, swell, start, g.pts);
      const level: Level = w >= 30 ? 'ok' : w >= 22 ? 'tight' : w > 0 ? 'warn' : 'fail';
      out.push({ id, ...(g.ids.length ? { formerly: `path-${g.name}` } : {}), level, fits: [{ label: `Door to ${g.what}`, say: w ? `${w}″ clear` : 'no way', value: w }], title: w ? `Door to ${g.name}: a ${w}″ walkway` : `No way from the door to ${g.name}`,
        detail: w >= 30 ? 'Comfortable: 30″ or more the whole way.' : w ? `The narrowest point lets ${w}″ through; 30″ is comfortable, under 22″ you turn sideways.` : 'Even an 18″ gap doesn’t connect them.', ids: g.ids });
    }
  }

  if (asked('seat')) for (const o of floor.filter(z => z.kind === 'desk' || z.kind === 'standingDesk')) {
    const b = aabb(o), dir = dirOf(o, 0, 1), others = rects.filter(z => z.o.id !== o.id), seat = Math.min(28, dir < 2 ? b.z1 - b.z0 : b.x1 - b.x0);
    let g: { d: number; to: string; id?: string } = { d: -1, to: "" };
    for (let s = dir < 2 ? b.z0 : b.x0; s + seat <= (dir < 2 ? b.z1 : b.x1) + 0.01; s += 2) {
      const c = gap(dir < 2 ? { ...b, z0: s, z1: s + seat } : { ...b, x0: s, x1: s + seat }, dir, others, room);
      if (c.d > g.d) g = c;
    }
    const level = grade(g.d, 36, 26, tol);
    out.push({ id: `seat-${o.id}`, level, fits: [{ label: 'Behind the desk', say: inches(g.d), value: g.d }], title: level === 'ok' ? `Room to work at ${o.name}` : level === 'fail' ? `No room to sit at ${o.name}` : `Snug behind ${o.name}`,
      detail: `${pm(g.d, tol)} from its front edge to ${g.to} at its roomiest seat. A chair needs about 36″ to roll back; 26″ is the least you can sit in.`, ids: [o.id, ...(g.id ? [g.id] : [])] });
    const pad = floor.find(z => z.kind === 'walkingPad');
    if (pad && o.kind === 'standingDesk') {
      const chair = floor.find(z => z.kind === 'chair');
      if (chair && overlap(corners(pad), corners(chair), 0.5)) out.push({ id: `pad-${o.id}`, level: 'info', title: 'The chair sits on the walking pad', detail: 'One has to move for the other: a 63″ desk has room for both side by side.', ids: [pad.id, chair.id] });
    }
  }

  if (asked('stand')) for (const o of floor.filter(z => z.kind === 'standingDesk')) {
    const stand = +o.props.stand || o.h, tallest = Math.max(0, ...sc.objects.filter(z => z.on === o.id).map(z => z.h)), top = stand + tallest;
    const back = dirOf(o, 0, -1), b = aabb(o), wall = (['right', 'left', 'door', 'window'] as const)[back];
    const dist = [room.width - b.x1, b.x0, room.depth - b.z1, b.z0][back];
    if (dist > 8) continue;
    const span: [number, number] = wall === 'window' ? [b.x0, b.x1] : wall === 'door' ? [room.width - b.x1, room.width - b.x0] : wall === 'left' ? [room.depth - b.z1, room.depth - b.z0] : [b.z0, b.z1];
    const above = sc.objects.filter(z => z.wall === wall && z.u! + z.w / 2 > span[0] && z.u! - z.w / 2 < span[1] && z.v! + z.h / 2 > stand);
    const hit = above.filter(z => z.v! - z.h / 2 < top + 1);
    if (hit.length) out.push({ id: `stand-${o.id}`, level: 'warn', above: top + 2, fits: [{ label: 'Desk raised', say: 'reaches the wall art', value: 0 }], title: `Standing, ${o.name} reaches what’s on the wall`,
      detail: `At ${inches(stand)} with the tallest thing on it, the top is at ${inches(top)}; ${hit.map(z => z.name).join(', ')} start${hit.length > 1 ? '' : 's'} at ${inches(Math.min(...hit.map(z => z.v! - z.h / 2)))}. Hang them above ${inches(top + 2)}.`, ids: [o.id, ...hit.map(z => z.id)] });
    else if (above.length) out.push({ id: `stand-${o.id}`, level: 'ok', fits: [{ label: 'Desk raised', say: 'clears the wall', value: 1 }], title: `${o.name} clears the wall above at standing height`, detail: `Its top reaches ${inches(top)} standing.`, ids: [o.id] });
  }

  if (asked('bed')) for (const o of floor.filter(z => z.kind === 'bed')) {
    const b = aabb(o), others = rects.filter(z => z.o.id !== o.id && z.o.kind !== 'nightstand');
    const L = gap(b, dirOf(o, -1, 0), others, room), R = gap(b, dirOf(o, 1, 0), others, room), F = gap(b, dirOf(o, 0, 1), others, room);
    const best = Math.max(L.d, R.d), level = grade(best, 24, 16, tol);
    const side = (g: typeof L) => (g.d < 1.5 ? `against ${g.to}` : `${inches(g.d)} to ${g.to}`);
    out.push({ id: `bed-${o.id}`, level, fits: [{ label: 'Beside the bed', say: inches(best), value: best }, { label: 'Foot of the bed', say: inches(F.d), value: F.d }], title: level === 'ok' ? `${o.name} is easy to get into` : level === 'fail' ? `${o.name} has no side to get in from` : `${o.name} is snug to get into`,
      detail: `One side ${side(L)}, the other ${side(R)}, the foot ${side(F)}. Making it wants 24″ on one side.`, ids: [o.id] });
  }

  if (asked('win')) {
    const hid = solid.filter(o => { const b = aabb(o); return b.z0 < 8 && b.x1 > win.u0 + 1 && b.x0 < win.u1 - 1 && o.h > win.v0 + 0.5; });
    for (const o of hid) {
      const b = aabb(o), share = (Math.min(b.x1, win.u1) - Math.max(b.x0, win.u0)) / (win.u1 - win.u0);
      out.push({ id: `win-${o.id}`, level: 'info', title: `${o.name} covers part of the window`, detail: `It stands ${inches(o.h - win.v0)} above the glass’s lower edge across ${Math.round(share * 100)}% of the window.`, ids: [o.id] });
    }
  }

  if (asked('glare')) for (const m of sc.objects.filter(o => o.kind === 'monitor')) {
    if (m.x < win.u0 - 12 || m.x > win.u1 + 12) continue;
    const f = dirOf(m, 0, 1);
    if (f === 2 && m.z < 60) out.push({ id: `glare-${m.id}`, level: 'info', title: 'The window is behind the screen', detail: 'By day you look into the light: lower a shade, or turn the desk so the window is to your side.', ids: [m.id] });
    if (f === 3) out.push({ id: `glare-${m.id}`, level: 'info', title: 'The screen faces the window', detail: 'Daylight will reflect in it. A window to the side of the desk avoids both glare and backlight.', ids: [m.id] });
  }

  if (asked('fan')) {
    const H = room.wallHeight + room.crown, blades = H - room.fan.drop, lights = blades - 8, reach = room.fan.hub + room.fan.blade;
    const cx = room.width / 2, cz = room.depth / 2;
    const pad = floor.find(o => o.kind === 'walkingPad' && Math.hypot(o.x - cx, o.z - cz) < reach + Math.max(o.w, o.d) / 2);
    const lift = pad ? pad.h : 0, head = room.person + lift;
    const nearLights = pad ? Math.hypot(pad.x - cx, pad.z - cz) < Math.max(pad.w, pad.d) / 2 + 4 : true;
    const gap = (nearLights ? lights : blades) - head;
    const level: Level = gap >= 8 ? 'ok' : gap >= 3 ? 'tight' : 'fail';
    out.push({ id: 'fan', level, fits: [{ label: 'Fan above your head', say: inches(gap), value: gap }], title: level === 'ok' ? 'The fan clears your head' : level === 'fail' ? 'You’d hit the fan' : 'The fan is close overhead',
      detail: `The blades are ${inches(blades)} off the floor and the light kit about ${inches(lights)}. At ${inches(room.person)} tall${pad ? `, on the walking pad (${inches(lift)})` : ''}, that leaves ${inches(gap)} under the ${nearLights ? 'lights' : 'blades'}.`, ids: pad ? [pad.id] : [] });
  }

  if (asked('vines')) {
    const v = vineTotals(sc);
    if (v.pieces) {
      const short = v.strands > STRANDS, dim = v.lit > LIGHT_STRING + 6;
      out.push({ id: 'vines', level: short || dim ? 'warn' : 'info', title: short ? `The vines need ${v.strands} strands and you have ${STRANDS}` : `The vines use ${v.strands} of your ${STRANDS} strands`,
        detail: `${feet(v.inches)} of ivy. ${v.lit ? `The lights are on ${feet(v.lit)} of it${dim ? ', but the string is only 32′ 10″ long' : ' (the string is 32′ 10″)'}.` : 'The light string is off.'}`, ids: sc.objects.filter(o => o.kind === 'vines').map(o => o.id) });
    }
  }

  const order: Level[] = ['fail', 'warn', 'tight', 'info', 'ok'];
  return out.sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level));
}

const known = new WeakMap<Scenario, { room: RoomSpec; checks: Check[] }>();
export function checksOf(room: RoomSpec, sc: Scenario): Check[] {
  let had = known.get(sc);
  if (had?.room !== room) known.set(sc, had = { room, checks: runChecks(room, sc) });
  return had.checks;
}

const wrong = (c: Check) => c.level === 'fail' || c.level === 'warn', isLeft = (c: Check, leave: string[]) => leave.includes(c.id) || (!!c.formerly && leave.includes(c.formerly));
export const toFix = (checks: Check[], leave: string[] = []) => checks.filter(c => wrong(c) && !isLeft(c, leave));
export const leftAsIs = (checks: Check[], leave: string[] = []) => checks.filter(c => wrong(c) && isLeft(c, leave));
export const broughtBack = (c: Check, checks: Check[], leave: string[] = []) => [...new Set([...leave.filter(id => id !== c.formerly), ...(c.formerly && leave.includes(c.formerly) ? checks.filter(x => wrong(x) && x.formerly === c.formerly).map(x => x.id) : [])])].filter(id => id !== c.id);

export interface Change { label: string; from: string; to: string; better: boolean | null }
export function changes(a: Check[], b: Check[]): Change[] {
  const fits = (list: Check[]) => new Map(list.flatMap(c => c.fits || []).map(f => [f.label, f] as const)), was = fits(a), now = fits(b);
  return [...now].flatMap(([label, n]) => { const w = was.get(label); return w && w.say !== n.say ? [{ label, from: w.say, to: n.say, better: n.value > w.value, by: Math.abs(n.value - w.value) }] : []; })
    .sort((x, y) => y.by - x.by).map(({ by, ...c }) => c);
}
