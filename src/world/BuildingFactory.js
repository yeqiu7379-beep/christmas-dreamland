// ============================================================
// BuildingFactory — procedural European timber-frame houses,
// Santa's Workshop, the Gift Shop and the enterable log cabin.
// All parts of a building are merged into a few draw calls.
//
// Detail language: arched windows with keystones & fanlights,
// window flower boxes dusted in snow, louvred shutters, stone
// quoins, bargeboards, ridge finials, dormers, chimney pots.
// ============================================================
import * as THREE from 'three';
import { MeshBuilder } from './MeshBuilder.js?v=mxxgmrqc';
import { signTexture } from '../core/Textures.js?v=mxxgmrqc';

// Unit primitives shared by every building
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
  cylLow: new THREE.CylinderGeometry(1, 1, 1, 8),
  cone: new THREE.ConeGeometry(1, 1, 10),
  sphere: new THREE.SphereGeometry(1, 14, 10),
  torus: new THREE.TorusGeometry(1, 0.22, 8, 20),
  circle: new THREE.CircleGeometry(1, 24),
  arch: new THREE.CircleGeometry(1, 20, 0, Math.PI), // half disc facing +Z
  tri: (() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0, 1, 0], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
    return g;
  })(),
};

/** Transform a local offset by a Y-rotation around a base point */
function place(b, mat, geo, base, rotY, lx, ly, lz, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
  const c = Math.cos(rotY), s = Math.sin(rotY);
  const x = base.x + lx * c + lz * s;
  const y = base.y + ly;
  const z = base.z - lx * s + lz * c;
  b.add(mat, geo, [x, y, z], [rx, rotY + ry, rz], [sx, sy, sz]);
}

/** Arched window: glass, frame, half-round fanlight with spokes & keystone, sill, optional shutters / flower box */
function addWindow(b, M, base, dx, dy, ww, wh, o = {}) {
  const {
    mat = M.windowWarm, shutter = null, sillSnow = true, frame = M.woodDark, cross = true,
    box = false, arch = true, trim = M.stoneLight, rotY = 0,
  } = o;
  const archR = ww / 2;
  const topY = dy + wh / 2;

  // pick one of the five lived-in interior variants for this window's tone
  // (deterministic per window position so re-builds stay identical)
  let paneMat = mat;
  const tone = mat && mat.userData ? mat.userData.winTone : null;
  const pool = tone && M.windowVariants ? M.windowVariants[tone] : null;
  if (pool) {
    const hsh = Math.abs(Math.sin(base.x * 12.9898 + base.z * 78.233 + dx * 37.719 + dy * 17.131) * 43758.5453) % 1;
    paneMat = pool[Math.floor(hsh * pool.length) % pool.length];
  }

  // glass pane
  place(b, paneMat, G.box, base, rotY, dx, dy, 0.03, ww, wh, 0.06);

  // side jambs + bottom rail
  place(b, frame, G.box, base, rotY, dx - ww / 2 - 0.08, dy, 0.08, 0.16, wh + 0.04, 0.2);
  place(b, frame, G.box, base, rotY, dx + ww / 2 + 0.08, dy, 0.08, 0.16, wh + 0.04, 0.2);
  place(b, frame, G.box, base, rotY, dx, dy - wh / 2 - 0.08, 0.08, ww + 0.32, 0.16, 0.2);

  if (arch) {
    // half-round fanlight: frame ring, lit fan, 3 spokes, keystone and a spring ledge
    place(b, frame, G.arch, base, rotY, dx, topY, 0.075, archR + 0.16, archR + 0.16, 1);
    place(b, mat, G.arch, base, rotY, dx, topY, 0.035, archR, archR, 1);
    for (const deg of [45, 90, 135]) {
      const a = (deg * Math.PI) / 180;
      const sl = archR * 0.94;
      place(b, frame, G.box, base, rotY, dx + Math.cos(a) * sl * 0.5, topY + Math.sin(a) * sl * 0.5, 0.06, 0.055, sl, 0.04, 0, 0, a - Math.PI / 2);
    }
    place(b, trim, G.box, base, rotY, dx, topY + archR + 0.12, 0.12, 0.22, 0.22, 0.28);
    place(b, frame, G.box, base, rotY, dx, topY, 0.09, ww + 0.36, 0.1, 0.24);
  } else {
    place(b, frame, G.box, base, rotY, dx, topY + 0.07, 0.08, ww + 0.32, 0.16, 0.2);
    place(b, trim, G.box, base, rotY, dx, topY + 0.19, 0.1, ww + 0.44, 0.1, 0.26);
  }

  if (cross) {
    place(b, frame, G.box, base, rotY, dx, dy, 0.065, 0.06, wh, 0.07);
    place(b, frame, G.box, base, rotY, dx, dy + wh * 0.08, 0.065, ww, 0.06, 0.07);
  }

  // stone sill + snow cap
  place(b, trim, G.box, base, rotY, dx, dy - wh / 2 - 0.19, 0.15, ww + 0.52, 0.1, 0.36);
  if (sillSnow) place(b, M.snowRoof, G.box, base, rotY, dx, dy - wh / 2 - 0.085, 0.17, ww + 0.4, 0.09, 0.3);

  // flower box with snow, holly sprigs and berries
  if (box) {
    const by = dy - wh / 2 - 0.5;
    place(b, frame, G.box, base, rotY, dx, by, 0.26, ww * 0.92, 0.24, 0.28);
    place(b, trim, G.box, base, rotY, dx, by - 0.14, 0.27, ww * 0.98, 0.05, 0.32);
    place(b, M.snowRoof, G.sphere, base, rotY, dx, by + 0.16, 0.26, ww * 0.44, 0.11, 0.16);
    for (let k = -2; k <= 2; k++) {
      place(b, M.holly, G.cone, base, rotY, dx + k * ww * 0.18, by + 0.26, 0.27, 0.1, 0.26 + (Math.abs(k) % 2) * 0.08, 0.1);
    }
    place(b, M.scarlet, G.sphere, base, rotY, dx - ww * 0.21, by + 0.2, 0.36, 0.05, 0.05, 0.05);
    place(b, M.scarlet, G.sphere, base, rotY, dx + ww * 0.13, by + 0.23, 0.37, 0.05, 0.05, 0.05);
  }

  // louvred shutters
  if (shutter) {
    const sw = ww * 0.42;
    for (const sgn of [-1, 1]) {
      const sx0 = dx + sgn * (ww / 2 + sw / 2 + 0.2);
      place(b, shutter, G.box, base, rotY, sx0, dy, 0.05, sw, wh + 0.08, 0.06);
      for (const hy of [-0.3, 0, 0.3]) place(b, frame, G.box, base, rotY, sx0, dy + hy * wh, 0.085, sw * 0.9, 0.05, 0.03);
      place(b, frame, G.box, base, rotY, sx0 - sw / 2 + 0.03, dy, 0.085, 0.05, wh + 0.06, 0.03);
      place(b, frame, G.box, base, rotY, sx0 + sw / 2 - 0.03, dy, 0.085, 0.05, wh + 0.06, 0.03);
    }
  }
}

function placeWindowOnSide(b, M, base, rotY, dz, dy, ww, wh, mat, shutter, extra = {}) {
  addWindow(b, M, base, dz, dy, ww, wh, { mat, shutter, rotY, ...extra });
}

