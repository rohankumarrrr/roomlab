export const SAVE_DELAY_MS = 500, STUCK_MS = 5000;
const GIVE_UP_MS = 15000, LONGEST_WAIT_MS = 60000, RETRY_MS = 1000, SLOWEST_RETRY_MS = 30000, IF_UNTOLD_MS = 60000, LOOKS = 5, LOOK_DELAY_MS = 150, BUSY_MS = 400, LOOK_REST_MS = 4000;

export type By = 'hand' | 'page';
export interface Version { design: unknown; at: number; guessed?: boolean }
export interface Held extends Version { base: string; edited?: number; sent: string[]; own: boolean; late: boolean }
export interface InFile { design: unknown; tag?: string; ago?: number; edited?: number }
export type Timer = 'pause' | 'stuck' | 'giveUp' | 'again' | 'look';

export interface Saving extends Held {
  open: boolean; asking: 'read' | 'check' | 'write' | 'look' | null; sending: string; tag?: string;
  changed: boolean; fresh: boolean; due: boolean; fails: number; behind: boolean;
  wanted: boolean; rests: boolean; missed: number; ahead: number;
}
export type Happened =
  | { did: Timer | 'leave' | 'back' | 'failed' }
  | { did: 'edit'; by: 'hand'; design: unknown; at: number }
  | { did: 'edit'; by: 'page'; design: unknown }
  | { did: 'switch'; to: Version; at: number }
  | { did: 'stay'; at: number }
  | { did: 'read'; file: InFile; held: Held[]; asked: number; at: number }
  | { did: 'looked'; file: InFile | null; asked: number; at: number }
  | { did: 'saved'; tag?: string; edited?: number }
  | { did: 'refused'; file: InFile; asked: number; at: number };
export type Todo =
  | { do: 'read' | 'drop' | 'adopt' }
  | { do: 'look'; tag?: string }
  | { do: 'write'; design: unknown; tag?: string; at?: number; ahead: number }
  | { do: 'wait'; on: Timer; ms: number }
  | { do: 'cancel'; on: Timer }
  | { do: 'hold'; held: Held | null }
  | { do: 'aside'; version: Version }
  | { do: 'forget'; version: Version }
  | { do: 'show'; design: unknown; sameByHand: boolean };

export const CLOSED: Saving = { design: null, at: 0, base: '', sent: [], own: false, late: false, open: false, asking: null, sending: '', changed: false, fresh: false, due: false, fails: 0, behind: false, wanted: false, rests: false, missed: 0, ahead: 0 };

export const isDesign = (d: any): boolean => !!d && !!d.room && Array.isArray(d.scenarios) && d.scenarios.length > 0 && d.scenarios.every((s: any) => s && s.id && Array.isArray(s.objects) && s.paint && s.light);

export function markOf(design: unknown): string {
  if (design === null || design === undefined) return '';
  const text = JSON.stringify(design);
  let a = 5381, b = 52711;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a, 33) ^ c; b = Math.imul(b, 31) + c | 0; }
  return `${text.length}.${a >>> 0}.${b >>> 0}`;
}

