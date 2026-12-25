import { HOME } from './home';
import { uid } from './model/geom';
import { WALLS } from './model/types';
import type { Design } from './model/types';
import { isDesign, markOf } from './save';
import type { Happened, Held, InFile, Version } from './save';

export const HOSTED = import.meta.env.MODE === 'hosted';
const KEPT = 'roomlab-design', UNSAVED = 'roomlab-unsaved.', OTHER = 'roomlab-other.', IN_THIS_BROWSER = 'this browser';

export const asset = (path: string) => (/^\/(posters|reference)\//.test(path) ? import.meta.env.BASE_URL + path.slice(1) : path);
export const pictureOf = (url: string) => (url.startsWith('/') || url.startsWith('data:') || HOSTED ? asset(url) : `/api/image?url=${encodeURIComponent(url)}`);

const isMap = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
function isWhole({ room, scenarios, activeId, specs, drafts }: Design): boolean {
  const { name, objects, paint, light, choices } = scenarios.find(s => s.id === activeId) || scenarios[0], added = Object.keys(choices).map(item => drafts[item] || []);
  const needed = [room.window, room.door, room.fan, paint.ceiling, paint.trim, ...WALLS.map(w => paint.walls[w]), light.blinds, ...objects.map(o => o.props), ...added.flat()];
  return needed.every(part => part != null) && isMap(specs) && isMap(drafts) && added.every(Array.isArray) && [room.width, room.depth, room.closet.depth].every(Number.isFinite) && (Array.isArray(name) || typeof (name ?? '') !== 'object') && typeof (light.tint ?? '') === 'string';
}
export function canShow(design: unknown): boolean {
  if (!isDesign(design)) return false;
  try { return isWhole(HOME.migrate(structuredClone(design as Design))); } catch (e) { return false; }
}
function kept(): unknown {
  try { const design = JSON.parse(localStorage.getItem(KEPT) || 'null'); return isDesign(design) ? design : null; } catch (e) { return null; }
}
async function fromServer(headers: Record<string, string>, signal: AbortSignal) {
  const answer = await fetch('/api/design', { headers, signal }), said = await answer.json();
  if (!answer.ok) throw new Error('The design file couldn’t be read');
  return said;
}
export async function readDesign(signal: AbortSignal): Promise<InFile> {
  return HOSTED ? { design: kept(), tag: IN_THIS_BROWSER, ago: 0 } : fromServer({}, signal);
}
export async function lookAtDesign(seen: string | undefined, signal: AbortSignal): Promise<InFile | null> {
  if (HOSTED) return null;
  const said = await fromServer(seen ? { 'x-roomlab-tag': seen } : {}, signal);
  return said.same ? null : said;
}
export async function writeDesign(design: unknown, tag: string | undefined, at: number | undefined, ahead: number, signal: AbortSignal): Promise<Happened> {
  const json = JSON.stringify(design), asked = Date.now();
  if (HOSTED) { localStorage.setItem(KEPT, json); return { did: 'saved', tag: IN_THIS_BROWSER }; }
  const when: Record<string, string> = at === undefined ? { 'x-roomlab-ago': 'same' } : { 'x-roomlab-ago': String(Math.max(0, asked + ahead - at)), 'x-roomlab-edited': String(at) };
  const builtOn: Record<string, string> = tag ? { 'x-roomlab-tag': tag, ...when } : {};
  const answer = await fetch('/api/design', { method: 'PUT', headers: { 'content-type': 'application/json', ...builtOn }, body: json, signal });
  if (!answer.ok && answer.status !== 409) throw new Error(`The save was answered ${answer.status}`);
  const said = await answer.json();
  return answer.ok ? { did: 'saved', tag: said.tag, edited: said.edited } : { did: 'refused', file: said, asked, at: Date.now() };
}

const PAGE = UNSAVED + uid(), noRoomFor = new Map<string, string>();
let adopting: string[] = [];
function put(name: string, value: unknown) {
  if (HOSTED) return;
  const json = JSON.stringify(value);
  try { localStorage.setItem(name, json); noRoomFor.delete(name); } catch (e) { noRoomFor.set(name, json); }
}
function drop(name: string) {
  noRoomFor.delete(name);
  try { localStorage.removeItem(name); } catch (e) { return; }
}
function stored(): [string, string][] {
  try { return Object.keys(localStorage).map(name => [name, localStorage.getItem(name)!]); } catch (e) { return []; }
}
function all<T>(kind: string): { name: string; value: T }[] {
  return [...new Map([...stored(), ...noRoomFor])].filter(([name]) => name.startsWith(kind)).flatMap(([name, json]) => {
    try { return [{ name, value: JSON.parse(json) as T }]; } catch (e) { return []; }
  });
}
const isKept = (copy: Partial<Held> | null) => !!copy && Array.isArray(copy.sent) && Number.isFinite(copy.at) && canShow(copy.design);
export function held(): Held[] {
  const found = all<Held>(UNSAVED).filter(f => isKept(f.value));
  adopting = found.map(f => f.name).filter(name => name !== PAGE);
  return found.map(f => f.value);
}
export const adopt = () => adopting.forEach(drop);
export const hold = (mine: Held | null) => (mine ? put(PAGE, mine) : drop(PAGE));
export const aside = (version: Version) => put(OTHER + markOf(version.design), version);
export const forget = (version: Version) => drop(OTHER + markOf(version.design));
export interface Other extends Version { onlyHere: boolean }
export const others = (): Other[] => all<Version>(OTHER).filter(f => canShow(f.value?.design)).map(f => ({ ...f.value, onlyHere: noRoomFor.has(f.name) })).sort((a, b) => b.at - a.at);
export const onlyHere = () => noRoomFor.has(PAGE);

const PICTURE_SIDE = 900;
async function shrunk(file: File): Promise<string> {
  const picture = await createImageBitmap(file), k = Math.min(1, PICTURE_SIDE / Math.max(picture.width, picture.height)), canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * k); canvas.height = Math.round(picture.height * k);
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}
export async function addPicture(file: File): Promise<string> {
  if (HOSTED) return shrunk(file);
  const answer = await (await fetch('/api/upload', { method: 'POST', headers: { 'content-type': file.type }, body: file })).json();
  if (!answer.url) throw new Error(answer.error || 'Couldn’t add that picture.');
  return answer.url;
}