function addDoor(b, M, base, dx, w, d, { porch = true, snowRoof = true, woodMat = M.woodMid, stepMat = M.stone } = {}) {
  const ground = 0.55;
  const dw = 1.15, dh = 2.15;

  // stone door surround
  place(b, M.stoneLight, G.box, base, 0, dx - dw / 2 - 0.3, ground + dh / 2 + 0.15, 0.05, 0.26, dh + 0.3, 0.14);
  place(b, M.stoneLight, G.box, base, 0, dx + dw / 2 + 0.3, ground + dh / 2 + 0.15, 0.05, 0.26, dh + 0.3, 0.14);

  // frame + slab
  place(b, M.woodDark, G.box, base, 0, dx, ground + dh / 2 + 0.1, 0.08, dw + 0.34, dh + 0.3, 0.2);
  place(b, woodMat, G.box, base, 0, dx, ground + dh / 2, 0.12, dw, dh, 0.12);
  // vertical planks detail
  for (let i = -1; i <= 1; i++) place(b, M.woodDark, G.box, base, 0, dx + i * dw * 0.3, ground + dh / 2, 0.185, 0.03, dh - 0.1, 0.02);
  // wrought-iron strap hinges
  place(b, M.iron, G.box, base, 0, dx - dw * 0.34, ground + dh * 0.78, 0.19, dw * 0.26, 0.07, 0.03);
  place(b, M.iron, G.box, base, 0, dx - dw * 0.34, ground + dh * 0.28, 0.19, dw * 0.26, 0.07, 0.03);
  // small door window
  place(b, M.windowWarm, G.box, base, 0, dx, ground + dh * 0.68, 0.19, dw * 0.52, dh * 0.28, 0.03);
  place(b, M.woodDark, G.box, base, 0, dx, ground + dh * 0.68, 0.2, 0.05, dh * 0.28, 0.04);
  place(b, M.woodDark, G.box, base, 0, dx, ground + dh * 0.68, 0.2, dw * 0.52, 0.05, 0.04);
  // handle + escutcheon
  place(b, M.gold, G.sphere, base, 0, dx + dw * 0.32, ground + dh * 0.46, 0.21, 0.06, 0.06, 0.06);
  place(b, M.gold, G.cyl, base, 0, dx + dw * 0.32, ground + dh * 0.42, 0.2, 0.025, 0.05, 0.025, Math.PI / 2, 0, 0);

  // fanlight arch above the door
  const fy = ground + dh + 0.18;
  place(b, M.woodDark, G.arch, base, 0, dx, fy, 0.2, dw / 2 + 0.16, dw / 2 + 0.08, 1);
  place(b, M.windowBright, G.arch, base, 0, dx, fy, 0.21, dw / 2 - 0.02, dw / 2 - 0.1, 1);
  for (const deg of [45, 90, 135]) {
    const a = (deg * Math.PI) / 180;
    const sl = (dw / 2) * 0.92;
    place(b, M.woodDark, G.box, base, 0, dx + Math.cos(a) * sl * 0.5, fy + Math.sin(a) * sl * 0.5, 0.225, 0.05, sl, 0.03, 0, 0, a - Math.PI / 2);
  }
  place(b, M.stoneLight, G.box, base, 0, dx, fy + dw / 2 + 0.2, 0.14, 0.32, 0.22, 0.3);

  // stone steps (two tiers) + snow caps
  place(b, stepMat, G.box, base, 0, dx, 0.12, d / 2 + 0.5, 2.0, 0.24, 0.85);
  place(b, stepMat, G.box, base, 0, dx, 0.05, d / 2 + 0.87, 2.5, 0.12, 0.56);
  place(b, M.snowRoof, G.box, base, 0, dx, 0.26, d / 2 + 0.86, 1.3, 0.06, 0.22);
  place(b, M.snowRoof, G.box, base, 0, dx - 0.86, 0.12, d / 2 + 0.86, 0.46, 0.05, 0.34);
  place(b, M.snowRoof, G.box, base, 0, dx + 0.86, 0.12, d / 2 + 0.86, 0.46, 0.05, 0.34);

  // festive wreath with bow and little gold bell
  place(b, M.pine1, G.torus, base, 0, dx, ground + dh * 0.8 + 0.1, 0.25, 0.27, 0.27, 0.5);
  place(b, M.holly, G.torus, base, 0, dx, ground + dh * 0.8 + 0.1, 0.27, 0.18, 0.18, 0.4);
  place(b, M.redFabric, G.box, base, 0, dx, ground + dh * 0.8 - 0.16, 0.32, 0.16, 0.14, 0.06, 0, 0, 0.78);
  place(b, M.redFabric, G.box, base, 0, dx - 0.11, ground + dh * 0.8 - 0.1, 0.32, 0.14, 0.12, 0.06, 0, 0, -0.6);
  place(b, M.gold, G.sphere, base, 0, dx, ground + dh * 0.8 - 0.07, 0.33, 0.06, 0.06, 0.05);

  // porch
  if (porch) {
    const pz = d / 2 + 1.05;
    for (const sx of [-0.95, 0.95]) {
      place(b, M.woodDark, G.box, base, 0, dx + sx, ground + 1.35, pz, 0.16, 2.7, 0.16);
      place(b, M.woodMid, G.box, base, 0, dx + sx, ground + 0.12, pz, 0.26, 0.24, 0.26);
      place(b, M.gold, G.cyl, base, 0, dx + sx, ground + 1.2, pz, 0.1, 0.08, 0.1);
      place(b, M.snowRoof, G.box, base, 0, dx + sx, ground + 2.74, pz, 0.24, 0.1, 0.24);
      // supporting braces
      place(b, M.woodDark, G.box, base, 0, dx + sx * 0.82, ground + 2.48, pz - 0.18, 0.1, 0.72, 0.1, 0.85, 0, 0);
      // tiny scroll brackets
      place(b, M.woodMid, G.box, base, 0, dx + sx * 0.86, ground + 2.66, pz, 0.28, 0.08, 0.08);
    }
    // porch beam + scalloped valance
    place(b, M.woodDark, G.box, base, 0, dx, ground + 2.72, pz, 2.2, 0.14, 0.14);
    place(b, M.roofSlate, G.box, base, 0, dx, ground + 2.92, d / 2 + 0.62, 2.55, 0.13, 1.55, 0.26, 0, 0);
    if (snowRoof) {
      place(b, M.snowRoof, G.box, base, 0, dx, ground + 3.08, d / 2 + 0.64, 2.5, 0.22, 1.52, 0.26, 0, 0);
      // hanging icicles
      for (let i = 0; i < 8; i++) {
        place(b, M.snowBright, G.cone, base, 0, dx - 1.12 + i * 0.32, ground + 2.78, d / 2 + 1.36, 0.05, 0.26 + ((i * 3) % 4) * 0.12, 0.05, Math.PI, 0, 0);
      }
    }
    // twin lanterns on iron brackets
    for (const sx of [-0.98, 0.98]) {
      place(b, M.iron, G.box, base, 0, dx + sx, ground + 2.05, d / 2 + 0.42, 0.05, 0.5, 0.05);
      place(b, M.iron, G.box, base, 0, dx + sx, ground + 1.86, d / 2 + 0.62, 0.05, 0.05, 0.46);
      place(b, M.lampGlass, G.box, base, 0, dx + sx, ground + 1.66, d / 2 + 0.82, 0.2, 0.3, 0.2);
      place(b, M.iron, G.cone, base, 0, dx + sx, ground + 1.86, d / 2 + 0.82, 0.2, 0.14, 0.2);
      place(b, M.snowRoof, G.sphere, base, 0, dx + sx, ground + 1.95, d / 2 + 0.82, 0.13, 0.06, 0.13);
    }
  }
}

