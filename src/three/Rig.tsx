import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MapControls, OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { ceilingH, clamp, eyeLevel, wallFrame } from '../model/geom';
import type { RoomSpec } from '../model/types';
import { WALLS } from '../model/types';
import { useStore } from '../store';
import { orbitFov, roomBox } from '../place';
import { applyFrame, frameNow, homeCount } from './framing';
import { camSync, grab, held } from './stage';
import { still } from './still';
import { useVis } from './shared';

const typing = (e: Event) => { const t = e.target as HTMLElement; return !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable); };

export function VisUpdate({ room }: { room: RoomSpec }) {
  const vis = useVis();
  useFrame(({ camera }) => {
    const mode = useStore.getState().view.mode, p = camera.position, H = ceilingH(room);
    for (const w of WALLS) {
      const f = wallFrame(room, w);
      vis.current.walls[w] = mode === 'orbit' && (p.x - f.ox) * f.nx + (p.z - f.oz) * f.nz < -0.5;
    }
    vis.current.ceiling = mode === 'plan' || (mode === 'orbit' && p.y > H - 1);
  });
  return null;
}

function Walk({ room }: { room: RoomSpec }) {
  const gl = useThree(s => s.gl), size = useThree(s => s.size), lens = useStore(s => s.view.fov);
  const fov = lens >= 80 ? clamp((2 * Math.atan(Math.tan((53 * Math.PI) / 180) / (size.width / size.height)) * 180) / Math.PI, 62, 104) : lens;
  const eye = eyeLevel(room);
  useEffect(() => {
    let look: { x: number; y: number } | null = null;
    const set = (w: Partial<ReturnType<typeof pose>>) => useStore.getState().setView({ walk: { ...pose(), ...w } });
    const pose = () => useStore.getState().view.walk;
    const down = (e: PointerEvent) => { if (e.target === gl.domElement && !grab.active && e.button === 0) look = { x: e.clientX, y: e.clientY }; };
    const move = (e: PointerEvent) => {
      if (!look || grab.active) { look = null; return; }
      const k = 0.0042, w = pose();
      set({ yaw: w.yaw - (e.clientX - look.x) * k, pitch: clamp(w.pitch + (e.clientY - look.y) * k, -1.35, 1.35) });
      look = { x: e.clientX, y: e.clientY };
    };
    const up = () => { look = null; };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const w = pose(), step = -e.deltaY * 0.12;
      set({ x: clamp(w.x + Math.sin(w.yaw) * step, 6, room.width - 6), y: null, z: clamp(w.z - Math.cos(w.yaw) * step, 6, room.depth - 6) });
    };
    const kd = (e: KeyboardEvent) => { if (!typing(e) && !e.metaKey && !e.ctrlKey) held.add(e.key.toLowerCase()); };
    const ku = (e: KeyboardEvent) => held.delete(e.key.toLowerCase()), letGo = () => held.clear();
    window.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    gl.domElement.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', letGo);
    return () => {
      letGo();
      window.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      gl.domElement.removeEventListener('wheel', wheel);
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', letGo);
    };
  }, [gl, room.width, room.depth]);
  useFrame(({ camera }, dt) => {
    const st = useStore.getState(), w = st.view.walk, k = held;
    const f = (k.has('w') ? 1 : 0) - (k.has('s') ? 1 : 0), r = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0);
    if ((f || r) && !st.selection.length) {
      const v = 62 * Math.min(dt, 0.05);
      st.setView({ walk: { ...w, y: null, x: clamp(w.x + (Math.sin(w.yaw) * f + Math.cos(w.yaw) * r) * v, 6, room.width - 6), z: clamp(w.z + (-Math.cos(w.yaw) * f + Math.sin(w.yaw) * r) * v, 6, room.depth - 6) } });
    }
    const now = useStore.getState().view.walk;
    camera.position.set(now.x, now.y ?? eye, now.z);
    camera.rotation.set(now.pitch, -now.yaw, 0, 'YXZ');
  });
  return <PerspectiveCamera makeDefault fov={fov} near={1} far={3000} />;
}

