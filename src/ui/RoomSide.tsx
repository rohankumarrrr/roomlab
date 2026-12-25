import { useState } from 'react';
import { HOME } from '../home';
import { eyeLevel, feet, inches, reconcile } from '../model/geom';
import { compare, fitScan, parseRoomPlan, scanPieces } from '../model/scan';
import type { Fit } from '../model/scan';
import type { RoomSpec } from '../model/types';
import { useStore } from '../store';
import { loadOverlay } from '../three/exporters';
import { Color, FileButton, Fold, Num, Slider, useFolds } from './kit';
import { SidePanel } from './Panel';
import { Photo } from './Photo';
import { usePlaced } from './Placed';

function RoomNum({ v, on, ...rest }: { v: number; on: (room: RoomSpec, v: number) => void } & Partial<Parameters<typeof Num>[0]>) {
  const edit = useStore(s => s.edit);
  return <Num value={v} onChange={x => edit(d => on(d.room, x))} {...rest} />;
}

export function SizesPanel() {
  const design = useStore(s => s.design), edit = useStore(s => s.edit);
  const r = design.room, rec = reconcile(r), questions = HOME.openQuestions(r), off = r.width !== r.measuredWidth, [open, toggle] = useFolds('room', { room: true, confirm: false });
  const fold = (k: string) => ({ open: !!open[k], onToggle: () => toggle(k) });
  return (
    <SidePanel name="Sizes" title="The room’s sizes">
      <p className="m">Every layout shares these. The main ones can also be typed where they show on the plan.</p>
      <p className={rec.agrees ? 'good' : 'look'}>{rec.said}</p>
      <div>
      <Fold title="Room" summary={`${inches(r.width)} × ${inches(r.depth)}`} {...fold('room')}>
        <div className="kv">
          <span>Window and door walls{off && <em>tape: {inches(r.measuredWidth)}</em>}</span><RoomNum v={r.width} on={(x, v) => { x.width = v; }} min={60} label="Window and door walls" />
          <span>Left and right walls</span><RoomNum v={r.depth} on={(x, v) => { x.depth = v; x.measuredDepth = v; }} min={60} label="Left and right walls" />
          <span>Floor to crown moulding</span><RoomNum v={r.wallHeight} on={(x, v) => { x.wallHeight = v; }} min={60} label="Floor to crown moulding" />
          <span>Crown moulding</span><RoomNum v={r.crown} on={(x, v) => { x.crown = v; }} min={0} label="Crown moulding" />
          <span>Baseboard height</span><RoomNum v={r.baseboard} on={(x, v) => { x.baseboard = v; }} min={0} label="Baseboard height" />
          <span>Baseboard stands out<em>assumed</em></span><RoomNum v={r.baseboardT} on={(x, v) => { x.baseboardT = v; }} min={0} step={0.25} label="Baseboard stands out" />
          <span>Measuring error to allow</span><RoomNum v={r.tol} on={(x, v) => { x.tol = v; }} min={0} step={0.25} pre="±" label="Measuring error to allow" />
        </div>
      </Fold>
      <Fold title="Window" summary={`${inches(r.window.opening)} × ${inches(r.window.height)}`} {...fold('window')}>
        <div className="kv">
          <span>Left corner to moulding</span><RoomNum v={r.window.fromLeft} on={(x, v) => { x.window.fromLeft = v; }} label="Window: left corner to moulding" />
          <span>Moulding to moulding</span><RoomNum v={r.window.outer} on={(x, v) => { x.window.outer = v; }} label="Window: moulding to moulding" />
          <span>Opening width</span><RoomNum v={r.window.opening} on={(x, v) => { x.window.opening = v; }} label="Window: opening width" />
          <span>Floor to bottom moulding</span><RoomNum v={r.window.bottom} on={(x, v) => { x.window.bottom = v; }} label="Window: floor to bottom moulding" />
          <span>Opening height</span><RoomNum v={r.window.height} on={(x, v) => { x.window.height = v; }} label="Window: opening height" />
        </div>
      </Fold>
      <Fold title="Closet" summary={`${inches(r.closet.opening)} opening`} {...fold('closet')}>
        <div className="kv">
          <span>Right corner to moulding</span><RoomNum v={r.closet.fromRight} on={(x, v) => { x.closet.fromRight = v; }} label="Closet: right corner to moulding" />
          <span>Moulding to moulding</span><RoomNum v={r.closet.outer} on={(x, v) => { x.closet.outer = v; }} label="Closet: moulding to moulding" />
          <span>Opening width</span><RoomNum v={r.closet.opening} on={(x, v) => { x.closet.opening = v; }} label="Closet: opening width" />
          <span>Crown down to moulding</span><RoomNum v={r.closet.top} on={(x, v) => { x.closet.top = v; }} label="Closet: crown down to moulding" />
          <span>Depth</span><RoomNum v={r.closet.depth} on={(x, v) => { x.closet.depth = v; }} label="Closet: depth" />
        </div>
      </Fold>
      <Fold title="Door" summary={`${inches(r.door.opening)} opening`} {...fold('door')}>
        <div className="kv">
          <span>Opening width</span><RoomNum v={r.door.opening} on={(x, v) => { x.door.opening = v; }} label="Door: opening width" />
          <span>Moulding to moulding</span><RoomNum v={r.door.outer} on={(x, v) => { x.door.outer = v; }} label="Door: moulding to moulding" />
          <span>Closet moulding to door moulding</span><RoomNum v={r.door.gap} on={(x, v) => { x.door.gap = v; }} min={0} label="Closet moulding to door moulding" />
          <span>Door moulding to the corner<em>follows</em></span><span className="n dim follows">{inches(rec.corner)}</span>
        </div>
      </Fold>
      <Fold title="Ceiling fan" summary={`${inches(2 * (r.fan.hub + r.fan.blade))} across`} {...fold('fan')}>
        <div className="kv">
          <span>Ceiling down to the blades</span><RoomNum v={r.fan.drop} on={(x, v) => { x.fan.drop = v; }} min={2} max={40} label="Ceiling down to the blades" />
          <span>One blade’s length</span><RoomNum v={r.fan.blade} on={(x, v) => { x.fan.blade = v; }} min={6} max={36} label="One blade’s length" />
          <span>Hub radius<em>estimated</em></span><RoomNum v={r.fan.hub} on={(x, v) => { x.fan.hub = v; }} min={2} max={12} label="Hub radius" />
          <span>Across, tip to tip<em>follows</em></span><span className="n dim follows">{inches(2 * (r.fan.hub + r.fan.blade))}</span>
        </div>
      </Fold>
      <Fold title="You and the floor" summary={`${feet(r.person)} tall`} {...fold('you')}>
        <div className="kv">
          <span>Your height{!r.personKnown && <em>assumed</em>}</span><RoomNum v={r.person} on={(x, v) => { x.person = v; x.personKnown = true; }} min={48} max={84} label="Your height" />
          <span>Eye level in the Walk view<em>follows</em></span><span className="n dim follows">{inches(eyeLevel(r))}</span>
        </div>
        <div className="gap"><Color value={r.floor} onChange={v => edit(d => { d.room.floor = v; }, { join: 'floor' })} label="Carpet colour" /></div>
      </Fold>
      {questions.length > 0 && <Fold title="Still to confirm" summary={`${questions.length}`} {...fold('confirm')}><ul className="plain m">{questions.map(q => <li key={q}>{q}</li>)}</ul></Fold>}
      </div>
    </SidePanel>
  );
}

