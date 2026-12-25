import type { Open, Shell, Side } from './shell';

export interface Rect { x: number; y: number; w: number; h: number }
export interface Win { w: number; h: number; top: number; bottom: number }
export interface Words { name: number; fit: number; cost: number; of: number }
export interface Asked { note: boolean; stays: boolean; two: boolean; unsaved: boolean; photo: boolean; photos: boolean; brief: boolean }
export type Part = 'layouts' | 'lens' | 'status' | 'history' | 'share' | 'undo' | 'more' | 'dock' | 'corner' | 'walk' | 'render' | 'plan' | 'picked' | 'tray' | 'side' | 'pop' | 'note' | 'photo' | 'back';
export type Size = 'wide' | 'phone' | 'phone-flat';
export interface Frame { s: number; x: number; y: number }
export interface Placed { size: Size; parts: Partial<Record<Part, Rect>>; clear: Rect; frame: Frame; showOf: boolean; shareWord: boolean }

export const LEAST = { w: 320, h: 480, flatW: 560, flatH: 320 };
export const WIDE = 760;
export const LEAST_POP = 104;
const LEAST_TRAY = 104, TRAY_SHARE = 0.62, STAYS = 200;
const LENS = 200, HISTORY = 82, SHARE = 82, ICON = 44, CORNER = 120, DOCK = 408, SIDE = 388, TRAY = 952, WALK = 624, RENDER = 520, PLAN = { w: 148, row: 38, thin: 52, thinRow: 44 };

const trayWants = (s: Shell, phone: boolean, brief: boolean): number => {
  if (s.open === null) return phone ? 188 : 128;
  if (brief && s.deep && s.open === 'furnish') return phone ? 188 : 168;
  if (s.deep && (s.open === 'furnish' || s.open === 'try')) return phone ? 460 : 320;
  if (s.open === 'furnish') return phone ? 252 : 200;
  if (s.open === 'try') return phone ? 252 : 152;
  if (s.open === 'paint') return s.deep ? 460 : phone ? 232 : 140;
  return s.deep ? (phone ? 460 : 384) : phone ? 232 : 120;
};
const POP_W: Partial<Record<Exclude<Open, null>, number>> = { layouts: 716, share: 348, show: 348, more: 348, find: 600, keys: 660 };
const side = (o: Open): o is Side => o === 'list' || o === 'fit' || o === 'details' || o === 'sizes' || o === 'photos' || o === 'scan';
const tray = (o: Open) => o === 'furnish' || o === 'try' || o === 'paint' || o === 'light';
const pop = (o: Open) => o !== null && POP_W[o] !== undefined;
const hasTray = (s: Shell) => tray(s.open) || (s.compare && !s.open);

const HALF_FOV = (18 * Math.PI) / 180, HALF_ACROSS = (22.1 * Math.PI) / 180;
export function orbitFov(w: number, h: number): number {
  return w / h >= 1.25 ? 36 : Math.min(70, Math.max(36, (2 * Math.atan((Math.tan(HALF_ACROSS) * h) / w) * 180) / Math.PI));
}
export function roomBox(w: number, h: number, view: Shell['view']): { w: number; h: number } {
  if (view === 'plan') { const high = Math.min(0.788 * h, 1.05 * w); return { w: Math.min(0.96 * w, high * 1.1), h: high }; }
  const base = (h * Math.tan(HALF_FOV)) / Math.tan((orbitFov(w, h) * Math.PI) / 360);
  return { w: 0.94 * base, h: 0.79 * base };
}
function frameFor(win: Win, view: Shell['view'], clear: Rect, rest: Rect): Frame {
  const x = clear.x + clear.w / 2 - win.w / 2, middle = clear.y + clear.h / 2;
  if (view === 'walk') return { s: Math.max(0.3, Math.min(1, clear.h / rest.h, clear.w / (0.95 * Math.min(win.h, win.w / 1.25)))), x, y: middle - (rest.y + rest.h / 2) };
  const box = roomBox(win.w, win.h, view), s = Math.max(0.2, Math.min(1, clear.h / box.h, clear.w / box.w));
  return { s, x, y: middle - win.h / 2 + 0.009 * win.h * s };
}

