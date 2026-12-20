// ============================================================
// TreeSystem — the 17m hero Christmas tree at the plaza centre.
//  • tiered jittered fir cones with snow dusting
//  • 420 instanced fairy lights driven on the GPU-friendly CPU loop
//  • 6 colour palettes × 5 animated light modes
//  • click-to-decorate instanced baubles (30 slots)
//  • "ignite" sequence: light wave rises from the roots to the star
// ============================================================
import * as THREE from 'three';
import { TAU, clamp, smoothstep, mulberry32 } from '../core/Utils.js';
import { makeStarShape } from './BuildingFactory.js';
import { MeshBuilder } from './MeshBuilder.js';

const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  cylLow: new THREE.CylinderGeometry(1, 1, 1, 8),
  cone: new THREE.ConeGeometry(1, 1, 10),
  sphere: new THREE.SphereGeometry(1, 14, 10),
  torus: new THREE.TorusGeometry(1, 0.24, 8, 18),
};

const TREE_HEIGHT = 17.4;
export const TIERS = [];
for (let k = 0; k < 7; k++) {
  TIERS.push({ baseY: 2.0 + k * 1.78, h: 3.3, r: 5.35 * (1 - k * 0.115) });
}
const TOP_Y = TIERS[TIERS.length - 1].baseY + TIERS[TIERS.length - 1].h; // ≈ 15.98

export function treeRadiusAt(y) {
  let m = 0;
  for (const t of TIERS) {
    if (y >= t.baseY && y <= t.baseY + t.h) {
      m = Math.max(m, t.r * (1 - (y - t.baseY) / t.h));
    }
  }
  return m;
}

export const PALETTES = {
  warm: { label: '暖金', colors: [0xffb45a, 0xffd08a, 0xff9a3c, 0xffe3b0], glow: 0xffbe6e },
  ice: { label: '冰蓝', colors: [0x6fc8ff, 0xb8e4ff, 0x4f9dff, 0xe4f5ff], glow: 0x8fd4ff },
  ruby: { label: '红宝石', colors: [0xff4d5e, 0xff8a7a, 0xd92b48, 0xffc2b8], glow: 0xff6a70 },
  emerald: { label: '祖母绿', colors: [0x3fe08f, 0x8cf5c0, 0x1fc47a, 0xd4ffe6], glow: 0x5fe0a0 },
  rose: { label: '玫瑰金', colors: [0xff7fb0, 0xffb3d1, 0xff5c96, 0xffe0ec], glow: 0xff92bc },
  aurora: { label: '极光', colors: [0x66f6ff, 0x8cffd2, 0x9a7bff, 0x4fd2ff, 0xff8ad8], glow: 0x86e6ff },
};

export const LIGHT_MODES = {
  steady: '常亮', twinkle: '闪烁', chase: '流光', aurora: '彩虹', breath: '呼吸',
};

const ORNAMENT_COLORS = [0xe8b04e, 0xc22b3c, 0x3a63c8, 0xd9739f, 0x2f9c6a, 0xdfe6f2, 0xc9743a];
const MAX_ORNAMENTS = 30;
const BULBS_PER_SPIRAL = 105;
const SPIRALS = 4;
const BULB_COUNT = BULBS_PER_SPIRAL * SPIRALS;

