import { createHash } from 'node:crypto';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { LEAST, LEAST_BAR, LEAST_POP, WIDE, anchor, place, roomBox, spread, untangle } from '../../src/place.ts';
import { START, SIDES, TRAYS, POPS, looking, step } from '../../src/shell.ts';

const WIDEST = 2560, TALLEST = 1440;
const EVERY = !process.argv.includes('--quick');
const inRange = (w, h) => (w >= LEAST.w && h >= LEAST.h) || (w >= LEAST.flatW && h >= LEAST.flatH);

const ACTS = [...[...TRAYS, ...SIDES, ...POPS, 'render', 'sheet'].map(what => ({ do: 'open', what })), ...['orbit', 'plan', 'walk'].map(to => ({ do: 'view', to })), { do: 'pick' }, { do: 'bare' }, { do: 'compare', on: true }, { do: 'deep', on: true }, { do: 'escape' }];
function shells() {
  const seen = new Map([[JSON.stringify(START), START]]);
  for (const s of seen.values()) for (const a of ACTS) { const n = step(s, a), id = JSON.stringify(n); if (!seen.has(id)) seen.set(id, n); }
  const looks = new Map();
  for (const s of seen.values()) looks.set(JSON.stringify([s.view, s.open, s.deep, s.picked, s.compare, s.bare]), s);
  return [...looks.values()];
}
const ALL = shells();
const WORDS = [{ name: 20, fit: 24, cost: 20, of: 0 }, { name: 420, fit: 66, cost: 62, of: 68 }];
const ASKED = [{ note: false, stays: false, two: false, unsaved: false, photo: false, photos: false, brief: false }, { note: true, stays: false, two: false, unsaved: true, photo: true, photos: true, brief: false }, { note: true, stays: true, two: false, unsaved: false, photo: false, photos: true, brief: false }, { note: true, stays: false, two: false, unsaved: true, photo: true, photos: true, brief: true }, { note: true, stays: true, two: true, unsaved: true, photo: true, photos: true, brief: true }];
const NOTCH = [{ top: 0, bottom: 0 }, { top: 47, bottom: 34 }];
const LEAST_W = { layouts: 104, lens: 200, status: 70, history: 82, share: 44, undo: 44, more: 44, dock: 300, corner: 120, walk: 300, render: 300, plan: 44, picked: 300, tray: 300, side: 300, pop: 300, note: 180, photo: 60, back: 44 };
const LEAST_H = { pop: LEAST_POP, tray: 104, side: 104 };
const BAR = { w: 420, h: 44 };
const WIDTHS_A_JOB = 24;

const from = (a, b, by = 1) => Array.from({ length: Math.floor((b - a) / by) + 1 }, (_, i) => a + i * by);
const near = (...v) => v.flatMap(x => [x - 1, x, x + 1]);
const SAMPLE_W = [...new Set([...from(LEAST.w, WIDEST, 37), ...near(LEAST.flatW, WIDE, 900, 1104, 1216, 1280), LEAST.w, WIDEST])];
const SAMPLE_H = [...new Set([...from(LEAST.flatH, TALLEST, 29), ...near(LEAST.h, 560), LEAST.flatH, TALLEST])];

function alike(states) {
  const groups = new Map();
  for (const s of states) {
    const hash = createHash('sha1');
    for (const w of SAMPLE_W.filter((_, i) => i % 3 === 0)) for (const h of SAMPLE_H.filter((_, i) => i % 3 === 0)) if (inRange(w, h)) for (const ask of ASKED) hash.update(JSON.stringify(place({ w, h, top: 0, bottom: 0 }, s, WORDS[1], ask)));
    const id = hash.digest('hex');
    if (!groups.has(id)) groups.set(id, s);
  }
  return [...groups.values()];
}

