// ============================================================
// FirBuilder — realistic fir foliage built from the CC0 photo-scanned
// twig atlas (Poly Haven "fir_tree_01", embedded in src/assets/treeData.js).
//
// A fir bough is a small rig of curved alpha cards (a main frond, a tip
// frond, two side sweeps, two inner fill fans and an upper layer) plus a
// lumpy snow blanket draped along the spine. Everything is expressed in a
// normalised local frame: origin at the branch root, +X along the bough,
// +Y up, +Z sideways, bough tip at x = 1.
//
// The same rig is instanced hundreds of times on the 17 m hero tree and
// baked into whole small firs for the town's pines.
// ============================================================
import * as THREE from 'three';
import { mulberry32, clamp } from '../core/Utils.js?v=mxxgmrqc';

const AW = 1024, AH = 1024;
const PAD = 4;
// pixel bounding boxes of the twigs inside the 1024² atlas (base = bottom, tip = top)
const PX = {
  E: [313, 409, 659, 793],   // big multi-branch frond
  F: [650, 463, 974, 849],   // forked frond
  C: [669, 53, 959, 377],    // tall V frond
  A: [194, 48, 438, 318],    // side-branch frond
  D2: [506, 266, 645, 408],  // medium sprig cluster
  D1: [396, 296, 468, 391],  // small sprig
  B: [553, 101, 602, 233],   // slim tip sprig
};
export const TWIG_UV = {};
for (const k of Object.keys(PX)) {
  const [x0, y0, x1, y1] = PX[k];
  TWIG_UV[k] = [
    (x0 - PAD) / AW,
    1 - (y1 + PAD) / AH,
    (x1 + PAD) / AW,
    1 - (y0 - PAD) / AH,
  ];
}

const _v = new THREE.Vector3();

/** Accumulates indexed triangles for cards / snow slabs in one local frame. */
export class Sink {
  constructor() {
    this.p = []; this.uv = []; this.idx = [];
  }
  get count() { return this.p.length / 3; }

  /** One curved foliage card textured with an atlas twig (base→tip along +X). */
  addCard(o, mat = null) {
    const {
      xa, xb, w, wTip = 1, roll = 0, yaw = 0, dy = 0, rect, uFlip = false,
      seg = 2, twist = 0, spine,
    } = o;
    const [u0, v0, u1, v1] = TWIG_UV[rect];
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const base = this.count;
    for (let j = 0; j <= seg; j++) {
      const t = j / seg;
      const x = xa + (xb - xa) * t;
      const ww = w * (1 - (1 - wTip) * t);
      const rl = roll + twist * t;
      const cs = Math.cos(rl), sn = Math.sin(rl);
      const yy = spine(x) + dy;
      for (let c = 0; c < 2; c++) {
        const zz = (c ? 0.5 : -0.5) * ww;
        const lx = x;
        const ly = yy + sn * zz;
        const lz = cs * zz;
        let px = lx * cosY - lz * sinY;
        let py = ly;
        let pz = lx * sinY + lz * cosY;
        if (mat) { _v.set(px, py, pz).applyMatrix4(mat); px = _v.x; py = _v.y; pz = _v.z; }
        const u = uFlip ? u1 + (u0 - u1) * c : u0 + (u1 - u0) * c;
        const v = v0 + (v1 - v0) * t;
        this.p.push(px, py, pz);
        this.uv.push(u, v);
      }
    }
    for (let j = 0; j < seg; j++) {
      const a = base + j * 2, b = a + 1, c2 = a + 2, d = a + 3;
      this.idx.push(a, b, c2, b, d, c2);
    }
  }

