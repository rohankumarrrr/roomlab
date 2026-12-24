import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { HOME } from '../home';
import { CATALOG, fromEntry, KIND_LABEL } from '../model/catalog';
import type { Entry } from '../model/catalog';
import { changes } from '../model/checks';
import { inches, money } from '../model/geom';
import { COLOURS, FAMILIES, FEW, paintOrder, PAINT_STORE, BRAND, PRICED, SAMPLE, samePaint, SUPPLIES, TIERS, toPaint, USUAL_TIER } from '../model/paints';
import { slotOf } from '../model/plan';
import { clock, compassName, dayAt, sunAt, sunDir } from '../model/sun';
import type { LightState, Paint } from '../model/types';
import { WALL_NAME, WALLS } from '../model/types';
import { arrangements, STRAND, STRANDS, vineLength } from '../model/vines';
import { activeOf, useStore } from '../store';
import type { Target, Undo } from '../store';
import { dragsPiece } from '../three/InRoom';
import { addToRoom } from '../three/stage';
import { Color, Ico, Num, Seg, Slider, Switch } from './kit';
import { ProductForm } from './Link';
import { fitOf, pluralOf, sizeOf, themesFor, versus } from './options';
import type { Option } from './options';
import { Likeness } from './Likeness';
import { At, useOnPhone } from './Placed';
import { act, count, listOf, shut, useList, verdictOf } from './use';

function Close({ label = 'Close' }: { label?: string }) {
  return <button type="button" className="b ic" aria-label={label} title={`${label} (Esc)`} onClick={shut}><Ico name="x" /></button>;
}
const Tray = ({ name, className = '', head, foot, children }: { name: string; className?: string; head: ReactNode; foot?: ReactNode; children: ReactNode }) => (
  <At part="tray" as="section" grow={/\bdeep\b/.test(className) ? 'up' : undefined} className={`panel tray gl ${className}`} aria-label={name} tabIndex={-1}><div className="trayhead">{head}</div><div className="traybody">{children}</div>{foot && <div className="row foot">{foot}</div>}</At>
);
const Back = ({ to }: { to: string }) => <button type="button" className="b" aria-label={to ? undefined : 'Back'} onClick={() => act({ do: 'deep', on: false })}><Ico name="back" s />{to}</button>;

const GROUPS = [...new Set(CATALOG.map(c => c.group))];
function Tile({ e }: { e: Entry }) {
  const piece = useMemo(() => fromEntry(e), [e]);
  return (
    <button type="button" className="tile" {...dragsPiece(e.id)} onClick={() => addToRoom(piece, !!e.wall)} title={`${e.label}. Click to add it, or drag it into the room`}>
      <Likeness of={piece} /><b className="el2">{e.label}</b><span className="m el">{e.note || sizeOf(e)}</span>
    </button>
  );
}

