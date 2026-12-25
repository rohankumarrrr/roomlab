import { fromTheApp } from './app.mjs';

const [{ useStore }, { canShow }, { HOME }, { isDesign }, { listOf, verdictOf }, { lightModel }, { fromEntry, plainEntry, KIND_LABEL }, { WALLS }] = await fromTheApp('/src/store.ts', '/src/io.ts', '/src/home.ts', '/src/save.ts', '/src/ui/use.ts', '/src/three/Lights.tsx', '/src/model/catalog.ts', '/src/model/types.ts');
const DAMAGE = { gone: undefined, null: null, text: 'text', 'a number': 5, 'a list': [], empty: {} }, kinds = Object.keys(KIND_LABEL);
const whole = JSON.parse(JSON.stringify(HOME.migrate(HOME.seed()))), open = whole.scenarios.findIndex(s => s.id === whole.activeId), other = (open + 1) % whole.scenarios.length;
whole.scenarios[open].objects = kinds.map((kind, i) => ({ id: `piece-${kind}`, x: 20 + i, z: 20 + i, rot: 0, ...fromEntry(plainEntry(kind)), ...(plainEntry(kind).wall ? { wall: 'left', u: 40, v: 50 } : {}) }));
const items = Object.keys(whole.drafts), added = items.find(id => whole.drafts[id].length);
whole.scenarios[open].choices[added] = whole.drafts[added][0].id;
const plan = { items: ['made-up', ...items].map(id => ({ id, name: 'Nightstand', options: [{ id: `${id}-option`, title: 'Nightstand', price: 5 }] })) };

const EVERY = !process.argv.includes('--quick'), ALIKE = ['specs', 'drafts', 'views', 'given'], FULL_PIECES = 2;
function alike(path) {
  const [top, at, part, piece] = path;
  if (ALIKE.includes(top) || (top === 'scenarios' && at !== undefined && +at !== open)) return true;
  return part === 'objects' && piece !== undefined && +piece >= FULL_PIECES;
}
function everyPlace(v, path = []) {
  if (!v || typeof v !== 'object') return [];
  const all = Object.keys(v), some = EVERY || !alike(path) ? all : all.filter((k, i) => k === 'props' || i < 1);
  return some.flatMap(k => [[...path, k], ...everyPlace(v[k], [...path, k])]);
}
function damaged(path, how) {
  const design = structuredClone(whole), last = path.at(-1), holder = path.slice(0, -1).reduce((v, k) => v[k], design);
  if (how !== 'gone') holder[last] = structuredClone(DAMAGE[how]); else if (Array.isArray(holder)) holder.splice(last, 1); else delete holder[last];
  return design;
}
function draws(design) {
  useStore.setState({ design: structuredClone(whole), remote: plan, loaded: true, trial: null, selection: [] });
  useStore.getState().show(design, false);
  const shown = useStore.getState().design, sc = shown.scenarios.find(s => s.id === shown.activeId) || shown.scenarios[0];
  verdictOf(shown.room, sc); listOf(shown, plan); listOf(shown, null); lightModel(shown.room, sc.light, 1);
}

const broken = [];
let ran = 0, refused = 0;
const readable = design => { try { return isDesign(design) && !!HOME.migrate(structuredClone(design)); } catch { return false; } };
for (const path of everyPlace(whole)) for (const how of Object.keys(DAMAGE)) {
  const design = damaged(path, how), before = JSON.stringify(design), says = canShow(design);
  ran++;
  if (JSON.stringify(design) !== before) broken.push(`${path.join('.')} ${how}: asking whether it can be shown changes it`);
  if (!says) { refused++; continue; }
  try { draws(design); } catch (e) { broken.push(`${path.join('.')} ${how}: it may be shown, and showing it fails: ${e.message}`); }
}
const layout = (...rest) => ['scenarios', open, ...rest], piece = (...rest) => layout('objects', 0, ...rest), wall = w => layout('paint', 'walls', w);
const BREAKS = [
  [piece(), 'null', 'text', 'a number', 'a list', 'empty'], [piece('props'), 'gone', 'null'],
  [['room'], 'gone', 'null', 'text', 'empty'], [['room', 'width'], 'gone', 'null', 'text'], [['room', 'depth'], 'gone', 'null', 'text'], [['room', 'window'], 'null'],
  [['room', 'closet'], 'null', 'empty'], [['room', 'closet', 'depth'], 'gone', 'null', 'text'],
  [layout('paint'), 'gone', 'null'], ...WALLS.map(w => [wall(w), 'gone', 'null']), [layout('paint', 'ceiling'), 'gone', 'null'], [layout('paint', 'trim'), 'gone', 'null'],
  [layout('light'), 'gone', 'null'], [layout('light', 'blinds'), 'gone', 'null'], [layout('light', 'tint'), 'a number'], [layout('name'), 'empty'], [layout('choices'), 'gone', 'null'],
  [['drafts'], 'null', 'text'], [['drafts', added], 'text', 'a number', 'empty'], [['drafts', added, 0], 'null'],
];
const OPENS = [
  [piece('kind'), 'gone', 'text'], [piece('name'), 'gone'], [piece('id'), 'gone'], [piece('x'), 'gone'], [piece('w'), 'text'], [piece('props'), 'text', 'empty'],
  [['room', 'window'], 'empty'], [['room', 'wallHeight'], 'gone'], [wall('left'), 'text'], [layout('paint', 'walls', 'left', 'hex'), 'gone'], [layout('light', 'tint'), 'gone', 'null', 'text'],
  [layout('name'), 'gone', 'null', 'a number', 'a list'], [layout('choices'), 'empty'], [['activeId'], 'gone', 'text'],
  [['drafts', added], 'gone', 'null', 'a list'], ...items.filter(id => !whole.scenarios[open].choices[id]).map(id => [['drafts', id], 'text', 'a number', 'empty']), [['scenarios', other, 'objects', 0], 'null', 'text'], [['scenarios', other, 'choices'], 'gone'],
];
for (const [path, ...hows] of BREAKS) for (const how of hows) if (canShow(damaged(path, how))) broken.push(`${path.join('.')} ${how}: it takes the page down, and may be shown`);
for (const [path, ...hows] of OPENS) for (const how of hows) if (!canShow(damaged(path, how))) broken.push(`${path.join('.')} ${how}: the page opens with it, and it’s refused`);
if (!canShow(whole) || !readable(whole)) broken.push('a whole design is refused');
if (broken.length) { console.error(`opens model: ${broken.length} of ${ran} broken\n${broken.slice(0, 20).map(b => `  ${b}`).join('\n')}`); process.exit(1); }
console.log(`opens model: ${ran} damaged designs, ${refused} refused. What may be shown can be shown, and asking changes nothing.`);
