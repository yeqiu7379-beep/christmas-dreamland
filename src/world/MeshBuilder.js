// ============================================================
// MeshBuilder — batches many primitives per material and merges
// them into a handful of meshes (big win for draw calls).
// ============================================================
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

function normalizeGeo(g) {
  let out = g.index ? g.toNonIndexed() : g;
  for (const name of Object.keys(out.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') out.deleteAttribute(name);
  }
  if (!out.attributes.normal) out.computeVertexNormals();
  if (!out.attributes.uv) {
    const n = out.attributes.position.count;
    out.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  }
  out.morphAttributes = {};
  return out;
}

export class MeshBuilder {
  constructor() {
    this.batches = new Map();
  }

  /** Add a geometry transformed into the builder's local space */
  add(mat, geo, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
    _e.set(rot[0], rot[1], rot[2]);
    _q.setFromEuler(_e);
    _p.set(pos[0], pos[1], pos[2]);
    _s.set(scale[0], scale[1], scale[2]);
    _m.compose(_p, _q, _s);
    const g = normalizeGeo(geo.clone().applyMatrix4(_m));
    let arr = this.batches.get(mat);
    if (!arr) { arr = []; this.batches.set(mat, arr); }
    arr.push(g);
    return this;
  }

  /** Add an already-transformed geometry (must share position/normal/uv attrs) */
  addRaw(mat, geo) {
    let arr = this.batches.get(mat);
    if (!arr) { arr = []; this.batches.set(mat, arr); }
    arr.push(geo);
    return this;
  }

  build({ castShadow = true, receiveShadow = true, name = '' } = {}) {
    const group = new THREE.Group();
    if (name) group.name = name;
    for (const [mat, list] of this.batches) {
      let merged = null;
      if (list.length === 1) merged = list[0];
      else {
        try { merged = BufferGeometryUtils.mergeGeometries(list, false); } catch (e) { merged = null; }
      }
      if (!merged) {
        for (const g of list) {
          const mesh = new THREE.Mesh(g, mat);
          mesh.castShadow = castShadow;
          mesh.receiveShadow = receiveShadow;
          group.add(mesh);
        }
        continue;
      }
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      group.add(mesh);
    }
    this.batches.clear();
    return group;
  }
}