// GLB loading, cache, prop cloning, recolouring. All models are local (public/models), CC0.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();

export function load(path) {
  if (!cache.has(path)) cache.set(path, loader.loadAsync(path));
  return cache.get(path);
}

export const FURNITURE = [
  'exec-desk', 'desk', 'desk-corner', 'office-chair', 'desk-chair', 'desk-lamp', 'armchair', 'couch', 'sofa-corner',
  'coffee-machine', 'kitchen-bar', 'kitchen-cabinet', 'bookcase', 'round-table', 'table', 'floor-lamp', 'rug-rect',
  'rug-rounded', 'rug-round', 'plant-monstera', 'plant-big', 'plant-tall', 'plant-snake', 'plant-cactus', 'plant-pot',
  'plant-small', 'monitor', 'screen', 'keyboard', 'mouse', 'laptop', 'shelf', 'mic', 'coat-rack', 'trash', 'box-open',
  'box', 'coffee-table', 'side-table', 'speaker', 'cabinet',
];
export const PEOPLE = ['suit-man', 'hoodie-man', 'casual-man', 'casual-woman', 'dress-woman', 'punk-woman', 'punk-man', 'beard-man', 'field-woman'];

const furn = new Map();
export async function preload(onProgress) {
  let done = 0; const total = FURNITURE.length + PEOPLE.length;
  const tick = () => onProgress && onProgress(++done / total);
  await Promise.all([
    ...FURNITURE.map(async (n) => { try { furn.set(n, (await load(`/models/furniture/${n}.glb`)).scene); } catch (e) { console.warn('model missing', n, e); } tick(); }),
    ...PEOPLE.map(async (n) => { try { await load(`/models/people/${n}.glb`); } catch (e) { console.warn('model missing', n, e); } tick(); }),
  ]);
}

const box = new THREE.Box3();
const size = new THREE.Vector3();
const center = new THREE.Vector3();

/**
 * Furniture clone. opts:
 *  w|h|d   – target size (metres), scales along that axis (one is enough)
 *  colors  – { materialName|'*': '#hex' } recolouring
 *  rot     – y rotation (radians)
 *  shadow  – shadows (default true)
 * Pivot: bottom centre (y=0), x/z centred.
 */
export function prop(name, opts = {}) {
  const src = furn.get(name);
  const g = new THREE.Group();
  if (!src) return g;
  const o = src.clone(true);
  o.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = opts.shadow !== false; m.receiveShadow = true;
      if (opts.colors) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        const nm = mats.map((mat) => {
          const c = opts.colors[mat.name] ?? opts.colors['*'];
          if (!c) return mat;
          const k = mat.clone(); k.color = new THREE.Color(c); return k;
        });
        m.material = Array.isArray(m.material) ? nm : nm[0];
      }
      if (opts.rough != null) { m.material = m.material.clone(); m.material.roughness = opts.rough; }
    }
  });
  box.setFromObject(o); box.getSize(size); box.getCenter(center);
  let s = 1;
  if (opts.w) s = opts.w / size.x; else if (opts.h) s = opts.h / size.y; else if (opts.d) s = opts.d / size.z; else if (opts.s) s = opts.s;
  o.scale.multiplyScalar(s);
  o.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  g.add(o);
  if (opts.rot) g.rotation.y = opts.rot;
  g.userData.size = size.clone().multiplyScalar(s);
  return g;
}

export async function person(name) {
  const gltf = await load(`/models/people/${name}.glb`);
  const scene = SkeletonUtils.clone(gltf.scene);
  return { scene, animations: gltf.animations };
}

export function materialNames(name) {
  const set = new Set();
  furn.get(name)?.traverse((m) => { if (m.isMesh) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => set.add(x.name)); });
  return [...set];
}
