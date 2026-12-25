import { pictureOf } from '../io';
import { bedProps, DL7400_SIZE, lookFor, plainEntry } from './catalog';
import { findDims } from './lengths.ts';
import type { Kind, Obj, Spec } from './types';

export interface Part { v: number; label: string }
export interface Given { w?: number; d?: number; h?: number }
export interface Offered { parts: Part[]; text: string; before?: string; said?: boolean }
export interface Product {
  ok: boolean; url: string; title: string; price: number | null; store: string; image: string; color: string;
  dims: { parts: Part[]; text: string; all?: Offered[] } | null; via?: string[]; note?: string; description?: string;
}

export type Guess = Kind | 'bedding';
export function guessKind(title: string): Guess {
  const n = title.toLowerCase();
  if (/duvet|comforter|quilt|sheet set|bedding|coverlet|bed set|blanket/.test(n)) return 'bedding';
  if (/walking pad|treadmill/.test(n)) return 'walkingPad';
  if (/desk mat|deskmat|desk pad|mouse pad/.test(n)) return 'deskMat';
  if (/\brug\b|carpet|chair mat|floor mat/.test(n)) return 'rug';
  if (/standing desk|sit[- ]stand|height adjustable/.test(n)) return 'standingDesk';
  if (/floor lamp|arc lamp|torchiere/.test(n)) return 'floorLamp';
  if (/lamp|sconce/.test(n)) return 'lamp';
  if (/nightstand|night stand|bedside table|side table|end table/.test(n)) return 'nightstand';
  if (/\bbed\b|bed frame|platform bed|headboard|mattress/.test(n)) return 'bed';
  if (/\bdesk\b|writing table/.test(n) && !/chair|shelf/.test(n)) return 'desk';
  if (/chair|stool/.test(n)) return 'chair';
  if (/docking station|\bdock\b/.test(n)) return 'box';
  if (/monitor|display|\btv\b|television/.test(n)) return 'monitor';
  if (/laptop stand|notebook stand/.test(n)) return 'laptop';
  if (/keyboard/.test(n)) return 'keyboard';
  if (/plant|planter|tree\b/.test(n)) return 'plant';
  if (/dresser|chest of drawers|drawer/.test(n)) return 'dresser';
  if (/bookcase|bookshelf|shelving unit|shelf unit/.test(n)) return 'bookshelf';
  if (/wall shelf|floating shel|ledge/.test(n)) return 'wallShelf';
  if (/mirror/.test(n)) return 'mirror';
  if (/poster|print|canvas|frame|wall art|vinyl/.test(n)) return 'art';
  if (/bench|ottoman/.test(n)) return 'bench';
  return 'box';
}

const COLORS: [RegExp, string][] = [
  [/espresso|dark walnut|dark brown|cappuccino/, '#3a2a22'], [/walnut|mahogany|cherry|chestnut/, '#6b4a34'], [/rustic oak|natural oak|light oak|\boak\b|honey/, '#c9a67a'],
  [/natural|pine|bamboo|birch|maple|beech|rattan/, '#d9b98c'], [/charcoal|graphite|anthracite|dark gr[ae]y|slate/, '#3b3d42'], [/light gr[ae]y|silver|platinum|dove/, '#c7c9cc'],
  [/gr[ae]y/, '#8a8d93'], [/black|onyx|ebony|jet/, '#1f1f22'], [/off[- ]white|ivory|cream|ecru|eggshell|vanilla/, '#efe8d8'], [/oat|linen|flax|sand|beige|taupe|khaki|stone/, '#d8cdb6'],
  [/white|snow|alabaster/, '#f2f0ea'], [/navy|midnight|indigo|ink/, '#2a3550'], [/sage|eucalyptus|moss|seafoam/, '#8c9a80'], [/olive|forest|hunter|dark green|emerald/, '#4f5f45'],
  [/green/, '#6f8f6a'], [/terracotta|terra cotta|clay|rust|cinnamon|burnt/, '#b0705a'], [/blush|rose|pink|mauve/, '#dcb3ae'], [/mustard|ochre|gold|yellow/, '#c9a23a'],
  [/burgundy|wine|maroon|plum/, '#6e2a35'], [/teal|peacock/, '#2f6f73'], [/sky|light blue|powder|mist/, '#a9c3d9'], [/blue|denim|cobalt/, '#4f6f95'], [/brown|cocoa|mocha|coffee|tan|camel/, '#7a5a42'], [/red|crimson|scarlet/, '#a63a3a'], [/purple|lavender|lilac|violet/, '#8f7fb5'],
];
export const WORD_COLORS = new Set(COLORS.map(c => c[1]));
const WHOLE = COLORS.map(([re, hex]) => [new RegExp(`\\b(?:${re.source})\\b`), hex] as [RegExp, string]);
export function colorFromWords(...texts: string[]): string | null {
  for (const text of texts) {
    const t = (text || '').toLowerCase();
    for (const [re, hex] of WHOLE) if (re.test(t)) return hex;
  }
  return null;
}