interface Choice { mark: string; edited?: number }
const nameOf = ({ mark, edited }: Choice) => (edited === undefined ? mark : `${mark}@${edited}`);
const isNamed = (is: Choice, name: string) => (is.edited === undefined ? name.split('@')[0] === is.mark : name === nameOf(is));
const hasSent = (held: Held, is: Choice) => held.sent.some(name => isNamed(is, name));
const maybeSent = (held: Held, mark: string) => held.sent.some(name => name.split('@')[0] === mark);
const builtOn = (held: Held, is: Choice) => isNamed(is, nameOf({ mark: held.base, edited: held.edited })) || hasSent(held, is);
const editedAlike = (a: { edited?: number }, b: { edited?: number }) => a.edited !== undefined && a.edited === b.edited;
const changedAt = (file: InFile, now: number) => file.edited ?? now - (file.ago ?? IF_UNTOLD_MS);
export function judge(file: InFile, held: Held[], now: number): { mine: Held | null; aside: Version[] } {
  const is = { mark: markOf(file.design), edited: file.edited };
  const unsaved = (h: Held) => (markOf(h.design) === is.mark ? h.own && h.at > (is.edited ?? Infinity) : !is.mark || h.own || (h.late && h.base !== is.mark && maybeSent(h, is.mark)));
  const live = held.filter(unsaved), newest = live.filter(h => !live.some(z => z.at > h.at && builtOn(z, { mark: markOf(h.design), edited: h.at }))), included = !is.mark || live.some(h => h.own && (builtOn(h, is) || editedAlike(file, h)));
  const theirs: Version = { design: file.design, at: changedAt(file, now), ...(file.ago === undefined ? { guessed: true } : {}) };
  const [use, ...rest] = [...newest, ...(included ? [] : [theirs])].sort((a, b) => b.at - a.at);
  const aside = rest.filter((v, i) => ![use, ...rest.slice(0, i)].some(z => markOf(z.design) === markOf(v.design)));
  return { mine: use && use !== theirs ? use as Held : null, aside: aside.map(({ design, at: when, guessed }) => ({ design, at: when, ...(guessed ? { guessed } : {}) })) };
}

