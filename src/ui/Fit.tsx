import { useEffect, useState } from 'react';
import { broughtBack } from '../model/checks';
import type { Check } from '../model/checks';
import { fixFor } from '../model/fix';
import type { Fix } from '../model/fix';
import { inches } from '../model/geom';
import { activeOf, useStore } from '../store';
import { Ico } from './kit';
import { SidePanel } from './Panel';
import { count, useChecks } from './use';

const look = (c: Check) => useStore.setState(s => ({ spot: s.spot.join() === (c.ids || []).join() ? [] : c.ids || [] }));

function useFixes(checks: Check[]): Record<string, Fix | null> {
  const design = useStore(s => s.design), dragging = useStore(s => s.dragging), sc = activeOf(design), [found, setFound] = useState<Record<string, Fix | null>>({}), ids = checks.map(c => c.id).join();
  useEffect(() => {
    setFound({});
    if (dragging || sc.reference) return;
    let off = false;
    const todo = [...checks], next = () => { const c = todo.shift(); if (off || !c) return; const fix = fixFor(c, design.room, sc); setFound(f => ({ ...f, [c.id]: fix })); setTimeout(next, 0); };
    setTimeout(next, 0);
    return () => { off = true; };
  }, [design.room, sc, ids, dragging]);
  return found;
}

function Card({ c, fix }: { c: Check; fix: Fix | null | undefined }) {
  const editScene = useStore(s => s.editScene), put = useStore(s => s.mend), say = useStore(s => s.say), leave = () => editScene(s => { s.leave = [...new Set([...(s.leave || []), c.id])]; });
  const mend = () => { const undo = put(fix!); useStore.setState({ spot: [] }); say(`${fix!.label}: done.`, 'good', { label: 'Undo', run: undo }); };
  return (
    <div className={`fixcard ${c.level === 'fail' ? 'bad' : 'look'}`}>
      <button type="button" className="what" onClick={() => look(c)} title="Show it in the room"><b className="w">{c.title}</b><span className="dim">{c.detail}</span></button>
      <div className="row wrap">{fix && <button type="button" className="b sec" onClick={mend}>{fix.label}</button>}<button type="button" className="b" onClick={leave}>Leave it</button></div>
    </div>
  );
}
function Line({ c, tone, icon, side }: { c: Check; tone: string; icon: 'check' | 'warn' | 'eye'; side?: string }) {
  const spot = useStore(s => s.spot), [open, setOpen] = useState(false), lit = open || (!!c.ids?.length && spot.join() === c.ids.join());
  return (
    <button type="button" className={`line fine${lit ? ' on' : ''}`} aria-expanded={open} onClick={() => { setOpen(!open); look(c); }}>
      <span className={tone}><Ico name={icon} s /></span><span className="g"><span className={open ? 'w' : ''}>{c.title}</span>{open && <span className="m">{c.detail}</span>}</span>{side && <span className="dim n">{side}</span>}
    </button>
  );
}

const figure = (c: Check) => { const say = c.fits?.[0]?.say; return say && /\d/.test(say) ? say : undefined; };
export function FitPanel() {
  const v = useChecks(), tol = useStore(s => s.design.room.tol), editScene = useStore(s => s.editScene), fixes = useFixes(v.fix), n = v.fix.length;
  return (
    <SidePanel name="Fit" title={n === 0 ? 'Everything fits' : n === 1 ? 'One thing to fix' : `${n} things to fix`}>
      {v.fix.map(c => <Card key={c.id} c={c} fix={fixes[c.id]} />)}
      {v.snug.length > 0 && <section className="group"><h3 className="m">Snug, but it works</h3>{v.snug.map(c => <Line key={c.id} c={c} tone="look" icon="warn" side={figure(c)} />)}</section>}
      {v.ok.length > 0 && <section className="group"><h3 className="m">{n || v.snug.length ? 'Everything else fits' : `${count(v.ok.length, 'check')} passed`}</h3>{v.ok.map(c => <Line key={c.id} c={c} tone="good" icon="check" side={figure(c)} />)}</section>}
      {v.know.length > 0 && <section className="group"><h3 className="m">Good to know</h3>{v.know.map(c => <Line key={c.id} c={c} tone="dim" icon="eye" />)}</section>}
      {v.left.length > 0 && <section className="group"><h3 className="m">Left as they are</h3>{v.left.map(c => <div key={c.id} className="row pad"><span className="g el dim" title={c.detail}>{c.title}</span><button type="button" className="ln" onClick={() => editScene(s => { s.leave = broughtBack(c, v.all, s.leave); })}>Bring back</button></div>)}</section>}
      <p className="m pad">Click a line to see it in the room. Each keeps {inches(tol)} in hand for measuring error.</p>
    </SidePanel>
  );
}
