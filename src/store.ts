import { create } from 'zustand';
import { produce } from 'immer';
import { HOME } from './home';
import { keepInBrowser, readDesign, writeDesign } from './io';
import { isCableItem } from './model/cables';
import { DL7400_SIZE, kindForName, lookFor, plainEntry, sizeFromTitle } from './model/catalog';
import { ceilingH, clamp, norm360, rad, uid, wallFrame } from './model/geom';
import { asOption, isFinal, OWN, slotOf } from './model/plan';
import type { Design, Draft, Obj, Plan, SavedView, Scenario, Spec, WallId } from './model/types';
import { saver } from './save';
import { pickable, step, tries } from './shell';
import type { Act, Open, Shell, View as Mode } from './shell';

export type { Mode };
export type Undo = 'step' | 'none' | { join: string };
export interface View {
  mode: Mode; fov: number;
  walk: { x: number; y: number | null; z: number; yaw: number; pitch: number };
  photo: string | null;
  compare: string | null;
  measure: boolean;
}

export interface Overlay { name: string; object: any; x: number; z: number; rot: number; scale: number; opacity: number; size: [number, number, number] }

export type Tone = 'good' | 'bad' | 'info';
export type Target = 'all' | WallId | 'ceiling' | 'trim';
export interface Notice { text: string; tone: Tone; action?: { label: string; run: () => void } }

const BEDDING_KEYS = ['sheet', 'duvet', 'pillow', 'pillows', 'throw'];
const DESK_KEEP_KEYS = ['cables'];
const isDeskKind = (kind: Obj['kind']) => kind === 'standingDesk' || kind === 'desk';
export const specKey = (item: string, opt: string) => (opt === OWN ? `${item}:own` : opt);

interface State {
  loaded: boolean;
  design: Design;
  past: Design[]; future: Design[];
  selection: string[];
  hover: string | null;
  dragging: boolean;
  guides: { axis: 'x' | 'z'; at: number }[];
  view: View;
  open: Open; deep: boolean; bare: boolean;
  trial: Design | null; before: boolean; brief: boolean;
  line: string | null;
  target: Target;
  spot: string[];
  remote: Plan | null;
  overlay: Overlay | null;
  notice: Notice | null;
  unsaved: boolean;
  renaming: string | null;

  load(): Promise<void>;
  edit(recipe: (d: Design) => void, undo?: Undo): void;
  editScene(recipe: (s: Scenario, d: Design) => void, undo?: Undo): void;
  checkpoint(): void; settle(): void;
  undo(): void; redo(): void;
  select(ids: string[], add?: boolean): void;
  setView(v: Partial<View>): void;
  goTo(v: SavedView): void;
  act(a: Act): void;
  keepTrial(): void;
  say(text: string, tone?: Tone, action?: Notice['action']): void;

  addObject(o: Omit<Obj, 'id'>): string;
  patchObj(id: string, patch: Partial<Obj>, props?: Record<string, any>, undo?: Undo): void;
  removeSelected(): void; duplicateSelected(): void;
  rotateSelected(deg: number): void; nudge(dx: number, dz: number): void;

  addScenario(from?: string, empty?: boolean): void; removeScenario(id: string): () => void;

  takePlan(plan: Plan): void;
  tryOption(item: string, opt: string): void;
  swap(id: string, spec: Spec, name: string): void;
  placeItem(item: string): void;
  addDraft(item: string, draft: Omit<Draft, 'id'>, spec: Spec | null): void;
  removeDraft(item: string, id: string): void;
  setPrice(item: string, price: number | null): void;
  setGot(item: string, got: 'buy' | 'bought' | 'have'): void;
  setSpec(key: string, patch: { w?: number; d?: number; h?: number }): void;
  setWay(item: string, opt: string, prop: string, way: { name: string; hex: string }): void;
  arrangeVines(pieces: Omit<Obj, 'id'>[]): void;
}

export const activeOf = (d: Design) => d.scenarios.find(s => s.id === d.activeId) || d.scenarios[0];
export const useScene = () => useStore(s => activeOf(s.design));

