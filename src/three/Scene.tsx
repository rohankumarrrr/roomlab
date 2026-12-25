import { useEffect, useMemo, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { checksOf } from '../model/checks';
import { useStore } from '../store';
import { DeskCables, usePlanAsDrawn } from './Cables';
import { ClassicScene } from './classic/Scene';
import { Engine } from './Engine';
import { getGraphics, setGraphics, useGraphics } from './graphics';
import { dropTarget, floorEvents, missed, OverlayView, Pieces, PlanCut, Track, useSceneOf, WallMark } from './InRoom';
import { lightModel, Lights } from './Lights';
import { Measures } from './Measures';
import { PieceMesh } from './Pieces';
import { Portraits } from './Portraits';
import { Rig, VisUpdate } from './Rig';
import { RoomShell } from './Room';
import { GlowCtx, glowOf, VisCtx } from './shared';
import type { Vis } from './shared';
import { stage } from './stage';
import { still } from './still';
import type { StillApi } from './still';

function RealisticScene({ scenarioId, follow = false }: { scenarioId: string; follow?: boolean }) {
  const { room, sc } = useSceneOf(scenarioId), mode = useStore(s => s.view.mode), plan = usePlanAsDrawn(sc);
  const vis = useRef<Vis>({ walls: { window: false, right: false, door: false, left: false }, ceiling: false });
  const lamps = sc.objects.filter(o => (o.kind === 'lamp' || o.kind === 'floorLamp') && o.props.on).length;
  const model = useMemo(() => lightModel(room, sc.light, lamps), [room, sc.light, lamps]);
  const bad = useMemo(() => new Set(checksOf(room, sc).filter(c => c.level === 'fail').flatMap(c => c.ids || [])), [room, sc]);
  const live = !follow, glow = useMemo(() => glowOf(model.studio, model.exposure), [model.studio, model.exposure]);
  const backdrop = useMemo(() => new THREE.Color(sc.light.studio ? '#2a2a2e' : '#131217').multiplyScalar(1 / model.exposure), [sc.light.studio, model.exposure]);
  const stamp = useMemo(() => ({}), [sc, room, plan]), floor = useMemo(() => floorEvents(room, live), [room, live]);
  const engine = useRef<StillApi | null>(null);
  useEffect(() => {
    if (!live) return;
    still.attach({ start: n => engine.current?.start(n), stop: () => engine.current?.stop(), state: () => engine.current?.state() ?? { on: false, samples: 0, target: 0, seconds: 0 } });
    return () => { still.attach(null); };
  }, [live]);
  return (
    <div className={`stage${follow ? ' other' : ''}`} {...dropTarget(live)}>
      <Canvas shadows="percentage" dpr={[1, 2]} gl={{ antialias: true, preserveDrawingBuffer: true, toneMapping: THREE.NeutralToneMapping }}
        onCreated={state => { if (live) { stage.get = state.get; stage.vis = vis; } }} onPointerMissed={live ? missed : undefined}>
        <color attach="background" args={[backdrop]} />
        <VisCtx.Provider value={vis}><GlowCtx.Provider value={glow}>
          <Rig room={room} follow={follow} />
          <VisUpdate room={room} />
          <PlanCut on={mode === 'plan'} />
          <Engine room={room} model={model} plan={mode === 'plan'} stamp={stamp} vis={vis} api={live ? engine : undefined} onStill={live ? still.set : undefined} />
          <Lights room={room} light={sc.light} model={model} />
          <RoomShell room={room} paint={sc.paint} light={sc.light} model={model} plan={mode === 'plan'} onFloor={floor} />
          <Pieces sc={sc} room={room} bulb={model.bulb} live={live} bad={bad} Body={PieceMesh} />
          <DeskCables room={room} sc={sc} plan={plan} />
          {live && <><Measures room={room} sc={sc} /><OverlayView /><WallMark room={room} /><Track room={room} /><Portraits Body={PieceMesh} /></>}
        </GlowCtx.Provider></VisCtx.Provider>
      </Canvas>
    </div>
  );
}

export function Scene({ scenarioId, follow = false }: { scenarioId: string; follow?: boolean }) {
  const g = useGraphics();
  useEffect(() => {
    if (follow || !import.meta.env.DEV) return;
    (window as any).roomlabGraphics = { get: getGraphics, set: setGraphics };
    (window as any).roomlabRender = { start: (n?: number) => still.start(n), stop: () => still.stop(), samples: () => still.samples(), three: () => stage.get?.() };
    return () => { delete (window as any).roomlabRender; };
  }, [follow]);
  return g === 'classic' ? <ClassicScene key="classic" scenarioId={scenarioId} follow={follow} /> : <RealisticScene key="realistic" scenarioId={scenarioId} follow={follow} />;
}
