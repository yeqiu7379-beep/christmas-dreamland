// ============================================================
// LightManager — layered night lighting.
//  ambient (sky bounce) + hemisphere + moon key light with
//  soft shadows + warm practical lights (tree, lamps, hearth).
// ============================================================
import * as THREE from 'three';
import { LAYOUT } from '../world/Layout.js?v=mxxgmrqc';

export class LightManager {
  constructor(scene) {
    this.scene = scene;
    this.moonDir = new THREE.Vector3(-0.42, 0.5, -0.76).normalize();
    this.isInterior = false;
    this.treeLit = 0;        // 0..1 animated
    this.treeLitTarget = 0;
    this.treeColor = new THREE.Color(0xffbe6e);
    this.quality = null;

    // --- sky bounce (kept low so moonlight shadows stay deep & cinematic;
    //     the night-sky HDRI environment adds the cool sky sheen on top) ---
    this.ambient = new THREE.AmbientLight(0x27396f, 0.34);
    scene.add(this.ambient);

    this.hemi = new THREE.HemisphereLight(0x5b84ea, 0x0c1326, 0.42);
    scene.add(this.hemi);

    // --- moon (cool key light) ---
    const moon = new THREE.DirectionalLight(0xb2caff, 2.85);
    moon.position.copy(this.moonDir).multiplyScalar(110);
    moon.target.position.set(0, 0, 0);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    const sc = moon.shadow.camera;
    sc.left = -58; sc.right = 58; sc.top = 58; sc.bottom = -58;
    sc.near = 20; sc.far = 260;
    moon.shadow.bias = -0.0006;
    moon.shadow.normalBias = 0.07;
    moon.shadow.radius = 2.4;
    scene.add(moon);
    scene.add(moon.target);
    this.moon = moon;

    // --- hero tree light ---
    this.treeLight = new THREE.PointLight(0xffbe6e, 0, 36, 1.7);
    this.treeLight.position.set(0, 7.2, 0);
    scene.add(this.treeLight);

    // --- street lamps (subset enabled by quality). Unused lamp lights are
    //     re-purposed as warm window spill accents, so the total light count
    //     stays constant regardless of quality tier. ---
    this.lampLights = LAYOUT.lamps.map((l) => {
      const p = new THREE.PointLight(0xffb45e, 0, 20, 1.9);
      p.position.set(l.x, 4.75, l.z);
      scene.add(p);
      return p;
    });
    this.accentDefs = [
      { x: 0.6, y: 3.3, z: -20.4, target: 17, color: 0xffb062 },   // workshop doorway
      { x: 20.4, y: 3.3, z: -0.8, target: 14, color: 0xffaa58 },   // gift shop windows
      { x: -20.6, y: 3.0, z: 1.4, target: 11, color: 0xffa458 },   // cabin porch
    ];
    this.accentIndex = [];

    // --- interior hearth cabin lights (always in scene, intensity gated) ---
    const I = LAYOUT.interior;
    this.fireLight = new THREE.PointLight(0xff8438, 0, 15, 1.9);
    this.fireLight.position.set(I.x, 1.25, I.z - 2.75);
    scene.add(this.fireLight);
    this.fireBase = 15;

    this.warmLight = new THREE.PointLight(0xffc98c, 0, 19, 1.8);
    this.warmLight.position.set(I.x, 4.7, I.z + 0.4);
    scene.add(this.warmLight);
  }

  applyQuality(q) {
    this.quality = q;
    this.moon.castShadow = !!q.shadows;
    const size = q.shadowSize;
    if (this.moon.shadow.mapSize.x !== size) {
      this.moon.shadow.mapSize.set(size, size);
      if (this.moon.shadow.map) {
        this.moon.shadow.map.dispose();
        this.moon.shadow.map = null;
      }
    }
    const activeIdx =
      q.lampLights >= 4 ? [0, 2, 4, 6] :
      q.lampLights >= 2 ? [0, 4] : [];
    const freeIdx = this.lampLights.map((_, i) => i).filter((i) => !activeIdx.includes(i));
    const accentN = Math.min(q.accentLights ?? 0, freeIdx.length, this.accentDefs.length);
    this.accentIndex = freeIdx.slice(0, accentN);
    this.lampLights.forEach((l, i) => {
      if (activeIdx.includes(i)) {
        const li = LAYOUT.lamps[i];
        l.position.set(li.x, 4.75, li.z);
        l.color.setHex(0xffb45e);
        l.distance = 21;
        l.userData.target = 21;
      } else {
        l.userData.target = 0;
        l.intensity = 0;
      }
    });
    this.accentIndex.forEach((li, k) => {
      const a = this.accentDefs[k];
      const l = this.lampLights[li];
      l.position.set(a.x, a.y, a.z);
      l.color.setHex(a.color);
      l.distance = 20;
      l.userData.target = a.target;
    });
  }

  setTreeColor(hex) { this.treeColor.set(hex); }
  setTreeLit(v) { this.treeLitTarget = v; }

  setInterior(on) {
    this.isInterior = on;
  }

  update(dt, t) {
    // animate tree brightness
    this.treeLit += (this.treeLitTarget - this.treeLit) * (1 - Math.exp(-2.2 * dt));
    const flick = 0.9 + 0.1 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1.7);
    this.treeLight.intensity = this.treeLit * 33 * flick;
    this.treeLight.color.copy(this.treeColor).lerp(new THREE.Color(0xffe6c0), 0.35);

    // lamps
    for (let i = 0; i < this.lampLights.length; i++) {
      const l = this.lampLights[i];
      const target = l.userData.target ?? 21;
      const f = 0.92 + 0.08 * Math.sin(t * 5.1 + i * 2.3) * Math.sin(t * 1.9 + i);
      l.intensity += (target * f - l.intensity) * (1 - Math.exp(-3 * dt));
    }

    // global mood changes inside / outside
    const k = 1 - Math.exp(-3.2 * dt);
    const mTarget = this.isInterior ? 0.18 : 2.85;
    const aTarget = this.isInterior ? 0.26 : 0.34;
    const hTarget = this.isInterior ? 0.16 : 0.42;
    this.moon.intensity += (mTarget - this.moon.intensity) * k;
    this.ambient.intensity += (aTarget - this.ambient.intensity) * k;
    this.hemi.intensity += (hTarget - this.hemi.intensity) * k;

    // hearth flicker
    const fireTarget = this.isInterior ? this.fireBase : 0;
    const ff = 0.72 + 0.2 * Math.sin(t * 11.7) * Math.sin(t * 5.3 + 0.6) + 0.12 * Math.sin(t * 23.1 + 1.3);
    this.fireLight.intensity += (fireTarget * ff - this.fireLight.intensity) * (1 - Math.exp(-10 * dt));
    const wTarget = this.isInterior ? 7 : 0;
    this.warmLight.intensity += (wTarget - this.warmLight.intensity) * k;
  }
}