import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { N8AOPass } from 'n8ao';
import { DenoiseMaterial, WebGLPathTracer } from 'three-gpu-pathtracer';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { ceilingH } from '../model/geom';
import type { RoomSpec } from '../model/types';
import { useStore } from '../store';
import { isKitGLSL, kitShapeGLSL } from './Lights';
import { SKIN_FLAG } from './shared';
import type { LightModel } from './Lights';
import { ghostHidden, OVERLAY, withAllWalls } from './shared';
import type { Vis } from './shared';

import type { StillApi, StillState } from './still';

const BOTH = 1 | (1 << OVERLAY), STILL_PIXELS = 8e5;
const BOUNCES = 5, SHOW_AT = 3;

/* Three changes to the path tracer's shader, made in its source. If a newer three-gpu-pathtracer words these lines
   differently a change is skipped, with a warning, and the still render falls back to the library's own behaviour.

   Lamps. Its point lights are bare points: hard shadows, the same in every direction. Here a lamp has a size (the
   fan's kit is about 7″ across, a bulb about 3″), so shadows soften with distance as real ones do, and the fan's kit
   throws its light the way the live view's does (Lights.tsx).

   Wall skins. A wall the camera is looking through is drawn as a one-sided skin: seen from inside, invisible from
   behind. The library also lets light through the back of a one-sided surface, which would let the sun in through
   every such wall, so a skin (a material marked `matte`, a flag the library otherwise uses for something this app
   doesn't) always stops a shadow ray. */
function adaptPathTracer(pt: WebGLPathTracer) {
  const mat = (pt as any)._pathTracer?.material;
  if (!mat || mat.userData.adapted) return;
  let src: string = mat.fragmentShader;
  const swap = (what: string, from: string, to: string) => { if (src.includes(from)) src = src.replace(from, to); else console.warn(`Still render: the path tracer’s code for ${what} has changed; using its own.`); };
  swap('lamps', 'vec3 lightRay = light.u - rayOrigin;', `bool kit = ${isKitGLSL('light.decay')};
			float lampR = ( kit ? 3.4 : 1.5 ) * sqrt( ruv.y ), lampA = 6.2831853 * ruv.z;
			vec3 lightRay = light.u + vec3( lampR * cos( lampA ), 0.0, lampR * sin( lampA ) ) - rayOrigin;`);
  swap('lamps', 'rec.emission = light.color * light.intensity * distanceFalloff;', `rec.emission = light.color * light.intensity * distanceFalloff * ( kit ? ${kitShapeGLSL('rec.direction.y')} : 1.0 );`);
  swap('wall skins', 'if ( material.matte && state.firstRay ) {', 'if ( false ) {');
  swap('wall skins', 'if ( ! material.castShadow && isShadowRay ) {', `if ( material.${SKIN_FLAG} ) { result = true; break; }\n\t\t\t\tif ( ! material.castShadow && isShadowRay ) {`);
  mat.uniforms.bouncedLightCap = { value: 100 };
  swap('stray pixels', 'void main() {', 'uniform float bouncedLightCap;\n\t\t\t\tvoid main() {');
  swap('stray pixels', 'gl_FragColor.rgb += directLightContribution( - ray.direction, surf, state, hitPoint );', '{ vec3 lit = directLightContribution( - ray.direction, surf, state, hitPoint ); gl_FragColor.rgb += state.firstRay ? lit : min( lit, vec3( bouncedLightCap ) ); }');
  swap('stray pixels', 'gl_FragColor.rgb += ( surf.emission * state.throughputColor );', 'gl_FragColor.rgb += state.firstRay ? surf.emission * state.throughputColor : min( surf.emission * state.throughputColor, vec3( bouncedLightCap ) );');
  mat.fragmentShader = src;
  mat.userData.adapted = true;
  mat.needsUpdate = true;
}

