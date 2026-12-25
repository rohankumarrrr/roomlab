import { aboutAs, choose, covers, fuller, hear, heeded, isSaid, isSomethingElse, namedIn, NOBODY, ownerOf, ownerOfLine, ownerOfSize, RANK, settled } from './whose.ts';
import type { Claim, Named, Scope, Whose } from './whose.ts';

type Unit = '' | 'in' | 'ft' | 'cm' | 'mm' | 'm';
export interface Side { v: number; label: string }
interface Size { parts: Side[]; unit: Unit; at: number; end: number }
export interface Found { parts: Side[]; before: string; text: string; whose: Whose }
type Kind = 'number' | 'glyph' | 'unit' | 'times' | 'word' | 'mark';
export interface Token { is: Kind; text: string; at: number; end: number; spaced: boolean; fresh: boolean; unit: Unit }
interface Amount { v: number; sure: boolean; whole: boolean; comma: boolean; grouped: boolean; decimals: number; cut: boolean; next: number }
interface Length extends Amount { unit: Unit; feetAndInches: boolean; bareInches: boolean; loose: boolean; range: boolean }
interface Labelled extends Length { before: string; after: string; spelt: boolean }

const INCHES: Record<Unit, number> = { '': 1, in: 1, ft: 12, cm: 1 / 2.54, mm: 1 / 25.4, m: 39.3701 };
const LABEL: Record<string, string> = { l: 'L', length: 'L', long: 'L', w: 'W', width: 'W', wide: 'W', d: 'D', depth: 'D', deep: 'D', h: 'H', height: 'H', high: 'H', tall: 'H' };
const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875 }, CUTS = new Set([2, 4, 8, 16, 32]);
const LONGEST = 132, THINNEST = 0.05, MOST_SIDES = 3, NEARBY = 70, ABOUT_THE_SAME = 0.6;

const NEXT_SIDE = String.raw`x\s?(?:(?:length|width|depth|height|[wdhl])\s?[:=]?\s?)?[\d.]`, ENDS = String.raw`(?=$|[^a-z²³^]|${NEXT_SIDE}|[wdhl](?:$|[^a-z]|${NEXT_SIDE}))`;
const KINDS: [Kind, Unit, string][] = [
  ['number', '', String.raw`\d+(?:[.,]\d+)*|\.\d+`],
  ['glyph', '', `[${Object.keys(FRACTIONS).join('')}]`],
  ['unit', 'in', String.raw`''|’’|′′|´´|‘‘|["”“″]|(?:inches|inch|in)(?:\.|${ENDS})`],
  ['unit', 'ft', String.raw`['’′‘´]|(?:feet|foot|ft)(?:\.|${ENDS})`],
  ['unit', 'mm', String.raw`(?:millimet(?:er|re)s?|mm)${ENDS}(?!\d)\.?`],
  ['unit', 'cm', String.raw`(?:centimet(?:er|re)s?|cms?)${ENDS}(?!\d)\.?`],
  ['unit', 'm', String.raw`(?:met(?:er|re)s?|m)${ENDS}(?![\d/])`],
  ['times', '', String.raw`(?:[x×✕*]|by(?=\s))(?=\s{0,3}(?:(?:length|width|depth|height|[wdhl])\s?[:=]?\s?)?[\d.½¼¾⅛⅜⅝⅞])`],
  ['word', '', String.raw`(?:[wdhl]|wide|deep|long|high|tall)(?=${NEXT_SIDE})|\p{L}+`],
  ['mark', '', String.raw`\S`],
];
const LEXER = new RegExp(KINDS.map(([, , pattern]) => `(${pattern})`).join('|'), 'giu');

function tokensOf(text: string): Token[] {
  const tokens: Token[] = [];
  let end = 0;
  for (const m of text.matchAll(LEXER)) {
    const [is, unit] = KINDS[m.indexOf(m[0], 1) - 1], at = m.index;
    tokens.push({ is, text: m[0].toLowerCase(), at, end: at + m[0].length, spaced: at > end, fresh: !tokens.length || text.slice(end, at).includes('\n'), unit });
    end = at + m[0].length;
  }
  return tokens;
}

const words = (list: string) => new Set(list.split(' '));
const LABELS_BEFORE = words('l w d h length width depth height'), LINES = words('length width depth height');
const COUNTED = words('pack packs pk pcs pc piece pieces count ct set sets person people tier panel panels'), OF_HOW_MANY = words('of qty quantity pack set pcs');
const CORDS = words('cord cords cable cables wire wires lead leads chain chains hose hoses rope charger usb hdmi ethernet extension');
const VERSIONED = words('usb hdmi displayport dp thunderbolt bluetooth version ver v cat type gen pcie ip');
const NOT_HOW_FAR = words('quality density gloss back backed pile end speed resolution sleeve lasting table chair performance capacity');
const IN_AS_A_WORD = /^[^\S\n](?:an?|the|our|your|stock|stores?|total|all|both|one|two|colou?rs?|white|black|gr[ae]y|charcoal|silver|gold|brass|bronze|walnut|oak|birch|maple|natural|beige|ivory|cream|tan|taupe|brown|espresso|red|pink|rose|orange|yellow|green|sage|olive|teal|blue|navy|purple|multi\w*|light|dark|\d+ (?:colou?rs|finishes|sizes|styles))\b/i;
const isDash = (t?: Token) => !!t && /^[-–—]$/.test(t.text), isSpelt = (t: Token) => /[a-z]/.test(t.text);

