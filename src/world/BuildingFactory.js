// ============================================================
// BuildingFactory — procedural European timber-frame houses,
// Santa's Workshop, the Gift Shop and the enterable log cabin.
// All parts of a building are merged into a few draw calls.
// ============================================================
import * as THREE from 'three';
import { MeshBuilder } from './MeshBuilder.js';
import { signTexture } from '../core/Textures.js';

// Unit primitives shared by every building
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
  cylLow: new THREE.CylinderGeometry(1, 1, 1, 8),
  cone: new THREE.ConeGeometry(1, 1, 10),
  sphere: new THREE.SphereGeometry(1, 14, 10),
  torus: new THREE.TorusGeometry(1, 0.22, 8, 20),
  circle: new THREE.CircleGeometry(1, 24),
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

function addWindow(b, M, base, dx, dy, ww, wh, o = {}) {
  const { mat = M.windowWarm, shutter = null, sillSnow = true, frame = M.woodDark, cross = true } = o;
  place(b, mat, G.box, base, 0, dx, dy, 0.03, ww, wh, 0.06);
  place(b, frame, G.box, base, 0, dx, dy + wh / 2 + 0.07, 0.08, ww + 0.32, 0.16, 0.18);
  place(b, frame, G.box, base, 0, dx, dy - wh / 2 - 0.07, 0.08, ww + 0.32, 0.16, 0.18);
  place(b, frame, G.box, base, 0, dx - ww / 2 - 0.07, dy, 0.08, 0.16, wh + 0.04, 0.18);
  place(b, frame, G.box, base, 0, dx + ww / 2 + 0.07, dy, 0.08, 0.16, wh + 0.04, 0.18);
  if (cross) {
    place(b, frame, G.box, base, 0, dx, dy, 0.065, 0.06, wh, 0.07);
    place(b, frame, G.box, base, 0, dx, dy, 0.065, ww, 0.06, 0.07);
  }
  place(b, frame, G.box, base, 0, dx, dy - wh / 2 - 0.17, 0.15, ww + 0.46, 0.1, 0.32);
  if (sillSnow) place(b, M.snowRoof, G.box, base, 0, dx, dy - wh / 2 - 0.085, 0.18, ww + 0.36, 0.085, 0.24);
  if (shutter) {
    const sw = ww * 0.4;
    place(b, shutter, G.box, base, 0, dx - ww / 2 - sw / 2 - 0.18, dy, 0.05, sw, wh + 0.08, 0.06);
    place(b, shutter, G.box, base, 0, dx + ww / 2 + sw / 2 + 0.18, dy, 0.05, sw, wh + 0.08, 0.06);
  }
}