/* An instanced mesh as one plain mesh, which is all the path tracer reads */
function baked(inst: THREE.InstancedMesh): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [], m = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < inst.count; i++) {
    const g = inst.geometry.clone();
    inst.getMatrixAt(i, m); g.applyMatrix4(m);
    if (inst.instanceColor) {
      inst.getColorAt(i, c);
      const n = g.getAttribute('position').count, col = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) col.set([c.r, c.g, c.b], k * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    parts.push(g);
  }
  const mat = (inst.material as THREE.Material).clone();
  if (inst.instanceColor) mat.vertexColors = true;
  const mesh = new THREE.Mesh(parts.length ? mergeGeometries(parts) : new THREE.BufferGeometry(), mat);
  for (const g of parts) g.dispose();
  mesh.position.copy(inst.position); mesh.quaternion.copy(inst.quaternion); mesh.scale.copy(inst.scale);
  return mesh;
}

const averages = new WeakMap<THREE.Texture, THREE.Color>();
function averageOf(t: THREE.Texture): THREE.Color {
  let c = averages.get(t);
  if (!c) {
    c = new THREE.Color(1, 1, 1);
    try {
      const cv = document.createElement('canvas'); cv.width = cv.height = 1;
      const ctx = cv.getContext('2d')!; ctx.drawImage(t.image as CanvasImageSource, 0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      c.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
    } catch { }
    averages.set(t, c);
  }
  return c;
}

function arrange(scene: THREE.Scene, vis: Vis): () => void {
  const was: [THREE.Object3D, boolean][] = [], extra: THREE.Mesh[] = [];
  const set = (o: THREE.Object3D, v: boolean) => { if (o.visible !== v) { was.push([o, o.visible]); o.visible = v; } };
  const insts: THREE.InstancedMesh[] = [];
  scene.traverse((o: any) => {
    if (o.userData.only) set(o, o.userData.only === 'still');
    else if (o.layers.mask === 1 << OVERLAY || o.isLine || o.isLineSegments2 || o.isLine2) set(o, false);
    else if (o.isInstancedMesh) insts.push(o);
    else if (o.isMesh && o.material && (o.material.isShaderMaterial || o.material.visible === false)) set(o, false);
  });
  scene.traverse(o => {
    if (!o.userData.ghost) return;
    const hidden = ghostHidden(o, vis);
    o.traverse((m: any) => { if (m.isMesh && !m.userData.only) set(m, m.userData.liner ? hidden : !hidden && m.visible); });
  });
  for (const inst of insts) {
    let shown = true;
    inst.traverseAncestors(a => { if (!a.visible) shown = false; });
    if (!shown || !inst.visible) continue;
    const mesh = baked(inst);
    inst.parent!.add(mesh); extra.push(mesh); set(inst, false);
  }
  // A projector's picture (the galaxy on the ceiling) isn't something the path tracer can throw, so in a still it
  // gives off that picture's average colour instead: the right glow in the right place, without the stars
  const tinted: [THREE.SpotLight, THREE.Color][] = [];
  scene.traverse((o: any) => { if (o.isSpotLight && o.map && o.visible) { tinted.push([o, o.color.clone()]); o.color.multiply(averageOf(o.map)); } });
  const env = scene.environment, bg = scene.background;
  scene.environment = null;
  scene.updateMatrixWorld(true);
  return () => {
    for (const [l, c] of tinted) l.color.copy(c);
    for (const [o, v] of was) o.visible = v;
    for (const m of extra) { m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    scene.environment = env; scene.background = bg;
  };
}

export function Engine({ room, model, plan, stamp, vis, api, onStill }: {
  room: RoomSpec; model: LightModel; plan: boolean; stamp: unknown; vis: { current: Vis };
  api?: { current: StillApi | null }; onStill?: (s: StillState) => void;
}) {
  const gl = useThree(s => s.gl), scene = useThree(s => s.scene), size = useThree(s => s.size), dpr = useThree(s => s.viewport.dpr), get = useThree(s => s.get);
  const S = useRef({ shadows: 4, tick: false, envDue: 0, envLeft: BOUNCES, envWork: null as THREE.WebGLRenderTarget | null, envTarget: null as THREE.WebGLRenderTarget | null, still: null as null | { target: number; undo: () => void; cam: THREE.Matrix4; proj: THREE.Matrix4; t0: number; told: number; done: boolean } });

  const kit = useMemo(() => {
    const ao = new N8AOPass(scene, new THREE.PerspectiveCamera(), 8, 8), c = ao.configuration;
    c.aoRadius = 26; c.distanceFalloff = 1; c.intensity = 2.4; c.aoSamples = 8; c.denoiseSamples = 4; c.denoiseRadius = 12;
    c.halfRes = true; c.gammaCorrection = false; c.screenSpaceRadius = false;
    (ao as any).autoDetectTransparency = false;
    ao.beautyRenderTarget.samples = 4;
    const composer = new EffectComposer(gl, new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType }));
    composer.addPass(ao); composer.addPass(new OutputPass());
    const flat = new OutputPass();
    flat.renderToScreen = true;
    const cubeRT = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: false });
    return { ao, composer, flat, cubeRT, cube: new THREE.CubeCamera(2, 2000, cubeRT), pmrem: new THREE.PMREMGenerator(gl), pt: null as WebGLPathTracer | null, clean: null as FullScreenQuad | null };
  }, [gl, scene]);
  if (import.meta.env.DEV) (gl as any).__kit = kit;
  useEffect(() => () => { kit.composer.dispose(); kit.cubeRT.dispose(); kit.pmrem.dispose(); S.current.envTarget?.dispose(); S.current.envWork?.dispose(); scene.environment = null; }, [kit, scene]);
  useEffect(() => { kit.composer.setPixelRatio(dpr); kit.composer.setSize(size.width, size.height); }, [kit, size.width, size.height, dpr]);
  useEffect(() => {
    gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.shadowMap.autoUpdate = false;
    return () => { gl.shadowMap.autoUpdate = true; };
  }, [gl]);

  const stop = () => {
    const s = S.current.still;
    if (!s) return;
    s.undo(); S.current.still = null; S.current.shadows = 2;
    onStill?.({ on: false, samples: 0, target: 0, seconds: 0 });
  };
  const start = (target = 160) => {
    if (S.current.still && target > S.current.still.target) { S.current.still.target = target; S.current.still.done = false; return; }
    stop();
    const camera = get().camera, undo = arrange(scene, vis.current);
    try {
      const pt = (kit.pt = kit.pt || new WebGLPathTracer(gl));
      adaptPathTracer(pt);
      pt.bounces = 5; pt.transmissiveBounces = 6; pt.filterGlossyFactor = 0.6; pt.multipleImportanceSampling = true;
      pt.renderScale = Math.min(1 / dpr, Math.sqrt(STILL_PIXELS / (size.width * size.height * dpr * dpr))); pt.tiles.set(2, 2); pt.dynamicLowRes = false; pt.rasterizeScene = false;
      pt.minSamples = 1; pt.fadeDuration = 0; pt.renderDelay = 0; pt.textureSize.set(1024, 1024);
      const ptMat = (pt as any)._pathTracer?.material;
      if (ptMat?.uniforms.bouncedLightCap) ptMat.uniforms.bouncedLightCap.value = 10 / model.exposure;
      pt.setScene(scene, camera);
      S.current.still = { target, undo, cam: camera.matrixWorld.clone(), proj: (camera as THREE.PerspectiveCamera).projectionMatrix.clone(), t0: performance.now(), told: -1, done: false };
      onStill?.({ on: true, samples: 0, target, seconds: 0 });
    } catch (e) { undo(); console.error('still render failed to start', e); }
  };
  if (api) api.current = { start, stop, state: () => { const s = S.current.still; return s && kit.pt ? { on: true, samples: Math.floor(kit.pt.samples), target: s.target, seconds: (performance.now() - s.t0) / 1000 } : { on: false, samples: 0, target: 0, seconds: 0 }; } };
  useEffect(() => () => stop(), []);

  useEffect(() => { const s = S.current; s.shadows = 3; s.envDue = performance.now() + 140; s.envLeft = BOUNCES; stop(); }, [stamp, model, plan]);
  useEffect(() => { const t = setTimeout(() => { S.current.envDue = performance.now(); S.current.envLeft = BOUNCES; }, 1600); return () => clearTimeout(t); }, []);

  useFrame(state => {
    const camera = state.camera as THREE.PerspectiveCamera, s = S.current, now = performance.now();
    gl.toneMapping = model.studio ? THREE.NoToneMapping : THREE.NeutralToneMapping;
    gl.toneMappingExposure = model.exposure;
    { const c = kit.ao.configuration, r = model.studio ? 7 : 26, k = model.studio ? 1.3 : 2.4; if (c.aoRadius !== r) c.aoRadius = r; if (c.intensity !== k) c.intensity = k; }

    if (s.still && kit.pt) {
      const pt = kit.pt, st = s.still;
      if (!camera.matrixWorld.equals(st.cam) || !camera.projectionMatrix.equals(st.proj)) { stop(); }
      else {
        if (pt.samples < st.target) pt.renderSample();
        else if (!st.done) {
          st.done = true;
          const quad = (kit.clean = kit.clean || new FullScreenQuad(new DenoiseMaterial())), m = quad.material as any;
          m.map = pt.target.texture; m.sigma = 2.2; m.kSigma = 1.3; m.threshold = 0.06 / model.exposure;
          gl.setRenderTarget(null); quad.render(gl);
        }
        const n = Math.floor(pt.samples);
        if (n !== st.told) { st.told = n; onStill?.({ on: true, samples: n, target: st.target, seconds: (now - st.t0) / 1000 }); }
        return;
      }
    }

    if (s.shadows > 0 && !(useStore.getState().dragging && (s.tick = !s.tick))) { gl.shadowMap.needsUpdate = true; s.shadows--; }
    if (model.studio) {
      if (scene.environment) { scene.environment = null; s.envTarget?.dispose(); s.envTarget = null; }
      s.envLeft = 0;
    } else if (s.envLeft > 0 && now >= s.envDue && !useStore.getState().dragging) {
      const shown = scene.environment, step = BOUNCES - s.envLeft, clip = gl.clippingPlanes;
      scene.environment = step === 0 ? null : s.envWork!.texture;
      gl.clippingPlanes = [];
      kit.cube.position.set(room.width / 2, ceilingH(room) * 0.46, room.depth / 2);
      withAllWalls(scene, vis.current, () => kit.cube.update(gl, scene));
      gl.clippingPlanes = clip;
      const next = kit.pmrem.fromCubemap(kit.cubeRT.texture);
      if (s.envWork && s.envWork !== s.envTarget) s.envWork.dispose();
      s.envWork = next; s.envLeft--;
      if (step + 1 >= SHOW_AT || !shown) { if (s.envTarget && s.envTarget !== next) s.envTarget.dispose(); s.envTarget = next; scene.environment = next.texture; }
      else scene.environment = shown;
      s.envDue = now + (step + 1 >= SHOW_AT ? 220 : 20);
    }

    camera.layers.mask = 1;
    if (plan) {
      gl.setRenderTarget(kit.ao.beautyRenderTarget); gl.render(scene, camera);
      gl.setRenderTarget(null); kit.flat.render(gl, null as any, kit.ao.beautyRenderTarget, 0, false);
    } else {
      gl.setRenderTarget(null);
      kit.ao.camera = camera;
      kit.composer.render();
    }
    camera.layers.mask = 1 << OVERLAY;
    const auto = gl.autoClear, bg = scene.background;
    gl.autoClear = false; scene.background = null; gl.clearDepth();   // a coloured background would wipe the picture
    gl.toneMapping = THREE.NoToneMapping; gl.toneMappingExposure = 1;
    gl.render(scene, camera);
    gl.autoClear = auto; scene.background = bg;
    camera.layers.mask = BOTH;
  }, 1);
  return null;
}
