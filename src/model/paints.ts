import data from '../data/paints.json';
import { openings } from './geom';
import type { Paint, PaintState, RoomSpec, WallId } from './types';
import { WALLS } from './types';

export interface PaintColor { code: string; name: string; hex: string; family: string; lrv?: number }
export interface Tier { id: string; name: string; gal: number }
interface PaintBook {
  brand: string; store: string; priced: string; usual: string; sample: number;
  tiers: Tier[]; supplies: { name: string; price: number }[];
  colors: { code?: string; name: string; hex: string; family: string; lrvEstimated?: number }[];
}
const book = data as PaintBook;
export const { brand: BRAND, store: PAINT_STORE, priced: PRICED, usual: USUAL_TIER, sample: SAMPLE, tiers: TIERS, supplies: SUPPLIES } = book;
export const COLOURS: PaintColor[] = book.colors.map(c => ({ code: c.code || '', name: c.name, hex: c.hex, family: c.family, lrv: c.lrvEstimated }));
export const FAMILIES: [string, string][] = ([
  ['white', 'Whites'], ['neutral', 'Neutrals'], ['gray', 'Grays'], ['blue', 'Blues'], ['green', 'Greens'],
  ['teal', 'Teals'], ['purple', 'Purples'], ['warm', 'Warm accents'], ['dark', 'Darks'],
] as [string, string][]).filter(([f]) => COLOURS.some(c => c.family === f));

export const toPaint = (c: PaintColor): Paint => ({ hex: c.hex, name: c.name, code: c.code || undefined, brand: BRAND || undefined, lrv: c.lrv });
export function named(name: string, fallback: string): Paint {
  const c = COLOURS.find(z => z.name === name);
  return c ? toPaint(c) : { hex: fallback, name };
}
export const samePaint = (a: Paint, b: Paint) => a.hex.toLowerCase() === b.hex.toLowerCase() && a.name === b.name;

const EACH = 11;
export const FEW: PaintColor[] = (() => {
  const by = FAMILIES.map(([f]) => COLOURS.filter(c => c.family === f)), out: PaintColor[] = [];
  for (let i = 0; out.length < EACH && by.some(list => list.length > i); i++) for (const list of by) { const c = list[Math.floor(list.length / 2) + i]; if (c && out.length < EACH) out.push(c); }
  return out;
})();

export const COVERAGE = 375;
export const COATS = 2;

export function wallAreas(r: RoomSpec): Record<WallId, number> {
  const out = {} as Record<WallId, number>;
  for (const w of WALLS) out[w] = ((w === 'window' || w === 'door' ? r.width : r.depth) * (r.wallHeight - r.baseboard)) / 144;
  for (const o of openings(r)) out[o.wall] -= ((o.u1 - o.u0 + 2 * o.c) * (o.v1 - Math.max(o.v0 - o.c, r.baseboard) + o.c)) / 144;
  return out;
}

export interface PaintOrder { colours: { paint: Paint; sqft: number; gallons: number; walls: WallId[] }[]; gallons: number; paintCost: number; supplies: number; total: number; tier: Tier }
export function paintOrder(r: RoomSpec, p: PaintState, tierId = USUAL_TIER): PaintOrder {
  const areas = wallAreas(r), tier = TIERS.find(t => t.id === tierId) || TIERS[0];
  const colours: PaintOrder['colours'] = [];
  for (const w of WALLS) {
    let g = colours.find(c => samePaint(c.paint, p.walls[w]));
    if (!g) colours.push((g = { paint: p.walls[w], sqft: 0, gallons: 0, walls: [] }));
    g.sqft += areas[w]; g.walls.push(w);
  }
  for (const c of colours) c.gallons = Math.max(1, Math.ceil((c.sqft * COATS) / COVERAGE));
  const gallons = colours.reduce((a, c) => a + c.gallons, 0);
  const paintCost = gallons * tier.gal, supplies = SUPPLIES.reduce((a, s) => a + s.price, 0);
  return { colours, gallons, paintCost, supplies, total: Math.round((paintCost + supplies) * 100) / 100, tier };
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const isLight = (hex: string) => { const [r, g, b] = hexToRgb(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b > 150; };