function cutAt(ts: Token[], i: number): { v: number; next: number } | null {
  const [a, slash, b] = [ts[i], ts[i + 1], ts[i + 2]];
  if (a?.is === 'glyph') return { v: FRACTIONS[a.text], next: i + 1 };
  if (a?.is !== 'number' || !slash || !/^[/⁄]$/.test(slash.text) || slash.spaced || b?.is !== 'number' || b.spaced) return null;
  const again = ts[i + 3];
  return /^\d+$/.test(a.text) && CUTS.has(+b.text) && +a.text > 0 && +a.text < +b.text && !(again && !again.spaced && /^[/⁄]$/.test(again.text)) ? { v: +a.text / +b.text, next: i + 3 } : null;
}

function amountAt(ts: Token[], i: number): Amount | null {
  const t = ts[i], cut = cutAt(ts, i);
  if (cut) return { v: cut.v, sure: true, whole: false, comma: false, grouped: false, decimals: 0, cut: true, next: cut.next };
  if (t?.is !== 'number') return null;
  const comma = /^\d{1,3},\d{1,2}$/.test(t.text), grouped = /^[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?$/.test(t.text), plain = /^(?:0|[1-9]\d{0,3})?(?:\.\d+)?$/.test(t.text), whole = /^\d+$/.test(t.text);
  const amount = { v: +(comma ? t.text.replace(',', '.') : t.text.replaceAll(',', '')), sure: comma || grouped || plain, whole, comma, grouped, decimals: (t.text.split(/[.,]/)[1] || '').length, cut: false, next: i + 1 };
  if (!whole) return amount;
  if (ts[i + 1]?.fresh) return amount;
  if (/^(?:&|and)$/.test(ts[i + 1]?.text) && cutAt(ts, i + 2)) return { ...amount, sure: false, next: cutAt(ts, i + 2)!.next };
  const added = cutAt(ts, isDash(ts[i + 1]) && !ts[i + 1].spaced ? i + 2 : i + 1);
  if (added && added.v < 1) return { ...amount, v: amount.v + added.v, whole: false, next: added.next };
  let next = i + 1, spaced = ts[next]?.is === 'number' ? 1 : 0;
  while (ts[next + spaced] && /^[/⁄]$/.test(ts[next + spaced].text) && ts[next + spaced + 1]?.is === 'number') { next += spaced + 2; spaced = 0; }
  return next > i + 1 ? { ...amount, sure: false, next } : amount;
}

const opensAQuote = (ts: Token[], i: number) => /^["“]$/.test(ts[i].text) && ts[i].spaced && ts[i + 1]?.is === 'word' && !ts[i + 1].spaced && !LABEL[ts[i + 1].text];
function unitAt(ts: Token[], i: number, text: string): { unit: Unit; next: number } | null {
  const by = isDash(ts[i]) && ts[i + 1]?.is === 'unit' && !ts[i + 1].spaced && isSpelt(ts[i + 1]) ? i + 1 : i, t = ts[by];
  if (t?.is !== 'unit' || t.fresh || opensAQuote(ts, by) || (t.text === 'in' && IN_AS_A_WORD.test(text.slice(t.end, t.end + 24)))) return null;
  return { unit: t.unit, next: by + 1 };
}

const isCounted = (ts: Token[], i: number) => (ts[i]?.is === 'word' && COUNTED.has(ts[i].text)) || (isDash(ts[i]) && ts[i + 1]?.is === 'word' && !ts[i + 1].spaced);
const isThick = (t?: Token) => !!t && /^(?:thick|pile)$/.test(t.text);

function withInches(l: Length, ts: Token[], text: string): Length {
  const foot = ts[l.next - 1], dash = isDash(ts[l.next]), at = dash ? l.next + 1 : l.next, more = ts[at]?.fresh ? null : amountAt(ts, at);
  if (!more) return l;
  const unit = unitAt(ts, more.next, text), tight = !isSpelt(foot) && !dash && !ts[at].spaced, after = ts[more.next];
  const joined = { ...l, v: l.v + more.v / 12, feetAndInches: true, whole: false }, unsure = { ...l, sure: false, next: unit?.next ?? more.next };
  if (unit?.unit === 'in') return more.sure && more.v < 12 && !isThick(ts[unit.next]) ? { ...joined, next: unit.next } : unsure;
  if (unit || more.v >= 12 || !more.sure) return tight || !more.sure ? unsure : l;
  if (isCounted(ts, more.next)) return tight ? unsure : { ...l, loose: true };
  const bare = { ...joined, bareInches: true, next: more.next };
  if (tight) return after && !after.spaced && (after.is === 'word' ? !LABEL[after.text] : after.is === 'number') ? unsure : bare;
  if (after?.is === 'times') return bare;
  return !after || /^[,.;:()]$/.test(after.text) ? { ...bare, loose: true } : unsure;
}

function lengthAt(ts: Token[], i: number, text: string, alone = false): Length | null {
  const amount = amountAt(ts, i);
  if (!amount) return null;
  const unit = unitAt(ts, amount.next, text);
  let l: Length = { ...amount, unit: unit?.unit ?? '', next: unit?.next ?? amount.next, feetAndInches: false, bareInches: false, loose: false, range: false };
  if (l.unit === 'ft' && l.whole) l = withInches(l, ts, text);
  if (l.unit === 'ft' && /^\d\.1[01]$/.test(ts[i].text)) l.sure = false;
  const isTo = (t?: Token) => isDash(t) || t?.text === 'to' || t?.text === '~', most = !alone && isTo(ts[l.next]) && !ts[l.next].fresh && ts[l.next + 1]?.is === 'number' ? lengthAt(ts, l.next + 1, text, true) : null;
  if (!most || (l.unit && !most.unit) || isCounted(ts, most.next)) return l;
  return { ...l, unit: l.unit || most.unit, range: true, sure: l.sure && most.sure && !(isTo(ts[most.next]) && ts[most.next + 1]?.is === 'number') && most.v * INCHES[most.unit] > l.v * INCHES[l.unit || most.unit], next: most.next };
}

const isTimes = (t?: Token) => !!t && /^[x×✕*]$/.test(t.text);
const NAMELESS = '?', ROUND = /^(?:diameter|diam|dia|ø|⌀)$/, ALSO_NAMED = /^(?:thickness|thick|t)$/, IN_ONE_WORD = /^(?=[lwdh]{3}$)(?!.*(.).*\1)/, GLUED = /^(?:\p{L}x){1,3}\p{L}$|^\p{L}{1,11}x\p{L}{1,11}x\p{L}{1,11}$|^(?:length|width|depth|height)x(?:length|width|depth|height)$/u, A_LETTER = /^\p{L}$/u, JOINS = /^(?:x|×|✕|\*|by|\/|,)$/;
const nameOf = (t?: Token) => (!t || t.text === 'x' ? '' : LABEL[t.text] || (ROUND.test(t.text) || ALSO_NAMED.test(t.text) || A_LETTER.test(t.text) ? NAMELESS : ''));

function orderAt(ts: Token[], i: number): { names: string[]; next: number } | null {
  if (ts[i]?.is === 'word' && (IN_ONE_WORD.test(ts[i].text) || GLUED.test(ts[i].text))) return { names: (GLUED.test(ts[i].text) ? ts[i].text.split('x') : [...ts[i].text]).map(name => LABEL[name] || NAMELESS), next: i + 1 };
  if (ts[i]?.is !== 'word' && ts[i]?.text !== '⌀') return null;
  const byX = isTimes(ts[i + 1]) || (ts[i + 1]?.text === '.' && isTimes(ts[i + 2])), name = (t?: Token) => nameOf(t) || (byX && t?.is === 'word' && t.text !== 'x' ? NAMELESS : ''), names = [name(ts[i])], after = (j: number) => (ts[j]?.text === '.' ? j + 1 : j);
  if (!names[0]) return null;
  let next = after(i + 1);
  const join = ts[next]?.text;
  if (!join || !JOINS.test(join)) return null;
  while (ts[next]?.text === join && name(ts[next + 1])) { names.push(name(ts[next + 1])); next = after(next + 2); }
  return (/^[/,]$/.test(join) ? names.length > 2 && !names.includes(NAMELESS) : names.length > 1) ? { names, next } : null;
}

function orderAfter(ts: Token[], next: number) {
  const order = ts[next]?.fresh ? null : orderAt(ts, ts[next]?.text === '(' ? next + 1 : next);
  return order && ts[order.next]?.text !== ':' ? order : null;
}

function labelAt(ts: Token[], i: number): string {
  const t = ts[i], next = ts[i + 1]?.fresh ? undefined : ts[i + 1], order = orderAt(ts, i);
  if (t?.is !== 'word' || t.fresh || !LABEL[t.text] || (order && (order.names.length > 2 || ts[order.next]?.is !== 'number'))) return '';
  if (next && !next.spaced && (/^[/'’&]$/.test(next.text) || (isDash(next) && ts[i + 2]?.is === 'word'))) return '';
  if (next && t.spaced && (next.text === ':' || next.is === 'number') && LABELS_BEFORE.has(t.text)) return '';
  return next?.is === 'word' && NOT_HOW_FAR.has(next.text) ? '' : LABEL[t.text];
}

function againAt(ts: Token[], next: number, inches: number, unit: Unit, text: string): { agrees: boolean; next: number } {
  const bracket = ts[next]?.text === '(', l = unit && (bracket || ts[next]?.text === '/') ? lengthAt(ts, next + 1, text) : null;
  if (!l?.unit || (bracket ? ts[l.next]?.text !== ')' : l.unit === unit)) return { agrees: true, next };
  const agrees = Math.abs(inches - l.v * INCHES[l.unit]) <= Math.max(ABOUT_THE_SAME, inches * 0.02);
  return { agrees: agrees || !bracket, next: bracket ? l.next + 1 : agrees ? l.next : next };
}

function sideAt(ts: Token[], i: number, text: string): Labelled | null {
  const named = ts[i]?.is === 'word' && LABELS_BEFORE.has(ts[i].text), at = named ? (/^[:=]$/.test(ts[i + 1]?.text) ? i + 2 : i + 1) : i;
  const l = lengthAt(ts, at, text);
  if (!l) return null;
  let { unit, next } = l, after = '', spelt = false;
  const inBrackets = (j: number) => ts[j]?.text === '(' && ts[j + 2]?.text === ')';
  const name = inBrackets(next) ? next + 1 : next;
  if (labelAt(ts, name)) { after = labelAt(ts, name); spelt = LINES.has(ts[name].text); next = inBrackets(next) ? next + 3 : next + 1; }
  if (!unit) {
    const late = inBrackets(next) ? unitAt(ts, next + 1, text) : unitAt(ts, next, text);
    if (late) { unit = late.unit; next = inBrackets(next) ? next + 3 : late.next; }
  }
  const again = againAt(ts, next, l.v * INCHES[unit], unit, text);
  return { ...l, sure: l.sure && again.agrees, unit, next: again.next, before: named ? LABEL[ts[i].text] : '', after, spelt };
}

function chainAt(ts: Token[], i: number, text: string): { sides: Labelled[]; next: number } {
  const sides: Labelled[] = [];
  let next = i;
  for (let side = sideAt(ts, i, text); side; side = ts[next]?.is === 'times' ? sideAt(ts, next + 1, text) : null) { sides.push(side); next = side.next; }
  return { sides, next };
}

const hundredths = (v: number) => Math.round(v * 100) / 100;
const inUnit = (s: Length, shared: Unit) => hundredths(s.v * INCHES[s.unit || shared]);
const mayBeThousands = (ts: Token[], from: number, to: number, unit: Unit) => unit === 'mm' && ts.slice(from, to).some(t => /^\d{1,3}\.\d{3}$/.test(t.text));
const inQuotes = (ts: Token[], i: number, last: Token) => {
  const open = ts[i - 1];
  return open?.is === 'unit' && !isSpelt(open) && !ts[i].spaced && ts[i - 2]?.is !== 'number' && last.is === 'unit' && !isSpelt(last);
};

interface Chain { ts: Token[]; from: number; next: number; sides: Labelled[]; first: Labelled; last: Labelled; bare: Labelled[]; prev?: Token; order: string[]; alone: boolean }
const startsTheNextLine = ({ sides, last }: Chain) => last.spelt && !last.before && sides.slice(0, -1).every(s => !s.before && !s.after);
const ownLabels = (chain: Chain) => (startsTheNextLine(chain) ? chain.sides.map(() => '') : namesOf(chain));
const namesOf = ({ sides }: Chain) => (sides.every(s => s.after) ? sides.map(s => s.after) : sides.map(s => s.before || s.after));
const labelsOf = (chain: Chain) => (chain.order.length ? chain.order : ownLabels(chain));
const isRound = (ts: Token[], from: number, next: number) => {
  let i = from - 1;
  while (/^[:.(]$/.test(ts[i]?.text)) i--;
  return ROUND.test(ts[i]?.text) || (!ts[next]?.fresh && ROUND.test(ts[ts[next]?.text === '(' ? next + 1 : next]?.text));
};
const LEFT_BLANK: Record<string, (chain: Chain) => boolean> = {
  'a side can be read two ways': ({ sides }) => sides.some(s => !s.sure),
  'more sides than a thing has': ({ sides }) => sides.length < 2 || sides.length > MOST_SIDES,
  'the last side has no unit and another does': ({ last, sides }) => !last.unit && sides.some(s => s.unit),
  'a side with no unit could take either of two': ({ bare, sides }) => bare.length > 0 && (new Set(sides.map(s => s.unit).filter(Boolean)).size > 1 || sides.some(s => s.feetAndInches)),
  'whole metres may be a count of cables': ({ last, bare }) => last.unit === 'm' && bare.some(s => !s.decimals || s.decimals !== last.decimals),
  'a comma may be a decimal or a list': ({ sides }) => sides.some(s => s.comma) && !sides.every(s => s.comma),
  'a number after feet may be inches or a count': ({ sides, last }) => sides.some(s => s.loose) && sides.some(s => s.bareInches !== last.bareInches),
  '1.200 mm may be 1.2 or 1,200': ({ ts, from, next, last }) => mayBeThousands(ts, from, next, last.unit),
  '5x7/8x10 may be two sizes': ({ sides }) => sides.length > 2 && sides[1].cut && !sides[1].unit,
  'nothing for the room is that big or that thin': ({ sides, last }) => sides.some(s => { const v = inUnit(s, last.unit); return !(v >= THINNEST && v <= LONGEST); }),
  'it starts halfway through a number': ({ ts, from, first, last, prev }) => !!prev && ((prev.is === 'number' && (first.cut || (last.unit === 'mm' && /(?:^|,)\d{1,2}$/.test(prev.text) && /^\d{3}$/.test(ts[from].text))))
    || (prev.unit === 'ft' && first.unit !== 'ft') || ((isDash(prev) || /^(?:[/⁄]|to)$/.test(prev.text)) && ts[from - 2]?.is === 'number')),
  'the number before it is a price, a model or a version': ({ ts, from, prev }) => !!prev && (/^[#$€£+]$/.test(prev.text) || (prev.is === 'word' && (VERSIONED.has(prev.text) || (!ts[from].spaced && prev.text.length < 3)))),
  'Set of 2,60 joins a count to the first side': ({ first, prev }) => prev?.is === 'word' && OF_HOW_MANY.has(prev.text) && (first.comma || first.grouped || !Number.isInteger(first.v)),
  'its inch mark may be a closing quote': ({ ts, from, next, sides, bare }) => bare.length === sides.length - 1 && inQuotes(ts, from, ts[next - 1]) && !(ts[next]?.is === 'unit' && !ts[next].spaced),
  'the first side may be how many there are': ({ ts, next, sides, first, last }) => first.whole && !first.unit && !first.before && !first.after && first.v < 10
    && ((!!last.unit && last.unit !== 'ft' && Math.min(...sides.slice(1).map(s => s.v)) >= first.v * 5) || (sides.length === 2 && ts.slice(next, next + 3).some(t => CORDS.has(t.text)))),
  'it starts or stops halfway through a size': ({ ts, from, next, order, alone }) => alone || isTimes(ts[from - 1]) || (!order.length && ts[from - 1]?.is === 'word' && isTimes(ts[from - 2])) || (isTimes(ts[next]) && !isDash(ts[next + 1])),
  'a round thing has a diameter, and no width': ({ ts, from, next }) => isRound(ts, from, next),
  'its heading names other sides than it gives': chain => chain.order.length > 0 && (chain.order.length !== chain.sides.length || chain.order.includes(NAMELESS) || ownLabels(chain).some((l, i) => l && l !== chain.order[i])),
  'a name before the first side only may end a heading': ({ first, sides, order }) => !!first.before && !order.length && sides.slice(1).every(s => !s.before && !s.after),
  'some names come before their side and some after': ({ sides }) => sides.some(s => s.before && !s.after) && sides.some(s => s.after && !s.before),
  'two sides have one name, or one side has two': chain => { const named = labelsOf(chain).filter(Boolean); return new Set(named).size < named.length || (!chain.sides.every(s => s.after) && chain.sides.some(s => s.before && s.after && s.before !== s.after)); },
  'a range leaves the other sides unnamed': chain => chain.sides.some((s, i) => s.range && !(labelsOf(chain).every(Boolean) || (i === 2 && !labelsOf(chain).some(Boolean)))),
};
const isUnsure = Object.values(LEFT_BLANK);

function sizeOf(ts: Token[], from: number, { sides, next }: { sides: Labelled[]; next: number }, order: string[], alone: boolean): Size | null {
  const last = sides[sides.length - 1], chain: Chain = { ts, from, next, sides, first: sides[0], last, bare: sides.filter(s => !s.unit), prev: ts[from - 1], order, alone };
  if (isUnsure.some(because => because(chain))) return null;
  const labels = labelsOf(chain), parts = sides.flatMap((s, i) => (s.range ? [] : [{ v: inUnit(s, last.unit), label: labels[i] }]));
  return parts.length > 1 ? { parts, unit: last.unit, at: ts[from].at, end: ts[next - 1].end } : null;
}

const BETWEEN = /^(?:[:=()|."“”•–—-]|approx|approximately|about|is|in|inches|inch|cm|mm|w|d|h|l)\.?$/, FURTHEST = 28, FROM = /^(?:top|side|front|end|left)$/, TO = /^(?:bottom|side|back|end|right)$/;
interface Line { label: string; v: number; at: number; raw: string }
function lineAt(ts: Token[], i: number, text: string): { line: Line | null; next: number } | null {
  const above = ts[i - 1]?.text === '|' ? ts[i - 2] : ts[i - 1];
  if (above?.is === 'word' && LINES.has(above.text)) return null;
  let j = i + 1, hint: Unit = '';
  for (; ts[j] && ts[j].is !== 'number' && ts[j].is !== 'glyph'; j++) {
    if (FROM.test(ts[j].text) && ts[j + 1]?.text === 'to' && TO.test(ts[j + 2]?.text)) { j += 2; continue; }
    if (!BETWEEN.test(ts[j].text) || ts[j].at - ts[i].end > FURTHEST) return null;
    if (ts[j].is === 'unit' && isSpelt(ts[j]) && (ts[j].text !== 'in' || ts[j - 1].text === '(')) hint = ts[j].unit;
  }
  const l = lengthAt(ts, j, text);
  if (!l) return null;
  const again = againAt(ts, l.next, l.v * INCHES[l.unit], l.unit, text), last = ts[l.next - 1], after = ts[l.next]?.fresh ? undefined : ts[l.next], unit = l.unit || hint;
  if (ts[again.next]?.is === 'times' || (labelAt(ts, again.next) && ts[again.next + 1]?.is === 'times')) return null;
  const sure = l.sure && again.agrees && !l.loose && !l.range && unit && !(l.comma && l.decimals > 1) && !mayBeThousands(ts, j, l.next, unit) && !inQuotes(ts, j, last) && (l.unit || after?.is !== 'number')
    && !(after?.is === 'word' && CORDS.has(after.text) && !(LINES.has(ts[l.next + 1]?.text) || ts[l.next + 1]?.text === ':'));
  const v = hundredths(l.v * INCHES[unit]);
  return { line: sure && v >= THINNEST && v <= LONGEST ? { label: LABEL[ts[i].text], v, at: ts[i].at, raw: text.slice(ts[i].at, last.end) } : null, next: again.next };
}

interface Run { whose: Whose; lines: Line[] }
const QUOTED_BEFORE = 40, MOST_QUOTED = 140, FAR_APART = 200, SMALLEST = 3, MOST_OFFERED = 10, MOST_HEARD = 100, LONGEST_TITLE = 400;
function wordsBefore(text: string, at: number): string {
  const before = text.slice(Math.max(0, at - QUOTED_BEFORE), at);
  const rows = (at > QUOTED_BEFORE ? before.replace(/^\S*\s/, '') : before).split('\n'), own = rows.map(row => /\p{L}/u.test(row)).lastIndexOf(true);
  return rows.slice(Math.max(0, own)).join(' ').replace(/^[^\p{L}\d]+/u, '');
}
const tidy = (text: string) => text.replace(/\s+/g, ' ').trim();
const quoted = (text: string, at: number, size: string) => { const before = wordsBefore(text, at); return { before: tidy(before), text: tidy(before + size).slice(0, MOST_QUOTED) }; };

const UNITS: Unit[] = ['in', 'ft', 'cm', 'mm', 'm'], PLAUSIBLE = { least: 2, most: 400 };
function claimOf(sides: Labelled[]): Claim[] {
  const { unit } = sides[sides.length - 1], numbers = sides.map(side => side.v);
  if (unit) return [[sides.map(side => side.v * INCHES[side.unit || unit])]];
  return numbers.every(v => v >= PLAUSIBLE.least && v <= PLAUSIBLE.most) ? [UNITS.map(u => numbers.map(v => v * INCHES[u]))] : [];
}

interface Mention { claim: Claim; label: string; size?: { sides: Labelled[]; at: number; end: number } }
const isOr = (t?: Token) => t?.text === 'or' || t?.text === '/', longest = (sides: number[]) => Math.max(...sides), isLikely = (sides: number[]) => longest(sides) >= SMALLEST && longest(sides) <= LONGEST;
function mention(sides: Labelled[], label = ''): Mention[] {
  const { unit } = sides[sides.length - 1], thousands = unit === 'mm' && sides.some(side => side.decimals === 3), claim = unit ? claimOf(sides)[0] : UNITS.map(u => sides.map(side => side.v * INCHES[u]));
  return thousands || claim.some(all => (unit ? longest(all) >= SMALLEST : isLikely(all))) ? [{ claim, label }] : [];
}
const alike = (a: number, b: number) => Math.abs(a - b) <= Math.max(ABOUT_THE_SAME, a * 0.02);
function otherThan(parts: Side[], mentions: Mention[], nominal = false): Mention[] {
  const mine = parts.map(p => p.v), names = parts.map(p => p.label), hasNames = names.some(Boolean);
  return mentions.filter(({ claim, label }) => {
    if (!label) return !claim.some((sides, i) => { const same = nominal && claim.length > 1 && UNITS[i] === 'ft' ? aboutAs : alike; return sides.length > mine.length ? covers(sides, mine, same) : covers(mine, sides, same); });
    if (!names.includes(label) && (hasNames ? label !== 'L' : label === 'H' && parts.length < MOST_SIDES)) return false;
    const at = mine.findIndex((v, i) => alike(v, claim[0][0]) && (names[i] || label) === label);
    if (at >= 0) names[at] = label;
    return at < 0;
  });
}

function disagreeing(size: Found | undefined, mentions: Mention[]): Mention[] {
  if (size) return otherThan(size.parts, mentions, true);
  const first = mentions.find(m => m.size), ways = first ? first.claim.filter(isLikely).map(sides => otherThan(sides.map(v => ({ v, label: '' })), mentions)) : [];
  return ways.sort((a, b) => a.length - b.length)[0] || [];
}

function read(text: string, named: Named, inTitle = false): { found: Found[]; claims: Claim[]; mentions: Mention[] } {
  const ts = tokensOf(text), found: Found[] = [], claims: Claim[] = [], mentions: Mention[] = [], runs: Run[] = [], inRows = text.includes('\n'), start: Scope = inTitle ? { whose: 'title', until: 'the end', at: -1 } : NOBODY;
  const heard = new Set<string>();
  const keep = (size: { parts: Side[]; whose: Whose }, at: number, written: string) => {
    const known = `${size.whose} ${size.parts.map(p => p.label + p.v).join('x')}`;
    if (size.whose === 'another' || heard.has(known) || heard.size >= MOST_HEARD) return;
    heard.add(known); found.push({ ...size, ...quoted(text, at, written) });
    said ||= isSaid(size);
  };
  let said = false, scope = start, near = 0, order: string[] = [], used = false, one = -1, pair = -1, single: Labelled[] = [], last: { whose: Whose; next: number } = { whose: 'unsaid', next: -1 };
  for (let i = 0; i < ts.length;) {
    const t = ts[i];
    scope = settled(ts, i, scope, start);
    if (t.at - near > NEARBY) order = [];
    const heading = t.is === 'word' || t.text === '⌀' ? orderAt(ts, i) : null;
    if (heading) {
      const owner = ownerOf(ts, i, named);
      if (scope.whose === 'unsaid' || (scope.whose === 'another' && scope.until !== 'the end' && RANK[owner] < RANK.plain)) scope = { whose: owner, until: 'a new word', at: i };
      order = heading.names; used = false; near = ts[heading.next - 1].end; i = heading.next; continue;
    }
    if (t.is === 'word' && (LINES.has(t.text) || (LABELS_BEFORE.has(t.text) && ts[i + 1]?.text === ':'))) {
      const line = lineAt(ts, i, text);
      if (line) {
        scope = heeded(scope);
        last = { whose: ownerOfLine(ts, i, scope, named, last), next: line.next };
        if (inTitle && !CORDS.has(ts[i - 1]?.text) && !CORDS.has(ts[line.next]?.text) && ownerOf(ts, i, named) !== 'another') mentions.push({ claim: [[line.line?.v ?? NaN]], label: LABEL[t.text] });
        if (line.line) { addLine(runs, line.line, last.whose); said ||= runs.slice(-1).some(run => run.lines.length > 1 && isSaid(run)); }
        near = ts[line.next - 1].end; i = line.next; continue;
      }
    }
    const chain = t.is === 'number' || t.is === 'glyph' || (t.is === 'word' && LABELS_BEFORE.has(t.text)) ? chainAt(ts, i, text) : null;
    if (chain?.sides.length) {
      const after = chain.sides.length > 1 ? orderAfter(ts, chain.next) : null, next = after ? after.next : chain.next;
      const size = sizeOf(ts, i, chain, after?.names ?? order, one >= 0 && one === i - 1 && ts[one].text === '/'), whose = ownerOfSize(ts, next, scope, named);
      if (size?.unit && Math.max(...size.parts.map(p => p.v)) >= SMALLEST) keep({ parts: size.parts, whose }, size.at, text.slice(size.at, size.end));
      else if (whose === 'title' && chain.sides.length > 1) claims.push(...claimOf(chain.sides));
      if (inTitle && (scope.whose === 'title' || scope.itself)) {
        const [{ unit, before, after: behind }] = chain.sides, joined = isOr(ts[i - 1]);
        if (chain.sides.length > 1) mentions.push(...(joined && one === i - 1 ? mention(single) : []), ...mention(chain.sides).map(m => ({ ...m, size: { sides: chain.sides, at: t.at, end: ts[chain.next - 1].end } })));
        else if (unit && (before || behind) && !CORDS.has(ts[chain.next]?.text) && !isSomethingElse(ts[chain.next]?.text)) mentions.push(...mention(chain.sides, behind || before));
        else if (joined && pair === i - 1) mentions.push(...mention(chain.sides));
      }
      if (chain.sides.length > 1) { scope = heeded(scope); near = ts[chain.next - 1].end; used = true; pair = next; } else { one = chain.next; single = chain.sides; }
      i = next; continue;
    }
    const now = hear(ts, i, scope, named, inRows, said);
    if (now !== scope) { scope = now === NOBODY ? start : now; near = t.end; if (order.length) order = used ? [] : [NAMELESS]; }
    else if (order.length > 1 && t.is === 'word' && order.every(name => name === NAMELESS)) order = [];
    i++;
  }
  for (const { whose, lines } of runs) if (lines.length > 1) keep({ parts: lines.map(({ v, label }) => ({ v, label })), whose }, lines[0].at, lines.map(l => l.raw).join('; '));
  return { found, claims, mentions };
}

function addLine(runs: Run[], line: Line, whose: Whose) {
  if (whose === 'another') return;
  const run = runs[runs.length - 1], had = run?.lines.find(l => l.label === line.label);
  const goesOn = run && line.at - run.lines[run.lines.length - 1].at < FAR_APART && (run.whose === whose || (run.whose === 'named' && whose === 'plain'));
  if (goesOn && had && Math.abs(had.v - line.v) <= ABOUT_THE_SAME) return;
  if (goesOn && !had) run.lines.push(line); else runs.push({ whose, lines: [line] });
}

interface Quoted { parts: Side[]; before: string; text: string }
interface Dims { parts: Side[]; text: string; all: (Quoted & { said: boolean })[] }
interface FromTheStore { sizes: { parts: Side[]; text: string }[]; several: boolean }
const NO_DATA: FromTheStore = { sizes: [], several: false }, ALIKE_ENOUGH = 3;
function offer(title: string, { claim, size }: Mention, beside: Found): Found[] {
  if (!size) return [];
  const most = longest(beside.parts.map(p => p.v)), apart = (sides: number[]) => Math.max(longest(sides) / most, most / longest(sides));
  const [nearest] = [...claim].sort((a, b) => apart(a) - apart(b));
  return apart(nearest) <= ALIKE_ENOUGH && longest(nearest) <= LONGEST ? [{ parts: nearest.map((v, i) => ({ v: hundredths(v), label: size.sides[i].after || size.sides[i].before })), whose: 'unsaid', ...quoted(title, size.at, title.slice(size.at, size.end)) }] : [];
}
export function findDims(texts: string | string[], name = '', data = NO_DATA): Dims | null {
  const title = name.slice(0, LONGEST_TITLE), named = namedIn(title), own = read(title, named, true), found: Found[] = data.sizes.map(size => ({ ...size, before: '', whose: data.several ? 'unsaid' : 'data' }));
  for (const text of [texts].flat()) {
    const more = text ? read(text, named).found : [];
    found.push(...more);
    if (more.some(isSaid)) break;
  }
  const size = [...own.found].sort(fuller)[0], others = disagreeing(size, own.mentions);
  const mine = others.length ? choose([], own.mentions.filter(m => m.size || others.includes(m)).map(m => m.claim), found, data.several, true) : choose(own.found, own.claims, found, data.several), seen = new Set<string>(), byRank = found.sort((a, b) => RANK[b.whose] - RANK[a.whose]);
  const offered = [...(mine ? [mine] : []), ...own.found, ...(size ? others.flatMap(m => offer(title, m, size)) : []), ...byRank].filter(({ parts }) => { const k = parts.map(p => Math.round(p.v)).join('x'); return !seen.has(k) && seen.add(k); }).slice(0, MOST_OFFERED);
  return offered.length ? { parts: mine?.parts ?? [], text: mine?.text ?? '', all: offered.map(({ whose, ...size }) => ({ ...size, said: whose === 'title' || (!data.several && isSaid({ whose })) })) } : null;
}

const CODES: Record<string, Unit> = { inh: 'in', cmt: 'cm', mmt: 'mm', mtr: 'm', fot: 'ft' };
export function dataInches(v: unknown, named = ''): number | null {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const { value, unitCode, unitText } = v as Record<string, unknown>;
    return dataInches(value, String(unitCode || unitText || ''));
  }
  if (typeof v !== 'number' && typeof v !== 'string') return null;
  const text = String(v).trim(), ts = tokensOf(text), l = lengthAt(ts, 0, text), rest = l ? ts.slice(l.next) : [];
  const unit = l?.unit || CODES[named.trim().toLowerCase()] || tokensOf(named).find(t => t.is === 'unit')?.unit;
  if (!l || !unit || !l.sure || l.loose || l.range || mayBeThousands(ts, 0, l.next, unit) || (rest.length && !(rest[0].text === '(' && rest[rest.length - 1].text === ')'))) return null;
  const inches = hundredths(l.v * INCHES[unit]);
  return inches >= THINNEST && inches <= LONGEST ? inches : null;
}
