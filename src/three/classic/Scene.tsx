import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { checksOf } from '../../model/checks';
import { useStore } from '../../store';
import { DeskCables, usePlanAsDrawn } from '../Cables';
import { dropTarget, floorEvents, missed, OverlayView, Pieces, PlanCut, Track, useSceneOf, WallMark } from '../InRoom';
import { Measures } from '../Measures';
import { Portraits } from '../Portraits';
import { Rig, VisUpdate } from '../Rig';
import { OVERLAY, VisCtx } from '../shared';
import type { Vis } from '../shared';
import { stage } from '../stage';
import { lightModel, Lights } from './Lights';
import { PieceMesh } from './Pieces';
import { RoomShell } from './Room';

function SeeOverlays() {
  useFrame(({ camera }) => { camera.layers.enable(OVERLAY); });
  return null;
}

export function ClassicScene({ scenarioId, follow = false }: { scenarioId: string; follow?: boolean }) {
  const { room, sc } = useSceneOf(scenarioId), mode = useStore(s => s.view.mode), plan = usePlanAsDrawn(sc);
  const vis = useRef<Vis>({ walls: { window: false, right: false, door: false, left: false }, ceiling: false });
  const lamps = sc.objects.filter(o => (o.kind === 'lamp' || o.kind === 'floorLamp') && o.props.on).length;
  const model = useMemo(() => lightModel(room, sc.light, lamps), [room, sc.light, lamps]);
  const bad = useMemo(() => new Set(checksOf(room, sc).filter(c => c.level === 'fail').flatMap(c => c.ids || [])), [room, sc]);
  const live = !follow, floor = useMemo(() => floorEvents(room, live), [room, live]);
  return (
    <div className={`stage${follow ? ' other' : ''}`} {...dropTarget(live)}>
      <Canvas shadows="soft" dpr={[1, 2]} gl={{ antialias: true, preserveDrawingBuffer: true, toneMapping: THREE.NeutralToneMapping }}
        onCreated={state => { state.gl.toneMapping = THREE.NeutralToneMapping; if (live) { stage.get = state.get; stage.vis = vis; } }} onPointerMissed={live ? missed : undefined}>
        <color attach="background" args={[sc.light.studio ? '#2a2a2e' : '#17161b']} />
        <VisCtx.Provider value={vis}>
          <Rig room={room} follow={follow} />
          <VisUpdate room={room} />
          <PlanCut on={mode === 'plan'} />
          <SeeOverlays />
          <Lights room={room} light={sc.light} model={model} />
          <RoomShell room={room} paint={sc.paint} light={sc.light} sky={model.sky} plan={mode === 'plan'} inside={mode === 'walk'} onFloor={floor} />
          <Pieces sc={sc} room={room} bulb={model.bulb} live={live} bad={bad} Body={PieceMesh} />
          <DeskCables room={room} sc={sc} plan={plan} />
          {live && <><Measures room={room} sc={sc} /><OverlayView /><WallMark room={room} /><Track room={room} /><Portraits Body={PieceMesh} /></>}
        </VisCtx.Provider>
      </Canvas>
    </div>
  );
}
