import { START, SIDES, TRAYS, POPS, step } from '../../src/shell.ts';
import { drawn } from '../wait.mjs';

const ACTS = [...[...TRAYS, ...SIDES, ...POPS, 'render', 'sheet'].map(what => ({ do: 'open', what })), ...['orbit', 'plan', 'walk'].map(to => ({ do: 'view', to })), { do: 'pick' }, { do: 'bare' }, { do: 'compare', on: true }, { do: 'deep', on: true }, { do: 'escape' }];
export function everyState() {
  const seen = new Map([[JSON.stringify(START), { state: START, path: [] }]]);
  for (const { state, path } of seen.values()) for (const act of ACTS) { const next = step(state, act), id = JSON.stringify(next); if (!seen.has(id)) seen.set(id, { state: next, path: [...path, act] }); }
  return [...seen.values()];
}

const LONG = 'The long wall with the bed under the window and both nightstands, second try';
const MANY = 12;
const FILLS = {
  'as it comes': d => d,
  'long names, twelve layouts and things that don’t fit': (d, { long, many }) => {
    const now = d.scenarios.find(s => s.id === d.activeId);
    now.name = long;
    for (const o of now.objects) o.name = `${o.name}, ${long.toLowerCase()}`;
    const [a, b] = now.objects.filter(o => !o.wall && !o.on);
    if (a && b) { a.x = b.x; a.z = b.z; }
    while (d.scenarios.length < many) d.scenarios.push({ ...structuredClone(now), id: `long${d.scenarios.length}`, name: `${long} ${d.scenarios.length}` });
    return d;
  },
  'one empty layout': d => { const now = d.scenarios.find(s => s.id === d.activeId); d.scenarios = [{ ...now, reference: false, objects: [], choices: {} }]; return d; },
};
const SIZES = [[320, 568], [360, 740], [390, 844], [844, 390], [768, 1024], [1024, 768], [1280, 720], [1512, 900], [2560, 1440]];
const [PLAIN, FULL, EMPTY] = Object.keys(FILLS);
const RUNS = [
  ...SIZES.flatMap(size => [{ size, fill: PLAIN }, { size, fill: FULL }]),
  ...[[390, 844], [844, 390], [1512, 900]].map(size => ({ size, fill: EMPTY })),
  ...[[390, 844], [768, 1024], [1512, 900]].map(size => ({ size, fill: FULL, text: 2 })),
];
const LOOKS = 12, NAMES = 3;

