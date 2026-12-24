import type { Kind, Obj } from './types';

export interface Entry { id: string; label: string; group: string; kind: Kind; w: number; d: number; h: number; props?: Record<string, any>; wall?: boolean; note?: string }

export const bedProps = (p: Record<string, any> = {}) => ({
  base: 'legs', legH: 7, frame: '#6b4a34', headboard: 42, headStyle: 'panel', headColor: '#6b4a34', mattress: 10,
  sheet: '#f1eee8', duvet: '#e9e4da', pillow: '#f4f1ea', pillows: 2, throw: null, ...p,
});

export const KIND_LABEL: Record<Kind, string> = {
  bed: 'Bed', desk: 'Desk', standingDesk: 'Standing desk', chair: 'Chair', nightstand: 'Nightstand', dresser: 'Dresser',
  bookshelf: 'Bookshelf', rug: 'Rug or mat', walkingPad: 'Walking pad', monitor: 'Monitor', laptop: 'Laptop', keyboard: 'Keyboard',
  deskMat: 'Desk mat', lamp: 'Desk lamp', floorLamp: 'Floor lamp', plant: 'Plant', box: 'Box', bench: 'Bench',
  art: 'Poster or frame', wallShelf: 'Wall shelf', mirror: 'Mirror', vines: 'Ivy vines',
};