/** Small gabled dormer poking out of the front (+Z) roof slope */
function addDormer(b, M, o, dx) {
  const { w, d, roofH, wallTop, roofMat = M.roofSlate, timber = M.woodDark, wallMat = M.plasterB } = o;
  const yRoof = wallTop + roofH * (1 - Math.abs(dx) / (w / 2));
  const zC = d * 0.16;
  const bw = 1.3, bd = 1.5, bh = 0.95, gh = 0.55;
  const y0 = yRoof - 0.02;
  const yTop = y0 + bh;

  // body + side cheeks
  b.add(wallMat, G.box, [dx, y0 + bh / 2, zC], [0, 0, 0], [bw, bh, bd]);
  // corner posts
  for (const sx of [-1, 1]) b.add(timber, G.box, [dx + sx * bw / 2, y0 + bh / 2, zC + bd / 2], [0, 0, 0], [0.14, bh + 0.05, 0.14]);
  // little window on the front face
  const fz = zC + bd / 2 + 0.02;
  b.add(M.windowWarm, G.box, [dx, y0 + bh * 0.52, fz + 0.02], [0, 0, 0], [0.64, 0.6, 0.05]);
  b.add(timber, G.box, [dx, y0 + bh * 0.52, fz + 0.05], [0, 0, 0], [0.76, 0.09, 0.06]);
  b.add(timber, G.box, [dx, y0 + bh * 0.52 - 0.33, fz + 0.05], [0, 0, 0], [0.8, 0.09, 0.06]);
  b.add(timber, G.box, [dx - 0.35, y0 + bh * 0.52, fz + 0.05], [0, 0, 0], [0.09, 0.66, 0.06]);
  b.add(timber, G.box, [dx + 0.35, y0 + bh * 0.52, fz + 0.05], [0, 0, 0], [0.09, 0.66, 0.06]);
  b.add(timber, G.box, [dx, y0 + bh * 0.52, fz + 0.055], [0, 0, 0], [0.05, 0.6, 0.05]);
  b.add(timber, G.box, [dx, y0 + bh * 0.52, fz + 0.055], [0, 0, 0], [0.64, 0.05, 0.05]);
  b.add(M.snowRoof, G.box, [dx, y0 + bh * 0.52 - 0.38, fz + 0.07], [0, 0, 0], [0.84, 0.07, 0.12]);

  // gable triangles front & back
  for (const sz of [-1, 1]) {
    place(b, wallMat, G.tri, { x: dx, y: yTop, z: zC + sz * (bd / 2 + 0.012) }, sz > 0 ? 0 : Math.PI, 0, 0, 0, bw, gh, 1);
  }
  // mini roof (ridge along Z) + snow + ridge cap
  const sang = Math.atan2(gh, bw / 2);
  const sl = Math.hypot(bw / 2, gh) + 0.16;
  for (const side of [-1, 1]) {
    const cx = dx + side * Math.cos(sang) * sl * 0.5;
    const cy = yTop + gh - Math.sin(sang) * sl * 0.5 + 0.08;
    b.add(roofMat, G.box, [cx, cy, zC + 0.08], [0, 0, -side * sang], [sl, 0.12, bd + 0.34]);
    b.add(M.snowRoof, G.box, [cx + side * Math.sin(sang) * 0.12, cy + Math.cos(sang) * 0.12 + 0.02, zC + 0.08], [0, 0, -side * sang], [sl * 0.96, 0.15, bd + 0.4]);
  }
  b.add(M.snowRoof, G.cyl, [dx, yTop + gh + 0.18, zC + 0.08], [Math.PI / 2, 0, 0], [0.11, bd + 0.42, 0.11]);
  // tiny icicles along the dormer eave
  for (let i = 0; i < 4; i++) {
    const ix = dx + (i - 1.5) * 0.4;
    b.add(M.snowBright, G.cone, [ix, y0 + bh * 0.16, zC + bd / 2 + 0.2], [Math.PI, 0, 0], [0.045, 0.2 + (i % 2) * 0.14, 0.045]);
  }
}

/**
 * Generic timber-frame house.
 * Local space: origin on the ground at the building centre, front = +Z.
 */
