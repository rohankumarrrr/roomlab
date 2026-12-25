const IN = { in: 1, ft: 12, cm: 1 / 2.54, mm: 1 / 25.4, m: 39.3701 }, LONGEST = 132;
const TIMES = [' x ', 'x', ' × ', '×', ' X ', ' by ', '*', ' * '], INCH = ['"', '”', '″', "''", '’’', ' in', ' in.', ' inches', ' Inch', '-inch', 'in', ' "'], FOOT = ["'", '’', '′', ' ft', 'ft', ' ft.', ' feet', '-ft'], CM = [' cm', 'cm', ' CM', ' centimetres', ' centimeters'], MM = [' mm', 'mm', ' millimetres'], M = [' m', 'm', ' metres'];
const AFTER = [['W', 'D', 'H'], [' W', ' D', ' H'], [' (W)', ' (D)', ' (H)'], [' wide', ' deep', ' high'], ['W', 'L', 'H'], [' W', ' L', ' H']], BEFORE = [['W', 'D', 'H'], ['W ', 'D ', 'H '], ['W: ', 'D: ', 'H: '], ['Width ', 'Depth ', 'Height ']], LETTER = { w: 'W', d: 'D', h: 'H', l: 'L' };
const OR_SO = '/95x75 in', OTHER_SIZE = [{ v: 95, label: '' }, { v: 75, label: '' }];
const JOINED = [' x ', 'x', ' × ', '×', ' by ', '*', ' * ', '/', ', '], IN_ORDER = { 3: ['WDH', 'HWD', 'LWH', 'DWH', 'WHD'], 2: ['WD', 'WH', 'HW', 'LW', 'WL'] }, IN_FULL = { W: 'Width', D: 'Depth', H: 'Height', L: 'Length' }, NOT_OURS = ['B x T x H', 'HxBxT', 'L x W x T', 'Diameter x Height', 'Ø x H'];
const LINES = [['Width: ', 'Depth: ', 'Height: '], ['Width ', 'Depth ', 'Height '], ['Overall Width - ', 'Overall Depth - ', 'Overall Height - '], ['Item width: ', 'Item length: ', 'Item height: ']];