  /** Snow blanket draped over the bough spine (five-vertex ridge cross-section). */
  addSnow(o, mat = null) {
    const {
      ua = 0.08, ub = 0.82, hw = 0.2, hh = 0.08, spine, seed = 0, lift = 0.07,
      seg = 6, uvScale = 1.0,
    } = o;
    const zs = [-1, -0.55, 0, 0.55, 1];
    const ys = [0.02, 0.8, 1.0, 0.8, 0.02];
    const rows = 5;
    const base = this.count;
    for (let j = 0; j <= seg; j++) {
      const t = j / seg;
      const x = ua + (ub - ua) * t;
      const env = Math.sin(Math.PI * Math.pow(clamp(t, 0, 1), 0.72));
      const lump = 1 + 0.17 * Math.sin(x * 17 + seed * 3.1) + 0.1 * Math.sin(x * 39 + seed * 1.7);
      const ww = hw * (0.2 + 0.8 * env) * lump;
      const h = hh * (0.32 + 0.68 * env) * (1 + 0.2 * Math.sin(x * 25 + seed * 2.3));
      const y0 = spine(x) + lift;
      for (let k = 0; k < rows; k++) {
        const zz = zs[k] * ww;
        let px = x;
        let py = y0 + ys[k] * h + 0.014 * Math.sin(x * 29 + zs[k] * 5.2 + seed);
        let pz = zz;
        const uu = (px + 0.4) * uvScale;
        const vv = (pz + 0.6) * uvScale;
        if (mat) { _v.set(px, py, pz).applyMatrix4(mat); px = _v.x; py = _v.y; pz = _v.z; }
        this.p.push(px, py, pz);
        this.uv.push(uu, vv);
      }
    }
    for (let j = 0; j < seg; j++) {
      for (let k = 0; k < rows - 1; k++) {
        const a = base + j * rows + k, b = a + 1, c2 = a + rows, d = c2 + 1;
        this.idx.push(a, b, c2, b, d, c2);
      }
    }
  }

  /** Append another sink, optionally transformed and with remapped UVs. */
  append(other, mat = null, uvFn = null) {
    const base = this.count;
    for (let i = 0; i < other.p.length; i += 3) {
      let x = other.p[i], y = other.p[i + 1], z = other.p[i + 2];
      if (mat) { _v.set(x, y, z).applyMatrix4(mat); x = _v.x; y = _v.y; z = _v.z; }
      this.p.push(x, y, z);
    }
    for (let i = 0; i < other.uv.length; i += 2) {
      const u = other.uv[i], v = other.uv[i + 1];
      if (uvFn) { const r = uvFn(u, v); this.uv.push(r[0], r[1]); } else this.uv.push(u, v);
    }
    for (let i = 0; i < other.idx.length; i++) this.idx.push(other.idx[i] + base);
  }

  geo(upBias = 0) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    if (upBias) {
      const n = g.attributes.normal;
      for (let i = 0; i < n.count; i++) {
        const x = n.getX(i), y = n.getY(i) + upBias, z = n.getZ(i);
        const l = Math.hypot(x, y, z) || 1;
        n.setXYZ(i, x / l, y / l, z / l);
      }
    }
    return g;
  }
}

function makeSpine(droop, lift) {
  return (x) => -droop * Math.pow(Math.max(x, 0), 1.6) + lift * Math.pow(Math.max(x, 0), 3.0);
}

/**
 * Build one bough variant (three are cycled across the trees for variety).
 * Returns the raw sinks plus the droop used, so callers can either turn
 * them into instanced geometry or bake them into a merged tree.
 */
export function makeBoughVariant(seed = 0, snowUvScale = 1.0) {
  const rnd = mulberry32(9100 + seed * 131);
  const droop = 0.15 + 0.05 * rnd();
  const lift = 0.10 + 0.035 * rnd();
  const spine = makeSpine(droop, lift);
  const f = new Sink();
  const s = new Sink();
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

  // main central frond
  f.addCard({ xa: 0.04, xb: 0.86, w: 0.64, wTip: 0.82, roll: (rnd() - 0.5) * 0.18, dy: 0.02, rect: seed % 2 ? 'F' : 'E', uFlip: !!(seed % 2), spine });
  // tip frond reaching the bough tip
  f.addCard({ xa: 0.32, xb: 1.02, w: 0.56, wTip: 0.75, roll: (rnd() - 0.5) * 0.2, dy: 0.035, rect: pick(['C', 'F']), uFlip: rnd() > 0.5, spine });
  // side sweeps — give the frond thickness from every angle
  f.addCard({ xa: 0.06, xb: 0.80, w: 0.56, wTip: 0.85, roll: 0.52 + rnd() * 0.16, yaw: 0.58 + rnd() * 0.12, dy: 0.0, rect: pick(['A', 'E']), uFlip: rnd() > 0.5, spine });
  f.addCard({ xa: 0.06, xb: 0.82, w: 0.56, wTip: 0.85, roll: -0.5 - rnd() * 0.16, yaw: -0.55 - rnd() * 0.12, dy: -0.01, rect: pick(['A', 'F']), uFlip: rnd() > 0.5, spine });
  // inner fill fans near the trunk (hide see-through gaps)
  f.addCard({ xa: -0.02, xb: 0.56, w: 0.52, wTip: 0.9, roll: 1.05 + rnd() * 0.2, yaw: 0.22 + rnd() * 0.15, dy: 0.0, rect: pick(['D2', 'E', 'A']), uFlip: rnd() > 0.5, spine });
  f.addCard({ xa: -0.02, xb: 0.58, w: 0.52, wTip: 0.9, roll: -1.02 - rnd() * 0.2, yaw: -0.22 - rnd() * 0.15, dy: 0.0, rect: pick(['D2', 'F', 'C']), uFlip: rnd() > 0.5, spine });
  // one extra flat upper layer for fullness
  f.addCard({ xa: 0.18, xb: 0.92, w: 0.46, wTip: 0.8, roll: 0.16 + (rnd() - 0.5) * 0.2, yaw: (rnd() - 0.5) * 0.25, dy: 0.055, rect: pick(['A', 'D2']), uFlip: rnd() > 0.5, spine });
  // snow blanket resting along the spine (a little narrower than the frond so green needles frame it)
  const snowW = [0.175, 0.14, 0.16][seed % 3];
  const snowEnd = [0.76, 0.68, 0.75][seed % 3];
  s.addSnow({ ua: 0.10, ub: snowEnd, hw: snowW + rnd() * 0.015, hh: 0.054 + rnd() * 0.016, spine, seed: seed * 3 + 1, lift: 0.094, seg: 6, uvScale: snowUvScale });

  return { f, s, droop, lift, spine };
}