function addDoor(b, M, base, dx, w, d, { porch = true, snowRoof = true, woodMat = M.woodMid, stepMat = M.stone } = {}) {
  const ground = 0.55;
  const dw = 1.15, dh = 2.15;
  // frame + slab
  place(b, M.woodDark, G.box, base, 0, dx, ground + dh / 2 + 0.1, 0.08, dw + 0.34, dh + 0.3, 0.2);
  place(b, woodMat, G.box, base, 0, dx, ground + dh / 2, 0.12, dw, dh, 0.12);
  // vertical planks detail
  for (let i = -1; i <= 1; i++) place(b, M.woodDark, G.box, base, 0, dx + i * dw * 0.3, ground + dh / 2, 0.185, 0.03, dh - 0.1, 0.02);
  // small door window
  place(b, M.windowWarm, G.box, base, 0, dx, ground + dh * 0.68, 0.19, dw * 0.52, dh * 0.28, 0.03);
  place(b, M.woodDark, G.box, base, 0, dx, ground + dh * 0.68, 0.2, 0.05, dh * 0.28, 0.04);
  place(b, M.woodDark, G.box, base, 0, dx, ground + dh * 0.68, 0.2, dw * 0.52, 0.05, 0.04);
  // handle
  place(b, M.gold, G.sphere, base, 0, dx + dw * 0.32, ground + dh * 0.46, 0.21, 0.06, 0.06, 0.06);
  // stone step
  place(b, stepMat, G.box, base, 0, dx, 0.12, d / 2 + 0.5, 1.9, 0.24, 0.85);
  place(b, M.snowRoof, G.box, base, 0, dx, 0.26, d / 2 + 0.86, 1.4, 0.06, 0.2);
  // festive wreath
  place(b, M.pine1, G.torus, base, 0, dx, ground + dh * 0.8 + 0.1, 0.25, 0.27, 0.27, 0.5);
  place(b, M.redFabric, G.box, base, 0, dx, ground + dh * 0.8 - 0.16, 0.32, 0.16, 0.14, 0.06, 0, 0, 0.78);
  // porch
  if (porch) {
    const pz = d / 2 + 1.05;
    for (const sx of [-0.95, 0.95]) {
      place(b, M.woodDark, G.box, base, 0, dx + sx, ground + 1.35, pz, 0.16, 2.7, 0.16);
      place(b, M.snowRoof, G.box, base, 0, dx + sx, ground + 2.74, pz, 0.24, 0.1, 0.24);
      // supporting braces
      place(b, M.woodDark, G.box, base, 0, dx + sx * 0.82, ground + 2.48, pz - 0.18, 0.1, 0.72, 0.1, 0.85, 0, 0);
    }
    place(b, M.roofSlate, G.box, base, 0, dx, ground + 2.92, d / 2 + 0.62, 2.55, 0.13, 1.55, 0.26, 0, 0);
    if (snowRoof) {
      place(b, M.snowRoof, G.box, base, 0, dx, ground + 3.08, d / 2 + 0.64, 2.5, 0.22, 1.52, 0.26, 0, 0);
      // hanging icicles
      for (let i = 0; i < 6; i++) {
        place(b, M.snowBright, G.cone, base, 0, dx - 1.0 + i * 0.4, ground + 2.78, d / 2 + 1.36, 0.055, 0.3 + (i % 3) * 0.14, 0.055, Math.PI, 0, 0);
      }
    }
    // door lantern
    place(b, M.iron, G.box, base, 0, dx + 0.98, ground + 2.05, d / 2 + 0.42, 0.05, 0.5, 0.05);
    place(b, M.iron, G.box, base, 0, dx + 0.98, ground + 1.86, d / 2 + 0.62, 0.05, 0.05, 0.46);
    place(b, M.lampGlass, G.box, base, 0, dx + 0.98, ground + 1.66, d / 2 + 0.82, 0.2, 0.3, 0.2);
    place(b, M.iron, G.cone, base, 0, dx + 0.98, ground + 1.86, d / 2 + 0.82, 0.2, 0.14, 0.2);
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
  } = o;

  const b = new MeshBuilder();
  const wallTop = 0.55 + wallH;
  const ang = Math.atan2(roofH, w / 2);
  const slopeL = Math.hypot(w / 2, roofH) + overhang;
  const smoke = [];

  // --- plinth & walls ---
  b.add(M.stone, G.box, [0, 0.28, 0], [0, 0, 0], [w + 0.4, 0.56, d + 0.4]);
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
  } else {
    b.add(wallMat, G.box, [0, 0.55 + wallH / 2, 0], [0, 0, 0], [w, wallH, d]);
    if (style === 'tudor') {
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
    if (gableWin) {
      place(b, gableWin, G.circle, base, rotY, 0, roofH * 0.34, 0.1, 0.34, 0.34, 1);
      place(b, timber, G.torus, base, rotY, 0, roofH * 0.34, 0.12, 0.4, 0.4, 0.5);
    }
  }

  // --- roof slabs + snow + ridge ---
  for (const side of [-1, 1]) {
    const cx = side * Math.cos(ang) * slopeL * 0.5;
    const cy = wallTop + roofH - Math.sin(ang) * slopeL * 0.5;
    const nx = side * Math.sin(ang), ny = Math.cos(ang);
    b.add(roofMat, G.box, [cx, cy, 0], [0, 0, -side * ang], [slopeL, 0.24, d + overhang * 2]);
    b.add(M.snowRoof, G.box, [cx + nx * 0.26, cy + ny * 0.26, 0], [0, 0, -side * ang], [slopeL * 0.985, 0.26, d + overhang * 2 + 0.1]);
    // icicle row under the eave
    const ex = side * (Math.cos(ang) * slopeL), ey = wallTop + roofH - Math.sin(ang) * slopeL;
    const nIce = Math.max(4, Math.round(d / 1.1));
    for (let i = 0; i < nIce; i++) {
      const z = -d / 2 + 0.4 + (i / (nIce - 1)) * (d - 0.8);
      b.add(M.snowBright, G.cone, [ex - side * 0.08, ey - 0.32, z], [Math.PI, 0, 0], [0.06 + (i % 3) * 0.012, 0.34 + ((i * 7) % 5) * 0.12, 0.06]);
    }
  }
  b.add(M.snowRoof, G.cyl, [0, wallTop + roofH + 0.42, 0], [Math.PI / 2, 0, 0], [0.44, d + overhang * 2 + 0.2, 38 / 100]);
  b.add(timber, G.box, [0, wallTop + roofH - 0.02, 0], [0, 0, 0], [0.22, 0.22, d + overhang * 2 - 0.2]);

  // --- front & back windows ---
  const front = { x: 0, y: 0, z: d / 2 + 0.02 };
  const back = { x: 0, y: 0, z: -(d / 2 + 0.02) };
  const rowH = wallH / floors;
  for (let f = 0; f < floors; f++) {
    const wy = 0.55 + rowH * f + rowH * 0.56;
    if (f === 0) {
      // front ground floor: door + flanking windows
      const leftSlots = doorX === 0 ? [-w * 0.31] : [-w * 0.28, w * 0.16];
      const rightSlots = doorX === 0 ? [w * 0.31] : [];
      for (const x of leftSlots) addWindow(b, M, front, x, wy, Math.min(1.15, w * 0.15), 1.5, { shutter: shutterMat });
      for (const x of rightSlots) addWindow(b, M, front, x, wy, Math.min(1.15, w * 0.15), 1.5, { shutter: shutterMat });
      addWindow(b, M, back, 0, wy, 1.1, 1.4, { mat: M.windowDim, shutter: shutterMat });
    } else {
      for (let i = 0; i < windowsPerFloor; i++) {
        const x = windowsPerFloor === 1 ? 0 : (-0.5 + i / (windowsPerFloor - 1)) * w * 0.6;
        addWindow(b, M, front, x, wy, 1.05, 1.45, { shutter: shutterMat });
      }
      addWindow(b, M, back, 0, wy, 1.05, 1.4, { mat: M.windowDim, shutter: shutterMat });
    }
  }
  // side windows
  for (const sx of [-1, 1]) {
    const sideBase = { x: sx * (w / 2 + 0.02), y: 0, z: 0 };
    const rotY = sx * Math.PI / 2;
    for (let f = 0; f < floors; f++) {
      const wy = 0.55 + rowH * f + rowH * 0.56;
      placeWindowOnSide(b, M, sideBase, rotY, 0, wy, 1.0, 1.4, f === 0 && sx === 1 ? M.windowWarm : M.windowDim, shutterMat);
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
    b.add(M.stone, G.box, [cx, cy + 1.2, cz], [0, 0, 0], [0.94, 0.16, 0.94]);
    b.add(M.snowRoof, G.box, [cx, cy + 1.4, cz], [0, 0, 0], [0.86, 0.24, 0.86]);
    b.add(M.iron, G.cyl, [cx - 0.16, cy + 1.6, cz], [0, 0, 0], [0.09, 0.4, 0.09]);
    smoke.push(new THREE.Vector3(cx, cy + 1.85, cz));
  }

  // --- sign board (kept as its own textured mesh) ---
  let signMesh = null;
  if (sign) {
    const sw = sign.w ?? 3.4, sh = sign.h ?? 1.05;
    const sy = sign.y ?? (wallTop - 0.95);
    const tex = signTexture(sign.text, sign.sub ?? '', { w: 768, h: Math.round(768 * sh / sw), seed: sign.seed ?? 7 });
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.42 });
    signMesh = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, 0.1), mat);
    signMesh.position.set(sign.x ?? 0, sy, d / 2 + 0.22);
    // frame
    b.add(M.woodDark, G.box, [sign.x ?? 0, sy, d / 2 + 0.14], [0, 0, 0], [sw + 0.18, sh + 0.18, 0.1]);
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