function wrong(w, h, s, words, ask, notch) {
  const { parts, clear, frame, size } = place({ w, h, top: notch.top, bottom: notch.bottom }, s, words, ask), names = [], rects = [];
  for (const name in parts) {
    const a = parts[name];
    if (!(a.x >= -1e-6 && a.y >= notch.top - 1e-6 && a.x + a.w <= w + 1e-6 && a.y + a.h <= h - notch.bottom + 1e-6)) return `${name} leaves the window`;
    if (a.w < LEAST_W[name] - 1e-6) return `${name} is only ${a.w.toFixed(1)} wide`;
    if (a.h < (LEAST_H[name] || 44) - 1e-6) return `${name} is only ${a.h.toFixed(1)} high`;
    for (let j = 0; j < rects.length; j++) { const b = rects[j]; if (a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h - 1e-6 && b.y < a.y + a.h - 1e-6) return `${name} and ${names[j]} overlap`; }
    names.push(name); rects.push(a);
  }
  if (clear.w < 250 || clear.h < 56) return `the room has only ${clear.w.toFixed(0)} × ${clear.h.toFixed(0)} left`;
  if (!(frame.s >= 0.2 && frame.s <= 1)) return `the room is drawn at ${frame.s}`;
  if (s.view !== 'walk' && s.open !== 'sheet' && !s.bare && frame.s > 0.2) {
    const box = roomBox(w, h, s.view), cx = w / 2 + frame.x, cy = h / 2 + frame.y - 0.009 * h * frame.s, half = { w: (box.w * frame.s) / 2, h: (box.h * frame.s) / 2 };
    if (cx - half.w < clear.x - 0.5 || cx + half.w > clear.x + clear.w + 0.5 || cy - half.h < clear.y - 0.5 || cy + half.h > clear.y + clear.h + 0.5) return 'the room runs under the controls';
  }
  if (size === 'wide' && !s.bare && clear.w - 16 < LEAST_BAR) return `the bar on a picked thing has only ${(clear.w - 16).toFixed(0)} of the ${LEAST_BAR} it needs`;
  if (size === 'wide' && !s.bare) for (const [x, y] of [[-900, -900], [w / 2, h / 2], [w + 900, h + 900]]) {
    const at = anchor({ x, y, w: 120, h: 90 }, { w: Math.min(BAR.w, clear.w - 16), h: BAR.h }, clear);
    if (at.x < clear.x - 1e-6 || at.x + Math.min(BAR.w, clear.w - 16) > clear.x + clear.w + 1e-6 || at.y < clear.y - 1e-6 || at.y + BAR.h > clear.y + clear.h + 1e-6) return 'the bar on a picked thing leaves the clear part of the room';
  }
  return null;
}

function run(widths, heights, states) {
  let sizes = 0, cases = 0;
  const broken = [];
  for (const w of widths) for (const h of heights) {
    if (!inRange(w, h)) continue;
    sizes++;
    const notches = w < WIDE ? NOTCH : NOTCH.slice(0, 1);
    for (const s of states) for (const words of WORDS) for (const ask of ASKED) for (const notch of notches) {
      if ((ask.stays && !looking(s)) || (ask.brief && !(s.deep && s.open === 'furnish'))) continue;
      if (notch.top && h - notch.top - notch.bottom < (w >= LEAST.flatW ? LEAST.flatH : LEAST.h)) continue;
      cases++;
      const why = wrong(w, h, s, words, ask, notch);
      if (why) { broken.push({ why, w, h, s, ask, notch }); if (broken.length > 40) return { sizes, cases, broken }; }
    }
  }
  return { sizes, cases, broken };
}

