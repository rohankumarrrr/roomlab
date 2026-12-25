import { CATALOG, fromEntry, KIND_LABEL } from '../model/catalog';
import { COLOURS, toPaint } from '../model/paints';
import { WALLS } from '../model/types';
import type { Plan } from '../model/types';
import type { Open } from '../shell';
import { activeOf, useStore } from '../store';
import { goHome } from '../three/framing';
import { getGraphics } from '../three/graphics';
import { addToRoom } from '../three/stage';
import { saveDesign, takeModel, takePicture } from './files';
import type { IconName } from './kit';
import { act, open, shut, whyNoRender } from './use';

export interface Found { id: string; group: string; label: string; more?: string; off?: string | null; icon: IconName; key?: string; also?: string; run(): void }
const st = () => useStore.getState();
const then = (run: () => void) => () => { shut(); run(); };

export function commands(): Found[] {
  const s = st(), sc = activeOf(s.design), picked = s.selection.length > 0, go = (label: string, what: Exclude<Open, null>, icon: IconName, also = '', key?: string): Found => ({ id: `go-${what}`, group: 'Do', label, icon, also, key, run: () => open(what) });
  const list: (Found | false)[] = [
    go('Furnish the room', 'furnish', 'chair', 'add piece furniture catalogue'),
    go('Paint the walls', 'paint', 'paint', 'colour color'),
    go('Change the light', 'light', 'sun', 'sun lamps time night day bulbs shades'),
    go('Check what fits', 'fit', 'check', 'problems clearance'),
    go('Open the list', 'list', 'list', 'budget cost shopping price'),
    go('Switch layout', 'layouts', 'grid', 'copy new rename delete'),
    go('Change the room’s sizes', 'sizes', 'wide', 'measurements window door closet walls width depth fan height ceiling'),
    s.design.views.some(v => v.photo) && go('Stand where a photo was taken', 'photos', 'camera', 'pictures'),
    go('Check it with a scan', 'scan', 'scan', 'lidar roomplan usdz'),
    { id: 'orbit', group: 'Do', label: 'See it in 3D', icon: 'cube', key: '1', also: 'orbit dollhouse view', run: then(() => act({ do: 'view', to: 'orbit' })) },
    { id: 'plan', group: 'Do', label: 'See the plan from above', icon: 'grid', key: '2', also: 'top view floor', run: then(() => act({ do: 'view', to: 'plan' })) },
    { id: 'walk', group: 'Do', label: 'Walk about in it', icon: 'walk', key: '3', also: 'stand inside first person', run: then(() => act({ do: 'view', to: 'walk' })) },
    { id: 'home', group: 'Do', label: 'Frame the room', icon: 'frame', also: 'reset camera centre view', run: then(goHome) },
    { id: 'measure', group: 'Do', label: s.view.measure ? 'Hide measurements' : 'Show measurements', icon: 'ruler', key: 'M', also: 'distance', run: then(() => s.setView({ measure: !s.view.measure })) },
    { id: 'bare', group: 'Do', label: 'Hide the controls', icon: 'eye', key: '⌘B', also: 'just the room clean', run: () => act({ do: 'bare' }) },
    s.design.scenarios.length > 1 && { id: 'compare', group: 'Do', label: 'Compare two layouts', icon: 'split', also: 'side by side before after', run: () => compareWithNext() },
    { id: 'copy-layout', group: 'Do', label: `Copy “${sc.name}”`, icon: 'copy', also: 'new layout duplicate', run: then(() => s.addScenario(sc.id)) },
    { ...go('Render a clean picture', 'render', 'sparkle', 'path trace photo realistic'), off: whyNoRender(s.view.mode, getGraphics(), sc.light.studio) },
    { id: 'picture', group: 'Do', label: 'Save a picture of this view', icon: 'camera', also: 'screenshot png export', run: then(() => takePicture(sc.name)) },
    go('Open the page to print', 'sheet', 'page', 'pdf sheet export plan'),
    { id: 'ar', group: 'Do', label: 'Save it for AR on an iPhone', icon: 'cube', also: 'usdz export real room', run: then(() => takeModel('usdz', sc.name, null)) },
    { id: 'glb', group: 'Do', label: 'Save a 3D file', icon: 'save', also: 'glb gltf blender export', run: then(() => takeModel('glb', sc.name, null)) },
    { id: 'backup', group: 'Do', label: 'Save a copy of the design', icon: 'save', also: 'json backup export', run: then(saveDesign) },
    { id: 'undo', group: 'Do', label: 'Undo', icon: 'undo', key: '⌘Z', run: then(s.undo) },
    { id: 'redo', group: 'Do', label: 'Redo', icon: 'redo', key: '⇧⌘Z', run: then(s.redo) },
    go('Keys and gestures', 'keys', 'keys', 'shortcuts help', '?'),
    picked && { id: 'turn', group: 'Do', label: 'Turn what’s picked', icon: 'turn', key: 'R', also: 'rotate', run: then(() => s.rotateSelected(90)) },
    picked && { id: 'remove', group: 'Do', label: 'Remove what’s picked', icon: 'trash', key: '⌫', also: 'delete', run: then(s.removeSelected) },
  ];
  return list.filter((x): x is Found => !!x);
}

