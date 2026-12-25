import { useMemo } from 'react';
import { HOME } from '../home';
import { checksOf } from '../model/checks';
import { aabb, corners, feet, inches, matOnFloor, money, openings } from '../model/geom';
import { pickOf } from '../model/plan';
import type { Line } from '../model/plan';
import { paintOrder } from '../model/paints';
import type { Obj, RoomSpec, Scenario } from '../model/types';
import { WALL_NAME } from '../model/types';
import { activeOf, useStore } from '../store';
import { notOnTheirList, shut, useList } from './use';

const FILL: Record<string, string> = { bed: '#e8e4da', rug: '#f3f1ec', standingDesk: '#ead9c2', desk: '#e2ddd6', chair: '#d9d9de', walkingPad: '#d2d2d6', nightstand: '#e0d6cc', dresser: '#e0d6cc', bookshelf: '#e0d6cc' };

function Plan({ room, sc, floor }: { room: RoomSpec; sc: Scenario; floor: Obj[] }) {
  const W = room.width, D = room.depth, cd = room.closet.depth, pad = 22;
  const ops = openings(room), win = ops.find(o => o.id === 'window')!, closet = ops.find(o => o.id === 'closet')!, door = ops.find(o => o.id === 'door')!;
  const hx = W - door.u1, R = door.u1 - door.u0, cx0 = W - closet.u1, cx1 = W - closet.u0;
  const wall = { stroke: '#1b1b1f', strokeWidth: 2.4, strokeLinecap: 'square' as const };
  const pts = (o: Obj) => (o.kind === 'rug' ? matOnFloor(o) : corners(o)).map(p => p.join(',')).join(' ');
  return (
    <svg viewBox={`${-pad} ${-pad} ${W + 2 * pad} ${D + cd + 2 * pad}`} className="plan" role="img" aria-label="Floor plan">
      <rect x={0} y={0} width={W} height={D} fill="#fff" />
      <rect x={cx0 - 3} y={D} width={cx1 - cx0 + 6} height={cd} fill="none" stroke="#1b1b1f" strokeWidth={0.8} strokeDasharray="3 2" />
      <text x={(cx0 + cx1) / 2} y={D + cd / 2 + 2} textAnchor="middle" fontSize={5.5} fill="#555">Closet · {inches(closet.u1 - closet.u0)} opening</text>
      {[...floor].sort((a, b) => (a.kind === 'rug' ? -1 : 0) - (b.kind === 'rug' ? -1 : 0)).map(o => <polygon key={o.id} points={pts(o)} fill={FILL[o.kind] || '#e6e6ea'} stroke="#444" strokeWidth={0.6} />)}
      {floor.map((o, i) => (
        <g key={o.id}>
          <circle cx={o.x} cy={o.z} r={4.4} fill="#1b1b1f" />
          <text x={o.x} y={o.z + 2} textAnchor="middle" fontSize={5.4} fill="#fff" fontWeight={600}>{i + 1}</text>
        </g>
      ))}
      {sc.objects.filter(o => o.wall).map(o => {
        const u0 = o.u! - o.w / 2, u1 = o.u! + o.w / 2, n = 1.4;
        const at = (u: number): [number, number] => o.wall === 'window' ? [u, n] : o.wall === 'door' ? [W - u, D - n] : o.wall === 'left' ? [n, D - u] : [W - n, u];
        const [a, b] = [at(u0), at(u1)];
        return <line key={o.id} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#6a4cf0" strokeWidth={1.6} />;
      })}
      <line x1={0} y1={0} x2={win.u0} y2={0} {...wall} /><line x1={win.u1} y1={0} x2={W} y2={0} {...wall} />
      <line x1={win.u0} y1={-1} x2={win.u1} y2={-1} stroke="#1b1b1f" strokeWidth={0.6} /><line x1={win.u0} y1={1} x2={win.u1} y2={1} stroke="#1b1b1f" strokeWidth={0.6} />
      <line x1={0} y1={0} x2={0} y2={D} {...wall} /><line x1={W} y1={0} x2={W} y2={D} {...wall} />
      <line x1={0} y1={D} x2={hx} y2={D} {...wall} /><line x1={hx + R} y1={D} x2={cx0} y2={D} {...wall} /><line x1={cx1} y1={D} x2={W} y2={D} {...wall} />
      <line x1={hx} y1={D} x2={hx} y2={D - R} stroke="#1b1b1f" strokeWidth={1} />
      <path d={`M ${hx + R} ${D} A ${R} ${R} 0 0 0 ${hx} ${D - R}`} fill="none" stroke="#777" strokeWidth={0.6} strokeDasharray="2 2" />
      <circle cx={W / 2} cy={D / 2} r={room.fan.hub + room.fan.blade} fill="none" stroke="#999" strokeWidth={0.5} strokeDasharray="1.5 2.5" />
      <text x={W / 2} y={-9} textAnchor="middle" fontSize={6.5} fill="#1b1b1f">{inches(W)} ({feet(W)}) · window wall</text>
      <text x={-9} y={D / 2} textAnchor="middle" fontSize={6.5} fill="#1b1b1f" transform={`rotate(-90 ${-9} ${D / 2})`}>{inches(D)} ({feet(D)}) · left wall</text>
      <text x={W / 2} y={-2.5} textAnchor="middle" fontSize={4.6} fill="#777">window {inches(win.u1 - win.u0)}</text>
    </svg>
  );
}

