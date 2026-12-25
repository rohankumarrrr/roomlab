import { fromTheApp } from './app.mjs';
import { writtenSizes } from './written.mjs';

const THE_USUAL = 'the usual size', MOST_SHOWN = 12, MADE_UP = process.argv.includes('--quick') ? 4000 : 20000, SAME = 0.02, LEAST_FOUND = 0.55, FLAT = 2;
const NAMES = {
  'Area Rug': {
    [`Washable rug, 5'3" x 7'6"`]: '63 x 90', [`Washable rug 7'10" x 10'3", grey`]: '94 x 123', [`Runner 2'6" x 8'`]: '30 x 96', [`Rug 5' x 8'`]: '60 x 96', 'Rug, 5 x 8 ft': '60 x 96', 'Rug 5 ft 3 in x 7 ft 6 in': '63 x 90',
    'Rug 160 x 230 cm': '62.99 x 90.55', [`Rug (Set of 2) 5' x 8'`]: '60 x 96', [`Rug 5' x 8' (60" x 96")`]: '60 x 96', [`Floor mat with grip, low weave, 36" x 48", 2 pieces`]: '36 x 48',
    'Rug 5 x 8': THE_USUAL, 'Rug 8 x 10': THE_USUAL, [`Rug 9' x 12'`]: THE_USUAL, 'Rug 8 x 10 in Grey': THE_USUAL, 'Rug 1.200 x 800 mm': THE_USUAL, [`Rug, 5' x 8' or 8' x 10'`]: THE_USUAL, [`Rug pad for 5' x 8' rug`]: THE_USUAL, 'Round rug, 60 in x 60 in diameter': THE_USUAL,
  },
  Desk: {
    'Desk 1200 x 600 mm': '47.24 x 23.62', 'Desk 48 x 24 in': '48 x 24', 'Desk, 24"D x 48"W': '48 x 24', 'Desk with drawers, 48 x 24 in': '48 x 24', [`Desk, 48"W x 24"D x 30"H`]: '48 x 24 x 30',
    'Standing desk, 48 × 30': THE_USUAL, 'Sit stand desk - Bamboo, Light, 60x30, White': THE_USUAL, 'Desk 120 x 60': THE_USUAL, 'Desk with monitor shelf 40 x 8 in': THE_USUAL, 'Desk 72"W x 30"H': THE_USUAL, 'Desk 48 x 24 in, drawers 14 x 12 in': THE_USUAL, 'Folding desk, folds to 24 x 24 in': THE_USUAL,
    'Desk 48x24 or 60x30 in': THE_USUAL, 'Desk 48x24 (60x30 in)': THE_USUAL, 'Desk 48 in or 60 x 30 in': THE_USUAL, 'Desk 60 x 30 in or 48 in': THE_USUAL, 'Desk, width 48 in, depth 24 in, 60 x 30 in': THE_USUAL, 'Desk 48 in wide, 24 in deep, 60 x 30 in': THE_USUAL, 'Desk 120 x 60 cm/47 x 24 in': '47.24 x 23.62', 'Desk 48 x 24 in, 30 in high': '48 x 24',
  },
  'Desk Mat': { 'Felt desk mat, 35.4" x 15.7", sand': '35.4 x 15.7 x 0.15', 'Desk mat 80 x 40 cm': '31.5 x 15.75', 'Desk pad, wool': THE_USUAL },
  Nightstand: { 'Nightstand, 20 x 16 in': '20 x 16', 'Nightstand 20"W x 16"D x 24"H': '20 x 16 x 24', 'Nightstand 15.7 x 15.7 x 22 in': THE_USUAL },
  Bookcase: { 'Bookcase (H x W x D) 72 x 36 x 14 in': '36 x 14 x 72', 'Bookcase 36 x 72 in': THE_USUAL, 'Bookcase 72 x 36 x 14 in': THE_USUAL },
  'Full Bed': { 'Bed frame 56 x 78 in': '56 x 78', 'Bed frame for 54 x 75 in mattress': THE_USUAL, 'Bed frame, pale ash, Full': THE_USUAL },
  Poster: { 'Framed print 18 x 24 in': '18 x ? x 24', 'Print 11x14 in matted to 8x10 in': THE_USUAL },
  'Monitor arm': { 'Monitor arm, VESA 100 x 100': THE_USUAL, 'Monitor arm, VESA 100 x 100 mm': THE_USUAL, '34" ultrawide, 3440 x 1440': THE_USUAL },
  'Desk Clock': { 'Pixel clock 128 x 64': THE_USUAL, 'Clock 8 x 4 in': THE_USUAL, 'Clock 8"W x 4"D x 5"H': '8 x 4 x 5' },
};