/** Lush fir tier: soft branch whorls, gently drooping rim, clean silhouette */
function makeTierGeo(r, h, seed) {
  const geo = new THREE.ConeGeometry(r, h, 34, 5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const rad = Math.hypot(x, z);
    if (rad < 1e-4) continue;
    const a = Math.atan2(z, x);
    const v = clamp((y + h / 2) / h, 0, 1); // 0 at rim, 1 at tip
    const lobes = 1 + 0.045 * Math.sin(a * 5 + seed) + 0.03 * Math.sin(a * 9 + seed * 1.9) + 0.018 * Math.sin(a * 15 + seed * 2.7);
    const k = lobes * (1 + (1 - v) * 0.04);
    // branch tips dip a little below the rim (soft, periodic — no ragged tears)
    const droop = Math.pow(1 - v, 2.4) * (0.11 + 0.06 * Math.sin(a * 6 + seed * 1.3));
    pos.setXYZ(i, x * k, y - droop * h * 0.42, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

function jitterCone(geo, amt, seed) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const rad = Math.hypot(x, z);
    if (rad < 1e-4) continue;
    const a = Math.atan2(z, x);
    const k = 1 + amt * (Math.sin(a * 5 + seed) * 0.55 + Math.sin(a * 9 + y * 2.1 + seed * 1.9) * 0.45);
    pos.setX(i, x * k);
    pos.setZ(i, z * k);
    pos.setY(i, y + Math.sin(a * 4 + seed * 2.0) * 0.07);
  }
  geo.computeVertexNormals();
  return geo;
}

export class TreeSystem {
  constructor(scene, M, tex, lightManager) {
    this.group = new THREE.Group();
    this.group.name = 'HeroTree';
    this.light = lightManager;
    scene.add(this.group);

    const rnd = mulberry32(2024);
    this.litTarget = 0;
    this.litAnim = 0;
    this.paletteKey = 'warm';
    this.mode = 'steady';
    this.palette = PALETTES.warm;
    this.ornamentCount = 0;
    this.ornamentAnims = [];
    this.onOrnament = null;

    // ---------- trunk ----------
    const trunkGeo = new THREE.CylinderGeometry(0.62, 0.95, 3.2, 12);
    const trunk = new THREE.Mesh(trunkGeo, M.trunk);
    trunk.position.y = 1.4;
    trunk.castShadow = true; trunk.receiveShadow = true;
    this.group.add(trunk);

    // ---------- foliage tiers ----------
    for (let k = 0; k < TIERS.length; k++) {
      const t = TIERS[k];
      const geo = makeTierGeo(t.r, t.h, k * 2.7 + 1.3);
      const mat = k % 2 === 0 ? M.pine1 : M.pine2;
      const cone = new THREE.Mesh(geo, mat);
      cone.position.y = t.baseY + t.h / 2;
      cone.rotation.y = k * 0.7;
      cone.castShadow = true; cone.receiveShadow = true;
      this.group.add(cone);

      // snow dusting on the upper shoulder of each tier (thin, lobed cap)
      const capH = t.h * 0.3;
      const capGeo = jitterCone(new THREE.ConeGeometry(t.r * 1.012, capH, 34, 2, true), 0.06, k * 2.7 + 1.3);
      const cap = new THREE.Mesh(capGeo, M.snowRoof);
      cap.position.y = t.baseY + t.h * 0.68 + capH * 0.3;
      cap.rotation.y = k * 0.7;
      cap.castShadow = false; cap.receiveShadow = true;
      this.group.add(cap);
    }

    // ---------- snow clumps & icicles clinging to the branches (instanced) ----------
    this.treeDetailMeshes = [];
    {
      const clumpGeo = new THREE.IcosahedronGeometry(1, 1);
      const clumps = [];
      for (let k = 0; k < TIERS.length; k++) {
        const t = TIERS[k];
        for (let i = 0; i < 9; i++) {
          const a = rnd() * TAU;
          const u = 0.25 + rnd() * 0.55;          // height fraction on the tier
          const y = t.baseY + t.h * u;
          const rr = t.r * (1 - u) - 0.04;
          const sc = 0.22 + rnd() * 0.28;
          clumps.push({ a, x: Math.cos(a) * rr, y, z: Math.sin(a) * rr, sx: sc * (1 + rnd() * 0.35), sy: sc * 0.34, sz: sc, ry: rnd() * TAU });
        }
      }
      const cm = new THREE.InstancedMesh(clumpGeo, M.snowRoof, clumps.length);
      const dm = new THREE.Object3D();
      clumps.forEach((c, i) => {
        dm.position.set(c.x, c.y + 0.05, c.z);
        dm.rotation.set(0, c.ry, 0);
        dm.scale.set(c.sx, c.sy, c.sz);
        dm.updateMatrix();
        cm.setMatrixAt(i, dm.matrix);
      });
      cm.instanceMatrix.needsUpdate = true;
      cm.receiveShadow = true;
      this.group.add(cm);
      this.treeDetailMeshes.push({ mesh: cm, base: clumps.length });

      // icicles under each tier's rim
      const iceGeo = new THREE.ConeGeometry(1, 1, 5);
      const ices = [];
      for (let k = 0; k < TIERS.length; k++) {
        const t = TIERS[k];
        const n = 16;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + k * 0.4 + rnd() * 0.2;
          const y = t.baseY - 0.06;
          const rr = t.r * 0.99;
          const ln = 0.3 + rnd() * 0.55;
          ices.push({ x: Math.cos(a) * rr, y: y - ln * 0.5, z: Math.sin(a) * rr, ln, w: 0.045 + rnd() * 0.03 });
        }
      }
      const im = new THREE.InstancedMesh(iceGeo, M.snowBright, ices.length);
      ices.forEach((c, i) => {
        dm.position.set(c.x, c.y, c.z);
        dm.rotation.set(Math.PI, 0, 0);
        dm.scale.set(c.w, c.ln, c.w);
        dm.updateMatrix();
        im.setMatrixAt(i, dm.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      this.group.add(im);
      this.treeDetailMeshes.push({ mesh: im, base: ices.length });
    }

    // ---------- golden spiral garland ----------
    const garlandPts = [];
    const turns = 3.2;
    for (let i = 0; i <= 260; i++) {
      const u = i / 260;
      const y = 2.55 + u * 12.9;
      const a = u * turns * TAU;
      const r = treeRadiusAt(y) + 0.16;
      garlandPts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
    const garlandCurve = new THREE.CatmullRomCurve3(garlandPts);
    const garland = new THREE.Mesh(new THREE.TubeGeometry(garlandCurve, 320, 0.085, 6, false), M.gold);
    garland.castShadow = false;
    this.group.add(garland);

    // golden beads threaded along the garland (instanced emissive spheres)
    {
      const BEADS = 190;
      const beadGeo = new THREE.SphereGeometry(0.085, 8, 6);
      const beads = new THREE.InstancedMesh(beadGeo, M.goldGlow, BEADS);
      const dmb = new THREE.Object3D();
      for (let i = 0; i < BEADS; i++) {
        const u = (i + 0.5) / BEADS;
        const p = garlandCurve.getPointAt(u);
        dmb.position.copy(p);
        dmb.scale.setScalar(0.8 + rnd() * 0.6);
        dmb.updateMatrix();
        beads.setMatrixAt(i, dmb.matrix);
      }
      beads.instanceMatrix.needsUpdate = true;
      beads.frustumCulled = false;
      this.group.add(beads);
      // a handful of deep-red berry clusters along the garland
      const BERRIES = 60;
      const berryGeo = new THREE.SphereGeometry(0.09, 8, 6);
      const berryMat = new THREE.MeshStandardMaterial({ color: 0xb3242f, roughness: 0.35, metalness: 0.1, emissive: 0x3a0708, emissiveIntensity: 0.5 });
      const berries = new THREE.InstancedMesh(berryGeo, berryMat, BERRIES);
      for (let i = 0; i < BERRIES; i++) {
        const u = (i + 0.5) / BERRIES;
        const p = garlandCurve.getPointAt(u);
        const ang = u * 47.0;
        dmb.position.set(p.x + Math.cos(ang) * 0.12, p.y - 0.09, p.z + Math.sin(ang) * 0.12);
        dmb.scale.setScalar(0.85 + rnd() * 0.5);
        dmb.updateMatrix();
        berries.setMatrixAt(i, dmb.matrix);
      }
      berries.instanceMatrix.needsUpdate = true;
      berries.frustumCulled = false;
      this.group.add(berries);
    }

    // ---------- fairy lights (instanced, HDR instance colour) ----------
    this.bulbData = []; // { t, phase, colorIdx, spiral }
    const bulbGeo = new THREE.SphereGeometry(0.115, 8, 6);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, BULB_COUNT);
    this.bulbs.frustumCulled = false;
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let s = 0; s < SPIRALS; s++) {
      const turnDir = s % 2 === 0 ? 1 : -1;
      for (let j = 0; j < BULBS_PER_SPIRAL; j++) {
        const u = j / (BULBS_PER_SPIRAL - 1);
        const y = 2.5 + u * 13.1 + (rnd() - 0.5) * 0.25;
        const a = s * (TAU / SPIRALS) + turnDir * u * 3.1 * TAU;
        const r = treeRadiusAt(clamp(y, 2.1, TOP_Y)) + 0.2 + (rnd() - 0.5) * 0.12;
        dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        const sc = 0.75 + rnd() * 0.55;
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        this.bulbs.setMatrixAt(idx, dummy.matrix);
        this.bulbData.push({ t: u, phase: rnd() * TAU, colorIdx: Math.floor(rnd() * 4), swirl: rnd() });
        const c = new THREE.Color(0, 0, 0);
        this.bulbs.setColorAt(idx, c);
        idx++;
      }
    }
    this.bulbs.instanceMatrix.needsUpdate = true;
    this.bulbs.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.bulbs);

    // palette linear RGB cache
    this.paletteRGB = {};
    for (const key of Object.keys(PALETTES)) {
      this.paletteRGB[key] = PALETTES[key].colors.map((h) => {
        const c = new THREE.Color(h);
        return [c.r, c.g, c.b];
      });
    }

    // ---------- star topper ----------
    const starGeo = makeStarShape(1.15, 0.46);
    this.starMat = new THREE.MeshStandardMaterial({
      color: 0x8a6a2a, emissive: 0xffcf6e, emissiveIntensity: 0.35,
      roughness: 0.28, metalness: 0.85,
    });
    this.star = new THREE.Mesh(starGeo, this.starMat);
    this.star.position.y = TOP_Y + 1.05;
    this.star.castShadow = false;
    this.group.add(this.star);

    const glowMat = new THREE.SpriteMaterial({
      map: tex.glow, color: 0xffd58a, transparent: true, opacity: 0.0,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, toneMapped: false,
    });
    this.starGlow = new THREE.Sprite(glowMat);
    this.starGlow.position.y = TOP_Y + 1.05;
    this.starGlow.scale.setScalar(3.0);
    this.group.add(this.starGlow);

    // a few emissive sparkle points hugging the foliage
    // ---------- ornaments (instanced) ----------
    const ornGeo = new THREE.SphereGeometry(0.3, 16, 12);
    const ornMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.16, metalness: 0.85, emissive: 0x151515, emissiveIntensity: 0.6,
    });
    this.ornaments = new THREE.InstancedMesh(ornGeo, ornMat, MAX_ORNAMENTS);
    this.ornaments.castShadow = true;
    this.ornaments.frustumCulled = false;
    dummy.position.set(0, -50, 0); dummy.scale.setScalar(0.0001); dummy.updateMatrix();
    for (let i = 0; i < MAX_ORNAMENTS; i++) {
      this.ornaments.setMatrixAt(i, dummy.matrix);
      this.ornaments.setColorAt(i, new THREE.Color(1, 1, 1));
    }
    this.ornaments.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.ornaments);
    this.ornSlots = [];
    this._dummy = new THREE.Object3D();

    // ---------- stone planter ring, snow mounds, lanterns & gifts at the base ----------
    {
      const mb = new MeshBuilder();
      const dm = new THREE.Object3D();
      // snow mounds built from the planter
      mb.add(M.snow, G.cyl, [0, 0.2, 0], [0, 0, 0], [5.35, 0.42, 5.35]);
      mb.add(M.snowBright, G.cyl, [0, 0.46, 0], [0, 0, 0], [4.45, 0.34, 4.45]);
      mb.add(M.snow, G.sphere, [0, 0.62, 0], [0, 0, 0], [3.7, 0.36, 3.7]);
      // ring of dressed stone blocks with snow caps
      const N = 16;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * TAU + 0.11;
        const rr = 5.72;
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        mb.add(M.stone, G.box, [x, 0.24, z], [0, Math.PI / 2 - a, 0], [1.86, 0.48, 0.46]);
        mb.add(M.stoneLight, G.box, [x, 0.5, z], [0, Math.PI / 2 - a, 0], [1.94, 0.08, 0.54]);
        mb.add(M.snowRoof, G.box, [x * 1.005, 0.6, z * 1.005], [0, Math.PI / 2 - a, 0], [1.9, 0.12, 0.5]);
      }
      // small lanterns set on the kerb every 36°
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + 0.3;
        const rr = 5.72;
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        mb.add(M.iron, G.cylLow, [x, 0.86, z], [0, 0, 0], [0.1, 0.5, 0.1]);
        mb.add(M.lampGlass, G.box, [x, 1.22, z], [0, Math.PI / 4 - a, 0], [0.22, 0.28, 0.22]);
        mb.add(M.iron, G.cone, [x, 1.42, z], [0, Math.PI / 4 - a, 0], [0.22, 0.16, 0.22]);
        mb.add(M.snowRoof, G.sphere, [x, 1.5, z], [0, 0, 0], [0.13, 0.06, 0.13]);
      }
      // ribbon-wrapped presents nestled into the snow
      const gifts = [
        [0.4, 6.35, 1.0, M.toyRed, M.toyGold, 0.3],
        [-0.75, 6.2, 0.72, M.toyGreen, M.toyRed, -0.5],
        [1.25, 6.0, 0.6, M.toyBlue, M.toyGold, 0.8],
        [-1.35, 6.05, 0.52, M.toyCream, M.toyRed, 0.1],
        [2.2, 6.45, 0.8, M.toyGold, M.toyGreen, -0.3],
        [3.4, 6.2, 0.66, M.toyRed, M.toyCream, 0.6],
      ];
      for (const [ga, gr, s, wrap, rib, rot] of gifts) {
        const x = Math.cos(ga) * gr, z = Math.sin(ga) * gr;
        mb.add(wrap, G.box, [x, 0.05 + s / 2, z], [0, rot, 0], [s, s, s]);
        mb.add(rib, G.box, [x, 0.05 + s / 2, z], [0, rot, 0], [s * 1.03, s * 0.16, s * 1.03]);
        mb.add(rib, G.box, [x, 0.05 + s / 2, z], [0, rot, 0], [s * 0.16, s * 1.03, s * 1.03]);
        // bow loops
        mb.add(rib, G.torus, [x - s * 0.14, 0.07 + s, z], [0, rot, 0.5], [s * 0.22, s * 0.22, s * 0.16]);
        mb.add(rib, G.torus, [x + s * 0.14, 0.07 + s, z], [0, rot, -0.5], [s * 0.22, s * 0.22, s * 0.16]);
      }
      const base = mb.build({ castShadow: true, receiveShadow: true, name: 'TreeBase' });
      this.group.add(base);
    }

    this._tmpColor = new THREE.Color();
    this.light.setTreeColor(this.palette.glow);
    this.light.setTreeLit(0);
    this.update(0, 0);
  }

  // ---------------- public API ----------------
  setLit(on) {
    this.litTarget = on ? 1 : 0;
    this.light.setTreeLit(this.litTarget);
  }
  get isLit() { return this.litTarget >= 0.999; }

  setPalette(key) {
    if (!PALETTES[key]) return;
    this.paletteKey = key;
    this.palette = PALETTES[key];
    this.light.setTreeColor(this.palette.glow);
  }

  setMode(mode) {
    if (LIGHT_MODES[mode]) this.mode = mode;
  }

  /** Add one ornament, returns { index, position, color } or null when full */
  addOrnament() {
    if (this.ornamentCount >= MAX_ORNAMENTS) return null;
    const i = this.ornamentCount++;
    const rnd = mulberry32(900 + i * 37);
    const y = 3.1 + (i / MAX_ORNAMENTS) * 10.8 + rnd() * 0.6;
    const a = i * 2.39996 + rnd() * 0.5; // golden angle scatter
    const r = treeRadiusAt(Math.min(y, TOP_Y - 0.3)) + 0.24;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const colorHex = ORNAMENT_COLORS[i % ORNAMENT_COLORS.length];
    const color = new THREE.Color(colorHex);
    this.ornSlots[i] = { x, y, z, color, appear: 0 };
    this.ornamentAnims.push(i);
    this.ornaments.setColorAt(i, color);
    this.ornaments.instanceColor.needsUpdate = true;
    return { index: i, position: new THREE.Vector3(x, y, z), color: colorHex };
  }

  /** Quality scaling: thin the snow clumps & icicles on low-end devices */
  applyQuality(key) {
    const low = key === 'low';
    for (const d of this.treeDetailMeshes || []) {
      d.mesh.count = low ? Math.floor(d.base * 0.5) : d.base;
    }
  }

  // ---------------- per-frame ----------------
  update(dt, t) {
    // lit progress
    const speed = this.litTarget > this.litAnim ? dt / 3.4 : -dt / 2.2;
    this.litAnim = clamp(this.litAnim + speed, 0, 1);
    const prog = this.litAnim;
    // eased progress for wave
    // wave front starts below the roots (-0.2) and sweeps past the top (1.05)
    const waveFront = prog * 1.25 - 0.2;
    const fully = prog >= 0.999 ? 1 : 0;

    const pal = this.paletteRGB[this.paletteKey];
    const palLen = pal.length;
    const cols = this.bulbs.instanceColor.array;
    const mode = this.mode;
    const HDR = 2.2;

    for (let i = 0; i < BULB_COUNT; i++) {
      const b = this.bulbData[i];
      const wp = clamp((waveFront - b.t) / 0.16, 0, 1);
      const on = Math.max(wp * wp * (3 - 2 * wp) * (1 - fully) + fully, 0);
      // idle ember glow when the tree is dark
      const idle = 0.10 + 0.05 * Math.sin(t * 1.3 + b.phase);
      let r = 0, g = 0, bl = 0;
      if (on < 0.999) {
        const ic = pal[b.colorIdx % palLen];
        r += ic[0] * idle * 0.6; g += ic[1] * idle * 0.5; bl += ic[2] * idle * 0.4;
      }
      if (on > 0.001) {
        let m = 0.95;
        let c = pal[b.colorIdx % palLen];
        switch (mode) {
          case 'twinkle': {
            const s = 0.5 + 0.5 * Math.sin(t * 3.4 + b.phase + Math.sin(t * 0.6 + b.swirl * 6.28) * 1.4);
            m = 0.28 + 0.78 * Math.pow(s, 1.5);
            break;
          }
          case 'chase': {
            const s = 0.5 + 0.5 * Math.sin(b.t * 34.0 - t * 4.6);
            m = 0.16 + 1.05 * Math.pow(s, 5.0);
            break;
          }
          case 'aurora': {
            const off = (t * 0.55 + b.t * 1.9) * palLen;
            const i0 = Math.floor(off) % palLen, i1 = (i0 + 1) % palLen;
            const f = off - Math.floor(off);
            const c0 = pal[i0], c1 = pal[i1];
            c = [c0[0] + (c1[0] - c0[0]) * f, c0[1] + (c1[1] - c0[1]) * f, c0[2] + (c1[2] - c0[2]) * f];
            m = 0.8 + 0.3 * Math.sin(t * 2.0 + b.t * 24);
            break;
          }
          case 'breath': {
            const s = 0.5 + 0.5 * Math.sin(t * 0.85 - b.t * 1.3);
            m = 0.3 + 0.85 * s;
            break;
          }
          default: m = 0.95 + 0.05 * Math.sin(t * 9 + b.phase);
        }
        // the ignition wave crest glows hot white-gold
        const crest = on > 0.02 && on < 0.98 ? 1.4 : 1.0;
        const k = on * m * HDR * crest;
        r += c[0] * k; g += c[1] * k; bl += c[2] * k;
      }
      cols[i * 3] = r; cols[i * 3 + 1] = g; cols[i * 3 + 2] = bl;
    }
    this.bulbs.instanceColor.needsUpdate = true;

    // ---------- star ----------
    const litEase = smoothstep(0.0, 1.0, prog);
    const pulse = 0.9 + 0.1 * Math.sin(t * 2.1);
    this.starMat.emissiveIntensity = 0.3 + litEase * 3.4 * pulse;
    this.star.rotation.y = Math.sin(t * 0.35) * 0.35;
    this.star.position.y = TOP_Y + 1.05 + Math.sin(t * 0.9) * 0.06;
    this.starGlow.material.opacity = 0.05 + litEase * 0.72 * pulse;
    const gs = 2.3 + litEase * (2.6 + 0.35 * Math.sin(t * 1.7));
    this.starGlow.scale.setScalar(gs);
    this.starGlow.position.y = this.star.position.y;

    // ---------- tree light (keeps tree & snow neighbours warm) ----------
    this.light.setTreeLit(prog);

    // ---------- ornaments pop animation ----------
    if (this.ornamentAnims.length) {
      const d = this._dummy;
      const still = [];
      for (const i of this.ornamentAnims) {
        const o = this.ornSlots[i];
        o.appear = Math.min(1, o.appear + dt / 0.55);
        const p = o.appear;
        // easeOutBack
        const s = p >= 1 ? 1 : 1 + 2.4 * Math.pow(p - 1, 3) + 1.4 * Math.pow(p - 1, 2);
        d.position.set(o.x, o.y, o.z);
        d.scale.setScalar(Math.max(0.0001, s));
        d.rotation.set(0, t * 0.25 + i, 0);
        d.updateMatrix();
        this.ornaments.setMatrixAt(i, d.matrix);
        if (p < 1) still.push(i);
      }
      this.ornaments.instanceMatrix.needsUpdate = true;
      this.ornamentAnims = still;
    }
  }
}