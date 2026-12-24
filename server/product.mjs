import { fetchPublic, publicUrl } from './web.mjs';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const STORES = { amazon: 'Amazon', ikea: 'IKEA', target: 'Target', wayfair: 'Wayfair', walmart: 'Walmart', homedepot: 'The Home Depot', westelm: 'West Elm', cb2: 'CB2', costco: 'Costco', bestbuy: 'Best Buy', etsy: 'Etsy', flexispot: 'FlexiSpot', zinus: 'Zinus', hm: 'H&M', quince: 'Quince', brooklinen: 'Brooklinen', article: 'Article', lowes: 'Lowe’s', overstock: 'Overstock', urbanoutfitters: 'Urban Outfitters', potterybarn: 'Pottery Barn', crateandbarrel: 'Crate & Barrel' };

const ENT = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', times: '×', rdquo: '”', ldquo: '“', prime: '′', Prime: '″', rsquo: '’', ndash: '–', mdash: '—', frac12: '½', frac14: '¼', frac34: '¾' };
export const decode = s => String(s || '')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&([a-z0-9]+);/gi, (m, n) => (n in ENT ? ENT[n] : m));
const clean = s => decode(s).replace(/\s+/g, ' ').trim();

function ldNodes(html) {
  const out = [];
  const walk = n => { if (Array.isArray(n)) n.forEach(walk); else if (n && typeof n === 'object') { out.push(n); if (n['@graph']) walk(n['@graph']); if (n.mainEntity) walk(n.mainEntity); } };
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) { try { walk(JSON.parse(m[1].trim())); } catch (e) { } }
  return out;
}
const isType = (n, t) => [].concat(n['@type'] || []).some(x => String(x).toLowerCase() === t);
function meta(html, key) {
  const k = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = html.match(new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${k}["'][^>]*content=["']([^"']*)["']`, 'i'))
    || html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name|itemprop)=["']${k}["']`, 'i'));
  return m ? clean(m[1]) : '';
}
const num = v => { const n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(/[^0-9.]/g, '')); return isFinite(n) && n > 0 ? n : null; };
function amount(v) {
  if (typeof v === 'number') return v > 0 ? v : null;
  const m = String(v == null ? '' : v).match(/(\d+(?:\.\d+)?)(?:\s+(\d+)\s?\/\s?(\d+))?/);
  return m ? +m[1] + (m[2] && +m[3] ? +m[2] / +m[3] : 0) : null;
}
const qv = v => (v && typeof v === 'object' ? { v: amount(v.value), unit: String(v.unitCode || v.unitText || '').toLowerCase() } : { v: amount(v), unit: /cm/i.test(String(v)) ? 'cmt' : '' });
const toIn = ({ v, unit }) => (v == null ? null : /^(cmt|cm|centim)/.test(unit) ? v / 2.54 : /^(mmt|mm|millim)/.test(unit) ? v / 25.4 : /^(mtr|m$|meter|metre)/.test(unit) ? v * 39.3701 : /^(fot|ft|foot|feet)/.test(unit) ? v * 12 : v);

const LABEL = { l: 'L', length: 'L', long: 'L', w: 'W', width: 'W', wide: 'W', d: 'D', depth: 'D', deep: 'D', h: 'H', height: 'H', high: 'H', tall: 'H' };
const N = String.raw`(\d{1,3}(?:\.\d+)?)(?:[\s-](\d{1,2})\s?\/\s?(\d{1,2}))?\s?([½¼¾])?`;
const U = String.raw`\s?(''|"|”|″|′′|in\.?(?![a-z])|inch(?:es)?|cm|mm|ft\.?|feet|'|’|′)?`;
const PRE = String.raw`(?:\b(l|w|d|h|length|width|depth|height)\s?[:=]?\s?)?`;
const POST = String.raw`(?:\s?\(?(l|w|d|h|length|width|depth|height|long|wide|deep|high|tall)\b\)?)?`;
const PART = PRE + N + U + POST;
const SEP = String.raw`\s?(?:x|×|by)\s?`;
const GROUP = new RegExp(`${PART}${SEP}${PART}(?:${SEP}${PART})?`, 'gi');
const LINE = new RegExp(String.raw`\b(?:overall\s|assembled\s|product\s|item\s)?(width|depth|length|height)\b[^0-9<]{0,28}?${N}${U}`, 'gi');
const FRAC = { '½': 0.5, '¼': 0.25, '¾': 0.75 };

