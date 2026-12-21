// ============================================================
// TreeSystem — the 17m hero Christmas tree at the plaza centre.
//  • 7 tiered skirts of real fir boughs (CC0 twig atlas cards, see
//    FirBuilder.js) with snow blankets, snow clumps & hanging icicles
//  • 420 instanced fairy lights driven on the GPU-friendly CPU loop
//  • 6 colour palettes × 5 animated light modes
//  • click-to-decorate instanced baubles (30 slots)
//  • "ignite" sequence: light wave rises from the roots to the star
// ============================================================
import * as THREE from 'three';
import { TAU, clamp, smoothstep, mulberry32 } from '../core/Utils.js?v=mxxgmrqc';
import { makeStarShape } from './BuildingFactory.js?v=mxxgmrqc';
import { MeshBuilder } from './MeshBuilder.js?v=mxxgmrqc';
import { makeBoughVariant, makeSpireSink } from './FirBuilder.js?v=mxxgmrqc';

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

// Outer hull of a drooping bough skirt (bough tips hang below each tier's base,
// so the silhouette is described by three anchor points per tier instead of a
// plain cone). Decoration placement (bulbs, garland, baubles, wish cards) reads
// treeRadiusAt(y) so everything keeps hugging the real branches.
const HULLS = TIERS.map((t) => ({
  pts: [
    [1.02 * t.r, t.baseY - 0.228 * t.r],
    [0.42 * t.r, t.baseY + 0.33 * t.h],
    [0.16 * t.r, t.baseY + 0.80 * t.h],
    [0.05 * t.r, t.baseY + 0.92 * t.h],
  ],
}));

export function treeRadiusAt(y) {
  let m = 0;
  for (const h of HULLS) {
    const p = h.pts;
    if (y < p[0][1] || y > p[3][1]) continue;
    let r;
    if (y <= p[1][1]) {
      const u = (y - p[0][1]) / (p[1][1] - p[0][1]);
      r = p[0][0] + (p[1][0] - p[0][0]) * u;
    } else if (y <= p[2][1]) {
      const u = (y - p[1][1]) / (p[2][1] - p[1][1]);
      r = p[1][0] + (p[2][0] - p[1][0]) * u;
    } else {
      const u = (y - p[2][1]) / (p[3][1] - p[2][1]);
      r = p[2][0] + (p[3][0] - p[2][0]) * u;
    }
    if (r > m) m = r;
  }
  return m;
}