export const CATALOG: Entry[] = [
  { id: 'vine-strand', label: 'Ivy vine, one strand', group: 'Yours', kind: 'vines', w: 80, d: 2, h: 6, props: { layout: 'run', lights: false, fullness: 1 }, wall: true, note: '7 ft along a wall' },
  { id: 'vine-curtain', label: 'Ivy vines, hanging', group: 'Yours', kind: 'vines', w: 40, d: 2, h: 50, props: { layout: 'curtain', lights: false, fullness: 1 }, wall: true, note: 'a curtain of strands' },
  { id: 'astronaut', label: 'Astronaut galaxy projector', group: 'Yours', kind: 'box', w: 5.3, d: 4, h: 6.5, props: { model: 'astronaut', on: true, aim: 15, power: 1, color: '#f4f4f2', link: 'https://www.amazon.com/dp/B0BJF6GNPL' }, note: 'size is a guess' },
  { id: 'bed-full', label: 'Full bed', group: 'Sleep', kind: 'bed', w: 56, d: 78, h: 24, props: bedProps(), note: '54 × 75 mattress' },
  { id: 'bed-queen', label: 'Queen bed', group: 'Sleep', kind: 'bed', w: 62, d: 83, h: 24, props: bedProps(), note: '60 × 80 mattress' },
  { id: 'bed-twin', label: 'Twin XL bed', group: 'Sleep', kind: 'bed', w: 40, d: 83, h: 24, props: bedProps({ pillows: 1 }), note: '38 × 80 mattress' },
  { id: 'nightstand', label: 'Nightstand', group: 'Sleep', kind: 'nightstand', w: 20, d: 16, h: 24, props: { color: '#6b4a34', drawers: 2, legH: 4 } },
  { id: 'storklinta-2', label: 'STORKLINTA 2-drawer chest', group: 'Sleep', kind: 'nightstand', w: 19.625, d: 18.875, h: 20.875, props: { color: '#483d33', drawers: 2, legH: 0, pulls: 'integrated', store: 'IKEA', price: 89.99, link: 'https://www.ikea.com/us/en/p/storklinta-2-drawer-chest-dark-brown-oak-effect-70559297/' }, note: 'IKEA dark-brown oak effect' },

  { id: 'sdesk-63', label: 'Standing desk 63 × 31', group: 'Work', kind: 'standingDesk', w: 63, d: 31, h: 28.5, props: { top: '#b48a5e', frame: '#1b1b1d', min: 22.8, max: 48.4, sit: 28.5, stand: 44 } },
  { id: 'sdesk-55', label: 'Standing desk 55 × 28', group: 'Work', kind: 'standingDesk', w: 55, d: 28, h: 28.5, props: { top: '#b48a5e', frame: '#1b1b1d', min: 22.8, max: 48.4, sit: 28.5, stand: 44 } },
  { id: 'sdesk-48', label: 'Standing desk 48 × 24', group: 'Work', kind: 'standingDesk', w: 48, d: 24, h: 28.5, props: { top: '#b48a5e', frame: '#1b1b1d', min: 22.8, max: 48.4, sit: 28.5, stand: 44 } },
  { id: 'desk', label: 'Desk 47 × 24', group: 'Work', kind: 'desk', w: 47, d: 24, h: 30, props: { color: '#1d1b1c' } },
  { id: 'chair', label: 'Office chair', group: 'Work', kind: 'chair', w: 26, d: 26, h: 42, props: { color: '#1c1c1f' } },
  { id: 'pad', label: 'Walking pad', group: 'Work', kind: 'walkingPad', w: 20, d: 46, h: 4.5, props: {} },
  { id: 'monitor-34', label: 'Monitor 34″ ultrawide', group: 'Work', kind: 'monitor', w: 32.2, d: 9, h: 18.5, props: { panelH: 14.5 } },
  { id: 'monitor-27', label: 'Monitor 27″', group: 'Work', kind: 'monitor', w: 24.2, d: 8, h: 20, props: { panelH: 14.3 } },
  { id: 'mouse', label: 'Mouse', group: 'Work', kind: 'box', w: 2.5, d: 4.7, h: 1.5, props: { color: '#161618', model: 'mouse' } },
  { id: 'laptop', label: 'Laptop on a stand', group: 'Work', kind: 'laptop', w: 12.3, d: 9, h: 14, props: { stand: 6 } },

  { id: 'dresser', label: 'Dresser', group: 'Storage', kind: 'dresser', w: 36, d: 18, h: 32, props: { color: '#6b4a34', drawers: 3, legH: 4 } },
  { id: 'tallboy', label: 'Tall dresser', group: 'Storage', kind: 'dresser', w: 30, d: 18, h: 48, props: { color: '#6b4a34', drawers: 5, legH: 3 } },
  { id: 'bookshelf', label: 'Bookshelf', group: 'Storage', kind: 'bookshelf', w: 30, d: 12, h: 72, props: { color: '#e8e4dc', shelves: 5 } },
  { id: 'bench', label: 'Bench', group: 'Storage', kind: 'bench', w: 40, d: 16, h: 18, props: { color: '#6b4a34' } },
  { id: 'box', label: 'Anything (a box)', group: 'Storage', kind: 'box', w: 18, d: 18, h: 18, props: { color: '#8f8a96' }, note: 'Type its real size' },

  { id: 'rug-5x8', label: 'Rug 5 × 8', group: 'Floor and light', kind: 'rug', w: 60, d: 96, h: 0.4, props: { color: '#c9c2b4', border: '#b2aa9a' } },
  { id: 'chair-mat', label: 'Chair mat with a lip', group: 'Floor and light', kind: 'rug', w: 45, d: 53, h: 0.4, props: { color: '#e6eef2', shape: 'lip', lipW: 25, lipD: 12, clear: true } },
  { id: 'rug-round', label: 'Round rug 5′', group: 'Floor and light', kind: 'rug', w: 60, d: 60, h: 0.4, props: { color: '#c9c2b4', shape: 'round' } },
  { id: 'rug-4x6', label: 'Rug 4 × 6', group: 'Floor and light', kind: 'rug', w: 48, d: 72, h: 0.4, props: { color: '#c9c2b4', border: '#b2aa9a' } },
  { id: 'floor-lamp', label: 'Floor lamp', group: 'Floor and light', kind: 'floorLamp', w: 12, d: 12, h: 62, props: { color: '#1b1b1d', on: true } },
  { id: 'lamp', label: 'Desk lamp', group: 'Floor and light', kind: 'lamp', w: 6, d: 6, h: 18, props: { color: '#b9bcc2', on: true } },
  { id: 'plant-s', label: 'Small plant', group: 'Floor and light', kind: 'plant', w: 6, d: 6, h: 10, props: { pot: '#e7e2d8' } },
  { id: 'plant-l', label: 'Floor plant', group: 'Floor and light', kind: 'plant', w: 15, d: 15, h: 44, props: { pot: '#3a3a3e' } },

  { id: 'poster-18', label: 'Poster 18 × 24', group: 'Walls', kind: 'art', w: 18, d: 0.15, h: 24, props: { color: '#3d4a63', border: 0 }, wall: true },
  { id: 'poster-24', label: 'Poster 24 × 36', group: 'Walls', kind: 'art', w: 24, d: 0.15, h: 36, props: { color: '#5a3f52', border: 0 }, wall: true },
  { id: 'frame-12', label: 'Record frame 12½″', group: 'Walls', kind: 'art', w: 12.5, d: 0.8, h: 12.5, props: { color: '#2b2b30', frame: '#111113', border: 0.5 }, wall: true },
  { id: 'frame-16', label: 'Frame 16 × 20', group: 'Walls', kind: 'art', w: 17.5, d: 0.9, h: 21.5, props: { color: '#d9d4c8', frame: '#111113', border: 0.75 }, wall: true },
  { id: 'shelf', label: 'Wall shelf', group: 'Walls', kind: 'wallShelf', w: 24, d: 6, h: 1.25, props: { color: '#f2f0ea' }, wall: true },
  { id: 'mirror', label: 'Mirror', group: 'Walls', kind: 'mirror', w: 20, d: 1, h: 60, props: { frame: '#1b1b1d' }, wall: true },
];