export function colorFromImage(url: string): Promise<string | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.onerror = () => resolve(null);
    img.onload = () => {
      try {
        const n = 64, c = document.createElement('canvas');
        c.width = c.height = n;
        const ctx = c.getContext('2d', { willReadFrequently: true })!;
        ctx.drawImage(img, 0, 0, n, n);
        const px = ctx.getImageData(0, 0, n, n).data, key = (i: number) => ((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4);
        const edge = new Map<number, number>();
        for (let i = 0; i < n; i++) for (const j of [i, (n - 1) * n + i, i * n, i * n + n - 1]) edge.set(key(j * 4), (edge.get(key(j * 4)) || 0) + 1);
        const backdrop = [...edge].sort((a, b) => b[1] - a[1])[0][0];
        const near = (a: number, b: number) => Math.abs((a >> 8) - (b >> 8)) <= 1 && Math.abs(((a >> 4) & 15) - ((b >> 4) & 15)) <= 1 && Math.abs((a & 15) - (b & 15)) <= 1;
        const bins = new Map<number, [number, number, number, number]>();
        for (let y = 8; y < n - 8; y++) for (let x = 8; x < n - 8; x++) {
          const i = (y * n + x) * 4, k = key(i);
          if (px[i + 3] < 200 || near(k, backdrop)) continue;
          const b = bins.get(k) || [0, 0, 0, 0];
          b[0] += px[i]; b[1] += px[i + 1]; b[2] += px[i + 2]; b[3]++;
          bins.set(k, b);
        }
        const top = [...bins.values()].sort((a, b) => b[3] - a[3])[0];
        resolve(top && top[3] > 20 ? '#' + [0, 1, 2].map(i => Math.round(top[i] / top[3]).toString(16).padStart(2, '0')).join('') : null);
      } catch (e) { resolve(null); }
    };
    img.src = pictureOf(url);
  });
}

const BED_WIDTH: [RegExp, number, number][] = [[/\bfull\b|double/i, 52, 58], [/queen/i, 59, 65], [/twin/i, 37, 42], [/king/i, 74, 81]];
export function chooseDims(dims: Product['dims'], kind: Guess, ...hints: string[]): Part[] | null {
  if (!dims) return null;
  const named = hints.map(hint => BED_WIDTH.filter(([re]) => re.test(hint))).find(widths => widths.length), want = named?.length === 1 ? named[0] : undefined;
  if (kind === 'bed' && want) {
    const fits = (parts: Part[]) => parts.length >= 2 && parts.some(p => p.v >= want[1] && p.v <= want[2]) && parts.some(p => p.v >= 70);
    const others = fits(dims.parts) ? [] : (dims.all || []).filter(size => size.said && fits(size.parts));
    if (others.length === 1) return others[0].parts;
  }
  return dims.parts;
}