export function withChildren(ids: string[], objects: Obj[]): Set<string> {
  const set = new Set(ids);
  let grew = true;
  while (grew) { grew = false; for (const o of objects) if (o.on && set.has(o.on) && !set.has(o.id)) { set.add(o.id); grew = true; } }
  return set;
}

function applySpec(o: Obj, spec: Spec, opt: string) {
  const oldD = o.d;
  const keepKeys = o.kind === 'bed' && spec.kind === 'bed' ? BEDDING_KEYS : isDeskKind(o.kind) && isDeskKind(spec.kind) ? DESK_KEEP_KEYS : [];
  const keep = Object.fromEntries(keepKeys.filter(k => k in o.props).map(k => [k, o.props[k]]));
  o.kind = spec.kind; o.w = spec.w; o.d = spec.d; o.h = spec.h;
  o.props = { ...(spec.props || {}), ...keep };
  o.opt = opt;
  if (!o.wall && !o.on) { const t = rad(o.rot), shift = (spec.d - oldD) / 2; o.x += Math.sin(t) * shift; o.z += Math.cos(t) * shift; }
}

export const choose = (item: string, opt: string) => (d: Design) => {
  const s = activeOf(d), spec = d.specs[specKey(item, opt)];
  s.choices[item] = opt;
  if (!spec) return;
  if (!spec.target) { for (const o of s.objects) if (o.slot === item) applySpec(o, spec, opt); return; }
  for (const o of s.objects) {
    if (o.kind !== spec.target) continue;
    if (spec.props && spec.props.mattress != null && o.kind === 'bed') o.h += spec.props.mattress - (o.props.mattress ?? 10);
    Object.assign(o.props, spec.props);
  }
};
export const swapFor = (id: string, spec: Spec, name: string) => (d: Design) => {
  const o = activeOf(d).objects.find(z => z.id === id);
  if (!o) return;
  applySpec(o, spec, '');
  delete o.opt; delete o.slot;
  o.name = name;
};

