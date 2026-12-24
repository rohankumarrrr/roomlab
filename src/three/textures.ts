import * as THREE from 'three';

const store = new Map<string, any>();
const memo = <T>(key: string, make: () => T): T => { if (!store.has(key)) store.set(key, make()); return store.get(key); };
const rng = (seed: number) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const smooth = (t: number) => t * t * (3 - 2 * t);
const toSrgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

function lattice(w: number, h: number, cx: number, cy: number, seed: number): Float32Array {
  const r = rng(seed), g = new Float32Array(cx * cy), out = new Float32Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = r();
  for (let y = 0; y < h; y++) {
    const fy = (y / h) * cy, y0 = Math.floor(fy), ty = smooth(fy - y0), ya = (y0 % cy) * cx, yb = ((y0 + 1) % cy) * cx;
    for (let x = 0; x < w; x++) {
      const fx = (x / w) * cx, x0 = Math.floor(fx), tx = smooth(fx - x0), xa = x0 % cx, xb = (x0 + 1) % cx;
      out[y * w + x] = (g[ya + xa] * (1 - tx) + g[ya + xb] * tx) * (1 - ty) + (g[yb + xa] * (1 - tx) + g[yb + xb] * tx) * ty;
    }
  }
  return out;
}
function mixFields(w: number, h: number, parts: [Float32Array, number][]): Float32Array {
  const out = new Float32Array(w * h);
  let total = 0;
  for (const [, k] of parts) total += Math.abs(k);
  for (const [f, k] of parts) for (let i = 0; i < out.length; i++) out[i] += (f[i] * k) / total;
  return out;
}

function canvasOf(w: number, h: number, fill: (i: number, px: Uint8ClampedArray, o: number) => void): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d')!, img = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) { fill(i, img.data, i * 4); img.data[i * 4 + 3] = 255; }
  ctx.putImageData(img, 0, 0);
  return cv;
}
function texture(cv: HTMLCanvasElement, tileU: number, tileV: number, srgb: boolean): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.repeat.set(1 / tileU, 1 / tileV);
  return t;
}
function normalMap(hf: Float32Array, w: number, h: number, depth: number, tileU: number, tileV: number): THREE.CanvasTexture {
  return texture(canvasOf(w, h, (i, px, o) => {
    const x = i % w, y = (i / w) | 0;
    const dx = (hf[y * w + ((x + 1) % w)] - hf[y * w + ((x + w - 1) % w)]) * 0.5 * depth;
    const dy = (hf[((y + 1) % h) * w + x] - hf[((y + h - 1) % h) * w + x]) * 0.5 * depth;
    const l = Math.hypot(dx, dy, 1);
    // canvas rows run down while v runs up, so the y slope flips
    px[o] = 127.5 - (dx / l) * 127.5; px[o + 1] = 127.5 + (dy / l) * 127.5; px[o + 2] = 127.5 + (1 / l) * 127.5;
  }), tileU, tileV, false);
}
function shadeMap(f: Float32Array, w: number, h: number, low: number, tileU: number, tileV: number): { map: THREE.CanvasTexture; mean: number } {
  let max = 0, sum = 0;
  for (let i = 0; i < f.length; i++) max = Math.max(max, f[i]);
  const cv = canvasOf(w, h, (i, px, o) => {
    const v = low + (1 - low) * (f[i] / max);
    sum += v;
    px[o] = px[o + 1] = px[o + 2] = Math.round(toSrgb(v) * 255);
  });
  const map = texture(cv, tileU, tileV, true);
  map.userData.mean = sum / f.length;
  return { map, mean: sum / f.length };
}

export function bakeMeanIntoColour(m: THREE.MeshStandardMaterial) {
  if (m.map && m.map.userData.mean) { m.color.multiplyScalar(m.map.userData.mean); m.map = null; }
}
function greyMap(f: Float32Array, w: number, h: number, lo: number, hi: number, tileU: number, tileV: number): THREE.CanvasTexture {
  // roughness lives in the green channel, metalness in blue
  return texture(canvasOf(w, h, (i, px, o) => { const v = Math.round((lo + (hi - lo) * f[i]) * 255); px[o] = px[o + 1] = v; px[o + 2] = 255; }), tileU, tileV, false);
}

export interface Surface { map?: THREE.Texture; mean: number; normalMap?: THREE.Texture; normalScale?: number; roughnessMap?: THREE.Texture }