function audit(least) {
  const found = [], tell = (what, e) => found.push(`${what}: ${name(e)}`), sheet = document.querySelector('.sheet-wrap'), root = sheet || document.querySelector('.controls'), u = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
  const name = e => typeof e === 'string' ? e : `${e.closest('[data-part]')?.dataset.part || (e.closest('.tags') ? 'in the room' : 'loose')} › ${(e.getAttribute('aria-label') || e.innerText || e.getAttribute('placeholder') || e.className || e.tagName).toString().trim().replace(/\s+/g, ' ').replace(/[\d$.,½¼¾⅛″′]+/g, '#').slice(0, 44)}`;
  const box = e => e.getBoundingClientRect(), shown = e => { const r = box(e); return r.width > 0 && r.height > 0 && e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }); };
  const clips = e => /auto|scroll|hidden|clip/.test(getComputedStyle(e).overflowX + getComputedStyle(e).overflowY), scrolls = e => /auto|scroll/.test(getComputedStyle(e).overflowX + getComputedStyle(e).overflowY);
  const seen = e => { let r = box(e), a = { l: Math.max(0, r.left), t: Math.max(0, r.top), r: Math.min(innerWidth, r.right), b: Math.min(innerHeight, r.bottom) }; for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (clips(p)) { const q = box(p); a = { l: Math.max(a.l, q.left), t: Math.max(a.t, q.top), r: Math.min(a.r, q.right), b: Math.min(a.b, q.bottom) }; } return a.r - a.l > 0 && a.b - a.t > 0 ? { ...a, share: ((a.r - a.l) * (a.b - a.t)) / (r.width * r.height) } : null; };

  const apart = (a, b) => Math.hypot((a.left + a.right - b.left - b.right) / 2, (a.top + a.bottom - b.top - b.bottom) / 2) >= (a.width + b.width) / 2 - 1;
  const parts = [...root.querySelectorAll('[data-part], .floats, .lampbtn, .wipegrip')].filter(shown);
  for (const [i, e] of parts.entries()) {
    const a = box(e);
    if (a.left < -1 || a.top < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1) tell('leaves the window', e);
    if (!scrolls(e)) for (const c of e.children) { const b = box(c); if (shown(c) && (b.left < a.left - 1 || b.right > a.right + 1 || b.top < a.top - 1 || b.bottom > a.bottom + 1)) tell(`holds more than it shows (${Math.round(Math.max(a.left - b.left, b.right - a.right, a.top - b.top, b.bottom - a.bottom))} px)`, e); }
    for (const z of parts.slice(i + 1)) { const b = box(z); if (!e.contains(z) && !(e.matches('.lampbtn') && z.matches('.lampbtn') && apart(a, b)) && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) found.push(`overlap: ${name(e)} and ${name(z)}`); }
  }
  if (document.documentElement.scrollWidth > innerWidth + 1) found.push('the page scrolls sideways');
  for (const e of root.querySelectorAll('*')) if (/auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1 && shown(e) && !e.parentElement.classList.contains('sideways')) tell('scrolls sideways, and a mouse wheel can’t move it', e);
  if (root.querySelector('button button, button a, a button, button input, button [role=button]')) found.push('a control sits inside another');
  const filled = [...root.querySelectorAll('.b.pri')].filter(e => shown(e) && seen(e)?.share > 0.5);
  if (filled.length > 1) found.push(`${filled.length} filled buttons at once: ${filled.map(e => e.innerText.trim() || e.getAttribute('aria-label')).join(' and ')}`);

  for (const e of root.querySelectorAll('button, a[href], select, input:not([type=hidden]):not([type=file]), [role=slider]')) {
    if (!shown(e) || e.closest('[aria-hidden=true]')) continue;
    const said = (e.getAttribute('aria-label') || e.textContent || e.closest('label')?.textContent || '').trim();
    if (!said) tell('has no name', e.outerHTML.slice(0, 90));
    const field = /^(INPUT|SELECT)$/.test(e.tagName) ? e.closest('label') || e : e, r = box(field), inText = e.closest('p, .sheet td, .sheet li') && (e.tagName === 'A' || e.classList.contains('ln')), need = (e.closest('.sheet-wrap, .tags') ? Math.min(least, 24) : least) * u;
    if (!inText && (r.width < need - 0.6 || r.height < need - 0.6)) tell(`is ${Math.round(r.width / u)} × ${Math.round(r.height / u)}, under ${least}`, e);
    if (e.closest('.tags')) continue;
    const v = seen(field);
    if (!v || v.share < 0.6) continue;
    const top = document.elementFromPoint((v.l + v.r) / 2, (v.t + v.b) / 2);
    if (top && !field.contains(top) && !top.contains(field)) tell(`is covered by ${name(top)}`, e);
  }

  const rgba = s => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const [r, g, b, a = 1] = m[1].split(/[,/ ]+/).filter(Boolean).map(Number); return [r, g, b, a]; };
  const over = (top, under) => under.map((v, i) => (i < 3 ? top[i] * top[3] + v * (1 - top[3]) : 1)), lum = c => { const f = v => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }, ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const behind = e => {
    const layers = [];
    for (let p = e; p && p !== document.documentElement; p = p.parentElement) {
      const c = getComputedStyle(p), flat = rgba(c.backgroundColor), blends = c.backgroundImage.includes('gradient') ? [...c.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].map(m => rgba(m[0])) : [];
      if (blends.length) layers.push(blends);
      if (flat && flat[3] > 0) layers.push([flat]);
      if (flat && flat[3] === 1) break;
    }
    let grounds = [[255, 255, 255, 1], [0, 0, 0, 1]];
    for (const layer of layers.reverse()) grounds = grounds.flatMap(g => layer.map(l => over(l, g))).sort((a, b) => lum(a) - lum(b)).filter((_, i, all) => i === 0 || i === all.length - 1);
    return grounds;
  };
  const read = (e, ink, what) => { const worst = Math.min(...behind(e).map(g => ratio(over(ink, g), g))), big = parseFloat(getComputedStyle(e).fontSize) / u >= 24; if (worst < (big ? 3 : 4.5) - 0.02) tell(`${what} is only ${worst.toFixed(1)}:1`, e); };
  for (const e of root.querySelectorAll('*')) {
    if (e.closest('svg') || e.closest(':disabled') || !shown(e) || e.closest('.sheet') || e.classList.contains('sr') || !seen(e)) continue;
    if (e.tagName === 'INPUT') { if (/^(text|number|search|)$/.test(e.type) && !e.value && e.placeholder) read(e, rgba(getComputedStyle(e, '::placeholder').color), 'the hint'); if (/^(text|number|search|)$/.test(e.type) && e.value) read(e, rgba(getComputedStyle(e).color), 'text'); continue; }
    const own = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (!own || e.tagName === 'OPTION') continue;
    read(e, rgba(getComputedStyle(e).color), 'text');
    const c = getComputedStyle(e), cut = e.scrollWidth > e.clientWidth + 1 || (c.webkitLineClamp !== 'none' && e.scrollHeight > e.clientHeight + 2);
    if (!cut || c.display === 'inline') continue;
    const whole = e.textContent.trim(), says = [];
    for (let p = e; p && p !== root; p = p.parentElement) { says.push(p.getAttribute('title') || '', p.getAttribute('aria-label') || ''); if (p.tagName === 'BUTTON') break; }
    if (clips(e) ? !says.some(s => s.includes(whole.slice(0, 60))) && !e.classList.contains('hint') : true) tell(clips(e) ? 'is cut short with nowhere to read the rest' : 'text spills out', e);
  }
  return [...new Set(found)];
}

