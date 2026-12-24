import { writeFileSync } from 'node:fs';

const SILL = `
.##############.
.#sssss##sssss#.
.#sssss##sssss#.
.##############.
.#sssss##sssss#.
.#ss.ss##ss.ss#.
.#ss..s##s..ss#.
.#ss........ss#.
.#ss........ss#.
.#sss......sss#.
.#ss........ss#.
.#s..........s#.
################
.........#......
.........###....
................`.trim().split('\n');
const SKY = { base: '#7FBDE4', rim: '#A3D2EF', top: '#DDEFF9', low: '#9CCDEB' }, SCALE = 2.48, EDGE = (64 - 16 * SCALE) / 2;

function rects(letter) {
  const seen = SILL.map(r => [...r].map(() => false)), out = [];
  SILL.forEach((row, y) => [...row].forEach((c, x) => {
    if (c !== letter || seen[y][x]) return;
    let w = 1, h = 1;
    while (SILL[y][x + w] === letter && !seen[y][x + w]) w++;
    while (SILL[y + h] && [...Array(w).keys()].every(i => SILL[y + h][x + i] === letter && !seen[y + h][x + i])) h++;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) seen[y + j][x + i] = true;
    out.push(`M${x} ${y}h${w}v${h}h-${w}z`);
  }));
  return out.join('');
}

const icon = (radius, rim) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<defs>
<linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#141318"/><stop offset="1" stop-color="#060508"/></linearGradient>
<radialGradient id="g" cx="32" cy="64" r="64" gradientTransform="matrix(1 0 0 .62 0 24.32)" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${SKY.base}" stop-opacity=".62"/><stop offset="1" stop-color="${SKY.base}" stop-opacity="0"/></radialGradient>
<linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF" stop-opacity=".22"/><stop offset=".32" stop-color="#FFF" stop-opacity="0"/><stop offset=".52" stop-color="${SKY.rim}" stop-opacity="0"/><stop offset=".9" stop-color="${SKY.rim}"/></linearGradient>
<linearGradient id="w" gradientUnits="userSpaceOnUse" x1="0" y1="1" x2="0" y2="15"><stop offset=".6" stop-color="#FFF"/><stop offset=".82" stop-color="${SKY.top}"/><stop offset="1" stop-color="${SKY.low}"/></linearGradient>
</defs>
<rect width="64" height="64" rx="${radius}" fill="url(#b)"/><rect width="64" height="64" rx="${radius}" fill="url(#g)"/>${rim ? `<rect x=".75" y=".75" width="62.5" height="62.5" rx="${radius - 0.7}" fill="none" stroke="url(#r)" stroke-width="1.5"/>` : ''}
<g transform="translate(${EDGE} ${EDGE}) scale(${SCALE})" shape-rendering="crispEdges"><path fill="${SKY.base}" d="${rects('s')}"/><path fill="url(#w)" d="${rects('#')}"/></g>
</svg>
`;
writeFileSync('public/icon.svg', icon(14.4, true));
