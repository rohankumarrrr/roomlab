import { useMemo } from 'react';
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { ceilingH, clamp, openings } from '../../model/geom';
import { hexToRgb } from '../../model/paints';
import { kelvinRGB, sunAt, sunDir } from '../../model/sun';
import type { LightState, RoomSpec } from '../../model/types';

RectAreaLightUniformsLib.init();

const hex = (rgb: number[]) => '#' + rgb.map(v => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (h: string) => hexToRgb(h).map(v => v / 255);

export interface LightModel {
  sky: string; bulb: { color: string; power: number };
  sun: { dir: [number, number, number]; power: number; color: string; el: number; az: number };
  window: number; ambient: { power: number; color: string }; day: number;
}

export function lightModel(room: RoomSpec, l: LightState, lamps: number): LightModel {
  const { az, el } = sunAt(room.lat, l.month, l.hour);
  const t = clamp((el + 5) / 17, 0, 1), day = l.sun ? t * t * (3 - 2 * t) : 0;
  const low = clamp(1 - el / 14, 0, 1);
  const open = 1 - ((l.blinds[0] + l.blinds[1]) / 2) * 0.93;
  const bulbRgb = l.tint ? mix([1, 1, 1], rgb(l.tint), 0.8) : mix([1, 1, 1], kelvinRGB(l.kelvin), 0.38);
  const bulbs = (l.fan ? l.brightness : 0) + lamps * 0.18 * l.brightness;
  const skyRgb = mix(mix([0.035, 0.05, 0.1], [0.8, 0.89, 0.97], day), [0.96, 0.78, 0.62], day * low * 0.5);
  const dayW = day * open * 0.95, bulbW = bulbs * 1.15;
  const ambRgb = mix(mix([1, 1, 1], [0.93, 0.96, 1], dayW / (dayW + bulbW + 0.3)), bulbRgb, bulbW / (dayW + bulbW + 0.3));
  return {
    sky: hex(skyRgb), day,
    bulb: { color: hex(bulbRgb), power: l.brightness },
    sun: { dir: sunDir(az, Math.max(el, 0.5), room.facing), power: l.sun && el > 0 ? 2.7 * clamp(el / 18, 0.12, 1) : 0, color: hex(mix([1, 1, 1], kelvinRGB(2600 + 3400 * clamp(el / 30, 0, 1)), 0.6)), el, az },
    window: 6 * day * open,
    ambient: { power: 0.42 + dayW + bulbW, color: hex(ambRgb) },
  };
}

export function Lights({ room, light, model }: { room: RoomSpec; light: LightState; model: LightModel }) {
  const H = ceilingH(room), cx = room.width / 2, cz = room.depth / 2;
  const win = openings(room).find(o => o.id === 'window')!;
  const target = useMemo(() => { const o = new THREE.Object3D(); o.position.set(cx, 20, cz); o.updateMatrixWorld(); return o; }, [cx, cz]);
  const down = useMemo(() => { const o = new THREE.Object3D(); o.position.set(cx, 0, cz); o.updateMatrixWorld(); return o; }, [cx, cz]);
  const open = 1 - (light.blinds[0] + light.blinds[1]) / 2, wh = Math.max(4, (win.v1 - win.v0) * Math.max(0.12, open));

  if (light.studio) {
    return (
      <>
        <ambientLight intensity={2.55} color="#ffffff" />
        <primitive object={target} />
        <directionalLight position={[cx + 60, H + 200, cz + 90]} target={target} intensity={0.85} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0005} shadow-normalBias={0.5}
          shadow-camera-left={-170} shadow-camera-right={170} shadow-camera-top={170} shadow-camera-bottom={-170} shadow-camera-near={10} shadow-camera-far={700} shadow-radius={6} />
      </>
    );
  }
  const { sun } = model;
  return (
    <>
      <ambientLight intensity={model.ambient.power} color={model.ambient.color} />
      <hemisphereLight args={['#ffffff', room.floor, 0.22 + model.day * 0.25]} />
      <primitive object={target} />
      <primitive object={down} />
      {sun.power > 0 && (
        <directionalLight position={[cx + sun.dir[0] * 320, 20 + sun.dir[1] * 320, cz + sun.dir[2] * 320]} target={target} intensity={sun.power} color={sun.color} castShadow
          shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.6}
          shadow-camera-left={-150} shadow-camera-right={150} shadow-camera-top={150} shadow-camera-bottom={-150} shadow-camera-near={20} shadow-camera-far={800} />
      )}
      {model.window > 0.05 && (
        <rectAreaLight position={[(win.u0 + win.u1) / 2, win.v0 + wh / 2, 0.8]} rotation={[0, Math.PI, 0]} width={win.u1 - win.u0} height={wh} intensity={model.window} color={model.sky} />
      )}
      {light.fan && (
        <>
          <spotLight position={[cx, H - room.fan.drop - 8, cz]} target={down} angle={1.38} penumbra={0.9} color={model.bulb.color} intensity={model.bulb.power * 9000} decay={2} castShadow
            shadow-mapSize={[1024, 1024]} shadow-bias={-0.002} shadow-normalBias={0.8} shadow-camera-near={4} shadow-camera-far={300} />
          <pointLight position={[cx, H - room.fan.drop - 10, cz]} color={model.bulb.color} intensity={model.bulb.power * 700} decay={2} />
        </>
      )}
    </>
  );
}
