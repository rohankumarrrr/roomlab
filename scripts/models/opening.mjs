import { fromTheApp } from './app.mjs';

const [{ useStore }, { HOME }] = await fromTheApp('/src/store.ts', '/src/home.ts');
const TIMES = 3, broken = [], plain = design => JSON.parse(JSON.stringify(design));
const shapes = { whole: design => design, 'without its own sizes or finds': ({ given, ...design }) => ({ ...design, specs: {}, drafts: {} }) };

function things(value, found = new Set()) {
  if (value && typeof value === 'object' && !found.has(value)) { found.add(value); Object.values(value).forEach(v => things(v, found)); }
  return found;
}
function read(design) {
  const ids = new Map(design.scenarios.flatMap(s => s.objects).map((o, i) => [o.id, `#${i}`]));
  return JSON.stringify(design, (key, value) => (key === 'id' || key === 'on' ? ids.get(value) ?? value : value));
}
const use = design => { const { edit } = useStore.getState(); edit(d => { Object.assign(d, design); }); edit(d => { d.activeId = d.scenarios.at(-1).id; d.scenarios[0].name += ' (used)'; for (const spec of Object.values(d.specs).slice(0, 1)) spec.h += 1; }); };

const fresh = read(HOME.seed());
let opened = 0;
for (let version = 1; version <= HOME.version; version++) for (const [shape, cut] of Object.entries(shapes)) {
  const file = JSON.stringify({ ...cut(plain(HOME.seed())), version }), before = [], what = `a design of version ${version}, ${shape}`;
  let first;
  for (let time = 1; time <= TIMES; time++) {
    let design;
    try { design = HOME.migrate(JSON.parse(file)); } catch (e) { broken.push(`${what}, doesn’t open the ${time === 1 ? 'first' : 'next'} time: ${e.message}`); break; }
    opened++;
    const now = read(design), shared = [...things(design)].find(t => before.some(b => b.has(t)));
    first ??= now;
    if (now !== first) broken.push(`${what}, opens differently after one has been used`);
    if (shared) broken.push(`${what}, shares a thing with one opened earlier: ${JSON.stringify(shared).slice(0, 80)}`);
    before.push(things(design));
    use(design);
  }
}
const [one, two] = [HOME.seed(), HOME.seed()], both = things(two);
if ([...things(one)].some(t => both.has(t))) broken.push('two new rooms share a thing');
if (read(HOME.seed()) !== fresh) broken.push('using a design changes what a new room starts with');

for (const line of broken.slice(0, 8)) console.log(`FAIL ${line}`);
console.log(`opening model: ${opened} designs opened, from every version up to ${HOME.version}, each ${TIMES} times in one session, ${broken.length} not held`);
process.exit(broken.length ? 1 : 0);
