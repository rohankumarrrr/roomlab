import { useMemo } from 'react';
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { ceilingH, clamp, openings } from '../model/geom';
import { hexToRgb } from '../model/paints';
import { kelvinRGB, sunAt, sunDir } from '../model/sun';
import type { LightState, RoomSpec } from '../model/types';

RectAreaLightUniformsLib.init();

const KIT = { up: 0.14, nadir: 0.6 };
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const kitShape = (above: number) => (KIT.up + (1 - KIT.up) * sstep(-0.6, -0.05, above)) * (1 + (KIT.nadir - 1) * sstep(0.55, 1, above)) * sstep(-0.86, -0.72, above);
const KIT_DECAY = 2.001;
export const kitShapeGLSL = (above: string) => `( mix( ${KIT.up.toFixed(3)}, 1.0, smoothstep( -0.6, -0.05, ${above} ) ) * mix( 1.0, ${KIT.nadir.toFixed(3)}, smoothstep( 0.55, 1.0, ${above} ) ) * smoothstep( -0.86, -0.72, ${above} ) )`;
export const isKitGLSL = (decay: string) => `( abs( ${decay} - ${KIT_DECAY.toFixed(4)} ) < 0.0005 )`;
{
  const hook = 'light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );', chunk = THREE.ShaderChunk.lights_pars_begin;
  if (chunk.includes(hook) && !chunk.includes(isKitGLSL('pointLight.decay')))
    THREE.ShaderChunk.lights_pars_begin = chunk.replace(hook, `${hook}
		if ${isKitGLSL('pointLight.decay')} {
			float above = dot( light.direction, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) );
			light.color *= ${kitShapeGLSL('above')};
		}`);
}

type V3 = [number, number, number];
const BULB_CD = 5300;
export const LAMP_CD = 3000;
export const FLOOR_LAMP_CD = 5300;
const SKY = 200;
const SUN = 1500;
const SHADE = 0.07;
const NIGHT_EXPOSURE = 0.68;

