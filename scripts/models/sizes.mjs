import { parsePage, shopifyProduct } from '../../server/product.mjs';
import { findDims } from '../../src/model/lengths.ts';
import { isItsOwn, mixedPages } from './mixed.mjs';
import { PAGES, asHtml } from './pages.mjs';
import { isRight, writtenSizes } from './written.mjs';

const FEET_AND_INCHES = {
  [`5'3" x 7'6"`]: '63 x 90',
  [`5' 3" x 7' 6"`]: '63 x 90',
  [`5'3"x7'6"`]: '63 x 90',
  [`5′3″ × 7′6″`]: '63 x 90',
  [`5’3” x 7’6”`]: '63 x 90',
  [`5'3'' x 7'6''`]: '63 x 90',
  [`5'3 x 7'6`]: '63 x 90',
  [`5'-0" x 7'-6"`]: '60 x 90',
  [`5' - 3" x 7' - 6"`]: '63 x 90',
  [`5 ft 3 in x 7 ft 6 in`]: '63 x 90',
  [`5ft3in x 7ft6in`]: '63 x 90',
  [`7 ft. 10 in. x 10 ft. 3 in.`]: '94 x 123',
  [`5-ft 3-in x 7-ft 6-in`]: '63 x 90',
  [`5 feet 3 inches by 7 feet 6 inches`]: '63 x 90',
  [`7'10" x 10'3"`]: '94 x 123',
  [`2'6" x 8'`]: '30 x 96',
  [`8' x 10'6"`]: '96 x 126',
  [`5' 3 1/2" x 7' 6-1/2"`]: '63.5 x 90.5',
  [`5'3½" x 7'6.5"`]: '63.5 x 90.5',
  [`5'3" W x 7'6" L`]: 'W63 x L90',
  [`W 5'3" x L 7'6"`]: 'W63 x L90',
  [`Width: 5'3" Length: 7'6"`]: 'W63 x L90',
  [`Area rug, 5'3" x 7'6" (63" x 90")`]: '63 x 90',
};
const FEET = {
  [`5' x 8'`]: '60 x 96',
  [`5'x8'`]: '60 x 96',
  [`5 x 8 ft`]: '60 x 96',
  [`5 ft. x 8 ft.`]: '60 x 96',
  [`5 feet x 8 feet`]: '60 x 96',
  [`5-ft x 8-ft`]: '60 x 96',
  [`5 foot by 8 foot`]: '60 x 96',
  [`2.5' x 8'`]: '30 x 96',
};
const INCHES = {
  [`60"W x 30"D x 29.5"H`]: 'W60 x D30 x H29.5',
  [`Item Dimensions D x W x H 5.51"D x 5.51"W x 7.48"H`]: 'D5.51 x W5.51 x H7.48',
  [`Dimensions: W x D x H: W 60" x D 30" x H 29"`]: 'W60 x D30 x H29',
  [`29.5''H x 60''W x 30''D`]: 'H29.5 x W60 x D30',
  [`W 60" x D 30" x H 29"`]: 'W60 x D30 x H29',
  [`60 in. W x 30 in. D x 29 in. H`]: 'W60 x D30 x H29',
  [`60-in W x 30-in D x 29-in H`]: 'W60 x D30 x H29',
  [`90" L x 63" W`]: 'L90 x W63',
  [`7.5 x 5.3 x 10.2 inches`]: '7.5 x 5.3 x 10.2',
  [`31.5" W x 12" D x 47.2" H`]: 'W31.5 x D12 x H47.2',
  [`55" W x 76" L`]: 'W55 x L76',
  [`30 1/2" x 20 3/4"`]: '30.5 x 20.75',
  [`30-1/2" x 20¾"`]: '30.5 x 20.75',
  [`30 1⁄2" x 20⅜"`]: '30.5 x 20.38',
  [`48" x 12" x 3/4"`]: '48 x 12 x 0.75',
  [`24" x 36" x 1/8"`]: '24 x 36 x 0.13',
  [`3/4" x 36"`]: '0.75 x 36',
  [`60x30in`]: '60 x 30',
  [`60inx30in`]: '60 x 30',
  [`60*30*29 inches`]: '60 x 30 x 29',
  [`60 by 30 inches`]: '60 x 30',
  [`Length: 80 3/4 " Width: 56 1/4 " Height: 41 3/8 "`]: 'L80.75 x W56.25 x H41.38',
  [`Overall width: 19 5/8 in, depth: 18 7/8 in, height: 20 7/8 in`]: 'W19.63 x D18.88 x H20.88',
  [`1 Full/Queen duvet cover (86 x 86 in) and 2 Queen pillowcases (20 x 30 in); no insert`]: '86 x 86',
  [`1 duvet cover (92 x 96 in) and 2 standard shams (20 x 26 in); no insert`]: '92 x 96',
  [`1 duvet cover (94 x 90 in) and 2 standard shams (26 x 20 in); no insert`]: '94 x 90',
  [`Black,60 x 30 in`]: '60 x 30',
  [`Dimensions 24 x 18 x 30 in. Package dimensions 40 x 30 x 10 in`]: '24 x 18 x 30',
  [`Height: 18 in Width: 7 in Cord length: 6 ft`]: 'H18 x W7',
};
const METRIC = {
  [`160 x 230 cm`]: '62.99 x 90.55',
  [`160x230cm`]: '62.99 x 90.55',
  [`160cmx230cm`]: '62.99 x 90.55',
  [`160 cm x 230 cm`]: '62.99 x 90.55',
  [`160 centimetres x 230 centimetres`]: '62.99 x 90.55',
  [`W80 x D40 x H120 cm`]: 'W31.5 x D15.75 x H47.24',
  [`80,5 x 40,2 cm`]: '31.69 x 15.83',
  [`Width: 80 cm Depth: 40 cm Height: 120 cm`]: 'W31.5 x D15.75 x H47.24',
  [`800 x 400 mm`]: '31.5 x 15.75',
  [`900 x 400 x 2 mm`]: '35.43 x 15.75 x 0.08',
  [`1200 x 600 x 750 mm`]: '47.24 x 23.62 x 29.53',
  [`1200mm x 600mm x 750mm`]: '47.24 x 23.62 x 29.53',
  [`160 x 230 cm. Sample: W 100 x H 100 x D 3 mm`]: '62.99 x 90.55',
  [`1,200 mm x 600 mm`]: '47.24 x 23.62',
  [`W1200 x D600 x H750 mm`]: 'W47.24 x D23.62 x H29.53',
  [`Width: 1200 mm Depth: 600 mm`]: 'W47.24 x D23.62',
  [`1.2 m x 0.6 m`]: '47.24 x 23.62',
  [`1.2 x 0.6 m`]: '47.24 x 23.62',
  [`1,2 m x 0,6 m`]: '47.24 x 23.62',
  [`2m x 3m`]: '78.74 x 118.11',
  [`2 metres x 3 metres`]: '78.74 x 118.11',
  [`Width: 1.2 m Depth: 0.6 m`]: 'W47.24 x D23.62',
  [`Height: 45 cm Width: 20 cm Cable length: 1.8 m`]: 'H17.72 x W7.87',
};
const SHOPS = {
  [`140,9 by 166,8 cm`]: '55.47 x 65.67',
  [`2000 by 800 by 750 mm`]: '78.74 x 31.5 x 29.53',
  [`5‘3“ x 7‘6“`]: '63 x 90',
  [`5´3´´ x 7´6´´`]: '63 x 90',
  [`5' 3 x 7' 6`]: '63 x 90',
  [`5'3 x 7'6 2-Pack`]: '63 x 90',
  [`5' x 8' 2-Pack`]: '60 x 96',
  [`Area Rug 5' x 8' 100% Cotton`]: '60 x 96',
  [`7 ft.6 in. x 5 ft.3 in.`]: '90 x 63',
  [`.75 in x 30 in`]: '0.75 x 30',
  [`80W x 40D x 120H cm`]: 'W31.5 x D15.75 x H47.24',
  [`47.2 L x 23.6 W x 29.5 H inches`]: 'L47.2 x W23.6 x H29.5',
  [`60 x 30 x 29 (in)`]: '60 x 30 x 29',
  [`60 cm (23.6") x 40 cm (15.7")`]: '23.62 x 15.75',
  [`W: 48" D: 24" H: 30"`]: 'W48 x D24 x H30',
  [`Width (cm): 60 Depth (cm): 40`]: 'W23.62 x D15.75',
  [`Set of 2 18 x 18 in`]: '18 x 18',
  [`60 x 40 cm high quality`]: '23.62 x 15.75',
  [`60 x 48 in L-shaped desk`]: '60 x 48',
  [`55"W x 28"D x 28.5"-47"H`]: 'W55 x D28',
  [`Package dimensions: 40 x 30 x 10 in. Product dimensions: 24 x 18 x 30 in`]: '24 x 18 x 30',
  [`Shipping weight 24 lbs Dimensions 48 x 24 in`]: '48 x 24',
  [`Seat size: 18 x 17 in. Overall: 25 x 26 x 40 in`]: '25 x 26 x 40',
  [`Seat width 18 in Overall width 25 in Depth 26 in`]: 'W25 x D26',
  [`Length: 79 1/2 " Width: 58 5/8 " Footboard height: 15 " Headboard height: 39 3/8 "`]: 'L79.5 x W58.63 x H39.38',
};
const HEADINGS = {
  [`Item Dimensions L x W x H 24 x 18 x 30 inches`]: 'L24 x W18 x H30',
  [`Assembled Product Dimensions (L x W x H) 24.00 x 18.00 x 30.00 Inches`]: 'L24 x W18 x H30',
  [`Dimensions (H x W x D): 30 x 20 x 10 in`]: 'H30 x W20 x D10',
  [`Dimensions (HxWxD): 30 x 20 x 10 inches`]: 'H30 x W20 x D10',
  [`Dimensions H x W x D: 30" x 20" x 10"`]: 'H30 x W20 x D10',
  [`30 x 20 x 10 in (H x W x D)`]: 'H30 x W20 x D10',
  [`30 x 20 x 10 in. H x W x D`]: 'H30 x W20 x D10',
  [`Height x Width x Depth: 72 x 36 x 14 in`]: 'H72 x W36 x D14',
  [`Width/Depth/Height: 24 x 18 x 30 in`]: 'W24 x D18 x H30',
  [`Dimensions (height, width, depth) 30 x 24 x 18 in`]: 'H30 x W24 x D18',
  [`WDH 24 x 18 x 30 in`]: 'W24 x D18 x H30',
  [`Size:47.2*23.6*29.5in(L*W*H)`]: 'L47.2 x W23.6 x H29.5',
  [`H x W: 36 x 24 in poster`]: 'H36 x W24',
  [`Model E7 W x D: 48 x 24 in`]: 'W48 x D24',
  [`Qty 2 (H x W): 36 x 24 in`]: 'H36 x W24',
  [`Dimensions (W x D x H): 24"W x 18"D x 30"H`]: 'W24 x D18 x H30',
  [`Package Dimensions (L x W x H): 40 x 20 x 5 in Product Dimensions (W x D x H): 24 x 18 x 30 in`]: 'W24 x D18 x H30',
};
const IN_BOTH_UNITS = {
  [`W 120cm/47.2in x D 60cm/23.6in`]: 'W47.24 x D23.62',
  [`W120cm (47.2") x D60cm (23.6")`]: 'W47.24 x D23.62',
  [`W: 32.6 inxD: 16.6 inxH: 21.6 in`]: 'W32.6 x D16.6 x H21.6',
  [`Width: 24 in / 61 cm Depth: 18 in / 46 cm`]: 'W24 x D18',
  [`5'3" x 7'7" / 160 x 230 cm`]: '63 x 91',
};
const NOT_NAMED_FOR_CERTAIN = [
  'Dimensions (W x D x H): 24"D x 18"W x 30"H', '(W x D x H): 24 x 18 in', 'Dimensions are listed H x W x D. Overall: 30 x 24 x 18 in', 'HxBxT 120x80x40 cm', 'B 80 x T 40 x H 120 cm', '80 x 40 x 120 cm (B x T x H)', 'W x H x T: 24 x 36 x 1 in', '24" x 18" x T30"',
  'Ø 40 x 60 cm', 'dia. 18 in x 22 in', 'Size (Diameter x Height): 18 x 22 in', '40 cm diameter x 60 cm H', 'D: 30 x 20 x 10 in', '24 in/30 in x 18 in',
  '11x14 matted to 8x10 in', 'Folded: 24 x 4 x 30 in', 'Viewable area 23.5 x 13.2 in', 'Under-desk clearance 40"W x 26"H', 'Packed: 40 x 20 x 5 in', 'Hole spacing 3 x 3 in', 'Accommodates 60 x 36 in', 'Box 1: 40 x 20 x 5 in',
];
const NOT_CERTAIN = [
  'Pack of 2,60 x 40 cm', '30x40,50x70 cm', 'Set of 2,800 x 400 mm', '52x82/95x75 in', '5x7/8x10 in', '1.200 mm x 600 mm', '1 577 mm x 2 532 mm', '1 200 x 600 mm', '31,5" x 12"', '160 x 230 cm x 2', '2 x 60 x 40 cm', 'W80 x D40 x H120',
  `5'3 x 7'6 ft`, `Width 5' 10 Length 7' 10`, '5 x 8 ft 1 in thick', `5' x 8' 1" thick`, `5.10' x 7'`, `5.11' x 8'`, 'Rug 8 x 10 in Grey', '24-36 x 48 in', 'the "30 x 40" size', `"width":"48","height":"30"`,
  'Height: 45 cm Length of cable: 1.8 m', 'Package dimensions: 40 x 30 x 10 in', 'Package Dimensions: Width: 60 in. Depth: 40 in. Height: 10 in.', 'Mattress size 54 x 75 in', 'Print for 20 x 30 in frames', 'Holds up to 60 x 80 in',
];
const NO_SIZE = [
  '2 x 3 footrest', '4 x 100 W bulbs', 'HDMI 2.1 x 2 m', 'USB 3.0 x 1.5 m', '2 x 6 ft HDMI cable', 'Covers 60 x 40 cm²', '$60 x 2',
  'Frame is slightly smaller than a full mattress (54 x 75)', 'Standing desk 63 x 31', '1920 x 1080', 'Comes with 2 x 3 m cables', 'Rated 4.6 from 138 reviews', 'Canvas drop cloth, 9 ft x 12 ft',
  `"width":"1200","height":"1200"`, `Assembly takes 5' and 3 people`,
];
const PRODUCT_DATA = [
  [{ width: '800 mm', height: '1200 mm' }, 'W31.5 x H47.24'],
  [{ width: '1,200 mm', height: '800mm' }, 'W47.24 x H31.5'],
  [{ width: '1200.00 mm', height: '800.0 mm' }, 'W47.24 x H31.5'],
  [{ width: '31.5 in (80 cm)', height: '80 cm (31.5 in)' }, 'W31.5 x H31.5'],
  [{ width: '1.2 m', height: '0.75 metres' }, 'W47.24 x H29.53'],
  [{ width: '7 ft', height: '3 ft' }, 'W84 x H36'],
  [{ width: `5'3"`, depth: `7'6"` }, 'W63 x D90'],
  [{ width: '5 ft 3 in', depth: '7 ft. 6 in.' }, 'W63 x D90'],
  [{ width: '80 cm', height: '120 cm' }, 'W31.5 x H47.24'],
  [{ width: '31 1/2 inches', height: `47.25"` }, 'W31.5 x H47.25'],
  [{ width: '31.5', height: '47.25' }, 'no size'],
  [{ width: 31.5, depth: 12, height: 47.25 }, 'no size'],
  [{ width: '1200', height: '0' }, 'no size'],
  [{ width: { value: 80, unitCode: 'XYZ' }, height: { value: 120 } }, 'no size'],
  [{ width: '0 cm', height: '80 cm', depth: '40 cm' }, 'D15.75 x H31.5'],
  [{ width: '400 in', height: '30 in', depth: '20 in' }, 'D20 x H30'],
  [{ width: { value: '1,200', unitCode: 'MMT' }, height: { value: '800', unitCode: 'MMT' } }, 'W47.24 x H31.5'],
  [{ width: { value: 800, unitCode: 'MMT' }, height: { value: '1200', unitCode: 'MMT' } }, 'W31.5 x H47.24'],
  [{ width: { value: 80, unitText: 'cm' }, height: { value: 1.2, unitCode: 'MTR' } }, 'W31.5 x H47.24'],
  [{ width: { value: 7, unitCode: 'FOT' }, height: { value: 36, unitCode: 'INH' } }, 'W84 x H36'],
  [{ width: { value: '800 mm' }, height: { value: '1.2 m' } }, 'W31.5 x H47.24'],
];

