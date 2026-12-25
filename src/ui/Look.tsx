import { createContext, useContext, useMemo } from 'react';
import { addPicture } from '../io';
import { buildDeskCables, CABLE_INFO, CABLE_MODES, cableModeOf } from '../model/cables';
import type { DeskCableLayout } from '../model/cables';
import { inches, money } from '../model/geom';
import { inLayout } from '../model/plan';
import { STRAND, vineLength } from '../model/vines';
import type { Obj } from '../model/types';
import { activeOf, useStore } from '../store';
import type { Undo } from '../store';
import { Color, FileButton, Num, Seg, Slider, Switch } from './kit';

type SetProps = (props: Record<string, any>, undo?: Undo) => void;
const LookCtx = createContext<{ o: Obj; set: SetProps }>(null!);
function C({ k, label }: { k: string; label: string }) {
  const { o, set } = useContext(LookCtx);
  return <Color value={o.props[k] || '#888888'} label={label} onChange={v => set({ [k]: v }, { join: `c-${o.id}-${k}` })} />;
}
export function Look({ o }: { o: Obj }) {
  const patchObj = useStore(s => s.patchObj);
  const set: SetProps = (props, undo = 'step') => patchObj(o.id, {}, props, undo);
  return <LookCtx.Provider value={{ o, set }}><LookFields o={o} set={set} /></LookCtx.Provider>;
}
function cableReadout(layout: DeskCableLayout): string {
  const s = layout.stats, parts: string[] = [];
  if (s.monitorCount > 0) parts.push(`${s.monitorCount} monitor${s.monitorCount === 1 ? '' : 's'}`);
  if (s.dockKind === 'dl7400') parts.push('Anker DL7400 (no brick)');
  else if (s.dockKind === 'gitfos') parts.push('Gitfos dock (1 brick)');
  parts.push(`${s.brickCount} brick${s.brickCount === 1 ? '' : 's'}`);
  parts.push(`${s.cableCount} cord${s.cableCount === 1 ? '' : 's'}`);
  if (s.hasWalkingPad) parts.push('walking pad on bottom outlet');
  return parts.join(' · ');
}

function CableControls({ o, set }: { o: Obj; set: SetProps }) {
  const design = useStore(s => s.design), remote = useStore(s => s.remote), sc = activeOf(design), plan = useMemo(() => remote && inLayout(remote, sc, design.drafts), [remote, sc, design.drafts]);
  const mode = cableModeOf(o), info = CABLE_INFO[mode];
  const layout = useMemo(() => buildDeskCables(design.room, sc, o, plan), [design.room, sc, o, plan]);
  const tracked = mode === 'channel' && !!layout?.hardware.onList;
  return (
    <>
      <h3 className="h3">Cables</h3>
      <Seg full label="Cables" value={mode} options={CABLE_MODES.map(m => [m, CABLE_INFO[m].label])} onChange={v => set({ cables: v })} />
      <p className="m">{info.summary}{mode !== 'off' && ` ${tracked && layout ? layout.hardware.summary : info.hardware}`}</p>
      {mode !== 'off' && <p className="m">{[tracked && layout ? `${money(layout.hardware.listTotal, true)} on your list` : info.cost, layout && cableReadout(layout)].filter(Boolean).join(' · ')}</p>}
    </>
  );
}