export function Furnish() {
  const design = useStore(s => s.design), deep = useStore(s => s.deep), arrangeVines = useStore(s => s.arrangeVines), sc = activeOf(design), phone = useOnPhone();
  const [q, setQ] = useState(''), [group, setGroup] = useState('All'), row = useRef<HTMLDivElement>(null), find = q.trim().toLowerCase();
  const hasIvy = CATALOG.some(c => c.kind === 'vines' && c.group === 'Yours') || sc.objects.some(o => o.kind === 'vines');
  const chips = ['All', ...GROUPS, ...(hasIvy ? ['Hang the ivy'] : [])];
  const list = CATALOG.filter(c => (find ? `${c.label} ${c.group} ${KIND_LABEL[c.kind]} ${c.note || ''}`.toLowerCase().includes(find) : group === 'All' || c.group === group));
  useEffect(() => { row.current?.scrollTo({ left: 0 }); }, [group, find]);
  if (deep) return (
    <Tray name="Add from a link" className="deep" head={<><Back to="Furnish" />{phone ? <span className="g" /> : <h2 className="h3 g">Add something you’ve found</h2>}<Close /></>}><ProductForm backed onDone={() => act({ do: 'deep', on: false })} /></Tray>
  );
  const ivy = group === 'Hang the ivy' && !find;
  return (
    <Tray name="Furnish" className="furnish" head={
      <>
        <label className="field find"><Ico name="search" s /><input value={q} placeholder="Find a piece" aria-label="Find a piece" onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key !== 'Escape' || q) e.stopPropagation(); if (e.key === 'Escape') setQ(''); }} /></label>
        <div className="chips scrolls g" role="group" aria-label="Kinds of piece">{chips.map(c => <button key={c} type="button" className={`b${!find && group === c ? ' lens' : ''}`} aria-pressed={!find && group === c} onClick={() => { setGroup(c); setQ(''); }}>{c}</button>)}</div>
        {!phone && <button type="button" className="b sec" onClick={() => act({ do: 'deep', on: true })}><Ico name="link" s />Add from a link</button>}
        <Close />
      </>
    }>
      <div className="tiles scrolls" ref={row}>
        {phone && !ivy && <button type="button" className="tile ghost" onClick={() => act({ do: 'deep', on: true })}><Ico name="link" /><b>Add from a link</b></button>}
        {ivy ? (
          <>
            {arrangements(design.room, sc).map(a => {
              const need = Math.ceil(a.pieces.reduce((n, p) => n + vineLength({ ...p, id: a.id }), 0) / STRAND - 0.05);
              return <button key={a.id} type="button" className="tile text" disabled={!!sc.reference} onClick={() => arrangeVines(a.pieces)}><b>{a.name}</b><span className="m">{a.about}</span><span className={`m${need > STRANDS ? ' warn' : ''}`}>{count(need, 'strand')} of your {STRANDS}</span></button>;
            })}
            {sc.objects.some(o => o.kind === 'vines' && o.props.arranged) && <button type="button" className="tile ghost" onClick={() => arrangeVines([])}><Ico name="x" /><b>Take it down</b></button>}
          </>
        ) : list.map(e => <Tile key={e.id} e={e} />)}
        {!ivy && !list.length && <p className="none">Nothing called “{q.trim()}”. Use “Anything (a box)” and type its size, or <button type="button" className="ln" onClick={() => act({ do: 'deep', on: true })}>add it yourself</button>.</p>}
      </div>
    </Tray>
  );
}

function Choice({ o, was, note }: { o: Option; was: number | null; note: string }) {
  return (
    <button type="button" className={`option${o.on ? ' lens' : ''}`} role="radio" aria-checked={o.on} onClick={o.take} title={o.title}>
      <Likeness of={o.sitter} image={o.image} swatches={o.swatches} />
      <span className="g"><b className="el2">{o.title}</b><span className={`m n el${note === 'doesn’t fit' ? ' bad' : ''}`}>{[o.price != null ? money(o.price, o.price % 1 !== 0) : 'No price yet', o.on && !note ? 'in the room now' : [versus(o.price, was), note].filter(Boolean).join(', ') || o.meta].filter(Boolean).join(' · ')}</span></span>
    </button>
  );
}