const written = dims => (dims ? dims.parts.map(p => `${p.label}${Math.round(p.v * 100) / 100}`).join(' x ') : 'no size');
const page = (data, body = '') => `<title>Rug</title><script type="application/ld+json">${JSON.stringify({ '@type': 'Product', name: 'Rug', ...data })}</script><p>${body.replaceAll('"', '&quot;')}</p>`;
const offered = dims => dims?.all[0] ?? null;
const readPage = (data, body) => written(offered(parsePage(page(data, body), 'https://shop.test/rug').dims));

const broken = [];
let ran = 0;
const expect = (what, saw, right) => { ran++; if (saw !== right) broken.push(`${what} should read ${right}, not ${saw}`); };
for (const [text, right] of Object.entries({ ...FEET_AND_INCHES, ...FEET, ...INCHES, ...METRIC, ...SHOPS, ...HEADINGS, ...IN_BOTH_UNITS })) {
  expect(text, readPage({}, text), right);
}
for (const text of [...NO_SIZE, ...NOT_CERTAIN, ...NOT_NAMED_FOR_CERTAIN]) expect(text, readPage({}, text), 'no size');
for (const [data, right] of PRODUCT_DATA) expect(`product data ${JSON.stringify(data)}`, readPage(data), right);
expect('product data in mm beside the same size in the page’s text', readPage({ width: '800 mm', height: '1200 mm' }, '31.5" W x 12" D x 47.2" H'), 'W31.5 x H47.24 x D12');
expect('product data with no unit beside a size in the page’s text', readPage({ width: 80, height: 120 }, '80 x 40 x 120 cm'), '31.5 x 15.75 x 47.24');
expect('a depth in the page’s text that belongs to something else', readPage({ width: '80 cm', height: '120 cm' }, 'Tray 10" W x 6" D x 2" H'), 'W31.5 x H47.24');

