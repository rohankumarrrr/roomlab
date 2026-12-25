import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { HOSTED } from '../io';
import { CABLE_INFO, CABLE_MODES, cableModeOf, deskOf } from '../model/cables';
import { inches, money } from '../model/geom';
import type { Scenario } from '../model/types';
import { activeOf, useScene, useStore } from '../store';
import { setGraphics, useGraphics } from '../three/graphics';
import { RedoButton } from './Bars';
import { openDesign, saveDesign, startAgain, takeModel, takePicture } from './files';
import { compareWithNext, everything, search, switchTo } from './find';
import { Ico, Seg, Slider, Switch } from './kit';
import type { IconName } from './kit';
import { MiniPlan } from './MiniPlan';
import { PopPanel } from './Panel';
import { act, count, listOf, open, shut, useList, verdictOf, whyNoRender } from './use';

function Item({ icon, label, about, kbd, run, off, opens }: { icon: IconName; label: string; about?: ReactNode; kbd?: string; run: () => void; off?: boolean; opens?: string }) {
  return <button type="button" className="item" data-opens={opens} disabled={off} onClick={run}><Ico name={icon} /><span className="g"><b>{label}</b>{about && <em>{about}</em>}</span>{kbd && <kbd>{kbd}</kbd>}</button>;
}
const Head = ({ title, children }: { title: string; children?: ReactNode }) => <header className="pophead"><h2 className="h3 g">{title}</h2>{children}<button type="button" className="b ic" onClick={shut} aria-label="Close" title="Close (Esc)"><Ico name="x" /></button></header>;

