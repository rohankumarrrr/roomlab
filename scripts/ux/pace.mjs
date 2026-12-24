import { cameraIs } from '../wait.mjs';

const TURN_MS = 1500, KEEPS_UP_MS = 25;

const paces = ms => new Promise(done => {
  const times = [], { camera, controls } = roomlabRender.three(), began = performance.now(), from = camera.position.clone(), middle = controls.target;
  let last = began;
  const tick = now => {
    times.push(now - last); last = now;
    const a = Math.sin(((now - began) / ms) * Math.PI * 2) * 0.35, x = from.x - middle.x, z = from.z - middle.z;
    camera.position.set(middle.x + x * Math.cos(a) - z * Math.sin(a), from.y, middle.z + x * Math.sin(a) + z * Math.cos(a));
    controls.update();
    if (now - began < ms) { requestAnimationFrame(tick); return; }
    camera.position.copy(from); controls.update();
    times.sort((p, q) => p - q);
    done({ usual: +times[times.length >> 1].toFixed(1), slow: +times[Math.floor(times.length * 0.95)].toFixed(1), frames: times.length });
  };
  requestAnimationFrame(tick);
});

export async function pace(openPage, { expect }) {
  const page = await openPage({ width: 1512, height: 900, dpr: 2 }), act = a => page.evaluate(x => roomlab.getState().act(x), a), turn = () => page.evaluate(paces, TURN_MS);
  await cameraIs(page, 'orbit'); await turn();
  await act({ do: 'bare' }); const room = await turn(); await act({ do: 'bare' });
  await act({ do: 'open', what: 'list' }); const panel = await turn();
  await act({ do: 'open', what: 'paint' }); const tray = await turn();
  await act({ do: 'escape' }); await page.evaluate(() => { const d = roomlab.getState().design; roomlab.getState().setView({ compare: d.scenarios.find(s => s.id !== d.activeId).id }); });
  await page.waitForFunction(() => document.querySelectorAll('.stage').length === 2); await turn(); const both = await turn();
  expect('the room keeps up with glass over it', panel.usual < KEEPS_UP_MS && tray.usual < KEEPS_UP_MS, { room, panel, tray, both });
  await page.context().close();
}
