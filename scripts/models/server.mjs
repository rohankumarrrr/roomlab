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
const ours = { origin: HERE }, read = async () => JSON.parse((await ask('GET', '/api/design', ours)).body), named = name => ({ scenarios: [], name });
const first = await read(), firstSave = await save({ ...ours, 'x-roomlab-tag': first.tag }, named('first')), stale = await save({ ...ours, 'x-roomlab-tag': first.tag }, named('stale'));
expect('a save built on what the file holds is written', firstSave.status === 200 && JSON.parse(onDisk()).name === 'first', firstSave.status);
expect('a save built on an older design is refused, with the design the file holds', stale.status === 409 && JSON.parse(stale.body).design.name === 'first' && JSON.parse(onDisk()).name === 'first', stale.status);
expect('the answer to a save is what the next one is built on', (await save({ ...ours, 'x-roomlab-tag': JSON.parse(firstSave.body).tag }, named('second'))).status === 200);
await save(ours, named('first'));
expect('a late save is refused even when the file has come back to what it was built on', (await save({ ...ours, 'x-roomlab-tag': JSON.parse(firstSave.body).tag }, named('late'))).status === 409);
expect('a page that names no design saves as it always has', (await save(ours, named('older page'))).status === 200 && JSON.parse(onDisk()).name === 'older page');
expect('the file holds the design and nothing more', onDisk() === JSON.stringify(named('older page'), null, 1));
const FILE = path.join(DATA, 'design.json'), designFileAt = () => Math.round(fs.statSync(FILE).mtimeMs), dateFile = ms => fs.utimesSync(FILE, new Date(ms), new Date(ms)), near = (ms, from) => Math.abs(ms - from) < 2000, HOUR_MS = 3600000;
dateFile(Date.now() - 2 * HOUR_MS);
const byHand = await save({ ...ours, 'x-roomlab-tag': (await read()).tag, 'x-roomlab-ago': String(HOUR_MS) }, named('an hour ago')), madeAt = designFileAt(), afterHand = await read();
expect('a change made by hand dates the file by when it was made', byHand.status === 200 && near(madeAt, Date.now() - HOUR_MS) && JSON.parse(byHand.body).edited === madeAt && afterHand.edited === madeAt && near(afterHand.ago, HOUR_MS), `${Date.now() - madeAt} ms ago`);
const byPage = await save({ ...ours, 'x-roomlab-tag': afterHand.tag, 'x-roomlab-ago': 'same' }, named('sizes added'));
expect('a change a page makes by itself leaves that date alone', byPage.status === 200 && designFileAt() === madeAt && JSON.parse(byPage.body).edited === madeAt && JSON.parse(onDisk()).name === 'sizes added', `${designFileAt() - madeAt} ms later`);
for (const odd of ['-5', 'NaN', 'soon', '']) expect(`a save made “${odd}” ago is dated now`, (await save({ ...ours, 'x-roomlab-ago': odd }, named('odd'))).status === 200 && near(designFileAt(), Date.now()));
const MOMENT = Date.now() - 5 * HOUR_MS, at = moment => ({ 'x-roomlab-ago': '0', 'x-roomlab-edited': String(moment) }), said = async asked => { const { status, body } = await asked; return { status, ...JSON.parse(body) }; };
dateFile(MOMENT - 1);
const chosen = await said(save({ ...ours, 'x-roomlab-tag': (await read()).tag, ...at(MOMENT) }, named('chosen')));
expect('the moment a page names is the file’s date, to the millisecond', chosen.status === 200 && chosen.edited === MOMENT && designFileAt() === MOMENT && (await read()).edited === MOMENT, designFileAt() - MOMENT);
expect('and nothing of it is in the file', onDisk() === JSON.stringify(named('chosen'), null, 1));
const chosenAgain = await said(save({ ...ours, 'x-roomlab-tag': chosen.tag, ...at(MOMENT + 5) }, named('chosen'))), older = await said(save({ ...ours, 'x-roomlab-tag': chosen.tag, ...at(MOMENT + 9) }, named('built on the first')));
expect('the same design chosen again is another version, so a save built on the first is refused', chosenAgain.edited === MOMENT + 5 && chosenAgain.tag !== chosen.tag && older.status === 409 && older.edited === MOMENT + 5 && !('chosenAgain' in older.design), older.status);
const tied = await said(save({ ...ours, 'x-roomlab-tag': chosenAgain.tag, ...at(MOMENT + 5) }, named('tied')));
expect('two designs saved one after the other never have the same moment', tied.status === 200 && tied.edited === MOMENT + 6 && designFileAt() === MOMENT + 6, tied.edited - MOMENT);
const repeated = await said(save({ ...ours, 'x-roomlab-tag': chosen.tag, ...at(MOMENT + 6) }, named('tied'))), byItself = await said(save({ ...ours, 'x-roomlab-tag': chosen.tag, 'x-roomlab-ago': 'same' }, named('tied')));
expect('what the file holds already, sent again with an old tag, is refused', repeated.status === 409 && byItself.status === 409 && designFileAt() === MOMENT + 6, `${repeated.status}, ${byItself.status}`);
const later = await said(save({ ...ours, 'x-roomlab-tag': chosen.tag, ...at(MOMENT + 20) }, named('tied')));
expect('but chosen later than that, it’s taken, and only the date changes', later.status === 200 && later.edited === MOMENT + 20 && designFileAt() === MOMENT + 20 && onDisk() === JSON.stringify(named('tied'), null, 1) && later.tag !== tied.tag, later.status);
for (const odd of ['-5', '0', '12.5', '1e12', '0x10', 'NaN', 'soon', '', ' ', `${MOMENT}, ${MOMENT}`, String(Date.now() + 2 * 24 * HOUR_MS), '9'.repeat(30)]) {
  dateFile(MOMENT);
  const got = await said(save({ ...ours, 'x-roomlab-tag': (await read()).tag, 'x-roomlab-ago': String(HOUR_MS), 'x-roomlab-edited': odd }, named(`odd ${odd}`)));
  expect(`a save that names the moment “${odd}” is saved, and dated by how long ago it says`, got.status === 200 && near(got.edited, Date.now() - HOUR_MS) && got.edited === designFileAt(), got.status);
}
dateFile(MOMENT - 1);
const putBack = await said(save({ ...ours, ...at(MOMENT) }, named('put back'))), putBackText = onDisk();
await save({ ...ours, 'x-roomlab-tag': putBack.tag, ...at(MOMENT + 1) }, named('since'));
fs.writeFileSync(FILE, putBackText); dateFile(MOMENT);
expect('a save from before the file was put back, date and all, is refused', (await save({ ...ours, 'x-roomlab-tag': putBack.tag, ...at(MOMENT + 2) }, named('late'))).status === 409 && onDisk() === putBackText);
const early = await said(save({ ...ours, 'x-roomlab-ago': String(9 * HOUR_MS) }, named('made before'))), earlySame = await said(save({ ...ours, ...at(MOMENT - 9) }, named('made before')));
expect('a save never takes the file’s date back, so no date stands for two designs', early.edited === MOMENT + 1 && earlySame.edited === MOMENT + 1 && designFileAt() === MOMENT + 1, `${early.edited - MOMENT}, ${earlySame.edited - MOMENT}`);
const byContent = { 'x-roomlab-ago': '1000' }, base = await said(save({ ...ours, ...byContent }, named('A')));
const byContentOnly = async tag => said(save({ ...ours, 'x-roomlab-tag': tag, ...byContent }, named('from a page that goes by content')));
await save({ ...ours, 'x-roomlab-tag': base.tag, ...byContent }, named('B'));
expect('a page from before this, refused after one save, is sent the design as it is', !('chosenAgain' in (await byContentOnly(base.tag)).design));
await save({ ...ours, 'x-roomlab-tag': (await read()).tag, ...at(Date.now()) }, named('A'));
const told = await byContentOnly(base.tag), saved = await said(save({ ...ours, 'x-roomlab-tag': told.tag, ...byContent }, { ...told.design, name: 'C' }));
expect('one that built on a design since chosen again can’t take the two for one', told.status === 409 && told.design.name === 'A' && 'chosenAgain' in told.design, JSON.stringify(told.design));
expect('and what tells them apart never reaches the file', saved.status === 200 && onDisk() === JSON.stringify(named('C'), null, 1), onDisk());
dateFile(MOMENT);
const fromBefore = tag => [tag.split('.')[0], 'a sitting before', '3'].join('.'), heldNow = await read();
expect('its first save after the server is new is refused, but sent the design as it is', !('chosenAgain' in (await byContentOnly(fromBefore(heldNow.tag))).design));
const look = async tag => { const { status, body } = await ask('GET', '/api/design', { ...ours, ...(tag ? { 'x-roomlab-tag': tag } : {}) }); return { status, body }; }, before = await read(), again = await look(before.tag);
expect('a page that has the newest design is told so in a few bytes', again.status === 200 && again.body === '{"same":true}', again.body.slice(0, 60));
await save({ ...ours, 'x-roomlab-tag': before.tag }, named('newer'));
expect('one that has an older design is sent the newer one', JSON.parse((await look(before.tag)).body).design?.name === 'newer');
expect('and so is one that names no design', JSON.parse((await look()).body).design?.name === 'newer');
const quiet = await read();
dateFile(MOMENT);
const touched = JSON.parse((await look(quiet.tag)).body);
expect('a file written again with the same design and another date is told as such', touched.edited === MOMENT && JSON.stringify(touched.design) === JSON.stringify(quiet.design) && touched.tag !== quiet.tag);
const last = await read();
fs.writeFileSync(path.join(DATA, 'design.json'), '<<<<<<< not a design');
expect('a design file that can’t be read is an error, not an empty room', (await look()).status === 500 && (await look(last.tag)).status === 500);
expect('and a save doesn’t write over it', (await save({ ...ours, 'x-roomlab-tag': last.tag }, named('over it'))).status === 500 && onDisk().startsWith('<<<<<<<'));
fs.writeFileSync(path.join(DATA, 'design.json'), kept);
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
