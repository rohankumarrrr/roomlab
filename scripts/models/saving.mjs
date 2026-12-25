import { CLOSED, isDesign, judge, SAVE_DELAY_MS, markOf, next, saver } from '../../src/save.ts';
import { designFile } from '../../server/design.mjs';

const EVERY = !process.argv.includes('--quick');
const DESIGN = 'the design', LONG_AGO = 100000, roomWith = edits => ({ room: 1, scenarios: [{ id: 1, objects: [], paint: 1, light: 1 }], edits });
const START = roomWith([DESIGN]), STARTER_ROOM = roomWith([]), NOT_A_DESIGN = { scenarios: [], edits: [] }, canShow = design => isDesign(design) && !design.unshowable, spoiled = design => !!design && !canShow(design);
const FEW_SECONDS = 3000, RESTS = 2;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), copyOf = v => JSON.parse(JSON.stringify(v));

const wrote = (w, design, at) => { if (spoiled(w.file)) w.alarm = 'a save is written over a file that isn’t a design, or can’t be shown'; w.file = copyOf(design); w.clock++; w.savedAt = at ?? w.clock; };
const SERVERS = {
  before: { now: w => ({ design: copyOf(w.file) }), save: (w, design) => { wrote(w, design); return { status: 200, body: { ok: true } }; } },
  earlier: { now: (w, seen) => undatedTag(file(w).now(datedTag(w, seen))), save: (w, design, tag, at) => asBefore(saveIn(w, design, datedTag(w, tag), agoOf(w, at === undefined ? at : at + w.tick / 2))) },
  now: { now: (w, seen) => file(w).now(seen), save: (w, design, tag, at) => saveIn(w, design, tag, agoOf(w, at), at) },
};
const saveIn = (w, ...what) => { const said = file(w).save(...what); delete w.sitting.from; return said; };
const dateIn = (tag, date) => tag?.split('.').map((part, n) => (n === 1 ? date : part)).join('.'), datedTag = (w, tag) => dateIn(tag, w.savedAt * w.tick), undatedTag = body => (body.tag ? { ...body, tag: dateIn(body.tag, 0) } : body);
const agoOf = (w, at) => (at === undefined ? 'same' : w.clock * w.tick - at), asBefore = ({ status, body: { design, ...body } }) => { if (design) delete design.chosenAgain; return { status, body: undatedTag({ ...body, ...(design === undefined ? {} : { design }) }) }; };
const file = w => designFile({ read: () => (w.file ? JSON.stringify(w.file, null, 1) : null), write: (text, at) => wrote(w, JSON.parse(text), at / w.tick), editedAt: () => w.savedAt * w.tick, now: () => w.clock * w.tick }, w.sitting);
const ask = (w, i, kind, design, tag, at) => { const n = ++w.asked; delete w.pages[i].stalled; w.net.push({ n, page: i, kind, design, tag, at, state: 'sent' }); return n; };

const pageNow = {
  opens: (w, i) => { Object.assign(w.pages[i], { s: copyOf(CLOSED), id: `${i}${w.pages[i].odd ? 'b' : 'a'}` }); happen(w, i, { did: 'again' }); },
  edit: (w, i, design) => happen(w, i, { did: 'edit', by: 'hand', design, at: ++w.clock * w.tick + skewOf(w, i) }),
  plan(w, i) { w.pages[i].plan = 1; addsSizes(w, i); },
  fires(w, i, on) { const p = w.pages[i]; if (on === 'look' && p.timers.look === RESTS) delete p.answered; delete p.timers[on]; happen(w, i, { did: on }); },
  leaves: (w, i) => happen(w, i, { did: 'leave' }),
  hears(w, i, r) {
    const { status, body: { at: written, ...said } } = r.answer, at = w.clock * w.tick + skewOf(w, i), asked = at, body = written === undefined ? said : { ...said, ago: w.clock * w.tick - written };
    const p = w.pages[i], heeded = body.same || !p.trying || r.kind === 'read' || (r.kind === 'write' && status === 200);
    if (heeded && !r.old) delete p.due;
    if (r.kind === 'look') { p.answered = 1; happen(w, i, { did: 'looked', file: body.same ? null : body, asked, at }); if (!body.same) learns(p, body.design, body.edited); return; }
    if (!p.open) p.owes = [...new Set([...p.owes, ...w.owed[p.browser], ...w.pages.filter(z => z.browser === p.browser).flatMap(z => z.owes)])];
    if (r.kind === 'read') happen(w, i, { did: 'read', file: body, held: heldIn(w, i), asked, at });
    else happen(w, i, status === 409 ? { did: 'refused', file: body, asked, at } : { did: 'saved', tag: body.tag, edited: body.edited });
    if ((status === 409 || r.kind === 'read') && p.trying && !p.s.changed) p.due = p.came = 1;
    learns(p, r.kind === 'write' && status === 200 ? r.design : body.design, body.edited);
  },
  fails: (w, i) => happen(w, i, { did: 'failed' }),
};
const skewOf = (w, i) => (w.skew?.[i] ?? 0) * w.tick;
const addsSizes = (w, i) => { const { plan, open, design } = w.pages[i]; if (plan && open && !design.sizes) happen(w, i, { did: 'edit', by: 'page', design: { ...design, sizes: 1 } }); };
const reachedBy = (inFile, edited, choice) => { const [edits, at] = choice.split('@'); return edits === inFile.edits.join() && !(edited < +at); };
const learns = (p, inFile, edited) => { if (inFile && !spoiled(inFile)) p.owes = p.owes.filter(id => (typeof id === 'string' ? !reachedBy(inFile, edited, id) : id > 0 ? !inFile.edits.includes(id) : inFile.edits.includes(-id))); };
const unknown = w => w.tampered || (!w.dated && w.server !== 'before');
const lastBy = design => Math.max(0, ...design.edits.filter(id => id !== DESIGN));
function wrongChoice(w, p, used, aside) {
  if (spoiled(aside)) return 'a file that isn’t a design, or can’t be shown, is offered';
  if (!p.owes.length) return 'a second version is offered with nothing done by hand here left to save';
  if (w.strict && aside.edits.every(id => used.edits.includes(id))) return 'a second version is offered that has nothing done by hand which this one lacks';
  if (w.server === 'now' && !w.off.length && !w.switched && !unknown(w) && lastBy(aside) > lastBy(used)) return 'the version changed last by hand is put aside for an older one';
  return null;
}
function wrongUndo(w, { sameByHand }, alike) {
  if (sameByHand && !alike) return 'Undo is kept, and would put an older room back over what was done elsewhere';
  return !sameByHand && alike && w.dated && !w.off.length && !w.switched && !w.tampered && !w.takenOver ? 'Undo is emptied, though nothing was done by hand elsewhere' : null;
}
const heldIn = (w, i) => Object.entries(boxOf(w, i)).filter(([k]) => k.startsWith('unsaved.')).map(([, v]) => copyOf(v));
const boxOf = (w, i) => w.boxes[w.pages[i].browser], othersIn = box => Object.entries(box).filter(([k]) => k.startsWith('other.')).map(([, v]) => v);
const ENDS_A_LOOK = ['edit', 'switch', 'stay', 'leave', 'again', 'giveUp', 'back'];
function happen(w, i, e) {
  const p = w.pages[i], was = p.s, box = boxOf(w, i), { now, todo } = next(p.s, e, !!p.trying, canShow), mine = `unsaved.${p.id}`;
  let starts = false, shows = false;
  const wasOpen = p.open, showed = p.design;
  if (['edit', 'switch', 'stay', 'leave'].includes(e.did)) { delete p.due; delete p.came; }
  p.s = copyOf(now); p.open = now.open; p.behind = now.behind; p.design = p.s.design;
  for (const t of todo) {
    if (t.do === 'read') ask(w, i, 'read');
    if (t.do === 'look') { if (w.net.some(r => r.page === i && !r.loose && r.kind === 'look')) w.alarm = 'the page looks at the file twice at a time'; if (p.trying) w.alarm = 'the page asks for the file in the middle of something'; if (!p.came) w.alarm = 'the page looks at the file, though it hasn’t been come back to since the last edit'; if (p.answered) w.alarm = 'the page looks at the file again within seconds of an answer'; ask(w, i, 'look', undefined, t.tag); }
    if (t.do === 'write') ask(w, i, 'write', copyOf(t.design), t.tag, t.at);
    if (t.do === 'drop') { if (!ENDS_A_LOOK.includes(e.did) && w.net.some(r => r.page === i && !r.loose && r.kind === 'look')) w.alarm = 'a look at the file is given up, though nothing was done since'; if (e.did === 'back') w.alarm = 'coming back again starts the look over'; if (w.net.some(r => r.page === i && !r.loose && r.kind === 'write' && !r.tag)) w.alarm = 'the page gives up on a save that the server from before may still write over a newer one'; letGo(w, r => r.page === i); }
    if (t.do === 'adopt') for (const k of Object.keys(box)) if (k.startsWith('unsaved.') && k !== mine) { if (w.pages.some(z => !z.gone && k === `unsaved.${z.id}`)) w.takenOver = true; delete box[k]; }
    if (t.do === 'wait' && t.on === 'look' && e.did === 'back' && (p.answered || p.timers.look)) w.alarm = 'coming back again cuts the wait short';
    if (t.do === 'wait') p.timers[t.on] = t.on === 'look' && t.ms >= FEW_SECONDS ? RESTS : 1;
    if (t.do === 'cancel') delete p.timers[t.on];
    if (t.do === 'hold') { if (t.held) box[mine] = copyOf(t.held); else delete box[mine]; p.pushed = p.design; }
    if (t.do === 'aside') { box[`other.${markOf(t.version.design)}`] = copyOf(t.version); if (e.did === 'switch') { if (w.dated && !was.changed && t.version.at + now.ahead !== was.edited) w.alarm = 'the version switched away from is offered with a time that isn’t its own'; } else { w.alarm ||= w.alone && !unknown(w) && 'one page on its own is told of a second version'; if (t.version.at + now.ahead > now.at) w.alarm = 'the older version is used and the newer one put aside'; w.alarm ||= wrongChoice(w, p, now.design, t.version.design); } }
    if (t.do === 'forget') delete box[`other.${markOf(t.version.design)}`];
    if (t.do === 'show') { if (wasOpen && e.did !== 'switch' && same(showed, t.design)) w.alarm = 'the design on screen is put on screen again, which lets go of what is picked and empties Undo'; if (spoiled(t.design)) w.alarm = 'a file that isn’t a design, or can’t be shown, is shown'; if (t.design === null && (wasOpen || e.held?.length)) w.alarm = 'the starter room takes the place of the design'; if (wasOpen && t.design && e.did !== 'switch') w.alarm ||= wrongUndo(w, t, same(showed.edits, t.design.edits)); p.pushed = p.design; starts = t.design === null; shows = true; if (p.trying && !todo.some(z => z.do === 'aside')) w.alarm = 'what is being tried is gone without a word'; delete p.trying; }
  }
  if (starts) happen(w, i, { did: 'edit', by: 'page', design: STARTER_ROOM });
  if (shows) addsSizes(w, i);
}