const [{ useStore }, { HOME }] = await fromTheApp('/src/store.ts', '/src/home.ts');
const specsOf = (items, saved = {}) => {
  const design = { ...HOME.seed(), specs: saved };
  useStore.setState({ loaded: true, design });
  useStore.getState().takePlan({ items });
  return { before: design, after: useStore.getState().design };
};
const itemsFrom = names => Object.entries(names).map(([name, titles], i) => ({ id: `item-${i}`, name, guess: 0, options: Object.keys(titles).map((title, k) => ({ id: `option-${i}-${k}`, title, price: 1 })) }));
const broken = [], items = itemsFrom(NAMES), { after } = specsOf(items);
let ran = 0;

const reads = (spec, right) => (spec.dims === 'estimate' ? THE_USUAL : right.split(' x ').map((side, i) => (side === '?' ? '?' : [spec.w, spec.d, spec.h][i])).join(' x '));
for (const { id, name, options } of items) for (const option of options) {
  const right = NAMES[name][option.title], saw = reads(after.specs[option.id], right === THE_USUAL ? '1 x 1' : right);
  ran++;
  if (saw !== right) broken.push(`${name}: “${option.title}” should get ${right}, not ${saw}`);
}

const odd = i => ({ kind: 'box', w: 11 + i, d: 7, h: 3, props: { color: '#123456' }, dims: ['yours', 'listed', 'estimate'][i % 3] });
const saved = Object.fromEntries(items.flatMap(item => item.options).map((option, i) => [option.id, odd(i)]));
const kept = specsOf(items, saved);
if (kept.after !== kept.before) broken.push('a list whose options all have a saved size changed the design');
const [first, ...rest] = items[0].options, some = Object.fromEntries(rest.map((option, i) => [option.id, odd(i)])), { before, after: grown } = specsOf(items.slice(0, 1), some);
if (JSON.stringify({ ...grown, specs: 0 }) !== JSON.stringify({ ...before, specs: 0 }) || rest.some(o => grown.specs[o.id] !== before.specs[o.id])) broken.push('sizing one new option changed something else');
if (!grown.specs[first.id]) broken.push('an option with no saved size got none');

const side = (sides, ...names) => names.map(name => sides.find(s => s.label === name)?.v).find(v => v != null);
const topOf = sides => (!sides ? [null] : sides.some(s => s.label) ? [side(sides, 'W'), side(sides, 'D', 'L')] : sides.length === 2 ? sides.map(s => s.v).sort((x, y) => y - x) : [null]);
const made = [...writtenSizes(MADE_UP, 7)].map(({ text, right, or }) => ({ text, right: or ? [null] : topOf(right) }));
const tables = specsOf([{ id: 'tables', name: 'Nightstand', guess: 0, options: made.map(({ text }, i) => ({ id: `table-${i}`, title: text, price: 1 })) }]).after.specs;
const tally = { right: 0, blank: 0, wrong: 0 }, says = made.filter(({ right }) => right.every(v => v != null)).length;
made.forEach(({ text, right }, i) => {
  const { w, d, dims } = tables[`table-${i}`], fits = right.every((v, k) => Math.abs(v - [w, d][k]) <= SAME);
  const saw = dims === 'estimate' ? 'blank' : fits ? 'right' : 'wrong';
  tally[saw]++;
  if (saw === 'wrong') broken.push(`“${text}” should get ${right.every(v => v != null) ? `${right.join(' x ')} or ` : ''}${THE_USUAL}, not ${w} x ${d}`);
});
for (const [kind, name] of [['deskMat', 'Desk Mat'], ['keyboard', 'Keyboard']]) {
  const { h, dims } = specsOf([{ id: kind, name, guess: 0, options: [{ id: kind, title: name, price: 1 }] }]).after.specs[kind];
  if (dims !== 'estimate' || h > FLAT) broken.push(`a ${name.toLowerCase()} with no size is drawn ${h} in high`);
}
const share = n => `${((100 * n) / says).toFixed(1)}%`;
if (tally.right / says < LEAST_FOUND) broken.push(`only ${share(tally.right)} of made-up names give their size, under ${LEAST_FOUND * 100}%`);
if (broken.length) { console.error(`names model: ${broken.length} broken\n${broken.slice(0, MOST_SHOWN).map(b => `  ${b}`).join('\n')}`); process.exit(1); }
console.log(`names model: ${ran} names on the list give an option with no saved size the one they say, or ${THE_USUAL} marked as a guess. A saved size is never changed. Of ${made.length.toLocaleString('en-US')} made-up names none get a wrong one, and of the ${says.toLocaleString('en-US')} that give one width and depth ${share(tally.right)} are read`);
process.exit(0);
