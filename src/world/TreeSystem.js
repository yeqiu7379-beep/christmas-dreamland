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
      const geo = jitterCone(new THREE.ConeGeometry(t.r, t.h, 18, 3), 0.075, k * 2.7 + 1.3);
      const mat = k % 2 === 0 ? M.pine1 : M.pine2;
      const cone = new THREE.Mesh(geo, mat);
      cone.position.y = t.baseY + t.h / 2;
      cone.rotation.y = k * 0.7;
      cone.castShadow = true; cone.receiveShadow = true;
      this.group.add(cone);

      // snow dusting on the upper shoulder of each tier
      const capH = t.h * 0.42;
      const capGeo = jitterCone(new THREE.ConeGeometry(t.r * 1.035, capH, 18, 2), 0.06, k * 2.7 + 1.3);
      const cap = new THREE.Mesh(capGeo, M.snowRoof);
      cap.position.y = t.baseY + t.h * 0.58 + capH * 0.36;
      cap.rotation.y = k * 0.7;
      cap.castShadow = false; cap.receiveShadow = true;
      this.group.add(cap);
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

    // ---------- subtle snow drift at the base ----------
    const base = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.8, 0.55, 26), M.snow);
    base.position.y = 0.12;
    base.receiveShadow = true;
    this.group.add(base);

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