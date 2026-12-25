import { fromTheApp } from './app.mjs';

const MOST_SHOWN = 5, MODES = ['off', 'basic', 'spine', 'channel'], SCREENS = [0, 1, 2];
const [{ HOME }, { buildDeskCables, cablesDrawnFrom }] = await fromTheApp('/src/home.ts', '/src/model/cables.ts');

const PARTS = {
  'Cable tray': ['CMP502 19.7″', 'CMP051 31.5″', 'AC06 16.5″'],
  'Surge protector': ['Flat plug, black', 'Anker 351, white'],
  'Leg cable channel': ['14″ steel', '14″ steel, 2-pack', 'Uplift 16.3″'],
  'Braided cable sleeve': ['10 ft', '25 ft'],
  'Cable clips': ['Clips', 'Velcro ties'],
  'Baseboard cord cover': ['White', 'Black', 'D-Line half-round'],
};
const usual = () => ({ items: Object.entries(PARTS).map(([name, titles], i) => ({ id: `part-${i}`, name, guess: 20, pick: `part-${i}-0`, options: titles.map((title, k) => ({ id: `part-${i}-${k}`, title, price: 20 + k })) })) });
const changed = change => { const plan = usual(); change(plan); return plan; };
const DRAWN_THE_SAME = [
  ['a price', changed(p => { for (const item of p.items) for (const o of item.options) o.price += 7; })],
  ['a guess', changed(p => { for (const item of p.items) item.guess += 7; })],
  ['a title', changed(p => { p.items[0].options[0].title += ', new listing'; })],
  ['an option nobody picked', changed(p => { p.items[0].options.push({ id: 'another', title: 'Another', price: 9 }); })],
  ['a part that isn’t a cable’s', changed(p => { p.items.push({ id: 'lamp', name: 'Lamp', guess: 40, options: [] }); })],
];
const OTHER_PLANS = [
  ['no plan', null],
  ...Object.keys(PARTS).flatMap((name, i) => [
    ...PARTS[name].map((title, k) => [`${name}: ${title}`, changed(p => { p.items[i].pick = `part-${i}-${k}`; })]),
    [`${name} already owned`, changed(p => { p.items[i].have = true; })],
    [`${name} not on the list`, changed(p => { p.items.splice(i, 1); })],
  ]),
];

const { room } = HOME.seed(), broken = [];
const layoutOf = (mode, screens) => ({
  id: 'one', choices: {}, paint: {}, objects: [
    { id: 'desk', kind: 'standingDesk', name: 'Desk', x: room.width / 2, z: 20, rot: 0, w: 55, d: 28, h: 28.5, props: { cables: mode } },
    ...Array.from({ length: screens }, (_, i) => ({ id: `screen-${i}`, kind: 'monitor', name: 'Screen', on: 'desk', x: room.width / 2 + i * 10, z: 16, rot: 0, w: 24, d: 8, h: 18, props: {} })),
  ],
});
const drawing = (sc, plan) => { const made = buildDeskCables(room, sc, sc.objects[0], plan); if (!made) return 'nothing'; const { hardware, ...drawn } = made; return JSON.stringify(drawn); };
let compared = 0, redraws = 0;
for (const mode of MODES) for (const screens of SCREENS) {
  const sc = layoutOf(mode, screens), where = `${mode} with ${screens} screens`, plans = [['the usual plan', usual()], ...DRAWN_THE_SAME, ...OTHER_PLANS].map(([name, plan]) => ({ name, said: cablesDrawnFrom(plan, sc), drawn: drawing(sc, plan) }));
  for (const [i, a] of plans.entries()) for (const b of plans.slice(i + 1)) {
    compared++;
    if (a.drawn !== b.drawn) redraws++;
    if (a.said === b.said && a.drawn !== b.drawn) broken.push(`${where}: going from ${a.name} to ${b.name} draws other cables, and the room wouldn’t light them again`);
  }
  for (const [name] of DRAWN_THE_SAME) if (plans.find(p => p.name === name).said !== plans[0].said) broken.push(`${where}: changing ${name} would light the room again and stop a render`);
}
if (!redraws) broken.push('no plan here draws other cables, so nothing was tried');
if (broken.length) { console.error(`cables model: ${broken.length} broken\n  ${broken.slice(0, MOST_SHOWN).join('\n  ')}`); process.exit(1); }
console.log(`cables model: ${compared} changes of plan, ${redraws} that draw other cables: each of those lights the room again, and a price, a guess, a title or another part never does`);