type Lens = THREE.PerspectiveCamera | THREE.OrthographicCamera;
function Report() {
  useFrame(({ camera, size }) => {
    if (!still.running()) { const f = frameNow(); applyFrame(camera as Lens, size.width, size.height, f); camSync.frame = f; }
    camSync.pos.copy(camera.position); camSync.quat.copy(camera.quaternion);
    if ((camera as Lens as any).isOrthographicCamera) camSync.zoom = camera.zoom; else camSync.fov = (camera as THREE.PerspectiveCamera).fov;
  });
  return null;
}
function Follow({ plan }: { plan: boolean }) {
  useFrame(({ camera, size }) => {
    camera.position.copy(camSync.pos); camera.quaternion.copy(camSync.quat);
    if ((camera as any).isOrthographicCamera) camera.zoom = camSync.zoom; else (camera as THREE.PerspectiveCamera).fov = camSync.fov;
    applyFrame(camera as Lens, size.width, size.height, camSync.frame);
    camera.updateProjectionMatrix();
  });
  return plan ? <OrthographicCamera makeDefault near={1} far={3000} /> : <PerspectiveCamera makeDefault near={2} far={4000} />;
}

function Home({ at, look, zoom }: { at: [number, number, number]; look: [number, number, number]; zoom?: number }) {
  const seen = useRef(homeCount()), left = useRef(0), to = useMemo(() => ({ at: new THREE.Vector3(...at), look: new THREE.Vector3(...look) }), [at.join(), look.join()]);
  useFrame(({ camera, controls }, dt) => {
    if (seen.current !== homeCount()) { seen.current = homeCount(); left.current = 1; }
    if (left.current <= 0) return;
    const target = (controls as any)?.target as THREE.Vector3 | undefined;
    left.current = calm ? 0 : left.current - dt / 0.5;
    const k = left.current <= 0 ? 1 : 1 - Math.exp(-dt * 9);
    camera.position.lerp(to.at, k);
    target?.lerp(to.look, k);
    if (zoom) { camera.zoom += (zoom - camera.zoom) * k; camera.updateProjectionMatrix(); }
    (controls as any)?.update?.();
  });
  return null;
}
const calm = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const TAG = 30;
export function Rig({ room, follow }: { room: RoomSpec; follow?: boolean }) {
  const mode = useStore(s => s.view.mode), dragging = useStore(s => s.dragging);
  const size = useThree(s => s.size);
  const cx = room.width / 2, cz = room.depth / 2, deep = room.depth + room.closet.depth, planZ = (deep - TAG) / 2, box = roomBox(size.width, size.height, 'plan');
  const zoom = Math.min(box.w / (room.width + 2 * TAG), box.h / (deep + TAG + 8));
  if (follow) return <Follow plan={mode === 'plan'} />;
  return (
    <>
      <Report />
      {mode === 'orbit' && (
        <>
          <PerspectiveCamera makeDefault fov={orbitFov(size.width, size.height)} near={4} far={4000} position={[cx + 175, 205, cz + 250]} />
          <OrbitControls makeDefault target={[cx, 30, cz]} enabled={!dragging} maxPolarAngle={Math.PI / 2 - 0.02} minDistance={25} maxDistance={900} enableDamping={!calm} dampingFactor={0.14} />
          <Home at={[cx + 175, 205, cz + 250]} look={[cx, 30, cz]} />
        </>
      )}
      {mode === 'plan' && (
        <>
          <OrthographicCamera makeDefault near={1} far={3000} position={[cx, 800, planZ + 0.01]} zoom={zoom} />
          <MapControls makeDefault target={[cx, 0, planZ]} enabled={!dragging} enableRotate={false} minZoom={1} maxZoom={40} enableDamping={false} />
          <Home at={[cx, 800, planZ + 0.01]} look={[cx, 0, planZ]} zoom={zoom} />
        </>
      )}
      {mode === 'walk' && <Walk room={room} />}
    </>
  );
}
