import { createServer } from 'vite';

const STEPS = process.argv.includes('--quick') ? 4 : 9, TURNS = [0, 90], SLOW_MS = 120, MOST_SHOWN = 5;
const vite = await createServer({ server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
await vite.ssrLoadModule('/src/store.ts');
const [{ HOME }, { runChecks, toFix }, { fixFor }] = await Promise.all(['/src/home.ts', '/src/model/checks.ts', '/src/model/fix.ts'].map(f => vite.ssrLoadModule(f)));
const design = HOME.seed(), room = design.room, broken = [], times = [];
let tried = 0, misfits = 0, mended = 0;
const at = objects => new Map(objects.map(o => [o.id, o]));

function look(sc, moved) {
  const before = toFix(runChecks(room, sc)), had = new Set(before.map(c => c.id));
  for (const c of before) {
    misfits++;
    const began = performance.now(), fix = fixFor(c, room, sc), why = what => broken.push(`${what}: “${c.title}” with ${moved}, offered “${fix?.label}”`);
    times.push(performance.now() - began);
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
await vite.close();
times.sort((a, b) => a - b);
const slowest = times[Math.floor(times.length * 0.99)];
if (slowest > SLOW_MS) broken.push(`working one out took ${slowest.toFixed(0)} ms for one in a hundred, over ${SLOW_MS}`);
if (broken.length) { console.error(`fix model: ${broken.length} broken\n${[...new Set(broken)].slice(0, MOST_SHOWN).map(b => `  ${b}`).join('\n')}`); process.exit(1); }
console.log(`fix model: ${tried.toLocaleString('en-US')} rooms with a piece out of place, ${misfits.toLocaleString('en-US')} misfits. A fix was offered for ${mended.toLocaleString('en-US')}, and each one mends it, breaks nothing else and takes what stands on a piece along. One in a hundred takes over ${slowest.toFixed(1)} ms to work out.`);