export function TryOthers() {
  const design = useStore(s => s.design), trial = useStore(s => s.trial), selection = useStore(s => s.selection), keep = useStore(s => s.keepTrial), undo = useStore(s => s.undo), deep = useStore(s => s.deep);
  const { plan } = useList(), sc = activeOf(design), phone = useOnPhone(), base = trial || design, o = sc.objects.find(z => z.id === selection[0]), [at, setAt] = useState<string | null>(null);
  const themes = useMemo(() => (o ? themesFor(design, plan, base, o) : []), [design, plan, base, o]);
  const theme = themes.find(t => t.id === at) || themes[0], changed = !!trial && trial !== design;
  const before = useMemo(() => (o ? themesFor(base, plan, base, activeOf(base).objects.find(z => z.id === o.id) || o) : []), [base, plan, o?.id]);
  const start = before.find(t => t.id === theme?.id)?.options.find(x => x.on), fits = useMemo(() => new Map((theme?.options || []).map(x => [x.id, fitOf(base, x)])), [base, theme?.id, theme?.options.length]);
  if (!o || !theme) return null;
  const now = theme.options.find(x => x.on), item = plan.items.find(i => i.id === theme.id);
  if (deep) return (
    <Tray name="Add an option" className="deep" head={<><Back to={pluralOf(o.kind)} />{phone ? <span className="g" /> : <h2 className="h3 g">Another {KIND_LABEL[o.kind].toLowerCase()} to try</h2>}<Close /></>}><ProductForm item={item || { id: slotOf(o), name: o.name }} backed onDone={() => act({ do: 'deep', on: false })} /></Tray>
  );
  const buttons = changed
    ? <><button type="button" className="b" onClick={undo}>Put it back</button><button type="button" className="b pri keep" onClick={keep}><span className="el">Keep {now ? short(now.title) : 'it'}</span></button></>
    : <button type="button" className="b sec keep" onClick={shut}>Done</button>;
  return (
    <Tray name="Try others" className="try" head={
      <>
        <h2 className="h3">{themes.length > 1 ? '' : pluralOf(o.kind)}</h2>
        {themes.length > 1 && <Seg label="What to change" value={theme.id} options={themes.map((t, i) => [t.id, i ? t.name : pluralOf(o.kind)])} onChange={setAt} />}
        <span className="dim g el hint">{theme.locked || (sc.reference ? 'This is the room as it is. Plan in a copy to change it.' : 'Pick one and it goes in the room. Nothing changes until you keep it.')}</span>
        {!phone && buttons}
      </>
    } foot={phone && buttons}>
      <div className="options scrolls" role="radiogroup" aria-label={theme.name}>
        {[...theme.options].sort((a, b) => +(b.id === start?.id) - +(a.id === start?.id)).map(x => <Choice key={x.id} o={x} was={start?.price ?? null} note={x.id === start?.id ? '' : fits.get(x.id) || ''} />)}
        {!theme.locked && !sc.reference && <button type="button" className="option ghost" onClick={() => act({ do: 'deep', on: true })}><Ico name="link" />Add from a link</button>}
      </div>
    </Tray>
  );
}
const short = (t: string) => { const s = t.split(/[,|(]| [–-] /)[0].trim(); return s.length > 26 ? `${s.slice(0, 25).trim()}…` : s; };

const TARGETS: Target[] = ['all', ...WALLS, 'ceiling', 'trim'];
const targetName = (t: Target) => (t === 'all' ? 'Whole room' : t === 'ceiling' ? 'Ceiling' : t === 'trim' ? 'Trim' : WALL_NAME[t]);

export function PaintTray() {
  const design = useStore(s => s.design), trial = useStore(s => s.trial), target = useStore(s => s.target), deep = useStore(s => s.deep), keep = useStore(s => s.keepTrial), editScene = useStore(s => s.editScene), before = useStore(s => s.before);
  const sc = activeOf(design), p = sc.paint, phone = useOnPhone(), [q, setQ] = useState(''), [tier, setTier] = useState(USUAL_TIER), changed = !!trial && trial !== design;
  const current: Paint = target === 'all' ? p.walls.right : target === 'ceiling' ? p.ceiling : target === 'trim' ? p.trim : p.walls[target];
  const apply = (paint: Paint) => editScene(s => {
    if (target === 'all') for (const w of WALLS) s.paint.walls[w] = paint;
    else if (target === 'ceiling') s.paint.ceiling = paint;
    else if (target === 'trim') s.paint.trim = paint;
    else s.paint.walls[target] = paint;
  });
  const order = useMemo(() => paintOrder(design.room, p, tier), [design.room, p, tier]), wall = WALLS.find(w => w === target), part = target === 'all' ? order : wall ? paintOrder(design.room, { ...p, walls: { ...p.walls } }, tier) : null;
  const gallons = part ? (wall ? order.colours.find(c => c.walls.includes(wall))!.gallons : order.gallons) : 0, base = activeOf(trial || design).paint;
  const few = useMemo(() => { const used = [...new Map([...WALLS.map(w => base.walls[w])].map(x => [x.hex.toLowerCase(), x])).values()]; return [...used, ...FEW.map(toPaint).filter(c => !used.some(u => samePaint(u, c)))].slice(0, phone ? 11 : 12); }, [base, phone]);
  const show = (on: boolean) => { if (useStore.getState().before !== on) useStore.setState({ before: on }); };
  const held = { onPointerDown: () => show(true), onPointerUp: () => show(false), onPointerLeave: () => show(false), onPointerCancel: () => show(false), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); show(true); } }, onKeyUp: () => show(false), onBlur: () => show(false) };
  const swatch = (c: Paint) => <button key={`${c.name}${c.hex}`} type="button" className={`sw${samePaint(current, c) ? ' on' : ''}`} style={{ background: c.hex }} aria-pressed={samePaint(current, c)} aria-label={c.name} title={[c.name, c.code].filter(Boolean).join(' · ')} onClick={() => apply(c)} />;
  const buttons = changed
    ? <><button type="button" className={`b${before ? ' lens' : ''}`} aria-pressed={before} {...held}><Ico name="eye" s />{phone ? 'Before' : 'Hold to see before'}</button><button type="button" className="b pri keep" onClick={keep}><span className="el">Keep {current.name}</span></button></>
    : <button type="button" className="b sec keep" onClick={shut}>Done</button>;
  const head = (
    <>
      {deep && <Back to={phone ? '' : 'Fewer colours'} />}
      {phone || deep
        ? <label className="field pick"><select aria-label="What to paint" value={target} onChange={e => useStore.setState({ target: e.target.value as Target })}>{TARGETS.map(t => <option key={t} value={t}>{targetName(t)}</option>)}</select></label>
        : <Seg label="What to paint" value={target === 'all' ? 'all' : 'part'} options={[['part', wall || target === 'all' ? targetName(wall || 'window') : targetName(target)], ['all', 'Whole room']]} onChange={v => useStore.setState({ target: v === 'all' ? 'all' : 'window' })} />}
      <span className="g el"><b className="w">{current.name}</b>{!phone && <span className="dim hint">{sc.reference ? ' · The room as it is' : gallons ? ` · ${count(gallons, 'gallon')}, two coats, about ${money(gallons * order.tier.gal)}` : ' · Click a wall to paint it'}</span>}</span>
      {!phone && buttons}
    </>
  );
  if (!deep) return (
    <Tray name="Paint" className="paint" head={head} foot={phone && buttons}>
      <div className="swrow">{few.map(swatch)}<button type="button" className="b ghost" aria-label="All colours" onClick={() => act({ do: 'deep', on: true })}><Ico name="search" s />{!phone && 'All colours'}</button></div>
    </Tray>
  );
  const find = q.trim().toLowerCase(), list = find ? COLOURS.filter(c => `${c.name} ${c.code}`.toLowerCase().includes(find)) : COLOURS;
  const title = `${order.tier.name} ${p.finish}: ${order.colours.map(c => `${c.gallons} gal ${c.paint.name}`).join(' + ')}, with supplies`, Cost = HOME.connector?.Paint;
  return (
    <Tray name="All colours" className="deep paint" head={head} foot={phone && buttons}>
      <div className="cols">
        <div className="stack">
          <label className="field"><Ico name="search" s /><input value={q} placeholder={`Search ${[COLOURS.length, BRAND, 'colours'].filter(Boolean).join(' ')}`} aria-label="Search a colour’s name or code" onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key !== 'Escape' || q) e.stopPropagation(); if (e.key === 'Escape') setQ(''); }} /></label>
          {!list.length && <p className="none">No {BRAND && `${BRAND} `}colour called “{q.trim()}”. Try part of its name, or pick any colour on the right.</p>}
          {FAMILIES.map(([f, name]) => { const cs = list.filter(c => c.family === f); return cs.length ? <div key={f}><h3 className="m">{name}</h3><div className="swatches">{cs.map(c => swatch(toPaint(c)))}</div></div> : null; })}
        </div>
        <div className="stack">
          <Color value={/^#[0-9a-f]{6}$/i.test(current.hex) ? current.hex : '#888888'} onChange={v => apply({ hex: v, name: `Custom ${v.toUpperCase()}` })} label="Any other colour" />
          <Seg full label="Finish" value={p.finish} options={[['flat', 'Flat'], ['eggshell', 'Eggshell'], ['satin', 'Satin']]} onChange={v => editScene(s => { s.paint.finish = v; })} />
          {current.lrv != null && <p className="m">{[current.brand, current.code].filter(Boolean).join(' ') || current.name} reflects about {current.lrv}% of the light that lands on it.</p>}
          <div className="box">
            <h3 className="h3">What to buy</h3>
            {order.colours.map((c, i) => <div className="row" key={i}><i className="chip" style={{ background: c.paint.hex }} /><span className="g">{c.paint.name}<span className="m"> · {c.walls.length === 4 ? 'all four walls' : c.walls.map(w => WALL_NAME[w].replace(' wall', '').toLowerCase()).join(', ')}, {Math.round(c.sqft)} sq ft</span></span><span className="n">{c.gallons} gal</span></div>)}
            <Seg full label="Paint line" value={tier} options={TIERS.map(t => [t.id, `${t.name.replace(`${BRAND} `, '')} ${money(t.gal)}`] as [string, string])} onChange={setTier} />
            <div className="row"><span className="g dim">Paint, {order.gallons} gal</span><span className="n">{money(order.paintCost, true)}</span></div>
            <div className="row"><span className="g dim" title={SUPPLIES.map(s => `${s.name} ${money(s.price, true)}`).join('\n')}>Roller, brush, tape, cloth, spackle</span><span className="n">{money(order.supplies, true)}</span></div>
            <div className="row"><b className="g w">Before tax</b><b className="n w">{money(order.total, true)}</b></div>
            {Cost && <Cost title={title} total={order.total} />}
          </div>
          <p className="m">A screen can’t match a wall. Get down to two or three colours here, then buy sample pots ({money(SAMPLE, true)} each) and look at them on the wall in the morning and at night. Prices are {PRICED}{PAINT_STORE ? `, at ${PAINT_STORE}` : ''}.</p>
        </div>
      </div>
    </Tray>
  );
}

