import { useStore } from '../store';
import type { Design } from '../model/types';
import { HOME } from '../home';
import { download, exportGLB, exportUSDZ } from '../three/exporters';

export const slugOf = (name: string) => name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'layout';
const say = (text: string, tone: 'good' | 'bad') => useStore.getState().say(text, tone);

export function takePicture(name: string) {
  const c = document.querySelector('.stage:not(.other) canvas') as HTMLCanvasElement | null;
  if (!c) return;
  c.toBlob(blob => { if (blob) { download(blob, `${slugOf(name)}.png`); say('Saved a picture of this view.', 'good'); } else say('Couldn’t make the picture.', 'bad'); }, 'image/png');
}

export async function takeModel(kind: 'usdz' | 'glb', name: string, ids: string[] | null) {
  try {
    const blob = kind === 'usdz' ? await exportUSDZ(ids) : await exportGLB(ids);
    if (!blob) { say('There’s nothing in the room to export yet.', 'bad'); return; }
    download(blob, `${slugOf(name)}${ids ? '-pieces' : ''}.${kind}`);
    say(kind === 'usdz' ? 'Saved. Send it to an iPhone and tap it to see it in the room.' : 'Saved the 3D file.', 'good');
  } catch (e) { say(`Couldn’t make the file: ${(e as Error).message}`, 'bad'); }
}

export const saveDesign = () => { download(new Blob([JSON.stringify(useStore.getState().design, null, 1)], { type: 'application/json' }), 'roomlab-design.json'); say('Saved a copy of every layout.', 'good'); };

function replaceDesign(next: Design) {
  const st = useStore.getState();
  st.act({ do: 'close' });
  st.select([]);
  st.edit(d => { for (const k of Object.keys(d)) if (!(k in next)) delete (d as unknown as Record<string, unknown>)[k]; Object.assign(d, next); });
}
export async function openDesign(file: File) {
  try {
    const d = JSON.parse(await file.text()) as Design;
    if (!d || !d.room || !Array.isArray(d.scenarios) || !d.scenarios.length || !d.scenarios.every(s => s.id && Array.isArray(s.objects) && s.paint && s.light)) throw new Error('that isn’t a Roomlab design.');
    replaceDesign(HOME.migrate({ ...d, specs: d.specs || {}, drafts: d.drafts || {}, views: d.views || [], activeId: d.scenarios.some(s => s.id === d.activeId) ? d.activeId : d.scenarios[0].id }));
    useStore.getState().say('Opened that design in place of this one.', 'good', { label: 'Undo', run: () => useStore.getState().undo() });
  } catch (e) { say(`Couldn’t open it: ${(e as Error).message}`, 'bad'); }
}
export function startAgain() {
  replaceDesign(HOME.seed());
  useStore.getState().say('Back to the room as it came.', 'good', { label: 'Undo', run: () => useStore.getState().undo() });
}