export function Sheet() {
  const design = useStore(s => s.design), { then, loose, remote } = useList(), Foot = HOME.connector?.SheetFoot;
  const sc = activeOf(design), room = design.room;
  const floor = sc.objects.filter(o => !o.wall && !o.on), onTop = sc.objects.filter(o => !o.wall && o.on), walls = sc.objects.filter(o => o.wall);
  const checks = useMemo(() => checksOf(room, sc).filter(c => c.level !== 'ok'), [room, sc]);
  const order = useMemo(() => paintOrder(room, sc.paint), [room, sc.paint]);
  const today = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const [lines, others] = [then.items, loose].map(all => all.filter(l => l.stage !== 'have'));
  const WORD: Record<string, string> = { top: 'desktop', frame: 'frame', color: 'colour' };
  const ways = (item: string) => [...new Set(sc.objects.filter(o => o.slot === item).flatMap(o => Object.entries(o.props).filter(([k, v]) => /Name$/.test(k) && typeof v === 'string' && v).map(([k, v]) => `${WORD[k.replace(/Name$/, '')] || k.replace(/Name$/, '')}: ${v}`)))].join(', ');
  const row = (l: Line) => { const o = pickOf(l); return (
    <tr key={l.id}><td>{l.name}</td>
      <td>{l.stage === 'bought' ? `Bought ${l.paid!.date}`.trim() : o ? (o.url ? <a href={o.url}>{o.title}</a> : o.title) : 'Nothing chosen: a guess'}{ways(l.id) && <span className="fine" style={{ display: 'block', margin: 0 }}>{ways(l.id)}</span>}</td>
      <td>{l.stage === 'bought' ? '' : o ? o.store || '' : ''}</td><td className="r">{money(l.amount, true)}</td></tr>
  ); };
  return (
    <div className="sheet-wrap" role="dialog" aria-modal="true" aria-label={`Printable sheet for ${sc.name}`}>
      <div className="sheet-bar noprint">
        <b className="g el w" title={sc.name}>{sc.name}</b>
        <button type="button" className="b pri" autoFocus onClick={() => window.print()}>Print or save as PDF</button>
        <button type="button" className="b sec" onClick={shut} title="Close (Esc)">Close</button>
      </div>
      <div className="sheet">
        <header>
          <h1>{sc.name}</h1>
          <p>{today} · room {inches(room.width)} × {inches(room.depth)}, {inches(room.wallHeight + room.crown)} to the ceiling · measured by hand, good to ±{inches(room.tol)}
            {then.cap != null ? ` · ${money(then.expected)} of ${money(then.cap)}` : ''}</p>
        </header>
        <div className="sheet-cols">
          <Plan room={room} sc={sc} floor={floor} />
          <div>
            <h2>Where each piece goes</h2>
            <table>
              <thead><tr><th>#</th><th>Piece</th><th>Size (W × D × H)</th><th>From left wall</th><th>From window wall</th><th>Turned</th></tr></thead>
              <tbody>
                {floor.map((o, i) => { const r = aabb(o); return (
                  <tr key={o.id}><td>{i + 1}</td><td>{o.name}</td><td>{inches(o.w)} × {inches(o.d)} × {inches(o.h)}</td><td>{inches(r.x0)}</td><td>{inches(r.z0)}</td><td>{Math.round(o.rot)}°</td></tr>
                ); })}
              </tbody>
            </table>
            <p className="fine">Distances are to the nearest edge of each piece, from the wall itself (the baseboard stands {inches(room.baseboardT)} off it).</p>
            {onTop.length > 0 && <p className="fine">On top of things: {onTop.map(o => `${o.name} (on ${sc.objects.find(p => p.id === o.on)?.name || 'a surface'})`).join('; ')}.</p>}
          </div>
        </div>

        {walls.length > 0 && (
          <>
            <h2>On the walls</h2>
            <table>
              <thead><tr><th>Piece</th><th>Wall</th><th>Size (W × H)</th><th>Left edge from the wall’s left end</th><th>Top above the floor</th><th>Bottom above the floor</th></tr></thead>
              <tbody>
                {[...walls].sort((a, c) => a.wall!.localeCompare(c.wall!) || a.u! - c.u!).map(o => (
                  <tr key={o.id}><td>{o.name}</td><td>{WALL_NAME[o.wall!].replace(' wall', '')}</td><td>{inches(o.w)} × {inches(o.h)}</td><td>{inches(o.u! - o.w / 2)}</td><td>{inches(o.v! + o.h / 2)}</td><td>{inches(o.v! - o.h / 2)}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="fine">A wall’s left end is its left corner as you face it from inside the room.</p>
          </>
        )}

        <div className="sheet-cols even">
          <div>
            <h2>Paint</h2>
            <table>
              <thead><tr><th>Where</th><th>Colour</th><th>Buy</th></tr></thead>
              <tbody>
                {order.colours.map((c, i) => <tr key={i}><td>{c.walls.length === 4 ? 'All four walls' : c.walls.map(w => WALL_NAME[w].replace(' wall', '')).join(', ')}</td><td><i className="chipc" style={{ background: c.paint.hex }} />{c.paint.name}{c.paint.code ? ` (${c.paint.brand || ''} ${c.paint.code})` : ''}</td><td>{c.gallons} gal, {sc.paint.finish}</td></tr>)}
                <tr><td>Trim</td><td><i className="chipc" style={{ background: sc.paint.trim.hex }} />{sc.paint.trim.name}</td><td>as is</td></tr>
                <tr><td>Ceiling</td><td><i className="chipc" style={{ background: sc.paint.ceiling.hex }} />{sc.paint.ceiling.name}</td><td>as is</td></tr>
              </tbody>
            </table>
            <p className="fine">{order.gallons} gal of {order.tier.name} is about {money(order.paintCost)}, plus about {money(order.supplies)} of supplies. Two coats at about 375 sq ft a gallon. Buy sample pots first.</p>
          </div>
          <div>
            <h2>Still to check</h2>
            {checks.length ? <ul>{checks.map(c => <li key={c.id}><b>{c.title}.</b> {c.detail}</li>)}</ul> : <p className="fine">Every fit check passes for this layout.</p>}
          </div>
        </div>

        {lines.length > 0 && (
          <>
            <h2>Shopping list</h2>
            <table>
              <thead><tr><th>Item</th><th>This layout uses</th><th>Store</th><th className="r">{then.extras > 0 ? 'With tax and shipping' : 'Price'}</th></tr></thead>
              <tbody>
                {lines.map(row)}
                <tr className="total"><td colSpan={3}>Total{then.cap != null ? ` (cap ${money(then.cap)})` : ''}</td><td className="r">{money(then.expected, true)}</td></tr>
                {then.bought > 0 && <tr><td colSpan={3}>Left to pay, after {money(then.bought, true)} already bought</td><td className="r">{money(then.remaining, true)}</td></tr>}
                {Foot && <Foot then={then} />}
              </tbody>
            </table>
            <p className="fine">{remote ? `Counted the way ${HOME.connector!.name} counts it. ` : ''}Things you already have are left off.</p>
          </>
        )}
        {others.length > 0 && (
          <>
            <h2>{notOnTheirList()}</h2>
            <table>
              <thead><tr><th>Item</th><th>This layout uses</th><th>Store</th><th className="r">Price</th></tr></thead>
              <tbody>{others.map(row)}</tbody>
            </table>
            {lines.length > 0 && <p className="fine">These aren’t in the total.</p>}
          </>
        )}
      </div>
    </div>
  );
}
