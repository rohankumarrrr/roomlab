import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { designFile } from './design.mjs';
import { HOSTS, ROUTES } from './home.mjs';
import { readProduct } from './product.mjs';
import { fetchPublic } from './web.mjs';

export const ROOMLAB_PORT = 5199;
const HOST_ORIGINS = new Set(HOSTS.map(host => `https://${host}:${ROOMLAB_PORT}`));
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
const ROOT = process.cwd();
const DATA = process.env.ROOMLAB_DATA || path.join(ROOT, 'data');
const UPLOADS = path.join(DATA, 'uploads');
const DESIGN = path.join(DATA, 'design.json');
const designs = designFile({
  read: () => (fs.existsSync(DESIGN) ? fs.readFileSync(DESIGN, 'utf8') : null),
  write(text, edited) { const next = DESIGN + '.tmp', when = new Date(edited); fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(next, text); fs.utimesSync(next, when, when); fs.renameSync(next, DESIGN); },
  editedAt: () => Math.round(fs.statSync(DESIGN).mtimeMs),
});
const IMAGE = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

const send = (res, status, body) => {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
};

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error('Too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

const OP_BYTES = 64 * 1024;

function sameSite(req) {
  const o = req.headers.origin;
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return false;
  if (!o) return req.method === 'GET';
  if (HOST_ORIGINS.has(o)) return true;
  try {
    const u = new URL(o);
    return o === u.origin && (u.protocol === 'http:' || u.protocol === 'https:') && LOOPBACK_HOSTS.has(u.hostname);
  } catch (e) { return false; }
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  if (p.startsWith('/uploads/')) {
    const name = p.slice(9);
    if (!/^[a-f0-9]{16}\.(png|jpg|webp)$/.test(name)) return send(res, 404, { error: 'No such file' });
    const file = path.join(UPLOADS, name);
    if (!fs.existsSync(file)) return send(res, 404, { error: 'No such file' });
    res.statusCode = 200;
    res.setHeader('content-type', Object.keys(IMAGE).find(k => IMAGE[k] === name.split('.')[1]));
    res.setHeader('cache-control', 'max-age=31536000, immutable');
    fs.createReadStream(file).pipe(res);
    return;
  }

  if (!sameSite(req)) return send(res, 403, { error: 'Not from this page' });
  const json = () => /^application\/json/.test(req.headers['content-type'] || '');

  if (p === '/api/design') {
    if (req.method === 'GET') {
      res.setHeader('x-roomlab-data', path.resolve(DATA));
      return send(res, 200, designs.now(req.headers['x-roomlab-tag']));
    }
    if (req.method === 'PUT' && json()) {
      const body = JSON.parse((await readBody(req, 8 * 1024 * 1024)).toString('utf8'));
      if (!body || typeof body !== 'object' || !Array.isArray(body.scenarios)) return send(res, 400, { error: 'Not a design' });
      const ago = req.headers['x-roomlab-ago'], { status, body: answer } = designs.save(body, req.headers['x-roomlab-tag'], ago === 'same' ? ago : Math.max(0, Math.round(+ago) || 0), req.headers['x-roomlab-edited']);
      return send(res, status, answer);
    }
  }

  if (p === '/api/product' && req.method === 'GET') {
    const target = url.searchParams.get('url') || '';
    try { return send(res, 200, await readProduct(target)); }
    catch (e) { return send(res, 200, { ok: false, url: target, title: '', price: null, dims: null, note: e.message }); }
  }
  if (p === '/api/image' && req.method === 'GET') {
    try {
      const { answer: r } = await fetchPublic(url.searchParams.get('url') || '', { headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', accept: 'image/*' }, signal: AbortSignal.timeout(12000) });
      const type = (r.headers.get('content-type') || '').split(';')[0];
      if (!r.ok || !/^image\//.test(type)) return send(res, 415, { error: 'Not a picture' });
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > 12 * 1024 * 1024) return send(res, 413, { error: 'Too large' });
      res.statusCode = 200;
      res.setHeader('content-type', type);
      res.setHeader('cache-control', 'max-age=86400');
      res.end(buf);
      return;
    } catch (e) { return send(res, 400, { error: e.message }); }
  }

  const route = Object.hasOwn(ROUTES, `${req.method} ${p}`) && (req.method === 'GET' || json()) ? ROUTES[`${req.method} ${p}`] : null;
  if (route) return send(res, ...await route(async () => JSON.parse((await readBody(req, OP_BYTES)).toString('utf8'))));

  if (p === '/api/upload' && req.method === 'POST') {
    const ext = IMAGE[(req.headers['content-type'] || '').split(';')[0]];
    if (!ext) return send(res, 415, { error: 'PNG, JPEG or WebP only' });
    const buf = await readBody(req, 20 * 1024 * 1024);
    const name = `${crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16)}.${ext}`;
    fs.mkdirSync(UPLOADS, { recursive: true });
    fs.writeFileSync(path.join(UPLOADS, name), buf);
    return send(res, 200, { url: `/uploads/${name}` });
  }

  return send(res, 404, { error: 'Not found' });
}

export function api() {
  return {
    name: 'roomlab-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url.startsWith('/api/') && !req.url.startsWith('/uploads/')) return next();
        handle(req, res).catch(e => send(res, e.status || 500, { error: e.message }));
      });
    },
  };
}