function inchesOf(whole, a, b, glyph, unit, fallback) {
  let v = +whole + (a && b && +b ? +a / +b : 0) + (glyph ? FRAC[glyph] : 0);
  const u = (unit || fallback || '').toLowerCase();
  if (u === 'cm') v /= 2.54; else if (u === 'mm') v /= 25.4; else if (/^(ft|feet|'|’|′)$/.test(u.replace('.', ''))) v *= 12;
  return Math.round(v * 100) / 100;
}

export function findDims(text) {
  const best = { score: 0, parts: null, text: '' }, all = [];
  const consider = (parts, at, raw, bonus) => {
    if (parts.some(p => !(p.v >= 0.2 && p.v <= 132)) || parts.every(p => p.v < 3)) return;
    const before = text.slice(Math.max(0, at - 70), at).toLowerCase();
    let score = parts.length * 2 + parts.filter(p => p.label).length * 2 + bonus;
    if (/dimension|overall|assembled|measure|size|footprint/.test(before)) score += 3;
    if (/package|packag|shipping|carton|box |weight|screen|resolution|pixel|mattress size|fits|compatible|tv /.test(before)) score -= 5;
    if (new Set(parts.map(p => p.label).filter(Boolean)).size !== parts.filter(p => p.label).length) score -= 3;
    score += Math.min(2, Math.max(...parts.map(p => p.v)) / 40);
    if (score > 2) all.push({ score, parts, text: raw.trim().slice(0, 140) });
    if (score > best.score) Object.assign(best, { score, parts, text: raw.trim() });
  };
  for (const m of text.matchAll(GROUP)) {
    const parts = [];
    let unit = '';
    for (let i = 0; i < 3; i++) { const g = m.slice(1 + i * 7, 8 + i * 7); if (g[1] != null && g[5]) unit = g[5]; }
    for (let i = 0; i < 3; i++) {
      const [pre, whole, a, b, glyph, u, post] = m.slice(1 + i * 7, 8 + i * 7);
      if (whole == null) continue;
      parts.push({ v: inchesOf(whole, a, b, glyph, u, unit), label: LABEL[(pre || post || '').toLowerCase()] || '' });
    }
    if (!unit && !parts.some(p => p.label)) continue;
    consider(parts, m.index, m[0], 0);
  }
  const lines = new Map();
  let first = -1, raw = '';
  for (const m of text.matchAll(LINE)) {
    const label = LABEL[m[1].toLowerCase()];
    if (lines.has(label) || !m[6]) continue;
    lines.set(label, inchesOf(m[2], m[3], m[4], m[5], m[6], ''));
    if (first < 0) first = m.index;
    raw += `${m[0]}; `;
  }
  if (lines.size >= 2) consider([...lines].map(([label, v]) => ({ v, label })), first, raw, 1);
  if (!best.parts) return null;
  const seen = new Set(), others = [];
  for (const c of all.sort((a, b) => b.score - a.score)) {
    const k = c.parts.map(p => Math.round(p.v)).join('x');
    if (seen.has(k) || c.parts.length < 2) continue;
    seen.add(k); others.push({ parts: c.parts, text: c.text });
    if (others.length >= 10) break;
  }
  return { parts: best.parts, text: best.text.slice(0, 140), all: others };
}

function textOf(html) {
  const body = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ');
  const data = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).filter(s => /imension|"width"|Width/.test(s) && s.length < 600000)
    .join(' ').replace(/\\u0022|\\"/g, '"').replace(/\\u003c[^\\]*?\\u003e|<[^>]+>/g, ' ').replace(/\\n|\\t|\\r/g, ' ').slice(0, 400000);
  return { body: clean(body), data: decode(data).replace(/\s+/g, ' ') };
}

export function parsePage(html, url, innerText = '') {
  const u = new URL(url), nodes = ldNodes(html);
  let p = nodes.find(n => isType(n, 'product')) || nodes.find(n => isType(n, 'productgroup')) || null;
  if (p && isType(p, 'productgroup') && Array.isArray(p.hasVariant) && p.hasVariant.length) p = { ...p.hasVariant[0], name: p.name || p.hasVariant[0].name, description: p.description };
  const offer = p ? [].concat(p.offers || [])[0] : null;
  const img = v => (!v ? '' : typeof v === 'string' ? v : Array.isArray(v) ? img(v[0]) : v.url || v.contentUrl || '');
  let title = clean(p && p.name) || meta(html, 'og:title') || meta(html, 'twitter:title') || clean((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]);
  title = title.replace(/^Amazon\.com\s?:\s?/i, '').replace(/\s?[:|–-]\s?(Home & Kitchen|Amazon\.com.*|Target|IKEA.*|Wayfair.*|Walmart\.com.*)$/i, '').trim();
  let price = offer ? num(offer.price ?? offer.lowPrice ?? ([].concat(offer.priceSpecification || [])[0] || {}).price) : null;
  if (price == null) price = num(meta(html, 'product:price:amount') || meta(html, 'og:price:amount') || meta(html, 'price'));
  if (price == null) { const m = html.match(/class=["'][^"']*a-offscreen[^"']*["'][^>]*>\s*\$([\d,]+\.\d{2})/) || html.match(/"(?:priceAmount|current_retail|currentPrice|salePrice|price)"\s*:\s*\{?[^{}]{0,40}?"?(\d{1,5}(?:\.\d{1,2})?)"?/); if (m) price = num(m[1].replace(/,/g, '')); }
  let image = img(p && p.image) || meta(html, 'og:image') || meta(html, 'twitter:image')
    || ((html.match(/"hiRes":"(https:[^"]+)"/) || html.match(/data-old-hires="(https:[^"]+)"/) || html.match(/"large":"(https:\/\/m\.media-amazon[^"]+)"/) || [])[1] || '');
  if (image) { try { image = new URL(decode(image), u).href; } catch (e) { image = ''; } }
  const host = u.hostname.replace(/^www\./, ''), key = host.split('.').slice(-2, -1)[0];
  const store = STORES[key] || meta(html, 'og:site_name') || key.charAt(0).toUpperCase() + key.slice(1);
  const color = clean(p && (typeof p.color === 'string' ? p.color : '')) || '';
  const brand = clean(p && p.brand && (p.brand.name || p.brand)) || '';

  let dims = null;
  if (p) {
    const w = toIn(qv(p.width)), d = toIn(qv(p.depth)), h = toIn(qv(p.height));
    if ([w, d, h].filter(v => v != null).length >= 2) dims = { parts: [w != null && { v: w, label: 'W' }, d != null && { v: d, label: 'D' }, h != null && { v: h, label: 'H' }].filter(Boolean), text: 'from the page’s product data' };
  }
  const t = textOf(html), desc = clean(p && p.description);
  let fromText = null;
  for (const src of [innerText, t.body, desc, t.data]) { if (fromText) break; if (src) fromText = findDims(src); }
  if (!dims) dims = fromText;
  else if (fromText) {
    for (const c of [fromText, ...(fromText.all || [])]) for (const part of c.parts) if (part.label && !dims.parts.some(x => x.label === part.label || (part.label === 'L' && x.label === 'D'))) dims.parts.push(part);
    dims.all = fromText.all;
  }
  return { url: u.href, title, price, store, image, color, brand, dims, description: (desc || meta(html, 'og:description') || '').slice(0, 300) };
}

const blocked = (status, html) => status >= 400 || html.length < 4000 || /captcha|robot check|are you a human|access denied|px-captcha|cf-chl|just a moment|unusual traffic|enable javascript to/i.test(html.slice(0, 6000));

async function plain(u) {
  const { answer, url } = await fetchPublic(u, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml', 'accept-language': 'en-US,en;q=0.9' }, signal: AbortSignal.timeout(12000) });
  return { status: answer.status, html: await answer.text(), final: url };
}
async function shopify(u) {
  const m = u.pathname.match(/\/products\/([^/?#]+)/);
  if (!m) return null;
  try {
    const { answer: r } = await fetchPublic(`${u.origin}/products/${m[1]}.js`, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const j = await r.json(), variant = (j.variants || []).find(v => /\bfull\b/i.test(v.title || '')) || (j.variants || [])[0];
    const body = clean(String(j.description || '').replace(/<[^>]+>/g, ' '));
    return { title: j.title + (variant && variant.title && !/default/i.test(variant.title) ? ` (${variant.title})` : ''), price: num((variant ? variant.price : j.price) / 100), image: j.featured_image ? new URL(j.featured_image, u).href : '', dims: findDims(body) };
  } catch (e) { return null; }
}

let browser = null, idle = null;
async function rendered(u) {
  const { chromium } = await import('playwright-core');
  if (!browser) browser = await chromium.launch({ channel: 'chrome', headless: true });
  clearTimeout(idle);
  idle = setTimeout(() => { const b = browser; browser = null; if (b) b.close().catch(() => {}); }, 90000);
  const ctx = await browser.newContext({ userAgent: UA, locale: 'en-US', viewport: { width: 1280, height: 900 } });
  try {
    const page = await ctx.newPage(), known = new Map();
    const isPublic = url => { const { origin } = new URL(url); if (!known.has(origin)) known.set(origin, publicUrl(url).then(() => true, () => false)); return known.get(origin); };
    await ctx.route(/^https?:/, async route => ((await isPublic(route.request().url())) ? route.continue() : route.abort()));
    await page.goto(u.href, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await page.waitForTimeout(2800);
    if (!(await isPublic(page.url()))) throw new Error('Not a public page');
    return { html: await page.content(), text: await page.evaluate(() => (document.body ? document.body.innerText : '')), final: page.url() };
  } finally { await ctx.close().catch(() => {}); }
}

const merge = (a, b) => { const out = { ...a }; for (const k of Object.keys(b || {})) if ((out[k] == null || out[k] === '') && b[k] != null && b[k] !== '') out[k] = b[k]; return out; };

export async function readProduct(raw) {
  const u = await publicUrl(raw);
  let out = { url: u.href, title: '', price: null, store: '', image: '', color: '', dims: null }, via = [], note = '';
  try {
    const r = await plain(u);
    if (!blocked(r.status, r.html)) { out = merge(parsePage(r.html, r.final || u.href), out); via.push('page'); } else note = `The store refused a plain request (${r.status})`;
  } catch (e) { note = 'The store didn’t answer a plain request'; }
  const shop = await shopify(u);
  if (shop) { out = merge(out, shop); via.push('store data'); }
  if (!out.title || out.price == null || !out.dims) {
    try {
      const r = await rendered(u);
      if (!/captcha|robot check|are you a human|access denied/i.test(r.text.slice(0, 1500))) { out = merge(out, parsePage(r.html, r.final || u.href, r.text)); via.push('Chrome'); }
      else note = 'The store asked for a human check, even in Chrome';
    } catch (e) { if (!via.length) note = `Couldn’t open it: ${String(e.message).split('\n')[0]}`; }
  }
  if (!out.store) out.store = u.hostname.replace(/^www\./, '');
  return { ok: !!out.title, ...out, via, note: out.title ? '' : note || 'Nothing readable on that page' };
}