export const carpet = (): Surface => memo('carpet', () => {
  const n = 512, tile = 30;
  const tufts = lattice(n, n, 256, 256, 3), fine = lattice(n, n, 512, 512, 5), lay = lattice(n, n, 5, 5, 9), lay2 = lattice(n, n, 13, 13, 11);
  const shade = shadeMap(mixFields(n, n, [[tufts, 0.5], [fine, 0.32], [lay, 0.1], [lay2, 0.08]]), n, n, 0.7, tile, tile);
  return { ...shade, normalMap: normalMap(mixFields(n, n, [[tufts, 0.7], [fine, 0.3]]), n, n, 5, tile, tile), normalScale: 0.9 };
});
export const orangePeel = (): Surface => memo('peel', () => {
  const n = 512, tile = 14;
  const f = mixFields(n, n, [[lattice(n, n, 56, 56, 21), 0.6], [lattice(n, n, 110, 110, 23), 0.3], [lattice(n, n, 9, 9, 25), 0.1]]);
  return { mean: 1, normalMap: normalMap(f, n, n, 2.2, tile, tile), normalScale: 0.5 };
});
export const wood = (): Surface => memo('wood', () => {
  const w = 1024, h = 256, tu = 44, tv = 11;
  const f = mixFields(w, h, [[lattice(w, h, 3, 22, 31), 0.34], [lattice(w, h, 5, 64, 33), 0.3], [lattice(w, h, 9, 128, 35), 0.2], [lattice(w, h, 64, 256, 37), 0.16]]);
  const shade = shadeMap(f, w, h, 0.56, tu, tv);
  return { ...shade, normalMap: normalMap(f, w, h, 1.6, tu, tv), normalScale: 0.35, roughnessMap: greyMap(f, w, h, 0.82, 1, tu, tv) };
});
export const embossed = (): Surface => memo('embossed', () => {
  const w = 256, h = 1024, tu = 9, tv = 36;
  const f = mixFields(w, h, [[lattice(w, h, 40, 4, 41), 0.5], [lattice(w, h, 96, 9, 43), 0.5]]);
  return { mean: 1, normalMap: normalMap(f, w, h, 1.4, tu, tv), normalScale: 0.4 };
});
export const wrinkled = (): Surface => memo('wrinkled', () => {
  const n = 512, tile = 34;
  const a = lattice(n, n, 5, 7, 51), b = lattice(n, n, 11, 15, 53), c = lattice(n, n, 26, 30, 55), d = lattice(n, n, 220, 220, 57);
  const f = new Float32Array(n * n);
  for (let i = 0; i < f.length; i++) f[i] = Math.abs(a[i] - 0.5) * 1.1 + Math.abs(b[i] - 0.5) * 0.55 + c[i] * 0.16 + d[i] * 0.02;
  return { mean: 1, normalMap: normalMap(f, n, n, 9, tile, tile), normalScale: 0.6 };
});
export const woven = (): Surface => memo('woven', () => {
  const n = 256, tile = 3, threads = 32;
  const f = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x / n) * threads, v = (y / n) * threads, over = (Math.floor(u) + Math.floor(v)) % 2 === 0;
    f[y * n + x] = over ? Math.sin(Math.PI * (u % 1)) * (0.6 + 0.4 * Math.sin(Math.PI * (v % 1))) : Math.sin(Math.PI * (v % 1)) * (0.6 + 0.4 * Math.sin(Math.PI * (u % 1)));
  }
  const slub = lattice(n, n, 6, 40, 61);
  for (let i = 0; i < f.length; i++) f[i] = f[i] * 0.85 + slub[i] * 0.15;
  return { mean: 1, normalMap: normalMap(f, n, n, 2.2, tile, tile), normalScale: 0.5 };
});
export const leather = (): Surface => memo('leather', () => {
  const n = 512, tile = 7;
  const a = lattice(n, n, 90, 90, 71), b = lattice(n, n, 170, 170, 73), c = lattice(n, n, 7, 7, 75);
  const f = new Float32Array(n * n);
  for (let i = 0; i < f.length; i++) f[i] = Math.abs(a[i] - 0.5) * 1.2 + b[i] * 0.3 + c[i] * 0.25;
  return { mean: 1, normalMap: normalMap(f, n, n, 2.6, tile, tile), normalScale: 0.45, roughnessMap: greyMap(c, n, n, 0.8, 1, tile, tile) };
});
export const brushed = (): Surface => memo('brushed', () => {
  const w = 512, h = 256, tu = 6, tv = 3;
  const f = mixFields(w, h, [[lattice(w, h, 3, 128, 81), 0.6], [lattice(w, h, 6, 256, 83), 0.4]]);
  return { mean: 1, normalMap: normalMap(f, w, h, 1.2, tu, tv), normalScale: 0.3, roughnessMap: greyMap(f, w, h, 0.7, 1, tu, tv) };
});
export const pleats = (pitch = 0.75): Surface => memo(`pleats${pitch}`, () => {
  const w = 16, h = 256, cells = 8, f = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const t = ((y / h) * cells) % 1, v = t < 0.5 ? t * 2 : 2 - t * 2; for (let x = 0; x < w; x++) f[y * w + x] = v; }
  return { mean: 1, normalMap: normalMap(f, w, h, 7, 8, pitch * cells), normalScale: 1 };
});
export const satin = (): Surface => memo('satin', () => {
  const n = 256, tile = 2.5;
  return { mean: 1, normalMap: normalMap(lattice(n, n, 128, 128, 91), n, n, 1.1, tile, tile), normalScale: 0.18 };
});

export function trueColor(hex: string, mean: number): THREE.Color {
  return new THREE.Color(hex).multiplyScalar(1 / mean);
}