export const TWO_IN_A_ROW = 560;
const twoHigh = (w: number) => (w < TWO_IN_A_ROW ? 112 : 64);
const hasRoomForNote = (ask: Asked, s: Shell, clear: Rect) => ask.note && !(ask.two && (s.compare || (s.open && clear.h < STAYS)));
const rowsOf = (ask: Asked) => (ask.photos ? 4 : 3);
function wide(win: Win, s: Shell, words: Words, ask: Asked): Placed {
  const { w, h } = win, flat = h < 560, m = flat ? 8 : 16, top = win.top + m, low = h - win.bottom - (flat ? 8 : 20), gap = flat ? 8 : 12;
  const parts: Placed['parts'] = {};
  const fitW = 45 + words.fit, costW = 24 + words.cost, base = 4 + fitW + 9 + costW + 4;
  const tries: [number, boolean, boolean][] = [[base + 6 + words.of, true, true], [base, false, true], [base, false, false]];
  const rightOf = (status: number, word: boolean) => m + (word ? SHARE : ICON) + 8 + HISTORY + 8 + status;
  const named = 86 + words.name + (ask.unsaved ? 38 : 0), least = Math.min(named, ask.unsaved ? 190 : 152);
  const roomy = tries.find(([status, , word]) => w / 2 - LENS / 2 - gap >= Math.max(rightOf(status, word), m + least)) || tries[2];
  const [status, showOf, shareWord] = roomy, shareW = shareWord ? SHARE : ICON;
  const right = w - rightOf(status, shareWord), lens = Math.min(w / 2 - LENS / 2, right - gap - LENS);
  parts.share = { x: w - m - shareW, y: top, w: shareW, h: 44 };
  parts.history = { x: parts.share.x - 8 - HISTORY, y: top, w: HISTORY, h: 44 };
  parts.status = { x: right, y: top, w: status, h: 44 };
  parts.lens = { x: lens, y: top, w: LENS, h: 44 };
  parts.layouts = { x: m, y: top, w: Math.min(named, 320, lens - gap - m), h: 44 };
  const under = top + 44 + gap;
  let floor: number;
  if (s.open === 'render') { const rw = Math.min(RENDER, w - 2 * m); parts.render = { x: (w - rw) / 2, y: low - 52, w: rw, h: 52 }; floor = low - 52 - gap; }
  else if (s.view === 'walk') {
    const ww = Math.min(WALK, w - 2 * m);
    parts.walk = { x: (w - ww) / 2, y: low - 52, w: ww, h: 52 };
    floor = low - 52 - gap;
    if ((w + ww) / 2 + gap + CORNER + m <= w) parts.corner = { x: w - m - CORNER, y: low - 44, w: CORNER, h: 44 };
  } else {
    const dh = flat ? 56 : 68;
    parts.dock = { x: (w - DOCK) / 2, y: low - dh, w: DOCK, h: dh };
    parts.corner = { x: w - m - CORNER, y: low - 44, w: CORNER, h: 44 };
    floor = low - dh - gap;
  }
  const rest: Rect = { x: 0, y: under, w, h: floor - under };
  if (hasTray(s)) {
    const tw = Math.min(TRAY, w - 2 * m), th = Math.min(trayWants(s, false, ask.brief), Math.max(LEAST_TRAY, (floor - under) * TRAY_SHARE));
    parts.tray = { x: (w - tw) / 2, y: floor - th, w: tw, h: th };
    floor -= th + gap;
  }
  let edge = w;
  if (side(s.open)) {
    const bottom = w / 2 + DOCK / 2 + gap <= w - m - SIDE && parts.corner ? parts.corner.y - gap : floor;
    parts.side = { x: w - m - SIDE, y: under, w: SIDE, h: bottom - under };
    edge = parts.side.x - gap;
  }
  let x0 = 0;
  const planH = rowsOf(ask) * PLAN.row + 6;
  if (s.view === 'plan' && !s.compare && floor - under >= planH && edge - m - PLAN.w - 8 >= 320) { parts.plan = { x: m, y: under + (floor - under - planH) / 2, w: PLAN.w, h: planH }; x0 = m + PLAN.w + 8; }
  const clear: Rect = { x: x0, y: under, w: edge - x0, h: floor - under };
  let ceiling = floor;
  if (hasRoomForNote(ask, s, clear)) {
    const from = parts.plan ? x0 : m, room = Math.min(edge, w - m) - from, nw = Math.min(ask.two ? 640 : 560, room), nh = ask.two ? twoHigh(nw) : nw < 460 ? 64 : 44;
    parts.note = { x: from + (room - nw) / 2, y: floor - nh, w: nw, h: nh };
    ceiling -= nh + 8;
    if (ask.stays && clear.h >= STAYS) clear.h -= nh + 8;
  }
  if (pop(s.open)) {
    const pw = Math.min(POP_W[s.open!]!, w - 2 * m), x = s.open === 'layouts' ? m : s.open === 'find' || s.open === 'keys' ? (w - pw) / 2 : w - m - pw;
    parts.pop = { x, y: under, w: pw, h: ceiling - under };
    delete parts.plan;
  }
  if (ask.photo && !s.open && !s.compare) {
    const ph = Math.min(ceiling - under, w * 0.3 * 0.75, 300);
    if (ph >= 90) parts.photo = { x: w - m - ph / 0.75, y: ceiling - ph, w: ph / 0.75, h: ph };
  }
  return { size: 'wide', parts, clear, frame: frameFor(win, s.view, clear, rest), showOf, shareWord };
}