type Shows = (design: unknown) => boolean;
const understood = (e: Happened, shows: Shows): Happened => (!('file' in e) || !e.file?.design || shows(e.file.design) ? e : e.did === 'looked' ? { ...e, file: null } : { did: 'failed' });
export function next(was: Saving, heard: Happened, busy: boolean, shows: Shows = isDesign): { now: Saving; todo: Todo[] } {
  const e = understood(heard, shows);
  const s: Saving = { ...was, sent: [...was.sent] }, todo: Todo[] = [];
  const wait = (on: Timer, ms: number) => todo.push({ do: 'wait', on, ms }), cancel = (...on: Timer[]) => on.forEach(t => todo.push({ do: 'cancel', on: t }));
  const maySend = () => (s.asking === 'write' && !s.sent.includes(s.sending) ? [...s.sent, s.sending] : s.sent);
  const mine = (sent: string[]): Held => ({ design: s.design, at: s.at, base: s.base, edited: s.edited, sent, own: s.own, late: s.late });
  const hold = () => todo.push({ do: 'hold', held: mine(maySend()) });
  const ask = (what: 'read' | 'check' | 'write') => {
    s.asking = what; s.due = false;
    cancel('again', 'giveUp'); wait('stuck', STUCK_MS);
    if (what !== 'write' || s.tag) wait('giveUp', Math.min(LONGEST_WAIT_MS, GIVE_UP_MS * 2 ** s.fails));
  };
  const write = () => {
    const at = s.own || !s.base ? s.at : undefined;
    s.sending = nameOf({ mark: markOf(s.design), edited: at ?? s.edited }); s.fresh = false;
    ask('write'); hold();
    todo.push({ do: 'write', design: s.design, tag: s.tag, at, ahead: s.ahead });
  };
  const look = () => { s.wanted = false; s.asking = 'look'; wait('giveUp', GIVE_UP_MS); todo.push({ do: 'look', tag: s.tag }); };
  const lookIn = (ms: number) => { s.wanted = true; wait('look', ms); };
  const unwanted = () => { if (s.wanted && !s.rests) cancel('look'); s.wanted = false; s.missed = 0; };
  const read = () => { ask(s.open ? 'check' : 'read'); todo.push({ do: 'read' }); };
  const save = () => (s.tag ? write() : read());
  const answered = () => { s.asking = null; s.fails = 0; cancel('stuck', 'giveUp'); };
  const unanswered = () => { s.sent = maySend(); s.asking = null; s.behind = true; cancel('stuck', 'giveUp'); };
  const failed = () => { unanswered(); wait('again', Math.min(SLOWEST_RETRY_MS, RETRY_MS * 2 ** s.fails)); s.fails++; };
  const confirmed = () => { if (s.tag) s.sent = []; s.late = s.sent.length > 0; };
  const rest = () => {
    s.changed = s.fresh = s.own = s.due = s.behind = false;
    cancel('pause'); confirmed();
    if (s.late) s.wanted = false; else if (s.wanted && !s.rests) lookIn(LOOK_DELAY_MS);
    todo.push({ do: 'hold', held: s.late ? mine(s.sent) : null });
  };
  const putAside = ({ at, ...version }: Version) => todo.push({ do: 'aside', version: { ...version, at: at - s.ahead } });
  const chosenAt = (at: number) => { const now = at + s.ahead, last = Math.max(s.at, s.edited ?? 0); return now > last ? now : last + 1; };
  const settle = (file: InFile, held: Held[], at: number) => {
    const { mine: use, aside } = judge(file, held, at), mark = markOf(file.design), seen = mark === markOf(s.design) && s.open;
    s.tag = file.tag; s.base = mark; s.edited = file.edited;
    aside.forEach(putAside);
    if (use) { s.design = use.design; s.at = use.at; s.own = use.own || use.late; s.late = use.late; s.changed = true; write(); return; }
    if (!seen) s.design = file.design;
    s.at = changedAt(file, at);
    rest();
  };
  const take = (file: InFile, held: Held[], at: number) => {
    const shown = markOf(s.design), sameByHand = editedAlike(file, s);
    settle(file, held, at);
    if (markOf(s.design) !== shown) todo.push({ do: 'show', design: s.design, sameByHand });
  };

  if ('file' in e && e.file?.edited !== undefined && e.file.ago !== undefined) { const there = e.file.edited + e.file.ago; s.ahead = Math.min(Math.max(s.ahead, there - e.at), there - e.asked); }
  if (s.asking === 'look') {
    if (e.did === 'back') { s.wanted = true; s.missed = 0; return { now: s, todo }; }
    s.asking = null; cancel('giveUp');
    if (e.did !== 'looked' && e.did !== 'failed') todo.push({ do: 'drop' });
    if (e.did === 'failed' || e.did === 'giveUp') {
      if (++s.missed < LOOKS) lookIn(RETRY_MS * 2 ** (s.missed - 1)); else s.missed = 0;
      return { now: s, todo };
    }
  }
  if (e.did === 'edit' || e.did === 'switch' || e.did === 'leave' || e.did === 'stay') unwanted();
  if (e.did === 'back' && (s.changed || !s.late)) {
    if (s.open && !s.changed && !s.rests && !s.wanted) lookIn(LOOK_DELAY_MS);
    s.wanted = true; s.missed = 0;
  }
  if (e.did === 'look') { s.rests = false; if (s.wanted && !s.changed) { if (busy) lookIn(BUSY_MS); else look(); } }
  if (e.did === 'edit' && s.open) {
    s.design = e.design; s.changed = true;
    if (e.by === 'hand') { s.at = chosenAt(e.at); s.own = s.fresh = true; }
    wait('pause', SAVE_DELAY_MS);
  }
  if (e.did === 'stay' && s.open) { s.at = chosenAt(e.at); s.changed = s.own = s.fresh = true; }
  if ((e.did === 'pause' || e.did === 'leave' || e.did === 'stay') && s.changed) { cancel('pause'); hold(); if (s.asking) s.due = true; else save(); }
  if (e.did === 'stuck' && s.asking) s.behind = true;
  if (e.did === 'giveUp' && s.asking) { todo.push({ do: 'drop' }); failed(); }
  if (e.did === 'failed') failed();
  if (e.did === 'again' && !(s.asking === 'write' && !s.tag)) {
    if (s.asking) { todo.push({ do: 'drop' }); unanswered(); }
    if (!s.open) read(); else if (s.changed) save(); else unwanted();
  }
  if (e.did === 'read' && !s.open) {
    answered();
    const { mine: use } = judge(e.file, e.held, e.at);
    s.sent = e.file.tag ? use?.sent ?? [] : [...new Set(e.held.flatMap(h => h.sent))];
    settle(e.file, e.held, e.at);
    s.open = true;
    todo.push({ do: 'adopt' }, { do: 'show', design: s.design, sameByHand: false });
  } else if (e.did === 'read' && markOf(e.file.design) === s.base) { s.tag = e.file.tag; s.edited = e.file.edited; write(); }
  else if (e.did === 'read' || e.did === 'refused') {
    answered();
    const inFile = markOf(e.file.design);
    if (busy && !s.own && !s.late && inFile && inFile !== markOf(s.design)) { rest(); if (!s.rests) lookIn(BUSY_MS); s.wanted = true; }
    else take(e.file, [mine(s.sent)], e.at);
  }
  if (e.did === 'looked') {
    s.missed = 0; s.rests = true; wait('look', LOOK_REST_MS);
    if (e.file?.design) { if (busy) s.wanted = true; else take(e.file, [], e.at); }
  }
  if (e.did === 'saved') {
    [s.base] = s.sending.split('@'); s.tag = e.tag; s.edited = e.edited;
    answered();
    if (!s.fresh) s.at = e.edited ?? s.at;
    if (markOf(s.design) === s.base && !s.fresh) rest();
    else { s.own = s.fresh; confirmed(); if (s.due) save(); else { s.behind = false; hold(); } }
  }
  if (e.did === 'switch' && s.open) {
    putAside({ design: s.design, at: s.at }); todo.push({ do: 'forget', version: e.to });
    s.design = e.to.design; s.at = chosenAt(e.at); s.changed = s.own = s.fresh = true;
    cancel('pause'); hold();
    if (s.asking) s.due = true; else save();
    todo.push({ do: 'show', design: s.design, sameByHand: false });
  }
  return { now: s, todo };
}