function answering() {
  const waiting = [];
  let done = null;
  const settle = (ok, value) => { done = { ok, value }; for (const w of waiting.splice(0)) w(); };
  return {
    settle,
    then(good, bad) {
      const after = answering(), run = () => { const f = done.ok ? good : bad; if (f) after.settle(true, f(done.value)); else after.settle(done.ok, done.value); };
      if (done) run(); else waiting.push(run);
      return after;
    },
    catch(bad) { return this.then(v => v, bad); },
  };
}
const saverBefore = to => {
  let timer = null, inFlight = false, newer = null;
  const send = json => {
    inFlight = true;
    to.put(json)
      .then(r => r.ok, () => false)
      .then(saved => {
        inFlight = false;
        if (newer !== null) { const after = newer; newer = null; send(after); return; }
        if (saved) { if (to.unsaved()) to.setUnsaved(false); return; }
        if (!to.unsaved()) to.warnNotSaved();
        to.setUnsaved(true);
      });
  };
  return design => {
    to.cancel(timer);
    timer = to.wait(SAVE_DELAY_MS, () => {
      const json = JSON.stringify(design);
      try { to.keepInBrowser(json); } catch (e) { }
      if (inFlight) newer = json; else send(json);
    });
  };
};
const saverBeforeE1Fix = to => {
  let timer = null;
  return design => {
    to.cancel(timer);
    timer = to.wait(SAVE_DELAY_MS, () => {
      try { to.keepInBrowser(JSON.stringify(design)); } catch (e) { }
      to.put(JSON.stringify(design))
        .then(r => { if (!r.ok) throw new Error(String(r.status)); })
        .catch(() => to.warnNotSaved());
    });
  };
};
const pageBefore = makeSaver => ({
  opens(w, i) {
    const p = w.pages[i], box = boxOf(w, i), hears = {};
    let run = null;
    const kept = () => (box['roomlab-design'] ? JSON.parse(box['roomlab-design']) : null);
    const put = (kind, design) => { const answer = answering(); hears[ask(w, i, kind, design)] = answer; return answer; };
    const persist = makeSaver({
      wait: (ms, go) => { run = go; p.timers.pause = 1; return go; },
      cancel: go => { if (go && run === go) { run = null; delete p.timers.pause; } },
      keepInBrowser: json => { box['roomlab-design'] = json; },
      put: json => put('write', JSON.parse(json)).then(answer => ({ ok: answer.status === 200, status: answer.status })),
      unsaved: () => p.behind,
      setUnsaved: on => { p.behind = on; },
      warnNotSaved: () => {},
    });
    const opened = design => { p.open = true; if (design) p.design = p.pushed = design; else { p.design = STARTER_ROOM; persist(STARTER_ROOM); } };
    Object.defineProperties(p, { hears: { value: hears }, persist: { value: persist }, fire: { value: () => { const go = run; run = null; delete p.timers.pause; p.pushed = p.design; go(); } } });
    put('read').then(answer => opened(answer.body.design), () => opened(kept()));
  },
  edit: (w, i, design) => { w.clock++; w.pages[i].design = design; w.pages[i].persist(design); },
  fires: (w, i) => w.pages[i].fire(),
  leaves: () => {},
  hears: (w, i, r) => w.pages[i].hears[r.n].settle(true, r.answer),
  fails: (w, i, r) => w.pages[i].hears[r.n].settle(false, new Error('failed')),
});

const letGo = (w, which) => { for (const r of w.net) if (which(r) && !r.loose) r.loose = true; w.net = w.net.filter(r => !r.loose || (r.kind === 'write' && r.state === 'sent')); };
const taken = (w, n) => { const r = w.net.find(z => z.n === n); w.net = w.net.filter(z => z !== r); return r; };
const blank = browser => ({ browser, open: false, behind: false, design: null, timers: {}, owes: [] });
const gone = (w, i) => { const { browser, odd, owes } = w.pages[i]; w.owed[browser] = [...new Set([...w.owed[browser], ...owes])]; letGo(w, r => r.page === i); w.pages[i] = { ...blank(browser), odd, gone: true }; };

