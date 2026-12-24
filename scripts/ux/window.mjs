import { cameraIs, drawn, until } from '../wait.mjs';
import { hands } from './steps.mjs';

export async function theWindow(openPage, toolsFor, tally) {
  const { page, at, $, S, ok, seen, many, text, st, scene, piece, tool, press, click, pick, home, still, size } = await hands(openPage, toolsFor, tally);
  const panel = '[data-part=side]', pop = '[data-part=pop]', tray = '[data-part=tray]', note = '[data-part=note]', bar = '.pickedbar';
  const naming = () => S(() => document.activeElement?.getAttribute('aria-label') === 'Layout name');

  await ok('the open layout’s name is whole at 1600', () => S(() => { const e = document.querySelector('.home .el'); return e.scrollWidth <= e.clientWidth; }));
  await ok('one button is filled, and it’s Share', async () => (await many('.b.pri')) === 1 && (await text('.b.pri')) === 'Share');
  await still();
  const bed = await piece(o => o.kind === 'bed'), [bx, by] = await at(bed.x, bed.h, bed.z);
  await page.mouse.click(bx, by);
  await ok('clicking a thing picks it and puts its actions beside it', async () => (await st()).sel === 1 && (await seen(`${bar} button:has-text("Try others")`)) && (await seen(`${bar} [aria-label=Remove]`)));
  await press('Escape'); await tool('Room'); await cameraIs(page, 'plan'); await still();
  const [qx, qy] = await at(bed.x, bed.h, bed.z);
  await page.mouse.click(qx, qy, { delay: 90 });
  await ok('a click on a thing with floor behind it keeps it picked', async () => (await st()).sel === 1);
  await press('1'); await cameraIs(page, 'orbit');
  await click(`${bar} [aria-label="Size, place and look"]`);
  await ok('⋯ opens its size, place and look', async () => (await st()).open === 'details' && seen(`${panel} input[aria-label=Width]`));
  const picker = await until(() => page.$(`${panel} input[type=color]`));
  await picker.evaluate(el => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '#336699'); el.dispatchEvent(new Event('input', { bubbles: true })); });
  await drawn(page);
  await ok('a colour keeps its picker while it changes', () => picker.evaluate(el => el.isConnected));
  await press('Escape'); await ok('Esc closes the panel and keeps the thing picked', async () => !(await st()).open && (await st()).sel === 1);
  await press('r'); await press('Meta+z');
  await ok('undo keeps the thing picked', async () => (await st()).sel === 1 && (await piece(o => o.id === bed.id)).rot === bed.rot);
  await press('Escape'); await ok('Esc again lets go', async () => (await st()).sel === 0);
  await press('Meta+z');

  await click('[data-part=status] [data-opens=fit]');
  await ok('Fit opens on the right with every check', async () => (await seen(`${panel} h2`)) && (await many(`${panel} .line.fine`)) > 5);
  await click(`${panel} .line.fine:has-text("bed")`);
  await ok('pressing a check marks its things in the room and says why', async () => (await st()).spot > 0 && (await seen(`${panel} .line.fine[aria-expanded=true] .m`)));
  await press('Escape');
  await S(id => { const s = roomlab.getState(), d = s.design.scenarios.find(x => x.id === s.design.activeId).objects.find(o => o.kind === 'standingDesk'); s.patchObj(id, { x: d.x + 30, z: d.z }); }, bed.id);
  await ok('two things in one place are counted in the top bar', async () => /to fix/.test(await text('[data-part=status]')));
  await pick(bed.id); await click(`${bar} [aria-label="Size, place and look"]`);
  await ok('a thing that doesn’t fit says so in its own panel', () => seen(`${panel} .fixcard`));
  await home();
  const toFix = async () => +((await text('[data-part=status]')).match(/(\d+) to fix/)?.[1] || 0), wrong = await toFix();
  await click('[data-part=status] [data-opens=fit]');
  await ok('Fit offers to put one right', () => seen(`${panel} .fixcard .b.sec`));
  await click(`${panel} .fixcard .b.sec`);
  await ok('and pressing it does', async () => (await toFix()) < wrong, async () => `${wrong}→${await toFix()}`);
  await home(); await press('Meta+z'); await press('Meta+z');
  await ok('undo puts both back', async () => (await piece(o => o.id === bed.id)).x === bed.x);

  await tool('List');
  await page.locator(`${panel} .line`, { hasText: /full bed/i }).first().focus(); await press('Enter');
  await ok('a thing can be picked from the List with the keyboard', async () => (await st()).sel === 1 && (await st()).deep);
  await click(`${panel} .back`);
  await ok('“List” goes back to all of it', async () => !(await st()).deep && (await many(`${panel} .line`)) > 5);
  await press('Escape');
  await pick((await piece(o => o.wall)).id);
  await ok('what hangs on a wall can’t be turned', () => $(`${bar} [aria-label=Turn]`).isDisabled());
  await home();

  await click('[data-part=share] button'); await ok('Share opens', () => seen(`${pop} .item`));
  await press('Escape'); await ok('Esc closes it, and Share has the focus again', async () => !(await seen(pop)) && S(() => document.activeElement?.dataset.opens === 'share'));
  await click('[data-part=share] button'); await $(pop).waitFor(); await page.mouse.click(300, 600);
  await ok('a press elsewhere closes it', async () => !(await seen(pop)));
  await home();

  await click('[data-part=lens] >> text=Plan'); await ok('Plan', async () => (await st()).mode === 'plan');
  await press('3'); await ok('3 is Walk, with its own bar', async () => (await st()).mode === 'walk' && seen('[data-part=walk] >> text=Wide'));
  const camY = () => S(() => roomlabRender.three().camera.position.y), near = (a, b) => Math.abs(a - b) < 0.01, height = async () => `${await camY()}`, feet = () => S(() => { const p = roomlabRender.three().camera.position; return [p.x, p.z]; });
  await S(() => roomlab.getState().edit(d => { d.room.person = 64; }));
  await ok('Walk stands at your eye level', async () => near(await camY(), 60), height);
  await S(() => roomlab.getState().edit(d => { d.room.person = 70; })); await ok('eye level follows your height', async () => near(await camY(), 65.5), height);
  await S(() => roomlab.getState().edit(d => { d.room.person = 64; }));
  if (await S(() => roomlab.getState().design.views.some(v => v.photo))) {
    await S(() => { const s = roomlab.getState(); s.goTo(s.design.views.find(v => v.pos[1] === 56)); });
    await ok('a saved view keeps its own camera height', async () => { if (!near(await camY(), 56)) return false; await drawn(page); return near(await camY(), 56); }, height);
    const stood = await feet();
    await page.keyboard.down('w'); await until(feet, now => Math.hypot(now[0] - stood[0], now[1] - stood[1]) > 1); await page.keyboard.up('w');
    await ok('walking on from it puts you back on your feet', async () => near(await camY(), 60), height);
    await click('[data-part=walk] >> text=Step out'); await ok('Step out goes back to 3D', async () => (await st()).mode === 'orbit');
    await tool('Room'); await click('[data-part=plan] >> text=Photos'); await click(`${panel} .shotcard >> nth=1`);
    await ok('a photo opens its viewpoint with the photo beside it', async () => (await st()).mode === 'walk' && seen('[data-part=photo] img'));
  }
  await home();

  await tool('Room'); await cameraIs(page, 'plan'); await still();
  const wide = await S(() => roomlab.getState().design.room.width);
  await click('.tag[aria-label^="Room width"]'); await page.keyboard.type('140'); await press('Enter');
  await ok('a room size can be typed where it shows on the plan', async () => (await S(() => roomlab.getState().design.room.width)) === 140);
  await press('Meta+z'); await ok('and undone', async () => (await S(() => roomlab.getState().design.room.width)) === wide);
  await pick(bed.id);
  const gap = '.tag[aria-label^="To the"]'; await $(gap).waitFor();
  const was = await piece(o => o.id === bed.id);
  await click(gap); await page.keyboard.type('30'); await press('Enter');
  await ok('a thing moves when its distance is typed', async () => { const now = await piece(o => o.id === bed.id); return now.x !== was.x || now.z !== was.z; });
  await press('Meta+z'); await home();

  await click('[data-part=layouts] button'); await click(`${pop} >> text=Compare`);
  await ok('Compare shows both rooms, both named, with what changes', async () => !!(await st()).compare && (await many('.stage')) === 2 && (await many('.wipename')) === 2 && (await many(`${tray} .card`)) > 1);
  const grip = async () => +(await $('.wipegrip').getAttribute('aria-valuenow')), from = await grip();
  await $('.wipegrip').focus(); await press('ArrowRight'); await ok('the divider moves with the arrow keys', async () => (await grip()) > from);
  const other = (await st()).compare;
  await click(`${tray} >> text=Stay here`); await ok('Stay here ends it', async () => !(await st()).compare && (await many('.stage')) === 1);
  await click('[data-part=layouts] button'); await click(`${pop} >> text=Compare`); const before = (await st()).active;
  await click(`${tray} .b.pri`); await ok('Use takes the other layout', async () => (await st()).active === other && !(await st()).compare);
  await S(id => roomlab.getState().edit(d => { d.activeId = id; }, 'none'), before);

  await press('?'); await ok('? lists the keys', () => seen(`${pop} .keys`)); await press('Escape'); await ok('Esc closes the list', async () => !(await seen(pop)));
  await press('Meta+k'); await page.keyboard.type('paint the'); await press('Enter');
  await ok('⌘K finds a thing to do and does it', async () => (await st()).open === 'paint');
  await home(); await press('Meta+k'); await page.keyboard.type(bed.name); await press('ArrowDown'); await press('ArrowUp'); await press('Enter');
  await ok('and finds a thing in the room and picks it', async () => (await st()).sel === 1);
  await home();
  await press('Meta+b'); await ok('⌘B leaves just the room', async () => (await many('[data-part]')) === 1 && (await st()).bare);
  await press('Meta+b'); await ok('and brings the controls back', () => seen('[data-part=dock]'));

  const n = (await st()).layouts, copy = async name => { await click('[data-part=layouts] button'); await click(`${pop} >> text=New layout`); await click(`${pop} >> text=Copy this one`); await until(naming); await page.keyboard.type(name); await press('Enter'); await press('Escape'); };
  const remove = async name => { await click('[data-part=layouts] button'); await click(`${pop} [aria-label="Rename, copy or delete ${name}"]`); await click(`${pop} >> text=Delete`); await press('Escape'); };
  await click('[data-part=layouts] button'); await click(`${pop} >> text=New layout`); await click(`${pop} >> text=Copy this one`);
  await ok('a new layout opens with its name ready to type', async () => (await st()).layouts === n + 1 && naming());
  await page.keyboard.type('C · Trial'); await press('Enter'); await press('Escape');
  await ok('typing names it', async () => (await text('[data-part=layouts]')).includes('C · Trial'));
  await remove('C · Trial'); await ok('Delete removes it and says so, with Undo', async () => (await st()).layouts === n && seen(`${note} button:has-text("Undo")`));
  await click(`${note} button:has-text("Undo")`); await ok('Undo brings it back', async () => (await st()).layouts === n + 1);
  await S(k => { while (roomlab.getState().design.scenarios.length > k) roomlab.getState().undo(); }, n);
  await copy('D · Second trial'); await remove('D · Second trial');
  const turned = await S(() => { const s = roomlab.getState(), sc = s.design.scenarios.find(x => x.id === s.design.activeId), o = sc.objects.find(z => z.kind === 'bed'); s.select([o.id]); return { id: o.id, rot: o.rot }; });
  await press('r'); await click(`${note} button:has-text("Undo")`);
  const rotation = () => S(id => roomlab.getState().design.scenarios.flatMap(x => x.objects).find(z => z.id === id)?.rot, turned.id);
  await ok('its Undo brings the layout back after another edit, and keeps that edit', async () => (await text('[data-part=layouts]')).includes('D · Second trial') && (await rotation()) === (turned.rot + 90) % 360);
  await home(); await S(k => { while (roomlab.getState().design.scenarios.length > k || roomlab.getState().past.length) roomlab.getState().undo(); }, n);

  await S(() => roomlab.getState().edit(d => { d.activeId = d.scenarios.find(s => s.reference).id; }, 'none'));
  await ok('Today says what it is', () => seen(`${note} >> text=Plan in a copy`));
  await click(`${note} button:has-text("Plan in a copy")`);
  await ok('and makes a copy to change, with no name box left waiting', async () => (await st()).layouts === n + 1 && !(await scene()).reference && (await S(() => roomlab.getState().renaming)) === null);
  await S(id => { roomlab.getState().undo(); roomlab.getState().edit(d => { d.activeId = id; }, 'none'); }, before);

  await tool('Light');
  const lamps = () => S(() => roomlab.getState().design.scenarios.find(s => s.id === roomlab.getState().design.activeId).light);
  await ok('Light puts a switch on every lamp', async () => (await many('.lampbtn')) >= 2);
  const fan = (await lamps()).fan; await click('.lampbtn[aria-label="Fan lights"]');
  await ok('a lamp switches where it hangs', async () => (await lamps()).fan === !fan);
  await click(`${tray} >> text=Morning`); await ok('Morning sets the hour', async () => (await lamps()).hour === 9 && /9:00 am/.test(await text(`${tray} .clock`)));
  await $(`${tray} input[type=range]`).focus(); await press('ArrowRight'); await ok('the day slides with the arrow keys', async () => (await lamps()).hour === 9.25);
  await click(`${tray} [aria-label="More about the light"]`); await ok('⋯ opens warmth, colour and shades', () => seen(`${tray} >> text=Warmth`));
  await click(`${tray} [aria-label="Studio light"], ${tray} .toggle:has-text("Studio light")`); await ok('studio light is one switch', async () => (await lamps()).studio === true);
  await home(); await S(() => { while (roomlab.getState().past.length) roomlab.getState().undo(); });
  await size(900, 700); await pick(bed.id); await tool('List');
  await ok('in a middling window the bar on a thing stays clear of the panel', () => S(() => { const a = document.querySelector('.floats')?.getBoundingClientRect(), b = document.querySelector('[data-part=side]')?.getBoundingClientRect(); return !!a && !!b && a.right <= b.left + 1 && a.width > 200; }));
  await page.context().close();
}
