import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { USDZExporter } from 'three/examples/jsm/exporters/USDZExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { openings } from '../model/geom';
import type { RoomSpec } from '../model/types';
import { activeOf, useStore, withChildren } from '../store';
import type { Overlay } from '../store';
import { bakedByColour } from './baked';
import { stage } from './stage';
import { bakeMeanIntoColour } from './textures';

const METRES = 0.0254;

function outline(room: RoomSpec): THREE.Group {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: '#8A6CFF', roughness: 0.6 });
  const bar = (x0: number, z0: number, x1: number, z1: number, h = 0.5) => {
    const len = Math.hypot(x1 - x0, z1 - z0), m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x1 - x0) > 0.01 ? len : 1.2, h, Math.abs(z1 - z0) > 0.01 ? len : 1.2), mat);
    m.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2);
    g.add(m);
  };
  const W = room.width, D = room.depth, door = openings(room).find(o => o.id === 'door')!, win = openings(room).find(o => o.id === 'window')!;
  bar(0, 0, W, 0); bar(0, 0, 0, D); bar(W, 0, W, D);
  bar(W, D, W - door.u0, D); bar(W - door.u1, D, 0, D);
  bar(win.u0, 0, win.u1, 0, 2.5);
  return g;
}

const leaned = new WeakMap<THREE.Material, THREE.Material>();
function lean(m: THREE.MeshStandardMaterial): THREE.Material {
  let c = leaned.get(m) as THREE.MeshStandardMaterial | undefined;
  if (!c) { c = m.clone(); leaned.set(m, c); }
  c.copy(m);
  c.normalMap = null; c.roughnessMap = null;
  bakeMeanIntoColour(c);
  if (c.emissiveIntensity > 1) c.emissiveIntensity = 1;
  if (c.emissiveIntensity > 0 && c.color.getHex() === 0) c.color.set('#f4f1e8');
  return c;
}

function collect(ids: string[] | null, withOutline: boolean): THREE.Scene | null {
  if (!stage.get) return null;
  const live = stage.get().scene, st = useStore.getState(), room = st.design.room, sc = activeOf(st.design);
  const want = ids ? withChildren(ids, sc.objects) : null, root = new THREE.Group();
  live.updateMatrixWorld(true);
  live.traverse(o => {
    const id = o.userData && o.userData.piece;
    if (!id || (want && !want.has(id))) return;
    const c = o.clone(true);
    c.visible = true;
    o.matrixWorld.decompose(c.position, c.quaternion, c.scale);
    const drop: THREE.Object3D[] = [], many: THREE.InstancedMesh[] = [];
    c.traverse((n: any) => { if (n.isInstancedMesh && n.visible && n.material?.isMeshStandardMaterial) many.push(n); });
    for (const inst of many) if (inst.parent) { inst.parent.add(...bakedByColour(inst)); inst.removeFromParent(); }
    c.traverse((n: any) => {
      if (n.isLight || n.isLine || n.isLineSegments || n.isInstancedMesh || n.visible === false || (n.isMesh && !(n.material && n.material.isMeshStandardMaterial))) drop.push(n);
      else if (n.isMesh) n.material = lean(n.material);
    });
    for (const n of drop) n.removeFromParent();
    root.add(c);
  });
  if (!root.children.length) return null;
  if (want) {
    const box = new THREE.Box3().setFromObject(root);
    root.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  } else {
    if (withOutline) root.add(outline(room));
    root.position.set(-room.width / 2, 0, -room.depth / 2);
  }
  const scaled = new THREE.Group();
  scaled.scale.setScalar(METRES);
  scaled.add(root);
  const scene = new THREE.Scene();
  scene.add(scaled);
  scene.updateMatrixWorld(true);
  return scene;
}

export async function exportUSDZ(ids: string[] | null, withOutline = true): Promise<Blob | null> {
  const scene = collect(ids, withOutline);
  if (!scene) return null;
  const data = await new USDZExporter().parseAsync(scene, { quickLookCompatible: true, maxTextureSize: 1024 } as any);
  return new Blob([data as any], { type: 'model/vnd.usdz+zip' });
}
export async function exportGLB(ids: string[] | null): Promise<Blob | null> {
  const scene = collect(ids, false);
  if (!scene) return null;
  const data = await new GLTFExporter().parseAsync(scene, { binary: true });
  return new Blob([data as ArrayBuffer], { type: 'model/gltf-binary' });
}
export function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export async function loadOverlay(file: File, room: RoomSpec): Promise<Overlay> {
  const ext = (file.name.split('.').pop() || '').toLowerCase(), url = URL.createObjectURL(file);
  let obj: THREE.Object3D;
  try {
    if (ext === 'glb' || ext === 'gltf') obj = (await new GLTFLoader().loadAsync(url)).scene;
    else if (ext === 'obj') obj = await new OBJLoader().loadAsync(url);
    else if (['usdz', 'usd', 'usda', 'usdc'].includes(ext)) obj = await new USDLoader().loadAsync(url);
    else throw new Error('Roomlab reads .glb, .gltf, .obj and .usdz models, and RoomPlan’s .json.');
  } finally { URL.revokeObjectURL(url); }
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3());
  if (!isFinite(size.x) || size.x + size.y + size.z === 0) throw new Error('That file has nothing in it to show.');
  const scale = Math.max(size.x, size.y, size.z) < 30 ? 1 / METRES : 1;
  const mat = new THREE.MeshBasicMaterial({ color: '#45CFFF', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  obj.traverse((m: any) => { if (m.isMesh) m.material = mat; });
  obj.position.sub(new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2));
  const holder = new THREE.Group();
  holder.add(obj);
  return { name: file.name, object: holder, material: mat, x: room.width / 2, z: room.depth / 2, rot: 0, scale, opacity: 0.35, size: [size.x * scale, size.z * scale, size.y * scale] };
}