export interface Outside {
  wait(ms: number, run: () => void): unknown;
  cancel(timer: unknown): void;
  busy(): boolean;
  shows(design: unknown): boolean;
  read(signal: AbortSignal): Promise<InFile>;
  look(tag: string | undefined, signal: AbortSignal): Promise<InFile | null>;
  write(design: unknown, tag: string | undefined, at: number | undefined, ahead: number, signal: AbortSignal): Promise<Happened>;
  held(): Held[];
  hold(held: Held | null): void;
  adopt(): void;
  aside(version: Version): void;
  forget(version: Version): void;
  show(design: unknown, sameByHand: boolean): void;
  tell(s: Saving): void;
}
export function saver(to: Outside) {
  let s = CLOSED, running = false, asked: AbortController | null = null;
  const timers: Partial<Record<Timer, unknown>> = {}, waiting: Happened[] = [];
  const cancel = (on: Timer) => { to.cancel(timers[on]); delete timers[on]; };
  const drop = () => { asked?.abort(); asked = null; };
  const request = (go: (signal: AbortSignal) => Promise<Happened>) => {
    const mine = asked = new AbortController(), hears = (e: Happened) => { if (asked === mine) { asked = null; happen(e); } };
    go(mine.signal).then(hears, () => hears({ did: 'failed' }));
  };
  const perform = (t: Todo) => {
    const asked = Date.now();
    if (t.do === 'read') request(async signal => ({ did: 'read', file: await to.read(signal), held: to.held(), asked, at: Date.now() }));
    else if (t.do === 'look') request(async signal => ({ did: 'looked', file: await to.look(t.tag, signal), asked, at: Date.now() }));
    else if (t.do === 'write') request(signal => to.write(t.design, t.tag, t.at, t.ahead, signal));
    else if (t.do === 'drop') drop();
    else if (t.do === 'wait') { cancel(t.on); timers[t.on] = to.wait(t.ms, () => { delete timers[t.on]; happen({ did: t.on }); }); }
    else if (t.do === 'cancel') cancel(t.on);
    else if (t.do === 'hold') to.hold(t.held);
    else if (t.do === 'adopt') to.adopt();
    else if (t.do === 'aside') to.aside(t.version);
    else if (t.do === 'forget') to.forget(t.version);
    else if (t.do === 'show') to.show(t.design, t.sameByHand);
  };
  function happen(e: Happened) {
    waiting.push(e);
    if (running) return;
    running = true;
    try {
      for (let first = waiting.shift(); first; first = waiting.shift()) { const { now, todo } = next(s, first, to.busy(), to.shows); s = now; todo.forEach(perform); to.tell(s); }
    } finally { running = false; }
  }
  return happen;
}