const owesChoice = p => { if (p.s) p.owes.push(`${p.design.edits.join()}@${p.s.at}`); };
const chosenAgain = (w, ids) => { if (ids.some(id => w.off.includes(id))) w.switched = true; w.off = w.off.filter(id => !ids.includes(id)); };
const DOES = {
  open(w, i, page) { const was = w.pages[i]; if (was.gone) w.left.opens--; w.pages[i] = { ...blank(was.browser), odd: !was.odd, owes: w.owed[was.browser] }; w.owed[was.browser] = []; page.opens(w, i); },
  edit(w, i, page) { w.left.edits--; const p = w.pages[i], design = { ...p.design, edits: [...p.design.edits, ++w.made] }; p.last = w.made; p.owes = [...p.owes, w.made]; w.latest = design; chosenAgain(w, design.edits); page.edit(w, i, design); },
  undo(w, i, page) { w.left.undos--; const p = w.pages[i], edits = [...p.design.edits], id = edits.pop(); chosenAgain(w, edits); w.off.push(id); w.latest = { ...p.design, edits }; delete p.last; p.undid = { id, to: edits.join() }; p.owes = [...p.owes.filter(z => z !== id), -id]; page.edit(w, i, w.latest); owesChoice(p); },
  redo(w, i, page) { w.left.redos--; const p = w.pages[i], { id } = p.undid, design = { ...p.design, edits: [...p.design.edits, id] }; chosenAgain(w, design.edits); p.last = id; delete p.undid; p.owes = [...p.owes.filter(z => z !== -id), id]; w.latest = design; page.edit(w, i, design); owesChoice(p); },
  takeOut(w, i, page) { w.left.takes--; const p = w.pages[i], edits = [...p.design.edits], id = edits.pop(); chosenAgain(w, edits); w.off.push(id); w.switched = true; w.latest = { ...p.design, edits }; p.owes = [...p.owes, -id]; page.edit(w, i, w.latest); owesChoice(p); },
  pause: (w, i, page) => page.fires(w, i, 'pause'),
  stuck: (w, i, page) => page.fires(w, i, 'stuck'),
  giveUp(w, i, page) { w.left.fails--; page.fires(w, i, 'giveUp'); },
  again: (w, i, page) => page.fires(w, i, 'again'),
  online(w, i) { w.left.fails--; w.pages[i].came = 1; happen(w, i, { did: 'again' }); happen(w, i, { did: 'back' }); },
  back(w, i) { w.left.backs--; const p = w.pages[i]; if (p.s.changed || !p.s.late) { p.due = p.came = 1; for (const r of w.net) if (r.page === i && r.state === 'landed') r.old = 1; } happen(w, i, { did: 'back' }); },
  look: (w, i, page) => page.fires(w, i, 'look'),
  try(w, i) { w.left.tries--; w.pages[i].trying = 1; },
  putBack(w, i) { delete w.pages[i].trying; },
  keep(w, i, page) { delete w.pages[i].trying; DOES.edit(w, i, page); },
  plan(w, i, page) { w.left.plans--; page.plan(w, i); },
  spoil(w) { w.left.spoils--; w.good = w.file; w.file = w.unshowable ? { ...copyOf(w.file), unshowable: 1 } : NOT_A_DESIGN; w.savedAt = ++w.clock; w.tampered = true; },
  touch(w, ahead) { w.left.touches--; w.savedAt = ++w.clock + ahead; w.tampered = true; },
  repair(w) { w.file = w.good; delete w.good; w.savedAt = ++w.clock; },
  lose(w) { w.left.loses--; w.file = null; w.lost = w.tampered = true; },
  close(w, i, page) { page.leaves(w, i); gone(w, i); },
  crash(w, i) {
    const p = w.pages[i];
    if (p.timers.pause) { w.crashed = true; w.off.push(...p.design.edits.filter(id => !p.pushed.edits.includes(id))); w.latest = p.pushed; }
    gone(w, i);
  },
  switch(w, i) { w.left.switches--; const to = othersIn(boxOf(w, i))[0]; w.latest = to.design; w.switched = true; chosenAgain(w, to.design.edits); w.pages[i].owes = []; happen(w, i, { did: 'switch', to, at: ++w.clock * w.tick + skewOf(w, i) }); owesChoice(w.pages[i]); },
  stay(w, i) {
    w.left.stays--;
    const box = boxOf(w, i), p = w.pages[i], [design] = othersIn(box).map(v => v.design), seen = p.design;
    w.off.push(...design.edits.filter(id => !seen.edits.includes(id) && !w.off.includes(id)));
    w.latest = seen; w.switched = true; chosenAgain(w, seen.edits); p.owes = [];
    happen(w, i, { did: 'stay', at: ++w.clock * w.tick + skewOf(w, i) });
    delete box[`other.${markOf(design)}`];
    owesChoice(p);
  },
  land(w, n) { const r = w.net.find(z => z.n === n), server = SERVERS[w.server]; r.answer = r.kind !== 'write' ? { status: 200, body: server.now(w, r.tag) } : server.save(w, r.design, r.tag, r.at); const { ago } = r.answer.body; if (ago !== undefined) { r.answer.body.at = w.clock * w.tick - ago; delete r.answer.body.ago; } r.state = 'landed'; if (r.loose) { taken(w, n); if (w.server === 'before') w.overtaken = true; } },
  answer(w, n, page) { const r = taken(w, n); page.hears(w, r.page, r); },
  fail(w, n, page) { w.left.fails--; const r = w.net.find(z => z.n === n), i = r.page; letGo(w, z => z === r); page.fails(w, i, r); },
  stall(w, i) { w.left.fails--; w.pages[i].stalled = true; },
  restart(w, _, page) {
    w.left.restarts--; w.server = 'now'; w.sitting = { id: `sitting ${w.left.restarts}`, writes: 0 };
    const cut = w.net.filter(r => !r.loose); w.net = [];
    for (const r of cut) page.fails(w, r.page, r);
  },
};
const SAYS = {
  open: () => 'Roomlab is opened and asks for the design', edit: () => 'an edit is made', undo: () => 'it is undone', redo: () => 'and done again', takeOut: () => 'an edit made elsewhere is taken out', pause: () => `${SAVE_DELAY_MS} ms pass, so the edit is kept in the browser and a save starts`,
  stuck: () => 'nothing comes back for a long time', giveUp: () => 'the page gives up on that request', again: () => 'the page tries again', look: () => 'the page may look at the file now', online: () => 'the connection is back, so the page tries again',
  close: () => 'the page is closed', crash: () => 'the page dies without warning', switch: () => 'the other version is switched to', stay: () => 'the other version is let go of, to keep this one', back: () => 'the page is come back to', try: () => 'something is begun: a press, a word in a box, a finish on trial', putBack: () => 'and let go of, with nothing changed', keep: () => 'and it makes an edit', plan: () => 'the page hears of an option and adds its size by itself', spoil: () => 'the design file becomes something that isn’t a design, or can’t be shown', repair: () => 'the design file is put right', touch: () => 'the design file is written again from outside, with the same design and another date', lose: () => 'the design file is deleted', restart: () => 'the server is started again',
  stall: () => 'nothing comes back for a long time', land: r => `${r} reaches the server`, answer: r => `the answer to ${r} arrives`, fail: r => `${r} fails: the connection is down`,
};
function said(w, [what, i]) {
  if (!['land', 'answer', 'fail'].includes(what)) return `${SAYS[what]()}${w.pages.length > 1 && !['restart', 'spoil', 'repair', 'lose', 'touch'].includes(what) ? ` (page ${i + 1})` : ''}`;
  const r = w.net.find(z => z.n === i);
  return SAYS[what](`${r.loose ? 'an abandoned' : 'the'} ${r.kind === 'read' ? 'read' : r.kind === 'look' ? 'look at the file' : `save of [${r.design.edits.filter(id => id !== DESIGN).map(id => `edit ${id}`).join(', ') || 'the design as it was'}]`}${w.pages.length > 1 ? ` from page ${r.page + 1}` : ''}`);
}

