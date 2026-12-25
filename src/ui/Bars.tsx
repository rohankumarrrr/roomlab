import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Other } from '../io';
import { inches } from '../model/geom';
import type { WallId } from '../model/types';
import { WALL_NAME } from '../model/types';
import { TWO_IN_A_ROW } from '../place';
import type { Open, View } from '../shell';
import { looking } from '../shell';
import { activeOf, letGoOf, switchTo, tryAgain, useScene, useShell, useStore } from '../store';
import { goHome, whenSettled } from '../three/framing';
import { lampsOf, tracked } from '../three/InRoom';
import { held } from '../three/stage';
import { still, useStill } from '../three/still';
import { ago, Ico, rem, Seg } from './kit';
import type { LampAt } from '../three/InRoom';
import type { IconName } from './kit';
import { Photo } from './Photo';
import { At, useOnPhone, usePlaced } from './Placed';
import { act, count, open, useChecks, useCost } from './use';
import { takePicture } from './files';

export const MARK = `${import.meta.env.BASE_URL}icon.svg`;
type Opens = Exclude<Open, null>;

function Opener({ what, lit, className = 'b', label, title, children }: { what: Opens; lit?: boolean; className?: string; label?: string; title?: string; children: ReactNode }) {
  const on = useStore(s => s.open === what);
  return <button type="button" data-opens={what} className={`${className}${lit ?? on ? ' lens' : ''}`} aria-expanded={on} aria-label={label} title={title} onClick={() => open(what)}>{children}</button>;
}

export function LayoutsBar() {
  const sc = useScene(), unsaved = useStore(s => s.unsaved), unkept = useStore(s => s.unkept), on = useStore(s => s.open === 'layouts');
  return (
    <At part="layouts" className="bar gl">
      <button type="button" data-opens="layouts" className={`b home${on ? ' lens' : ''}`} aria-expanded={on} aria-label={`Layouts. Now: ${sc.name}`} title={sc.name} onClick={() => open('layouts')}><img src={MARK} alt="" width="28" height="28" /><span className="w el">{sc.name}</span><Ico name="chev" s /></button>
      {unsaved && <button type="button" className="b ic warn" onClick={tryAgain} aria-label="Not saved. Try again" title={`Your changes aren’t in the design file yet. ${unkept ? 'This browser has no room to keep them, so leave this page open until they are.' : 'They’re kept in this browser, and Roomlab keeps trying.'} Click to try now.`}><Ico name="warn" /></button>}
    </At>
  );
}

const VIEWS: [View, string][] = [['orbit', '3D'], ['plan', 'Plan'], ['walk', 'Walk']];
export function Lens() {
  const mode = useStore(s => s.view.mode);
  return <At part="lens" className="lensbar gl"><Seg label="View" value={mode} options={VIEWS} hints={['From outside, like a dollhouse (1)', 'From straight above (2)', 'Standing in it (3)']} onChange={to => act({ do: 'view', to })} /></At>;
}

export function Status() {
  const checks = useChecks(), cost = useCost(), { showOf } = usePlaced(), phone = useOnPhone();
  return (
    <At part="status" className="bar status gl">
      <Opener what="fit" label={checks.fix.length ? `Fit: ${count(checks.fix.length, 'thing')} to fix` : 'Fit: everything fits'}><span className={checks.worst}><Ico name={checks.fix.length ? 'warn' : 'check'} s /></span>{checks.word}</Opener>
      {!phone && <><i className="sep" /><Opener what="list" className="b n cost" label={`List: ${cost.word} ${cost.of}`}><span className="w">{cost.word}</span>{showOf && cost.of && <span className="dim">{cost.of}</span>}</Opener></>}
    </At>
  );
}

function UndoButton() {
  const undo = useStore(s => s.undo), can = useStore(s => (s.trial ? s.trial !== s.design : s.past.length > 0));
  return <button type="button" className="b ic" disabled={!can} onClick={undo} aria-label="Undo" title="Undo (⌘Z)"><Ico name="undo" /></button>;
}
export function RedoButton({ wide }: { wide?: boolean }) {
  const redo = useStore(s => s.redo), can = useStore(s => s.future.length > 0 && !s.trial);
  return wide
    ? <button type="button" className="item" disabled={!can} onClick={redo}><Ico name="redo" /><span className="g"><b>Redo</b></span></button>
    : <button type="button" className="b ic" disabled={!can} onClick={redo} aria-label="Redo" title="Redo (⇧⌘Z)"><Ico name="redo" /></button>;
}
export const History = () => <At part="history" className="bar gl"><UndoButton /><RedoButton /></At>;
export const PhoneUndo = () => <At part="undo" className="bar gl"><UndoButton /></At>;
export const PhoneMore = () => <At part="more" className="bar gl"><Opener what="more" className="b ic" label="More"><Ico name="more" /></Opener></At>;