const filled = dims => (dims?.parts.length ? written(dims) : 'blank');
for (const [name, { right, offers, url = 'https://shop.test/thing', inner = '', ...page }] of Object.entries(PAGES)) {
  const { dims } = parsePage(inner ? `<title>${page.title}</title>` : asHtml(page), url, inner);
  expect(`the page with ${name}`, filled(dims), right);
  if (offers) expect(`the choices on the page with ${name}`, (dims?.all || []).map(size => written({ parts: size.parts })).join(', '), offers);
}
const RUG = { title: 'Tessa Rug', price: 12900, description: "<p>Hand-woven.</p><p>Size: 4' x 6'</p>", variants: [{ id: 11, title: "4' x 6'", price: 12900 }, { id: 22, title: "5' x 8'", price: 15900 }, { id: 33, title: 'Custom', price: 19900 }] };
for (const [link, right] of [['?variant=11', '48 x 72'], ['?variant=22', '60 x 96'], ['?variant=33', 'blank'], ['', 'blank']]) {
  const url = new URL(`https://shop.test/products/rug${link}`), shop = shopifyProduct(RUG, url);
  expect(`a rug in three sizes, linked with ${link || 'none chosen'}`, filled(parsePage(`<title>Tessa Rug</title>${RUG.description}`, url.href, '', shop.sizes).dims), right);
}
const asked = findDims('Shown with the Orla lamp, 12 x 11 x 22 in', 'Side table');
expect('the words before a size nobody claims', `${filled(asked)}, offered with “${asked.all[0].before}”`, 'blank, offered with “Shown with the Orla lamp,”');

