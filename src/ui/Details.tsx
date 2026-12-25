import { HOME } from '../home';
import { KIND_LABEL } from '../model/catalog';
import { aabb, money, norm360, wallFrame } from '../model/geom';
import type { WallId } from '../model/types';
import { WALL_NAME, WALLS } from '../model/types';
import { activeOf, specKey, useStore } from '../store';
import { Ico, Num, Text } from './kit';
import { Look } from './Look';
import { SidePanel } from './Panel';
import { open, useChecks } from './use';
import { Ways } from './Ways';

export function Details() {
  const design = useStore(s => s.design), selection = useStore(s => s.selection), patchObj = useStore(s => s.patchObj), copy = useStore(s => s.duplicateSelected), remove = useStore(s => s.removeSelected), turn = useStore(s => s.rotateSelected), checks = useChecks();
  const sc = activeOf(design), room = design.room, o = sc.objects.find(z => z.id === selection[0]), Piece = HOME.connector?.Piece;
  if (!o) return null;
  const parent = o.on ? sc.objects.find(z => z.id === o.on) : null, b = o.wall ? null : aabb(o), f = o.wall ? wallFrame(room, o.wall) : null, wrong = checks.fix.filter(c => c.ids?.includes(o.id)), many = selection.length > 1, hung = sc.objects.every(z => z.wall || !selection.includes(z.id));
  return (
    <SidePanel name={o.name} title={o.name}>
      <div className="row wrap">
        <button type="button" className="b sec" data-opens="try" onClick={() => open('try')}><Ico name="swap" s />Try others</button>
        <button type="button" className="b ic" disabled={hung} onClick={() => turn(90)} aria-label="Turn" title="Turn it 90° (R)"><Ico name="turn" /></button>
        <button type="button" className="b ic" onClick={copy} aria-label="Duplicate" title="Duplicate (⌘D)"><Ico name="copy" /></button>
        <button type="button" className="b ic" onClick={remove} aria-label="Remove" title="Remove (⌫). Undo brings it back."><Ico name="trash" /></button>
      </div>
      {many && <p className="m">This is about {o.name} only. Turn, duplicate and remove act on everything picked.</p>}
      {wrong.map(c => <button key={c.id} type="button" className={`fixcard what ${c.level === 'fail' ? 'bad' : 'look'}`} onClick={() => open('fit')}><b className="w">{c.title}</b><span className="dim">{c.detail}</span></button>)}
      <section className="stack">
        <h3 className="h3">Name</h3>
        <Text value={o.name} onChange={name => patchObj(o.id, { name })} label="Its name" />
        {o.props.link && <p className="m"><a href={o.props.link} target="_blank" rel="noreferrer">Product page</a>{o.props.price ? `, ${money(o.props.price, true)}${o.props.store ? ` at ${o.props.store}` : ''}` : ''}</p>}
        {parent && <p className="m">It stands on {parent.name} and moves with it.</p>}
      </section>
      <section className="stack">
        <h3 className="h3">Size</h3>
        <div className="grid3">
          <Num pre="W" label="Width" value={o.w} onChange={w => patchObj(o.id, { w })} min={0.1} />
          <Num pre={o.wall ? 'Out' : 'D'} label={o.wall ? 'How far it stands out' : 'Depth'} value={o.d} onChange={d => patchObj(o.id, { d })} min={0.05} />
          <Num pre="H" label="Height" value={o.h} onChange={h => patchObj(o.id, { h })} min={0.05} />
        </div>
        {o.slot && o.opt && design.specs[specKey(o.slot, o.opt)]?.dims === 'estimate' && <p className="m look">This size is a guess. Type the real one and it’s remembered.</p>}
      </section>
      <section className="stack">
        <h3 className="h3">Place</h3>
        {b && (
          <div className="kv">
            <span>From the left wall</span><Num label="From the left wall" value={b.x0} onChange={v => patchObj(o.id, { x: o.x + (v - b.x0) })} />
            <span>From the window wall</span><Num label="From the window wall" value={b.z0} onChange={v => patchObj(o.id, { z: o.z + (v - b.z0) })} />
            <span>Turned</span><Num label="Turned" value={o.rot} unit="°" step={15} onChange={v => patchObj(o.id, { rot: norm360(v) })} />
          </div>
        )}
        {f && (
          <div className="kv">
            <span>Wall</span><label className="field pick"><select aria-label="Wall" value={o.wall} onChange={e => patchObj(o.id, { wall: e.target.value as WallId, u: Math.min(o.u!, wallFrame(room, e.target.value as WallId).len - o.w / 2) })}>{WALLS.map(w => <option key={w} value={w}>{WALL_NAME[w].replace(' wall', '')}</option>)}</select></label>
            <span>From the wall’s left end</span><Num label="From the wall’s left end" value={o.u! - o.w / 2} onChange={v => patchObj(o.id, { u: v + o.w / 2 })} />
            <span>Bottom above the floor</span><Num label="Bottom above the floor" value={o.v! - o.h / 2} onChange={v => patchObj(o.id, { v: v + o.h / 2 })} />
          </div>
        )}
      </section>
      {o.slot && o.opt && <Ways item={o.slot} opt={o.opt} />}
      <section className="stack" aria-label={`How the ${KIND_LABEL[o.kind].toLowerCase()} looks`}><Look o={o} /></section>
      {Piece && <Piece o={o} />}
    </SidePanel>
  );
}