export const plainEntry = (kind: Kind): Entry => CATALOG.find(e => e.kind === kind && !(e.props && e.props.model) && e.group !== 'Yours') || CATALOG.find(e => e.kind === kind) || entryById('box')!;
export const entryById = (id: string): Entry | undefined => CATALOG.find(e => e.id === id);

export const WOOD_CLOCK = '#e4d6c6';
export const DL7400_COLOR = '#3b3d42';
export const DL7400_SIZE = { w: 7.68, d: 3.62, h: 1.85 } as const;
export function lookFor(title: string, url = ''): Record<string, any> {
  const t = title.toLowerCase();
  if (/\bdl7400\b|\ba83b3\b/i.test(`${title} ${url}`) || (/\banker\b/.test(t) && /\bprime\b/.test(t) && /\bdock/.test(t))) {
    return { model: 'dl7400', color: DL7400_COLOR };
  }
  if (/\bclock\b/.test(t) && /\b(digital|led|alarm)\b/.test(t) && !/\b(wall clock|analog|analogue|projector)\b/.test(t)) {
    const wooden = /\b(wood|wooden|bamboo)\b/.test(t);
    return { model: 'ledclock', shape: /\b(triang\w*|wedge|prism)\b/.test(t) ? 'wedge' : 'block', finish: wooden ? 'wood' : 'plastic', color: wooden ? WOOD_CLOCK : '#1f1f22', led: '#ffffff' };
  }
  return {};
}

export function kindForName(name: string): Kind | null {
  const n = name.toLowerCase();
  if (/bedding|duvet|sheet|comforter|keycap|paint|bulb|webcam|supplies/.test(n)) return null;
  if (/walking pad|treadmill/.test(n)) return 'walkingPad';
  if (/desk mat|deskmat|desk pad/.test(n)) return 'deskMat';
  if (/office mat|rug|carpet/.test(n)) return 'rug';
  if (/standing desk|^desk$/.test(n)) return 'standingDesk';
  if (/bed\b/.test(n)) return 'bed';
  if (/chair/.test(n)) return 'chair';
  if (/monitor|display/.test(n)) return 'monitor';
  if (/laptop/.test(n)) return 'laptop';
  if (/keyboard$/.test(n)) return 'keyboard';
  if (/floor lamp/.test(n)) return 'floorLamp';
  if (/lamp/.test(n)) return 'lamp';
  if (/plant/.test(n)) return 'plant';
  if (/nightstand|bedside/.test(n)) return 'nightstand';
  if (/dresser|drawers/.test(n)) return 'dresser';
  if (/shelf|bookcase/.test(n)) return 'bookshelf';
  if (/poster|frame|print/.test(n)) return 'art';
  if (/mirror/.test(n)) return 'mirror';
  return 'box';
}

export function sizeFromTitle(title: string): { w: number; d: number } | null {
  const m = title.match(/(\d{2,3}(?:\.\d+)?)\s*(?:"|”|″|in\.?|inch(?:es)?)?\s*[x×]\s*(\d{1,3}(?:\.\d+)?)/i);
  if (!m) return null;
  const a = +m[1], b = +m[2];
  return a >= 8 && b >= 4 && a <= 120 && b <= 120 ? { w: Math.max(a, b), d: Math.min(a, b) } : null;
}

export const fromEntry = (e: Entry): Omit<Obj, 'id' | 'x' | 'z' | 'rot'> => ({ kind: e.kind, name: e.label.replace(/ \d.*$/, ''), w: e.w, d: e.d, h: e.h, props: { ...(e.props || {}) } });