function steps(w) {
  const out = [], { left } = w;
  const busy = i => w.turns && w.net.some(r => r.page !== i && !r.loose);
  w.pages.forEach((p, i) => {
    if (busy(i)) return;
    if (p.gone) { if (left.opens) out.push(['open', i]); return; }
    if (p.open && left.edits && !p.trying) out.push(['edit', i]);
    if (p.trying) { out.push(['putBack', i]); if (left.edits) out.push(['keep', i]); }
    if (p.open && left.tries && !p.trying) out.push(['try', i]);
    if (p.s && left.backs) out.push(['back', i]);
    if (left.plans && !p.plan) out.push(['plan', i]);
    if (p.last && left.undos && !p.trying && p.design.edits.at(-1) === p.last) out.push(['undo', i]);
    if (p.undid && left.redos && !p.trying && p.design.edits.join() === p.undid.to) out.push(['redo', i]);
    if (p.open && left.takes && !p.trying && p.design.edits.at(-1) > 0 && p.design.edits.at(-1) !== p.last) out.push(['takeOut', i]);
    for (const on of ['pause', 'stuck', 'again', 'look']) if (p.timers[on]) out.push([on, i]);
    const unheard = w.strict && w.net.some(r => r.page === i && r.state === 'landed');
    if (p.timers.giveUp && !p.timers.stuck && left.fails && !unheard) out.push(['giveUp', i]);
    if (p.s?.asking && left.fails && !unheard) out.push(['online', i]);
    if (left.switches && p.open && p.s && othersIn(boxOf(w, i)).length) out.push(['switch', i]);
    if (left.stays && p.open && p.s && othersIn(boxOf(w, i)).length) out.push(['stay', i]);
    if (p.persist && left.fails && !p.stalled && w.net.some(r => r.page === i && !r.loose)) out.push(['stall', i]);
    if (left.opens) out.push(['close', i]);
    if (left.opens && p.timers.pause && p.s) out.push(['crash', i]);
  });
  for (const r of w.net) {
    if (r.state === 'sent' && !(r.loose && left.late === false)) out.push(['land', r.n]);
    if (r.loose) continue;
    if (r.state === 'landed') out.push(['answer', r.n]);
    if (left.fails && !(w.strict && r.state === 'landed')) out.push(['fail', r.n]);
  }
  if (left.spoils && w.file && !spoiled(w.file) && !(w.turns && w.net.length)) out.push(['spoil', 0]);
  if (spoiled(w.file)) out.push(['repair', 0]);
  if (left.touches) out.push(['touch', 0], ['touch', 2]);
  if (left.loses && w.file && !w.net.length && w.pages.some(p => p.open)) out.push(['lose', 0]);
  if (left.restarts) out.push(['restart', 0]);
  return out;
}

function start({ browsers = [0], server = 'now', tick = 1, turns = false, strict = false, unshowable = false, skew, left }) {
  return { file: copyOf(START), savedAt: 0, clock: 0, tick, server, dated: server === 'now', sitting: { id: 'sitting', writes: 0 }, boxes: browsers.map(() => ({})), pages: browsers.map(blank), alone: browsers.length === 1, looks: (left.backs ?? 0) > 0, net: [], asked: 0, made: 0, turns, strict, unshowable, skew, off: [], owed: browsers.map(() => []), latest: START,
    left: { edits: 2, undos: 0, redos: 0, takes: 0, fails: 0, opens: 0, switches: 0, stays: 0, restarts: 0, plans: 0, backs: 0, tries: 0, spoils: 0, loses: 0, touches: 0, ...left } };
}

function tidy(w) {
  w.net.sort((a, b) => a.page - b.page || a.n - b.n).forEach((r, i) => { r.n = i + 1; });
  w.asked = w.net.length;
  for (const { s } of w.pages) if (s) { s.fails = 0; s.missed = Math.min(1, s.missed); if (s.asking !== 'write') s.sending = ''; }
  for (const v of w.boxes.flatMap(othersIn)) v.at = 0;
  const dated = [...w.pages.map(p => p.s).filter(Boolean), ...w.boxes.flatMap(Object.values), ...w.net, ...w.net.map(r => r.answer?.body).filter(Boolean)].flatMap(v => ['at', 'edited'].filter(k => v[k] !== undefined).map(k => [v, k]));
  const chosen = [...w.pages, ...w.owed.map((_, i) => ({ get owes() { return w.owed[i]; }, set owes(v) { w.owed[i] = v; } }))].filter(v => v.owes.some(id => typeof id === 'string'));
  const holders = [...w.pages.map(p => p.s).filter(Boolean), ...w.boxes.flatMap(Object.values).filter(v => v.sent)], names = [...holders.flatMap(v => [...v.sent, v.sending ?? '']), ...chosen.flatMap(v => v.owes)].filter(name => typeof name === 'string' && name.includes('@')).map(name => +name.split('@')[1]);
  const tagged = [...w.pages.map(p => p.s), ...w.net, ...w.net.map(r => r.answer?.body)].filter(v => v?.tag), partOf = (tag, n) => tag.split('.')[n];
  const when = [...new Set([0, w.savedAt, w.clock, ...[...names, ...tagged.map(v => +partOf(v.tag, 1)), ...dated.map(([v, k]) => v[k])].map(at => Math.max(0, at / w.tick))])].sort((a, b) => a - b), rank = at => (at < 0 ? -1 : when.indexOf(at)), renamed = name => name.replace(/@(.+)$/, (_, at) => `@${rank(at / w.tick) * w.tick}`);
  for (const v of holders) { v.sent = v.sent.map(renamed); if (v.sending) v.sending = renamed(v.sending); }
  for (const v of chosen) v.owes = v.owes.map(id => (typeof id === 'string' ? renamed(id) : id));
  for (const v of tagged) v.tag = v.tag.split('.').map((part, n) => (n === 1 ? rank(part / w.tick) * w.tick : part)).join('.');
  for (const [v, k] of dated) v[k] = rank(v[k] / w.tick) * w.tick;
  w.savedAt = rank(w.savedAt); w.clock = rank(w.clock);
  const counts = [...new Set([w.sitting.writes, ...tagged.filter(v => partOf(v.tag, 2) === w.sitting.id).map(v => +partOf(v.tag, 3))])].sort((a, b) => a - b);
  for (const v of tagged) if (partOf(v.tag, 2) === w.sitting.id) v.tag = v.tag.replace(/\d+$/, n => counts.indexOf(+n));
  w.sitting.writes = counts.indexOf(w.sitting.writes);
  return w;
}

function settled(w, act) {
  if (spoiled(w.file)) act(w, ['repair', 0]);
  for (let turn = 0; turn < 200; turn++) {
    const r = w.net.find(z => !z.loose), waiting = on => w.pages.findIndex(p => p.timers[on] && !(on === 'look' && p.trying));
    if (r) { if (r.state === 'sent') act(w, ['land', r.n]); act(w, ['answer', r.n]); continue; }
    const on = ['pause', 'again', 'look'].find(z => waiting(z) >= 0);
    if (!on) return w;
    act(w, [on, waiting(on)]);
  }
  throw new Error('it never settles');
}
const LATE = { first: 'once what was still on its way has landed', never: 'what was still on its way is lost', last: 'what was still on its way lands after that' };
function reopened(w, act, late) {
  w.left.opens = 99;
  const arrive = () => { while (w.net.length) act(w, ['land', w.net[0].n]); };
  w.pages.forEach((p, i) => { if (!p.gone) act(w, ['close', i]); });
  if (late === 'first') arrive();
  if (late === 'never') w.net = [];
  if (spoiled(w.file)) act(w, ['repair', 0]);
  const visit = () => w.pages.forEach((p, i) => { act(w, ['open', i]); settled(w, act); act(w, ['close', i]); });
  visit();
  if (late === 'last' && w.net.length) { arrive(); visit(); }
  return w;
}
function whereabouts(w) {
  const others = w.boxes.flatMap(othersIn).map(v => v.design), wanted = [DESIGN, ...Array.from({ length: w.made }, (_, i) => i + 1)].filter(id => !w.off.includes(id));
  return { gone: wanted.filter(id => ![w.file, ...others].some(d => d?.edits.includes(id))), offered: others.some(d => same(d.edits, w.latest.edits)) };
}

