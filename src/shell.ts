export type View = 'orbit' | 'plan' | 'walk';
export type Tray = 'furnish' | 'try' | 'paint' | 'light';
export type Side = 'list' | 'fit' | 'details' | 'sizes' | 'photos' | 'scan';
export type Pop = 'layouts' | 'share' | 'show' | 'find' | 'keys' | 'more';
export type Open = Tray | Side | Pop | 'sheet' | 'render' | null;

export interface Shell {
  view: View;
  open: Open;
  deep: boolean;
  picked: boolean;
  compare: boolean;
  bare: boolean;
}

export const TRAYS: Tray[] = ['furnish', 'try', 'paint', 'light'];
export const SIDES: Side[] = ['list', 'fit', 'details', 'sizes', 'photos', 'scan'];
export const POPS: Pop[] = ['layouts', 'share', 'show', 'find', 'keys', 'more'];
export const isTray = (o: Open): o is Tray => TRAYS.includes(o as Tray);
export const isSide = (o: Open): o is Side => SIDES.includes(o as Side);
export const isPop = (o: Open): o is Pop => POPS.includes(o as Pop);

const NEEDS_PICK: Open[] = ['try', 'details'];
const NEEDS_WALLS: Open[] = ['paint', 'light'];
const NEEDS_PLAN: Open[] = ['sizes', 'scan'];
const DROPS_PICK: Open[] = ['paint', 'light', 'sizes', 'photos', 'scan', 'render', 'sheet'];
const GOES_DEEP: Open[] = ['furnish', 'try', 'paint', 'light', 'list'];
const TRIES: Open[] = ['try', 'paint'];

export type Act =
  | { do: 'open'; what: Exclude<Open, null> }
  | { do: 'close' }
  | { do: 'deep'; on: boolean }
  | { do: 'view'; to: View }
  | { do: 'pick' }
  | { do: 'letGo' }
  | { do: 'compare'; on: boolean }
  | { do: 'bare' }
  | { do: 'escape' };

export const START: Shell = { view: 'orbit', open: null, deep: false, picked: false, compare: false, bare: false };
export const atHome = (s: Shell) => !s.open && !s.picked && !s.compare && !s.bare && s.view !== 'walk';
export const looking = (s: Shell) => !s.open && !s.compare && !s.bare && s.view !== 'walk';
export const tries = (s: Shell) => TRIES.includes(s.open);
export const pickable = (s: Shell) => !s.compare && s.open !== 'paint' && s.open !== 'light' && s.open !== 'render' && s.open !== 'sheet';
const shut = (s: Shell): Shell => ({ ...s, open: null, deep: false });

function opened(s: Shell, what: Exclude<Open, null>): Shell {
  if (s.open === what) return shut(s);
  if (NEEDS_PICK.includes(what) && !s.picked) return s;
  if (what === 'render' && s.view === 'plan') return s;
  const next: Shell = { ...s, open: what, deep: false, bare: false };
  if (!isPop(what)) next.compare = false;
  if (DROPS_PICK.includes(what)) next.picked = false;
  if (NEEDS_WALLS.includes(what) && s.view === 'plan') next.view = 'orbit';
  if (NEEDS_PLAN.includes(what)) next.view = 'plan';
  return next;
}

function viewed(s: Shell, to: View): Shell {
  if (s.view === to) return s;
  const next: Shell = { ...s, view: to };
  if (to === 'walk') next.picked = false;
  const lost = (to === 'plan' && NEEDS_WALLS.includes(s.open)) || (to !== 'plan' && NEEDS_PLAN.includes(s.open)) || (!next.picked && NEEDS_PICK.includes(s.open)) || s.open === 'render';
  return lost ? shut(next) : next;
}

function escaped(s: Shell): Shell {
  if (s.bare) return { ...s, bare: false };
  if (s.deep) return { ...s, deep: false };
  if (s.open) return shut(s);
  if (s.picked) return { ...s, picked: false };
  if (s.compare) return { ...s, compare: false };
  if (s.view === 'walk') return { ...s, view: 'orbit' };
  return s;
}

export function step(s: Shell, a: Act): Shell {
  switch (a.do) {
    case 'open': return opened(s, a.what);
    case 'close': return s.open ? shut(s) : s;
    case 'deep': return GOES_DEEP.includes(s.open) && s.deep !== a.on ? { ...s, deep: a.on } : s;
    case 'view': return viewed(s, a.to);
    case 'pick': return pickable(s) && !s.picked ? { ...s, picked: true, bare: false, ...(isPop(s.open) ? { open: null, deep: false } : {}) } : s;
    case 'letGo': return s.picked ? (NEEDS_PICK.includes(s.open) ? shut({ ...s, picked: false }) : { ...s, picked: false }) : s;
    case 'compare': return a.on ? { ...shut(s), compare: true, picked: false, bare: false } : s.compare ? { ...s, compare: false } : s;
    case 'bare': return s.bare ? { ...s, bare: false } : { ...shut(s), picked: false, compare: false, bare: true };
    case 'escape': return escaped(s);
  }
}

export interface Key { key: string; mod?: boolean; shift?: boolean; alt?: boolean; typing?: boolean }
export type Edit = 'undo' | 'redo' | 'duplicate' | 'all' | 'remove' | 'measure';
export type Command = { act: Act } | { edit: Edit } | { turn: number } | { nudge: [number, number] };
const ARROWS: Record<string, [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
const VIEW_KEYS: Record<string, View> = { 1: 'orbit', 2: 'plan', 3: 'walk' };

export function command(e: Key, s: Shell): Command | null {
  const k = e.key.toLowerCase();
  if (k === 'escape') return { act: { do: 'escape' } };
  if (e.mod && k === 'k') return { act: { do: 'open', what: 'find' } };
  if (e.typing) return null;
  if (e.mod) {
    if (k === 'z') return { edit: e.shift ? 'redo' : 'undo' };
    if (k === 'y') return { edit: 'redo' };
    if (k === 'b') return { act: { do: 'bare' } };
    if (k === 'd' && s.picked) return { edit: 'duplicate' };
    if (k === 'a' && pickable(s)) return { edit: 'all' };
    return null;
  }
  if (k === '?') return { act: { do: 'open', what: 'keys' } };
  if (VIEW_KEYS[k]) return { act: { do: 'view', to: VIEW_KEYS[k] } };
  if (k === 'm') return { edit: 'measure' };
  if (!s.picked) return null;
  if (k === 'delete' || k === 'backspace') return { edit: 'remove' };
  if (k === 'r') return { turn: e.shift ? -90 : 90 };
  if (k === '[' || k === ']') return { turn: k === '[' ? 15 : -15 };
  if (ARROWS[k]) { const by = e.shift ? 6 : e.alt ? 0.25 : 1; return { nudge: [ARROWS[k][0] * by, ARROWS[k][1] * by] }; }
  return null;
}
