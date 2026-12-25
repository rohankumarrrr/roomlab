import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function merged(inst: THREE.InstancedMesh, which: number[], geometry: THREE.BufferGeometry, coloured = false): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], m = new THREE.Matrix4(), c = new THREE.Color();
  for (const i of which) {
    const g = geometry.clone();
    inst.getMatrixAt(i, m); g.applyMatrix4(m);
    if (coloured) {
      inst.getColorAt(i, c);
      const n = g.getAttribute('position').count, col = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) col.set([c.r, c.g, c.b], k * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    parts.push(g);
  }
  const all = parts.length ? mergeGeometries(parts) : new THREE.BufferGeometry();
  for (const g of parts) g.dispose();
  return all;
}
function inPlaceOf(inst: THREE.InstancedMesh, geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(inst.position); mesh.quaternion.copy(inst.quaternion); mesh.scale.copy(inst.scale);
  mesh.visible = inst.visible;
  return mesh;
}
const everyOne = (inst: THREE.InstancedMesh) => Array.from({ length: inst.count }, (_, i) => i);

/* An instanced mesh as one plain mesh, which is all the path tracer reads */
export function baked(inst: THREE.InstancedMesh): THREE.Mesh {
  const material = (inst.material as THREE.Material).clone();
  if (inst.instanceColor) material.vertexColors = true;
  return inPlaceOf(inst, merged(inst, everyOne(inst), inst.geometry, !!inst.instanceColor), material);
}

function bothSides(front: THREE.BufferGeometry): THREE.BufferGeometry {
  const back = front.clone(), index = back.index!, normal = back.getAttribute('normal');
  for (let i = 0; i < index.count; i += 3) { const a = index.getX(i); index.setX(i, index.getX(i + 1)); index.setX(i + 1, a); }
  if (normal) for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
  const out = mergeGeometries([front, back]);
  back.dispose();
  return out;
}
const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap'] as const;
/* One plain mesh for each colour, with a back as well as a front, which is all a .usdz can say */
export function bakedByColour(inst: THREE.InstancedMesh): THREE.Mesh[] {
  if (!inst.count) return [];
  const from = inst.material as THREE.MeshStandardMaterial, c = new THREE.Color(), byColour = new Map<string, number[]>();
  for (const i of everyOne(inst)) {
    if (inst.instanceColor) inst.getColorAt(i, c);
    const key = c.toArray().join();
    if (!byColour.has(key)) byColour.set(key, []);
    byColour.get(key)!.push(i);
  }
  const plain = inst.geometry.clone(), twoSided = from.side === THREE.DoubleSide && !!plain.index;
  if (!MAPS.some(map => from[map])) for (const name of Object.keys(plain.attributes)) if (/^uv/.test(name)) plain.deleteAttribute(name);
  const geometry = twoSided ? bothSides(plain) : plain;
  if (twoSided) plain.dispose();
  const out = [...byColour].map(([key, which]) => {
    const material = from.clone(), [r, g, b] = key.split(',').map(Number);
    material.color.multiply(c.setRGB(r, g, b));
    if (twoSided) material.side = THREE.FrontSide;
    return inPlaceOf(inst, merged(inst, which, geometry), material);
  });
  geometry.dispose();
  return out;
}