function placeWindowOnSide(b, M, base, rotY, dz, dy, ww, wh, mat, shutter) {
  place(b, mat, G.box, base, rotY, dz, dy, 0.03, ww, wh, 0.06);
  const frame = M.woodDark;
  place(b, frame, G.box, base, rotY, dz, dy + wh / 2 + 0.07, 0.08, ww + 0.32, 0.16, 0.18);
  place(b, frame, G.box, base, rotY, dz, dy - wh / 2 - 0.07, 0.08, ww + 0.32, 0.16, 0.18);
  place(b, frame, G.box, base, rotY, dz - ww / 2 - 0.07, dy, 0.08, 0.16, wh + 0.04, 0.18);
  place(b, frame, G.box, base, rotY, dz + ww / 2 + 0.07, dy, 0.08, 0.16, wh + 0.04, 0.18);
  place(b, frame, G.box, base, rotY, dz, dy, 0.065, 0.06, wh, 0.07);
  place(b, frame, G.box, base, rotY, dz, dy, 0.065, ww, 0.06, 0.07);
  place(b, frame, G.box, base, rotY, dz, dy - wh / 2 - 0.17, 0.15, ww + 0.46, 0.1, 0.32);
  place(b, M.snowRoof, G.box, base, rotY, dz, dy - wh / 2 - 0.085, 0.18, ww + 0.36, 0.085, 0.24);
  if (shutter) {
    const sw = ww * 0.4;
    place(b, shutter, G.box, base, rotY, dz - ww / 2 - sw / 2 - 0.18, dy, 0.05, sw, wh + 0.08, 0.06);
    place(b, shutter, G.box, base, rotY, dz + ww / 2 + sw / 2 + 0.18, dy, 0.05, sw, wh + 0.08, 0.06);
  }
}

