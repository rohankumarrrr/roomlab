import type { Found, Side, Token } from './lengths.ts';

export type Whose = 'title' | 'data' | 'named' | 'plain' | 'unsaid' | 'another';
export type Claim = number[][];
export interface Named { words: ReadonlySet<string>; head: string }

const words = (list: string) => new Set(list.split(' '));
const HEADINGS = words('dimension dimensions size sizes measurement measurements measures measuring footprint');
const NAMES_IT = words('product products item items overall assembled total');
const SAYS_NOTHING = words('the this these its it our and weight weights approx approximate approximately about exact actual general key technical full specification specifications specs spec detail details information info is are be a an of at in to by from set pack qty pcs pair each length width depth height long wide deep high tall l w d h x s open opened unfolded');
const ANOTHER = {
  'what it comes in': words('package packages packaged packaging packing packed parcel parcels carton cartons box boxes boxed ship ships shipped shipping delivery gross'),
  'a part of it': words('seat seats arm arms armrest armrests back backrest drawer drawers compartment compartments shelf shelves leg legs base door doors cushion cushions pillow pillows insert headboard footboard shade lampshade screen display tabletop desktop top frame tray rail slat slats hutch panel panels handle strap stitch pile mat interior inside inner internal opening clearance cutout remote adapter cord cable plate bracket hole'),
  'what it fits': words('fits fit holds supports accommodates compatible recommended suitable designed vesa'),
  'what it goes with': words('mattress monitor monitors tv tvs'),
  'where it goes': words('room rooms space'),
  'another state of it': words('folded folds collapsed stowed disassembled rolled matted extended closed without minimum maximum min max lowest highest adjustable'),
  'no size of a thing': words('resolution pixel pixels viewable usable active sample swatch swatches distance spacing'),
  'another product': words('similar related compare compared viewed'),
};
const REASONS = Object.entries(ANOTHER) as [keyof typeof ANOTHER, Set<string>][];
const REACHES = new Set<string>(['what it fits', 'no size of a thing', 'another product']), OVER_A_COMMA = new Set<string>([...REACHES, 'what it comes in']);
const SHORTENED = words('approx dim dims max min incl no'), LOOK_BACK = 8, A_ROW_TITLE = 5, MOST_OF_A_NAME = 3, A_COLOUR = 1;

const isShortened = (t?: Token) => !!t && SHORTENED.has(t.text);
const startsASentence = (ts: Token[], i: number) => i > 0 && ts[i].spaced && (ts[i - 1].text === '.' ? !isShortened(ts[i - 2]) : ts[i - 1].is === 'unit' && ts[i - 1].text.endsWith('.'));
const isHeading = (t?: Token) => t?.is === 'word' && HEADINGS.has(t.text);
const isSizeAndFit = (ts: Token[], i: number) => ts[i].text === 'fit' && /^(?:[&+]|and)$/.test(ts[i - 1]?.text) && isHeading(ts[i - 2]);
const reasonFor = (word: string) => REASONS.find(([, list]) => list.has(word))?.[0];
export const isSomethingElse = (word = '') => !!reasonFor(word);
const single = (word: string) => word.replace(/s$/, '');