function phone(win: Win, s: Shell, words: Words, ask: Asked): Placed {
  const { w, h } = win, flat = w >= LEAST.flatW, m = 8, gap = 8, top = win.top + m, low = h - win.bottom - m, inner = w - 2 * m;
  const parts: Placed['parts'] = {};
  const fitW = 57 + words.fit, named = 88 + words.name + (ask.unsaved ? 46 : 0);
  parts.status = { x: w - m - fitW, y: top, w: fitW, h: 52 };
  const free = parts.status.x - gap - m - (flat ? LENS + gap : 0);
  parts.layouts = { x: m, y: top, w: Math.min(named, free), h: 52 };
  const lens = (y: number) => ({ x: Math.max((w - LENS) / 2, 0), y, w: LENS, h: 52 });
  if (flat) parts.lens = { ...lens(top), x: Math.min((w - LENS) / 2, parts.status.x - gap - LENS) };
  if (flat && parts.layouts.x + parts.layouts.w + gap > parts.lens!.x) parts.layouts.w = parts.lens!.x - gap - m;
  const under = top + 52 + gap, dh = flat ? 56 : 64;
  let floor = low;
  const across = (part: Part, high: number) => { parts[part] = { x: m, y: floor - high, w: inner, h: high }; floor -= high + gap; };
  if (s.open === 'render') across('render', 60);
  else if (s.view === 'walk') across('walk', 60);
  else if (flat) {
    parts.undo = { x: m, y: floor - dh, w: 52, h: dh };
    parts.more = { x: w - m - 52, y: floor - dh, w: 52, h: dh };
    parts.dock = { x: m + 60, y: floor - dh, w: inner - 120, h: dh };
    floor -= dh + gap;
  } else across('dock', dh);
  const bottom = floor;
  if (!flat && !s.open && !s.compare && !s.picked) {
    parts.lens = lens(floor - 52);
    if (s.view !== 'walk') { parts.undo = { x: m, y: floor - 52, w: 52, h: 52 }; parts.more = { x: w - m - 52, y: floor - 52, w: 52, h: 52 }; }
    floor -= 52 + gap;
  }
  if (s.picked && !s.open) across('picked', 60);
  const room = floor - under;
  const rest: Rect = { x: 0, y: under, w, h: bottom - (flat ? 0 : 60) - under };
  if (hasTray(s)) across('tray', Math.min(trayWants(s, true, ask.brief), Math.max(LEAST_TRAY, room * TRAY_SHARE)));
  if (side(s.open)) across('side', Math.min(h * 0.6, Math.max(LEAST_TRAY, room * TRAY_SHARE)));
  let x0 = 0;
  if (s.view === 'plan' && !s.open && !s.compare) {
    const planH = rowsOf(ask) * PLAN.thinRow + 8;
    if (flat && floor - under >= planH) { parts.plan = { x: m, y: under, w: PLAN.thin, h: planH }; x0 = m + PLAN.thin; }
    else if (!flat && !s.picked) across('plan', 52);
  }
  const clear: Rect = { x: x0, y: under, w: w - x0, h: floor - under };
  let ceiling = floor;
  if (hasRoomForNote(ask, s, clear)) { const nx = Math.max(m, x0 + m), nw = w - m - nx, nh = ask.two ? twoHigh(nw) : 64; parts.note = { x: nx, y: floor - nh, w: nw, h: nh }; ceiling -= nh + gap; if (ask.stays && clear.h >= STAYS) clear.h -= nh + gap; }
  if (pop(s.open)) parts.pop = { x: m, y: under, w: inner, h: ceiling - under };
  if (ask.photo && !s.open && !s.compare) { const ph = Math.min(150, (ceiling - under) * 0.45); if (ph >= 60) parts.photo = { x: w - m - ph / 0.75, y: under, w: ph / 0.75, h: ph }; }
  return { size: flat ? 'phone-flat' : 'phone', parts, clear, frame: frameFor(win, s.view, clear, rest), showOf: false, shareWord: false };
}

