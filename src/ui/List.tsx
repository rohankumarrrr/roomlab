import { useMemo, useState } from 'react';
import { HOME } from '../home';
import { isCableItem } from '../model/cables';
import { inches, money } from '../model/geom';
import { choiceOf, isFinal, NOW, OWN, STAGE_LABEL } from '../model/plan';
import type { Line } from '../model/plan';
import type { Obj } from '../model/types';
import { activeOf, specKey, useStore } from '../store';
import { Ico, Num, Seg } from './kit';
import { ProductForm } from './Link';
import { Likeness } from './Likeness';
import { themeOf } from './options';
import { backOut, SidePanel } from './Panel';
import { act, open, piecesOf, useList } from './use';
import { Ways } from './Ways';

function goInto(id: string, pieces: Obj[]) {
  const st = useStore.getState();
  act({ do: 'deep', on: true });
  useStore.setState({ line: id });
  st.select(pieces.map(o => o.id));
}

function Row({ line, note }: { line: Line; note?: string }) {
  const design = useStore(s => s.design), sc = activeOf(design), pieces = piecesOf(sc, line.id), o = pieces[0], theme = useMemo(() => themeOf(design, sc, line), [design, sc, line]), on = theme.options.find(x => x.on);
  const word = note ?? (line.stage === 'guess' || line.stage === 'options' ? STAGE_LABEL[line.stage] : line.stage === 'bought' && line.paid?.date ? line.paid.date : HOME.connector?.paidBy(line) || '');
  return (
    <button type="button" className="line" title={line.name} onClick={() => goInto(line.id, pieces)}>
      <Likeness small of={o || on?.sitter || null} image={on?.image} swatches={on?.swatches} />
      <span className="g"><span className="w el">{line.name}{pieces.length > 1 ? `, ${pieces.length}` : ''}</span></span>
      {word && <span className={`m${line.stage === 'bought' ? ' good' : ''}`}>{word}</span>}
      <span className="n">{line.stage === 'have' ? '' : line.amount || line.stage !== 'picked' ? money(line.amount) : 'No price'}</span>
      <Ico name="next" s />
    </button>
  );
}
function Group({ title, lines, note }: { title: string; lines: Line[]; note?: string }) {
  return lines.length ? <section className="group"><h3 className="m">{title}</h3>{lines.map(l => <Row key={l.id} line={l} note={note} />)}</section> : null;
}

function Overview() {
  const { then, now, loose, remote } = useList(), design = useStore(s => s.design), edit = useStore(s => s.edit), sc = activeOf(design), [budget, setBudget] = useState(false), Top = HOME.connector?.ListTop;
  const is = (...of: Line['stage'][]) => then.items.filter(l => of.includes(l.stage)), part = (v: number) => `${Math.min(100, Math.max(0, (v / (then.cap || then.expected || 1)) * 100))}%`;
  const under = then.cap == null ? '' : then.over > 0 ? ` ${money(then.over)} over your ${money(then.cap)}.` : ` ${money(-then.over)} under your ${money(then.cap)}.`;
  const some = then.items.length + loose.length > 0;
  return (
    <SidePanel name="List" head={<><p className="fig">{money(then.expected)}</p><p className={then.over > 0 ? 'bad' : 'dim'}>{then.expected ? `${money(then.remaining)} left to buy.${under}` : some ? 'Nothing here has a price yet.' : 'Nothing in this layout yet.'}</p></>}
      foot={<><button type="button" className="b sec g" onClick={() => open('furnish')}><Ico name="plus" s />Add a thing</button><button type="button" className="b sec g" onClick={() => open('sheet')}><Ico name="page" s />Open as a page</button></>}>
      {then.expected > 0 && <div className={`meter${then.over > 0 ? ' over' : ''}`} aria-hidden="true"><i style={{ width: part(then.bought) }} /><i className="rest" style={{ width: part(then.expected - then.bought) }} /></div>}
      {Top && <Top now={now} then={then} locked={!!sc.reference} />}
      <Group title="To buy" lines={is('picked', 'options', 'guess')} />
      <Group title="Bought" lines={is('bought')} />
      <Group title="Already yours" lines={is('have')} />
      {remote && <Group title={`In the room, not on ${HOME.connector!.name}’s list`} lines={loose} note="" />}
      {!some && <p className="none">Add a piece from Furnish and it shows up here.</p>}
      {!remote && some && (budget || design.budget != null
        ? <div className="row pad"><span className="g dim">Your budget</span><div className="short"><Num value={design.budget || 0} pre="$" unit="" step={50} min={0} digits={0} label="Your budget" onChange={v => edit(d => { if (v) d.budget = v; else delete d.budget; })} /></div></div>
        : <button type="button" className="ln pad" onClick={() => setBudget(true)}>Set a budget</button>)}
    </SidePanel>
  );
}