const SIDE_PADDING = 32, BETWEEN_CARDS = 8, CARD_PADDING = 12, cardWide = (side: number) => (side - SIDE_PADDING - BETWEEN_CARDS) / 2 - CARD_PADDING;
export function PhotosPanel() {
  const { side } = usePlaced().parts, views = useStore(s => s.design.views), photo = useStore(s => s.view.photo), goTo = useStore(s => s.goTo), act = useStore(s => s.act);
  return (
    <SidePanel name="Photos" title="Stand where you took it">
      <p className="m">Each opens the room from that spot, with your photo beside it.</p>
      <div className="shots">{views.map(v => <button key={v.id} type="button" className={`shotcard${photo && photo === v.photo ? ' lens' : ''}`} title={v.name} onClick={() => { act({ do: 'close' }); goTo(v); }}>{v.photo && <Photo of={v.photo} wide={cardWide(side ? side.w : 0)} alt="" lazy />}<span className="el">{v.name}</span></button>)}</div>
    </SidePanel>
  );
}

export function ScanPanel() {
  const design = useStore(s => s.design), edit = useStore(s => s.edit), say = useStore(s => s.say), overlay = useStore(s => s.overlay);
  const [fit, setFit] = useState<Fit | null>(null), [name, setName] = useState('');
  const room = design.room, setOverlay = (o: typeof overlay) => useStore.setState({ overlay: o });
  const open = async (file: File) => {
    try {
      if (/\.json$/i.test(file.name)) { setFit(fitScan(parseRoomPlan(JSON.parse(await file.text())))); setName(file.name); }
      else setOverlay(await loadOverlay(file, room));
    } catch (e) { say((e as Error).message || 'Couldn’t read that file.', 'bad'); }
  };
  const rows = fit ? compare(fit, room) : [];
  const patch = (p: Partial<NonNullable<typeof overlay>>) => { if (overlay) setOverlay({ ...overlay, ...p }); };
  return (
    <SidePanel name="Scan" title="Check it with a scan">
      <FileButton label="Open a scan…" className="b sec wide" accept=".json,.usdz,.usd,.usda,.usdc,.glb,.gltf,.obj" onFile={open} />
      <p className="m">From an iPhone Pro’s LiDAR: a RoomPlan app’s <b>.json</b> gives measurements to compare with the tape; a <b>.usdz</b>, <b>.glb</b> or <b>.obj</b> is laid over the room.</p>

      {fit && (
        <div className="box">
          <h3 className="h3">{name}</h3>
          <table className="scan">
            <thead><tr><th /><th>Scan</th><th>Tape</th><th>Off by</th></tr></thead>
            <tbody>
              {rows.map(r => {
                const off = r.scan - r.tape;
                return <tr key={r.label}><td>{r.label}</td><td className="n">{inches(r.scan)}</td><td className="n">{inches(r.tape)}</td><td className={`n ${Math.abs(off) > room.tol ? 'look' : 'good'}`}>{off >= 0.125 ? '+' : ''}{inches(off)}</td></tr>;
              })}
            </tbody>
          </table>
          {fit.note && <p className="m look">{fit.note}</p>}
          <div className="row wrap">
            <button type="button" className="b sec" onClick={() => { edit(d => { for (const r of rows) if (r.set) r.set(d.room, Math.round(r.scan * 4) / 4); }); say('The room now uses the scan’s width, depth and ceiling height.', 'good'); }}>Use the scan’s room size</button>
            {fit.objects.length > 0 && <button type="button" className="b" onClick={() => {
              edit(d => {
                const base = d.scenarios.find(s => s.reference) || d.scenarios[0], id = `scan${Date.now().toString(36)}`;
                d.scenarios.push({ id, name: 'Scanned furniture', objects: scanPieces(fit), paint: JSON.parse(JSON.stringify(base.paint)), light: { ...base.light }, choices: {} });
                d.activeId = id;
              });
            }}>Add its {fit.objects.length} pieces as a layout</button>}
            <button type="button" className="b" onClick={() => setFit(null)}>Close</button>
          </div>
          <p className="m">A scan is usually good to about an inch. Where it and the tape agree, trust the number; where they don’t, measure that one again.</p>
        </div>
      )}

      {overlay && (
        <div className="box">
          <h3 className="h3">{overlay.name}</h3>
          <p className="m">Its shell is {inches(overlay.size[0])} × {inches(overlay.size[1])}, {inches(overlay.size[2])} high. The room is {inches(room.width)} × {inches(room.depth)}.</p>
          <Slider label="See-through" value={Math.round(100 - overlay.opacity * 100)} min={10} max={90} step={5} show={v => `${v}%`} onChange={v => patch({ opacity: (100 - v) / 100 })} />
          <div className="grid3">
            <Num pre="X" label="Across" value={overlay.x} onChange={v => patch({ x: v })} />
            <Num pre="Z" label="Back" value={overlay.z} onChange={v => patch({ z: v })} />
            <Num pre="×" label="Scale" value={overlay.scale} onChange={v => patch({ scale: v, size: overlay.size.map(s => (s / overlay.scale) * v) as [number, number, number] })} unit="" step={0.1} min={0.001} digits={3} />
          </div>
          <div className="row wrap">
            <button type="button" className="b" onClick={() => patch({ rot: (overlay.rot + 90) % 360, size: [overlay.size[1], overlay.size[0], overlay.size[2]] })}>Turn 90°</button>
            <button type="button" className="b" onClick={() => setOverlay(null)}>Remove</button>
          </div>
          <p className="m">It stays for this session only; open it again after a reload.</p>
        </div>
      )}
    </SidePanel>
  );
}