function Rename({ sc }: { sc: Scenario }) {
  const edit = useStore(s => s.edit), dropped = useRef(false);
  const done = (v: string) => { useStore.setState({ renaming: null }); if (!dropped.current && v.trim() && v.trim() !== sc.name) edit(d => { d.scenarios.find(x => x.id === sc.id)!.name = v.trim(); }); };
  return <label className="field"><input autoFocus defaultValue={sc.name} maxLength={80} aria-label="Layout name" onFocus={e => e.target.select()} onBlur={e => done(e.target.value)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') dropped.current = true; if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); }} /></label>;
}
function Card({ sc, on }: { sc: Scenario; on: boolean }) {
  const design = useStore(s => s.design), remote = useStore(s => s.remote), renaming = useStore(s => s.renaming === sc.id), addScenario = useStore(s => s.addScenario), removeScenario = useStore(s => s.removeScenario), say = useStore(s => s.say), [more, setMore] = useState(false);
  const fit = useMemo(() => verdictOf(design.room, sc), [design.room, sc]), cost = useMemo(() => listOf({ ...design, activeId: sc.id }, remote).then.expected, [design.specs, design.drafts, sc, remote]);
  const remove = () => { const restore = removeScenario(sc.id); say(`Deleted “${sc.name}”.`, 'info', { label: 'Undo', run: restore }); };
  return (
    <div className={`laycard${on ? ' on' : ''}`}>
      <button type="button" className="show" aria-current={on || undefined} aria-label={`${sc.name}, ${fit.word}, ${money(cost)}`} onClick={() => { switchTo(sc.id); shut(); }}><MiniPlan room={design.room} sc={sc} /></button>
      {renaming ? <Rename sc={sc} /> : <div className="row tight top"><span className="w el2 g" title={sc.name}>{sc.name}</span><button type="button" className={`b ic small${more ? ' lens' : ''}`} aria-expanded={more} aria-label={`Rename, copy or delete ${sc.name}`} onClick={() => setMore(!more)}><Ico name="more" s /></button></div>}
      {more ? (
        <div className="row wrap tight">
          <button type="button" className="b sec small" onClick={() => { setMore(false); useStore.setState({ renaming: sc.id }); }}>Rename</button>
          <button type="button" className="b sec small" onClick={() => { setMore(false); addScenario(sc.id); }}>Copy</button>
          <button type="button" className="b sec small" disabled={!!sc.reference || design.scenarios.length < 2} title={sc.reference ? 'The room as it is stays' : 'Undo brings it back'} onClick={remove}>Delete</button>
        </div>
      ) : <div className="row m n"><span className={`g el ${sc.reference ? 'dim' : fit.worst}`}>{sc.reference ? 'As it is' : fit.word}</span><span>{cost ? money(cost) : ''}</span></div>}
    </div>
  );
}
export function Layouts() {
  const design = useStore(s => s.design), addScenario = useStore(s => s.addScenario), sc = activeOf(design), [asking, setAsking] = useState(false);
  return (
    <PopPanel name="Layouts" className="layoutspop">
      <Head title="Layouts">{design.scenarios.length > 1 && <button type="button" className="b" onClick={compareWithNext}><Ico name="split" s />Compare</button>}</Head>
      <div className="laycards">
        {design.scenarios.map(s => <Card key={s.id} sc={s} on={s.id === sc.id} />)}
        <div className="laycard new">
          {asking ? <><b className="w">New layout</b><button type="button" className="b sec" onClick={() => addScenario(sc.id)}>Copy this one</button><button type="button" className="b sec" onClick={() => addScenario(sc.id, true)}>An empty room</button><button type="button" className="b" onClick={() => setAsking(false)}>Cancel</button></>
            : <button type="button" className="show" onClick={() => setAsking(true)}><Ico name="plus" /><b>New layout</b><span className="m">A copy, or an empty room</span></button>}
        </div>
      </div>
    </PopPanel>
  );
}

export function SharePop() {
  const sc = useScene(), picked = useStore(s => s.selection), mode = useStore(s => s.view.mode), g = useGraphics(), [busy, setBusy] = useState(false), file = useRef<HTMLInputElement>(null);
  const model = async (kind: 'usdz' | 'glb', ids: string[] | null) => { setBusy(true); await takeModel(kind, sc.name, ids); setBusy(false); shut(); };
  const why = whyNoRender(mode, g, sc.light.studio);
  return (
    <PopPanel name="Share" low>
      <Head title="Share" />
      <Item icon="camera" label="Picture of this view" about="The room as you see it now" run={() => { shut(); takePicture(sc.name); }} />
      <Item icon="sparkle" label="Render a clean picture" about={why || 'Traces the light properly. Takes a minute or two'} off={!!why} run={() => open('render')} />
      <Item icon="page" label="Page to print" about="The plan, where each piece goes, and the list" run={() => open('sheet')} />
      <h3 className="m">In the real room</h3>
      <Item icon="cube" label={busy ? 'Making it…' : 'See it with an iPhone'} about="Send the file to an iPhone and tap it: it stands there at true size (.usdz)" off={busy || !sc.objects.length} run={() => model('usdz', null)} />
      {picked.length > 0 && <Item icon="chair" label="Just what’s picked" about={`${count(picked.length, 'piece')} (.usdz)`} off={busy} run={() => model('usdz', picked)} />}
      <Item icon="save" label="3D file for other apps" about="For Blender and the like (.glb)" off={busy || !sc.objects.length} run={() => model('glb', null)} />
      <h3 className="m">The design itself</h3>
      <Item icon="save" label="Save a copy" about="Every layout in one file (.json)" run={() => { shut(); saveDesign(); }} />
      <Item icon="open" label="Open a copy" about="Takes the place of what’s here. Undo brings it back" run={() => file.current?.click()} />
      {HOSTED && <Item icon="undo" label="Start again" about="Back to the room as it came" run={startAgain} />}
      <input ref={file} type="file" hidden accept=".json,application/json" onChange={e => { const f = e.target.files?.[0]; if (f) openDesign(f); e.target.value = ''; }} />
    </PopPanel>
  );
}

export function ShowPop() {
  const design = useStore(s => s.design), measure = useStore(s => s.view.measure), setView = useStore(s => s.setView), patchObj = useStore(s => s.patchObj), edit = useStore(s => s.edit), g = useGraphics();
  const sc = activeOf(design), desk = deskOf(sc), r = design.room, sit = desk?.props.sit ?? 28.5, stand = desk?.props.stand ?? 44, near = (h: number) => !!desk && Math.abs(desk.h - h) < 0.3;
  return (
    <PopPanel name="What to show" low>
      <Head title="What to show" />
      <Switch label="Measurements" about="The space around what you pick (M)" on={measure} onChange={v => setView({ measure: v })} />
      {desk && <><h3 className="m">Desk cables</h3><Seg full label="Desk cables" value={cableModeOf(desk)} options={CABLE_MODES.map(m => [m, CABLE_INFO[m].label])} hints={CABLE_MODES.map(m => CABLE_INFO[m].summary)} onChange={m => patchObj(desk.id, {}, { cables: m })} /></>}
      {desk?.kind === 'standingDesk' && <><h3 className="m">Desk height</h3><Seg full label="Desk height" value={near(sit) ? 'sit' : near(stand) ? 'stand' : 'x'} options={[['sit', `Sitting, ${inches(sit)}`], ['stand', `Standing, ${inches(stand)}`]]} onChange={v => patchObj(desk.id, { h: v === 'sit' ? sit : stand })} /></>}
      <Slider label="Door" value={r.door.openDeg} min={0} max={100} show={v => (v === 0 ? 'Shut' : `Open ${v}°`)} onChange={v => edit(d => { d.room.door.openDeg = v; }, { join: 'door' })} />
      <Slider label="Closet door" value={r.closet.open} min={0} max={1} step={0.05} show={v => (v === 0 ? 'Closed' : v === 1 ? 'Open' : `${Math.round(v * 100)}% open`)} onChange={v => edit(d => { d.room.closet.open = v; }, { join: 'closet' })} />
      <h3 className="m">Graphics</h3>
      <Seg full label="Graphics" value={g} options={[['realistic', 'Realistic'], ['classic', 'Simple']]} hints={['Light that bounces, soft shadows, real materials', 'Flat colours and simple light, for a slower computer']} onChange={setGraphics} />
      <div className="rule" />
      <Item icon="eye" label="Just the room" about="Puts every control away" kbd="⌘B" run={() => act({ do: 'bare' })} />
      <Item icon="keys" label="Keys and gestures" kbd="?" opens="keys" run={() => open('keys')} />
    </PopPanel>
  );
}

export function FindPop() {
  const { plan } = useList(), g = useGraphics(), mode = useStore(s => s.view.mode), studio = useScene().light.studio, [q, setQ] = useState(''), [at, setAt] = useState(0), box = useRef<HTMLDivElement>(null);
  const all = useMemo(() => everything(plan), [plan, g, mode, studio]), found = useMemo(() => search(all, q), [all, q]), now = Math.min(at, found.length - 1);
  useEffect(() => { box.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); }, [now, q]);
  const key = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (d) { e.preventDefault(); if (found.length) setAt((now + d + found.length) % found.length); }
    else if (e.key === 'Enter' && found[now]) { e.preventDefault(); if (!found[now].off) found[now].run(); }
  };
  return (
    <PopPanel name="Find anything" className="findpop">
      <label className="field findbox"><Ico name="search" /><input autoFocus value={q} role="combobox" aria-expanded="true" aria-controls="found" aria-activedescendant={found[now] ? `f-${found[now].id}` : undefined} placeholder="Find a piece, a colour, or something to do" aria-label="Find anything" onChange={e => { setQ(e.target.value); setAt(0); }} onKeyDown={key} /></label>
      <div id="found" role="listbox" aria-label="Results" className="found" ref={box}>
        {found.map((f, i) => (
          <div key={f.id} role="presentation">
            {(i === 0 || found[i - 1].group !== f.group) && <h3 className="m">{f.group}</h3>}
            <button type="button" id={`f-${f.id}`} role="option" tabIndex={-1} aria-selected={i === now} className={`item${i === now ? ' lens' : ''}`} onPointerMove={() => { if (i !== now) setAt(i); }} disabled={!!f.off} onClick={f.run}><Ico name={f.icon} /><span className={f.off ? 'g' : 'g el'}><b>{f.label}</b>{f.off && <em>{f.off}</em>}</span>{f.more && <span className="m el some">{f.more}</span>}{f.key && <kbd>{f.key}</kbd>}</button>
          </div>
        ))}
        {!found.length && <p className="none">Nothing called “{q.trim()}”.</p>}
      </div>
    </PopPanel>
  );
}