export function compareWithNext() {
  const s = st(), other = s.design.scenarios.find(x => x.id === s.view.compare && x.id !== s.design.activeId) || s.design.scenarios.find(x => x.id !== s.design.activeId);
  if (other) s.setView({ compare: other.id });
}
export function switchTo(id: string) {
  const s = st();
  if (id === s.design.activeId) return;
  s.select([]);
  s.edit(d => { d.activeId = id; }, 'hand');
}
export function pickPiece(id: string) { act({ do: 'close' }); act({ do: 'compare', on: false }); st().select([id]); }

export function everything(plan: Plan): Found[] {
  const s = st(), sc = activeOf(s.design);
  return [
    ...commands(),
    ...sc.objects.map((o): Found => ({ id: `o-${o.id}`, group: 'In the room', label: o.name, more: KIND_LABEL[o.kind], icon: 'chair', run: () => pickPiece(o.id) })),
    ...s.design.scenarios.map((x): Found => ({ id: `s-${x.id}`, group: 'Layouts', label: x.name, icon: 'grid', run: then(() => switchTo(x.id)) })),
    ...plan.items.filter(i => !sc.objects.some(o => (o.slot || o.id) === i.id)).map((i): Found => ({ id: `i-${i.id}`, group: 'On the list', label: i.name, icon: 'list', run: () => { open('list'); act({ do: 'deep', on: true }); useStore.setState({ line: i.id }); } })),
    ...s.design.views.map((v): Found => ({ id: `v-${v.id}`, group: 'Photos', label: v.name, icon: 'camera', run: then(() => s.goTo(v)) })),
    ...CATALOG.map((e): Found => ({ id: `c-${e.id}`, group: 'Add to the room', label: e.label, more: e.note, also: `${e.group} ${KIND_LABEL[e.kind]} add`, icon: 'plus', run: then(() => { addToRoom(fromEntry(e), !!e.wall); }) })),
    ...COLOURS.map((c): Found => ({ id: `p-${c.code || c.name}`, group: 'Paint the walls', label: c.name, more: c.code, icon: 'paint', run: () => { open('paint'); useStore.setState({ target: 'all' }); st().editScene(x => { for (const w of WALLS) x.paint.walls[w] = toPaint(c); }); } })),
  ];
}
export function search(all: Found[], q: string): Found[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return all.filter(f => f.group === 'Do' || f.group === 'Layouts');
  const rank = (f: Found) => { const l = f.label.toLowerCase(); return l.startsWith(words[0]) ? 0 : l.split(/\s+/).some(w => w.startsWith(words[0])) ? 1 : l.includes(words[0]) ? 2 : 3; };
  const hits = all.filter(f => { const text = `${f.label} ${f.more || ''} ${f.also || ''} ${f.group}`.toLowerCase(); return words.every(w => text.includes(w)); });
  const best = new Map<string, number>();
  for (const f of hits) best.set(f.group, Math.min(best.get(f.group) ?? 9, rank(f)));
  const order = [...new Set(all.map(f => f.group))].sort((a, b) => (best.get(a) ?? 9) - (best.get(b) ?? 9));
  return order.flatMap(g => hits.filter(f => f.group === g).sort((a, b) => rank(a) - rank(b)).slice(0, 8));
}