export function Share() {
  const s = useShell(), { shareWord } = usePlaced(), quiet = !!s.open || s.compare || s.view === 'walk', on = s.open === 'share';
  return <At part="share"><button type="button" data-opens="share" className={`b share ${on ? 'gl lens' : quiet ? 'gl' : 'pri'}`} aria-expanded={on} aria-label="Share" title="A picture, a page to print, or a file to stand in the real room" onClick={() => open('share')}>{shareWord ? 'Share' : <Ico name="share" />}</button></At>;
}

const TOOLS: [string, IconName, Opens | 'plan'][] = [['Furnish', 'chair', 'furnish'], ['Paint', 'paint', 'paint'], ['Light', 'sun', 'light'], ['Room', 'room', 'plan'], ['List', 'list', 'list']];
export function Dock() {
  const s = useShell(), plan = s.view === 'plan' && (!s.open || s.open === 'sizes' || s.open === 'photos' || s.open === 'scan');
  const lit = (what: Opens | 'plan') => (what === 'plan' ? plan : s.open === what || (what === 'furnish' && s.open === 'try'));
  const press = (what: Opens | 'plan') => { if (what !== 'plan') { useStore.setState({ target: 'all' }); open(what); } else { if (s.open) act({ do: 'close' }); act({ do: 'view', to: plan ? 'orbit' : 'plan' }); } };
  return (
    <At part="dock" as="nav" className="dock gl" aria-label="Tools">
      {TOOLS.map(([name, icon, what]) => <button key={name} type="button" data-opens={what === 'plan' ? undefined : what} className={`tool${lit(what) ? ' lens' : ''}`} aria-pressed={lit(what)} onClick={() => press(what)}><Ico name={icon} /><span>{name}</span></button>)}
    </At>
  );
}

export const Corner = () => (
  <At part="corner" className="bar gl">
    <button type="button" className="b ic" onClick={goHome} aria-label="Frame the room" title="Frame the room"><Ico name="frame" /></button>
    <Opener what="show" className="b ic" label="What to show" title="What to show"><Ico name="eye" /></Opener>
    <Opener what="find" className="b ic" label="Find anything" title="Find anything (⌘K)"><Ico name="search" /></Opener>
  </At>
);
export const ShowControls = () => <At part="back"><button type="button" className="b ic share gl" onClick={() => act({ do: 'bare' })} aria-label="Show the controls" title="Show the controls (⌘B)"><Ico name="eye" /></button></At>;

const PLANS: [string, IconName, Opens | 'measure'][] = [['Measure', 'ruler', 'measure'], ['Sizes', 'wide', 'sizes'], ['Photos', 'camera', 'photos'], ['Scan', 'scan', 'scan']];
export function PlanBar() {
  const measure = useStore(s => s.view.measure), on = useStore(s => s.open), setView = useStore(s => s.setView), photos = useStore(s => s.design.views.some(v => v.photo)), slim = (usePlaced().parts.plan?.w || 0) < 100;
  return (
    <At part="plan" className={`bar gl planbar${slim ? ' slim' : ''}`} role="group" aria-label="The room itself">
      {PLANS.filter(([, , what]) => what !== 'photos' || photos).map(([name, icon, what]) => {
        const lit = what === 'measure' ? measure : on === what;
        return <button key={name} type="button" data-opens={what === 'measure' ? undefined : what} className={`b${lit ? ' lens' : ''}`} aria-pressed={lit} aria-label={name} title={what === 'measure' ? 'Distances around what you pick (M)' : name} onClick={() => (what === 'measure' ? setView({ measure: !measure }) : open(what))}><Ico name={icon} /><span>{name}</span></button>;
      })}
    </At>
  );
}

