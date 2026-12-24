export const PATIENCE = 60000;

export async function until(read, pass = Boolean, patience = PATIENCE) {
  const giveUp = Date.now() + patience;
  for (;;) {
    const value = await read();
    if (pass(value) || Date.now() > giveUp) return value;
    await new Promise(again => setTimeout(again, 100));
  }
}

export async function drawn(page) {
  const since = await page.evaluate(() => roomlabRender.three().clock.elapsedTime);
  await page.waitForFunction(t => roomlabRender.three().clock.elapsedTime > t, since);
}

export async function opened(page, url) {
  page.setDefaultTimeout(PATIENCE);
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.roomlabReady && roomlabReady() && window.roomlabRender && roomlabRender.three());
  await drawn(page);
}

export async function cameraIs(page, mode) {
  await page.waitForFunction(m => {
    const three = roomlabRender.three();
    return m === 'plan' ? !!three.camera.isOrthographicCamera : !!three.camera.isPerspectiveCamera && !!three.controls === (m === 'orbit');
  }, mode);
  await drawn(page);
}