async function reach(paths, least, source, LOOKS) {
  const check = new Function(`return (${source})`)(), s = () => roomlab.getState(), frame = () => new Promise(go => requestAnimationFrame(() => requestAnimationFrame(go))), out = [], stuck = [];
  for (const { state, path } of paths) {
    s().select([]);
    for (let i = 0; i < 6; i++) s().act({ do: 'escape' });
    s().act({ do: 'view', to: 'orbit' });
    const sc = s().design.scenarios.find(x => x.id === s().design.activeId), other = s().design.scenarios.find(x => x.id !== sc.id), thing = sc.objects.find(o => !o.wall && !o.on);
    if ((state.picked && !thing) || (state.compare && !other)) continue;
    for (const a of path) a.do === 'pick' ? s().select([thing.id]) : a.do === 'compare' && a.on ? s().setView({ compare: other.id }) : s().act(a);
    const now = s();
    if (now.open !== state.open || now.deep !== state.deep || now.bare !== state.bare || now.view.mode !== state.view || (now.selection.length > 0) !== state.picked || !!now.view.compare !== state.compare) { stuck.push(state); continue; }
    await frame();
    let found = check(least);
    for (let look = 0; look < LOOKS && found.length; look++) { for (let i = 0; i < 6; i++) await frame(); const again = check(least); if (again.join() === found.join()) break; found = again; }
    out.push({ state, found });
  }
  return { out, stuck };
}

const say = s => [s.view === 'orbit' ? '3D' : s.view, s.open && `${s.open}${s.deep ? ', second level' : ''}`, s.picked && 'a thing picked', s.compare && 'comparing', s.bare && 'controls away'].filter(Boolean).join(', ');
export async function sweep(openPage, log, starts) {
  const states = everyState(), jobs = [...RUNS], problems = new Map(), stuck = [];
  let looked = 0;
  const work = async () => {
    const page = await openPage({ simple: true, reduced: true }), cdp = await page.context().newCDPSession(page), comes = await page.evaluate(() => structuredClone(roomlab.getState().design));
    for (let job = jobs.pop(); job; job = jobs.pop()) {
      const [width, height] = job.size, least = width < 760 ? 44 : 24, design = FILLS[job.fill](structuredClone(comes), { long: LONG, many: MANY });
      await page.setViewportSize({ width, height });
      await cdp.send('Page.setFontSizes', { fontSizes: { standard: 16 * (job.text || 1) } });
      await page.evaluate(([d, unsaved]) => { roomlab.getState().edit(x => { Object.assign(x, d); }, 'hand'); roomlab.setState({ unsaved, others: unsaved ? [{ design: d, at: 0, onlyHere: true }] : [] }); window.dispatchEvent(new Event('resize')); }, [design, job.fill === FULL]);
      await drawn(page);
      const { out, stuck: lost } = await page.evaluate(([fn, paths, min, source, looks]) => new Function(`return (${fn})`)()(paths, min, source, looks), [reach.toString(), states, least, audit.toString(), LOOKS]);
      stuck.push(...lost);
      looked += out.length;
      for (const { state, found } of out) for (const what of found) { const [kind, who = ''] = what.split(' › '), p = problems.get(kind) || { times: 0, names: new Set(), first: `${width}×${height}${job.text ? ` at ${job.text * 100}% text` : ''}, ${say(state)}, ${job.fill}` }; p.times++; p.names.add(who); problems.set(kind, p); }
    }
    await page.context().close();
  };
  await Promise.all(starts.map(ready => ready.then(work)));
  const list = [...problems].sort((a, b) => b[1].times - a[1].times);
  for (const [what, { times, names, first }] of list) log(`FAIL sweep: ${what} › ${[...names].slice(0, NAMES).join(' | ')}${names.size > NAMES ? ` and ${names.size - NAMES} more` : ''} (${times}×; first at ${first})`);
  return { problems: list.length, looked, ways: RUNS.length, states: states.length, stuck: stuck.length };
}
