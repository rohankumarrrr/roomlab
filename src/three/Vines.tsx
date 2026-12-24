import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LEAVES_PER_STRAND, LEDS, LIGHT_STRING, pathLength, rng, STRAND, vinePaths } from '../model/vines';
import type { Pt } from '../model/vines';
import type { Obj } from '../model/types';
import { useGlow } from './shared';

const GREENS = ['#3f6b3a', '#4d7d45', '#5b8d4e', '#35603a'];
const WARM = '#ffd49a';

const leafShape = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.1); s.lineTo(0.35, 0.05); s.lineTo(0.75, 0.5); s.lineTo(0.42, 0.72); s.lineTo(0.5, 1.15); s.lineTo(0, 1.7);
  s.lineTo(-0.5, 1.15); s.lineTo(-0.42, 0.72); s.lineTo(-0.75, 0.5); s.lineTo(-0.35, 0.05); s.closePath();
  return new THREE.ShapeGeometry(s);
})();
const ledGeo = new THREE.SphereGeometry(0.17, 8, 6);

function along(path: Pt[], step: number, start = 0): Pt[] {
  const out: Pt[] = [];
  let need = start;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i], seg = Math.hypot(bx - ax, by - ay);
    while (need <= seg && seg > 0) { const t = need / seg; out.push([ax + (bx - ax) * t, ay + (by - ay) * t]); need += step; }
    need -= seg;
  }
  return out;
}

export function VinesPiece({ o }: { o: Obj }) {
  const leafRef = useRef<THREE.InstancedMesh>(null!), ledRef = useRef<THREE.InstancedMesh>(null!);
  const studio = useGlow().studio, lit = !!o.props.lights, full = Math.max(0.3, o.props.fullness ?? 1);
  const built = useMemo(() => {
    const paths = vinePaths(o), rnd = rng(o.id), leaves: { p: Pt; z: number; rot: number; tilt: number; s: number; c: number }[] = [], leds: Pt[] = [];
    for (const path of paths) {
      for (const p of along(path, STRAND / LEAVES_PER_STRAND / full, rnd())) leaves.push({ p: [p[0] + (rnd() - 0.5) * 1.3, p[1] + (rnd() - 0.5) * 1.3], z: 0.4 + rnd() * 1.3, rot: Math.PI + (rnd() - 0.5) * 2.6, tilt: (rnd() - 0.5) * 1.1, s: 0.75 + rnd() * 0.5, c: Math.floor(rnd() * GREENS.length) });
      for (const p of along(path, LIGHT_STRING / LEDS, 2)) leds.push(p);
    }
    const tubes = paths.filter(p => p.length > 1).map(p => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(([x, y]) => new THREE.Vector3(x, y, 0.5))), Math.max(8, Math.round(pathLength(p) / 3)), 0.09, 4, false));
    const all = paths.flat(), n = Math.min(4, Math.max(1, Math.round(paths.reduce((s, p) => s + pathLength(p), 0) / 90)));
    const glows = Array.from({ length: n }, (_, i) => all[Math.min(all.length - 1, Math.floor(((i + 0.5) * all.length) / n))]);
    return { leaves, leds, stems: tubes.length ? mergeGeometries(tubes) : null, glows };
  }, [o.id, o.w, o.h, o.props.layout, o.props.swags, o.props.strands, full]);

  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color(), tint = new THREE.Color(o.props.color || '#ffffff');
    built.leaves.forEach((l, i) => {
      e.set(l.tilt, l.tilt * 0.6, l.rot);
      m.compose(new THREE.Vector3(l.p[0], l.p[1], l.z), q.setFromEuler(e), new THREE.Vector3(l.s, l.s, l.s));
      leafRef.current.setMatrixAt(i, m);
      leafRef.current.setColorAt(i, col.set(GREENS[l.c]).multiply(tint));
    });
    leafRef.current.instanceMatrix.needsUpdate = true;
    if (leafRef.current.instanceColor) leafRef.current.instanceColor.needsUpdate = true;
    if (ledRef.current) { built.leds.forEach((p, i) => ledRef.current.setMatrixAt(i, m.makeTranslation(p[0], p[1], 1.1))); ledRef.current.instanceMatrix.needsUpdate = true; }
  }, [built, o.props.color, lit]);

  return (
    <group>
      {built.stems && <mesh geometry={built.stems}><meshStandardMaterial color="#3b4a2c" roughness={0.9} /></mesh>}
      <instancedMesh key={built.leaves.length} ref={leafRef} args={[leafShape, undefined, built.leaves.length]} castShadow>
        <meshStandardMaterial roughness={0.75} side={THREE.DoubleSide} />
      </instancedMesh>
      {lit && built.leds.length > 0 && (
        <instancedMesh key={`l${built.leds.length}`} ref={ledRef} args={[ledGeo, undefined, built.leds.length]}>
          <meshStandardMaterial color="#fff3dc" emissive={WARM} emissiveIntensity={2.2} toneMapped={false} />
        </instancedMesh>
      )}
      {lit && !studio && built.glows.map((p, i) => <pointLight key={i} position={[p[0], p[1], 4]} color={WARM} intensity={260} distance={70} decay={2} />)}
      <mesh position={[0, 0, 0.3]} visible={false}><planeGeometry args={[o.w, o.h]} /></mesh>
    </group>
  );
}