export function buildHouse(M, o = {}) {
  const {
    w = 8, d = 6.6, wallH = 5.6, roofH = 3.6, overhang = 0.55,
    wallMat = M.plasterA, roofMat = M.roofSlate, timber = M.woodDark,
    shutterMat = M.greenFabric, floors = 2, windowsPerFloor = 2,
    chimney = true, chimneyX = 0.26, gableWin = M.windowDim,
    doorX = 0, porch = true, style = 'tudor', logWalls = false,
    sign = null, clock = false, extraCollider = 0,
    dormers = [], flowerBoxes = true, quoins = true, seed = 1,
  } = o;

  const b = new MeshBuilder();
  const wallTop = 0.55 + wallH;
  const ang = Math.atan2(roofH, w / 2);
  const slopeL = Math.hypot(w / 2, roofH) + overhang;
  const smoke = [];
  const isTudor = style === 'tudor' && !logWalls;

  // --- plinth & walls ---
  b.add(M.stone, G.box, [0, 0.28, 0], [0, 0, 0], [w + 0.4, 0.56, d + 0.4]);
  b.add(M.stoneLight, G.box, [0, 0.6, 0], [0, 0, 0], [w + 0.52, 0.1, d + 0.52]);
  if (logWalls) {
    // stacked horizontal logs (front/back + sides), corners interlock
    const r = 0.3, stepY = 0.56, layers = Math.ceil(wallH / stepY);
    b.add(M.woodMid, G.box, [0, 0.55 + wallH / 2, 0], [0, 0, 0], [w - 0.35, wallH, d - 0.35]);
    for (let i = 0; i < layers; i++) {
      const y = 0.55 + r + i * stepY;
      const logMat = i % 2 ? M.woodMid : M.woodLight;
      for (const sz of [-1, 1]) b.add(logMat, G.cyl, [0, y, sz * d / 2], [0, 0, Math.PI / 2], [r, w + 0.9, r]);
      for (const sx of [-1, 1]) b.add(logMat, G.cyl, [sx * w / 2, y, 0], [Math.PI / 2, 0, 0], [r, d + 0.9, r]);
    }
    // projecting log end caps at the four corners
    for (let i = 0; i < layers; i++) {
      const y = 0.55 + r + i * stepY;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        b.add(M.woodDark, G.cyl, [sx * (w / 2 + 0.45), y, sz * d / 2], [0, 0, Math.PI / 2], [0.17, 0.08, 0.17]);
        b.add(M.woodDark, G.cyl, [sx * w / 2, y, sz * (d / 2 + 0.45)], [Math.PI / 2, 0, 0], [0.17, 0.08, 0.17]);
      }
    }
  } else {
    b.add(wallMat, G.box, [0, 0.55 + wallH / 2, 0], [0, 0, 0], [w, wallH, d]);
    if (isTudor) {
      // corner posts
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        b.add(timber, G.box, [sx * w / 2, 0.55 + wallH / 2, sz * d / 2], [0, 0, 0], [0.26, wallH + 0.1, 0.26]);
      }
      // mid floor beam + top plate
      const midY = 0.55 + wallH * 0.5;
      if (floors >= 2) {
        for (const sz of [-1, 1]) b.add(timber, G.box, [0, midY, sz * (d / 2 + 0.04)], [0, 0, 0], [w + 0.3, 0.24, 0.16]);
        for (const sx of [-1, 1]) b.add(timber, G.box, [sx * (w / 2 + 0.04), midY, 0], [0, 0, 0], [0.16, 0.24, d + 0.3]);
      }
      for (const sz of [-1, 1]) b.add(timber, G.box, [0, wallTop - 0.1, sz * (d / 2 + 0.04)], [0, 0, 0], [w + 0.34, 0.26, 0.18]);
      for (const sx of [-1, 1]) b.add(timber, G.box, [sx * (w / 2 + 0.04), wallTop - 0.1, 0], [0, 0, 0], [0.18, 0.26, d + 0.34]);
      // decorative diagonal braces on upper front / back
      const braceY0 = floors >= 2 ? midY + 0.14 : 0.7;
      const braceY1 = wallTop - 0.24;
      const bw = w * 0.22;
      for (const sz of [-1, 1]) {
        for (const sx of [-1, 1]) {
          const x0 = sx * (w / 2 - 0.15), x1 = sx * (w / 2 - bw);
          const len = Math.hypot(x1 - x0, braceY1 - braceY0);
          const rz = Math.atan2(braceY1 - braceY0, x1 - x0);
          b.add(timber, G.box, [(x0 + x1) / 2, (braceY0 + braceY1) / 2, sz * (d / 2 + 0.055)], [0, 0, rz], [len, 0.17, 0.1]);
        }
      }
      // side braces (upper)
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const z0 = sz * (d / 2 - 0.15), z1 = sz * (d / 2 - d * 0.24);
          const len = Math.hypot(z1 - z0, braceY1 - braceY0);
          const rx = Math.atan2(braceY1 - braceY0, z1 - z0);
          b.add(timber, G.box, [sx * (w / 2 + 0.055), (braceY0 + braceY1) / 2, (z0 + z1) / 2], [-rx, 0, 0], [0.1, 0.17, len]);
        }
      }
      // ground-floor studs & corner brackets (front / back)
      const gY0 = 0.68, gY1 = (floors >= 2 ? midY : wallTop) - 0.16;
      for (const sz of [-1, 1]) {
        for (const sx of [-1, 1]) {
          const x0 = sx * (w / 2 - 0.15), x1 = sx * (w / 2 - w * 0.14);
          const len = Math.hypot(x1 - x0, gY1 - gY0) * 0.62;
          const rz = Math.atan2(gY1 - gY0, x1 - x0);
          b.add(timber, G.box, [(x0 * 0.68 + x1 * 0.32), gY0 + (gY1 - gY0) * 0.32, sz * (d / 2 + 0.055)], [0, 0, rz], [len, 0.15, 0.1]);
        }
      }
      // stone quoins on the four corners
      if (quoins) {
        const nQ = Math.max(4, Math.floor((wallH - 0.2) / 0.72));
        for (let k = 0; k < nQ; k++) {
          const qy = 0.86 + k * ((wallH - 0.45) / nQ);
          const big = k % 2 === 0;
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
            b.add(M.stoneLight, G.box, [sx * (w / 2 + 0.02), qy, sz * (d / 2 + 0.02)], [0, 0, 0],
              [big ? 0.5 : 0.36, (wallH - 0.45) / nQ * 0.86, big ? 0.36 : 0.5]);
          }
        }
      }
    }
  }

  // --- gables ---
  for (const sz of [-1, 1]) {
    const rotY = sz > 0 ? 0 : Math.PI;
    const base = { x: 0, y: wallTop, z: sz * (d / 2 + 0.015) };
    place(b, wallMat, G.tri, base, rotY, 0, 0, 0, w, roofH, 1);
    // gable timber: king post, collar, rafters
    place(b, timber, G.box, base, rotY, 0, roofH * 0.5, 0.07, 0.18, roofH, 0.14);
    place(b, timber, G.box, base, rotY, 0, roofH * 0.44, 0.075, w * 0.58, 0.18, 0.14);
    const rl = Math.hypot(w / 2, roofH) * 0.94;
    for (const sx of [-1, 1]) {
      place(b, timber, G.box, base, rotY, sx * w * 0.25, roofH * 0.5, 0.085, rl, 0.2, 0.15, 0, 0, -sx * ang);
    }
    if (!logWalls) {
      // small struts between collar and rafters
      for (const sx of [-1, 1]) {
        place(b, timber, G.box, base, rotY, sx * w * 0.17, roofH * 0.62, 0.08, 0.13, roofH * 0.34, 0.12);
      }
    }
    if (gableWin) {
      place(b, gableWin, G.circle, base, rotY, 0, roofH * 0.34, 0.1, 0.34, 0.34, 1);
      place(b, timber, G.torus, base, rotY, 0, roofH * 0.34, 0.12, 0.4, 0.4, 0.5);
      place(b, M.snowRoof, G.box, base, rotY, 0, roofH * 0.34 - 0.4, 0.14, 0.6, 0.06, 0.16);
    }
  }

  // --- roof slabs + snow + ridge ---
  for (const side of [-1, 1]) {
    const cx = side * Math.cos(ang) * slopeL * 0.5;
    const cy = wallTop + roofH - Math.sin(ang) * slopeL * 0.5;
    const nx = side * Math.sin(ang), ny = Math.cos(ang);
    b.add(roofMat, G.box, [cx, cy, 0], [0, 0, -side * ang], [slopeL, 0.24, d + overhang * 2]);
    b.add(M.snowRoof, G.box, [cx + nx * 0.27, cy + ny * 0.27, 0], [0, 0, -side * ang], [slopeL * 0.985, 0.27, d + overhang * 2 + 0.1]);
    // snow drift roll along the lower third of the slope (softens the eave line)
    b.add(M.snowBright, G.cyl, [cx * 0.74 + nx * 0.3, cy * 0.74 + ny * 0.3 + 0.02, 0], [Math.PI / 2, 0, 0], [0.2, d + overhang * 1.7, 0.11]);
    // eave edge trim: fascia board + drip edge
    const ex = side * (Math.cos(ang) * slopeL), ey = wallTop + roofH - Math.sin(ang) * slopeL;
    b.add(timber, G.box, [ex, ey - 0.02, 0], [0, 0, 0], [0.14, 0.3, d + overhang * 2 + 0.06]);
    b.add(timber, G.box, [ex * 0.985, ey - 0.3, 0], [0, 0, 0], [0.1, 0.16, d + overhang * 2 + 0.02]);
    // icicle row under the eave
    const nIce = Math.max(6, Math.round(d / 0.78));
    for (let i = 0; i < nIce; i++) {
      const z = -d / 2 - overhang + 0.3 + (i / (nIce - 1)) * (d + overhang * 2 - 0.6);
      const ln = 0.26 + ((i * 7) % 5) * 0.11 + (i % 3) * 0.06;
      b.add(M.snowBright, G.cone, [ex - side * 0.1, ey - 0.34 - ln * 0.5, z], [Math.PI, 0, 0], [0.055 + (i % 3) * 0.012, ln, 0.055]);
    }
    // bargeboards on both gable edges
    for (const sz of [-1, 1]) {
      b.add(timber, G.box, [cx, cy - 0.02, sz * (d / 2 + overhang + 0.02)], [0, 0, -side * ang], [slopeL * 0.98, 0.3, 0.13]);
    }
  }
  b.add(M.snowRoof, G.cyl, [0, wallTop + roofH + 0.42, 0], [Math.PI / 2, 0, 0], [0.44, d + overhang * 2 + 0.2, 0.38]);
  b.add(timber, G.box, [0, wallTop + roofH - 0.02, 0], [0, 0, 0], [0.22, 0.22, d + overhang * 2 - 0.2]);
  // ridge finials at both gable ends (post + gold ball + snow cap)
  for (const sz of [-1, 1]) {
    const fz = sz * (d / 2 + overhang - 0.02);
    b.add(timber, G.box, [0, wallTop + roofH + 0.62, fz], [0, 0, 0], [0.18, 0.95, 0.18]);
    b.add(M.gold, G.sphere, [0, wallTop + roofH + 1.16, fz], [0, 0, 0], [0.12, 0.12, 0.12]);
    b.add(M.gold, G.cone, [0, wallTop + roofH + 1.34, fz], [0, 0, 0], [0.07, 0.26, 0.07]);
    b.add(M.snowRoof, G.sphere, [0, wallTop + roofH + 0.98, fz], [0, 0, 0], [0.17, 0.1, 0.17]);
  }

  // --- dormers ---
  for (const dxx of dormers) addDormer(b, M, { w, d, roofH, wallTop, roofMat, timber, wallMat }, dxx * w);

  // --- front & back windows ---
  const front = { x: 0, y: 0, z: d / 2 + 0.02 };
  const back = { x: 0, y: 0, z: -(d / 2 + 0.02) };
  const rowH = wallH / floors;
  const ww0 = Math.min(1.15, w * 0.15);
  const winShade = (k) => {
    const m = (k + seed * 2) % 5;
    return m === 0 ? M.windowBright : m === 4 ? M.windowDim : M.windowWarm;
  };
  let winK = 0;
  for (let f = 0; f < floors; f++) {
    const wy = 0.55 + rowH * f + rowH * 0.56;
    const fb = f === 0 && flowerBoxes; // flower boxes on the ground floor
    if (f === 0) {
      // front ground floor: door + flanking windows
      const leftSlots = doorX === 0 ? [-w * 0.31] : [-w * 0.3, w * 0.14];
      const rightSlots = doorX === 0 ? [w * 0.31] : [];
      for (const x of leftSlots) addWindow(b, M, front, x, wy, ww0, 1.5, { mat: winShade(winK++), shutter: shutterMat, box: fb });
      for (const x of rightSlots) addWindow(b, M, front, x, wy, ww0, 1.5, { mat: winShade(winK++), shutter: shutterMat, box: fb });
      addWindow(b, M, back, 0, wy, 1.1, 1.4, { rotY: Math.PI, mat: M.windowDim, shutter: shutterMat, box: fb });
    } else {
      for (let i = 0; i < windowsPerFloor; i++) {
        const x = windowsPerFloor === 1 ? 0 : (-0.5 + i / (windowsPerFloor - 1)) * w * 0.6;
        addWindow(b, M, front, x, wy, 1.05, 1.45, { mat: winShade(winK++), shutter: shutterMat });
      }
      addWindow(b, M, back, 0, wy, 1.05, 1.4, { rotY: Math.PI, mat: M.windowDim, shutter: shutterMat });
    }
  }
  // side windows
  for (const sx of [-1, 1]) {
    const sideBase = { x: sx * (w / 2 + 0.02), y: 0, z: 0 };
    const rotY = sx * Math.PI / 2;
    for (let f = 0; f < floors; f++) {
      const wy = 0.55 + rowH * f + rowH * 0.56;
      placeWindowOnSide(b, M, sideBase, rotY, 0, wy, 1.0, 1.4, f === 0 && sx === 1 ? M.windowWarm : M.windowDim, shutterMat, { box: f === 0 && flowerBoxes });
      if (d > 6.4) placeWindowOnSide(b, M, sideBase, rotY, -sx * d * 0.3, wy, 0.86, 1.25, M.windowDim, shutterMat);
    }
  }
  // Gable attic window on front is added inside gable loop via gableWin
  if (clock) {
    // workshop clock face
    place(b, M.creamFabric, G.circle, { x: 0, y: wallTop, z: d / 2 + 0.02 }, 0, 0, roofH * 0.34, 0.16, 0.52, 0.52, 1);
    place(b, M.gold, G.torus, { x: 0, y: wallTop, z: d / 2 + 0.02 }, 0, 0, roofH * 0.34, 0.18, 0.56, 0.56, 0.4);
    place(b, M.iron, G.box, { x: 0, y: wallTop, z: d / 2 + 0.02 }, 0, 0.1, roofH * 0.34 + 0.06, 0.24, 0.04, 0.26, 0.03, 0, 0, -0.9);
    place(b, M.iron, G.box, { x: 0, y: wallTop, z: d / 2 + 0.02 }, 0, 0.02, roofH * 0.34 - 0.14, 0.24, 0.045, 0.22, 0.03, 0, 0, -2.6);
  }

  // --- door ---
  addDoor(b, M, front, doorX, dw0(doorX), d, { porch });

  // --- chimney ---
  if (chimney) {
    const cx = w * chimneyX, cz = -d * 0.2;
    const cy = wallTop + roofH * 0.52 + 1.05;
    b.add(M.brick, G.box, [cx, cy, cz], [0, 0, 0], [0.74, 2.4, 0.74]);
    // corbelled crown + stone cap + snow blanket
    b.add(M.brick, G.box, [cx, cy + 0.98, cz], [0, 0, 0], [0.9, 0.26, 0.9]);
    b.add(M.stone, G.box, [cx, cy + 1.16, cz], [0, 0, 0], [1.0, 0.16, 1.0]);
    b.add(M.snowRoof, G.box, [cx, cy + 1.37, cz], [0, 0, 0], [0.9, 0.24, 0.9]);
    // two clay pots
    for (const px of [-0.2, 0.2]) {
      b.add(M.brick, G.cyl, [cx + px, cy + 1.66, cz], [0, 0, 0], [0.13, 0.42, 0.13]);
      b.add(M.iron, G.cyl, [cx + px, cy + 1.89, cz], [0, 0, 0], [0.15, 0.06, 0.15]);
      b.add(M.snowRoof, G.cyl, [cx + px, cy + 1.94, cz], [0, 0, 0], [0.14, 0.07, 0.14]);
    }
    smoke.push(new THREE.Vector3(cx, cy + 2.05, cz));
  }

  // --- sign board (kept as its own textured mesh) ---
  let signMesh = null;
  if (sign) {
    const sw = sign.w ?? 3.4, sh = sign.h ?? 1.05;
    const sy = sign.y ?? (wallTop - 0.95);
    const tex = signTexture(sign.text, sign.sub ?? '', { w: 640, h: Math.round(640 * sh / sw), seed: sign.seed ?? 7 });
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.42 });
    signMesh = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, 0.1), mat);
    signMesh.position.set(sign.x ?? 0, sy, d / 2 + 0.22);
    // frame + iron scroll brackets
    b.add(M.woodDark, G.box, [sign.x ?? 0, sy, d / 2 + 0.14], [0, 0, 0], [sw + 0.22, sh + 0.22, 0.1]);
    b.add(M.gold, G.box, [sign.x ?? 0, sy + sh / 2 + 0.13, d / 2 + 0.2], [0, 0, 0], [sw + 0.3, 0.05, 0.06]);
    b.add(M.gold, G.box, [sign.x ?? 0, sy - sh / 2 - 0.13, d / 2 + 0.2], [0, 0, 0], [sw + 0.3, 0.05, 0.06]);
  }

  const group = b.build({ castShadow: true, receiveShadow: true, name: o.name || 'House' });
  if (signMesh) {
    signMesh.castShadow = false;
    group.add(signMesh);
  }
  const colliderR = Math.max(w, d) * 0.58 + 0.5 + extraCollider;
  return { group, smoke, colliderR, wallTop, roofH, w, d };
}