export function namedIn(title: string): Named {
  const said = title.toLowerCase().replace(/\b(?:set|pack) of \d+\b|\b\d+[- ]?(?:pack|piece)s?\b|(?:\b(?:with|for|and|plus)\b|[&+])[^,|(–—]*/g, ' ');
  const first = said.split(/[,(|–—:\d]| - | in | of /).map(part => part.match(/\p{L}+/gu)).find(Boolean) || [];
  return { words: new Set((said.match(/\p{L}{3,}/gu) || []).map(single)), head: single(first[first.length - 1] || '') };
}

type Says = 'it' | 'nothing' | 'strange' | keyof typeof ANOTHER;
function saysOf(word: string, named: Named): Says {
  if (NAMES_IT.has(word)) return 'it';
  const reason = reasonFor(word);
  if (reason) return named.head && single(word) === named.head ? 'it' : reason;
  if (SAYS_NOTHING.has(word) || HEADINGS.has(word)) return 'nothing';
  return named.words.has(single(word)) ? 'it' : 'strange';
}
const isAnother = (says: Says) => says in ANOTHER;

export function ownerOf(ts: Token[], i: number, named: Named): Whose {
  let whose: Whose = 'plain', strange = 0, over = '';
  for (let j = i - 1; j >= 0 && i - j <= LOOK_BACK && !ts[j + 1].fresh; j--) {
    const t = ts[j];
    if (t.text === '.' && isShortened(ts[j - 1])) continue;
    if (/^[:|,]$/.test(t.text)) { if (t.text === ':' && strange === A_COLOUR) strange = 0; over = t.text; continue; }
    if (isNumbered(ts, j)) continue;
    if (t.text === 'headboard' && ts[j + 1].text === 'height') continue;
    if (t.is !== 'word') { if (/^[&('’–-]$/.test(t.text)) continue; break; }
    const says = saysOf(t.text, named);
    if (isAnother(says) && (!over || over === '|' || OVER_A_COMMA.has(says))) return 'another';
    if (over && over !== '|') continue;
    if (says === 'strange' || (says === 'it' && (ts[j - 1]?.text === 'each' || ts[j + 1].is === 'number'))) strange++; else if (says === 'it' && !over) whose = 'named';
  }
  return strange ? 'unsaid' : whose;
}

export interface Scope { whose: Whose; until: 'a new word' | 'the sentence ends' | 'the row ends' | 'the next heading' | 'the end'; at: number; heeded?: boolean; itself?: boolean }
export const NOBODY: Scope = { whose: 'unsaid', until: 'the next heading', at: -1 };
const GOES_ON = words('or'), ON_TO = words('up matted cut folds extends expands opens');

const isNumbered = (ts: Token[], i: number) => /^\d$/.test(ts[i].text) && ts[i - 1]?.is === 'word' && (!ts[i + 1] || ts[i + 1].fresh || ts[i + 1].is === 'word' || /^[(:|]$/.test(ts[i + 1].text));
const rowTitle = (ts: Token[], i: number) => {
  let from = i, to = i, count = 0;
  while (from > 0 && !ts[from].fresh && i - from < 2 * A_ROW_TITLE) from--;
  for (to = from; to < ts.length && (to === from || !ts[to].fresh); to++) { if ((ts[to].is === 'number' && !isNumbered(ts, to)) || ts[to].text === '|' || (ts[to].is === 'word' && ++count > A_ROW_TITLE)) return -1; }
  return ts[from].fresh ? to : -1;
};

const LINE = /^(?:length|width|depth|height)$/;
function namesASection(ts: Token[], i: number, named: Named) {
  const next = ts[i].fresh ? rowTitle(ts, i) : -1;
  return next > 0 && next - i <= MOST_OF_A_NAME && ts.slice(i, next).some(t => t.is === 'number' || t.text === 'each' || saysOf(t.text, named) === 'strange') && LINE.test(ts[next]?.text);
}

export const heeded = (scope: Scope): Scope => (scope.whose === 'another' && !scope.heeded ? { ...scope, heeded: true } : scope);
export function settled(ts: Token[], i: number, scope: Scope, start: Scope): Scope {
  if (ts[i].fresh && (scope.until === 'the row ends' || scope.until === 'the sentence ends')) return start;
  return startsASentence(ts, i) && (scope.until === 'the sentence ends' || scope.until === 'a new word') ? start : scope;
}

export function hear(ts: Token[], i: number, scope: Scope, named: Named, inRows: boolean, said: boolean): Scope {
  const t = ts[i], next = ts[i + 1], closed = (own: Whose) => scope.until === 'the end' && (said || own !== 'named');
  if (scope.whose === 'title') {
    if (t.is !== 'word') return scope;
    const says = saysOf(t.text, named), itself = t.text === 'to' && ON_TO.has(ts[i - 1]?.text === 'up' ? ts[i - 2]?.text : ts[i - 1]?.text);
    return says === 'what it fits' || (says === 'what it goes with' && next?.is === 'number') || says === 'no size of a thing' || (t.text === 'to' && ON_TO.has(ts[i - 1]?.text)) || (t.text === 'for' && next?.is === 'number') ? { whose: 'another', until: 'the sentence ends', at: i, itself } : scope;
  }
  if (t.is !== 'word') return scope;
  if (isHeading(t)) {
    if (scope.whose === 'another' && (scope.until === 'the sentence ends' || i - scope.at <= 2)) return { ...scope, at: i };
    const whose = ownerOf(ts, i, named), aSection = !inRows || rowTitle(ts, i) > 0;
    if (closed(whose) || (whose === 'plain' && scope.whose === 'another' && !aSection && !scope.heeded)) return scope;
    return { whose, until: whose === 'named' || whose === 'plain' ? 'a new word' : aSection ? 'the next heading' : 'the row ends', at: i };
  }
  const says = isSizeAndFit(ts, i) ? 'nothing' : saysOf(t.text, named);
  if (t.text === 'overall' || t.text === 'assembled') return closed('named') ? scope : { whose: 'named', until: 'a new word', at: i };
  const beside = !!next && (/^[:|]$/.test(next.text) || next.is === 'number'), title = inRows && rowTitle(ts, i) > 0;
  if (says === 'another product' || (t.text === 'also' && /^(?:like|bought|viewed|love)$/.test(next?.text))) return title || !inRows ? { whose: 'another', until: 'the end', at: i } : { whose: 'another', until: 'the sentence ends', at: i };
  if (scope.whose === 'another') return scope;
  if ((t.text === 'to' && ON_TO.has(ts[i - 1]?.text)) || (t.text === 'for' && next?.is === 'number')) return { whose: 'another', until: 'the sentence ends', at: i };
  if (isAnother(says)) {
    if (title || (says === 'what it comes in' && beside)) return { whose: 'another', until: 'the next heading', at: i };
    if (REACHES.has(says) || beside || scope.until === 'a new word') return { whose: 'another', until: 'the sentence ends', at: i };
  }
  if (namesASection(ts, i, named)) return { whose: 'unsaid', until: 'the next heading', at: i };
  return scope.until === 'a new word' && says === 'strange' && !GOES_ON.has(t.text) ? NOBODY : scope;
}

export function ownerOfLine(ts: Token[], i: number, scope: Scope, named: Named, last: { whose: Whose; next: number }): Whose {
  const own = ownerOf(ts, i, named), goesOn = !ts[i].fresh && last.next === (/^[,;.|]$/.test(ts[i - 1]?.text) ? i - 1 : i);
  if (goesOn && own === 'plain' && RANK[last.whose] < RANK.plain) return last.whose;
  if (own === 'named' || own === 'another') return scope.until === 'the end' ? 'another' : own;
  if (scope.whose === 'another') return 'another';
  return own === 'plain' && scope !== NOBODY && scope.whose === 'unsaid' ? 'unsaid' : own;
}

const LABELLED = /^[lwdh]+$/;
export function ownerOfSize(ts: Token[], next: number, scope: Scope, named: Named): Whose {
  const at = ts[next]?.text === '(' ? next + 1 : next, after = ts[at], follows = ts[at + 1];
  const names = after?.is === 'word' && !after.fresh && !startsASentence(ts, at) && !isHeading(follows) && !/^(?::|\||length|width|depth|height)$/.test(follows?.text);
  const reason = names ? reasonFor(after.text) : undefined;
  if (names && at > next && scope.whose !== 'title') { const says = saysOf(after.text, named); if (isAnother(says)) return 'another'; if (says === 'strange' && !LABELLED.test(after.text) && isSaid(scope)) return 'unsaid'; }
  return scope.whose !== 'title' && (reason === 'another state of it' || reason === 'what it comes in') ? 'another' : scope.whose;
}

export const RANK: Record<Whose, number> = { title: 5, data: 4, named: 3, plain: 2, unsaid: 1, another: 0 };
export const isSaid = ({ whose }: { whose: Whose }) => RANK[whose] >= RANK.plain;

const WITHIN = 1, ROUNDED = 3, ROUNDED_SHARE = 0.08;
const exactly = (a: number, b: number) => Math.abs(a - b) <= WITHIN;
export const aboutAs = (a: number, b: number) => Math.abs(a - b) <= Math.max(ROUNDED, a * ROUNDED_SHARE);
export function covers(all: number[], some: number[], same: (a: number, b: number) => boolean): boolean {
  const left = [...all];
  return some.every(v => { const at = left.findIndex(other => same(v, other)); return at >= 0 && left.splice(at, 1).length > 0; });
}
const inchesOf = ({ parts }: { parts: Side[] }) => parts.map(p => p.v);
function agree(a: Found, b: Found, same = exactly): boolean {
  const shared = a.parts.flatMap(p => { const other = p.label && b.parts.find(q => q.label === p.label); return other ? [[p.v, other.v]] : []; });
  if (shared.length) return shared.every(([v, other]) => same(v, other));
  return a.parts.length <= b.parts.length ? covers(inchesOf(b), inchesOf(a), same) : covers(inchesOf(a), inchesOf(b), same);
}
const meets = (claim: Claim, f: Found, same: (a: number, b: number) => boolean) => claim.some(sides => covers(inchesOf(f), sides, same));
export const fuller = (a: Found, b: Found) => b.parts.length - a.parts.length || b.parts.filter(p => p.label).length - a.parts.filter(p => p.label).length;

const labelled = ({ parts }: Found, label: string) => parts.find(p => p.label === label);
function filledIn(mine: Found, found: Found[]): Found {
  const agreeing = found.filter(f => { const shared = f.parts.filter(p => p.label && labelled(mine, p.label)); return shared.length > (isSaid(f) ? 0 : 1) && agree(mine, f); });
  const missing = agreeing.flatMap(f => f.parts.filter(p => p.label && !labelled(mine, p.label) && !(p.label === 'L' && labelled(mine, 'D'))));
  const certain = missing.filter((p, i) => missing.findIndex(q => q.label === p.label) === i && missing.every(q => q.label !== p.label || exactly(q.v, p.v)));
  const from = agreeing.find(f => certain.some(p => f.parts.includes(p)));
  return from ? { ...mine, parts: [...mine.parts, ...certain], text: `${mine.text}; ${from.text}` } : mine;
}

export function choose(title: Found[], claims: Claim[], found: Found[], severalSizes: boolean, mustBeSaid = false): Found | null {
  const said = severalSizes ? [] : found.filter(isSaid), best = Math.max(0, ...said.map(f => RANK[f.whose]));
  const asClaimed = (from: Found[], same: (a: number, b: number) => boolean) => from.filter(f => claims.some(claim => meets(claim, f, same)));
  const claimed = asClaimed(said, aboutAs), likely = title.length ? title : !claims.length ? said.filter(f => RANK[f.whose] === best) : claimed.length || mustBeSaid ? claimed : asClaimed(found, exactly);
  if (!likely.length || likely.some((a, i) => likely.slice(i + 1).some(b => !agree(a, b)))) return null;
  const mine = [...likely].sort(fuller)[0], close = (f: Found) => (title.length && isSaid(f) ? aboutAs : exactly);
  if (mine.whose === 'data') return filledIn(mine, found);
  return [mine, ...found.filter(f => f.parts.length >= mine.parts.length && covers(inchesOf(f), inchesOf(mine), close(f)) && agree(mine, f, close(f)))].sort(fuller)[0];
}