export function shape(parts: Part[] | null, kind: Guess): Given {
  if (!parts || !parts.length) return {};
  const by = (l: string) => parts.find(p => p.label === l)?.v;
  if (kind === 'walkingPad' || kind === 'rug' || kind === 'deskMat' || kind === 'keyboard') {
    const s = parts.map(p => p.v).sort((a, b) => b - a);
    return kind === 'deskMat' || kind === 'keyboard' ? { w: s[0], d: s[1], h: s[2] } : { d: s[0], w: s[1], h: s[2] };
  }
  if (parts.some(p => p.label)) {
    let w = by('W'), d = by('D') ?? by('L');
    const h = by('H');
    if (kind === 'bed' && w != null && d != null && w > d) [w, d] = [d, w];
    if ((kind === 'desk' || kind === 'standingDesk' || kind === 'dresser' || kind === 'bookshelf' || kind === 'bench') && w != null && d != null && d > w) [w, d] = [d, w];
    return { w, d, h };
  }
  const v = parts.map(p => p.v), [a, b] = [...v.slice(0, 2)].sort((x, y) => y - x);
  if (kind === 'bed') return { d: a, w: b, h: v[2] };
  if (kind === 'art' || kind === 'mirror') return { w: b ?? a, h: a };
  if (v.length === 3) return { w: a, d: b, h: v[2] };
  return { w: a, d: b };
}