function dw0() { return 1.15; }

// ------------------------------------------------------------
// House variants used for the 9 regular houses
// ------------------------------------------------------------
export const HOUSE_VARIANTS = [
  { // classic cream timber house, burgundy roof
    w: 8.4, d: 6.6, wallH: 5.7, roofH: 3.7, wallMat: 'plasterA', roofMat: 'roofBurgundy',
    shutterMat: 'greenFabric', floors: 2, windowsPerFloor: 2, chimneyX: 0.26, style: 'tudor',
    dormers: [-0.24], seed: 1,
  },
  { // slate roof, pale blue plaster
    w: 7.8, d: 6.2, wallH: 5.4, roofH: 3.5, wallMat: 'plasterC', roofMat: 'roofSlate',
    shutterMat: 'redFabric', floors: 2, windowsPerFloor: 2, chimneyX: -0.24, style: 'tudor',
    dormers: [0.24, -0.24], seed: 2,
  },
  { // single storey wide cottage, brown roof
    w: 8.8, d: 6.4, wallH: 3.9, roofH: 3.4, wallMat: 'plasterB', roofMat: 'roofBrown',
    shutterMat: 'greenFabric', floors: 1, windowsPerFloor: 2, doorX: 0, chimneyX: 0.25, style: 'tudor',
    dormers: [0.26], seed: 3,
  },
];

// A tiny string of warm bulbs (merged into one emissive mesh through the lampGlass material)
function addBulbRow(b, M, pts, r = 0.055) {
  for (const [x, y, z] of pts) b.add(M.lampGlass, G.sphere, [x, y, z], [0, 0, 0], [r, r, r]);
}