export const PALETTES = {
  warm: { label: '暖金', colors: [0xffc06a, 0xffd896, 0xffab52, 0xffe9c0], glow: 0xffbe6e },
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
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.95, 13.8, 14);
    const trunk = new THREE.Mesh(trunkGeo, M.trunk);
    trunk.position.y = 6.9;
    trunk.castShadow = true; trunk.receiveShadow = true;
    this.group.add(trunk);

    // ---------- foliage: 7 drooping tier skirts of real fir boughs ----------
    // Each tier is dressed with 5 rings of instanced bough rigs (3 variants) that
    // reach the hull in treeRadiusAt() and hang down over the tier below.
    const boughVars = [0, 1, 2].map((k) => makeBoughVariant(k, 1.9));
    const buckets = [[], [], []];
    const samples = []; // bough samples for snow clumps & icicles
    const brnd = mulberry32(4242);
    {
      const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion();
      const AX_Y = new THREE.Vector3(0, 1, 0), AX_Z = new THREE.Vector3(0, 0, 1);
      const p = new THREE.Vector3(), sc = new THREE.Vector3(), m = new THREE.Matrix4();
      const ROWS = [0.03, 0.20, 0.38, 0.56, 0.74];
      const BULGE = [1.08, 1.06, 1.04, 1.02, 1.0];
      for (let k = 0; k < TIERS.length; k++) {
        const t = TIERS[k];
        for (let ri = 0; ri < ROWS.length; ri++) {
          const u = ROWS[ri];
          const rowY = t.baseY + t.h * u;
          const envR = t.r * (1 - u);
          const pitch0 = -(0.11 + 0.30 * u);
          const L0 = (envR * BULGE[ri]) / Math.cos(pitch0);
          const r0 = 0.12 + 0.05 * envR;
          const spacing = ri === 0 ? 0.62 : 0.55;
          const n = Math.max(5, Math.round((TAU * (r0 + L0 * 0.5)) / spacing));
          const off = brnd() * TAU;
          for (let i = 0; i < n; i++) {
            const a = off + (i / n) * TAU + (brnd() - 0.5) * 0.10;
            const kind = (i * 7 + ri * 3 + k) % 3;
            const L = L0 * (0.90 + brnd() * 0.20);
            const pt = pitch0 + (brnd() - 0.5) * 0.08;
            qa.setFromAxisAngle(AX_Y, -a);
            qb.setFromAxisAngle(AX_Y, (brnd() - 0.5) * 0.22);
            qc.setFromAxisAngle(AX_Z, pt);
            qa.multiply(qb).multiply(qc);
            p.set(Math.cos(a) * r0, rowY + (brnd() - 0.5) * 0.12, Math.sin(a) * r0);
            sc.set(L, L * (0.86 + brnd() * 0.26), L * (0.88 + brnd() * 0.24));
            m.compose(p, qa, sc);
            buckets[kind].push(m.clone());
            if ((i + ri * 2 + k) % 5 === 0) samples.push({ m: m.clone(), q: qa.clone(), L, outer: ri === 0 });
          }
        }
      }
    }
    for (let kind = 0; kind < 3; kind++) {
      const list = buckets[kind];
      const v = boughVars[kind];
      const fGeo = v.f.geo(0.28);
      const fm = new THREE.InstancedMesh(fGeo, M.firBough, list.length);
      list.forEach((mat, i) => fm.setMatrixAt(i, mat));
      fm.instanceMatrix.needsUpdate = true;
      fm.castShadow = true; fm.receiveShadow = true; fm.frustumCulled = false;
      fm.customDepthMaterial = M.firDepth;
      this.group.add(fm);

      const sGeo = v.s.geo();
      const sm = new THREE.InstancedMesh(sGeo, M.snowBough, list.length);
      list.forEach((mat, i) => sm.setMatrixAt(i, mat));
      sm.instanceMatrix.needsUpdate = true;
      sm.castShadow = false; sm.receiveShadow = true; sm.frustumCulled = false;
      this.group.add(sm);
    }

    // dark inner cores so gaps between boughs show shadowed needles, never sky
    {
      const mb = new MeshBuilder();
      for (let k = 0; k < TIERS.length; k++) {
        const t = TIERS[k];
        mb.add(M.firCore, G.cone, [0, t.baseY + t.h * 0.46, 0], [0, k * 0.6, 0], [t.r * 0.58, t.h * 0.94, t.r * 0.58]);
      }
      this.group.add(mb.build({ castShadow: false, receiveShadow: true, name: 'TreeCore' }));
    }

    // upright needle leader just below the star
    {
      const spire = new THREE.Mesh(makeSpireSink(1.5, 0.44, 5).geo(0.25), M.firBough);
      spire.position.y = 15.15;
      spire.castShadow = true; spire.receiveShadow = true;
      spire.customDepthMaterial = M.firDepth;
      this.group.add(spire);
    }

    // ---------- snow clumps on the boughs & icicles under the outer tips (instanced) ----------
    this.treeDetailMeshes = [];
    {
      const dm = new THREE.Object3D();
      const clumps = [];
      for (const s of samples) {
        const fx = 0.42 + brnd() * 0.42;
        const sp = boughVars[0].spine; // spines differ only slightly; sample near the average
        const lp = new THREE.Vector3(fx, sp(fx) + 0.055 + (brnd() - 0.5) * 0.025, (brnd() - 0.5) * 0.10).applyMatrix4(s.m);
        const sx = s.L * (0.034 + brnd() * 0.024);
        clumps.push({ p: lp, q: s.q.clone(), sx, sy: s.L * (0.009 + brnd() * 0.006), sz: sx * (0.55 + brnd() * 0.4), ry: brnd() * TAU });
        if (clumps.length > 260) break;
      }
      const cm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), M.snowRoof, clumps.length);
      clumps.forEach((c, i) => {
        dm.position.copy(c.p);
        dm.quaternion.copy(c.q);
        dm.rotateX((c.ry - Math.PI) * 0.35);
        dm.scale.set(c.sx, c.sy, c.sz);
        dm.updateMatrix();
        cm.setMatrixAt(i, dm.matrix);
      });
      cm.instanceMatrix.needsUpdate = true;
      cm.castShadow = false; cm.receiveShadow = true;
      this.group.add(cm);
      this.treeDetailMeshes.push({ mesh: cm, base: clumps.length });

      // icicles hanging from the outer-row bough tips
      const ices = [];
      for (const s of samples) {
        if (!s.outer) continue;
        const sp = boughVars[0].spine;
        const lp = new THREE.Vector3(0.96, sp(0.96) - 0.02, (brnd() - 0.5) * 0.14).applyMatrix4(s.m);
        const ln = 0.32 + brnd() * 0.5;
        ices.push({ x: lp.x, y: lp.y - ln * 0.5, z: lp.z, ln, w: 0.045 + brnd() * 0.03 });
      }
      const im = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 5), M.snowBright, ices.length);
      ices.forEach((c, i) => {
        dm.position.set(c.x, c.y, c.z);
        dm.quaternion.identity();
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
    const garland = new THREE.Mesh(new THREE.TubeGeometry(garlandCurve, 320, 0.055, 6, false), M.gold);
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
        dmb.scale.setScalar(0.62 + rnd() * 0.42);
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
        dmb.scale.setScalar(0.68 + rnd() * 0.36);
        dmb.updateMatrix();
        berries.setMatrixAt(i, dmb.matrix);
      }
      berries.instanceMatrix.needsUpdate = true;
      berries.frustumCulled = false;
      this.group.add(berries);
    }

    // ---------- fairy lights (instanced, HDR instance colour) ----------
    this.bulbData = []; // { t, phase, colorIdx, spiral }
    const bulbGeo = new THREE.SphereGeometry(0.074, 8, 6);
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
        const sc = 0.8 + rnd() * 0.5;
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
      // soft warm ember glow when the tree is still unlit (matches the quiet-snow preview)
      const idle = 0.32 + 0.09 * Math.sin(t * 1.3 + b.phase);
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