const LAMP = 48, MOST_LAMPS = 9, CROWDS = 60000, MOST_TAGS = 7, TAG_GAP = 4;
function crowds() {
  let seed = 7;
  const dice = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return (seed / 2147483648) * n; };
  for (let i = 0; i < CROWDS; i++) {
    const short = dice(1) < 0.3, clear = { x: dice(200), y: dice(200), w: (short ? 540 : 250) + dice(900), h: short ? 56 + dice(144) : 200 + dice(600) }, close = dice(1) < 0.5 ? 60 : 600, at = Array.from({ length: 2 + Math.floor(dice(MOST_LAMPS - 1)) }, () => ({ x: clear.x + clear.w / 2 + dice(close) - close / 2, y: clear.y + clear.h / 2 + dice(close) - close / 2 }));
    const put = spread(at, LAMP, clear);
    for (let a = 0; a < put.length; a++) {
      const p = put[a];
      if (p.x < clear.x + 23.9 || p.x > clear.x + clear.w - 23.9 || p.y < clear.y + 23.9 || p.y > clear.y + clear.h - 23.9) return `a lamp’s switch leaves the clear part of the room (${JSON.stringify({ clear, at })})`;
      for (let b = a + 1; b < put.length; b++) if (Math.hypot(p.x - put[b].x, p.y - put[b].y) < 44) return `two lamp switches overlap (${JSON.stringify({ clear, at })})`;
    }
  }
  const over = (a, b) => a.x + a.w > b.x + 0.5 && b.x + b.w > a.x + 0.5 && a.y + a.h > b.y + 0.5 && b.y + b.h > a.y + 0.5;
  for (let i = 0; i < CROWDS; i++) {
    const close = dice(1) < 0.5 ? 40 : 300, box = (w, h) => ({ x: 400 + dice(close) - w / 2, y: 300 + dice(close) - h / 2, w, h }), bar = dice(1) < 0.5 ? [box(420, 44)] : [], tags = Array.from({ length: 1 + Math.floor(dice(MOST_TAGS)) }, () => box(35 + dice(70), 24 + dice(4)));
    const by = untangle(tags, bar, TAG_GAP), put = tags.map((t, n) => ({ ...t, x: t.x + by[n].x, y: t.y + by[n].y }));
    for (let a = 0; a < put.length; a++) if (bar.some(b => over(put[a], b)) || put.some((b, n) => n > a && over(put[a], b))) return `two distances still overlap (${JSON.stringify({ tags, bar })})`;
  }
  return null;
}

if (!isMainThread) parentPort.on('message', widths => parentPort.postMessage(run(widths, from(LEAST.flatH, TALLEST), workerData.states)));
else {
  const began = Date.now();
  let results = [run(SAMPLE_W, SAMPLE_H, ALL)], distinct = ALL;
  if (EVERY && !results[0].broken.length) {
    distinct = alike(ALL);
    const all = from(LEAST.w, WIDEST), jobs = Array.from({ length: Math.ceil(all.length / WIDTHS_A_JOB) }, (_, i) => all.slice(i * WIDTHS_A_JOB, (i + 1) * WIDTHS_A_JOB));
    const workers = Array.from({ length: Math.max(1, os.availableParallelism() - 1) }, () => new Worker(fileURLToPath(import.meta.url), { workerData: { states: distinct } }));
    results = [];
    await Promise.all(workers.map(worker => new Promise((done, fail) => {
      const next = () => { const job = jobs.pop(); if (job) worker.postMessage(job); else { worker.terminate(); done(); } };
      worker.on('message', r => { results.push(r); next(); });
      worker.on('error', fail);
      next();
    })));
  }
  const sum = k => results.reduce((a, r) => a + r[k], 0), broken = results.flatMap(r => r.broken);
  if (broken.length) {
    const kinds = new Map();
    for (const b of broken) { const k = kinds.get(b.why) || { n: 0, b }; k.n++; kinds.set(b.why, k); }
    console.error(`placement model: broken\n${[...kinds].slice(0, 12).map(([why, { n, b }]) => `  ${why} (${n}): ${b.w}×${b.h} ${JSON.stringify(b.s)} ${JSON.stringify(b.ask)} notch ${b.notch.top}`).join('\n')}`);
    process.exit(1);
  }
  const crowded = crowds();
  if (crowded) { console.error(`placement model: ${crowded}`); process.exit(1); }
  console.log(`placement model: ${CROWDS.toLocaleString('en-US')} crowds of up to ${MOST_LAMPS + 1} lamp switches come apart, and as many of up to ${MOST_TAGS} distances round a bar`);
  console.log(`placement model: nothing overlaps, leaves the window or gets too small in ${sum('cases').toLocaleString('en-US')} cases: ${EVERY ? `every whole-pixel window, ${sum('sizes').toLocaleString('en-US')} of them,` : `${sum('sizes').toLocaleString('en-US')} windows`} in all ${ALL.length} states${EVERY ? `, which place things ${distinct.length} different ways` : ''} (${((Date.now() - began) / 1000).toFixed(1)} s)`);
}