const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const srgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
const hex = (c: number[]) => '#' + c.map(v => Math.round(clamp(srgb(clamp(v, 0, 1)), 0, 1) * 255).toString(16).padStart(2, '0')).join('');
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
const lum = (c: number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const white = (k: number) => kelvinRGB(k).map(lin);
const unit = (c: number[]) => { const m = Math.max(...c) || 1; return c.map(v => v / m); };

export interface LightModel {
  studio: boolean;
  day: number;
  sky: { color: string; radiance: number };
  sun: { dir: V3; irradiance: number; color: string; el: number; az: number };
  bulb: { color: string; power: number };
  fan: number;
  shade: number;
  exposure: number;
}

export function lightModel(room: RoomSpec, l: LightState, lamps: number): LightModel {
  const { az, el } = sunAt(room.lat, l.month, l.hour), dir = sunDir(az, Math.max(el, 0.5), room.facing);
  const t = clamp((el + 6) / 14, 0, 1), day = l.sun ? t * t * (3 - 2 * t) : 0, sinEl = Math.sin((Math.max(el, 0) * Math.PI) / 180);
  const low = clamp(1 - el / 16, 0, 1);
  const skyRgb = mix([0.62, 0.8, 1], [1, 0.7, 0.52], day * low * 0.55), sunRgb = white(2400 + 3400 * clamp(el / 28, 0, 1));
  const skyL = SKY * Math.pow(day, 1.5) * (0.35 + 0.65 * clamp(sinEl * 1.6, 0, 1));
  const sunE = l.sun && el > 0 ? SUN * Math.exp(-0.22 / Math.max(sinEl, 0.02)) : 0;
  const bulbRgb = l.tint ? mix([1, 1, 1], hexToRgb(l.tint).map(v => lin(v / 255)), 0.88) : white(l.kelvin);
  const fan = l.fan ? 3 * BULB_CD * l.brightness : 0;

  const win = room.window.opening * room.window.height, through = [0, 1].reduce((a, i) => a + (1 - l.blinds[i] * (1 - SHADE)) / 2, 0);
  const fBulb = 4 * Math.PI * (fan + lamps * LAMP_CD * l.brightness), fSky = Math.PI * skyL * win * through, fSun = sunE * win * Math.max(0, -dir[2]) * through;
  const total = fBulb + fSky + fSun;
  const bulbW = l.tint ? [1, 1, 1] : unit(bulbRgb), skyW = unit(skyRgb), sunW = unit(sunRgb);
  const seen = total > 1 ? [0, 1, 2].map(i => (bulbW[i] * fBulb + skyW[i] * fSky + sunW[i] * fSun) / total) : [1, 1, 1];
  const wp = mix([1, 1, 1], seen.map(v => v / (lum(seen) || 1)), 0.93);
  const adapt = (c: number[], keep = 1) => { const a = c.map((v, i) => v / wp[i]), k = keep / (Math.max(...a) || 1); return a.map(v => v * k); };

  const area = 2 * room.width * room.depth + 2 * (room.width + room.depth) * ceilingH(room);
  const level = (2 * total) / area, ref = (2 * 4 * Math.PI * 3 * BULB_CD * 0.85) / area, ratio = Math.max(level, ref * 0.02) / ref;
  const exposure = NIGHT_EXPOSURE * Math.pow(ratio, ratio < 1 ? -0.5 : -0.96);
  return {
    studio: l.studio, day,
    sky: { color: hex(adapt(skyRgb)), radiance: Math.max(skyL, 0.012) },
    sun: { dir, irradiance: sunE, color: hex(adapt(sunRgb)), el, az },
    bulb: { color: hex(adapt(bulbRgb)), power: l.brightness },
    fan, shade: SHADE, exposure: l.studio ? 1 : exposure,
  };
}

export function fanKit(room: RoomSpec) {
  const H = ceilingH(room), cx = room.width / 2, cz = room.depth / 2, y = H - room.fan.drop - 6.6, tilt = 0.6;
  const shades = [0, 1, 2].map(i => {
    const a = (i * 2 * Math.PI) / 3 + 0.5, axis: V3 = [Math.cos(a) * Math.sin(tilt), -Math.cos(tilt), Math.sin(a) * Math.sin(tilt)];
    return { pos: [cx + Math.cos(a) * 3.6, y, cz + Math.sin(a) * 3.6] as V3, axis, angle: a, tilt };
  });
  return { centre: [cx, y - 1.4, cz] as V3, shades, shadeLen: 4.6, mouth: 2.55 };
}

export function Lights({ room, light, model }: { room: RoomSpec; light: LightState; model: LightModel }) {
  const H = ceilingH(room), cx = room.width / 2, cz = room.depth / 2;
  const win = openings(room).find(o => o.id === 'window')!, kit = useMemo(() => fanKit(room), [room]);
  const target = useMemo(() => { const o = new THREE.Object3D(); o.position.set(cx, 20, cz); o.updateMatrixWorld(); return o; }, [cx, cz]);
  if (light.studio) {
    return (
      <>
        <ambientLight intensity={Math.PI} color="#ffffff" />
        <primitive object={target} />
        <directionalLight position={[cx + 34, H + 200, cz + 26]} target={target} intensity={0.1 * Math.PI} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0005} shadow-normalBias={0.5}
          shadow-camera-left={-170} shadow-camera-right={170} shadow-camera-top={170} shadow-camera-bottom={-170} shadow-camera-near={10} shadow-camera-far={700} shadow-radius={5} />
      </>
    );
  }
  const { sun, sky } = model, h = win.v1 - win.v0, half = (win.u1 - win.u0) / 2;
  return (
    <>
      <primitive object={target} />
      {sun.irradiance > 0 && (
        <directionalLight position={[cx + sun.dir[0] * 320, 20 + sun.dir[1] * 320, cz + sun.dir[2] * 320]} target={target} intensity={sun.irradiance} color={sun.color} castShadow
          shadow-mapSize={[4096, 4096]} shadow-bias={-0.0004} shadow-normalBias={0.6} shadow-radius={2.2}
          shadow-camera-left={-150} shadow-camera-right={150} shadow-camera-top={150} shadow-camera-bottom={-150} shadow-camera-near={20} shadow-camera-far={800} />
      )}
      {sky.radiance > 0.5 && [0, 1].flatMap(i => {
        const b = clamp(light.blinds[i], 0, 1), x = win.u0 + half / 2 + i * half, open = h * (1 - b), out: any[] = [];
        if (open > 1) out.push(<rectAreaLight key={`o${i}`} position={[x, win.v0 + open / 2, -2.4]} rotation={[0, Math.PI, 0]} width={half} height={open} intensity={sky.radiance} color={sky.color} />);
        if (b > 0.02 && sky.radiance * model.shade > 0.4) out.push(<rectAreaLight key={`s${i}`} position={[x, win.v1 - (h * b) / 2, -0.5]} rotation={[0, Math.PI, 0]} width={half - 2} height={h * b} intensity={sky.radiance * model.shade} color={sky.color} />);
        return out;
      })}
      {model.fan > 0 && (
        <pointLight position={kit.centre} color={model.bulb.color} intensity={model.fan} decay={KIT_DECAY} castShadow
          shadow-mapSize={[1024, 1024]} shadow-bias={-0.004} shadow-normalBias={0.35} shadow-radius={9} shadow-camera-near={2} shadow-camera-far={320} />
      )}
    </>
  );
}