const TIMES: [string, Partial<LightState>][] = [
  ['Morning', { studio: false, sun: true, hour: 9, fan: false, blinds: [0, 0] }],
  ['Evening', { studio: false, sun: true, hour: 17.5, fan: true, kelvin: 3000, tint: null, brightness: 0.8, blinds: [0, 0] }],
  ['Night', { studio: false, sun: true, hour: 22, fan: true, kelvin: 2700, tint: null, brightness: 0.75, blinds: [1, 1] }],
];
const TINTS: [string, string][] = [['#8A6CFF', 'Violet'], ['#45CFFF', 'Cyan'], ['#FF4FB8', 'Pink'], ['#7FE3C4', 'Mint'], ['#4C6BFF', 'Blue'], ['#FF5A6E', 'Red']];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const shade = (v: number) => (v === 0 ? 'Up' : v === 1 ? 'Down' : `${Math.round(v * 100)}% down`);
const same = (a: unknown, b: unknown) => (Array.isArray(a) ? a.every((v, i) => v === (b as unknown[])[i]) : a === b);

export function LightTray() {
  const design = useStore(s => s.design), editScene = useStore(s => s.editScene), edit = useStore(s => s.edit), deep = useStore(s => s.deep), remote = useStore(s => s.remote);
  const sc = activeOf(design), l = sc.light, room = design.room, phone = useOnPhone(), hour = l.sun ? l.hour : l.hour >= 5 && l.hour <= 21 ? 22 : l.hour;
  const set = (v: Partial<LightState>, undo: Undo = 'step') => editScene(s => { Object.assign(s.light, v); }, undo);
  const day = dayAt(room.lat, l.month), { az, el } = sunAt(room.lat, l.month, hour), reaches = el > 0 && sunDir(az, el, room.facing)[2] < -0.05;
  const lamps = sc.objects.filter(o => o.kind === 'lamp' || o.kind === 'floorLamp'), on = lamps.filter(o => o.props.on).length + (l.fan ? 1 : 0);
  const sky = l.studio ? 'Even white light, for comparing colours fairly.' : el <= 0 ? `The sun is down. ${on ? 'Only the lamps are on.' : 'Every lamp is off.'}` : reaches ? 'The sun shines in through the window.' : 'Daylight from the window, but no direct sun.';
  const is = (v: Partial<LightState>) => !l.studio && Object.entries(v).every(([k, x]) => same(x, l[k as keyof LightState]));
  const month = <label className="field pick"><select aria-label="Month" value={l.month} onChange={e => set({ month: +e.target.value })}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></label>;
  const times = <div className="chips" role="group" aria-label="Times of day">{TIMES.map(([name, v]) => <button key={name} type="button" className={`b${is(v) ? ' lens' : phone ? ' sec' : ''}`} aria-pressed={is(v)} onClick={() => set(v)}>{name}</button>)}</div>;
  const head = (
    <>
      <b className="h2 n clock">{l.studio ? 'Studio' : clock(hour)}</b>
      {phone ? <span className="g" /> : <span className="dim g el hint">{sky}</span>}
      {!phone && times}
      {!phone && month}
      <button type="button" className={`b ic${deep ? ' lens' : ''}`} aria-expanded={deep} aria-label="More about the light" title="Warmth, colour, shades" onClick={() => act({ do: 'deep', on: !deep })}><Ico name="more" /></button>
      <Close />
    </>
  );
  const pct = (h: number) => `${(h / 24) * 100}%`, sunrise = clock(day.rise), sunset = clock(day.set), dusk = 0.8;
  const stops = [[0, '#16142E'], [day.rise - dusk, '#1C1A3A'], [day.rise, '#5B6FA8'], [day.rise + 1.6, '#A9D3EE'], [12, '#F4F7FA'], [day.set - 1.6, '#A9D3EE'], [day.set, '#7B6BB4'], [day.set + dusk, '#1C1A3A'], [24, '#16142E']];
  const need = 3 + lamps.length, bulbs = remote?.items.find(i => HOME.opens[i.id] === 'light'), pack = bulbs?.options.find(o => o.id === bulbs.pick), packSize = pack ? +(pack.title.match(/(\d+)\s*-?\s*pack/i)?.[1] || 0) : 0, owned = lamps.filter(o => o.slot && HOME.ownBulb.has(o.slot)).length;
  return (
    <Tray name="Light" className={deep ? 'deep light' : 'light'} head={head}>
      <div className="day">
        <input type="range" min={0} max={24} step={0.25} value={hour} aria-label="Time of day" aria-valuetext={clock(hour)} style={{ '--day': `linear-gradient(90deg, ${stops.map(([h, c]) => `${c} ${pct(h as number)}`).join(', ')})` } as React.CSSProperties} onChange={e => set({ hour: +e.target.value, sun: true, studio: false }, { join: 'hour' })} onKeyDown={e => { if (e.key !== 'Escape') e.stopPropagation(); }} />
        <div className="marks m n" aria-hidden="true"><span style={{ left: pct(day.rise) }}>{phone ? sunrise : `Sunrise ${sunrise}`}</span><span style={{ left: '50%' }}>Noon</span><span style={{ left: pct(day.set) }}>{phone ? sunset : `Sunset ${sunset}`}</span></div>
      </div>
      {phone && times}
      {phone && !deep && <p className="m pad">{sky} Tap a lamp in the room to switch it.</p>}
      {deep && (
        <div className="cols three">
          <div className="stack">
            <h3 className="h3">Lamps</h3>
            <Slider label="Warmth" className="kelvin" value={l.kelvin} min={2000} max={6500} step={100} show={v => `${v}K${v <= 2900 ? ', warm' : v >= 5000 ? ', cool' : ''}`} onChange={v => set({ kelvin: v, tint: null, studio: false }, { join: 'k' })} />
            <Slider label="Brightness" value={l.brightness} min={0.1} max={1} step={0.05} show={v => `${Math.round(v * 100)}%`} onChange={v => set({ brightness: v, studio: false }, { join: 'br' })} />
            <div className="row wrap"><button type="button" aria-pressed={!l.tint} className={`b${!l.tint ? ' lens' : ' sec'}`} onClick={() => set({ tint: null })}>White</button>{TINTS.map(([t, name]) => <button key={t} type="button" aria-pressed={l.tint === t} className={`sw small${l.tint === t ? ' on' : ''}`} style={{ background: t }} title={name} aria-label={`${name} light`} onClick={() => set({ tint: t, fan: true, studio: false })} />)}</div>
          </div>
          <div className="stack">
            <h3 className="h3">Window</h3>
            <Slider label="Left shade" value={l.blinds[0]} min={0} max={1} step={0.05} show={shade} onChange={v => set({ blinds: [v, l.blinds[1]] }, { join: 'b0' })} />
            <Slider label="Right shade" value={l.blinds[1]} min={0} max={1} step={0.05} show={shade} onChange={v => set({ blinds: [l.blinds[0], v] }, { join: 'b1' })} />
            {phone && month}
            <Num value={room.facing} onChange={v => edit(d => { d.room.facing = ((v % 360) + 360) % 360; d.room.facingKnown = true; })} pre={`Faces ${compassName(room.facing)}`} unit="°" step={5} digits={0} label="Which way the window faces" />
          </div>
          <div className="stack">
            <h3 className="h3">Switches</h3>
            <Switch label="Studio light" about="Even and white, for judging paint" on={l.studio} onChange={v => set({ studio: v })} />
            <Switch label="Fan lights" on={l.fan} onChange={v => set({ fan: v, studio: false })} />
            {lamps.map(o => <Switch key={o.id} label={o.name} on={!!o.props.on} onChange={v => useStore.getState().patchObj(o.id, {}, { on: v })} />)}
            <p className="m">{count(need, 'bulb')}: 3 in the fan{lamps.length ? ` and ${lamps.length} in ${lamps.length === 1 ? 'a lamp' : 'lamps'}` : ''}.{packSize ? ` The ${packSize}-pack on your list ${need > packSize ? 'isn’t enough' : `leaves ${packSize - need} spare`}.` : ''}{owned ? ` ${owned === 1 ? 'One lamp has its' : `${owned} lamps have their`} bulb already.` : ''}</p>
          </div>
        </div>
      )}
    </Tray>
  );
}