function guessSpec(itemName: string, title: string, url = ''): Spec | null {
  if (/mattress/i.test(itemName)) {
    const m = title.match(/(\d{1,2})(?:\s(\d)\/(\d))?\s?(?:"|”|″|''|-?inch|in\b)/i), thick = m ? +m[1] + (m[2] ? +m[2] / +m[3] : 0) : 10;
    return { kind: 'bed', target: 'bed', w: 0, d: 0, h: 0, dims: m ? 'listed' : 'estimate', props: { mattress: Math.max(4, Math.min(16, thick)) } };
  }
  const kind = kindForName(itemName);
  if (!kind) return null;
  const base = plainEntry(kind);
  const size = sizeFromTitle(title);
  const look = kind === 'box' ? lookFor(title, url) : {};
  const known = look.model === 'dl7400' ? DL7400_SIZE : null;
  const props = { ...(base.props || {}), ...look };
  return { kind, w: size ? size.w : (known?.w ?? base.w), d: size ? size.d : (known?.d ?? base.d), h: known?.h ?? base.h, props, dims: size || known ? 'listed' : 'estimate' };
}

let co = { key: '', at: 0 };
const persist = saver({
  wait: (ms, run) => setTimeout(run, ms),
  cancel: timer => clearTimeout(timer as ReturnType<typeof setTimeout>),
  keepInBrowser,
  put: writeDesign,
  unsaved: () => useStore.getState().unsaved,
  setUnsaved: on => useStore.setState({ unsaved: on }),
  warnNotSaved: () => useStore.getState().say('Couldn’t save the design file. Your changes are kept in this browser.', 'bad'),
});

export const saveNow = () => persist(useStore.getState().design);
export const shellOf = (s: { view: View; open: Open; deep: boolean; bare: boolean; selection: string[] }): Shell => ({ view: s.view.mode, open: s.open, deep: s.deep, picked: s.selection.length > 0, compare: !!s.view.compare, bare: s.bare });
export const useShell = () => {
  const view = useStore(s => s.view.mode), open = useStore(s => s.open), deep = useStore(s => s.deep), bare = useStore(s => s.bare), picked = useStore(s => s.selection.length > 0), compare = useStore(s => !!s.view.compare);
  return { view, open, deep, bare, picked, compare } as Shell;
};
const kept = (ids: string[], d: Design) => { const have = new Set(activeOf(d).objects.map(o => o.id)); return ids.filter(i => have.has(i)); };

export const useStore = create<State>((set, get) => ({
  loaded: false,
  design: HOME.seed(),
  past: [], future: [],
  selection: [], hover: null, dragging: false, guides: [],
  view: { mode: 'orbit', fov: 60, walk: { x: 20, y: null, z: 124, yaw: 0.5, pitch: -0.15 }, photo: null, compare: null, measure: true },
  open: null, deep: false, bare: false, trial: null, before: false, brief: false, line: null, target: 'all', spot: [],
  remote: null, notice: null, overlay: null, unsaved: false, renaming: null,

  async load() {
    const design = await readDesign() as Design | null;
    if (design && Array.isArray(design.scenarios) && design.scenarios.length) {
      const old = (design.version || 1) < HOME.version;
      set({ design: HOME.migrate(design), loaded: true });
      if (old) persist(get().design);
    } else { set({ loaded: true }); persist(get().design); }
  },

  edit(recipe, undo = 'step') {
    const s = get(), next = produce(s.design, recipe);
    if (next === s.design) return;
    if (s.trial) { set({ design: next }); return; }
    let step = undo === 'step';
    if (typeof undo === 'object') {
      const now = Date.now();
      step = !(co.key === undo.join && now - co.at < 900);
      co = { key: undo.join, at: now };
    } else if (step) co = { key: '', at: 0 };
    set(step ? { design: next, past: [...s.past.slice(-100), s.design], future: [] } : { design: next });
    persist(next);
  },
  editScene(recipe, undo = 'step') { get().edit(d => recipe(activeOf(d), d), undo); },
  checkpoint() { const s = get(); if (!s.trial) set({ past: [...s.past.slice(-100), s.design], future: [] }); },
  settle() { const s = get(); if (!s.trial && s.past[s.past.length - 1] === s.design) set({ past: s.past.slice(0, -1) }); },
  undo() { const s = get(); if (s.trial) { set({ design: s.trial, selection: kept(s.selection, s.trial) }); return; } if (!s.past.length) return; const prev = s.past[s.past.length - 1]; set({ design: prev, past: s.past.slice(0, -1), future: [s.design, ...s.future], selection: kept(s.selection, prev) }); persist(prev); },
  redo() { const s = get(); if (s.trial || !s.future.length) return; const next = s.future[0]; set({ design: next, past: [...s.past, s.design], future: s.future.slice(1), selection: kept(s.selection, next) }); persist(next); },

  act(a) {
    const s = get(), before = shellOf(s), after = step(before, a);
    if (after === before) return;
    let design = s.design, trial = s.trial;
    if (trial && after.open !== before.open) { design = trial; trial = null; }
    if (tries(after) && after.open !== before.open) trial = design;
    const view = after.view === s.view.mode && after.compare === !!s.view.compare ? s.view
      : { ...s.view, mode: after.view, compare: after.compare ? s.view.compare : null, photo: after.view === 'walk' ? s.view.photo : null, ...(after.view === 'walk' && s.view.mode !== 'walk' ? { walk: { ...s.view.walk, y: null } } : {}) };
    set({ design, trial, before: false, view, open: after.open, deep: after.deep, bare: after.bare, selection: after.picked ? kept(s.selection, design) : [], ...(after.open !== 'fit' ? { spot: [] } : {}), ...(after.open !== 'list' || !after.deep ? { line: null } : {}) });
  },
  keepTrial() {
    const s = get(), base = s.trial;
    if (base && base !== s.design) { set({ trial: null, past: [...s.past.slice(-100), base], future: [] }); persist(s.design); }
    get().act({ do: 'close' });
  },
  select(ids, add) {
    const s = get();
    if (ids.length && !pickable(shellOf(s))) return;
    const next = add ? (ids.every(i => s.selection.includes(i)) ? s.selection.filter(i => !ids.includes(i)) : [...new Set([...s.selection, ...ids])]) : ids;
    if (!next.length) { get().act({ do: 'letGo' }); return; }
    if (s.open === 'try' && s.trial && next.join() !== s.selection.join()) set({ design: s.trial });
    if (!s.selection.length) get().act({ do: 'pick' });
    set({ selection: next });
  },
  setView(v) {
    if (v.mode) get().act({ do: 'view', to: v.mode });
    if (v.compare !== undefined) { if (v.compare) set(s => ({ view: { ...s.view, compare: v.compare! } })); get().act({ do: 'compare', on: !!v.compare }); }
    set(s => ({ view: { ...s.view, ...v } }));
  },
  goTo(v) {
    const dx = v.look[0] - v.pos[0], dy = v.look[1] - v.pos[1], dz = v.look[2] - v.pos[2];
    get().act({ do: 'view', to: 'walk' });
    set(s => ({ view: { ...s.view, mode: 'walk', fov: v.fov, photo: v.photo || null, walk: { x: v.pos[0], y: v.pos[1], z: v.pos[2], yaw: Math.atan2(dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) } } }));
  },
  say(text, tone = 'info', action) { const n: Notice = { text, tone, action }; set({ notice: n }); setTimeout(() => { if (get().notice === n) set({ notice: null }); }, tone === 'bad' || action ? 9000 : 5000); },

  addObject(o) {
    const id = uid();
    get().editScene(s => { s.objects.push({ ...o, id } as Obj); });
    get().select([id]);
    return id;
  },
  patchObj(id, patch, props, undo = 'step') {
    get().editScene((s, d) => {
      const o = s.objects.find(z => z.id === id);
      if (!o) return;
      const sized = patch.w != null || patch.d != null || patch.h != null;
      if (sized && patch.d != null && !o.wall && !o.on) { const t = rad(o.rot), shift = (patch.d - o.d) / 2; o.x += Math.sin(t) * shift; o.z += Math.cos(t) * shift; }
      Object.assign(o, patch);
      if (props) Object.assign(o.props, props);
      if (o.slot && o.opt && (sized || props)) {
        const key = specKey(o.slot, o.opt), spec = d.specs[key];
        if (spec && s.objects.filter(z => z.slot === o.slot).length === 1) {
          if (sized) { spec.w = o.w; spec.d = o.d; spec.h = o.h; spec.dims = 'yours'; }
          if (props) spec.props = { ...(spec.props || {}), ...Object.fromEntries(Object.entries(props).filter(([k]) => (o.kind !== 'bed' || !BEDDING_KEYS.includes(k)) && (!isDeskKind(o.kind) || !DESK_KEEP_KEYS.includes(k)))) };
        }
        const bedding = HOME.bedding && s.choices[HOME.bedding] ? d.specs[s.choices[HOME.bedding]] : null;
        if (o.kind === 'bed' && props && bedding) for (const k of BEDDING_KEYS) if (k in props) bedding.props = { ...(bedding.props || {}), [k]: props[k] };
      }
    }, undo);
  },
  removeSelected() {
    const ids = get().selection;
    if (!ids.length) return;
    get().editScene(s => { const gone = withChildren(ids, s.objects); s.objects = s.objects.filter(o => !gone.has(o.id)); });
    get().select([]);
  },
  duplicateSelected() {
    const ids = get().selection, made: string[] = [];
    if (!ids.length) return;
    get().editScene(s => {
      const all = withChildren(ids, s.objects), map = new Map<string, string>();
      for (const id of all) map.set(id, uid());
      for (const o of s.objects.filter(z => all.has(z.id))) {
        const c: Obj = JSON.parse(JSON.stringify(o));
        c.id = map.get(o.id)!;
        if (c.on) c.on = map.get(c.on) || c.on;
        if (c.wall) c.u = (c.u || 0) + c.w + 2; else { c.x += 10; c.z += 10; }
        delete c.slot; delete c.opt;
        s.objects.push(c);
        if (ids.includes(o.id)) made.push(c.id);
      }
    });
    get().select(made);
  },
  rotateSelected(deg) {
    const ids = get().selection;
    get().editScene(s => {
      const set = withChildren(ids, s.objects), objs = s.objects.filter(o => set.has(o.id) && !o.wall);
      if (!objs.length) return;
      const roots = objs.filter(o => ids.includes(o.id));
      const cx = roots.reduce((a, o) => a + o.x, 0) / roots.length, cz = roots.reduce((a, o) => a + o.z, 0) / roots.length;
      const t = rad(deg), c = Math.cos(t), sn = Math.sin(t);
      for (const o of objs) {
        const lx = o.x - cx, lz = o.z - cz;
        o.x = cx + lx * c + lz * sn; o.z = cz - lx * sn + lz * c; o.rot = norm360(o.rot + deg);
      }
    });
  },
  nudge(dx, dz) {
    const ids = get().selection;
    get().editScene((s, d) => {
      const set = withChildren(ids, s.objects);
      for (const o of s.objects) {
        if (!set.has(o.id)) continue;
        if (o.wall) { if (ids.includes(o.id)) { const f = wallFrame(d.room, o.wall); o.u = clamp((o.u || 0) + dx, o.w / 2, f.len - o.w / 2); o.v = clamp((o.v || 0) - dz, o.h / 2, ceilingH(d.room) - o.h / 2); } }
        else { o.x += dx; o.z += dz; }
      }
    });
  },

  addScenario(from, empty) {
    const id = uid('s');
    get().edit(d => {
      const src = d.scenarios.find(s => s.id === (from || d.activeId)) || d.scenarios[0];
      const copy: Scenario = JSON.parse(JSON.stringify(src));
      const map = new Map<string, string>();
      for (const o of copy.objects) { const n = uid(); map.set(o.id, n); o.id = n; }
      for (const o of copy.objects) if (o.on) o.on = map.get(o.on);
      copy.id = id; copy.reference = false;
      if (empty) { copy.objects = []; copy.choices = {}; }
      delete copy.leave;
      copy.name = empty ? 'Empty room' : `Copy of ${src.name.replace(/^Copy of /, '')}`;
      d.scenarios.push(copy); d.activeId = id;
    });
    get().select([]);
    if (get().open === 'layouts') set({ renaming: id });
    else get().say(`This is “${activeOf(get().design).name}”. Your other layouts stay as they are.`, 'good');
  },
  removeScenario(id) {
    const before = get().design, at = before.scenarios.findIndex(s => s.id === id), gone = before.scenarios[at];
    get().edit(d => {
      if (d.scenarios.length < 2) return;
      d.scenarios = d.scenarios.filter(s => s.id !== id);
      if (d.activeId === id) d.activeId = d.scenarios[d.scenarios.length - 1].id;
    });
    get().select([]); if (get().view.compare === id) get().act({ do: 'compare', on: false });
    const after = get().design;
    if (after === before) return () => {};
    return () => {
      if (get().design === after) { get().undo(); return; }
      get().edit(d => {
        if (!gone || d.scenarios.some(s => s.id === id)) return;
        d.scenarios.splice(Math.min(at, d.scenarios.length), 0, gone);
        d.activeId = id;
      });
    };
  },

  takePlan(plan) {
    set({ remote: plan });
    const d = get().design, missing: [string, Spec][] = [];
    for (const it of plan.items) {
      if (HOME.noShape.has(it.id) || it.id === HOME.bedding || isCableItem(it)) continue;
      const dresses = /mattress/i.test(it.name);
      for (const o of it.options || []) if (!d.specs[o.id] || (dresses && !d.specs[o.id].target)) { const s = guessSpec(it.name, o.title || '', o.url || ''); if (s) missing.push([o.id, s]); }
    }
    if (missing.length) get().edit(x => { for (const [k, s] of missing) x.specs[k] = s; }, 'none');
  },

  tryOption(item, opt) {
    const it = get().remote?.items.find(z => z.id === item);
    if (it && isFinal(it)) { get().say(`${it.name} is bought, so it stays as it is.`); return; }
    get().edit(choose(item, opt));
  },
  placeItem(item) {
    const s = get(), sc = activeOf(s.design), it = s.remote?.items.find(z => z.id === item);
    const opt = sc.choices[item] || (it && (it.have ? OWN : it.pick)) || (it && it.options[0] && it.options[0].id) || (s.design.drafts[item] || [])[0]?.id;
    const spec = opt ? s.design.specs[specKey(item, opt)] : it ? guessSpec(it.name, '') : null;
    if (!spec || spec.target) { s.say('Nothing to place for that yet: add an option with its size first.'); return; }
    const r = s.design.room, wall = spec.kind === 'art' || spec.kind === 'wallShelf' || spec.kind === 'mirror';
    s.addObject({ kind: spec.kind, name: it ? it.name : 'Piece', w: spec.w, d: spec.d, h: spec.h, x: r.width / 2, z: r.depth / 2, rot: 0, props: { ...(spec.props || {}) }, slot: item, opt: opt || undefined,
      ...(wall ? { wall: 'left' as WallId, u: r.depth / 2, v: 58 } : {}) });
    if (opt) get().editScene(x => { x.choices[item] = opt; }, 'none');
    get().editScene(x => { const made = x.objects.find(o => o.slot === item && o.opt === opt); if (made) for (const extra of HOME.comesWith(made)) if (!x.objects.some(o => o.props.model === extra.props.model)) x.objects.push(extra); }, 'none');
  },
  swap(id, spec, name) {
    get().edit(swapFor(id, spec, name));
  },
  addDraft(item, draft, spec) {
    const id = uid('d-');
    get().edit(d => {
      const list = (d.drafts[item] = d.drafts[item] || []), now = activeOf(d).objects.find(o => o.id === item && !o.slot);
      if (now) {
        const was = uid('d-'), { title, price, store, url, image } = asOption(now);
        list.push({ id: was, title, price: price ?? null, store, url, image });
        d.specs[was] = { kind: now.kind, w: now.w, d: now.d, h: now.h, props: { ...now.props }, dims: 'yours' };
        now.slot = item; now.opt = was;
      }
      list.push({ ...draft, id });
      if (spec) d.specs[id] = spec;
    });
    get().tryOption(item, id);
  },
  removeDraft(item, id) {
    get().edit(d => {
      d.drafts[item] = (d.drafts[item] || []).filter(z => z.id !== id);
      delete d.specs[id];
      for (const s of d.scenarios) if (s.choices[item] === id) delete s.choices[item];
    });
  },

  setPrice(item, price) {
    get().editScene((s, d) => {
      for (const o of s.objects) if (slotOf(o) === item) {
        const draft = o.opt ? (d.drafts[item] || []).find(z => z.id === o.opt) : null;
        if (draft) draft.price = price; else o.props.price = price;
        if (price != null && !o.props.got) o.props.got = 'buy';
      }
    }, { join: `price-${item}` });
  },
  setGot(item, got) { get().editScene(s => { for (const o of s.objects) if (slotOf(o) === item) o.props.got = got; }); },
  setSpec(key, patch) {
    get().edit(d => {
      const s = d.specs[key];
      if (!s) return;
      const oldD = s.d;
      Object.assign(s, patch); s.dims = 'yours';
      for (const sc of d.scenarios) for (const o of sc.objects) {
        if (!o.slot || !o.opt || specKey(o.slot, o.opt) !== key) continue;
        if (!o.wall && !o.on) { const t = rad(o.rot), shift = (s.d - oldD) / 2; o.x += Math.sin(t) * shift; o.z += Math.cos(t) * shift; }
        o.w = s.w; o.d = s.d; o.h = s.h;
      }
    }, { join: `spec-${key}` });
  },
  arrangeVines(pieces) {
    const ids: string[] = [];
    get().editScene(s => {
      s.objects = s.objects.filter(o => !(o.kind === 'vines' && o.props.arranged));
      for (const p of pieces) { const id = uid(); ids.push(id); s.objects.push({ ...JSON.parse(JSON.stringify(p)), id }); }
    });
    get().select([]);
  },
  setWay(item, opt, prop, way) {
    get().editScene(s => { for (const o of s.objects) if (o.slot === item && o.opt === opt) o.props = { ...o.props, [prop]: way.hex, [`${prop}Name`]: way.name }; }, { join: `way-${item}-${prop}` });
  },
}));
