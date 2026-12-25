import { useMemo } from 'react';
import { takesTyping } from '../hands';
import { HOME } from '../home';
import { checksOf, leftAsIs, toFix } from '../model/checks';
import type { Check } from '../model/checks';
import { money } from '../model/geom';
import { inLayout, ownPlan, slotOf, summarize } from '../model/plan';
import type { Line, Summary } from '../model/plan';
import type { Design, Plan, Scenario } from '../model/types';
import type { Act, Open } from '../shell';
import { activeOf, useStore } from '../store';
import type { Mode } from '../store';
import type { Graphics } from '../three/graphics';

export const act = (a: Act) => useStore.getState().act(a);
export const open = (what: Exclude<Open, null>) => act({ do: 'open', what });
export const shut = () => act({ do: 'close' });
export const whyNoRender = (mode: Mode, graphics: Graphics, studio: boolean) => (mode === 'plan' ? 'Go to 3D or Walk first' : graphics === 'classic' ? 'Needs realistic graphics' : studio ? 'Needs the room’s own light, not studio' : null);

export interface Verdict { all: Check[]; fix: Check[]; snug: Check[]; know: Check[]; ok: Check[]; left: Check[]; worst: 'bad' | 'warn' | 'good'; word: string }
export function verdictOf(room: Design['room'], sc: Scenario): Verdict {
  const all = checksOf(room, sc), leave = sc.leave || [], fix = toFix(all, leave), of = (l: Check['level']) => all.filter(c => c.level === l);
  return { all, fix, snug: of('tight'), know: of('info'), ok: of('ok'), left: leftAsIs(all, leave),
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
    plan, now: summarize(remote), then: summarize(inLayout(plan, sc, design.drafts)), remote: true,
    loose: summarize({ ...own, items: own.items.filter(i => !known.has(i.id)) }).items,
  };
}
export const notOnTheirList = () => `In the room, not on ${HOME.connector!.name}’s list`;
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
export const isTyping = (e: Event) => takesTyping(e.target as Element | null);
