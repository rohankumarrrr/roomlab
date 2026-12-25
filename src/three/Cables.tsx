import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildDeskCables, cablesDrawnFrom, desksWithCables } from '../model/cables';
import { inLayout } from '../model/plan';
import type { BaseboardRacewayLayout, BoxPart, CableRun, DeskCableLayout, LegChannelLayout, OutletPlacement, SpineLayout } from '../model/cables';
import type { Plan, RoomSpec, Scenario } from '../model/types';
import { useStore } from '../store';

const noHit = () => {};
const DOWN = new THREE.Vector3(0, -1, 0);

function WallOutlet({ o }: { o: OutletPlacement }) {
  return (
    <group position={o.pos} rotation-y={o.rotY}>
      <mesh position={[0, 0, 0.11]} receiveShadow raycast={noHit}>
        <boxGeometry args={[2.75, 4.5, 0.22]} />
        <meshStandardMaterial color="#f0efe9" roughness={0.42} metalness={0.04} />
      </mesh>
      {[0.78, -0.78].map(y => (
        <group key={y} position={[0, y, 0.22]}>
          <mesh position={[0, 0, 0.03]} raycast={noHit}>
            <boxGeometry args={[1.32, 1.1, 0.06]} />
            <meshStandardMaterial color="#e6e5de" roughness={0.48} />
          </mesh>
          <mesh position={[-0.25, 0.14, 0.065]} raycast={noHit}>
            <boxGeometry args={[0.09, 0.34, 0.03]} />
            <meshStandardMaterial color="#151518" roughness={0.9} />
          </mesh>
          <mesh position={[0.25, 0.14, 0.065]} raycast={noHit}>
            <boxGeometry args={[0.09, 0.28, 0.03]} />
            <meshStandardMaterial color="#151518" roughness={0.9} />
          </mesh>
          <mesh position={[0, -0.24, 0.065]} rotation={[Math.PI / 2, 0, 0]} raycast={noHit}>
            <cylinderGeometry args={[0.095, 0.095, 0.03, 10]} />
            <meshStandardMaterial color="#151518" roughness={0.9} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0, 0.23]} rotation={[Math.PI / 2, 0, 0]} raycast={noHit}>
        <cylinderGeometry args={[0.085, 0.085, 0.03, 10]} />
        <meshStandardMaterial color="#d4d3cb" roughness={0.4} metalness={0.4} />
      </mesh>
      {o.flatPlug ? (
        <group position={[0, 0.78, 0.44]}>
          <mesh castShadow raycast={noHit}>
            <boxGeometry args={[1.48, 1.42, 0.42]} />
            <meshStandardMaterial color="#18181c" roughness={0.5} metalness={0.12} />
          </mesh>
          <mesh position={[0.28, -0.78, 0.02]} rotation={[0, 0, -Math.PI / 4]} castShadow raycast={noHit}>
            <cylinderGeometry args={[0.22, 0.26, 0.65, 10]} />
            <meshStandardMaterial color="#141417" roughness={0.62} />
          </mesh>
        </group>
      ) : (
        <mesh position={[0, 0.78, 0.82]} castShadow raycast={noHit}>
          <boxGeometry args={[1.18, 1.18, 1.15]} />
          <meshStandardMaterial color="#222227" roughness={0.58} />
        </mesh>
      )}
      {o.bottomPlug && (
        <group position={[0, -0.78, 0.62]}>
          <mesh castShadow raycast={noHit}>
            <boxGeometry args={[1.24, 1.24, 0.72]} />
            <meshStandardMaterial color="#1a1a1f" roughness={0.55} />
          </mesh>
          <mesh position={[0, -0.72, 0.14]} castShadow raycast={noHit}>
            <cylinderGeometry args={[0.2, 0.22, 0.52, 10]} />
            <meshStandardMaterial color="#151518" roughness={0.65} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function CableTray({ tray }: { tray: NonNullable<DeskCableLayout['tray']> }) {
  const [w, h, d] = tray.size;
  const t = 0.14;
  return (
    <group position={tray.pos} rotation-y={tray.rotY}>
      <mesh position={[0, -h / 2 + t / 2, 0]} castShadow receiveShadow raycast={noHit}>
        <boxGeometry args={[w, t, d]} />
        <meshStandardMaterial color="#17171a" roughness={0.48} metalness={0.55} />
      </mesh>
      <mesh position={[0, 0, -d / 2 + t / 2]} castShadow receiveShadow raycast={noHit}>
        <boxGeometry args={[w, h, t]} />
        <meshStandardMaterial color="#17171a" roughness={0.48} metalness={0.55} />
      </mesh>
      <mesh position={[0, -h * 0.22, d / 2 - t / 2]} castShadow receiveShadow raycast={noHit}>
        <boxGeometry args={[w, h * 0.56, t]} />
        <meshStandardMaterial color="#19191d" roughness={0.48} metalness={0.55} />
      </mesh>
      {[-1, 1].map(side => (
        <group key={side} position={[side * (w / 2 - 0.85), 0, -d / 2 + 0.9]}>
          <mesh castShadow raycast={noHit}>
            <boxGeometry args={[1.3, h, t]} />
            <meshStandardMaterial color="#151518" roughness={0.5} metalness={0.55} />
          </mesh>
          <mesh position={[0, h / 2 - t / 2, 0.75]} raycast={noHit}>
            <boxGeometry args={[1.3, t, 1.65]} />
            <meshStandardMaterial color="#151518" roughness={0.5} metalness={0.55} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function PowerStrip({ strip }: { strip: DeskCableLayout['strip'] }) {
  const [w, h, d] = strip.size;
  const slots = [-0.34, -0.2, -0.06, 0.08, 0.22, 0.36];
  return (
    <group position={strip.pos} rotation-y={strip.rotY}>
      <mesh castShadow receiveShadow raycast={noHit}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={strip.color} roughness={0.5} metalness={0.08} />
      </mesh>
      {slots.map(f => (
        <mesh key={f} position={[f * w, h / 2 + 0.02, 0]} raycast={noHit}>
          <boxGeometry args={[Math.min(0.92, w * 0.095), 0.05, d * 0.62]} />
          <meshStandardMaterial color={strip.socketColor} roughness={0.75} />
        </mesh>
      ))}
      <mesh position={[-w / 2 + 0.75, h / 2 + 0.04, 0]} raycast={noHit}>
        <boxGeometry args={[0.62, 0.08, 0.42]} />
        <meshStandardMaterial
          color={strip.insideTray ? '#192a22' : '#942938'}
          emissive={strip.ledColor}
          emissiveIntensity={0.85}
          roughness={0.35}
        />
      </mesh>
    </group>
  );
}

function BrickBox({ b }: { b: BoxPart }) {
  const [w, h, d] = b.size;
  return (
    <group position={b.pos} rotation-y={b.rotY}>
      <mesh castShadow receiveShadow raycast={noHit}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={b.color} roughness={0.46} metalness={0.14} />
      </mesh>
      {b.kind === 'brick' && [-1, 1].map(s => (
        <mesh key={s} position={[s * (w / 2 + 0.2), 0, 0]} rotation={[0, 0, Math.PI / 2]} raycast={noHit}>
          <cylinderGeometry args={[0.2, 0.24, 0.42, 8]} />
          <meshStandardMaterial color="#121215" roughness={0.65} />
        </mesh>
      ))}
    </group>
  );
}

function CableSpine({ spine }: { spine: SpineLayout }) {
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const qYaw = new THREE.Quaternion();
    const qTilt = new THREE.Quaternion();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const m = new THREE.Matrix4();
    const sOne = new THREE.Vector3(1, 1, 1);

    for (const seg of spine.segments) {
      v.set(seg.dir[0], seg.dir[1], seg.dir[2]).normalize();
      qYaw.setFromAxisAngle(new THREE.Vector3(0, 1, 0), seg.rotY);
      qTilt.setFromUnitVectors(DOWN, v);
      q.copy(qTilt).multiply(qYaw);
      m.compose(new THREE.Vector3(seg.pos[0], seg.pos[1], seg.pos[2]), q, sOne);

      const shell = new THREE.BoxGeometry(2.65, 0.88, 1.32);
      shell.applyMatrix4(m);
      parts.push(shell);

      const core = new THREE.BoxGeometry(0.95, 1.24, 0.82);
      core.applyMatrix4(m);
      parts.push(core);
    }

    const merged = parts.length ? mergeGeometries(parts, false) : null;
    for (const g of parts) g.dispose();
    return merged;
  }, [spine]);

  useEffect(() => () => { geo?.dispose(); }, [geo]);

  return (
    <group>
      <mesh position={[spine.basePos[0], 0.28, spine.basePos[2]]} rotation-y={spine.rotY} scale={[1.06, 1, 0.94]} castShadow receiveShadow raycast={noHit}>
        <cylinderGeometry args={[2.35, 2.5, 0.56, 20]} />
        <meshStandardMaterial color="#17171a" roughness={0.46} metalness={0.5} />
      </mesh>
      <mesh position={[spine.basePos[0], 0.72, spine.basePos[2]]} rotation-y={spine.rotY} castShadow raycast={noHit}>
        <boxGeometry args={[2.5, 0.48, 1.4]} />
        <meshStandardMaterial color="#1c1c20" roughness={0.5} metalness={0.45} />
      </mesh>
      <mesh position={spine.topPos} rotation-y={spine.rotY} castShadow raycast={noHit}>
        <boxGeometry args={[2.8, 0.42, 1.65]} />
        <meshStandardMaterial color="#17171a" roughness={0.5} metalness={0.5} />
      </mesh>
      {geo && (
        <mesh geometry={geo} castShadow receiveShadow raycast={noHit}>
          <meshStandardMaterial color="#19191d" roughness={0.48} metalness={0.28} />
        </mesh>
      )}
    </group>
  );
}

function LegChannel({ ch }: { ch: LegChannelLayout }) {
  const metalness = ch.material === 'steel' ? 0.56 : 0.1;
  const roughness = ch.material === 'steel' ? 0.44 : 0.62;
  const color = ch.material === 'steel' ? '#17171b' : '#202126';
  return (
    <group>
      <mesh position={ch.pos} rotation-y={ch.rotY} castShadow receiveShadow raycast={noHit}>
        <boxGeometry args={ch.size} />
        <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />
      </mesh>
      {ch.upperPos && ch.upperSize && (
        <mesh position={ch.upperPos} rotation-y={ch.rotY} castShadow receiveShadow raycast={noHit}>
          <boxGeometry args={ch.upperSize} />
          <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />
        </mesh>
      )}
    </group>
  );
}

function BaseboardRaceway({ bb }: { bb: BaseboardRacewayLayout }) {
  const isDark = bb.color === '#1b1c20';
  const roughness = isDark ? 0.52 : 0.38;
  return (
    <group>
      {bb.style === 'halfRound' ? (
        <mesh
          position={[bb.horizPos[0], bb.horizPos[1], bb.horizPos[2]]}
          rotation={[0, bb.rotY, Math.PI / 2]}
          scale={[1, 1, bb.depth / (bb.width / 2)]}
          castShadow
          receiveShadow
          raycast={noHit}
        >
          <cylinderGeometry args={[bb.width / 2, bb.width / 2, bb.horizLen, 14, 1, false, -Math.PI / 2, Math.PI]} />
          <meshStandardMaterial color={bb.color} roughness={roughness} metalness={0.04} />
        </mesh>
      ) : (
        <mesh position={bb.horizPos} rotation-y={bb.rotY} castShadow receiveShadow raycast={noHit}>
          <boxGeometry args={[bb.horizLen + bb.width * 0.4, bb.width, bb.depth]} />
          <meshStandardMaterial color={bb.color} roughness={roughness} metalness={0.04} />
        </mesh>
      )}
      {bb.elbowPos && (
        <mesh position={bb.elbowPos} rotation-y={bb.rotY} castShadow receiveShadow raycast={noHit}>
          <boxGeometry args={[bb.width + 0.16, bb.width + 0.16, bb.depth + 0.08]} />
          <meshStandardMaterial color={bb.color} roughness={roughness} metalness={0.04} />
        </mesh>
      )}
      {bb.riserPos && bb.riserLen > 0.5 && (
        <mesh position={bb.riserPos} rotation-y={bb.rotY} castShadow receiveShadow raycast={noHit}>
          <boxGeometry args={[bb.width, bb.riserLen, bb.depth]} />
          <meshStandardMaterial color={bb.color} roughness={roughness} metalness={0.04} />
        </mesh>
      )}
    </group>
  );
}

function CableTubes({ cables }: { cables: CableRun[] }) {
  const buckets = useMemo(() => {
    const grouped = new Map<string, { color: string; roughness: number; geos: THREE.BufferGeometry[] }>();
    for (const run of cables) {
      if (run.points.length < 2) continue;
      const vecs: THREE.Vector3[] = [];
      for (const p of run.points) {
        const next = new THREE.Vector3(p[0], p[1], p[2]);
        if (!vecs.length || vecs[vecs.length - 1].distanceTo(next) > 0.08) vecs.push(next);
      }
      if (vecs.length < 2) continue;
      const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.25);
      const len = curve.getLength();
      if (!isFinite(len) || len < 0.1) continue;
      const tubular = Math.min(72, Math.max(10, Math.round(len * 1.15)));
      const tube = new THREE.TubeGeometry(curve, tubular, run.radius, 7, false);
      const roughness = run.kind === 'sleeve' ? 0.88 : run.kind === 'data' ? 0.56 : 0.64;
      const key = `${run.color}|${roughness}`;
      let b = grouped.get(key);
      if (!b) {
        b = { color: run.color, roughness, geos: [] };
        grouped.set(key, b);
      }
      b.geos.push(tube);
    }
    const out: { key: string; color: string; roughness: number; geo: THREE.BufferGeometry }[] = [];
    for (const [key, b] of grouped) {
      const merged = mergeGeometries(b.geos, false);
      for (const g of b.geos) g.dispose();
      if (merged) out.push({ key, color: b.color, roughness: b.roughness, geo: merged });
    }
    return out;
  }, [cables]);

  useEffect(() => () => { for (const b of buckets) b.geo.dispose(); }, [buckets]);

  return (
    <group>
      {buckets.map(b => (
        <mesh key={b.key} geometry={b.geo} castShadow receiveShadow raycast={noHit}>
          <meshStandardMaterial color={b.color} roughness={b.roughness} metalness={0.06} />
        </mesh>
      ))}
    </group>
  );
}

const SingleDeskCables = memo(function SingleDeskCables({ layout }: { layout: DeskCableLayout }) {
  return (
    <group
      userData={{
        cables: layout.deskId,
        cableMode: layout.mode,
        brickCount: layout.stats.brickCount,
        cableCount: layout.stats.cableCount,
        trayWidth: layout.tray ? layout.tray.size[0] : 0,
        legChannelCount: layout.legChannel ? (layout.legChannel.upperPos ? 2 : 1) : 0,
        racewayStyle: layout.baseboardRaceway ? layout.baseboardRaceway.style : 'none',
        stripColor: layout.strip.color,
      }}
    >
      <WallOutlet o={layout.outlet} />
      {layout.tray && <CableTray tray={layout.tray} />}
      <PowerStrip strip={layout.strip} />
      {layout.bricks.map((b, i) => <BrickBox key={`b-${i}`} b={b} />)}
      {layout.switches.map((s, i) => <BrickBox key={`s-${i}`} b={s} />)}
      {layout.spine && <CableSpine spine={layout.spine} />}
      {layout.legChannel && <LegChannel ch={layout.legChannel} />}
      {layout.baseboardRaceway && <BaseboardRaceway bb={layout.baseboardRaceway} />}
      <CableTubes cables={layout.cables} />
    </group>
  );
});

export function usePlanAsDrawn(sc: Scenario): Plan | null {
  const remote = useStore(s => s.remote), drafts = useStore(s => s.design.drafts), plan = useMemo(() => remote && inLayout(remote, sc, drafts), [remote, sc, drafts]), drawn = useMemo(() => cablesDrawnFrom(plan, sc), [plan, sc]);
  return useMemo(() => plan, [sc, drawn]);
}

export function DeskCables({ room, sc, plan }: { room: RoomSpec; sc: Scenario; plan?: Plan | null }) {
  const layouts = useMemo(() => {
    const out: DeskCableLayout[] = [];
    for (const o of desksWithCables(sc)) {
      const layout = buildDeskCables(room, sc, o, plan);
      if (layout) out.push(layout);
    }
    return out;
  }, [room, sc, plan]);

  if (!layouts.length) return null;
  return (
    <group>
      {layouts.map(layout => <SingleDeskCables key={layout.deskId} layout={layout} />)}
    </group>
  );
}