const KEYS: [string, [string, string][]][] = [
  ['Pieces', [['Click', 'Pick it'], ['⇧ click', 'Pick more than one'], ['Drag', 'Move it, catching on walls and neighbours'], ['⌥ drag', 'Move it freely'], ['R · ⇧R', 'Turn 90° either way'], ['[ · ]', 'Turn 15°'], ['← ↑ ↓ →', 'Nudge 1″'], ['⇧ arrows', 'Nudge 6″'], ['⌥ arrows', 'Nudge ¼″'], ['⌘D', 'Duplicate'], ['⌫', 'Remove'], ['⌘A', 'Pick everything on the floor and walls']]],
  ['The view', [['1 · 2 · 3', '3D, Plan, Walk'], ['Drag', 'Turn the room, or move the plan'], ['Scroll', 'Zoom, or walk forward'], ['W A S D', 'Walk'], ['Double-click', 'Stand at that spot on the floor'], ['M', 'Measurements on or off'], ['⌘B', 'Just the room']]],
  ['Everything else', [['⌘K', 'Find anything'], ['Click a wall', 'Paint it'], ['⌘Z', 'Undo'], ['⇧⌘Z', 'Redo'], ['Esc', 'Close, or let go'], ['?', 'This list']]],
];
export const KeysPop = () => (
  <PopPanel name="Keys and gestures">
    <Head title="Keys and gestures" />
    <div className="keys">{KEYS.map(([group, rows]) => <section key={group}><h3 className="m">{group}</h3><dl>{rows.map(([k, what]) => <div key={k}><dt>{k.split(' · ').map(x => <kbd key={x}>{x}</kbd>)}</dt><dd>{what}</dd></div>)}</dl></section>)}</div>
  </PopPanel>
);

export const MorePop = () => (
  <PopPanel name="More" low>
    <Head title="More" />
    <RedoButton wide />
    <Item icon="search" label="Find anything" opens="find" run={() => open('find')} />
    <Item icon="eye" label="What to show" about="Measurements, cables, the doors, graphics" opens="show" run={() => open('show')} />
    <Item icon="share" label="Share" about="A picture, a page to print, a file for AR" opens="share" run={() => open('share')} />
  </PopPanel>
);
