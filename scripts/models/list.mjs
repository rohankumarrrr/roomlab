import { fromTheApp } from './app.mjs';

const [{ HOME }, { runChecks, toFix, leftAsIs, broughtBack }, { inLayout, ownPlan, summarize }, { resolveCableHardware }, { reconcile, inches }] = await fromTheApp('/src/home.ts', '/src/model/checks.ts', '/src/model/plan.ts', '/src/model/cables.ts', '/src/model/geom.ts');
const { room } = HOME.seed(), broken = [];
let held = 0;
const expect = (what, pass, saw = '') => { if (pass) held++; else broken.push(saw === '' ? what : `${what}: ${saw}`); };
const layout = objects => ({ id: 'one', name: 'One', choices: {}, paint: {}, objects });
const piece = (id, kind, name, x, z, w, d, more = {}) => ({ id, kind, name, x, z, w, d, h: 30, rot: 0, props: {}, ...more });

const wall = piece('wall', 'bookshelf', 'Shelves right across', room.width / 2, 78, room.width - 1, 10);
for (const [kind, name] of [['standingDesk', 'Standing desk'], ['desk', 'Desk'], ['bed', 'Bed']]) for (const [other, sort] of [[name, 'the same name'], [`Second ${name}`, 'names of their own']]) {
  const sc = layout([wall, piece('first', kind, name, 28, 20, 40, 24), piece('second', kind, other, 100, 20, 40, 24)]), before = `path-${name}`;
  const all = runChecks(room, sc), walkways = leave => toFix(all, leave).filter(c => c.id.startsWith('path-') && c.ids.length).map(c => c.ids[0]).sort().join();
  const ways = all.filter(c => c.id.startsWith('path-') && c.ids.length), [first] = ways.filter(c => c.ids[0] === 'first'), what = `two of a kind (${kind}) with ${sort}`;
  expect(`${what}: both walkways are blocked`, walkways([]) === 'first,second', walkways([]));
  expect(`${what}: leaving one leaves the other to fix`, walkways([first.id]) === 'second', walkways([first.id]) || 'neither is left');
  const old = other === name ? '' : 'second';
  expect(`${what}: one left before, under its name, stays left`, walkways([before]) === old, walkways([before]));
  const back = broughtBack?.(first, all, [before]) || [], again = other === name ? 'first' : 'first,second';
  expect(`${what}: and can be brought back by itself`, walkways(back) === again && (leftAsIs?.(all, back) || []).map(c => c.ids[0]).join() === (other === name ? 'second' : ''), walkways(back));
  expect(`${what}: opening a design keeps what was left as it was saved`, HOME.migrate({ ...HOME.seed(), scenarios: [{ ...HOME.seed().scenarios[0], leave: [before] }] }).scenarios[0].leave.join() === before);
}
const shut = runChecks(room, layout([piece('wall', 'bookshelf', 'Shelves right across', room.width / 2, 110, room.width - 1, 10)])), closet = shut.find(c => c.id === 'path-the closet');
expect('the walkway to the closet, left before, stays left', !!closet && !toFix(shut, ['path-the closet']).includes(closet));
const mixed = runChecks(room, layout([wall, piece('first', 'desk', 'Desk', 28, 20, 40, 24), piece('second', 'desk', 'Desk', 100, 20, 40, 24), piece('free', 'desk', 'Desk', 65, 90, 20, 10)]));
const freeWay = mixed.find(c => c.ids?.[0] === 'free'), backMixed = broughtBack?.(mixed.find(c => c.ids?.[0] === 'first'), mixed, ['path-Desk']) || [];
expect('bringing back one desk doesn’t leave an unblocked desk with the same name', freeWay?.level === 'ok' && backMixed.includes('path-second') && !backMixed.includes('path-free'), `${freeWay?.level}, ${JSON.stringify(backMixed)}`);