const STEPS: [string, string, IconName][] = [['a', 'Step left', 'back'], ['w', 'Walk forward', 'fwd'], ['s', 'Walk back', 'chev'], ['d', 'Step right', 'next']];
function Hold({ k, label, icon }: { k: string; label: string; icon: IconName }) {
  const go = () => { held.add(k); }, stop = () => { held.delete(k); };
  useEffect(() => stop, []);
  return <button type="button" className="b ic" aria-label={label} title={label} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); go(); }} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onContextMenu={e => e.preventDefault()} onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); go(); } }} onKeyUp={stop} onBlur={stop}><Ico name={icon} /></button>;
}
const coarse = () => window.matchMedia('(pointer: coarse)').matches;
export function WalkBar() {
  const fov = useStore(s => s.view.fov), setView = useStore(s => s.setView), sc = useScene(), phone = useOnPhone(), touch = phone || coarse(), room = (usePlaced().parts.walk?.w || 0) >= 560;
  return (
    <At part="walk" className="bar gl walkbar" role="group" aria-label="Walking about">
      {touch ? <span className="row tight">{STEPS.map(([k, label, icon]) => <Hold key={k} k={k} label={label} icon={icon} />)}</span>
        : <span className="hint el"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> to walk, drag to look round</span>}
      <span className="g" />
      {(!phone || room) && <button type="button" className={`b${fov >= 80 ? ' lens' : ''}`} aria-pressed={fov >= 80} onClick={() => setView({ fov: fov >= 80 ? 60 : 90 })} title="A phone’s ultra-wide lens">Wide</button>}
      <button type="button" className="b sec" onClick={() => takePicture(sc.name)} aria-label="Take a photo" title="Save this view as a picture"><Ico name="camera" s />{!phone && 'Take a photo'}</button>
      <button type="button" className="b" onClick={() => act({ do: 'view', to: 'orbit' })}>{phone ? 'Leave' : 'Step out'}</button>
    </At>
  );
}

export function RenderBar() {
  const run = useStill(), sc = useScene(), phone = useOnPhone(), [was, setWas] = useState(false), done = run.on && run.samples >= run.target, share = run.target ? Math.min(1, run.samples / run.target) : 0, stopped = was && !run.on;
  useEffect(() => { let left = false; whenSettled(() => { if (!left) still.start(); }); return () => { left = true; still.stop(); }; }, []);
  useEffect(() => { if (run.on) setWas(true); }, [run.on]);
  return (
    <At part="render" className="bar gl walkbar" role="group" aria-label="Render">
      <i className="dial" style={{ '--part': `${Math.round(share * 100)}%` } as React.CSSProperties} aria-hidden="true" />
      <span className="g el" role="status">{done ? 'Rendered' : run.on ? `${phone ? '' : 'Tracing the light, '}${Math.round(share * 100)}%` : stopped ? 'Stopped: the view moved' : 'Getting ready…'}</span>
      {stopped && <button type="button" className="b sec" onClick={() => still.start()}>Start again</button>}
      {done && run.target <= still.PASSES && <button type="button" className="b" onClick={() => still.start(Math.round(run.target * 2.5))} title="Keep going for a cleaner picture">Finer</button>}
      {!stopped && <button type="button" className={`b ${done ? 'pri' : 'sec'}`} disabled={!run.on || run.samples < 1} onClick={() => takePicture(`${sc.name} render`)}><Ico name="save" s />{phone ? 'Save' : 'Save picture'}</button>}
      <button type="button" className="b" onClick={() => act({ do: 'close' })}>{done || stopped ? 'Done' : 'Stop'}</button>
    </At>
  );
}