/** Upright needle leader cards for the very top of a fir (before the star). */
export function makeSpireSink(height = 1.45, width = 0.42, seed = 0) {
  const out = new Sink();
  const straight = () => 0;
  const rotZ = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
  const rotY = new THREE.Matrix4().makeRotationY(seed * 0.7);
  const mat = new THREE.Matrix4().multiplyMatrices(rotY, rotZ);
  mat.scale(new THREE.Vector3(height, height, height));
  for (let i = 0; i < 3; i++) {
    const c = new Sink();
    c.addCard({ xa: 0, xb: 1, w: width, wTip: 0.8, rect: i === 1 ? 'C' : (i === 0 ? 'F' : 'C'), uFlip: i === 2, spine: straight, seg: 2, roll: (i - 1) * 0.12 });
    const ry = new THREE.Matrix4().makeRotationY((i / 3) * Math.PI);
    out.append(c, new THREE.Matrix4().multiplyMatrices(ry, mat));
  }
  return out;
}

/**
 * A whole small fir (~5.3 m tall, ~1.9 m bottom radius at scale 1) baked from
 * bough rigs into two merged geometries (foliage + snow). Used for the town's
 * near pines via InstancedMesh.
 */
export function makeSmallFir(seed = 0) {
  const rnd = mulberry32(7200 + seed * 97);
  const variants = [0, 1, 2].map((k) => makeBoughVariant(seed * 3 + k, 1.0));
  const f = new Sink();
  const s = new Sink();
  const m4 = new THREE.Matrix4();
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
  const pos = new THREE.Vector3(), scl = new THREE.Vector3();
  const AX_Y = new THREE.Vector3(0, 1, 0), AX_Z = new THREE.Vector3(0, 0, 1);
  const HEIGHT = 5.3;
  const ROWS = 11;
  for (let i = 0; i < ROWS; i++) {
    const t = i / (ROWS - 1);
    const rowY = 0.85 + Math.pow(t, 0.94) * (HEIGHT - 1.7);
    const envR = 1.92 * Math.pow(1 - t, 0.95) + 0.14;
    const n = Math.max(4, Math.round(((Math.PI * 2) * (0.12 + envR * 0.52)) / 0.56));
    const off = rnd() * Math.PI * 2;
    for (let b = 0; b < n; b++) {
      const a = off + (b / n) * Math.PI * 2 + (rnd() - 0.5) * 0.18;
      const pitch = -(0.24 + 0.28 * (1 - t) + (rnd() - 0.5) * 0.1);
      const L = (envR * (1.0 + rnd() * 0.12)) / Math.cos(pitch);
      const v = variants[Math.floor(rnd() * 3)];
      q1.setFromAxisAngle(AX_Y, -a).multiply(q2.setFromAxisAngle(AX_Y, (rnd() - 0.5) * 0.3)).multiply(q3.setFromAxisAngle(AX_Z, pitch));
      pos.set(Math.cos(a) * 0.04, rowY + (rnd() - 0.5) * 0.12, Math.sin(a) * 0.04);
      scl.set(L, L * (0.9 + rnd() * 0.2), L * (0.9 + rnd() * 0.2));
      m4.compose(pos, q1, scl);
      f.append(v.f, m4);
      const uvs = L / 1.6;
      s.append(v.s, m4, (u, w) => [u * uvs, w * uvs]);
    }
  }
  // upright leader at the apex
  const spire = makeSpireSink(1.5, 0.46, seed + 3);
  const apex = new THREE.Matrix4().makeTranslation(0, HEIGHT - 1.25, 0);
  f.append(spire, apex);
  return { foliage: f.geo(0.26), snow: s.geo() };
}

