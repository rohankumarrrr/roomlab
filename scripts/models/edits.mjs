import { fromTheApp } from './app.mjs';

const [{ useStore, activeOf }, { HOME }, { ceilingH, wallFrame }, { fixFor }, { checksOf, toFix }] = await fromTheApp('/src/store.ts', '/src/home.ts', '/src/model/geom.ts', '/src/model/fix.ts', '/src/model/checks.ts');
const broken = [], s = () => useStore.getState(), scene = () => activeOf(s().design), named = id => scene().objects.find(o => o.id === id), near = (a, b) => Math.abs(a - b) < 1e-6;
let held = 0;
const expect = (what, pass, saw = '') => { if (pass) held++; else broken.push(saw === '' ? what : `${what}: ${saw}`); };
const fresh = () => { s().act({ do: 'escape' }); useStore.setState({ design: HOME.seed(), past: [], future: [], selection: [], trial: null, open: null, deep: false }); };
const moveOther = id => { const other = scene().objects.find(o => !o.wall && !o.on && o.id !== id && o.kind !== 'rug'); s().select([other.id]); s().rotateSelected(90); return { id: other.id, rot: named(other.id).rot }; };

function onTrial(act) {
  fresh();
  const bed = scene().objects.find(o => o.kind === 'bed');
  s().select([bed.id]); s().act({ do: 'open', what: 'try' });
  s().patchObj(bed.id, { w: bed.w + 5 });
  act(); s().act({ do: 'escape' });
  return bed;
}
{
  const bed = onTrial(() => s().removeSelected());
  expect('Delete while trying others removes the piece', !named(bed.id));
  expect('and is one step to undo', s().past.length === 1, s().past.length);
  s().undo();
  expect('which brings back the piece from before, not the one on trial', named(bed.id)?.w === bed.w, named(bed.id)?.w);
}
{
  let made = [];
  const bed = onTrial(() => { s().duplicateSelected(); made = [...s().selection]; expect('⌘D while trying others closes the tray', !s().open && !s().trial, s().open); });
  expect('and picks a copy that is in the room', made.length === 1 && made[0] !== bed.id && named(made[0])?.w === bed.w, JSON.stringify(made));
}

const WIDTHS = [4, 22.375, 40, 66, 90, 120, 132], ALONG = 12;
let copies = 0;
fresh();
for (const wall of ['left', 'right', 'window', 'door']) for (const w of WIDTHS) for (let i = 0; i <= ALONG; i++) {
  const { len } = wallFrame(s().design.room, wall), v = ceilingH(s().design.room) / 2;
  if (w > len) continue;
  const u = w / 2 + (len - w) * i / ALONG;
  useStore.setState({ past: [], future: [] });
  const id = s().addObject({ kind: 'art', name: 'Poster', w, d: 1, h: 10, x: 0, z: 0, rot: 0, props: {}, wall, u, v });
  s().duplicateSelected();
  const [made] = s().selection, copy = named(made), from = copy.u - w / 2, to = copy.u + w / 2, where = `${w} wide at ${u.toFixed(1)} on the ${wall} wall (${len}) → ${copy.u.toFixed(1)}`;
  copies++;
  expect('a copy stays on its wall', made !== id && from > -1e-6 && to < len + 1e-6, where);
  if (u + w * 1.5 + 2 <= len) expect('a copy goes to the right when there is room', near(copy.u, u + w + 2), where);
  else if (u - w * 1.5 - 2 >= 0) expect('and to the left when there is room only there', near(copy.u, u - w - 2), where);
  s().undo(); s().undo();
}

function fixedInFit() {
  fresh();
  const bed = scene().objects.find(o => o.kind === 'bed'), desk = scene().objects.find(o => o.kind === 'standingDesk');
  s().patchObj(bed.id, { x: desk.x + 30, z: desk.z });
  s().act({ do: 'open', what: 'fit' });
  const { room } = s().design, placed = new Map(scene().objects.map(o => [o.id, o]));
  for (const c of toFix(checksOf(room, scene()))) {
    const fix = fixFor(c, room, scene());
    if (!fix) continue;
    const undo = s().mend(fix), moved = scene().objects.filter(o => o !== placed.get(o.id)).map(o => o.id);
    return { undo, moved, back: () => moved.every(id => { const now = named(id), was = placed.get(id); return now.x === was.x && now.z === was.z && now.v === was.v; }) };
  }
}
for (const [when, between] of [['at once', () => null], ['after another edit', id => moveOther(id)], ['with Paint just opened', () => { s().act({ do: 'open', what: 'paint' }); return null; }], ['after another edit, while painting', id => { const other = moveOther(id); s().act({ do: 'open', what: 'paint' }); return other; }]]) {
  const fixed = fixedInFit();
  expect('Fit offers a fix, and it moves something', !!fixed?.moved.length);
  if (!fixed) continue;
  const other = between(fixed.moved[0]), steps = s().past.length;
  fixed.undo(); s().act({ do: 'close' });
  expect(`a fix’s own Undo puts back what it moved, ${when}`, fixed.back());
  if (!other) { expect(`and is that step undone, ${when}`, s().past.length === steps - 1, `${steps} → ${s().past.length}`); continue; }
  expect(`and keeps the other edit, ${when}`, named(other.id).rot === other.rot);
  expect(`as a step of its own, ${when}`, s().past.length === steps + 1, `${steps} → ${s().past.length}`);
}
{
  const fixed = fixedInFit(), [gone] = fixed.moved;
  s().select([gone]); s().removeSelected(); fixed.undo();
  expect('a fix’s own Undo leaves a piece removed since gone', !named(gone));
}
{
  fresh();
  const spec = { kind: 'bed', w: 50, d: 70, h: 20, props: {}, dims: 'yours' }, id = () => s().design.drafts.edits?.map(z => z.title).join() || '';
  for (const title of ['One', 'Two', 'Three']) s().addDraft('edits', { title, price: null, store: '', url: '', image: '' }, spec);
  const two = s().design.drafts.edits[1].id;
  s().editScene(x => { x.choices.edits = two; });
  const undo = s().removeDraft('edits', two), other = moveOther();
  expect('an option is taken off the list', id() === 'One,Three' && !s().design.specs[two] && !scene().choices.edits, id());
  undo();
  expect('its own Undo brings it back where it was, with its size and its place in the layout, after another edit', id() === 'One,Two,Three' && s().design.specs[two]?.w === 50 && scene().choices.edits === two, id());
  expect('and keeps that edit', named(other.id).rot === other.rot);
}

for (const line of broken.slice(0, 12)) console.log(`FAIL ${line}`);
console.log(`edits model: ${copies} copies hung, ${held + broken.length} things looked at, ${broken.length} not held`);
process.exit(broken.length ? 1 : 0);
