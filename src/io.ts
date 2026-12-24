export const HOSTED = import.meta.env.MODE === 'hosted';
const KEPT = 'roomlab-design';

export const asset = (path: string) => (/^\/(posters|reference)\//.test(path) ? import.meta.env.BASE_URL + path.slice(1) : path);
export const pictureOf = (url: string) => (url.startsWith('/') || url.startsWith('data:') || HOSTED ? asset(url) : `/api/image?url=${encodeURIComponent(url)}`);

export const keepInBrowser = (json: string) => localStorage.setItem(KEPT, json);
function kept(): unknown {
  try { return JSON.parse(localStorage.getItem(KEPT) || 'null'); } catch (e) { return null; }
}
export async function readDesign(): Promise<unknown> {
  if (HOSTED) return kept();
  try { return (await (await fetch('/api/design')).json()).design; } catch (e) { return kept(); }
}
export async function writeDesign(json: string): Promise<{ ok: boolean; status: number }> {
  if (!HOSTED) return fetch('/api/design', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: json });
  keepInBrowser(json);
  return { ok: true, status: 200 };
}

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
