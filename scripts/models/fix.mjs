import { fromTheApp } from './app.mjs';

const STEPS = process.argv.includes('--quick') ? 4 : 9, TURNS = [0, 90], MOST_SHOWN = 5, MOST_WHOLE_RUNS = 5, MOST_FOR_ONE_IN_A_HUNDRED = 25;
const [{ HOME }, { checksOf, runChecks, toFix }, { fixFor }] = await fromTheApp('/src/home.ts', '/src/model/checks.ts', '/src/model/fix.ts');
const design = HOME.seed(), room = design.room, broken = [], costs = [];
let tried = 0, misfits = 0, mended = 0, reads = 0, readBySearches = 0, readByWholeRuns = 0;
const watched = { ...room, get width() { reads++; return room.width; } }, readsOf = work => { const from = reads; work(); return reads - from; };
const at = objects => new Map(objects.map(o => [o.id, o]));

function look(sc, moved) {
  const before = toFix(runChecks(room, sc)), had = new Set(before.map(c => c.id)), wholeRun = before.length ? readsOf(() => runChecks(watched, sc)) : 0;
  for (const c of before) {
    misfits++;
    let fix;
    const read = readsOf(() => { fix = fixFor(c, watched, sc); });
    readBySearches += read;
    readByWholeRuns += wholeRun;
    costs.push(read / wholeRun);
    const why = what => broken.push(`${what}: “${c.title}” with ${moved}, offered “${fix?.label}”`);
    if (!fix) continue;
    mended++;
    const objects = sc.objects.map(o => ({ ...o })), was = at(sc.objects);
    fix.run(objects);
    const after = toFix(runChecks(room, { ...sc, objects })), now = at(objects);
    if (after.some(x => x.id === c.id)) why('it doesn’t mend it');
    if (after.some(x => !had.has(x.id))) why('it breaks something else');
    if (!objects.some(o => { const z = was.get(o.id); return o.x !== z.x || o.z !== z.z || o.v !== z.v; })) why('it moves nothing');
    for (const o of objects) if (o.on) { const z = was.get(o.id), under = now.get(o.on), before = was.get(o.on); if (Math.abs((o.x - z.x) - (under.x - before.x)) > 1e-6 || Math.abs((o.z - z.z) - (under.z - before.z)) > 1e-6) why('it leaves something behind on the floor'); }
  }
}
for (const sc of design.scenarios) for (const o of sc.objects.filter(x => !x.wall && !x.on)) {
  const stood = sc.objects.filter(x => x.on === o.id);
  for (const turn of TURNS) for (let i = 0; i < STEPS; i++) for (let j = 0; j < STEPS; j++) {
    const x = (room.width * (i + 0.5)) / STEPS, z = (room.depth * (j + 0.5)) / STEPS;
    tried++;
    look({ ...sc, objects: sc.objects.map(p => (p.id === o.id ? { ...p, x, z, rot: (o.rot + turn) % 360 } : stood.includes(p) ? { ...p, x: p.x + x - o.x, z: p.z + z - o.z } : p)) }, `${o.name} at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
}
const [sc] = design.scenarios, narrower = { ...room, width: room.width - 24 }, emptied = { ...sc, objects: [] }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
checksOf(watched, sc);
if (readsOf(() => checksOf(watched, sc))) broken.push('asking again about the same room and layout works the checks out again, so each part of the window that shows them pays for its own');
for (const [r, s, what] of [[room, sc, 'the layout'], [narrower, sc, 'a narrower room'], [narrower, emptied, 'an emptied layout'], [room, sc, 'the first room again']]) if (!same(checksOf(r, s), runChecks(r, s))) broken.push(`the shared checks are out of date for ${what}`);
costs.sort((a, b) => a - b);
const wholeRuns = readBySearches / readByWholeRuns, hardest = costs[Math.floor(costs.length * 0.99)], advice = 'In src/model/fix.ts, keep what was wrong before from checksOf, and ask of each try only its own check first and the walkways last';
if (wholeRuns > MOST_WHOLE_RUNS) broken.push(`working one out looks at the room as much as ${wholeRuns.toFixed(1)} whole runs of the checks do, over ${MOST_WHOLE_RUNS}. ${advice}`);
if (hardest > MOST_FOR_ONE_IN_A_HUNDRED) broken.push(`one in a hundred looks at the room as much as ${hardest.toFixed(1)} whole runs of the checks do, over ${MOST_FOR_ONE_IN_A_HUNDRED}. ${advice}`);
if (broken.length) { console.error(`fix model: ${broken.length} broken\n${[...new Set(broken)].slice(0, MOST_SHOWN).map(b => `  ${b}`).join('\n')}`); process.exit(1); }
console.log(`fix model: ${tried.toLocaleString('en-US')} rooms with a piece out of place, ${misfits.toLocaleString('en-US')} misfits. A fix was offered for ${mended.toLocaleString('en-US')}, and each one mends it, breaks nothing else and takes what stands on a piece along. Working one out looks at the room as much as ${wholeRuns.toFixed(1)} whole runs of the checks on average, and over ${hardest.toFixed(1)} for one in a hundred.`);
