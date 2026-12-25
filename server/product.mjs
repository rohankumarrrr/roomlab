import { dataInches, findDims } from '../src/model/lengths.ts';
import { fetchPublic, publicUrl } from './web.mjs';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const STORES = { amazon: 'Amazon', ikea: 'IKEA', target: 'Target', wayfair: 'Wayfair', walmart: 'Walmart', homedepot: 'The Home Depot', westelm: 'West Elm', cb2: 'CB2', costco: 'Costco', bestbuy: 'Best Buy', etsy: 'Etsy', flexispot: 'FlexiSpot', zinus: 'Zinus', hm: 'H&M', quince: 'Quince', brooklinen: 'Brooklinen', article: 'Article', lowes: 'Lowe’s', overstock: 'Overstock', urbanoutfitters: 'Urban Outfitters', potterybarn: 'Pottery Barn', crateandbarrel: 'Crate & Barrel' };

const ENT = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', times: '×', rdquo: '”', ldquo: '“', prime: '′', Prime: '″', rsquo: '’', ndash: '–', mdash: '—', frac12: '½', frac14: '¼', frac34: '¾', lrm: '', rlm: '', zwnj: '', zwj: '', shy: '' };
const UNSEEN = /[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;
export const decode = s => String(s || '')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&([a-z0-9]+);/gi, (m, n) => (n in ENT ? ENT[n] : m))
  .replace(UNSEEN, '');
const clean = s => decode(s).replace(/\s+/g, ' ').trim();
const CELLS = new Set(['td', 'th', 'dt']), INLINE = new Set(['a', 'abbr', 'b', 'bdi', 'big', 'cite', 'code', 'data', 'em', 'font', 'i', 'img', 'ins', 'label', 'mark', 'q', 's', 'small', 'span', 'strong', 'sub', 'sup', 'svg', 'time', 'u', 'var', 'wbr']);
const tidyRows = text => text.split('\n').map(row => row.replace(/\s+/g, ' ').replace(/^[ |]+|[ |]+$/g, '')).filter(Boolean).join('\n');
const rowsOf = html => tidyRows(decode(html.replace(/\s+/g, ' ').replace(/<\/?([a-z][a-z0-9]*)?[^<>]*>/gi, (_, tag = '') => (CELLS.has(tag.toLowerCase()) ? ' | ' : INLINE.has(tag.toLowerCase()) ? ' ' : '\n'))));
const rowsOfWords = words => { const text = decode(words); return /<[a-z]/i.test(text) ? rowsOf(text) : tidyRows(text); };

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

function textOf(html) {
  const body = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  const data = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).filter(s => /imension|"width"|Width/.test(s) && s.length < 600000)
    .join(' ').replace(/\\u0022|\\"/g, '"').replace(/\\u003c[^\\]*?\\u003e|<[^>]+>/g, ' ').replace(/\\n|\\t|\\r/g, ' ').slice(0, 400000);
  return { body: rowsOf(body), data: decode(data).replace(/\s+/g, ' ') };
}

const UNIT_CODES = { INH: 'in', FOT: 'ft', MMT: 'mm', CMT: 'cm', MTR: 'm' }, MOST_QUOTED = 40, MOST_VARIANTS = 200, SHORTEST_CODE = 4;
const asWritten = v => (v && typeof v === 'object' ? `${v.value ?? ''} ${UNIT_CODES[v.unitCode] || v.unitCode || v.unitText || ''}` : String(v)).trim().slice(0, MOST_QUOTED);

const linksOf = (v, u) => [v.url, v['@id'], ...[].concat(v.offers || []).map(o => o?.url)].filter(a => typeof a === 'string' && a).flatMap(a => { try { return [new URL(decode(a), u)]; } catch (e) { return []; } });
const pathOf = u => u.pathname.replace(/\/$/, '');
function linkedOf(variants, u) {
  const params = new Set(variants.flatMap(v => linksOf(v, u).flatMap(a => [...a.searchParams.keys()])));
  const codes = new Set([...u.searchParams.values(), ...u.pathname.split(/[/-]/)].filter(code => code.length >= SHORTEST_CODE));
  const byLink = variants.filter(v => linksOf(v, u).some(a => pathOf(a) === pathOf(u) && [...params].every(k => a.searchParams.get(k) === u.searchParams.get(k))));
  const byCode = variants.filter(v => [v.sku, v.productID, v.mpn].some(code => codes.has(String(code))));
  return byLink.length === 1 ? byLink[0] : byCode.length === 1 ? byCode[0] : null;
}
function sizeInData(v) {
  const sides = [['W', 'width', v.width], ['D', 'depth', v.depth], ['H', 'height', v.height]].map(([label, side, given]) => ({ label, side, given, inches: dataInches(given) })).filter(s => s.inches != null);
  return sides.length < 2 ? null : { parts: sides.map(({ inches, label }) => ({ v: inches, label })), text: sides.map(({ side, given }) => `${side} ${asWritten(given)}`).join(', ') };
}
const sizeInName = name => { const said = findDims('', name); return said?.parts.length ? { parts: said.parts, text: said.text } : null; };
const variantName = v => [v.name, v.size].filter(x => typeof x === 'string').map(clean).join(', ');
const sameSize = (a, b) => a.parts.length === b.parts.length && a.parts.every((p, i) => p.label === b.parts[i].label && Math.abs(p.v - b.parts[i].v) < 1);
function sizeOfVariants(variants, nameOf, sizeOf) {
  const all = variants.map(v => ({ name: nameOf(v), size: sizeOf(v) })), sized = all.filter(v => v.size), first = sized[0];
  const sizes = sized.map(v => v.size), different = sizes.filter((s, i) => sizes.findIndex(other => sameSize(s, other)) === i);
  return { sizes: different, several: different.length > 1 || (!!first && all.some(v => !v.size && v.name !== first.name)) };
}

