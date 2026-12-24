import { saver, SAVE_DELAY_MS } from '../../src/save.ts';

const EDITS = 3;

const savedBeforeE1Fix = to => {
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

const flush = () => new Promise(resolve => setImmediate(resolve));

async function replay(makeSaver, path) {
  const w = { file: '"edit 0"', latest: '"edit 0"', unsaved: false, timer: null, requests: [], edits: 0 };
  const save = makeSaver({
    wait: (ms, run) => (w.timer = { run, json: w.latest }),
    cancel: timer => { if (timer && w.timer === timer) w.timer = null; },
    keepInBrowser: () => {},
    put: json => new Promise(resolve => w.requests.push({ json, state: 'sent', resolve })),
    unsaved: () => w.unsaved,
    setUnsaved: on => { w.unsaved = on; },
    warnNotSaved: () => {},
  });
  for (const step of path) {
    const [kind, i] = step;
    if (kind === 'edit') { w.edits++; w.latest = JSON.stringify(`edit ${w.edits}`); save(`edit ${w.edits}`); }
    if (kind === 'fire') { const t = w.timer; w.timer = null; t.run(); }
    if (kind === 'land') { w.file = w.requests[i].json; w.requests[i].state = 'landed'; }
    if (kind === 'answer') { w.requests[i].state = 'done'; w.requests[i].resolve({ ok: true, status: 200 }); }
    if (kind === 'fail') { w.requests[i].state = 'done'; w.requests[i].resolve({ ok: false, status: 500 }); }
    await flush();
  }
  return w;
}

function steps(w) {
  const out = [];
  if (w.edits < EDITS) out.push(['edit']);
  if (w.timer) out.push(['fire']);
  w.requests.forEach((r, i) => {
    if (r.state === 'sent') out.push(['land', i], ['fail', i]);
    if (r.state === 'landed') out.push(['answer', i]);
  });
  return out;
}

const settled = w => !w.timer && w.requests.every(r => r.state === 'done');
const holds = w => w.file === w.latest || w.unsaved;
const key = w => JSON.stringify([w.file, w.latest, w.unsaved, w.timer && w.timer.json, w.requests.map(r => [r.json, r.state]), w.edits]);

async function check(makeSaver) {
  const seen = new Set();
  let frontier = [[]], states = 0;
  while (frontier.length) {
    const next = [];
    for (const path of frontier) {
      const w = await replay(makeSaver, path);
      const k = key(w);
      if (seen.has(k)) continue;
      seen.add(k); states++;
      if (settled(w) && !holds(w)) return { states, counterexample: { path, w } };
      for (const s of steps(w)) next.push([...path, s]);
    }
    frontier = next;
  }
  return { states };
}

function tell(path, w) {
  const name = i => `the save sent ${['first', 'second', 'third', 'fourth'][i] || `${i + 1}th`}`;
  let edits = 0, sent = 0;
  const lines = path.map(([kind, i]) => {
    if (kind === 'edit') return `edit ${++edits} is made`;
    if (kind === 'fire') return `${SAVE_DELAY_MS} ms pass and ${name(sent++)} goes out (put)`;
    if (kind === 'land') return `${name(i)} reaches the server and is written`;
    if (kind === 'answer') return `the server answers ${name(i)}: saved`;
    return `${name(i)} fails before it is written`;
  });
  return lines.map((l, n) => `    ${n + 1}. ${l}`).join('\n') + `\n    Now the file holds ${w.file}, the latest is ${w.latest}, and the top bar ${w.unsaved ? 'says Not saved' : 'says nothing'}.`;
}

const PROPERTY = 'once saving settles, the design file holds the latest edit or the top bar says Not saved';
let failed = false;

const gate = await check(saver);
if (gate.counterexample) {
  failed = true;
  console.error(`saving model: FAILS (${PROPERTY}):\n${tell(gate.counterexample.path, gate.counterexample.w)}`);
} else console.log(`saving model: holds for every order of up to ${EDITS} edits, saves, answers and failures (${gate.states} states): ${PROPERTY}`);

const past = await check(savedBeforeE1Fix);
if (!past.counterexample) {
  failed = true;
  console.error('saving model: the save loop Roomlab used to have passes, so the model cannot tell a lost save from a kept one');
} else console.log(`saving model: replays the past bug, the save loop Roomlab used to have fails after ${past.states} states:\n${tell(past.counterexample.path, past.counterexample.w)}`);

process.exit(failed ? 1 : 0);
