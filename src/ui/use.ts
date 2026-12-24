import { useMemo } from 'react';
import { HOME } from '../home';
import { runChecks, toFix } from '../model/checks';
import type { Check } from '../model/checks';
import { money } from '../model/geom';
import { ownPlan, scenarioPlan, slotOf, summarize } from '../model/plan';
import type { Line, Summary } from '../model/plan';
import type { Design, Plan, Scenario } from '../model/types';
import type { Act, Open } from '../shell';
import { activeOf, useStore } from '../store';

export const act = (a: Act) => useStore.getState().act(a);
export const open = (what: Exclude<Open, null>) => act({ do: 'open', what });
export const shut = () => act({ do: 'close' });

export interface Verdict { all: Check[]; fix: Check[]; snug: Check[]; know: Check[]; ok: Check[]; left: Check[]; worst: 'bad' | 'warn' | 'good'; word: string }
export function verdictOf(room: Design['room'], sc: Scenario): Verdict {
  const all = runChecks(room, sc), leave = sc.leave || [], fix = toFix(all, leave), of = (l: Check['level']) => all.filter(c => c.level === l);
  return { all, fix, snug: of('tight'), know: of('info'), ok: of('ok'), left: all.filter(c => leave.includes(c.id) && (c.level === 'fail' || c.level === 'warn')),
    worst: fix.some(c => c.level === 'fail') ? 'bad' : fix.length ? 'warn' : 'good', word: fix.length ? `${fix.length} to fix` : 'Fits' };
}
export function useChecks(): Verdict {
  const design = useStore(s => s.design), sc = activeOf(design);
  return useMemo(() => verdictOf(design.room, sc), [design.room, sc]);
}

export interface Listed { plan: Plan; now: Summary; then: Summary; loose: Line[]; remote: boolean }
export function listOf(design: Design, remote: Plan | null): Listed {
  const sc = activeOf(design), own = ownPlan(design, sc);
  if (!remote) { const s = summarize(own); return { plan: own, now: s, then: s, loose: [], remote: false }; }
  const plan = HOME.connector ? HOME.connector.ready(remote, design, sc) : remote, known = new Set(plan.items.map(i => i.id));
  return {
    plan, now: summarize(remote), then: summarize(scenarioPlan(plan, sc.reference ? {} : sc.choices, design.drafts)), remote: true,
    loose: summarize({ ...own, items: own.items.filter(i => !known.has(i.id)) }).items,
  };
}
export function useList(): Listed {
  const design = useStore(s => s.design), remote = useStore(s => s.remote);
  return useMemo(() => listOf(design, remote), [design, remote]);
}

export interface Cost { word: string; of: string; total: number; delta: number }
export function useCost(): Cost {
  const { then } = useList(), trial = useStore(s => s.trial), remote = useStore(s => s.remote);
  const was = useMemo(() => (trial ? listOf(trial, remote).then.expected : null), [trial, remote]), delta = was == null ? 0 : Math.round(then.expected - was);
  const priced = then.expected > 0 || then.cap != null;
  return { total: then.expected, delta, word: priced ? money(then.expected) : 'List', of: delta ? `${money(Math.abs(delta))} ${delta > 0 ? 'more' : 'less'}` : then.cap != null ? `of ${money(then.cap)}` : '' };
}

export const piecesOf = (sc: Scenario, id: string) => sc.objects.filter(o => slotOf(o) === id);
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const first = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
export const isTyping = (e: Event) => { const t = e.target as HTMLElement; return !!t && ((/^(TEXTAREA|SELECT)$/.test(t.tagName)) || (t.tagName === 'INPUT' && (t as HTMLInputElement).type !== 'range') || t.isContentEditable); };