const inShop = shop => (!shop || (shop.variant && sizeInName(shop.variant)) ? { sizes: [], several: false } : sizeOfVariants(shop.variants, name => name, sizeInName));
const sizeInShop = ({ fields, sizes }) => findDims(sizes.body, sizes.variant || fields.title, inShop(sizes));

export function parsePage(html, url, innerText = '', shop = null) {
  const u = new URL(url), nodes = ldNodes(html), group = nodes.find(n => isType(n, 'productgroup')) || null, products = nodes.filter(n => isType(n, 'product'));
  const variants = (products.length ? products : [].concat(group?.hasVariant || []).filter(v => v && typeof v === 'object')).slice(0, MOST_VARIANTS), linked = variants.length > 1 ? linkedOf(variants, u) : variants[0];
  let p = linked || variants[0] || group;
  if (p && !products.length && variants.length) p = { ...p, name: group.name || p.name, description: group.description };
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

  const t = textOf(html), desc = clean(p && p.description), pageName = meta(html, 'og:title') || clean((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]);
  const named = shop?.variant || (linked ? variantName(linked) : group?.name && clean(group.name)) || (variants.length > 1 ? pageName : title);
  const own = linked || !variants.length ? sizeInData({ ...group, ...linked }) : null, data = own ? { sizes: [own], several: false } : sizeOfVariants(variants, variantName, v => sizeInData(v) || sizeInName(variantName(v)));
  const listed = inShop(shop);
  const dims = findDims([innerText.replace(UNSEEN, '').replace(/\t/g, ' | '), t.body, shop?.body, rowsOfWords(String(p?.description || '')), variants.length > 1 ? '' : t.data], named, { sizes: [...data.sizes, ...listed.sizes], several: data.several || listed.several });
  return { url: u.href, title, price, store, image, color, brand, dims, description: (desc || meta(html, 'og:description') || '').slice(0, 300) };
}

const blocked = (status, html) => status >= 400 || html.length < 4000 || /captcha|robot check|are you a human|access denied|px-captcha|cf-chl|just a moment|unusual traffic|enable javascript to/i.test(html.slice(0, 6000));

async function plain(u) {
  const { answer, url } = await fetchPublic(u, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml', 'accept-language': 'en-US,en;q=0.9' }, signal: AbortSignal.timeout(12000) });
  return { status: answer.status, html: await answer.text(), final: url };
}
export function shopifyProduct(j, u) {
  const all = (j.variants || []).slice(0, MOST_VARIANTS), linked = all.length === 1 ? all[0] : all.find(v => String(v.id) === u.searchParams.get('variant')), variant = linked || all.find(v => /\bfull\b/i.test(v.title || '')) || all[0];
  const named = v => j.title + (v && v.title && !/default/i.test(v.title) ? ` (${v.title})` : '');
  return {
    fields: { title: named(variant), price: num((variant ? variant.price : j.price) / 100), image: j.featured_image ? new URL(j.featured_image, u).href : '' },
    sizes: { variant: linked ? named(linked) : '', variants: all.map(named), body: rowsOfWords(String(j.description || '')) },
  };
}
async function shopify(u) {
  const m = u.pathname.match(/\/products\/([^/?#]+)/);
  if (!m) return null;
  try {
    const { answer: r } = await fetchPublic(`${u.origin}/products/${m[1]}.js`, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    return shopifyProduct(await r.json(), u);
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

const merge = (a, b) => { const out = { ...a, dims: a.dims?.parts.length || !b?.dims?.parts.length ? a.dims : b.dims }; for (const k of Object.keys(b || {})) if ((out[k] == null || out[k] === '') && b[k] != null && b[k] !== '') out[k] = b[k]; return out; };

export async function readProduct(raw) {
  const u = await publicUrl(raw);
  let out = { url: u.href, title: '', price: null, store: '', image: '', color: '', dims: null }, page = null, via = [], note = '';
  try {
    page = await plain(u);
    if (blocked(page.status, page.html)) { note = `The store refused a plain request (${page.status})`; page = null; }
  } catch (e) { note = 'The store didn’t answer a plain request'; }
  const shop = await shopify(u);
  if (page) { out = merge(parsePage(page.html, page.final || u.href, '', shop?.sizes), out); via.push('page'); }
  if (shop) { out = merge(out, page ? shop.fields : { ...shop.fields, dims: sizeInShop(shop) }); via.push('store data'); }
  if (!out.title || out.price == null || !out.dims) {
    try {
      const r = await rendered(u);
      if (!/captcha|robot check|are you a human|access denied/i.test(r.text.slice(0, 1500))) { out = merge(out, parsePage(r.html, r.final || u.href, r.text, shop?.sizes)); via.push('Chrome'); }
      else note = 'The store asked for a human check, even in Chrome';
    } catch (e) { if (!via.length) note = `Couldn’t open it: ${String(e.message).split('\n')[0]}`; }
  }
  if (!out.store) out.store = u.hostname.replace(/^www\./, '');
  return { ok: !!out.title, ...out, via, note: out.title ? '' : note || 'Nothing readable on that page' };
}
