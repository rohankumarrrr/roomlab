import { produce } from 'immer';
import { CATALOG, fromEntry, KIND_LABEL } from '../model/catalog';
import { inches, money } from '../model/geom';
import { choiceOf, isFinal, NOW, OWN, slotOf } from '../model/plan';
import type { Design, Kind, Obj, Plan, PlanItem, Scenario, Spec } from '../model/types';
import { activeOf, choose, specKey, swapFor, useStore } from '../store';
import type { Sitter } from '../three/Portraits';
import { verdictOf } from './use';

export interface Option { id: string; title: string; price: number | null; meta: string; on: boolean; sitter: Sitter | null; swatches: string[]; image?: string; url?: string; mine: boolean; guess: boolean; apply: ((d: Design) => void) | null; take(): void }
export interface Theme { id: string; name: string; locked: string | null; options: Option[] }

const PLURAL: Partial<Record<Kind, string>> = { bench: 'Benches', bookshelf: 'Bookshelves', wallShelf: 'Shelves', art: 'Prints', vines: 'Ivy', rug: 'Rugs and mats', box: 'Others' };
export const pluralOf = (k: Kind) => PLURAL[k] || `${KIND_LABEL[k]}s`;
export const sizeOf = (s: { w: number; d: number; h: number; wall?: unknown }) => `${inches(s.w)} × ${inches(s.wall ? s.h : s.d)}`;
const DRESS = ['duvet', 'sheet', 'pillow', 'throw', 'capAlpha', 'capMod', 'capAccent'];
const dressed = (s: Spec | undefined): string[] => (s?.target ? DRESS.map(k => s.props?.[k]).filter((v): v is string => typeof v === 'string') : []);
const sitterOf = (s: Spec | undefined, now?: Obj): Sitter | null => (s && !s.target && s.w ? { kind: s.kind, w: s.w, d: s.d, h: s.h, props: s.props || {} } : now ? { kind: now.kind, w: now.w, d: now.d, h: now.h, props: now.props, wall: now.wall } : null);

export function themeOf(design: Design, sc: Scenario, item: PlanItem): Theme {
  const st = useStore.getState(), choice = sc.reference ? (item.have ? OWN : item.pick || null) : choiceOf(item, sc.choices), drafts = design.drafts[item.id] || [], now = sc.objects.find(o => o.slot === item.id);
  const make = (id: string, title: string, price: number | null, meta: string[], more: Partial<Option> = {}): Option => {
    const spec = design.specs[specKey(item.id, id)], on = choice === id, showing = on ? now : undefined;
    return { id, title, price, meta: [...meta, spec && !spec.target && spec.w ? `${inches(spec.w)} × ${inches(spec.d)}` : ''].filter(Boolean).join(' · '), on, sitter: sitterOf(showing ? { ...spec, kind: showing.kind, w: showing.w, d: showing.d, h: showing.h, props: showing.props, dims: 'yours' } as Spec : spec), swatches: dressed(spec), mine: false, guess: spec?.dims === 'estimate', apply: choose(item.id, id), take: () => st.tryOption(item.id, id), ...more };
  };
  const options = [
    ...(item.have || design.specs[specKey(item.id, OWN)] ? [make(OWN, 'The one you have', 0, ['Costs nothing'])] : []),
    ...item.options.filter(o => !drafts.some(d => d.id === o.id)).map(o => make(o.id, o.title, o.price ?? null, [o.store || ''], { image: o.image, url: o.url })),
    ...drafts.map(d => make(d.id, d.title, d.price, [d.store || ''], { image: d.image, url: d.url, mine: true })),
  ];
  return { id: item.id, name: item.name, options, locked: isFinal(item) ? `${item.name} is bought, so it stays as it is.` : null };
}

function catalogueFor(o: Obj): Theme {
  const st = useStore.getState(), same = CATALOG.filter(e => e.kind === o.kind && (!e.props?.model || e.kind !== 'box'));
  const own: Option = { id: NOW, title: o.name, price: o.props.price ?? null, meta: sizeOf(o), on: true, sitter: sitterOf(undefined, o), swatches: [], mine: false, guess: false, apply: null, take: () => {} };
  return { id: o.id, name: KIND_LABEL[o.kind], locked: null, options: [own, ...same.map((e): Option => {
    const piece = fromEntry(e), spec: Spec = { kind: piece.kind, w: piece.w, d: piece.d, h: piece.h, props: piece.props, dims: 'listed' };
    return { id: e.id, title: e.label, price: e.props?.price ?? null, meta: e.note || sizeOf({ ...e, wall: e.wall }), on: false, sitter: { ...piece }, swatches: [], mine: false, guess: false, apply: swapFor(o.id, spec, piece.name), take: () => st.swap(o.id, spec, piece.name) };
  })] };
}

const dresses = (plan: Plan, design: Design, o: Obj) => plan.items.filter(i => i.id !== o.slot && [...i.options, ...(design.drafts[i.id] || [])].some(x => design.specs[x.id]?.target === o.kind));
export function themesFor(design: Design, plan: Plan, base: Design, o: Obj): Theme[] {
  const sc = activeOf(design), item = plan.items.find(i => i.id === slotOf(o)), was = activeOf(base).objects.find(z => z.id === o.id) || o;
  const rich = item && (item.options.length > 1 || (design.drafts[item.id] || []).length > 0 || !!o.slot);
  if (rich) return [themeOf(design, sc, item), ...dresses(plan, design, o).map(i => themeOf(design, sc, i))];
  const stand = catalogueFor(was), swapped = o.name !== was.name || o.w !== was.w || o.d !== was.d || o.h !== was.h;
  if (swapped) for (const x of stand.options) x.on = x.id !== NOW && x.sitter!.w === o.w && x.sitter!.d === o.d && x.sitter!.h === o.h;
  stand.options[0].take = () => useStore.setState({ design: base });
  return [stand, ...dresses(plan, design, o).map(i => themeOf(design, sc, i))];
}

export function fitOf(base: Design, option: Option): string {
  const before = new Set(verdictOf(base.room, activeOf(base)).fix.map(c => c.id)), next = option.apply ? produce(base, option.apply) : base;
  return verdictOf(next.room, activeOf(next)).fix.some(c => !before.has(c.id)) ? 'doesn’t fit' : 'fits';
}
export const versus = (price: number | null, was: number | null) => (price == null ? 'no price yet' : was == null || price === was ? '' : `${money(Math.abs(price - was))} ${price > was ? 'more' : 'less'}`);