const SHOWS_PICKED = new Set<Open>([null, 'furnish', 'list', 'fit']);
const ROOM_FOR_WORDS = 480, WIDEST_BAR = 560;
function PickedButtons({ phone, tight }: { phone: boolean; tight?: boolean }) {
  const design = useStore(s => s.design), selection = useStore(s => s.selection), select = useStore(s => s.select), turn = useStore(s => s.rotateSelected), copy = useStore(s => s.duplicateSelected), remove = useStore(s => s.removeSelected);
  const sc = activeOf(design), picked = sc.objects.filter(o => selection.includes(o.id)), one = picked.length === 1 ? picked[0] : null, hung = picked.every(o => o.wall);
  if (!picked.length) return null;
  const name = one ? one.name : count(picked.length, 'piece'), locked = !!sc.reference;
  return (
    <>
      <button type="button" data-opens="details" className="b who" onClick={() => (one ? open('details') : select([]))} title={one ? `${one.name}. Size, place and look` : 'Let go of them'}><span className="w el">{name}</span>{one && !phone && !tight && <span className="dim n">{inches(one.w)} × {inches(one.wall ? one.h : one.d)}</span>}</button>
      <i className="sep" />
      {one && <button type="button" data-opens="try" className="b sec" onClick={() => open('try')} aria-label="Try others" title="Other pieces that could stand here"><Ico name="swap" s />{phone ? 'Try' : tight ? '' : 'Try others'}</button>}
      <button type="button" className="b ic" disabled={hung} onClick={() => turn(90)} aria-label="Turn" title={hung ? 'What hangs on a wall faces out from it' : 'Turn it 90° (R)'}><Ico name="turn" /></button>
      {!phone && <button type="button" className="b ic" onClick={copy} aria-label="Duplicate" title="Duplicate (⌘D)"><Ico name="copy" /></button>}
      {one && <button type="button" className="b ic" onClick={() => open('details')} aria-label="Size, place and look" title="Size, place and look"><Ico name="more" /></button>}
      <button type="button" className="b ic" onClick={remove} aria-label={locked ? 'Remove it from the room as it is' : 'Remove'} title="Remove (⌫). Undo brings it back."><Ico name="trash" /></button>
    </>
  );
}
export function PickedBar() {
  const s = useShell(), phone = useOnPhone(), placed = usePlaced(), dragging = useStore(z => z.dragging), names = useStore(z => z.selection.join()), ref = useRef<HTMLDivElement>(null);
  const floats = !phone && s.picked && SHOWS_PICKED.has(s.open) && !s.bare;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!floats || !el) { tracked.bar = null; return; }
    const read = () => { tracked.w = el.offsetWidth / tracked.u; tracked.h = el.offsetHeight / tracked.u; };
    read(); tracked.bar = el;
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => { watch.disconnect(); if (tracked.bar === el) tracked.bar = null; };
  }, [floats, names, placed]);
  if (phone) return placed.parts.picked ? <At part="picked" className="bar gl pickedbar" role="group" aria-label="What’s picked"><PickedButtons phone /></At> : null;
  return floats ? <div ref={ref} className="bar gl pickedbar floats" style={{ visibility: 'hidden', maxWidth: rem(Math.min(WIDEST_BAR, placed.clear.w - 16)) }} data-quiet={dragging || undefined} role="group" aria-label="What’s picked"><PickedButtons phone={false} tight={placed.clear.w < ROOM_FOR_WORDS} /></div> : null;
}

function Lamp({ id, on, label, icon, at, press }: LampAt) {
  const ref = useRef<HTMLButtonElement>(null), [x, y, z] = at;
  useLayoutEffect(() => {
    const mine = { el: ref.current!, at };
    tracked.lamps = [...tracked.lamps, mine];
    return () => { tracked.lamps = tracked.lamps.filter(l => l !== mine); };
  }, [id, x, y, z]);
  return <button ref={ref} type="button" className={`lampbtn gl${on ? ' lit' : ''}`} style={{ visibility: 'hidden' }} aria-pressed={on} aria-label={label} title={`${label}: ${on ? 'on' : 'off'}`} onClick={press}><Ico name={icon} /></button>;
}
export function Lamps() {
  const open = useStore(s => s.open), room = useStore(s => s.design.room), sc = useScene();
  return open === 'light' ? <div className="lamps" role="group" aria-label="Lamps in the room">{lampsOf(room, sc).map(l => <Lamp key={l.id} {...l} />)}</div> : null;
}

export function HoverTip() {
  const hover = useStore(s => s.hover), sc = useScene(), quiet = useStore(s => s.dragging || s.selection.length > 0), ref = useRef<HTMLDivElement>(null), at = useRef({ x: 0, y: 0 });
  const o = !quiet && hover ? sc.objects.find(z => z.id === hover) : null;
  useEffect(() => {
    const put = () => { const el = ref.current; if (el) { const x = Math.min(at.current.x + 16, window.innerWidth - el.offsetWidth - 8), y = Math.min(at.current.y + 18, window.innerHeight - el.offsetHeight - 8); el.style.transform = `translate(${x}px, ${y}px)`; } };
    const move = (e: PointerEvent) => { at.current = { x: e.clientX, y: e.clientY }; put(); };
    put();
    window.addEventListener('pointermove', move);
    return () => window.removeEventListener('pointermove', move);
  }, [!!o]);
  return o && !coarse() ? <div ref={ref} className="hovertip gl" aria-hidden="true"><b className="w">{o.name}</b><span className="m n">{inches(o.w)} × {inches(o.wall ? o.h : o.d)}. Click to change it.</span></div> : null;
}