const FROM_ABOVE = new Set<Kind>(['rug', 'deskMat', 'desk', 'standingDesk', 'bed', 'nightstand', 'bench', 'walkingPad', 'keyboard']), ON_A_WALL = new Set<Kind>(['art', 'mirror']);
const MAY_BE_THE_EXTRAS = /\bwith\b[^,(|–—]*\d[^,(|–—]*[x×*]/i;
export function sizeInName(name: string, kind: Kind): Given {
  const parts = findDims('', name)?.parts || [], twoWillDo = ON_A_WALL.has(kind) || FROM_ABOVE.has(kind);
  if (!parts.length || MAY_BE_THE_EXTRAS.test(name) || !(parts.every(p => p.label) || (parts.length === 2 && twoWillDo))) return {};
  const given = shape(parts, kind);
  return given.w != null && (ON_A_WALL.has(kind) ? given.h : given.d) != null ? given : {};
}

export function matLook(text: string, w = 45): Record<string, any> {
  const t = text.toLowerCase(), out: Record<string, any> = {};
  if (/\blip\b|lipped|w\/lip/.test(t)) Object.assign(out, { shape: 'lip', lipW: Math.round(w * 0.55), lipD: 12 });
  else if (/\bround\b|circle|circular|\boval\b/.test(t)) out.shape = 'round';
  if (/clear|transparent|polycarbonate|tempered glass|\bpvc\b|vinyl/.test(t) && /\bmat\b|protector/.test(t)) out.clear = true;
  return out;
}

export const givesASize = (g: Given) => g.w != null && (g.d != null || g.h != null);
export const listedHeight = (spec: Spec) => (spec.kind === 'bed' ? spec.props!.headboard || spec.h - spec.props!.mattress : spec.h);
const SIDES: [keyof Given, string][] = [['w', 'width'], ['d', 'depth'], ['h', 'height']], NO_DEPTH = new Set<Guess>(['art', 'wallShelf', 'mirror']), NO_HEIGHT = new Set<Guess>(['rug', 'deskMat']);
const inWords = (names: string[], last: string) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${last} ${names[names.length - 1]}`);
export function whoGaveTheSize(kind: Guess, given: Given, typed: ReadonlySet<string>, page: { quote: string; offers: number } | null, known: boolean): string {
  const named = (is: (side: keyof Given) => boolean) => SIDES.filter(([side]) => !(side === 'd' && NO_DEPTH.has(kind)) && !(side === 'h' && NO_HEIGHT.has(kind)) && is(side)).map(([, name]) => name);
  const byPage = SIDES.filter(([side]) => given[side] != null && !typed.has(side)), byHand = named(side => typed.has(side)), usual = known ? [] : named(side => given[side] == null), one = usual.length === 1;
  const typeThem = `the usual one${one ? '' : 's'}: type the real one${one ? '' : 's'}.`;
  if (known && !byPage.length && !byHand.length) return 'Roomlab knows the size of this one.';
  const noSize = !page?.offers ? 'The page gave no size' : page.offers === 1 ? 'The page doesn’t say its size is this product’s' : 'The page doesn’t say which of its sizes is this product’s';
  if (!byPage.length && !byHand.length) return `${page ? `${noSize}, so this` : 'Its size in inches. This'} is the usual one for the kind: ${page?.offers ? `pick ${page.offers === 1 ? 'the page’s' : 'one'} above, or ` : ''}type the real one.`;
  if (!page) return `Its size in inches.${usual.length ? ` The ${inWords(usual, 'and')} ${one ? 'is' : 'are'} ${typeThem}` : ''}`;
  const said = [byPage.length ? `From the page: “${page.quote}”.` : page.quote ? '' : `${noSize}.`, byHand.length ? `You typed the ${inWords(byHand, 'and')}.` : ''].filter(Boolean).join(' ');
  if (!usual.length) return said;
  return said + (byPage.length ? ` The page gives no ${inWords(usual, 'or')}, so ${one ? 'that’s' : 'those are'} ${typeThem}` : ` The ${inWords(usual, 'and')} ${one ? 'is' : 'are'} ${typeThem}`);
}

export function specFor(kind: Kind, given: Given, color: string | null, title = '', url = '', now?: Obj): Spec {
  const base = plainEntry(kind), usual = now && now.kind === kind ? now : base;
  const look = kind === 'box' ? lookFor(title, url) : {};
  const known = look.model === 'dl7400' ? DL7400_SIZE : null;
  const spec: Spec = { kind, w: given.w ?? known?.w ?? usual.w, d: given.d ?? known?.d ?? usual.d, h: given.h ?? known?.h ?? usual.h, props: { ...(base.props || {}) }, dims: givesASize(given) || known ? 'listed' : 'estimate' };
  const p = spec.props!;
  if (kind === 'box') Object.assign(p, look);
  if (kind === 'bed') {
    const malm = /\bmalm\b/i.test(`${title} ${url}`);
    const darkBrown = /dark[- ]brown/i.test(`${title} ${url}`);
    const H = given.h, head = H != null && H >= 26 ? H : malm ? 39.375 : 0, deck = malm ? 11.5 : H != null && H < 26 ? H : 13;
    const tone = darkBrown && malm ? '#463b31' : color;
    Object.assign(p, bedProps({ headboard: head, headStyle: malm ? 'malm' : 'panel', foot: malm ? 15 : 0, legH: malm ? 8.25 : Math.max(2, Math.min(12, deck - 4)), mattress: 10 }));
    spec.h = deck + 10;
    if (tone) { p.frame = tone; p.headColor = tone; }
  } else if (color && !(look.color && color === base.props?.color)) {
    if (kind === 'standingDesk') p.top = color;
    else if (kind === 'plant') p.pot = color;
    else if (kind === 'mirror') p.frame = color;
    else if (kind !== 'monitor' && kind !== 'laptop' && kind !== 'walkingPad') p.color = color;
  }
  if ((kind === 'nightstand' || kind === 'dresser') && /\bstorklinta\b/i.test(`${title} ${url}`)) {
    const m = /(\d+)[- ]drawer/i.exec(title);
    p.pulls = 'integrated';
    p.legH = 0;
    if (m) p.drawers = Math.max(1, Math.min(8, +m[1]));
    if (/dark[- ]brown/i.test(`${title} ${url}`)) p.color = '#483d33';
  }
  if (kind === 'art' || kind === 'wallShelf' || kind === 'mirror') spec.d = base.d;
  if (kind === 'rug' || kind === 'deskMat') spec.h = base.h;
  if (kind === 'rug') Object.assign(p, matLook(title, spec.w));
  if (kind === 'lamp' && given.w == null && spec.w === base.w && given.h != null) spec.w = spec.d = Math.max(3, Math.min(8, given.h * 0.6));
  return spec;
}
export const beddingSpec = (duvet: string, pillow?: string, sheet?: string): Spec => ({ kind: 'bed', target: 'bed', w: 0, d: 0, h: 0, dims: 'yours', props: { duvet, pillow: pillow || duvet, sheet: sheet || '#f2f0ea', throw: null } });

export async function readLink(url: string): Promise<Product> {
  try { return await (await fetch(`/api/product?url=${encodeURIComponent(url)}`)).json(); }
  catch (e: any) { return { ok: false, url, title: '', price: null, store: '', image: '', color: '', dims: null, note: 'Roomlab’s server isn’t running.' }; }
}
