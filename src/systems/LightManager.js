// ============================================================
// LightManager — layered night lighting.
//  ambient (sky bounce) + hemisphere + moon key light with
//  soft shadows + warm practical lights (tree, lamps, hearth).
// ============================================================
import * as THREE from 'three';
import { LAYOUT } from '../world/Layout.js';

export class LightManager {
  constructor(scene) {
    this.scene = scene;
    this.moonDir = new THREE.Vector3(-0.42, 0.5, -0.76).normalize();
    this.isInterior = false;
    this.treeLit = 0;        // 0..1 animated
    this.treeLitTarget = 0;
    this.treeColor = new THREE.Color(0xffbe6e);
    this.quality = null;

    // --- sky bounce ---
    this.ambient = new THREE.AmbientLight(0x2b3d74, 0.85);
    scene.add(this.ambient);

    this.hemi = new THREE.HemisphereLight(0x6c8be0, 0x131a30, 0.8);
    scene.add(this.hemi);

    // --- moon ---
    const moon = new THREE.DirectionalLight(0xb9ccff, 2.5);
    moon.position.copy(this.moonDir).multiplyScalar(110);
    moon.target.position.set(0, 0, 0);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    const sc = moon.shadow.camera;
    sc.left = -58; sc.right = 58; sc.top = 58; sc.bottom = -58;
    sc.near = 20; sc.far = 260;
    moon.shadow.bias = -0.0006;
    moon.shadow.normalBias = 0.07;
    moon.shadow.radius = 2.2;
    scene.add(moon);
    scene.add(moon.target);
    this.moon = moon;

    // --- hero tree light ---
    this.treeLight = new THREE.PointLight(0xffbe6e, 0, 36, 1.7);
    this.treeLight.position.set(0, 7.2, 0);
    scene.add(this.treeLight);

    // --- street lamps (subset enabled by quality) ---
    this.lampLights = LAYOUT.lamps.map((l) => {
      const p = new THREE.PointLight(0xffb45e, 0, 20, 1.9);
      p.position.set(l.x, 4.75, l.z);
      scene.add(p);
      return p;
    });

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
    this.lampLights.forEach((l, i) => {
      l.userData.target = activeIdx.includes(i) ? 21 : 0;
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
    this.treeLight.intensity = this.treeLit * 34 * flick;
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
    const mTarget = this.isInterior ? 0.18 : 2.5;
    const aTarget = this.isInterior ? 0.32 : 0.85;
    const hTarget = this.isInterior ? 0.2 : 0.8;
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