const remote = { name: 'Plan', kind: 'project', items: [{ id: 'tray', name: 'Cable tray', guess: 30, pick: 'old', options: [{ id: 'old', title: 'FlexiSpot CMP502 19.7 inch', price: 30 }] }] };
const deskSc = { ...layout([]), choices: { tray: 'd-tray' } };
for (const [title, price, w, says] of [
  ['VIVO AC06 under desk tray, 16.5 inch', 18, 16.5, 'VIVO 16.5″'],
  ['Wire basket, 30 inch', 24, 19.7, 'Wire basket'],
  ['VIVO 24 inch tray', 26, 19.7, 'VIVO 24 inch tray'],
]) {
  const hw = resolveCableHardware(inLayout?.(remote, deskSc, { tray: [{ id: 'd-tray', title, price }] }) || remote, deskSc);
  expect(`cable draft “${title}” sets price, width and name`, hw.listTotal === price && hw.tray.w === w && hw.summary.includes(says), `${hw.listTotal}, ${hw.tray.w}, ${hw.summary}`);
}

for (let n = 1; n <= 6; n++) for (const price of [0, 0.35, 19.99, 20, 1234.5]) for (const slot of n > 1 ? ['prints'] : ['prints', undefined]) {
  const costs = got => { const { expected, bought, items } = summarize(ownPlan({ drafts: {} }, layout(Array.from({ length: n }, (_, i) => piece(`p${i}`, 'box', 'Print', 20, 20, 10, 10, { slot, props: { price, got } }))))); return { expected, bought, lines: items.length }; };
  const buy = costs('buy'), bought = costs('bought'), have = costs('have'), whole = Math.round(n * price * 100) / 100;
  expect(`${n} at ${price}: to buy costs all of them`, buy.lines === 1 && buy.expected === whole && buy.bought === 0, JSON.stringify(buy));
  expect(`${n} at ${price}: bought costs the same`, bought.expected === whole && bought.bought === whole, JSON.stringify(bought));
  expect(`${n} at ${price}: already yours costs nothing`, have.expected === 0, JSON.stringify(have));
}

const widths = [room.measuredWidth, room.width, room.width - 0.75, room.width + 2], lefts = [0, 1.5, -2], corners = [0, 1.5];
for (const width of widths) for (const measuredWidth of [room.measuredWidth, room.width, width]) for (const left of lefts) for (const corner of corners) {
  const r = { ...room, width, measuredWidth, window: { ...room.window, fromLeft: room.window.fromLeft + left }, closet: { ...room.closet, toLeft: room.closet.toLeft + corner } };
  const { windowSum, doorSum, said = '', agrees } = reconcile(r), [drawn, tape, atWindow, atDoor] = [width, measuredWidth, windowSum, doorSum].map(inches), of = `drawn ${drawn}, tape ${tape}, walls ${atWindow} and ${atDoor}`;
  const both = said.match(/both walls add up to (\S+″)/i)?.[1];
  expect('the width it’s drawn at is said', said.includes(drawn), `${of}: ${said}`);
  expect('both walls are said to add up only when they do', !both || (both === atWindow && both === atDoor), `${of}: ${said}`);
  expect('and are the reason only for the width they give', !/, so the room/.test(said) || (atWindow === drawn && atDoor === drawn), `${of}: ${said}`);
  expect('the tape’s width is said when it’s another', tape === drawn || said.includes(tape), `${of}: ${said}`);
  expect('each wall’s own sum is said when they differ', atWindow === atDoor || (said.includes(atWindow) && said.includes(atDoor)), `${of}: ${said}`);
  expect('all is well only when all four agree', agrees === (new Set([drawn, tape, atWindow, atDoor]).size === 1), `${of}: ${agrees}`);
}

for (const line of broken.slice(0, 12)) console.log(`FAIL ${line}`);
console.log(`list model: walkways of pieces with one name, what a group costs once bought, and what is said of the room’s width: ${held + broken.length} things looked at, ${broken.length} not held`);
process.exit(broken.length ? 1 : 0);