function LookFields({ o, set }: { o: Obj; set: SetProps }) {
  const patchObj = useStore(s => s.patchObj), p = o.props;
  const upload = async (file: File) => {
    try { set({ image: await addPicture(file) }); } catch (e) { useStore.getState().say((e as Error).message, 'bad'); }
  };
  switch (o.kind) {
    case 'bed': return (
      <>
        <h3 className="h3">Frame</h3>
        <div className="stack">
          <Seg full label="How it stands" value={p.base || 'legs'} options={[['legs', 'On legs'], ['solid', 'To the floor'], ['storage', 'Drawers']]} onChange={v => set({ base: v })} />
          <div className="kv">
            <span>Headboard height</span><Num label="Headboard height" value={p.headboard || 0} onChange={v => set({ headboard: v })} min={0} max={80} />
            <span>Mattress thickness</span><Num label="Mattress thickness" value={p.mattress ?? 10} onChange={v => patchObj(o.id, { h: o.h + v - (p.mattress ?? 10) }, { mattress: v })} min={4} max={18} />
            {p.base === 'legs' && <><span>Clear under it</span><Num label="Clear under it" value={p.legH ?? 7} onChange={v => set({ legH: v })} min={1} max={16} /></>}
          </div>
          <Seg full label="Headboard" value={p.headStyle || 'panel'} options={[['panel', 'Wood'], ['malm', 'MALM slab'], ['upholstered', 'Upholstered']]} onChange={v => set({ headStyle: v, ...(v === 'malm' && !p.foot ? { foot: 15 } : {}) })} />
          <div className="grid2"><C k="frame" label="Frame" /><C k="headColor" label="Headboard" /></div>
        </div>
        <h3 className="h3">Bedding</h3>
        <div className="stack">
          <div className="grid2"><C k="duvet" label="Duvet" /><C k="sheet" label="Sheets" /><C k="pillow" label="Pillows" />
            {p.throw ? <C k="throw" label="Throw" /> : <button type="button" className="ln" onClick={() => set({ throw: '#d8cdb6' })}>+ Throw</button>}</div>
          <div className="row"><span className="g">Pillows</span><Seg label="How many pillows" value={p.pillows ?? 2} options={[[1, '1'], [2, '2'], [3, '3']]} onChange={v => set({ pillows: v })} />
            {p.throw && <button type="button" className="ln" onClick={() => set({ throw: null })}>No throw</button>}</div>
        </div>
      </>
    );
    case 'standingDesk': return (
      <>
        <h3 className="h3">Height</h3>
        <div className="stack">
          <Seg full label="Desktop height" value={Math.abs(o.h - p.sit) < 0.3 ? 'sit' : Math.abs(o.h - p.stand) < 0.3 ? 'stand' : 'x'} options={[['sit', `Sitting ${inches(p.sit)}`], ['stand', `Standing ${inches(p.stand)}`]]} onChange={v => patchObj(o.id, { h: v === 'sit' ? p.sit : p.stand })} />
          <Slider label="Desktop" value={o.h} min={p.min || 22} max={p.max || 49} step={0.25} show={inches} onChange={v => patchObj(o.id, { h: v }, undefined, { join: `h-${o.id}` })} />
          <div className="kv">
            <span>Your sitting height</span><Num label="Your sitting height" value={p.sit} onChange={v => set({ sit: v })} min={p.min} max={p.max} />
            <span>Your standing height</span><Num label="Your standing height" value={p.stand} onChange={v => set({ stand: v })} min={p.min} max={p.max} />
          </div>
          <button type="button" className="ln" onClick={() => { const me = useStore.getState().design.room.person, r = (v: number) => Math.round(v * 2) / 2; set({ sit: r(me * 0.415), stand: r(me * 0.62) }); }}>Set both from my height (a rule of thumb)</button>
          <div className="kv">
            <span>Lowest it goes</span><Num label="Lowest it goes" value={p.min || 22} onChange={v => set({ min: v })} min={10} max={40} />
            <span>Highest it goes</span><Num label="Highest it goes" value={p.max || 49} onChange={v => set({ max: v })} min={30} max={60} />
          </div>
          <div className="grid2"><C k="top" label="Desktop" /><C k="frame" label="Frame" /></div>
        </div>
        <CableControls o={o} set={set} />
      </>
    );
    case 'desk': return (
      <>
        <h3 className="h3">Look</h3>
        <C k="color" label="Colour" />
        <CableControls o={o} set={set} />
      </>
    );
    case 'vines': return (
      <>
        <h3 className="h3">How it hangs</h3>
        <div className="stack">
          <Seg full label="How it hangs" value={p.layout || 'run'} options={[['run', 'Run'], ['swag', 'Swags'], ['curtain', 'Curtain'], ['frame', 'Frame']]} onChange={v => set({ layout: v })} />
          <p className="m">{p.layout === 'swag' ? 'Scallops across its width; its height is how deep they hang.' : p.layout === 'curtain' ? 'Strands hanging side by side; its height is how far they drop.' : p.layout === 'frame' ? 'Up one side, across the top and down the other: size it round a window, a door or a headboard.' : 'One line across its width; its height is the sag.'}</p>
          {p.layout === 'swag' && <div className="kv"><span>Swags</span><Num label="Swags" value={p.swags || Math.max(1, Math.round(o.w / 42))} onChange={v => set({ swags: Math.max(1, Math.round(v)) })} unit="" step={1} min={1} max={12} digits={0} /></div>}
          {p.layout === 'curtain' && <div className="kv"><span>Strands side by side</span><Num label="Strands side by side" value={p.strands || Math.max(2, Math.round(o.w / 8))} onChange={v => set({ strands: Math.max(2, Math.round(v)) })} unit="" step={1} min={2} max={40} digits={0} /></div>}
          <Slider label="Fullness" value={p.fullness ?? 1} min={0.4} max={1.6} step={0.1} show={v => (v < 0.8 ? 'Sparse' : v > 1.2 ? 'Bushy' : 'As sold')} onChange={v => set({ fullness: v }, { join: `full-${o.id}` })} />
          <Switch label="Light string" on={!!p.lights} onChange={v => set({ lights: v })} />
          <p className="m">This piece takes {inches(vineLength(o))} of ivy: {Math.round((vineLength(o) / STRAND) * 10) / 10} of a 7′ strand.</p>
        </div>
      </>
    );
    case 'art': return (
      <>
        <h3 className="h3">Picture</h3>
        <div className="stack">
          <div className="row">
            <FileButton label={p.image ? 'Change picture' : 'Add its picture'} accept="image/png,image/jpeg,image/webp" onFile={upload} />
            {p.image && <button type="button" className="ln" onClick={() => set({ image: null })}>Remove</button>}
          </div>
          <div className="grid2"><C k="color" label="Colour" /><C k="frame" label="Frame" /></div>
          <div className="kv"><span>Frame width</span><Num label="Frame width" value={p.border || 0} onChange={v => set({ border: v })} min={0} max={6} step={0.25} /></div>
        </div>
      </>
    );
    case 'lamp': case 'floorLamp': return (
      <>
        <h3 className="h3">Lamp</h3>
        <div className="stack">
          <Switch label="Switched on" on={!!p.on} onChange={v => set({ on: v })} /><C k="color" label="Colour" />
          {o.kind === 'lamp' && <Seg full label="Shape" value={p.style === 'globe' ? 'globe' : 'shade'} options={[['shade', 'Stem and shade'], ['globe', 'Glass on a base']]} onChange={v => set({ style: v })} />}
        </div>
      </>
    );
    case 'rug': return (
      <>
        <h3 className="h3">Shape</h3>
        <div className="stack">
          <Seg full label="Shape" value={p.shape || 'rect'} options={[['rect', 'Rectangle'], ['lip', 'With a lip'], ['round', 'Round']]} onChange={v => set({ shape: v, ...(v === 'lip' && p.lipW == null ? { lipW: Math.round(o.w * 0.55), lipD: 12 } : {}) })} />
          {p.shape === 'lip' && (
            <div className="kv">
              <span>Lip width</span><Num label="Lip width" value={p.lipW ?? Math.round(o.w * 0.55)} onChange={v => set({ lipW: v })} min={4} max={o.w} />
              <span>Lip depth</span><Num label="Lip depth" value={p.lipD ?? 12} onChange={v => set({ lipD: v })} min={2} max={o.d * 0.6} />
            </div>
          )}
          {p.shape === 'lip' && <p className="m">The lip is the end that goes under the desk. Its size is the usual one for a mat this wide: check the box and correct it.</p>}
          {p.shape !== 'round' && <div className="kv"><span>Corner radius</span><Num label="Corner radius" value={p.radius ?? (p.clear ? 1.5 : 0.6)} onChange={v => set({ radius: v })} min={0} max={12} step={0.25} /></div>}
          <Seg full label="Material" value={p.clear ? 'clear' : 'fabric'} options={[['fabric', 'Fabric'], ['clear', 'Clear']]} onChange={v => set({ clear: v === 'clear' })} />
          {!p.clear && <div className="grid2"><C k="color" label={(p.shape || 'rect') === 'rect' ? 'Field' : 'Colour'} />{(p.shape || 'rect') === 'rect' && <C k="border" label="Border" />}</div>}
        </div>
      </>
    );
    case 'plant': return <><h3 className="h3">Look</h3><C k="pot" label="Pot" /></>;
    case 'monitor': return <><h3 className="h3">Screen</h3><div className="kv"><span>Panel height</span><Num label="Panel height" value={p.panelH || 14} onChange={v => set({ panelH: v })} min={6} /></div></>;
    case 'laptop': return <><h3 className="h3">Stand</h3><div className="kv"><span>Lifts it</span><Num label="Lifts it" value={p.stand || 0} onChange={v => set({ stand: v })} min={0} max={14} /></div></>;
    case 'walkingPad': return null;
    case 'mirror': return <><h3 className="h3">Look</h3><C k="frame" label="Frame" /></>;
    case 'nightstand': case 'dresser': return (
      <><h3 className="h3">Look</h3><div className="stack"><C k="color" label="Colour" />
        <Seg full label="Drawer pulls" value={p.pulls === 'integrated' ? 'integrated' : 'bar'} options={[['bar', 'Bar pulls'], ['integrated', 'Integrated']]} onChange={v => set({ pulls: v })} />
        <div className="kv"><span>Drawers</span><Num label="Drawers" value={p.drawers || 2} onChange={v => set({ drawers: Math.round(v) })} unit="" step={1} min={1} max={8} /><span>Leg height</span><Num label="Leg height" value={p.legH || 0} onChange={v => set({ legH: v })} min={0} max={12} /></div></div></>
    );
    default: return p.model === 'astronaut' ? (
      <>
        <h3 className="h3">Projector</h3>
        <div className="stack">
          <Switch label="Switched on" on={p.on !== false} onChange={v => set({ on: v })} /><C k="color" label="Colour" />
          <Slider label="Aim" value={p.aim ?? 15} min={0} max={75} step={5} show={v => (v === 0 ? 'Straight up' : `${v}° toward its front`)} onChange={v => set({ aim: v }, { join: `aim-${o.id}` })} />
          <Slider label="Brightness" value={p.power ?? 1} min={0.2} max={2} step={0.1} show={v => `${Math.round(v * 100)}%`} onChange={v => set({ power: v }, { join: `pow-${o.id}` })} />
          <p className="m">It shows best at night from the Walk view: turn the piece to point it, and set Light to Night.</p>
        </div>
      </>
    ) : p.model === 'ledclock' ? (
      <>
        <h3 className="h3">Clock</h3>
        <div className="stack">
          <Seg full label="Shape" value={p.shape === 'wedge' ? 'wedge' : 'block'} options={[['block', 'Block'], ['wedge', 'Wedge']]} onChange={v => set({ shape: v })} />
          <Seg full label="Finish" value={p.finish === 'plastic' ? 'plastic' : 'wood'} options={[['wood', 'Wood grain'], ['plastic', 'Plain']]} onChange={v => set({ finish: v })} />
          <div className="grid2"><C k="color" label="Body" /><C k="led" label="Numbers" /></div>
        </div>
      </>
    ) : <><h3 className="h3">Look</h3><C k="color" label="Colour" /></>;
  }
}