export function place(win: Win, s: Shell, words: Words, ask: Asked): Placed {
  if (s.bare || s.open === 'sheet') {
    const all: Rect = { x: 0, y: 0, w: win.w, h: win.h };
    return { size: win.w >= WIDE ? 'wide' : 'phone', parts: s.bare ? { back: { x: win.w - 60, y: win.h - win.bottom - 60, w: 44, h: 44 } } : {}, clear: all, frame: { s: 1, x: 0, y: 0 }, showOf: false, shareWord: false };
  }
  return win.w >= WIDE ? wide(win, s, words, ask) : phone(win, s, words, ask);
}

export const LEAST_BAR = 234;
export function anchor(at: Rect, bar: { w: number; h: number }, clear: Rect): { x: number; y: number } {
  const x = Math.min(Math.max(at.x + at.w / 2 - bar.w / 2, clear.x + 8), Math.max(clear.x + 8, clear.x + clear.w - bar.w - 8));
  const above = at.y - bar.h - 16, below = at.y + at.h + 16, floor = clear.y + clear.h - bar.h - 4;
  const y = above >= clear.y ? above : below <= floor ? below : clear.y + 4;
  return { x, y: Math.max(clear.y, Math.min(y, floor)) };
}

export interface Point { x: number; y: number }
export function spread(points: Point[], apart: number, clear: Rect): Point[] {
  const half = apart / 2, inside = (p: Point) => ({ x: Math.min(Math.max(p.x, clear.x + half), Math.max(clear.x + half, clear.x + clear.w - half)), y: Math.min(Math.max(p.y, clear.y + half), Math.max(clear.y + half, clear.y + clear.h - half)) });
  const low = clear.h < 3 * apart;
  let at = points.map(inside);
  for (let round = 0; round < 200; round++) {
    let moved = false;
    for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
      const dx = at[j].x - at[i].x, dy = at[j].y - at[i].y, d = Math.hypot(dx, dy);
      if (d >= apart - 0.05) continue;
      const angle = low ? (dx < 0 ? Math.PI : 0) : d < 0.01 ? i + j : Math.atan2(dy, dx), by = ((low ? Math.sqrt(apart * apart - dy * dy) - Math.abs(dx) : apart - d) / 2) + 0.02;
      at[i] = { x: at[i].x - Math.cos(angle) * by, y: at[i].y - Math.sin(angle) * by };
      at[j] = { x: at[j].x + Math.cos(angle) * by, y: at[j].y + Math.sin(angle) * by };
      moved = true;
    }
    if (!moved) break;
    at = at.map(inside);
  }
  return at;
}

const ROUNDS = 60;
export function untangle(tags: Rect[], fixed: Rect[], gap: number): Point[] {
  const at = tags.map(t => ({ ...t }));
  const push = (a: Rect, b: Rect, held: boolean): boolean => {
    const dx = b.x + b.w / 2 - a.x - a.w / 2, dy = b.y + b.h / 2 - a.y - a.h / 2, x = (a.w + b.w) / 2 + gap - Math.abs(dx), y = (a.h + b.h) / 2 + gap - Math.abs(dy);
    if (x <= 0.05 || y <= 0.05) return false;
    const by = held ? 1 : 0.5, side = held ? false : x < y;
    if (side) { const s = (dx < 0 ? -1 : 1) * (x * by + 0.05); a.x -= s; if (!held) b.x += s; }
    else { const s = (dy < 0 ? -1 : 1) * (y * by + 0.05); a.y -= s; if (!held) b.y += s; }
    return true;
  };
  for (let round = 0; round < ROUNDS; round++) {
    let moved = false;
    for (let i = 0; i < at.length; i++) {
      for (let j = i + 1; j < at.length; j++) moved = push(at[i], at[j], false) || moved;
      for (const f of fixed) moved = push(at[i], f, true) || moved;
    }
    if (!moved) break;
  }
  return at.map((r, i) => ({ x: r.x - tags[i].x, y: r.y - tags[i].y }));
}
