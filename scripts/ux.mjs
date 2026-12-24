import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { testBrowser } from './browser.mjs';
import { drawn } from './wait.mjs';

const [stepsFile, out = '/tmp/roomlab-ux-shots'] = process.argv.slice(2);
if (!stepsFile) { console.error('usage: node scripts/ux.mjs <steps.mjs> <out-dir>'); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
const { browser, errors, openPage } = await testBrowser();
const log = (...a) => console.log(...a);
const toolsFor = page => ({
  page,
  state: fn => page.evaluate(fn),
  at: (x, y, z) => page.evaluate(([a, b, c]) => roomlabAt(a, b, c), [x, y, z]),
  shot: (n, opts = {}) => page.screenshot({ path: path.join(out, `${n}.png`), ...(opts.clip ? { clip: opts.clip } : {}) }),
  size: async (w, h) => { await page.setViewportSize({ width: w, height: h }); await page.waitForFunction(width => window.innerWidth === width, w); await drawn(page); },
});
try {
  const steps = (await import(pathToFileURL(path.resolve(stepsFile)).href)).default;
  await steps({ browser, openPage, toolsFor, log, out });
} catch (e) { console.log('STEP FAILED:', e.stack.split('\n').slice(0, 4).join('\n')); process.exitCode = 1; }
if (errors.length) { log('ERRORS\n' + [...new Set(errors)].join('\n')); process.exitCode = 1; }
await browser.close();
