import { START, TRAYS, SIDES, POPS, atHome, command, isPop, isSide, isTray, pickable, step, tries } from '../../src/shell.ts';

const OPENS = [...TRAYS, ...SIDES, ...POPS, 'sheet', 'render'];
const ACTS = [
  ...OPENS.map(what => ({ do: 'open', what })),
  { do: 'close' }, { do: 'escape' }, { do: 'bare' }, { do: 'pick' }, { do: 'letGo' },
  ...['orbit', 'plan', 'walk'].map(to => ({ do: 'view', to })),
  ...[true, false].flatMap(on => [{ do: 'deep', on }, { do: 'compare', on }]),
];
const KEYS = ['escape', 'k', 'z', 'y', 'b', 'd', 'a', '?', '1', '2', '3', 'm', 'delete', 'backspace', 'r', '[', ']', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'w', 'Enter', 'Tab', ' '];
const MODS = [0, 1, 2, 3, 4, 5, 6, 7].map(n => ({ mod: !!(n & 1), shift: !!(n & 2), alt: !!(n & 4) }));
const ESCAPES = 4;

const name = s => JSON.stringify(s);
const RULES = [
  ['only a thing that is picked can be swapped or opened in full', s => !['try', 'details'].includes(s.open) || s.picked],
  ['paint and light never open over the plan, where no wall shows', s => !['paint', 'light'].includes(s.open) || s.view !== 'plan'],
  ['the room’s sizes and scan open only on the plan', s => !['sizes', 'scan'].includes(s.open) || s.view === 'plan'],
  ['nothing stays picked while comparing, painting, lighting or with the controls away', s => !s.picked || (pickable(s) && !s.bare)],
  ['a second level is only ever inside something open', s => !s.deep || ['furnish', 'try', 'paint', 'light', 'list'].includes(s.open)],
  ['nothing is open with the controls away', s => !s.bare || (!s.open && !s.compare)],
  ['a tray or a side panel ends comparing', s => !s.compare || !s.open || isPop(s.open)],
  ['what is open is one tray, one side panel, one pop-over or one full screen', s => !s.open || [isTray(s.open), isSide(s.open), isPop(s.open), ['sheet', 'render'].includes(s.open)].filter(Boolean).length === 1],
];

function pressesHome(state, press = at => step(at, { do: 'escape' }), home = atHome) {
  let at = state, presses = 0;
  while (!home(at) && presses <= ESCAPES) { at = press(at); presses++; }
  return presses;
}
if (pressesHome(ESCAPES + 1, left => left - 1, left => left === 0) <= ESCAPES || pressesHome(ESCAPES, left => left - 1, left => left === 0) > ESCAPES) throw new Error(`the count can’t tell ${ESCAPES} presses of Esc from ${ESCAPES + 1}`);

const seen = new Map([[name(START), { state: START, path: [] }]]);
const broken = [];
const say = (rule, at, path) => { if (broken.length < 10) broken.push(`${rule}\n    in ${name(at)}\n    after ${path.map(a => a.what || a.to || a.do).join(' → ') || 'opening the app'}`); };
let moves = 0, keys = 0, most = 0;
for (const { state, path } of seen.values()) {
  for (const [rule, holds] of RULES) if (!holds(state)) say(rule, state, path);
  for (const act of ACTS) {
    moves++;
    const next = step(state, act), id = name(next);
    if (!seen.has(id)) seen.set(id, { state: next, path: [...path, act] });
    if (tries(state) && !tries(next) && !['open', 'close', 'escape', 'view', 'letGo', 'compare', 'bare'].includes(act.do)) say('a try-out ends only when its tray closes', next, [...path, act]);
  }
  if (!atHome(state) && name(step(state, { do: 'escape' })) === name(state)) say('Esc does nothing here', state, path);
  const presses = pressesHome(state);
  if (presses > ESCAPES) say(`Esc ${ESCAPES} times does not get back to the room`, state, path);
  most = Math.max(most, presses);
  if (name(step(START, { do: 'escape' })) !== name(START)) say('Esc in the room changes something', START, []);
  for (const key of KEYS) for (const mods of MODS) {
    keys += 2;
    const typed = command({ key, ...mods, typing: true }, state), findKey = mods.mod && key === 'k';
    if (typed && key !== 'escape' && !findKey) say(`typing “${key}” in a box sets off a shortcut`, state, path);
    const did = command({ key, ...mods }, state);
    if (did && ('turn' in did || 'nudge' in did || ['remove', 'duplicate'].includes(did.edit)) && !state.picked) say(`“${key}” changes a thing with nothing picked`, state, path);
    if (did && 'act' in did) { const next = step(state, did.act); if (!seen.has(name(next))) seen.set(name(next), { state: next, path: [...path, did.act] }); }
  }
}
if (broken.length) { console.error(`shell model: ${broken.length} broken\n  ${broken.join('\n  ')}`); process.exit(1); }
console.log(`shell model: ${seen.size} states reached by ${moves} moves and ${keys} key presses: one thing open at most, ${most} presses of Esc or fewer to the room, typing never sets off a shortcut`);