/**
 * Distant fir silhouette (~8.6 m tall at scale 1): stacked jagged tiers of
 * drooping branch tips. Returns two merged geometries: dark green foliage
 * (with brightness vertex colours baked in) and pale snow shoulders.
 */
export function makeFarFirGeometry() {
  const greenP = [], greenC = [], snowP = [], snowC = [];
  const pushTri = (P, C, a, b, c, col) => {
    P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (let i = 0; i < 3; i++) C.push(col[0], col[1], col[2]);
  };
  const rnd = mulberry32(606);
  const TC = 11;
  for (let i = 0; i < TC; i++) {
    const t = i / (TC - 1);
    const baseY = 1.15 + Math.pow(t, 0.96) * 6.6;
    const hi = 1.55 - t * 0.55;
    const R = 2.55 * Math.pow(1 - t, 0.92) + 0.1;
    const nTips = Math.max(5, Math.round(11 - t * 5));
    const rot = rnd() * Math.PI * 2;
    // green jagged skirt
    const rim = [];
    for (let k = 0; k < nTips * 2; k++) {
      const a = rot + (k / (nTips * 2)) * Math.PI * 2;
      const tip = k % 2 === 0;
      const rr = tip ? R * (0.94 + rnd() * 0.14) : R * 0.56;
      const yy = tip ? baseY - 0.26 - rnd() * 0.12 : baseY + 0.2;
      rim.push([Math.cos(a) * rr, yy, Math.sin(a) * rr, tip]);
    }
    const apex = [0, baseY + hi, 0];
    for (let k = 0; k < rim.length; k++) {
      const p0 = rim[k], p1 = rim[(k + 1) % rim.length];
      const v0 = p0[3] ? 1.16 : 0.66;
      const v1 = p1[3] ? 1.16 : 0.66;
      const cA = [v0 * 0.92, v0, v0 * 0.96];
      const cB = [v1 * 0.92, v1, v1 * 0.96];
      greenP.push(apex[0], apex[1], apex[2], p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]);
      greenC.push(0.86, 0.95, 0.9, cA[0], cA[1], cA[2], cB[0], cB[1], cB[2]);
    }
    // snow shoulders on top of every tier except the very bottom tip
    if (i < TC) {
      const Rs = R * 0.82;
      const nS = Math.max(4, nTips - 1);
      const sy = baseY + 0.3;
      const srim = [];
      for (let k = 0; k < nS * 2; k++) {
        const a = rot + 0.3 + (k / (nS * 2)) * Math.PI * 2;
        const tip = k % 2 === 0;
        const rr = tip ? Rs * (0.92 + rnd() * 0.15) : Rs * 0.6;
        const yy = tip ? sy - 0.14 : sy + 0.22;
        srim.push([Math.cos(a) * rr, yy, Math.sin(a) * rr, tip]);
      }
      const sApex = [0, baseY + hi * 0.88 + 0.16, 0];
      for (let k = 0; k < srim.length; k++) {
        const p0 = srim[k], p1 = srim[(k + 1) % srim.length];
        const l0 = p0[3] ? 0.9 : 1.0, l1 = p1[3] ? 0.9 : 1.0;
        snowP.push(sApex[0], sApex[1], sApex[2], p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]);
        snowC.push(1, 1, 1, l0, l0, l0, l1, l1, l1);
      }
    }
  }
  // slim trunk stub under the lowest tier
  const tg = new THREE.CylinderGeometry(0.1, 0.19, 1.6, 6, 1, true).toNonIndexed();
  const tp = tg.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    greenP.push(tp.getX(i), tp.getY(i) + 0.8, tp.getZ(i));
    greenC.push(0.42, 0.4, 0.38);
  }

  const green = new THREE.BufferGeometry();
  green.setAttribute('position', new THREE.Float32BufferAttribute(greenP, 3));
  green.setAttribute('color', new THREE.Float32BufferAttribute(greenC, 3));
  green.computeVertexNormals();
  const snow = new THREE.BufferGeometry();
  snow.setAttribute('position', new THREE.Float32BufferAttribute(snowP, 3));
  snow.setAttribute('color', new THREE.Float32BufferAttribute(snowC, 3));
  snow.computeVertexNormals();
  return { green, snow };
}