const QUICK = process.argv.includes('--quick'), MADE_UP = QUICK ? 60000 : 300000, SEEDS = [1, 2, 3], MOST_BLANK = 0.12, MOST_SHOWN = 12;
const tally = { right: 0, blank: 0, wrong: 0 };
for (const seed of SEEDS) for (const made of writtenSizes(MADE_UP / SEEDS.length, seed)) {
  const dims = offered(findDims(made.text)), saw = dims ? (isRight(dims, made) ? 'right' : 'wrong') : made.right ? 'blank' : 'right';
  tally[saw]++;
  if (saw === 'wrong') broken.push(`${made.text} should read ${made.right ? `${written({ parts: made.right })} or no size` : 'no size'}, not ${written(dims)}`);
}
const total = tally.right + tally.blank + tally.wrong, share = n => `${((100 * n) / total).toFixed(1)}%`;
if (tally.blank / total > MOST_BLANK) broken.push(`${share(tally.blank)} of made-up sizes read as no size, over ${MOST_BLANK * 100}%. The reader leaves out what it could read`);

const MIXED = QUICK ? 20000 : 100000, MOST_WRONG_IN_ONE_LINE = 0.01, LEAST_FOUND = 0.8;
const whose = { right: 0, blank: 0, wrong: 0, said: 0, found: 0, inOneLine: 0, wrongInOneLine: 0 };
for (const { title, text, own, said, inRows } of mixedPages(MIXED, SEEDS[0])) {
  const dims = findDims(text, title), saw = !dims?.parts.length ? 'blank' : isItsOwn(dims.parts, own) ? 'right' : 'wrong';
  whose[saw]++;
  if (said) { whose.said++; if (saw === 'right') whose.found++; }
  if (!inRows) { whose.inOneLine++; if (saw === 'wrong') whose.wrongInOneLine++; }
  if (inRows && saw === 'wrong') broken.push(`${JSON.stringify(text)} should read ${own.join(' x ')} or blank, not ${written(dims)}`);
}
const ofPages = (n, all) => `${((100 * n) / all).toFixed(1)}%`;
if (whose.wrongInOneLine / whose.inOneLine > MOST_WRONG_IN_ONE_LINE) broken.push(`${ofPages(whose.wrongInOneLine, whose.inOneLine)} of pages run into one line give another thing’s size, over ${MOST_WRONG_IN_ONE_LINE * 100}%`);
if (whose.found / whose.said < LEAST_FOUND) broken.push(`only ${ofPages(whose.found, whose.said)} of pages that say the product’s size have it read, under ${LEAST_FOUND * 100}%`);

