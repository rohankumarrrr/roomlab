import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'roomlab-server-'));
process.env.ROOMLAB_DATA = DATA;
const [{ api, ROOMLAB_PORT }, { HOSTS }] = await Promise.all([import('../../server/api.mjs'), import('../../server/home.mjs')]), { fetchPublic, isPublicAddress } = await import('../../server/web.mjs');

let handle = null;
api().configureServer({ middlewares: { use(fn) { handle = fn; } } });
const HERE = `http://127.0.0.1:${ROOMLAB_PORT}`, JSON_BODY = { 'content-type': 'application/json' };
const ask = (method, url, headers = {}, body = '') => new Promise((resolve, reject) => {
  const req = Object.assign(Readable.from(body.length ? [Buffer.from(body)] : []), { method, url, headers });
  const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(text = '') { resolve({ status: this.statusCode, headers: this.headers, body: String(text) }); } };
  handle(req, res, () => reject(new Error(`${url} was passed on, not answered`)));
});

const broken = [];
let ran = 0;
const expect = (name, pass, saw) => { ran++; if (!pass) broken.push(`${name}${saw === undefined ? '' : ` (${saw})`}`); };
const save = (headers, design = { scenarios: [] }) => ask('PUT', '/api/design', { ...JSON_BODY, ...headers }, JSON.stringify(design));
const onDisk = () => { try { return fs.readFileSync(path.join(DATA, 'design.json'), 'utf8'); } catch { return null; } };

const TRUSTED = [HERE, `http://localhost:${ROOMLAB_PORT}`, `http://[::1]:${ROOMLAB_PORT}`, ...HOSTS.map(h => `https://${h}:${ROOMLAB_PORT}`)];
for (const origin of TRUSTED) {
  expect(`${origin} may read the design`, (await ask('GET', '/api/design', { origin })).status === 200);
  expect(`${origin} may save it`, (await save({ origin }, { scenarios: [], from: origin })).status === 200 && JSON.parse(onDisk()).from === origin);
}
const kept = onDisk(), REFUSED = {
  'another site': { origin: 'https://example.com' },
  'a page that names itself localhost': { origin: 'https://localhost.example.com' },
  'an origin with a path': { origin: `${HERE}/extra` },
  'an ftp origin': { origin: `ftp://localhost:${ROOMLAB_PORT}` },
  'an opaque origin': { origin: 'null' },
  'a save with no origin': {},
  'a cross-site fetch': { origin: HERE, 'sec-fetch-site': 'cross-site' },
  'a same-site fetch': { origin: HERE, 'sec-fetch-site': 'same-site' },
  ...Object.fromEntries(HOSTS.flatMap(h => [`http://${h}:${ROOMLAB_PORT}`, `https://${h}`, `https://evil.${h}:${ROOMLAB_PORT}`]).map(origin => [origin, { origin }])),
};
for (const [name, headers] of Object.entries(REFUSED)) { const { status } = await save(headers, { scenarios: [], from: name }); expect(`${name} is refused`, status === 403 && onDisk() === kept, status); }
expect('a design without layouts is refused', (await save({ origin: HERE }, {})).status === 400 && onDisk() === kept);
expect('a save that isn’t JSON is refused', (await ask('PUT', '/api/design', { origin: HERE, 'content-type': 'text/plain' }, '{"scenarios":[]}')).status === 404 && onDisk() === kept);
expect('a page of a script is not a picture', (await ask('POST', '/api/upload', { origin: HERE, 'content-type': 'text/html' }, '<script>')).status === 415);
for (const name of ['../design.json', '..%2fdesign.json', 'design.json', '0123456789abcdef.svg']) expect(`/uploads/${name} opens nothing`, (await ask('GET', `/uploads/${name}`)).status === 404);
const PRIVATE = [`${HERE}/`, 'http://localhost/', 'http://[::1]/', 'http://10.0.0.1/', 'http://192.168.1.1/', 'http://172.20.0.1/', 'http://169.254.169.254/latest/', 'http://printer.local/', 'http://0.0.0.0/', 'http://2130706433/', 'http://[::ffff:127.0.0.1]/', 'http://[::ffff:10.0.0.1]/', 'http://[::]/', 'http://[fd00::1]/', 'http://[64:ff9b::7f00:1]/', 'http://[2002:7f00:1::]/', 'http://100.100.100.100/', 'file:///etc/hosts', 'javascript:alert(1)', 'not a link'];
for (const url of PRIVATE) {
  const read = JSON.parse((await ask('GET', `/api/product?url=${encodeURIComponent(url)}`)).body), picture = await ask('GET', `/api/image?url=${encodeURIComponent(url)}`);
  expect(`the product reader won’t open ${url}`, read.ok === false && picture.status === 400, `${read.note}, ${picture.status}`);
}
expect('ordinary public addresses are allowed', ['1.1.1.1', '100.63.255.255', '172.32.0.1', '2606:4700:4700::1111'].every(isPublicAddress));
const site = { 'https://shop.test/a': '/b', 'https://shop.test/b': 'https://shop.test/c', 'https://shop.test/c': null, 'https://shop.test/in': `${HERE}/api/design`, 'https://shop.test/loop': '/loop' }, asked = [];
const visit = where => { asked.length = 0; return fetchPublic(where, {}, async u => { asked.push(u.href); return new Response(null, site[u.href] ? { status: 302, headers: { location: site[u.href] } } : { status: 200 }); }, async u => { if (!u.startsWith('https://shop.test/')) throw new Error('Not a public page'); return new URL(u); }).then(r => r.url, e => e.message); };
expect('a redirect to another public page is followed', (await visit('https://shop.test/a')) === 'https://shop.test/c');
expect('a redirect to a private address is not', (await visit('https://shop.test/in')) === 'Not a public page' && asked.length === 1, asked.join());
expect('a redirect that never ends is given up on', /circles/.test(await visit('https://shop.test/loop')));
fs.rmSync(DATA, { recursive: true, force: true });
if (broken.length) { console.error(`server model: ${broken.length} of ${ran} broken\n${broken.map(b => `  ${b}`).join('\n')}`); process.exit(1); }
console.log(`server model: ${ran} requests. Only this app’s own pages can read or save the design, a refused save leaves the file as it was, and the product reader opens no private address.`);
