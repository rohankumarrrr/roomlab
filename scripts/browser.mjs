import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { builtCopy, CHROME } from './built.mjs';

export { tally } from './tally.mjs';

export async function testBrowser() {
  process.env.NODE_ENV = 'development';
  const { build } = await import('vite'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'roomlab-check-'));
  await build({ mode: 'hosted', logLevel: 'error', build: { outDir: dir, emptyOutDir: true, chunkSizeWarningLimit: 9000 } });
  const browser = await chromium.launch(CHROME), copy = builtCopy(browser, dir);
  browser.on('disconnected', () => fs.rmSync(dir, { recursive: true, force: true }));
  return { ...copy, browser };
}