// ------------------------------------------------------------
// House variants used for the 9 regular houses
// ------------------------------------------------------------
export const HOUSE_VARIANTS = [
  { // classic cream timber house, burgundy roof
    w: 8.4, d: 6.6, wallH: 5.7, roofH: 3.7, wallMat: 'plasterA', roofMat: 'roofBurgundy',
    shutterMat: 'greenFabric', floors: 2, windowsPerFloor: 2, chimneyX: 0.26, style: 'tudor',
  },
  { // slate roof, pale blue plaster
    w: 7.8, d: 6.2, wallH: 5.4, roofH: 3.5, wallMat: 'plasterC', roofMat: 'roofSlate',
    shutterMat: 'redFabric', floors: 2, windowsPerFloor: 2, chimneyX: -0.24, style: 'tudor',
  },
  { // single storey wide cottage, brown roof
    w: 8.8, d: 6.4, wallH: 3.9, roofH: 3.4, wallMat: 'plasterB', roofMat: 'roofBrown',
    shutterMat: 'greenFabric', floors: 1, windowsPerFloor: 2, doorX: 0, chimneyX: 0.25, style: 'tudor',
  },
];

// ------------------------------------------------------------
// Santa's Workshop
// ------------------------------------------------------------
export function buildWorkshop(M) {
  const o = {
    name: 'Workshop',
    w: 11.6, d: 8.4, wallH: 6.3, roofH: 4.7, wallMat: M.woodMid, roofMat: M.roofBurgundy,
    timber: M.woodDark, shutterMat: null, floors: 2, windowsPerFloor: 3,
    chimneyX: 0.27, gableWin: null, doorX: 0, clock: true, porch: true, style: 'tudor',
    sign: { text: "SANTA'S WORKSHOP", sub: '圣 诞 老 人 工 作 室', w: 5.6, h: 1.25, y: 5.05 },
  };
  const h = buildHouse(M, o);
  // replace the generic attic hole with the workshop clock (already added)
  const b = new MeshBuilder();
  // big double door feel: gold trims around the door
  // snow-covered side annex with lean-to roof
  const ax = 7.4, aw = 3.2, ah = 3.3, ad = 5.2;
  b.add(M.woodMid, G.box, [ax, 0.3 + ah / 2, -0.4], [0, 0, 0], [aw, ah, ad]);
  b.add(M.stone, G.box, [ax, 0.3, -0.4], [0, 0, 0], [aw + 0.3, 0.6, ad + 0.3]);
  b.add(M.roofBurgundy, G.box, [ax + 0.15, 0.3 + ah + 0.75, -0.4], [0, 0, -0.62], [4.2, 0.2, ad + 1.0]);
  b.add(M.snowRoof, G.box, [ax + 0.15 + 0.2, 0.3 + ah + 0.98, -0.4], [0, 0, -0.62], [4.1, 0.24, ad + 1.1]);
  // annex window + door
  place(b, M.windowWarm, G.box, { x: ax + aw / 2 + 0.02, y: 0, z: -0.4 }, Math.PI / 2, 0, 1.9, 0.03, 1.3, 1.3, 0.06);
  // second chimney
  b.add(M.brick, G.box, [-3.2, h.wallTop + 2.4, -1.4], [0, 0, 0], [0.8, 2.6, 0.8]);
  b.add(M.snowRoof, G.box, [-3.2, h.wallTop + 3.8, -1.4], [0, 0, 0], [0.92, 0.24, 0.92]);
  h.smoke.push(new THREE.Vector3(-3.2, h.wallTop + 4.0, -1.4));
  // glowing star above the gable peak
  const extra = b.build();
  h.group.add(extra);

  const starMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.3, 0.9), toneMapped: false });
  const star = new THREE.Mesh(makeStarShape(0.62, 0.26), starMat);
  star.position.set(0, h.wallTop + o.roofH + 1.15, 0.2);
  star.castShadow = false;
  h.group.add(star);
  h.star = star;

  // big decorative gift crates & barrels in front-left
  const props = new MeshBuilder();
  const crate = (x, y, z, s, rot, mat) => {
    props.add(mat, G.box, [x, y + s / 2, z], [0, rot, 0], [s, s, s]);
    props.add(M.toyGold, G.box, [x, y + s / 2, z], [0, rot, 0], [s * 1.02, s * 0.14, s * 1.02]);
    props.add(M.toyGold, G.box, [x, y + s / 2, z], [0, rot, 0], [s * 0.14, s * 1.02, s * 1.02]);
  };
  crate(-7.6, 0, 5.2, 1.3, 0.3, M.toyRed);
  crate(-6.1, 0, 5.9, 0.95, -0.4, M.toyGreen);
  crate(-7.3, 1.3, 5.2, 0.8, 0.7, M.toyBlue);
  crate(7.2, 0, 5.0, 1.1, -0.2, M.toyBlue);
  crate(8.3, 0, 5.6, 0.8, 0.5, M.toyRed);
  // sleigh parked at the right
  const sx = 9.8, sz = 5.4;
  props.add(M.toyRed, G.box, [sx, 0.85, sz], [0, -0.5, 0], [1.1, 0.7, 2.2]);
  props.add(M.toyRed, G.box, [sx - 0.35, 1.2, sz - 0.6], [0, -0.5, 0], [0.9, 0.55, 0.9]);
  props.add(M.toyGold, G.box, [sx, 0.42, sz], [0, -0.5, 0], [1.25, 0.1, 2.35]);
  for (const off of [-0.62, 0.62]) {
    props.add(M.iron, G.box, [sx + Math.sin(-0.5) * off * -1 + Math.cos(-0.5) * 0, 0.22, sz + Math.cos(-0.5) * off], [0, -0.5, 0], [0.1, 0.12, 2.5]);
    for (let k = 0; k < 2; k++) props.add(M.iron, G.box, [sx + Math.cos(-0.5) * (k ? 0.6 : -0.6) * 0 + Math.sin(-0.5) * off, 0.36, sz + Math.cos(-0.5) * off + (k ? 0.55 : -0.55)], [0, -0.5, 0], [0.08, 0.36, 0.08]);
  }
  const propsGroup = props.build({ castShadow: true, receiveShadow: true });
  h.group.add(propsGroup);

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
    sign: { text: 'GIFT SHOP', sub: '圣 诞 礼 品 店', w: 4.6, h: 1.15, y: 4.42, x: 0.9 },
  };
  const h = buildHouse(M, o);
  const b = new MeshBuilder();
  // big bright bay display window on ground floor right side
  const wx = 1.15, wy = 2.25, ww = 3.7, wh = 1.95, zf = d / 2 + 0.02;
  place(b, M.windowBright, G.box, { x: 0, y: 0, z: zf }, 0, wx, wy, 0.04, ww, wh, 0.06);
  // mullions grid
  for (const dx of [-ww / 2, -ww / 6, ww / 6, ww / 2]) place(b, M.woodDark, G.box, { x: 0, y: 0, z: zf }, 0, wx + dx, wy, 0.09, 0.1, wh + 0.2, 0.12);
  for (const dy of [-wh / 2, 0, wh / 2]) place(b, M.woodDark, G.box, { x: 0, y: 0, z: zf }, 0, wx, wy + dy, 0.09, ww + 0.2, 0.11, 0.12);
  place(b, M.woodDark, G.box, { x: 0, y: 0, z: zf }, 0, wx, wy - wh / 2 - 0.25, 0.22, ww + 0.5, 0.2, 0.55);
  place(b, M.snowRoof, G.box, { x: 0, y: 0, z: zf }, 0, wx, wy - wh / 2 - 0.1, 0.26, ww + 0.4, 0.1, 0.4);
  // silhouettes inside window: little gift boxes & a tree
  place(b, M.redFabric, G.box, { x: 0, y: 0, z: zf }, 0, wx - 0.9, wy - wh / 2 + 0.32, 0.13, 0.5, 0.5, 0.12);
  place(b, M.greenFabric, G.box, { x: 0, y: 0, z: zf }, 0, wx + 0.1, wy - wh / 2 + 0.26, 0.13, 0.38, 0.38, 0.12);
  place(b, M.toyBlue, G.box, { x: 0, y: 0, z: zf }, 0, wx + 1.05, wy - wh / 2 + 0.36, 0.13, 0.62, 0.62, 0.12);
  // striped awning above the display window
  for (let i = 0; i < 8; i++) {
    place(b, i % 2 ? M.creamFabric : M.redFabric, G.box, { x: 0, y: 0, z: zf }, 0, wx - ww / 2 + 0.25 + i * ((ww - 0.1) / 7.4), wy + wh / 2 + 0.62, 0.72, 0.52, 0.1, 1.5, 0.42, 0, 0);
  }
  place(b, M.snowRoof, G.box, { x: 0, y: 0, z: zf }, 0, wx, wy + wh / 2 + 1.0, 0.56, ww + 0.5, 0.16, 1.1, 0.42, 0, 0);
  // canopy over the door
  place(b, M.roofGreen, G.box, { x: 0, y: 0, z: zf }, 0, -2.85, 3.35, 0.6, 2.4, 0.14, 1.4, 0.3, 0, 0);
  place(b, M.snowRoof, G.box, { x: 0, y: 0, z: zf }, 0, -2.85, 3.52, 0.62, 2.36, 0.2, 1.36, 0.3, 0, 0);
  // striped candy-cane posts flanking the door
  for (const sx of [-1.05, 1.05]) {
    const px = -2.85 + sx;
    place(b, M.candy, G.cyl, { x: 0, y: 0, z: zf }, 0, px, 1.35, 1.15, 0.095, 2.7, 0.095);
    place(b, M.candy, G.torus, { x: 0, y: 0, z: zf }, 0, px + 0.19, 2.7, 1.15, 0.19, 0.19, 0.19, 0, 0, 0);
  }
  // potted little trees outside
  for (const [px, pz, s] of [[4.4, 1.5, 1], [-4.2, 1.4, 0.85]]) {
    place(b, M.roofBurgundy, G.cyl, { x: 0, y: 0, z: 0 }, 0, px, 0.35, d / 2 + pz, 0.34, 0.7, 0.34);
    for (let k = 0; k < 3; k++) place(b, M.pine2, G.cone, { x: 0, y: 0, z: 0 }, 0, px, 0.95 + k * 0.55 * s, d / 2 + pz, (0.78 - k * 0.18) * s, 1.05 * s, (0.78 - k * 0.18) * s);
    place(b, M.snowRoof, G.cone, { x: 0, y: 0, z: 0 }, 0, px, 0.95 + 2 * 0.55 * s + 0.28 * s, d / 2 + pz, 0.3 * s, 0.42 * s, 0.3 * s);
  }
  // outdoor gift stack beside the window
  const giftStack = (x, y, z, s, mat, rib, rot) => {
    place(b, mat, G.box, { x: 0, y: 0, z: zf }, 0, x, y + s / 2, d / 2 + z, s, s, s, 0, rot, 0);
    place(b, rib, G.box, { x: 0, y: 0, z: zf }, 0, x, y + s / 2, d / 2 + z, s * 1.03, s * 0.16, s * 1.03, 0, rot, 0);
    place(b, rib, G.box, { x: 0, y: 0, z: zf }, 0, x, y + s / 2, d / 2 + z, s * 0.16, s * 1.03, s * 1.03, 0, rot, 0);
  };
  giftStack(3.55, 0, 1.1, 0.95, M.toyRed, M.toyGold, 0.2);
  giftStack(3.35, 0.95, 1.1, 0.62, M.toyGreen, M.toyCream, -0.3);
  giftStack(2.55, 0, 1.35, 0.68, M.toyBlue, M.toyGold, 0.5);
  // roof-top reindeer antler arch? keep clean: gold star on ridge
  h.group.add(b.build());

  const starMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 2.2, 0.85), toneMapped: false });
  const star = new THREE.Mesh(makeStarShape(0.5, 0.21), starMat);
  star.position.set(0, h.wallTop + o.roofH + 1.0, 0.1);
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
  };
  const h = buildHouse(M, o);
  const b = new MeshBuilder();
  // stone chimney on the right side, bigger
  const cx = 3.6, cz = -1.2;
  b.add(M.stone, G.box, [cx, 3.4, cz], [0, 0, 0], [1.5, 5.2, 1.5]);
  b.add(M.brick, G.box, [cx, 5.9, cz], [0, 0, 0], [1.1, 1.4, 1.1]);
  b.add(M.snowRoof, G.box, [cx, 6.72, cz], [0, 0, 0], [1.3, 0.25, 1.3]);
  h.smoke.push(new THREE.Vector3(cx, 6.95, cz));
  // firewood stack against the back-left wall
  for (let i = 0; i < 10; i++) {
    const row = Math.floor(i / 5), col = i % 5;
    b.add(M.trunk, G.cyl, [-3.9 + col * 0.36 + (row ? 0.18 : 0), 0.2 + row * 0.32, -4.35], [Math.PI / 2, 0, 0], [0.16, 1.0, 0.16]);
  }
  b.add(M.snowRoof, G.box, [-3.15, 0.86, -4.35], [0, 0, 0], [2.1, 0.16, 1.05]);
  // snow roof on porch is added in addDoor; add lantern string hook? keep simple
  h.group.add(b.build());
  // warm porch glow sprite
  h.colliderR = Math.max(h.colliderR, 6.2);
  return h;
}

export { G as UNIT_GEO, place as placeLocal, makeStarShape };