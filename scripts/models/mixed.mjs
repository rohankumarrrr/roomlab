const PRODUCTS = ['Writing Desk', 'Side Table', 'Nightstand', 'Bookcase', 'Dining Chair', 'Area Rug', 'Floor Lamp', 'Dresser', 'Platform Bed', 'Bench', 'Monitor Stand', 'Wall Mirror', 'Storage Box', 'Wall Shelf', 'Desk Mat', 'Sofa', 'Media Console', 'Plant Stand', 'Office Chair', 'Coffee Table'];
const NAMES = ['Alder', 'Marlow', 'Tessa', 'Hollis', 'Birk', 'Linden', 'Orla', 'Fern'];
const KNOWN = ['Package', 'Carton', 'Shipping box', 'Seat', 'Drawer', 'Drawer interior', 'Tabletop', 'Base', 'Shade', 'Mattress', 'Folded', 'Opening', 'Cushion', 'Each shelf', 'Box 1', 'Shipping carton', 'Inner box', 'Backrest', 'Footrest', 'Keyboard tray'];
const UNKNOWN = ['Ottoman', 'Pouf', 'Basket', 'Vase', 'Hamper', 'Stool', 'Lid', 'Pot', 'Topper', 'Riser', 'Organizer', 'Caddy', 'Canopy', 'Trundle', 'Rug pad', 'Bin', 'Side piece', 'Chaise', 'Wing', 'Ladder'];
const TAILS = ['', '', ' dimensions', ' size', ' measurements', ' (W x D x H)'], OTHERS = ['You may also like', 'Similar items', 'Related products', 'Customers also viewed'];
const ROWS_BETWEEN = [[], [], ['Solid oak and steel.'], ['Weight: 32 lb'], ['Free shipping'], ['Color: Walnut'], ['Assembly required'], ['Materials', 'Oak, steel']];
const LEAST = 5, SPREAD = 90, APART = 2, IN_ONE_LINE = 0.35, WITH_OTHERS = 0.3, MOST_THINGS = 4;

export function* mixedPages(count, seed) {
  let s = seed;
  const roll = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const upTo = n => Math.floor(roll() * n), pick = list => list[upTo(list.length)], often = share => roll() < share;
  const write = ([w, d, h]) => pick([`${w} x ${d} x ${h} in`, `${w}"W x ${d}"D x ${h}"H`, `${w}" x ${d}" x ${h}"`, `${w} in W x ${d} in D x ${h} in H`]);
  const lines = ([w, d, h], [W, D, H] = ['Width', 'Depth', 'Height']) => { const all = [`${W}: ${w} in`, `${D}: ${d} in`, `${H}: ${h} in`]; return often(0.3) ? [all[2], all[0], all[1]] : all; };
  const linesOf = (thing, size) => lines(size, ['width', 'depth', 'height'].map(side => `${thing} ${side}`));

  for (let i = 0; i < count; i++) {
    const used = [], side = () => { let v; do v = LEAST + upTo(SPREAD); while (used.some(u => Math.abs(u - v) <= APART)); used.push(v); return v; }, size = () => [side(), side(), side()];
    const product = pick(PRODUCTS), name = `${pick(NAMES)} ${product}`, own = size(), [w, d] = own, ours = write(own);
    const { title = name, rows = [], said = true } = pick([
      { rows: [`Dimensions: ${ours}`] }, { rows: [`Product dimensions: ${ours}`] }, { rows: ['Dimensions', ours] }, { rows: [`Size: ${ours}`] }, { rows: [`Overall dimensions: ${ours}`] }, { rows: [`Overall: ${ours}`] }, { rows: ['Dimensions', ...lines(own)] },
      { rows: lines(own) }, { rows: linesOf('Overall', own) }, { rows: linesOf('Item', own) }, { rows: ['Measurements', ...linesOf('Product', own)] }, { rows: [`${product} dimensions: ${ours}`] }, { rows: ['Dimensions', `${product}: ${ours}`] },
      { title: `${name}, ${ours}` }, { title: `${name} ${w} x ${d} in` }, { title: `${name} ${w} x ${d} in`, rows: [`Dimensions: ${ours}`] }, { rows: [`Solid and simple, ${ours}.`], said: false }, { said: false },
    ]);
    const another = () => {
      const thing = pick(often(0.5) ? KNOWN : UNKNOWN), theirs = size(), written = write(theirs), low = thing.toLowerCase(), heading = `${thing}${pick(TAILS)}`;
      return pick([[`${heading}: ${written}`], [`${heading}: ${written}`], linesOf(thing, theirs), [heading, written], [heading, ...lines(theirs)], [`The ${low} measures ${written}.`], [`Comes with a ${low} (${written}).`],
        [`${pick(['Fits', 'Holds', 'For', 'Made for'])} a ${low} up to ${written}`], [`Shown with the ${pick(NAMES)} ${low}, ${written}`], [`${written} (${low})`]]);
    };
    const blocks = Array.from({ length: 1 + upTo(MOST_THINGS) }, another);
    blocks.splice(upTo(blocks.length + 1), 0, rows);
    if (often(WITH_OTHERS)) blocks.push([pick(OTHERS), `${pick(NAMES)} ${pick(PRODUCTS)}`, `Dimensions: ${write(size())}`, `${pick(NAMES)} ${pick(PRODUCTS)} ${write(size())}`]);
    const all = [title, '$129.00', ...blocks.flatMap(block => [...block, ...pick(ROWS_BETWEEN)])], inRows = !often(IN_ONE_LINE);
    yield { title, own, said, inRows, text: all.join(inRows ? '\n' : pick([' ', ' ', '. ', ' | '])) };
  }
}

const AT = { W: 0, D: 1, H: 2 }, isSide = (a, b) => Math.abs(a - b) < 0.02;
export const isItsOwn = (parts, own) => parts.every(({ v, label }) => (label ? isSide(v, own[AT[label]]) : own.some(side => isSide(v, side))));
