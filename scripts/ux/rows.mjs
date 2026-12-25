import { drawn, until } from '../wait.mjs';
import { hands } from './steps.mjs';

const tray = '[data-part=tray]';

export async function sidewaysRows(openPage, toolsFor, tally) {
  const { page, $, ok, many, scene, piece, tool, click, pick, home, size } = await hands(openPage, toolsFor, tally);
  await tool('Furnish');
  const pieces = `${tray} .tiles`, kinds = `${tray} [aria-label="Kinds of piece"]`, along = sel => $(sel).evaluate(e => ({ left: e.scrollLeft, most: e.scrollWidth - e.clientWidth })), left = `${tray} .traybody > .sideways > .nudge >> nth=0`, right = `${tray} .traybody > .sideways > .nudge >> nth=1`, things = async () => (await scene()).objects.length, had = await things();
  await ok('every kind of piece is in sight without scrolling', async () => (await along(kinds)).most <= 1, async () => JSON.stringify(await along(kinds)));
  await $(pieces).hover(); await page.mouse.wheel(0, 240);
  await ok('a mouse wheel moves along the pieces', async () => (await along(pieces)).left >= 239, async () => JSON.stringify(await along(pieces)));
  await page.mouse.wheel(0, -900); await ok('and back to the first', async () => (await along(pieces)).left === 0 && $(left).isDisabled());
  await click(right); await ok('an arrow moves along them too', async () => (await along(pieces)).left > 400);
  for (let presses = 0; presses < 40 && !(await $(right).isDisabled()); presses++) {
    const { left: from } = await along(pieces); let was = from;
    await $(right).click({ timeout: 2000 }).catch(() => {});
    await until(async () => { const { left: now } = await along(pieces), landed = now > from && now === was; was = now; return landed || $(right).isDisabled(); });
  }
  await ok('up to the last one, where it stops', async () => { const { left: now, most } = await along(pieces); return most - now <= 1 && $(right).isDisabled(); }, async () => JSON.stringify(await along(pieces)));
  const spot = await $(right).boundingBox(); await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
  await drawn(page); await ok('and one press too many adds nothing to the room', async () => (await things()) === had);
  await click(`${kinds} >> text=Sleep`); await ok('another kind starts from its first piece', async () => (await along(pieces)).left === 0);
  await click(`${kinds} >> text=Walls`); await ok('a kind that fits has no arrows', async () => (await along(pieces)).most <= 1 && !(await many(`${tray} .traybody .nudge`)));
  await size(800, 700); await $(kinds).hover(); await page.mouse.wheel(0, 900);
  await ok('in a narrow window the wheel moves along the kinds', async () => { const { left: now, most } = await along(kinds); return most > 1 && most - now <= 1; }, async () => JSON.stringify(await along(kinds)));
  await size(1600, 1000); await home();

  const bed = await piece(o => o.kind === 'bed'), others = `${tray} .options`;
  await pick(bed.id); await click('.pickedbar button:has-text("Try others")'); await size(800, 700);
  await $(others).hover(); await page.mouse.wheel(0, 200);
  await ok('the wheel moves along what else could go there', async () => (await along(others)).left > 150, async () => JSON.stringify(await along(others)));
  await size(1600, 1000); await home();
  await click('[data-part=layouts] button'); await click('[data-part=pop] >> text=Compare'); await size(780, 700);
  const cards = `${tray} .cards`; await $(cards).hover(); await page.mouse.wheel(0, 200);
  await ok('and along what changes between two layouts', async () => { const { left: now, most } = await along(cards); return most > 1 && now > 100; }, async () => JSON.stringify(await along(cards)));
  await page.context().close();
}