export function CompareTray() {
  const design = useStore(s => s.design), id = useStore(s => s.view.compare), remote = useStore(s => s.remote), setView = useStore(s => s.setView), edit = useStore(s => s.edit), phone = useOnPhone();
  const sc = activeOf(design), other = design.scenarios.find(s => s.id === id);
  const seen = useMemo(() => {
    if (!other) return null;
    const a = verdictOf(design.room, sc), b = verdictOf(design.room, other), cost = (active: string) => listOf({ ...design, activeId: active }, remote).then.expected, was = cost(sc.id), now = cost(other.id);
    return [
      { label: 'Cost', from: money(was), to: was === now ? 'the same' : money(now), better: was === now ? null : now < was },
      { label: 'To fix', from: `${a.fix.length}`, to: a.fix.length === b.fix.length ? 'the same' : `${b.fix.length}`, better: a.fix.length === b.fix.length ? null : b.fix.length < a.fix.length },
      ...changes(a.all, b.all),
    ];
  }, [design, sc, other, remote]);
  if (!other || !seen) return null;
  const leave = () => act({ do: 'compare', on: false }), use = () => { leave(); edit(d => { d.activeId = other.id; }, 'none'); };
  const buttons = <><button type="button" className="b" onClick={leave}>Stay here</button><button type="button" className="b pri keep" onClick={use}><span className="el">Use {other.name}</span></button></>;
  return (
    <Tray name="What changes" className="compare" head={
      <>
        <h2 className="h3">What changes</h2>
        <label className="field pick g"><select aria-label="Compare with" value={other.id} onChange={e => setView({ compare: e.target.value })}>{design.scenarios.filter(s => s.id !== sc.id).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        {!phone && buttons}
      </>
    } foot={phone && buttons}>
      <div className="cards scrolls n">{seen.map(c => <div key={c.label} className="card"><span className="m">{c.label}</span><span className="el"><span className="dim">{c.from} → </span><b className={c.better ? 'good' : 'w'}>{c.to}</b></span></div>)}</div>
    </Tray>
  );
}