const EVERY_LETTER_NEW = String.fromCharCode(...Array.from({ length: 20000 }, (_, i) => 0x4e00 + i));
const HOSTILE_LENGTH = 200 * 1024, HANGS_MS = 5000, HOSTILE = ['Dimensions: 10 x 20 in ', 'Dimensions: 10 x 20 in\n', '10 x 20 in foo\n', 'Width: 10 in\nDepth: 12 in\n', 'Package\n', 'Seat 1 ', 'foo | ', 'Alto x ', 'similar ', 'overall\nWidth\n', '1', '1,', '1 ', '1/', '1/2', '10 x ', '10-', '10 to ', "5'3", "5' 3 x ", '10 cm x ', '10 cm (', '10 cm/10 in ', 'Width: 10 cm ', 'W: ', 'W x ', 'HxWxD', '10 W x ', '"', '½', 'x', ' ', 'in ', 'by ', EVERY_LETTER_NEW];
let slowest = 0;
for (const bit of HOSTILE) {
  const text = bit.repeat(HOSTILE_LENGTH / bit.length), before = process.cpuUsage();
  findDims(text, text);
  const { user, system } = process.cpuUsage(before), ms = (user + system) / 1000;
  slowest = Math.max(slowest, ms);
  if (ms > HANGS_MS) broken.push(`200 KB of “${bit.slice(0, 20)}” keeps this computer busy for ${(ms / 1000).toFixed(1)} s`);
}
if (broken.length) { console.error(`sizes model: ${broken.length} broken\n${broken.slice(0, MOST_SHOWN).map(b => `  ${b}`).join('\n')}`); process.exit(1); }
console.log(`sizes model: ${ran} sizes shops write read as the size they say, or as none when that isn’t certain. Of ${total.toLocaleString('en-US')} made up, ${share(tally.right)} read right, ${share(tally.blank)} read as no size and none read wrong. Of ${MIXED.toLocaleString('en-US')} made-up pages with other things’ sizes on them, ${ofPages(whose.right, MIXED)} fill in the product’s, ${ofPages(whose.blank, MIXED)} are left blank and ${((100 * whose.wrong) / MIXED).toFixed(2)}% take another thing’s, all in text run into one line. 200 KB of the worst text takes ${slowest.toFixed(0)} ms.`);
