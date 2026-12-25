import type { Design, Draft, Obj, Plan, PlanItem, PlanOption, Scenario } from './types';

const r2 = (v: number) => Math.round(v * 100) / 100;

export type Stage = 'bought' | 'have' | 'picked' | 'options' | 'guess';
export const STAGE_LABEL: Record<Stage, string> = { bought: 'Bought', have: 'Have it', picked: 'Picked', options: 'Comparing', guess: 'Guess' };

export const shortName = (title: string) => title.split(/[,|(]| [–-] /)[0].trim();
export const pickOf = (it: PlanItem): PlanOption | null => (it.pick && (it.options || []).find(o => o.id === it.pick)) || null;
export function stageOf(it: PlanItem): Stage {
  if (it.paid && it.paid.amount != null) return 'bought';
  if (it.have) return 'have';
  if (pickOf(it)) return 'picked';
  return (it.options || []).length ? 'options' : 'guess';
}
export const isFinal = (it: PlanItem) => stageOf(it) === 'bought';

const extrasOf = (x: Plan, it: PlanItem) => !!(x.extras && x.kind !== 'envelope' && (it.extras != null ? it.extras : x.kind === 'project'));
function costOf(x: Plan, it: PlanItem, base: number, o: PlanOption | null) {
  base = r2(+base || 0);
  if (!extrasOf(x, it) || base <= 0) return { base, ship: 0, tax: 0, total: base };
  const e = x.extras!;
  const ship = r2(o && o.shipping != null && o.shipping !== '' ? +o.shipping || 0 : (base * (+(e.shipping || 0))) / 100);
  const tax = o && o.taxIncluded ? 0 : r2(((base + ship) * (+(e.tax || 0))) / 100);
  return { base, ship, tax, total: r2(base + ship + tax) };
}
function costOfPart(x: Plan, it: PlanItem) {
  const s = stageOf(it);
  if (s === 'bought') { const v = r2(+it.paid!.amount || 0); return { base: v, ship: 0, tax: 0, total: v }; }
  if (s === 'have') return { base: 0, ship: 0, tax: 0, total: 0 };
  if (s === 'picked') { const o = pickOf(it)!; return costOf(x, it, (+(o.price || 0)) * (+(o.qty || 0) || +(it.qty || 0) || 1), o); }
  return costOf(x, it, (+(it.guess || 0)) * (+(it.qty || 0) || 1), null);
}
function partsOf(x: Plan, it: PlanItem) {
  const c = costOfPart(x, it);
  const back = it.payback && c.total > 0 ? r2(Math.min(c.total, Math.max(0, +it.payback.amount || 0))) : 0;
  let total = r2(c.total - back);
  const cv = it.cover, s = stageOf(it);
  if (cv && cv.from && +cv.amount > 0 && s !== 'have' && s !== 'bought') total = r2(total - Math.min(total, +cv.amount));
  return { ...c, total };
}

export interface Line extends PlanItem { stage: Stage; amount: number; base: number; ship: number; tax: number }
export interface Summary { items: Line[]; itemsTotal: number; firm: number; guesses: number; expected: number; bought: number; remaining: number; cap: number | null; over: number; extras: number }
export function summarize(x: Plan): Summary {
  const items: Line[] = (x.items || []).map(it => { const c = partsOf(x, it); return { ...it, stage: stageOf(it), amount: c.total, base: c.base, ship: c.ship, tax: c.tax }; });
  const sum = (f: (l: Line) => boolean) => r2(items.filter(f).reduce((a, l) => a + l.amount, 0));
  const itemsTotal = sum(() => true), firm = sum(l => l.stage === 'bought' || l.stage === 'picked');
  const u = x.unplanned || {};
  const unplanned = r2(u.amount != null ? +u.amount || 0 : (itemsTotal * (+(u.pct || 0))) / 100);
  const cap = x.cap != null ? +x.cap : null;
  const expected = r2(itemsTotal + unplanned);
  const bought = sum(l => l.stage === 'bought');
  return { items, itemsTotal, firm, guesses: r2(itemsTotal - firm), expected, bought, remaining: r2(Math.max(0, expected - bought)), cap, over: cap != null ? r2(expected - cap) : 0,
    extras: r2(items.reduce((a, l) => a + l.ship + l.tax, 0)) };
}

export const OWN = 'own';

export function choiceOf(it: PlanItem, choices: Record<string, string>): string | null {
  if (isFinal(it)) return it.pick || null;
  const c = choices[it.id];
  if (c) return c;
  if (it.have) return OWN;
  return it.pick || null;
}

export function scenarioPlan(plan: Plan, choices: Record<string, string>, drafts: Record<string, Draft[]>): Plan {
  return {
    ...plan,
    items: plan.items.map(it => {
      if (isFinal(it)) return it;
      const c = choices[it.id];
      if (!c) return it;
      if (c === OWN) return { ...it, have: true };
      if ((it.options || []).some(o => o.id === c)) return { ...it, have: false, pick: c };
      const d = (drafts[it.id] || []).find(z => z.id === c);
      if (!d) return it;
      return { ...it, have: false, pick: d.id, options: [...(it.options || []), { id: d.id, title: d.title, price: d.price, store: d.store, url: d.url }] };
    }),
  };
}

export const inLayout = (plan: Plan, sc: Scenario, drafts: Record<string, Draft[]>): Plan => scenarioPlan(plan, sc.reference ? {} : sc.choices, drafts);

export const slotOf = (o: Obj) => o.slot || o.id;
export const NOW = 'now';
const priceOf = (o: Obj): number | null => (typeof o.props.price === 'number' ? o.props.price : null);
export const asOption = (o: Obj): PlanOption => ({ id: NOW, title: o.props.title || o.name, price: priceOf(o), store: o.props.store, url: o.props.link, image: o.props.photo });

export function ownPlan(design: Design, sc: Scenario): Plan {
  const items = new Map<string, PlanItem>();
  for (const o of sc.objects) {
    const id = slotOf(o), same = items.get(id);
    if (same) { same.qty = (same.qty || 1) + 1; continue; }
    const drafts = o.slot ? design.drafts[o.slot] || [] : [], chosen = drafts.find(d => d.id === o.opt), price = chosen ? chosen.price : priceOf(o), got = o.props.got;
    items.set(id, {
      id, name: o.name, options: chosen ? drafts : [asOption(o)], pick: chosen ? chosen.id : NOW,
      have: got === 'have' || (price == null && got == null),
      ...(got === 'bought' ? { paid: { amount: price || 0, date: '' } } : {}),
    });
  }
  for (const { paid, qty } of items.values()) if (paid) paid.amount = r2((paid.amount || 0) * (qty || 1));
  return { name: sc.name, kind: 'list', cap: design.budget ?? null, items: [...items.values()] };
}