// ------------------------------------------------------------
// Santa's Workshop
// ------------------------------------------------------------
export function buildWorkshop(M) {
  const o = {
    name: 'Workshop',
    w: 11.6, d: 8.4, wallH: 6.3, roofH: 4.7, wallMat: M.woodMid, roofMat: M.roofBurgundy,
    timber: M.woodDark, shutterMat: null, floors: 2, windowsPerFloor: 3,
    chimneyX: 0.27, gableWin: null, doorX: 0, clock: true, porch: true, style: 'tudor',
    dormers: [0.26, -0.26], quoins: false, flowerBoxes: false, seed: 4,
    sign: { text: "SANTA'S WORKSHOP", sub: '圣 诞 老 人 工 作 室', w: 5.6, h: 1.25, y: 5.05 },
  };
  const h = buildHouse(M, o);
  const b = new MeshBuilder();

  // --- snow-covered side annex (lean-to) ---
  const ax = 7.4, aw = 3.2, ah = 3.3, ad = 5.2;
  b.add(M.woodMid, G.box, [ax, 0.3 + ah / 2, -0.4], [0, 0, 0], [aw, ah, ad]);
  b.add(M.stone, G.box, [ax, 0.3, -0.4], [0, 0, 0], [aw + 0.3, 0.6, ad + 0.3]);
  b.add(M.stoneLight, G.box, [ax, 0.62, -0.4], [0, 0, 0], [aw + 0.4, 0.1, ad + 0.4]);
  b.add(M.roofBurgundy, G.box, [ax + 0.15, 0.3 + ah + 0.75, -0.4], [0, 0, -0.62], [4.2, 0.2, ad + 1.0]);
  b.add(M.snowRoof, G.box, [ax + 0.15 + 0.2, 0.3 + ah + 0.98, -0.4], [0, 0, -0.62], [4.1, 0.24, ad + 1.1]);
  // annex trims + warm window with frame on the outer (+X) side
  for (const sz of [-1, 1]) b.add(M.woodDark, G.box, [ax + aw / 2, 0.3 + ah / 2, -0.4 + sz * ad / 2], [0, 0, 0], [0.18, ah + 0.05, 0.18]);
  placeWindowOnSide(b, M, { x: ax + aw / 2 + 0.02, y: 0, z: -0.4 }, Math.PI / 2, 0, 1.95, 1.25, 1.3, M.windowBright, null);
  // icicles along the annex eave
  for (let i = 0; i < 7; i++) {
    b.add(M.snowBright, G.cone, [ax + 2.12, 0.3 + ah + 0.52, -2.7 + i * 0.78], [Math.PI, 0, 0], [0.05, 0.24 + (i % 3) * 0.1, 0.05]);
  }
  // bulb row under the annex eave
  for (let i = 0; i < 9; i++) {
    const bz = -2.75 + i * 0.62;
    b.add(M.iron, G.box, [ax + 2.06, 0.3 + ah + 0.42, bz], [0, 0, 0], [0.04, 0.16, 0.04]);
    addBulbRow(b, M, [[ax + 2.06, 0.3 + ah + 0.3, bz]], 0.075);
  }

  // --- second chimney ---
  b.add(M.brick, G.box, [-3.2, h.wallTop + 2.4, -1.4], [0, 0, 0], [0.8, 2.6, 0.8]);
  b.add(M.stone, G.box, [-3.2, h.wallTop + 3.74, -1.4], [0, 0, 0], [1.02, 0.16, 1.02]);
  b.add(M.snowRoof, G.box, [-3.2, h.wallTop + 3.96, -1.4], [0, 0, 0], [0.94, 0.24, 0.94]);
  b.add(M.brick, G.cyl, [-3.2, h.wallTop + 4.24, -1.4], [0, 0, 0], [0.15, 0.44, 0.15]);
  b.add(M.snowRoof, G.cyl, [-3.2, h.wallTop + 4.48, -1.4], [0, 0, 0], [0.16, 0.07, 0.16]);
  h.smoke.push(new THREE.Vector3(-3.2, h.wallTop + 4.6, -1.4));

  // --- candy cane posts flanking the main door ---
  for (const sx of [-1.05, 1.05]) {
    const px = sx, pz = 8.4 / 2 + 1.25;
    b.add(M.candy, G.cyl, [px, 1.05, pz], [0, 0, 0], [0.085, 2.0, 0.085]);
    b.add(M.candy, G.torus, [px, 2.02, pz], [0, 0, sx > 0 ? Math.PI : 0], [0.17, 0.17, 0.17]);
    b.add(M.snowRoof, G.sphere, [px, 2.24, pz], [0, 0, 0], [0.15, 0.08, 0.15]);
  }

  // --- festive props: crates, barrels, improved sleigh, gift sacks ---
  const crate = (x, y, z, s, rot, mat) => {
    b.add(mat, G.box, [x, y + s / 2, z], [0, rot, 0], [s, s, s]);
    b.add(M.woodDark, G.box, [x, y + s / 2 + s * 0.34, z], [0, rot, 0], [s * 1.04, s * 0.1, s * 1.04]);
    b.add(M.woodDark, G.box, [x, y + s / 2 - s * 0.34, z], [0, rot, 0], [s * 1.04, s * 0.1, s * 1.04]);
    b.add(M.toyGold, G.box, [x, y + s / 2, z], [0, rot, 0], [s * 1.02, s * 0.14, s * 1.02]);
    b.add(M.toyGold, G.box, [x, y + s / 2, z], [0, rot, 0], [s * 0.14, s * 1.02, s * 1.02]);
    b.add(M.snowRoof, G.sphere, [x, y + s + 0.02, z], [0, rot, 0], [s * 0.46, s * 0.14, s * 0.46]);
  };
  crate(-7.6, 0, 5.2, 1.3, 0.3, M.toyRed);
  crate(-6.1, 0, 5.9, 0.95, -0.4, M.toyGreen);
  crate(-7.3, 1.33, 5.2, 0.8, 0.7, M.toyBlue);
  crate(7.2, 0, 5.0, 1.1, -0.2, M.toyBlue);
  crate(8.3, 0, 5.6, 0.8, 0.5, M.toyRed);
  crate(-5.0, 0, 6.4, 0.7, 0.9, M.toyCream);

  const barrel = (x, z, s = 1) => {
    b.add(M.woodMid, G.cyl, [x, 0.44 * s, z], [0, 0, 0], [0.38 * s, 0.86 * s, 0.38 * s]);
    b.add(M.woodLight, G.cyl, [x, 0.44 * s, z], [0, 0, 0], [0.41 * s, 0.5 * s, 0.41 * s]);
    b.add(M.iron, G.torus, [x, 0.2 * s, z], [Math.PI / 2, 0, 0], [0.4 * s, 0.4 * s, 0.18 * s]);
    b.add(M.iron, G.torus, [x, 0.68 * s, z], [Math.PI / 2, 0, 0], [0.4 * s, 0.4 * s, 0.18 * s]);
    b.add(M.snowRoof, G.sphere, [x, 0.88 * s, z], [0, 0, 0], [0.36 * s, 0.11 * s, 0.36 * s]);
  };
  barrel(9.4, 3.4, 1.0);
  barrel(10.25, 3.9, 0.86);
  barrel(-8.45, 4.2, 0.92);

  // --- refined sleigh (curved runners built from tubes) ---
  const sx = 9.4, sz = 6.4, srot = -0.42;
  const sleighBase = { x: sx, y: 0, z: sz };
  const sm4 = new THREE.Matrix4().compose(
    new THREE.Vector3(sx, 0, sz),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, srot, 0)),
    new THREE.Vector3(1, 1, 1)
  );
  for (const sgn of [-1, 1]) {
    const pts = [
      new THREE.Vector3(-1.35, 0.62, 0), new THREE.Vector3(-1.22, 0.22, 0), new THREE.Vector3(-0.45, 0.09, 0),
      new THREE.Vector3(0.6, 0.09, 0), new THREE.Vector3(1.22, 0.14, 0), new THREE.Vector3(1.56, 0.42, 0),
      new THREE.Vector3(1.52, 0.8, 0), new THREE.Vector3(1.26, 0.9, 0),
    ].map((p) => new THREE.Vector3(p.x, p.y, sgn * 0.5));
    let tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 26, 0.055, 5, false);
    if (tube.index) tube = tube.toNonIndexed();
    for (const name of Object.keys(tube.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) tube.deleteAttribute(name);
    }
    tube.applyMatrix4(sm4);
    b.addRaw(M.gold, tube);
    // struts from runner to the body
    for (const lx of [-0.62, 0.66]) {
      place(b, M.iron, G.box, sleighBase, srot, lx, 0.36, sgn * 0.5, 0.07, 0.5, 0.07);
    }
  }
  // body, seat, backrest, dash, trims
  place(b, M.toyRed, G.box, sleighBase, srot, 0.05, 0.86, 0, 2.05, 0.62, 1.02);
  place(b, M.toyRed, G.box, sleighBase, srot, -0.95, 1.26, 0, 0.18, 0.78, 1.02, 0, 0, 0.16);
  place(b, M.toyRed, G.box, sleighBase, srot, 1.02, 1.02, 0, 0.14, 0.5, 1.02, 0, 0, -0.3);
  place(b, M.toyGold, G.box, sleighBase, srot, 0.05, 1.18, 0.53, 2.12, 0.07, 0.08);
  place(b, M.toyGold, G.box, sleighBase, srot, 0.05, 1.18, -0.53, 2.12, 0.07, 0.08);
  place(b, M.toyGold, G.box, sleighBase, srot, 0.05, 0.56, 0, 2.16, 0.08, 1.08);
  place(b, M.creamFabric, G.box, sleighBase, srot, 0.05, 1.2, 0, 1.0, 0.08, 0.9); // fur throw
  place(b, M.snowRoof, G.box, sleighBase, srot, -0.1, 1.27, 0, 1.1, 0.08, 1.0, 0, 0, 0.02);
  // overflow of gifts in the sleigh
  place(b, M.toyGreen, G.box, sleighBase, srot, 0.42, 1.42, 0.12, 0.46, 0.42, 0.46, 0, 0.3, 0);
  place(b, M.toyGold, G.box, sleighBase, srot, 0.42, 1.42, 0.12, 0.5, 0.09, 0.5, 0, 0.3, 0);
  place(b, M.toyGold, G.box, sleighBase, srot, 0.42, 1.42, 0.12, 0.09, 0.48, 0.5, 0, 0.3, 0);
  place(b, M.toyCream, G.sphere, sleighBase, srot, 0.1, 1.52, -0.16, 0.3, 0.3, 0.3);
  place(b, M.scarlet, G.cyl, sleighBase, srot, 0.1, 1.8, -0.16, 0.07, 0.16, 0.07);
  // a small lantern hanging on the sleigh's dash
  place(b, M.iron, G.box, sleighBase, srot, 1.14, 1.36, 0.42, 0.04, 0.3, 0.04);
  place(b, M.lampGlass, G.box, sleighBase, srot, 1.14, 1.22, 0.42, 0.16, 0.22, 0.16);
  place(b, M.iron, G.cone, sleighBase, srot, 1.14, 1.38, 0.42, 0.17, 0.1, 0.17);

  // --- main eave fairy bulbs along the front of the workshop ---
  const ea = Math.atan2(o.roofH, o.w / 2), esl = Math.hypot(o.w / 2, o.roofH) + 0.55;
  const eY = 0.55 + o.wallH + o.roofH - Math.sin(ea) * esl - 0.36;
  const eX = Math.cos(ea) * esl * 0.9;
  for (let i = 0; i < 14; i++) {
    const bx = -eX + (i / 13) * eX * 2;
    const drop = 0.12 + 0.1 * Math.abs(Math.sin(i * 0.9));
    b.add(M.iron, G.box, [bx, eY + 0.14, o.d / 2 + 0.55], [0, 0, 0], [0.03, 0.16, 0.03]);
    addBulbRow(b, M, [[bx, eY - drop + 0.14, o.d / 2 + 0.55]], 0.07);
    // small snow cap over each bracket
    b.add(M.snowRoof, G.box, [bx, eY + 0.24, o.d / 2 + 0.55], [0, 0, 0], [0.12, 0.05, 0.1]);
  }

  const extra = b.build({ castShadow: true, receiveShadow: true, name: 'WorkshopProps' });
  h.group.add(extra);

  const starMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.3, 0.9), toneMapped: false });
  const star = new THREE.Mesh(makeStarShape(0.62, 0.26), starMat);
  star.position.set(0, h.wallTop + o.roofH + 1.55, 0.2);
  star.castShadow = false;
  h.group.add(star);
  h.star = star;

  h.annexCollider = { x: ax, z: -0.4, r: 3.1 };
  return h;
}

