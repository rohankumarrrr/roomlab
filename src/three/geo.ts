import * as THREE from 'three';

const cache = new Map<string, THREE.BufferGeometry>();
const keyOf = (name: string, v: (number | string)[]) => name + v.map(x => (typeof x === 'number' ? Math.round(x * 100) : x)).join('_');
function cached(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = cache.get(key);
  if (!g) {
    if (cache.size > 6000) { for (const old of cache.values()) old.dispose(); cache.clear(); }
    cache.set(key, (g = make()));
  }
  return g;
}
function build(pos: number[], nor: number[] | null, uv: number[], idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
  return g;
}

export function boxGeo(w: number, h: number, d: number, r = 0, grain?: number): THREE.BufferGeometry {
  r = Math.max(0, Math.min(r, Math.min(w, h, d) * 0.3));
  if (r < 0.012) r = 0;
  const g = grain ?? (w >= h && w >= d ? 0 : d >= h ? 2 : 1);
  return cached(keyOf('box', [w, h, d, r, g]), () => {
    const half = [w / 2, h / 2, d / 2], pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], at = new Map<string, number>();
    const P = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    const tri = (a: number, b: number, c: number) => {
      const pa = P(a), n = P(b).sub(pa).cross(P(c).sub(pa)), mid = pa.add(P(b)).add(P(c));
      if (n.dot(mid) >= 0) idx.push(a, b, c); else idx.push(a, c, b);
    };
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      const b = (a + 1) % 3, c = (a + 2) % 3, [lo, hi] = b < c ? [b, c] : [c, b];
      const uA = g !== a ? g : half[lo] >= half[hi] ? lo : hi, vA = uA === lo ? hi : lo;
      const q: number[] = [];
      for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
        const p = [0, 0, 0];
        p[a] = s * half[a]; p[lo] = s1 * (half[lo] - r); p[hi] = s2 * (half[hi] - r);
        const n = [0, 0, 0]; n[a] = s;
        at.set(`${a}${s}|${s1}${s2}`, pos.length / 3); q.push(pos.length / 3);
        pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); uv.push(p[uA], p[vA]);
      }
      tri(q[0], q[1], q[3]); tri(q[0], q[3], q[2]);
    }
    if (r > 0) {
      const v = (a: number, s: number, o1: number, s1: number, o2: number, s2: number) => at.get(o1 < o2 ? `${a}${s}|${s1}${s2}` : `${a}${s}|${s2}${s1}`)!;
      for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) {
        const c = 3 - a - b;
        for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
          const q = [v(a, sa, b, sb, c, -1), v(a, sa, b, sb, c, 1), v(b, sb, a, sa, c, 1), v(b, sb, a, sa, c, -1)];
          tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]);
        }
      }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) tri(v(0, sx, 1, sy, 2, sz), v(1, sy, 0, sx, 2, sz), v(2, sz, 0, sx, 1, sy));
    }
    return build(pos, nor, uv, idx);
  });
}

export function softBoxGeo(w: number, h: number, d: number, r: number, n = 3): THREE.BufferGeometry {
  r = Math.max(0.02, Math.min(r, Math.min(w, h, d) / 2 - 0.005));
  return cached(keyOf('soft', [w, h, d, r, n]), () => {
    const half = [w / 2, h / 2, d / 2], pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
    const ticks = (hf: number) => {
      const out: number[] = [];
      for (let k = n; k >= 0; k--) out.push(-(hf - r) - r * Math.tan(((k / n) * Math.PI) / 4));
      for (let k = 0; k <= n; k++) out.push(hf - r + r * Math.tan(((k / n) * Math.PI) / 4));
      return out;
    };
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      const b = (a + 1) % 3, c = (a + 2) % 3, tb = ticks(half[b]), tc = ticks(half[c]), base = pos.length / 3, m = tb.length;
      for (const y of tc) for (const x of tb) {
        const p = [0, 0, 0]; p[a] = s * half[a]; p[b] = x; p[c] = y;
        const inner = p.map((v, i) => Math.max(-(half[i] - r), Math.min(half[i] - r, v)));
        const dir = new THREE.Vector3(p[0] - inner[0], p[1] - inner[1], p[2] - inner[2]).normalize();
        pos.push(inner[0] + dir.x * r, inner[1] + dir.y * r, inner[2] + dir.z * r); nor.push(dir.x, dir.y, dir.z); uv.push(x, y);
      }
      for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) {
        const q = base + j * m + i;
        if (s > 0) idx.push(q, q + 1, q + m + 1, q, q + m + 1, q + m); else idx.push(q, q + m + 1, q + 1, q, q + m, q + m + 1);
      }
    }
    return build(pos, nor, uv, idx);
  });
}

