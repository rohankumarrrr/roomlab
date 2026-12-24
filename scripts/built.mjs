import fs from 'node:fs';
import path from 'node:path';
import { opened } from './wait.mjs';

const SITE = 'https://roomlab.test/roomlab/';
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', jpg: 'image/jpeg', png: 'image/png', json: 'application/json', wasm: 'application/wasm' };
export const CHROME = { channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] };

export function builtCopy(browser, dir) {
  const root = path.resolve(dir), errors = [];
  if (!fs.existsSync(path.join(root, 'index.html'))) throw new Error(`There’s no built copy in ${root}`);
  const answer = route => {
    const asked = route.request().url(), { origin, pathname } = new URL(asked), file = path.join(root, decodeURIComponent(pathname.slice(new URL(SITE).pathname.length)) || 'index.html');
    if (origin !== new URL(SITE).origin || !pathname.startsWith(new URL(SITE).pathname)) { errors.push(`it asked for ${asked}, outside its own folder`); return route.abort(); }
    if (!file.startsWith(root) || !fs.existsSync(file)) { errors.push(`it asked for ${asked}, which isn’t there`); return route.fulfill({ status: 404, body: '' }); }
    return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file).slice(1)] || 'application/octet-stream' });
  };
  const context = async ({ width = 1600, height = 1000, dpr = 1, reduced = false, simple = false, touch = false, asVisitor = false } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, reducedMotion: reduced ? 'reduce' : 'no-preference', acceptDownloads: true, hasTouch: touch });
    await ctx.route(/^https?:/, answer);
    if (!asVisitor) await ctx.addInitScript(g => localStorage.setItem('roomlab.graphics', g), simple ? 'classic' : 'realistic');
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`pageerror: ${e.message} ${(e.stack || '').split('\n').slice(1, 4).map(l => l.trim()).join(' ')}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 300)}`); });
    return page;
  };
  return {
    errors,
    async openPage(options) { const page = await context(options); await opened(page, SITE); return page; },
    async visit(options) { const page = await context({ ...options, asVisitor: true }); await page.goto(SITE); await page.waitForSelector('.stage canvas'); await page.waitForSelector('[data-part=dock]'); return page; },
  };
}
