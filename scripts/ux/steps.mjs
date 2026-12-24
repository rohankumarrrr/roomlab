import { drawn, until } from '../wait.mjs';

const NOTICE_LIFE = 5000, ANSWERS_WITHIN = 20000;

export async function hands(openPage, toolsFor, tally, options) {
  const page = await openPage(options), { shot, size, at } = toolsFor(page), $ = sel => page.locator(sel).first(), S = (fn, arg) => page.evaluate(fn, arg);
  await S(life => { const soon = window.setTimeout.bind(window); window.setTimeout = (run, ms, ...rest) => (ms >= life ? 0 : soon(run, ms, ...rest)); }, NOTICE_LIFE);
  const ok = async (name, pass, saw) => { const held = await until(pass, Boolean, ANSWERS_WITHIN); tally.expect(name, !!held, saw ? await saw() : undefined); };
  const seen = sel => $(sel).isVisible().catch(() => false), many = sel => page.locator(sel).count(), text = async sel => (await $(sel).innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  const st = () => S(() => { const s = roomlab.getState(); return { open: s.open, deep: s.deep, bare: s.bare, mode: s.view.mode, compare: s.view.compare, sel: s.selection.length, active: s.design.activeId, layouts: s.design.scenarios.length, steps: s.past.length, trial: !!s.trial, spot: s.spot.length }; });
  const scene = () => S(() => { const d = roomlab.getState().design; return d.scenarios.find(x => x.id === d.activeId); });
  const piece = async find => (await scene()).objects.find(find);
  const tool = name => $(`[data-part=dock] .tool:has-text("${name}")`).click(), press = key => page.keyboard.press(key), click = sel => $(sel).click();
  const pick = id => S(i => roomlab.getState().select([i]), id);
  const home = async () => { await S(() => { const s = roomlab.getState(); for (let i = 0; i < 6; i++) s.act({ do: 'escape' }); s.act({ do: 'view', to: 'orbit' }); }); await until(async () => { const s = await st(); return !s.open && !s.sel && s.mode === 'orbit'; }); };
  const still = async () => { let last = ''; await until(async () => { await drawn(page); const now = await S(() => { const c = roomlabRender.three().camera; return [...c.position.toArray(), ...c.projectionMatrix.elements].map(v => v.toFixed(2)).join(); }), same = now === last; last = now; return same; }); };
  return { page, shot, size, at, $, S, ok, seen, many, text, st, scene, piece, tool, press, click, pick, home, still };
}