function makeStarShape(rOuter = 1, rInner = 0.45) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1 });
  geo.center();
  return geo;
}

// ------------------------------------------------------------
// Gift Shop
// ------------------------------------------------------------
export function buildGiftShop(M) {
  const w = 9.4, d = 7.2;
  const o = {
    name: 'GiftShop',
    w, d, wallH: 5.3, roofH: 3.6, wallMat: M.plasterA, roofMat: M.roofGreen,
    timber: M.woodMid, shutterMat: null, floors: 2, windowsPerFloor: 2,
    chimneyX: -0.26, gableWin: null, doorX: -2.85, porch: false, style: 'tudor',
    dormers: [0.26], quoins: true, flowerBoxes: true, seed: 5,
    sign: { text: 'GIFT SHOP', sub: '圣 诞 礼 品 店', w: 4.0, h: 0.95, y: 5.0, x: -0.1 },
  };
  const h = buildHouse(M, o);
  const b = new MeshBuilder();
  const zf = d / 2 + 0.02;
  const F = { x: 0, y: 0, z: zf };

  // big bright bay display window on ground floor right side (golden showcase interior)
  const wx = 1.2, wy = 2.25, ww = 3.8, wh = 1.95;
  place(b, M.windowShop, G.box, F, 0, wx, wy, 0.04, ww, wh, 0.06);
  // wooden surround + mullions
  for (const dx of [-ww / 2 - 0.1, -ww / 6, ww / 6, ww / 2 + 0.1]) place(b, M.woodDark, G.box, F, 0, wx + dx, wy, 0.09, 0.13, wh + 0.36, 0.16);
  for (const dy of [-wh / 2 - 0.1, 0, wh / 2 + 0.1]) place(b, M.woodDark, G.box, F, 0, wx, wy + dy, 0.09, ww + 0.36, 0.13, 0.16);
  // stone lintel with keystone over the bay window
  place(b, M.stoneLight, G.box, F, 0, wx, wy + wh / 2 + 0.3, 0.12, ww + 0.7, 0.16, 0.3);
  place(b, M.stoneLight, G.box, F, 0, wx, wy + wh / 2 + 0.44, 0.16, 0.34, 0.26, 0.34);
  // display plinth + snow
  place(b, M.woodDark, G.box, F, 0, wx, wy - wh / 2 - 0.25, 0.22, ww + 0.5, 0.2, 0.55);
  place(b, M.snowRoof, G.box, F, 0, wx, wy - wh / 2 - 0.1, 0.26, ww + 0.4, 0.1, 0.4);
  // silhouettes inside window: little gift boxes & a tiny tree
  place(b, M.redFabric, G.box, F, 0, wx - 1.1, wy - wh / 2 + 0.34, 0.13, 0.5, 0.5, 0.12);
  place(b, M.toyGold, G.box, F, 0, wx - 1.1, wy - wh / 2 + 0.34, 0.16, 0.54, 0.07, 0.14);
  place(b, M.greenFabric, G.box, F, 0, wx + 0.12, wy - wh / 2 + 0.28, 0.13, 0.38, 0.38, 0.12);
  place(b, M.toyBlue, G.box, F, 0, wx + 1.2, wy - wh / 2 + 0.36, 0.13, 0.6, 0.6, 0.12);
  place(b, M.toyCream, G.box, F, 0, wx + 0.7, wy - wh / 2 + 0.24, 0.13, 0.3, 0.3, 0.12);
  for (let k = 0; k < 3; k++) place(b, M.pine2, G.cone, F, 0, wx + 1.65, wy - wh / 2 + 0.32 + k * 0.26, 0.14, 0.3 - k * 0.07, 0.42, 0.3 - k * 0.07);
  // striped awning above the display window (scalloped edge + snow + bulbs)
  for (let i = 0; i < 9; i++) {
    place(b, i % 2 ? M.creamFabric : M.redFabric, G.box, F, 0, wx - ww / 2 + 0.1 + i * ((ww + 0.1) / 8), wy + wh / 2 + 0.68, 0.78, (ww + 0.24) / 8.6, 0.1, 1.6, 0.4, 0, 0);
  }
  place(b, M.snowRoof, G.box, F, 0, wx, wy + wh / 2 + 1.06, 0.6, ww + 0.6, 0.16, 1.16, 0.4, 0, 0);
  for (let i = 0; i < 10; i++) {
    const bx = wx - ww / 2 + 0.05 + i * ((ww - 0.1) / 9);
    addBulbRow(b, M, [[bx, wy + wh / 2 + 0.26, zf + 1.42 - 0.02]], 0.065);
  }
  // canopy over the door
  place(b, M.roofGreen, G.box, F, 0, -2.85, 3.35, 0.6, 2.5, 0.14, 1.5, 0.3, 0, 0);
  place(b, M.snowRoof, G.box, F, 0, -2.85, 3.53, 0.62, 2.46, 0.2, 1.46, 0.3, 0, 0);
  for (let i = 0; i < 5; i++) addBulbRow(b, M, [[-2.85 - 1.05 + i * 0.525, 3.22, zf + 1.22]], 0.06);
  // striped candy-cane posts flanking the door
  for (const sx of [-1.05, 1.05]) {
    const px = -2.85 + sx;
    place(b, M.candy, G.cyl, F, 0, px, 1.35, 1.15, 0.095, 2.7, 0.095);
    place(b, M.candy, G.torus, F, 0, px + (sx > 0 ? 0.19 : -0.19), 2.7, 1.15, 0.19, 0.19, 0.19, 0, 0, 0);
  }
  // potted little trees outside
  for (const [px, pz, s] of [[4.4, 1.5, 1], [-4.2, 1.35, 0.85], [5.2, 0.2, 0.72]]) {
    place(b, M.roofBurgundy, G.cyl, F, 0, px, 0.35, d / 2 + pz, 0.36, 0.7, 0.36);
    place(b, M.gold, G.cyl, F, 0, px, 0.68, d / 2 + pz, 0.4, 0.08, 0.4);
    for (let k = 0; k < 3; k++) place(b, M.pine2, G.cone, F, 0, px, 0.95 + k * 0.55 * s, d / 2 + pz, (0.78 - k * 0.18) * s, 1.05 * s, (0.78 - k * 0.18) * s);
    place(b, M.snowRoof, G.cone, F, 0, px, 0.95 + 2 * 0.55 * s + 0.28 * s, d / 2 + pz, 0.3 * s, 0.42 * s, 0.3 * s);
    place(b, M.lampGlass, G.sphere, F, 0, px, 0.95 + 2 * 0.55 * s + 0.52 * s, d / 2 + pz, 0.07, 0.07, 0.07);
  }
  // outdoor gift stacks beside the window
  const giftStack = (x, y, z, s, mat, rib, rot) => {
    place(b, mat, G.box, F, 0, x, y + s / 2, d / 2 + z, s, s, s, 0, rot, 0);
    place(b, rib, G.box, F, 0, x, y + s / 2, d / 2 + z, s * 1.03, s * 0.16, s * 1.03, 0, rot, 0);
    place(b, rib, G.box, F, 0, x, y + s / 2, d / 2 + z, s * 0.16, s * 1.03, s * 1.03, 0, rot, 0);
    place(b, M.snowRoof, G.sphere, F, 0, x, y + s + 0.02, d / 2 + z, s * 0.46, s * 0.13, s * 0.46, 0, rot, 0);
  };
  giftStack(3.6, 0, 1.15, 0.95, M.toyRed, M.toyGold, 0.2);
  giftStack(3.4, 0.95, 1.15, 0.62, M.toyGreen, M.toyCream, -0.3);
  giftStack(2.6, 0, 1.4, 0.68, M.toyBlue, M.toyGold, 0.5);
  giftStack(-3.7, 0, 1.2, 0.78, M.toyCream, M.toyRed, -0.25);

  // eave fairy bulbs along the front of the shop
  const ea = Math.atan2(o.roofH, o.w / 2), esl = Math.hypot(o.w / 2, o.roofH) + 0.55;
  const eY = 0.55 + o.wallH + o.roofH - Math.sin(ea) * esl - 0.36;
  const eX = Math.cos(ea) * esl * 0.9;
  for (let i = 0; i < 12; i++) {
    const bx = -eX + (i / 11) * eX * 2;
    const drop = 0.12 + 0.1 * Math.abs(Math.sin(i * 1.1));
    b.add(M.iron, G.box, [bx, eY + 0.14, o.d / 2 + 0.55], [0, 0, 0], [0.03, 0.16, 0.03]);
    addBulbRow(b, M, [[bx, eY - drop + 0.14, o.d / 2 + 0.55]], 0.07);
    b.add(M.snowRoof, G.box, [bx, eY + 0.24, o.d / 2 + 0.55], [0, 0, 0], [0.12, 0.05, 0.1]);
  }

  h.group.add(b.build({ castShadow: true, receiveShadow: true, name: 'GiftShopProps' }));

  const starMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 2.2, 0.85), toneMapped: false });
  const star = new THREE.Mesh(makeStarShape(0.5, 0.21), starMat);
  star.position.set(0, h.wallTop + o.roofH + 1.42, 0.1);
  h.group.add(star);
  h.star = star;
  return h;
}