export function* writtenSizes(count, seed) {
  let s = seed;
  const roll = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const upTo = n => Math.floor(roll() * n), pick = list => list[upTo(list.length)], often = share => roll() < share;
  const inches = () => { const n = 4 + upTo(90), part = pick([[0, ''], [0, ''], [0, ''], [0.5, '.5'], [0.25, '.25'], [0.6, '.6'], [0.5, ' 1/2'], [0.75, '-3/4'], [0.125, ' 1/8'], [0.5, '½'], [0.25, ' ¼'], [0.375, ' 3⁄8']]); return [n + part[0], `${n}${part[1]}`]; };
  const feet = () => { const n = 2 + upTo(8); return often(0.15) ? [n + 0.5, `${n}.5`] : [n, `${n}`]; };
  const metres = comma => { const n = (4 + upTo(29)) / 10; return [n, comma ? n.toFixed(1).replace('.', ',') : n.toFixed(1)]; };
  const cm = comma => { const n = 10 + upTo(260), tenths = 1 + upTo(9); return comma ? [n + tenths / 10, `${n},${tenths}`] : often(0.2) ? [n + tenths / 10, `${n}.${tenths}`] : [n, `${n}`]; };
  const mm = how => { const n = 100 + upTo(2900), [thousands, rest] = [Math.floor(n / 1000), String(n % 1000).padStart(3, '0')]; return [n, thousands ? `${thousands}${how}${rest}` : `${n}`]; };
  const FEET_AND = [["'", '"'], ["' ", '"'], ["'-", '"'], ["' - ", '"'], ['′', '″'], ['’', '”'], ['‘', '“'], ['´', '´´'], ["'", "''"], [' ft ', ' in'], ['ft', 'in'], [' ft. ', ' in.'], [' feet ', ' inches'], ['-ft ', '-in'], ["'", ''], ["' ", '']];

  const size = sides => {
    const how = pick(['in', 'in', 'in', 'ft', 'feet and inches', 'feet and inches', 'cm', 'cm', 'mm', 'm']), comma = often(0.25), thousands = pick(['', '', '', ',', '.', ' ']);
    if (how === 'feet and inches') {
      const [foot, inch] = pick(FEET_AND), half = inch && often(0.15);
      return Array.from({ length: sides }, () => { const [f, i] = [1 + upTo(10), upTo(12)]; return { v: f * 12 + i + (half ? 0.5 : 0), number: `${f}${foot}${i}${half ? ' 1/2' : ''}`, unit: inch, own: true }; });
    }
    const unit = pick({ in: INCH, ft: FOOT, cm: CM, mm: MM, m: M }[how]), make = { in: inches, ft: feet, cm: () => cm(comma), mm: () => mm(thousands), m: () => metres(comma) }[how];
    return Array.from({ length: sides }, () => { const [n, number] = make(); return { v: n * IN[how], number, unit, n, how }; });
  };
  const write = () => {
    const sides = size(often(0.45) ? 3 : 2), style = pick(['bare', 'bare', 'after', 'before', 'lines', 'heading']), gap = pick(TIMES), each = sides[0].own || often(0.55);
    if (style === 'lines') {
      const names = pick(LINES), gapBetween = pick([' ', ', ', '; ', '. ']);
      return { sides, labels: sides.map((_, i) => (/length/i.test(names[i]) ? 'L' : 'WDH'[i])), text: sides.map((side, i) => `${names[i]}${side.number}${side.unit}`).join(gapBetween), rows: true };
    }
    if (style === 'heading') {
      const order = pick(IN_ORDER[sides.length]), join = pick(sides.length === 3 ? JOINED : JOINED.slice(0, 7)), strange = often(0.05), spelt = !strange && (/^[ /,]/.test(join) && often(0.4));
      const heading = strange ? pick(NOT_OURS) : [...order].map(l => (spelt ? IN_FULL[l] : l)).join(join), numbers = sides.map((side, i) => `${side.number}${each || i === sides.length - 1 ? side.unit : ''}`).join(gap);
      return { sides, labels: [...order], strange, named: true, text: pick([() => `(${heading}): ${numbers}`, () => `${heading}: ${numbers}`, () => `${heading} ${numbers}`, () => `${numbers} (${heading})`, () => `${numbers} ${heading}`])() };
    }
    const twice = each && !sides[0].own && often(0.12) && { in: 2.54, cm: 1 / 2.54 }[sides[0].how];
    if (twice) for (const side of sides) { const again = (side.n * twice).toFixed(1); side.unit += pick([a => ` (${a})`, a => `/${a}`, a => ` / ${a}`])(`${again} ${twice > 1 ? 'cm' : 'in'}`); }
    const names = style === 'after' && !twice ? pick(AFTER) : style === 'before' ? pick(BEFORE) : ['', '', ''], last = sides.length - 1;
    const text = sides.map((side, i) => { const unit = each || i === last ? side.unit : ''; return style === 'after' ? (!each && often(0.5) ? `${side.number}${names[i]}${unit && !/^[ -]/.test(unit) ? ' ' : ''}${unit}` : `${side.number}${unit}${names[i]}`) : `${names[i]}${side.number}${unit}`; }).join(gap);
    return { sides, labels: names.slice(0, sides.length).map(n => LETTER[n.trim().replace('(', '').charAt(0).toLowerCase()] || (/high/.test(n) ? 'H' : '')), text };
  };
  const plain = () => { const [a, b, c] = [20 + upTo(60), 10 + upTo(50), 5 + upTo(40)]; return `${a} x ${b} x ${c} in`; };
  const AHEAD = ['', '', '', '', 'Dimensions: ', 'Size: ', 'Overall dimensions ', 'Area rug, ', 'Model E7 ', 'Black,', 'Set of 2 ', 'Set of 2, ', 'Pack of 2,', 'Qty 2 ', 'Free shipping. ', 'Standing Desk ', () => `Package dimensions: ${plain()}. Product dimensions: `, () => `Shipping box: ${plain()}, 24 lbs. Overall size: `, () => `Seat size: ${plain()}. Overall dimensions: `, 'Shipping weight 24.5 lbs. ', 'HDMI 2.1 and USB 3.0. ', 'Rated 4.6 from 1,380 reviews. ', 'Model 2024. ', 'Fits 27 in monitors. Desk size: '];
  const BEHIND = ['', '', '', '', '.', ' desk', ' Area Rug', ' 2-Pack', ' 2 Pack', ', set of 2', ' in Grey', ' high quality', ' 100% cotton', ', 1/2" thick', ' x 2', ', 24 lbs', ' Weight: 20 kg', ' Cord length: 6 ft', ' 1 in thick', OR_SO, () => `; Package dimensions: ${plain()}`, ' with 2 x 3 m cables', ', 120V 60Hz', ' L-shaped', ', 4 x 100 W bulbs', ' 2024'];
  const said = x => (typeof x === 'function' ? x() : x);

  for (let i = 0; i < count; i++) {
    if (often(0.04)) { yield { text: pick([() => `Package dimensions: ${plain()}`, () => `Shipping box: ${plain()}, 24 lbs`, () => `Fits monitors up to ${plain()}`, () => `Seat size: ${plain()}`, () => `Comes with 2 x ${1 + upTo(5)} m cables`, () => `${2 + upTo(4)} x ${40 + upTo(80)} W bulbs`, () => `Screen resolution ${1000 + upTo(3000)} x ${1000 + upTo(2000)}`, () => `HDMI 2.${upTo(2)} x ${1 + upTo(4)} m`, () => `Inside: ${plain()}`])(), right: null }; continue; }
    const { sides, labels, text, named, strange } = write(), right = sides.map((side, k) => ({ v: side.v, label: labels[k] }));
    if (right.some(p => p.v > LONGEST) || right.every(p => p.v < 3)) continue;
    const behind = pick(BEHIND);
    yield { text: `${said(pick(AHEAD))}${text}${said(behind)}`, right: strange ? null : right, named, or: behind === OR_SO ? OTHER_SIZE.map((side, k) => ({ ...side, label: named && right.length === 2 ? labels[k] : '' })) : null };
  }
}

const same = (parts, sides, named) => parts.length === sides.length && sides.every((side, i) => Math.abs(parts[i].v - side.v) <= 0.02 && ((!parts[i].label && !named) || parts[i].label === side.label));
const someOf = (parts, sides) => parts.every(p => p.label && sides.some(side => side.label === p.label && Math.abs(p.v - side.v) <= 0.02));
export const isRight = (dims, { right, or, named }) => (!!right && (same(dims.parts, right, named) || someOf(dims.parts, right))) || (!!or && same(dims.parts, or));
