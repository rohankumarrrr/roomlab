import { memo } from 'react';
import { corners, matOnFloor, openings } from '../model/geom';
import type { Obj, RoomSpec, Scenario } from '../model/types';

const TINT: Partial<Record<Obj['kind'], string>> = { bed: '#D9D2C6', rug: '#3A3547', standingDesk: '#B99A74', desk: '#B99A74', chair: '#5F596B', walkingPad: '#4C4757', box: '#6E6879', plant: '#6E8A74' };
const tintOf = (o: Obj): string => (o.kind === 'bed' ? o.props.duvet : o.kind === 'standingDesk' ? o.props.top : o.props.color) || TINT[o.kind] || '#8B8494';
const LOW = new Set(['rug', 'walkingPad']);

export const MiniPlan = memo(function MiniPlan({ room, sc }: { room: RoomSpec; sc: Scenario }) {
  const W = room.width, D = room.depth, ops = openings(room), pts = (o: Obj) => (o.kind === 'rug' ? matOnFloor(o) : corners(o)).map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
  const wall = { left: sc.paint.walls.left.hex, right: sc.paint.walls.right.hex, window: sc.paint.walls.window.hex, door: sc.paint.walls.door.hex }, pad = 8;
  const floor = sc.objects.filter(o => !o.wall && !o.on).sort((a, b) => +LOW.has(b.kind) - +LOW.has(a.kind)), top = sc.objects.filter(o => !o.wall && o.on);
  return (
    <svg className="miniplan" viewBox={`${-pad} ${-pad} ${W + pad * 2} ${D + pad * 2}`} aria-hidden="true">
      <rect x={0} y={0} width={W} height={D} fill={room.floor} opacity={0.32} />
      <g strokeWidth={5} strokeLinecap="square" fill="none">
        <path d={`M0 0H${W}`} stroke={wall.window} /><path d={`M${W} 0V${D}`} stroke={wall.right} /><path d={`M${W} ${D}H0`} stroke={wall.door} /><path d={`M0 ${D}V0`} stroke={wall.left} />
        {ops.map(o => <path key={o.id} d={o.wall === 'window' ? `M${o.u0} 0H${o.u1}` : `M${W - o.u1} ${D}H${W - o.u0}`} stroke={o.id === 'window' ? '#7FBDE4' : '#141118'} />)}
      </g>
      {floor.map(o => <polygon key={o.id} points={pts(o)} fill={tintOf(o)} stroke="#020109" strokeWidth={0.8} />)}
      {top.map(o => <polygon key={o.id} points={pts(o)} fill={tintOf(o)} stroke="#020109" strokeWidth={0.6} opacity={0.9} />)}
    </svg>
  );
});