const reached = (shown, inFile) => same(shown.edits, inFile?.edits) && (!shown.sizes || !!inFile.sizes);
const quietly = p => p.open && !p.behind && !p.timers.pause && !(p.s ? p.timers.stuck : false);
const untold = w => {
  for (const p of w.pages) {
    if (p.s && !p.gone && !p.open && !p.behind && !p.timers.stuck) return 'the design hasn’t been read, and the page says nothing';
    if (p.s && p.open && p.behind && !p.s.changed) return 'the page says Not saved with nothing left to save';
    if (!quietly(p)) continue;
    const waits = !p.s && !p.stalled && w.net.some(r => !r.loose && w.pages[r.page] === p);
    if (p.s?.changed || (w.alone && !waits && !w.overtaken && !w.tampered && !same(p.design.edits, w.file.edits))) return 'the file is behind what the page shows, and the page says nothing';
  }
  return null;
};
function comesBack(w, i, again, act) {
  const p = w.pages[i], to = `page ${i + 1} is come back to with nothing unsaved`;
  if (!quietly(p) || p.trying || p.owes.length || p.s.changed || p.s.late || w.net.length || !w.file || spoiled(w.file)) return null;
  const back = again(), offered = z => z.boxes.map(b => othersIn(b).length), before = offered(back);
  const look = () => { act(back, ['back', i]); const asked = () => back.net.find(r => r.kind === 'look')?.n; for (let turn = 0; turn < 2 && !asked() && back.pages[i].timers.look; turn++) act(back, ['look', i]); const n = asked(); if (!n) return null; act(back, ['land', n]); const { body } = back.net.find(r => r.n === n).answer; act(back, ['answer', n]); return body; };
  look();
  if (!same(back.pages[i].design.edits, back.file.edits)) return `${to}, and still shows an older design`;
  if (!same(offered(back), before)) return `${to}, and offers a choice`;
  if (w.server === 'now' && !back.pages[i].s.changed && !look()?.same) return `${to} a second time, and is sent the whole design again`;
  if (!p.due || w.pages.some(z => z !== p && (z.s?.changed || z.timers.again))) return null;
  const later = settled(again(), act);
  return same(later.pages[i].design.edits, later.file.edits) ? null : `${to}, the look at the file comes at a bad moment or gets no answer, and it never looks again`;
}
function broken(w, again, act, probed) {
  const says = untold(w);
  if (says) return { kind: 'untold', says };
  if (w.alarm && !(w.alone && w.overtaken)) return { kind: 'alarm', says: w.alarm };
  if (w.pages.some(p => p.persist && p.timers.pause)) return null;
  const old = probed && w.looks && w.pages.map((p, i) => comesBack(w, i, again, act)).find(Boolean);
  if (old) return { kind: 'old', says: old };
  let id = '';
  if (probed) {
    const shut = again();
    shut.pages.forEach((p, i) => { if (!p.gone) act(shut, ['close', i]); });
    id = JSON.stringify({ ...shut, left: 0, pages: 0 });
    if (probed.has(id)) return null;
    probed.set(id, true);
  }
  if (probed && w.alone && !w.overtaken && w.pages[0].open && !(w.lost && !w.pages[0].s.changed)) {
    const stays = settled(again(), act);
    if (stays.pages[0].behind || !reached(stays.pages[0].design, stays.file)) return { kind: 'lost', says: 'the page stays open with the connection back, and what it shows never reaches the file' };
  }
  if (w.lost) return null;
  for (const late of w.left.late !== false && w.net.some(r => r.kind === 'write' && r.state === 'sent') ? Object.keys(LATE) : ['never']) {
    const after = reopened(again(), act, late), { gone, offered } = whereabouts(after), how = `Roomlab is opened again (${LATE[late]})`;
    if (gone.includes(DESIGN)) return { kind: 'overwritten', says: `${how}: the starter room is written over the design` };
    if (gone.length) return { kind: 'lost', says: `${how}: edit ${gone.join(' and ')} is in neither the file nor the page, and nothing says so` };
    if ((after.alone || (after.dated && !after.crashed && !after.tampered)) && !same(after.file.edits, after.latest.edits) && !offered) return { kind: 'lost', says: `${how}: the file holds ${JSON.stringify(after.file.edits)}, not the latest ${JSON.stringify(after.latest.edits)}, and nothing says so` };
  }
  return null;
}

const EVERYTHING = Object.fromEntries(['edits', 'undos', 'redos', 'takes', 'fails', 'opens', 'switches', 'stays', 'restarts', 'plans', 'backs', 'tries', 'spoils', 'loses', 'touches'].map(k => [k, 9]));
const REQUEST = { land: 'sent', answer: 'landed', fail: 'sent', lost: 'landed', late: 'sent' };
function stepOf(w, words) {
  const [what, page = '1'] = words.split(' '), i = page - 1;
  return REQUEST[what] ? [{ lost: 'fail', late: 'land' }[what] ?? what, w.net.find(z => z.page === i && z.state === REQUEST[what] && !!z.loose === (what === 'late'))?.n] : [what, i];
}

function explore(options, page, only) {
  const plain = page === pageNow, seen = new Set(), probed = new Map(), act = (w, [what, i]) => { DOES[what](w, i, page); return plain ? tidy(w) : w; };
  const begin = () => {
    const w = start(options), { left } = w;
    w.pages.forEach((p, i) => (i < (options.shut ?? 9) ? act(w, ['open', i]) : w.pages[i].gone = true));
    if (options.opened || options.after) settled(w, act);
    if (options.after) { w.left = { ...EVERYTHING }; for (const what of options.after.split(', ')) act(w, stepOf(w, what)); w.left = left; }
    return w;
  };
  const tell = ({ path, wrong }) => { const w = begin(); return [options.after ? `Roomlab is open: ${options.after}` : options.opened ? 'Roomlab is open' : SAYS.open(), ...path.map(step => { const line = said(w, step); act(w, step); return line; }), wrong.says].map((l, n) => `    ${n + 1}. ${l}`).join('\n'); };
  let frontier = [{ id: JSON.stringify(begin()), path: [] }];
  while (frontier.length) {
    const after = [];
    for (const { id: from, path } of frontier) for (const step of steps(JSON.parse(from))) {
      const to = [...path, step], again = () => (plain ? act(JSON.parse(from), step) : to.reduce(act, begin())), w = again(), id = JSON.stringify(w);
      if (seen.has(id)) continue;
      seen.add(id);
      const wrong = broken(w, again, act, plain && probed);
      if (wrong && (!only || only === wrong.kind)) return { states: seen.size, wrong, story: tell({ path: to, wrong }) };
      after.push({ id, path: to });
    }
    frontier = after;
  }
  return { states: seen.size, seen };
}

let failed = false;
const given = flag => process.argv.find(a => a.startsWith(`--${flag}=`))?.slice(flag.length + 3), only = given('only'), [part, parts] = (given('part') ?? '0/1').split('/').map(Number);
let named = 0;
const chosen = name => (only ? name.includes(only) : named++ % parts === part);
const holds = (name, options) => {
  if (!chosen(name)) return;
  const began = performance.now(), found = explore(options, pageNow);
  if (!found.wrong) { console.log(`saving model: holds for ${name}: ${found.states} states, ${((performance.now() - began) / 1000).toFixed(1)} s`); return; }
  failed = true;
  console.error(`saving model: FAILS with ${name}, after ${found.states} states:\n${found.story}`);
};
const mustFail = (name, options, page, kind) => {
  if (!chosen(name)) return;
  const found = explore(options, page, kind);
  if (!found.wrong) { failed = true; console.error(`saving model: ${name} passes, so the model cannot tell a lost edit from a kept one`); return; }
  console.log(`saving model: replays the past bug, ${name} (${found.states} states):\n${found.story}`);
};

function replays(name, { path, ...options }) {
  if (!chosen(name)) return;
  const act = (w, [what, i]) => { DOES[what](w, i, pageNow); return w; }, story = [], w = start({ ...options, left: EVERYTHING });
  w.pages.forEach((p, i) => act(w, ['open', i])); settled(w, act);
  const fails = says => { failed = true; console.error(`saving model: FAILS with ${name}:\n${[...story, says].map((l, n) => `    ${n + 1}. ${l}`).join('\n')}`); };
  for (const words of path.split(', ')) {
    const step = stepOf(w, words);
    if (!steps(w).some(s => same(s, step))) { fails(`“${words}” can’t happen now`); return; }
    story.push(said(w, step)); act(w, step);
    const wrong = untold(w) ?? w.alarm;
    if (wrong) { fails(wrong); return; }
  }
  const kept = z => { const { gone: lost, offered } = whereabouts(z); return !lost.length && (same(z.file.edits, z.latest.edits) || offered); };
  if (!kept(settled(copyOf(w), act))) { fails(`every page stays open and the connection is back: the version changed or chosen last is in neither the file nor any page, and nothing says so`); return; }
  const wrong = broken(w, () => copyOf(w), act);
  if (wrong) { fails(wrong.says); return; }
  console.log(`saving model: replays ${name}, and nothing is lost`);
}