export function pillowGeo(w: number, d: number, t: number, seed = 1): THREE.BufferGeometry {
  return cached(keyOf('pillow', [w, d, t, seed]), () => {
    const nx = 22, nz = 16, pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const swell = (u: number) => Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u), 3.2)));
    const lump = (x: number, z: number) => 1 + 0.07 * Math.sin(x * 0.55 + seed * 1.7) * Math.cos(z * 0.6 + seed) + 0.05 * Math.sin((x + z) * 0.9 + seed * 3);
    for (const side of [1, -1]) {
      const base = pos.length / 3;
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const u = Math.sin(((i / nx) * 2 - 1) * Math.PI / 2), v = Math.sin(((j / nz) * 2 - 1) * Math.PI / 2);
        const x = (u * w) / 2, z = (v * d) / 2, y = (side * t * 0.5) * swell(u) * swell(v) * (side > 0 ? lump(x, z) : 0.8);
        pos.push(x, y, z); uv.push(x, side * z);
      }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const q = base + j * (nx + 1) + i;
        if (side > 0) idx.push(q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2); else idx.push(q, q + 1, q + nx + 1, q + 1, q + nx + 2, q + nx + 1);
      }
    }
    return build(pos, null, uv, idx);
  });
}

export function duvetGeo(w0: number, l0: number, dropSide: number, dropFoot: number, r: number, puff: number, seed = 1): THREE.BufferGeometry {
  return cached(keyOf('duvet', [w0, l0, dropSide, dropFoot, r, puff, seed]), () => {
    const turn = (r * Math.PI) / 2, flatW = w0 / 2 - r, flatL = l0 - r;
    const sMax = flatW + (dropSide > 0 ? turn + dropSide : 0), tMax = flatL + (dropFoot > 0 ? turn + dropFoot : 0);
    const nx = Math.max(24, Math.round((2 * sMax) / 1.6)), nz = Math.max(24, Math.round(tMax / 1.6));
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const loft = (s: number, t: number) => puff * (0.55 + 0.25 * Math.sin(s * 0.21 + seed) * Math.sin(t * 0.17 + seed * 2.1) + 0.2 * Math.sin(s * 0.47 - t * 0.39 + seed * 0.7));
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const s = -sMax + (2 * sMax * i) / nx, t = (tMax * j) / nz;
      const as = Math.max(0, Math.abs(s) - flatW), af = Math.max(0, t - flatL), a = Math.hypot(as, af);
      const th = Math.min(a / r, Math.PI / 2), hang = Math.max(0, a - turn);
      const along = af > as ? s : t, fold = Math.min(1, hang / 4) * (0.5 + 0.45 * Math.sin(along * 0.33 + seed * 5) + 0.3 * (0.5 + 0.5 * Math.sin(along * 0.71 + seed)));
      const out = r * Math.sin(th) + fold, down = r * (1 - Math.cos(th)) + hang;
      const dx = a > 0 ? as / a : 0, dz = a > 0 ? af / a : 0, head = Math.min(1, t / 3);
      pos.push(Math.sign(s) * (Math.min(Math.abs(s), flatW) + dx * out), loft(s, t) * Math.cos(th) * (0.35 + 0.65 * head) - down, Math.min(t, flatL) + dz * out);
      uv.push(s, t);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const q = j * (nx + 1) + i;
      idx.push(q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2);
    }
    return build(pos, null, uv, idx);
  });
}

export function mouldingGeo(profile: [number, number][], len: number, hard: number[] = []): THREE.BufferGeometry {
  return cached(keyOf('mould', [len, ...profile.flat(), 'h', ...hard]), () => {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
    const seg = (i: number) => { const [z0, y0] = profile[i], [z1, y1] = profile[i + 1], l = Math.hypot(z1 - z0, y1 - y0) || 1; return [(y1 - y0) / l, -(z1 - z0) / l]; };
    let run = 0;
    for (let i = 0; i < profile.length - 1; i++) {
      const [z0, y0] = profile[i], [z1, y1] = profile[i + 1], n = seg(i);
      const blend = (k: number, other: number) => { if (other < 0 || other > profile.length - 2 || hard.includes(k)) return n; const m = seg(other), l = Math.hypot(n[0] + m[0], n[1] + m[1]) || 1; return [(n[0] + m[0]) / l, (n[1] + m[1]) / l]; };
      const na = blend(i, i - 1), nb = blend(i + 1, i + 1), base = pos.length / 3, l = Math.hypot(z1 - z0, y1 - y0);
      pos.push(0, y0, z0, len, y0, z0, len, y1, z1, 0, y1, z1);
      nor.push(0, na[1], na[0], 0, na[1], na[0], 0, nb[1], nb[0], 0, nb[1], nb[0]);
      uv.push(0, run, len, run, len, run + l, 0, run + l);
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      run += l;
    }
    return build(pos, nor, uv, idx);
  });
}