const GOT: ['buy' | 'bought' | 'have', string][] = [['buy', 'To buy'], ['bought', 'Bought'], ['have', 'Already yours']];
function Item({ line, own }: { line: Line; own: boolean }) {
  const design = useStore(s => s.design), select = useStore(s => s.select), selection = useStore(s => s.selection), placeItem = useStore(s => s.placeItem), removeDraft = useStore(s => s.removeDraft), setPrice = useStore(s => s.setPrice), setGot = useStore(s => s.setGot), setSpec = useStore(s => s.setSpec), say = useStore(s => s.say);
  const sc = activeOf(design), pieces = piecesOf(sc, line.id), theme = themeOf(design, sc, line), [adding, setAdding] = useState(false), choice = choiceOf(line, sc.choices), key = specKey(line.id, choice || ''), spec = choice && choice !== NOW ? design.specs[key] : null;
  const locked = !!theme.locked || !!sc.reference, goes = HOME.opens[line.id], fits = !HOME.noShape.has(line.id) && !isCableItem(line) && !goes, Note = HOME.connector?.ItemNote, Piece = HOME.connector?.Piece, one = pieces[0], showing = theme.options.find(x => x.on);
  const drop = (id: string, title: string) => { removeDraft(line.id, id); say(`Took “${title}” off the list.`, 'info', { label: 'Undo', run: () => useStore.getState().undo() }); };
  return (
    <SidePanel name={line.name} back={{ to: 'List', go: backOut }} title={line.name}>
      <p className="dim">{line.stage === 'bought' ? `Bought for ${money(line.paid!.amount, true)}${line.paid!.date ? ` on ${line.paid!.date}` : ''}, so it’s settled.` : line.stage === 'have' ? 'Already yours, so it costs nothing.' : line.stage === 'guess' ? `Nothing chosen yet: ${money(line.amount)} is a guess.` : `${money(line.amount, true)}${line.tax + line.ship > 0 ? ` with ${money(line.tax + line.ship, true)} of tax and shipping` : ''}.`}{line.note ? ` ${line.note}` : ''}</p>
      {own && one && !sc.reference && (
        <div className="stack">
          <Seg full label="Do you have it?" value={line.stage === 'bought' ? 'bought' : line.stage === 'have' ? 'have' : 'buy'} options={GOT} onChange={v => setGot(line.id, v)} />
          {line.stage !== 'have' && <Num value={showing?.price || 0} pre="Price $" unit="" step={5} min={0} label="Its price" onChange={v => setPrice(line.id, v || null)} />}
          {one.props.link && <a className="b sec" href={one.props.link} target="_blank" rel="noreferrer"><Ico name="link" s />Product page</a>}
        </div>
      )}
      {goes && !sc.reference && <button type="button" className="b sec wide" onClick={() => open(goes)}><Ico name={goes === 'paint' ? 'paint' : 'sun'} s />{goes === 'paint' ? 'Choose the colours' : 'Set the light'}</button>}
      {theme.options.length > 0 && !(own && theme.options.length === 1) && (
        <section className="group" role="radiogroup" aria-label={`Options for ${line.name}`}>
          <h3 className="m">{theme.locked ? 'What you bought' : 'Options'}</h3>
          {theme.options.map(o => (
            <div key={o.id} className="pickrow">
              <button type="button" className={`option${o.on ? ' lens' : ''}`} role="radio" aria-checked={o.on} disabled={locked && !o.on} onClick={o.take} title={o.title}>
                <Likeness small of={o.sitter} image={o.image} swatches={o.swatches} />
                <span className="g"><b className="el">{o.title}</b><span className="m el">{[o.price != null ? (o.id === OWN ? '' : money(o.price, o.price % 1 !== 0)) : 'No price yet', o.meta].filter(Boolean).join(' · ')}</span></span>
              </button>
              {o.url && <a className="b ic" href={o.url} target="_blank" rel="noreferrer" aria-label={`Product page for ${o.title}`} title="Product page"><Ico name="link" s /></a>}
              {o.mine && !locked && <button type="button" className="b ic" onClick={() => drop(o.id, o.title)} aria-label={`Take ${o.title} off the list`} title="Take it off the list"><Ico name="trash" s /></button>}
            </div>
          ))}
        </section>
      )}
      {spec && !spec.target && spec.dims === 'estimate' && !locked && (
        <div className="box">
          <p className="warn">Its size is a guess. Type the real one and it’s remembered.</p>
          <div className="grid3"><Num pre="W" label="Width" value={spec.w} min={0.1} onChange={w => setSpec(key, { w })} /><Num pre="D" label="Depth" value={spec.d} min={0.05} onChange={d => setSpec(key, { d })} /><Num pre="H" label="Height" value={spec.h} min={0.05} onChange={h => setSpec(key, { h })} /></div>
        </div>
      )}
      {choice && <Ways item={line.id} opt={choice} />}
      {Note && <Note item={line} />}
      {!locked && !isFinal(line) && (adding ? <div className="box"><ProductForm item={line} onDone={() => setAdding(false)} /></div> : <button type="button" className="b sec wide" onClick={() => setAdding(true)}><Ico name="link" s />Add an option from a link</button>)}
      {fits && (
        <section className="group">
          <h3 className="m">In the room</h3>
          {pieces.map(o => <button key={o.id} type="button" className={`line${selection.includes(o.id) ? ' lens' : ''}`} aria-pressed={selection.includes(o.id)} onClick={() => select(selection.includes(o.id) && selection.length === 1 ? [] : [o.id])}><span className="g w el">{o.name}</span><span className="m n">{inches(o.w)} × {inches(o.wall ? o.h : o.d)}</span></button>)}
          {!pieces.length && (sc.reference ? <p className="none">It isn’t in the room as it is.</p> : <button type="button" className="b sec wide" onClick={() => placeItem(line.id)}><Ico name="plus" s />Put it in the room</button>)}
        </section>
      )}
      {own && Piece && one && <Piece o={one} />}
    </SidePanel>
  );
}

export function List() {
  const deep = useStore(s => s.deep), line = useStore(s => s.line), { then, loose, remote } = useList();
  const mine = loose.find(l => l.id === line), found = then.items.find(l => l.id === line) || mine;
  return deep && found ? <Item key={found.id} line={found} own={!remote || !!mine} /> : <Overview />;
}