const NEWER = roomWith([DESIGN, 'elsewhere']), quiet = () => new Promise(done => setImmediate(done));
function driven(look) {
  const w = { clock: 0, timers: [], file: { design: START, tag: 'old', edited: 1 }, screen: null, shows: 0, asides: [] }, now = () => ({ ...w.file, ago: Date.now() - w.file.edited });
  w.page = saver({
    wait: (ms, run) => { const t = { at: w.clock + ms, run }; w.timers.push(t); return t; }, cancel: t => { w.timers = w.timers.filter(z => z !== t); },
    busy: () => false, shows: canShow, read: async () => now(), look: () => look(now),
    write: async (design, tag, at) => { if (tag !== w.file.tag) return { did: 'refused', file: now(), asked: Date.now(), at: Date.now() }; w.file = { design, tag: `${w.file.tag}+`, edited: at }; return { did: 'saved', tag: w.file.tag, edited: at }; },
    held: () => [], hold() {}, adopt() {}, aside: v => w.asides.push(v.design), forget() {}, show: d => { w.screen = d; w.shows++; }, tell() {},
  });
  w.passes = async ms => {
    const end = w.clock + ms, due = () => w.timers.filter(t => t.at <= end).sort((a, b) => a.at - b.at)[0];
    await quiet();
    for (let t = due(); t; t = due()) { w.clock = t.at; w.timers = w.timers.filter(z => z !== t); t.run(); await quiet(); }
    w.clock = end;
  };
  w.opens = async () => { w.page({ did: 'again' }); await w.passes(1000); w.file = { design: NEWER, tag: 'new', edited: 2 }; };
  return w;
}
async function editedAsItLoads(turnsAfter) {
  let answer = null, shownBefore = null;
  const w = driven(now => new Promise(done => { answer = () => done(now()); }));
  const edits = () => { shownBefore = w.shows > 1; w.screen = { ...w.screen, edits: [...w.screen.edits, 'mine'] }; w.page({ did: 'edit', by: 'hand', design: w.screen, at: Date.now() + 1 }); };
  await w.opens();
  w.page({ did: 'back' }); await w.passes(200);
  if (!answer) return { shownBefore, right: false };
  if (turnsAfter < 0) edits();
  answer();
  const hop = left => (left ? queueMicrotask(() => hop(left - 1)) : edits());
  if (turnsAfter >= 0) hop(turnsAfter);
  await w.passes(60000);
  const kept = d => d.edits.includes('mine'), both = kept(w.file.design) && w.file.design.edits.includes('elsewhere');
  return { shownBefore, right: kept(w.screen) && kept(w.file.design) && (shownBefore ? both && !w.asides.length : w.asides.length === 1 && same(w.asides[0], NEWER)) };
}
async function comesBackToUnshowable() {
  const w = driven(async now => now()), broken = { ...NEWER, unshowable: 1 };
  await w.opens(); w.file = { design: broken, tag: 'broken', edited: 2 };
  w.page({ did: 'back' }); await w.passes(6000);
  w.page({ did: 'edit', by: 'hand', design: roomWith([DESIGN, 'mine']), at: Date.now() + 1 }); await w.passes(6000);
  return w.file.design === broken && same(w.screen, START) && !w.asides.length;
}
async function backAsItRetries(returns) {
  let down = true;
  const w = driven(async now => { if (down) throw new Error('no answer'); return now(); });
  await w.opens();
  w.page({ did: 'back' }); await w.passes(12000);
  if (returns) w.page({ did: 'back' });
  await w.passes(4500); down = false; await w.passes(60000);
  return same(w.screen, NEWER);
}
function wrongMoment() {
  const A = roomWith([DESIGN, 1]), B = roomWith([DESIGN, 1, 2]), inFile = (design, edited, serverClock) => ({ design, tag: 't', edited, ago: serverClock - edited });
  let s = CLOSED;
  const hear = e => { const { now, todo } = next(s, e, false, canShow); s = now; return todo.find(t => t.do === 'write')?.at; }, edits = (design, at) => { hear({ did: 'edit', by: 'hand', design, at }); return s.at; };
  hear({ did: 'again' }); hear({ did: 'read', file: inFile(START, 5000, 9000), held: [], asked: 1000, at: 1040 });
  if (s.at !== 5000) return 'a design from the file has another moment than the file’s date, by as long as the answer took';
  const first = edits(A, 2000), second = edits(B, 2000), third = edits(A, 500);
  if (first < 9960 || first > 10000) return 'the page’s clock is 8 s behind the server’s, and an edit doesn’t allow for it';
  if (second <= first) return 'two edits in one millisecond have one moment';
  if (third <= second) return 'the clock goes back between two edits, and so do their moments';
  const sent = hear({ did: 'pause' }), again = hear({ did: 'refused', file: inFile(START, 5001, 30000), asked: 3000, at: 3010 });
  if (sent !== third || again !== third) return 'an edit is sent with another moment once the server’s clock is known better';
  hear({ did: 'saved', tag: 'u', edited: third + 1 });
  if (s.at !== third + 1 || edits(B, 0) <= third + 1) return 'the server names a later moment, and the page goes on with its own';
  hear({ did: 'saved', tag: 'v', edited: 900000 });
  if (edits(A, 3020) <= 900000) return 'the file is dated ahead of the clock, and an edit made on it is older than it';
  hear({ did: 'pause' }); edits(B, 3030); hear({ did: 'saved', tag: 'w', edited: 950000 });
  if (edits(A, 3040) <= 950000) return 'a save is answered with a later moment than the edit made meanwhile, and the next edit is older than the file';
  for (const did of ['switch', 'stay']) { const last = s.at; hear({ did, to: { design: B, at: 1 }, at: 3050 }); if (s.at <= last) return `the other version is ${did === 'switch' ? 'switched to' : 'let go of'}, and that is older than the last edit`; }
  return null;
}
function wrongCopies() {
  const NOW = 9000, kept = (edits, at, base, edited, sent = []) => ({ design: roomWith(edits), at, base: markOf(roomWith(base)), edited, sent, own: true, late: false }), edits = v => v?.design.edits.join();
  const first = kept([DESIGN, 1], 200, [DESIGN], 100), second = kept([DESIGN, 1, 2], 300, [DESIGN, 1], 200), elsewhere = kept([DESIGN, 1, 3], 400, [DESIGN, 1], 150), asks = (file, ...held) => { const { mine, aside } = judge({ tag: 't', ago: NOW - file.edited, ...file }, held, NOW); return [edits(mine), ...aside.map(edits)].join(' | '); };
  const start = { design: START, edited: 100 }, one = edits(first), two = edits(second), three = edits(elsewhere), both = { design: second.design, edited: 300 };
  const WANTED = [
    ['a copy made from another kept copy is offered beside it', asks(start, first, second), two],
    ['a copy made from the same design, chosen another time, hides the later choice', asks(start, first, elsewhere), `${three} | ${one}`],
    ['what the file already holds is offered or sent again', asks(both, second), ''],
    ['a later choice of what the file holds is forgotten', asks(both, { ...second, at: 500 }), two],
    ['an older save that may have landed late, from a server that names no moments, isn’t told', asks({ design: first.design, edited: 900 }, { ...kept([DESIGN, 1, 2], 400, [DESIGN, 1, 2]), own: false, late: true, sent: [markOf(first.design)] }), ` | ${two}`],
    ['a copy from before moments is taken for the one the file was made from', asks({ design: second.design, edited: 300 }, { ...kept([DESIGN, 1, 2, 4], 400, [DESIGN, 1, 2]), edited: undefined, sent: [markOf(second.design)] }), `${edits(second)},4 | ${two}`],
  ];
  return WANTED.find(([, got, want]) => got !== want);
}
if (chosen('copies kept in one browser')) {
  const wrong = wrongCopies();
  if (wrong) { failed = true; console.error(`saving model: FAILS with copies kept in one browser:\n    1. ${wrong[0]}: ${wrong[1] || 'nothing'}, not ${wrong[2] || 'nothing'}`); }
  else console.log('saving model: holds for copies kept in one browser');
}
if (chosen('the moment of an edit')) {
  const wrong = wrongMoment();
  if (wrong) { failed = true; console.error(`saving model: FAILS with the moment of an edit:\n    1. ${wrong}`); }
  else console.log('saving model: holds for the moment of an edit: always later than the last, and the same however often it’s sent');
}
if (chosen('an edit made as the newer design loads')) {
  const found = await Promise.all([-1, 0, 1, 2, 3, 4, 5, 6, 7, 8].map(editedAsItLoads)), before = found.filter(f => !f.shownBefore).length, wrong = found.findIndex(f => !f.right);
  if (wrong >= 0 || before < 2 || before === found.length) { failed = true; console.error(`saving model: FAILS with an edit made as the newer design loads:\n    1. ${wrong < 0 ? 'the edit never falls on both sides of the newer design being shown' : `the edit made ${wrong ? `${wrong - 1} turns after` : 'before'} the answer arrives is gone, or the newer design is and nothing says so`}`); }
  else console.log(`saving model: holds for an edit made as the newer design loads: ${before} moments before it is shown, ${found.length - before} after`);
}
if (chosen('a design that can’t be shown, by the real driver')) {
  if (await comesBackToUnshowable()) console.log('saving model: holds for a design that can’t be shown, by the real driver');
  else { failed = true; console.error('saving model: FAILS with a design that can’t be shown, by the real driver:\n    1. the page is come back to, and the design that can’t be shown is shown, offered or written over'); }
}
if (chosen('coming back while a look is being tried again')) {
  const [once, again] = [await backAsItRetries(false), await backAsItRetries(true)];
  if (once || !again) { failed = true; console.error(`saving model: FAILS with coming back while a look is being tried again:\n    1. ${again ? 'the tries never end, so this shows nothing' : 'the page is come back to 12 s into its tries, the connection is back 4 s later, and it never looks again'}`); }
  else console.log('saving model: holds for coming back while a look is being tried again: the tries start over');
}
holds('one page', { left: { edits: 2, undos: EVERY ? 1 : 0, fails: EVERY ? 2 : 1, opens: 1 } });
holds('an edit that is undone', { left: { edits: 1, undos: 1, fails: 1, opens: 1 } });
holds('two devices', { browsers: [0, 1], opened: true, left: { edits: 2, fails: 1, switches: EVERY ? 1 : 0 } });
holds('the other version switched to', { browsers: [0, 1], opened: true, left: { edits: 2, switches: 1 } });
holds('sizes the page adds by itself', { left: { edits: 1, fails: 1, opens: 1, plans: 1 } });
holds('two devices, and sizes a page adds by itself', { browsers: [0, 1], opened: true, strict: true, left: { edits: 2, fails: EVERY ? 1 : 0, plans: 1, late: false } });
holds('a device that was offline, and sizes another adds by itself', { browsers: [0, 1], opened: true, strict: true, left: { edits: 1, fails: 1, plans: 1, late: false } });
holds('a file that isn’t a design', { left: { edits: EVERY ? 2 : 1, spoils: 1, opens: 1 } });
holds('a design that can’t be shown', { unshowable: true, left: { edits: EVERY ? 2 : 1, spoils: 1, opens: 1 } });
holds('a design file that is deleted', { opened: true, left: { edits: 1, loses: 1, fails: 1, plans: 1 } });
holds('two tabs in one browser', { browsers: [0, 0], shut: 1, opened: true, left: { edits: 2, fails: EVERY ? 1 : 0, opens: 1 } });
holds('a server that is started again', { left: { edits: EVERY ? 2 : 1, fails: 1, opens: 1, restarts: 1 } });
const TWO = { browsers: [0, 1] }, TABS = { browsers: [0, 0] }, SEES = 'back 2, look 2, land 2, answer 2', OFFERED = 'edit 2, pause 2, land 2, answer 2, land 2, answer 2', CHOOSES = 'undo 1, pause 1, fail 1, switch 2, land 2, answer 2';
replays('a late answer that isn’t the save of a later redo', { ...TWO, path: `edit 1, pause 1, land 1, ${SEES}, takeOut 2, pause 2, land 2, answer 2, undo 1, redo 1, answer 1` });
replays('an older undo and a newer version with the same content as before', { ...TWO, path: `edit 1, pause 1, land 1, lost 1, undo 1, ${SEES}, edit 2, undo 2, pause 2, land 2, answer 2, again 1` });
replays('a version switched to that has the content another page started from', { ...TWO, path: `edit 1, pause 1, land 1, answer 1, ${OFFERED}, ${CHOOSES}` });
replays('a version switched to that has the content of a save whose answer was lost', { ...TWO, path: `edit 1, pause 1, land 1, lost 1, ${OFFERED}, ${CHOOSES}` });
replays('the same, and the server started again before the older undo arrives', { ...TWO, path: `edit 1, pause 1, land 1, answer 1, ${OFFERED}, ${CHOOSES}, restart` });
replays('the same, and the page with the older undo closed and opened again', { ...TWO, path: `edit 1, pause 1, land 1, answer 1, ${OFFERED}, ${CHOOSES}, close 1, open 1` });
replays('the same after a lost answer, and the page closed and opened again', { ...TWO, path: `edit 1, pause 1, land 1, lost 1, ${OFFERED}, ${CHOOSES}, close 1, open 1` });
const SAVES = 'edit 1, pause 1, land 1, answer 1', UNHEARD = 'edit 1, pause 1, land 1, lost 1', TAKEN_OUT = `${SAVES}, ${SEES}, takeOut 2`;
const BEHIND = `${SAVES}, ${SEES}, ${SAVES}, takeOut 2, pause 2, land 2, answer 2, land 2`;
replays('the other version let go of in a tab that still shows it', { ...TABS, path: `${BEHIND}, answer 2, stay 1` });
replays('the same, before that tab hears that its own save landed', { ...TABS, path: `${SAVES}, ${SEES}, edit 1, pause 1, takeOut 2, pause 2, land 1, land 2, answer 2, stay 1, answer 1` });
replays('a tab opened while another one saves what it undid, with an edit of its own from before', { ...TABS, path: 'edit 2, pause 2, fail 2, close 2, edit 1, undo 1, pause 1, plan 1, open 2, land 2, land 1, pause 1, answer 1, answer 2' });
const HUNG = 'a save left hanging in one tab', HANGS = {
  [`${HUNG}, and the other version switched to in the other`]: { ...TABS, after: 'edit 1, pause 1', left: { edits: 1, fails: 1, switches: 1 } },
  'an undo during a save, and a redo once another device has taken the edit out': { ...TWO, after: 'edit 1, pause 1, land 1', left: { edits: 0, undos: 1, redos: 1, takes: 1, backs: 1 } },
  'an edit taken out in one tab and still to be saved, and undone and redone in the other': { ...TABS, after: TAKEN_OUT, left: { edits: 0, undos: 1, redos: 1, fails: 1 } },
  'an edit taken out on one device and still to be saved, and undone and redone on the other': { ...TWO, after: TAKEN_OUT, left: { edits: 0, undos: 1, redos: 1, fails: 1 } },
  'an old undo still to be saved on one device, and the version with the edit switched to on the other': { ...TWO, after: SAVES, left: { edits: 1, undos: 1, fails: 1, switches: 1 } },
  'the same, and the answer to the first save lost': { ...TWO, turns: true, after: UNHEARD, left: { edits: 1, undos: 1, fails: 1, switches: 1 } },
};
const IN_QUICK = [HUNG, 'an undo during a save', 'an edit taken out on one device'], HUNG_WORLDS = Object.entries(HANGS).filter(([name]) => EVERY || only || IN_QUICK.some(start => name.startsWith(start)));
for (const [name, options] of HUNG_WORLDS) for (const restarts of EVERY ? [0, 1] : [0]) holds(`${name}${restarts ? ', and the server started again' : ''}`, { ...options, turns: options.turns || ((restarts === 1 || !EVERY) && !name.startsWith(HUNG)), left: { ...options.left, restarts, ...(EVERY && !restarts ? {} : { late: false }) } });
const HOUR_OUT = 3600000;
for (const [how, skew] of [['ahead', HOUR_OUT], ['behind', -HOUR_OUT]]) {
  holds(`two devices, one of them with its clock an hour ${how}`, { ...TWO, skew: [skew, 0], opened: true, left: { edits: 2, fails: 1, switches: EVERY ? 1 : 0, late: EVERY } });
  holds(`a page with its clock an hour ${how}`, { skew: [skew], left: { edits: EVERY ? 2 : 1, undos: 1, fails: 1, opens: 1, late: EVERY } });
}
holds('a file written again from outside with the same design', { ...TWO, opened: true, left: { edits: EVERY ? 2 : 1, backs: 1, touches: 1 } });
holds('a file written again from outside with the same design, and one page on its own', { left: { edits: EVERY ? 2 : 1, undos: EVERY ? 1 : 0, backs: 1, opens: 1, touches: 1 } });
const COMING_BACK = { browsers: [0, 1], opened: true };
holds('a page that is come back to', { ...COMING_BACK, left: { edits: 2, backs: 1, tries: 1, late: false } });
holds('a page that is come back to as it opens', { ...COMING_BACK, shut: 1, left: { edits: EVERY ? 2 : 1, backs: 1, fails: 1, opens: 1, late: false } });
holds('a page that is come back to on a bad connection', { ...COMING_BACK, left: { edits: 1, backs: 1, tries: 1, fails: 1, late: EVERY } });
holds('a page that is come back to, and sizes a page adds by itself', { ...COMING_BACK, left: { edits: EVERY ? 2 : 1, backs: 1, tries: 1, plans: 1, late: false } });
holds('one page on its own that is come back to', { left: { edits: EVERY ? 2 : 1, backs: 1, tries: EVERY ? 1 : 0, fails: 1, opens: EVERY ? 0 : 1 } });
holds('a tab that is come back to', { browsers: [0, 0], shut: 1, opened: true, left: { edits: EVERY ? 2 : 1, backs: 1, opens: 1 } });
holds('a tab that is come back to, and sizes the other tab adds by itself', { browsers: [0, 0], opened: true, ...(EVERY ? { shut: 1 } : {}), left: { edits: 1, backs: 1, plans: 1, opens: EVERY ? 1 : 0, late: false } });
holds('a page that is come back to again and again', { ...COMING_BACK, left: { edits: 1, backs: EVERY ? 3 : 2, tries: 1, late: false } });
holds('a page that is come back to with a press of Undo', { ...COMING_BACK, left: { edits: 2, undos: 1, backs: 1, tries: EVERY ? 1 : 0, late: false } });
holds('a page that is come back to, and the other version switched to', { ...COMING_BACK, left: { edits: 2, switches: 1, backs: 1, late: false } });
holds('the other version let go of', { browsers: [0, 1], opened: true, left: { edits: 2, stays: 1, fails: 1, late: EVERY } });
holds('the other version let go of in one of two tabs', { ...TABS, after: `${SAVES}, ${SEES}`, turns: !EVERY, left: { edits: 1, takes: 1, stays: 1, fails: EVERY ? 1 : 0, late: EVERY } });
holds('a page that is come back to once the server has started again', { ...COMING_BACK, left: { edits: EVERY ? 2 : 1, backs: 1, restarts: 1 } });
holds('a page that is come back to when the file isn’t a design', { ...COMING_BACK, left: { edits: 1, backs: 1, spoils: 1 } });
holds('a page that is come back to when the file holds a design that can’t be shown', { ...COMING_BACK, unshowable: true, left: { edits: 1, backs: 1, spoils: 1 } });
holds('a page that is come back to when the file is deleted', { ...COMING_BACK, left: { edits: 1, backs: 1, loses: 1 } });
holds('a page that is come back to, taking turns with the server from before', { ...COMING_BACK, server: 'before', turns: true, left: { edits: EVERY ? 2 : 1, backs: 1, tries: 1, plans: EVERY ? 0 : 1, late: false } });
holds('one page on its own that is come back to, with the server from before', { server: 'before', opened: true, left: { edits: 2, backs: 1, fails: 1 } });
const seenBy = server => new Set([...explore({ server, left: { edits: 2, fails: 2, opens: 1 } }, pageBefore(saverBefore), 'nothing').seen].map(id => { const { file: held, boxes, pages, net, latest } = JSON.parse(id); return JSON.stringify([held, boxes, pages, net.map(r => [r.page, r.kind, r.design, r.state, r.loose, r.answer?.status, r.answer?.body.design]), latest]); }));
if (chosen('a page from before this fix')) {
  const [was, is] = ['before', 'now'].map(seenBy), differs = was.size !== is.size || [...was].some(id => !is.has(id));
  if (differs) { failed = true; console.error('saving model: FAILS: a page from before this fix finds the new server different from the old one'); }
  else console.log(`saving model: a page from before this fix goes through the same ${is.size} states with either server`);
}
holds('this page with the server from before', { server: 'before', left: { edits: 2, undos: EVERY ? 1 : 0, fails: EVERY ? 2 : 1, opens: 1 } });
holds('this page with the server from before, hours between edits', { server: 'before', tick: LONG_AGO, left: { edits: EVERY ? 2 : 1, fails: 2, opens: 1 } });
holds('sizes this page adds by itself, with the server from before', { server: 'before', left: { edits: 1, fails: EVERY ? 1 : 0, opens: 1, plans: 1 } });
holds('a file that isn’t a design, taking turns with the server from before', { server: 'before', turns: true, left: { edits: EVERY ? 2 : 1, spoils: 1, opens: 1 } });
holds('two devices taking turns with the server from before, and sizes a page adds by itself', { server: 'before', browsers: [0, 1], turns: true, opened: true, left: { edits: EVERY ? 2 : 1, plans: 1, late: false } });
holds('two devices taking turns with the server from before', { server: 'before', browsers: [0, 1], turns: true, opened: true, left: { edits: 2, fails: 1, late: false } });
holds('the server from before, then this one', { server: 'before', left: { edits: EVERY ? 2 : 1, fails: 1, opens: 1, restarts: 1 } });

holds('this page with the server that dates a save by itself', { server: 'earlier', tick: 2, left: { edits: EVERY ? 2 : 1, undos: 1, fails: 1, opens: 1 } });
holds('two devices with the server that dates a save by itself', { ...TWO, server: 'earlier', tick: 2, opened: true, left: { edits: 2, fails: 1, late: EVERY } });
holds('the server that dates a save by itself, then this one', { server: 'earlier', tick: 2, left: { edits: EVERY ? 2 : 1, fails: 1, opens: 1, restarts: 1 } });
holds('two devices, and the server that dates a save by itself, then this one', { ...TWO, server: 'earlier', tick: 2, opened: true, left: { edits: EVERY ? 2 : 1, fails: 1, restarts: 1, late: false } });

for (const kind of ['overwritten', 'lost', 'untold']) mustFail(`the page before this fix, ${kind}`, { server: 'before', opened: kind !== 'overwritten', left: { edits: 2, fails: 2, opens: 1 } }, pageBefore(saverBefore), kind);
mustFail('the page before the audit’s E1 fix', { server: 'before', opened: true, left: { edits: 2, fails: 1, late: false } }, pageBefore(saverBeforeE1Fix), 'untold');
process.exit(failed ? 1 : 0);