export function panelFaceGeo(w: number, h: number, panels: [number, number, number, number][], sink = 0.3): THREE.BufferGeometry {
  return cached(keyOf('panel', [w, h, sink, ...panels.flat()]), () => {
    const shape = new THREE.Shape([new THREE.Vector2(-w / 2, -h / 2), new THREE.Vector2(w / 2, -h / 2), new THREE.Vector2(w / 2, h / 2), new THREE.Vector2(-w / 2, h / 2)]);
    for (const [x0, y0, x1, y1] of panels) shape.holes.push(new THREE.Path([new THREE.Vector2(x0, y0), new THREE.Vector2(x0, y1), new THREE.Vector2(x1, y1), new THREE.Vector2(x1, y0)]));
    const flat = new THREE.ShapeGeometry(shape).toNonIndexed();
    const pos: number[] = Array.from(flat.getAttribute('position').array as Float32Array), nor: number[] = [];
    for (let i = 0; i < pos.length / 3; i++) nor.push(0, 0, 1);
    flat.dispose();
    const ring = (a: number[], za: number, b: number[], zb: number) => {
      const A = [[a[0], a[1]], [a[2], a[1]], [a[2], a[3]], [a[0], a[3]]], B = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
      for (let k = 0; k < 4; k++) {
        const m = (k + 1) % 4, q = [[A[k][0], A[k][1], za], [A[m][0], A[m][1], za], [B[m][0], B[m][1], zb], [B[k][0], B[k][1], zb]];
        const e1 = new THREE.Vector3(q[1][0] - q[0][0], q[1][1] - q[0][1], 0), e2 = new THREE.Vector3(q[3][0] - q[0][0], q[3][1] - q[0][1], q[3][2] - q[0][2]), n = e1.cross(e2).normalize();
        for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(q[i][0], q[i][1], q[i][2]); nor.push(n.x, n.y, n.z); }
      }
    };
    ring([-w / 2, -h / 2, w / 2, h / 2], -sink - 0.02, [-w / 2, -h / 2, w / 2, h / 2], 0);
    for (const [x0, y0, x1, y1] of panels) {
      const slope = 0.75, land = 0.55, rise = 0.9, r1 = [x0 + slope, y0 + slope, x1 - slope, y1 - slope], r2 = [r1[0] + land, r1[1] + land, r1[2] - land, r1[3] - land], r3 = [r2[0] + rise, r2[1] + rise, r2[2] - rise, r2[3] - rise];
      ring([x0, y0, x1, y1], 0, r1, -sink);
      ring(r1, -sink, r2, -sink);
      ring(r2, -sink, r3, -sink * 0.3);
      for (const [x, y] of [[r3[0], r3[1]], [r3[2], r3[1]], [r3[2], r3[3]], [r3[0], r3[1]], [r3[2], r3[3]], [r3[0], r3[3]]]) { pos.push(x, y, -sink * 0.3); nor.push(0, 0, 1); }
    }
    const uv: number[] = [];
    for (let i = 0; i < pos.length; i += 3) uv.push(pos[i], pos[i + 1]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return g;
  });
}

export function slabGeo(outline: [number, number][], t: number, bevel = 0): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z))), bevel > 0
    ? { depth: Math.max(0.01, t - 2 * bevel), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 8 }
    : { depth: t, bevelEnabled: false, curveSegments: 8 });
  if (bevel > 0) g.translate(0, 0, bevel);
  g.rotateX(-Math.PI / 2);
  const p = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getZ(i));
  return g;
}

export function prismGeo(w: number, h: number, d: number, top: number): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const x = w / 2, f0 = d / 2, f1 = top / 2, L = Math.hypot(h, f0 - f1);
  const make = (quads: [number[], number[]][]) => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (const [p, t] of quads) { const k = pos.length / 3; pos.push(...p); uv.push(...t); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    return build(pos, null, uv, idx);
  };
  const long = (v: number) => [0, 0, w, 0, w, v, 0, v], end = [0, 0, d, 0, (d + top) / 2, h, (d - top) / 2, h];
  return [
    cached(keyOf('prism', [w, h, d, top]), () => make([
      [[x, 0, -f0, -x, 0, -f0, -x, h, -f1, x, h, -f1], long(L)],
      [[-x, h, f1, x, h, f1, x, h, -f1, -x, h, -f1], long(top)],
      [[-x, 0, -f0, x, 0, -f0, x, 0, f0, -x, 0, f0], long(d)],
      [[x, 0, f0, x, 0, -f0, x, h, -f1, x, h, f1], end],
      [[-x, 0, -f0, -x, 0, f0, -x, h, f1, -x, h, -f1], end],
    ])),
    cached(keyOf('prismface', [w, h, d, top]), () => make([[[-x, 0, f0, x, 0, f0, x, h, f1, -x, h, f1], long(L)]])),
  ];
}