function whatIsKept([newest, ...older]: Other[]): string {
  const when = newest.guessed ? '' : ago(new Date(newest.at).toISOString());
  if (older.length) return `${older.length + 1} other versions are kept${newest.onlyHere || older.some(v => v.onlyHere) ? ', but only while this page is open.' : when ? `. The newest was changed ${when}.` : ', the newest first.'}`;
  return `Changed in two places. The other ${newest.onlyHere ? 'is kept only while this page is open.' : when ? `version, changed ${when}, is kept.` : 'version is kept.'}`;
}
export function useNote() {
  const notice = useStore(s => s.notice), others = useStore(s => s.others), other = others[0], sc = useScene(), s = useShell();
  const two = !notice && !!other, copyFirst = !!sc.reference && looking(s);
  return useMemo(() => ({ notice, others, two, copyFirst, any: !!notice || two || copyFirst }), [notice, others, two, copyFirst]);
}
export function Note() {
  const { notice, others, two, copyFirst } = useNote(), other = others[0], { parts } = usePlaced(), addScenario = useStore(s => s.addScenario), sc = useScene();
  if (notice) return (
    <At part="note" className={`note gl ${notice.tone}`} role={notice.tone === 'bad' ? 'alert' : 'status'}>
      <span className="g">{notice.text}</span>
      {notice.action && <button type="button" className="b sec" onClick={() => { notice.action!.run(); useStore.setState({ notice: null }); }}>{notice.action.label}</button>}
      <button type="button" className="b ic" onClick={() => useStore.setState({ notice: null })} aria-label="Dismiss"><Ico name="x" s /></button>
    </At>
  );
  if (two) return (
    <At part="note" className={`note two gl${(parts.note?.w ?? 0) < TWO_IN_A_ROW ? ' narrow' : ''}`} role="status">
      <span className="g">{whatIsKept(others)}</span>
      <button type="button" className="b sec" onClick={() => switchTo(other)}>Switch to it</button>
      <button type="button" className="b sec" onClick={() => letGoOf(other)}>Keep this one</button>
    </At>
  );
  return copyFirst ? <At part="note" className="note gl"><span className="g">This is the room as it is. Plan in a copy to change it.</span><button type="button" className="b sec" onClick={() => addScenario(sc.id)}>Plan in a copy</button></At> : null;
}

export function PhotoPip() {
  const photo = useStore(s => s.view.photo), views = useStore(s => s.design.views), setView = useStore(s => s.setView), of = views.find(v => v.photo === photo), at = usePlaced().parts.photo;
  if (!photo || !at) return null;
  return (
    <At part="photo" as="figure" className="pip"><Photo of={photo} wide={at.w} alt={`Your photo${of ? `, ${of.name.toLowerCase()}` : ''}`} /><figcaption className="el">{of ? of.name : 'Your photo'}</figcaption><button type="button" className="b ic gl" onClick={() => setView({ photo: null })} aria-label="Hide the photo" title="Hide the photo"><Ico name="x" s /></button></At>
  );
}

export function WallName() {
  const on = useStore(s => s.open === 'paint'), target = useStore(s => s.target);
  return on ? <p className="sr" role="status">{target === 'all' ? 'Painting the whole room' : `Painting the ${(WALL_NAME[target as WallId] || target).toLowerCase()}`}</p> : null;
}

export function Wipe({ at, onChange }: { at: number; onChange: (v: number) => void }) {
  const design = useStore(s => s.design), other = design.scenarios.find(s => s.id === useStore.getState().view.compare), sc = activeOf(design), { clear } = usePlaced(), drag = useRef(false);
  if (!other) return null;
  const to = (x: number) => onChange(Math.min(92, Math.max(8, (x / window.innerWidth) * 100)));
  return (
    <div className="wipe" style={{ top: rem(clear.y), height: rem(clear.h) }}>
      <span className="wipename left gl" style={{ maxWidth: `calc(${at}% - 1.5rem)` }}><span className="el" title={sc.name}>{sc.name}</span></span>
      <span className="wipename right gl" style={{ maxWidth: `calc(${100 - at}% - 1.5rem)` }}><span className="el" title={other.name}>{other.name}</span></span>
      <span className="wipeline" style={{ left: `${at}%` }} aria-hidden="true" />
      <button type="button" role="slider" className="wipegrip gl" style={{ left: `${at}%` }} aria-label="Move the divider between the two layouts" aria-valuemin={8} aria-valuemax={92} aria-valuenow={Math.round(at)} aria-valuetext={`${Math.round(at)}% ${sc.name}`}
        onPointerDown={e => { drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={e => { if (drag.current) to(e.clientX); }} onPointerUp={() => { drag.current = false; }} onPointerCancel={() => { drag.current = false; }}
        onKeyDown={e => { const d = e.key === 'ArrowLeft' ? -4 : e.key === 'ArrowRight' ? 4 : 0; if (d) { e.preventDefault(); e.stopPropagation(); onChange(Math.min(92, Math.max(8, at + d))); } }}><Ico name="swap" /></button>
    </div>
  );
}