// ------------------------------------------------------------
// Enterable log cabin (exterior)
// ------------------------------------------------------------
export function buildCabin(M) {
  const o = {
    name: 'Cabin',
    w: 9.0, d: 7.6, wallH: 4.3, roofH: 3.6, wallMat: M.woodMid, roofMat: M.roofSlate,
    timber: M.woodDark, shutterMat: null, floors: 1, windowsPerFloor: 2,
    chimneyX: 0.3, gableWin: M.windowWarm, doorX: 0, porch: true, style: 'log', logWalls: true,
    dormers: [], flowerBoxes: true, seed: 6,
  };
  const h = buildHouse(M, o);
  const b = new MeshBuilder();
  const zf = o.d / 2 + 0.02;
  // stone chimney on the right side, bigger, with corbel & pots
  const cx = 3.6, cz = -1.2;
  b.add(M.stone, G.box, [cx, 3.4, cz], [0, 0, 0], [1.5, 5.2, 1.5]);
  b.add(M.stoneLight, G.box, [cx, 1.0, cz], [0, 0, 0], [1.66, 0.5, 1.66]);
  b.add(M.brick, G.box, [cx, 5.9, cz], [0, 0, 0], [1.1, 1.4, 1.1]);
  b.add(M.stone, G.box, [cx, 6.62, cz], [0, 0, 0], [1.3, 0.14, 1.3]);
  b.add(M.snowRoof, G.box, [cx, 6.82, cz], [0, 0, 0], [1.3, 0.25, 1.3]);
  for (const px of [-0.22, 0.22]) {
    b.add(M.brick, G.cyl, [cx + px, 7.12, cz], [0, 0, 0], [0.15, 0.44, 0.15]);
    b.add(M.snowRoof, G.cyl, [cx + px, 7.37, cz], [0, 0, 0], [0.16, 0.07, 0.16]);
  }
  h.smoke.push(new THREE.Vector3(cx, 7.45, cz));

  // firewood stack against the back-left wall
  for (let i = 0; i < 15; i++) {
    const row = Math.floor(i / 5), col = i % 5;
    b.add(M.trunk, G.cyl, [-3.9 + col * 0.36 + (row ? 0.18 : 0), 0.2 + row * 0.32, -4.35], [Math.PI / 2, 0, 0], [0.16, 1.0, 0.16]);
  }
  b.add(M.snowRoof, G.box, [-3.15, 0.92, -4.35], [0, 0, 0], [2.2, 0.16, 1.08]);

  // chopping stump + axe beside the porch (front-right)
  const stx = 3.3, stz = 4.9;
  b.add(M.trunk, G.cyl, [stx, 0.32, stz], [0, 0, 0], [0.42, 0.64, 0.42]);
  b.add(M.woodLight, G.cyl, [stx, 0.65, stz], [0, 0, 0], [0.4, 0.04, 0.4]);
  b.add(M.snowRoof, G.sphere, [stx - 0.1, 0.7, stz + 0.12], [0, 0, 0], [0.28, 0.07, 0.24]);
  b.add(M.woodMid, G.cyl, [stx + 0.1, 1.02, stz], [0, 0, -0.5], [0.045, 0.85, 0.045]);
  b.add(M.iron, G.box, [stx + 0.22, 0.78, stz], [0, 0, -0.5], [0.3, 0.24, 0.05]);
  // split logs on the snow
  for (const [lx, lz, rz] of [[-0.55, 0.2, 0.3], [-0.1, 0.48, -0.5], [0.35, 0.35, 1.0]]) {
    b.add(M.woodLight, G.cyl, [stx + lx, 0.11, stz + lz], [Math.PI / 2, rz, 0], [0.11, 0.52, 0.11]);
  }

  // barrel & crate near the porch
  b.add(M.woodMid, G.cyl, [-2.4, 0.45, 4.6], [0, 0, 0], [0.4, 0.9, 0.4]);
  b.add(M.iron, G.torus, [-2.4, 0.22, 4.6], [Math.PI / 2, 0, 0], [0.42, 0.42, 0.18]);
  b.add(M.iron, G.torus, [-2.4, 0.7, 4.6], [Math.PI / 2, 0, 0], [0.42, 0.42, 0.18]);
  b.add(M.snowRoof, G.sphere, [-2.4, 0.9, 4.6], [0, 0, 0], [0.38, 0.11, 0.38]);
  b.add(M.woodLight, G.box, [-3.2, 0.32, 4.8], [0, 0.3, 0], [0.62, 0.62, 0.62]);
  b.add(M.woodDark, G.box, [-3.2, 0.32, 4.8], [0, 0.3, 0], [0.66, 0.1, 0.66]);
  b.add(M.snowRoof, G.sphere, [-3.2, 0.65, 4.8], [0, 0, 0], [0.3, 0.09, 0.3]);

  // porch eave bulbs
  for (let i = 0; i < 6; i++) {
    const bx = -1.05 + i * 0.42;
    addBulbRow(b, M, [[bx, 3.34, zf + 1.34]], 0.065);
  }
  h.group.add(b.build({ castShadow: true, receiveShadow: true, name: 'CabinProps' }));
  h.colliderR = Math.max(h.colliderR, 6.2);
  return h;
}

export { G as UNIT_GEO, place as placeLocal, makeStarShape };