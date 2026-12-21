// ============================================================
// WeatherSystem — GPU snowfall (one Points draw call), wind,
// blizzard presets, drifting ground mist and fog coupling.
// ============================================================
import * as THREE from 'three';
import { clamp, damp, mulberry32, TAU } from '../core/Utils.js?v=mxxgmrqc';

export const WEATHER_PRESETS = {
  light: { label: '小雪', density: 0.28, windStrength: 0.16, speed: 0.8, size: 2.5, mist: 0.035 },
  snow: { label: '中雪', density: 0.55, windStrength: 0.3, speed: 1.0, size: 3.0, mist: 0.055 },
  blizzard: { label: '暴雪', density: 1.0, windStrength: 0.95, speed: 2.05, size: 3.7, mist: 0.1 },
};

export const COMPASS_NAMES = ['北风', '东北风', '东风', '东南风', '南风', '西南风', '西风', '西北风'];
export function compassName(deg) {
  const idx = Math.round(((deg % 360) + 360) % 360 / 45) % 8;
  return COMPASS_NAMES[idx];
}

const MAX_FLAKES = 9000;

export class WeatherSystem {
  constructor(scene, tex, { count = MAX_FLAKES } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'Weather';
    scene.add(this.group);
    this.maxCount = Math.min(count, MAX_FLAKES);
    this.qualityFactor = 1;
    this.preset = 'snow';
    this.blizzardness = 0; // 0..1 smooth value for exposure/audio

    // target & current parameters
    this.target = { density: 0.55, windStrength: 0.3, windAngle: 315, speed: 1.0, size: 3.0, mist: 0.055 };
    this.cur = { ...this.target };

    // ---------- snow particles ----------
    const rnd = mulberry32(4242);
    const base = new Float32Array(this.maxCount * 3);
    const seed = new Float32Array(this.maxCount * 3);
    for (let i = 0; i < this.maxCount; i++) {
      base[i * 3] = rnd();
      base[i * 3 + 1] = rnd();
      base[i * 3 + 2] = rnd();
      seed[i * 3] = rnd();                 // visibility threshold
      seed[i * 3 + 1] = 0.65 + rnd() * 0.7; // speed factor
      seed[i * 3 + 2] = rnd();             // phase / tint
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(base, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 500);

    this.uniforms = {
      uTime: { value: 0 },
      uCenter: { value: new THREE.Vector3(0, 14, 0) },
      uBox: { value: new THREE.Vector3(92, 40, 92) },
      uDensity: { value: 0.55 },
      uWind: { value: new THREE.Vector2(0, 0) },
      uFall: { value: 1.6 },
      uSize: { value: 3.0 },
      uPix: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uFlutter: { value: 0.7 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      vertexShader: /* glsl */`
        uniform float uTime; uniform vec3 uCenter; uniform vec3 uBox;
        uniform float uDensity; uniform vec2 uWind; uniform float uFall;
        uniform float uSize; uniform float uPix; uniform float uFlutter;
        attribute vec3 aSeed;
        varying float vAlpha; varying float vTint; varying float vBokeh;
        void main() {
          vec3 p = position * uBox;
          float vis = step(aSeed.x, uDensity);
          vTint = aSeed.z;
          float sp = aSeed.y;
          p.y -= uTime * uFall * 2.1 * sp;
          p.x += uTime * uWind.x * 1.7 * (0.7 + sp * 0.5) + sin(uTime * 1.25 + aSeed.z * 6.2831) * 0.55 * uFlutter;
          p.z += uTime * uWind.y * 1.7 * (0.7 + sp * 0.5) + cos(uTime * 1.05 + aSeed.z * 5.1) * 0.5 * uFlutter;
          p = mod(p, uBox);
          vec3 world = p - vec3(uBox.x * 0.5, uBox.y * 0.5, uBox.z * 0.5) + uCenter;
          vec4 mv = modelViewMatrix * vec4(world, 1.0);
          gl_Position = projectionMatrix * mv;
          float dist = max(1.0, -mv.z);
          gl_PointSize = clamp(uSize * (0.55 + aSeed.y * 0.75) * vis * uPix * (58.0 / dist), 0.0, 40.0 * uPix);
          // flakes drifting right in front of the lens turn into soft bokeh discs
          vBokeh = 1.0 - smoothstep(1.4, 6.5, dist);
          vAlpha = vis * smoothstep(0.5, 2.6, dist) * (1.0 - smoothstep(38.0, 62.0, dist)) * (0.55 + 0.4 * aSeed.z);
        }`,
      fragmentShader: /* glsl */`
        precision highp float;
        varying float vAlpha; varying float vTint; varying float vBokeh;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float d = length(q) * 2.0;
          float soft = smoothstep(1.0, 0.05, d);
          soft = soft * soft * (3.0 - 2.0 * soft);
          // bokeh: brighter rim + translucent centre for close flakes
          float rim = smoothstep(1.0, 0.78, d) * smoothstep(0.4, 0.78, d);
          float a = mix(soft, soft * 0.30 + rim * 0.30, vBokeh * 0.8);
          if (a * vAlpha < 0.012) discard;
          vec3 col = mix(vec3(0.80, 0.87, 1.0), vec3(1.0, 0.97, 0.93), vTint);
          col = mix(col, vec3(1.0, 0.93, 0.82), vBokeh * 0.25);
          gl_FragColor = vec4(col, a * vAlpha * 0.82);
        }`,
    });
    this.snow = new THREE.Points(geo, mat);
    this.snow.frustumCulled = false;
    this.snow.renderOrder = 6;
    this.group.add(this.snow);

    // ---------- drifting ground mist billboards ----------
    const MIST_N = 22;
    const mp = new Float32Array(MIST_N * 3);
    this.mistSeeds = [];
    for (let i = 0; i < MIST_N; i++) {
      const a = rnd() * TAU, r = 8 + rnd() * 38;
      mp[i * 3] = Math.cos(a) * r;
      mp[i * 3 + 1] = 0.8 + rnd() * 2.4;
      mp[i * 3 + 2] = Math.sin(a) * r;
      this.mistSeeds.push({ a: rnd() * TAU, s: 0.3 + rnd() * 0.6, x: mp[i * 3], z: mp[i * 3 + 2], y: mp[i * 3 + 1] });
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    this.mistMat = new THREE.PointsMaterial({
      map: tex.cloud, color: 0x9ab4e8, size: 26, sizeAttenuation: true, transparent: true,
      opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending, fog: true, toneMapped: false,
    });
    this.mist = new THREE.Points(mg, this.mistMat);
    this.mist.frustumCulled = false;
    this.mist.renderOrder = 3;
    this.group.add(this.mist);

    this.fogDensityTarget = 0.0095;
  }

  setQualityFactor(f, dpr) {
    this.qualityFactor = f;
    if (dpr) this.uniforms.uPix.value = Math.min(dpr, 2);
  }

  setPreset(name) {
    const p = WEATHER_PRESETS[name];
    if (!p) return;
    this.preset = name;
    this.target.density = p.density;
    this.target.windStrength = p.windStrength;
    this.target.speed = p.speed;
    this.target.size = p.size;
    this.target.mist = p.mist;
  }
  setDensity(v) { this.target.density = clamp(v, 0, 1); }
  setWindAngle(deg) { this.target.windAngle = ((deg % 360) + 360) % 360; }
  setWindStrength(v) { this.target.windStrength = clamp(v, 0, 1); }

  get visibleCount() {
    return Math.round(this.maxCount * this.cur.density * this.qualityFactor);
  }
  get windSpeed() { return this.cur.windStrength; }
  get blizzard() { return this.blizzardness; }

  update(dt, t, focus) {
    const k = 1 - Math.exp(-1.8 * dt);
    const c = this.cur, g = this.target;
    c.density += (g.density - c.density) * k;
    c.windStrength += (g.windStrength - c.windStrength) * k;
    c.speed += (g.speed - c.speed) * k;
    c.size += (g.size - c.size) * k;
    c.mist += (g.mist - c.mist) * k;
    // shortest-arc angle interpolation
    let da = g.windAngle - c.windAngle;
    da = ((da + 540) % 360) - 180;
    c.windAngle += da * k;

    // wind "from" compass angle → "towards" vector in XZ
    const th = c.windAngle * Math.PI / 180;
    const dirX = -Math.sin(th), dirZ = Math.cos(th);
    const w = c.windStrength * 4.4;
    this.uniforms.uWind.value.set(dirX * w, dirZ * w);
    this.uniforms.uFall.value = 0.8 + c.speed * 1.05;
    this.uniforms.uSize.value = c.size;
    this.uniforms.uDensity.value = clamp(c.density * this.qualityFactor, 0, 1);
    this.uniforms.uFlutter.value = 0.55 + c.windStrength * 0.9;
    this.uniforms.uTime.value = t;
    if (focus) this.uniforms.uCenter.value.set(focus.x, focus.y + 15.5, focus.z);

    // blizzardness (drives exposure, audio, fog)
    const bTarget = clamp((c.windStrength - 0.45) / 0.5, 0, 1) * clamp((c.density - 0.5) / 0.5, 0, 1);
    this.blizzardness = damp(this.blizzardness, bTarget, 2.0, dt);

    // fog coupling
    this.fogDensityTarget = 0.0082 + 0.0105 * Math.pow(c.windStrength, 1.5) * (0.35 + 0.65 * c.density) + this.blizzardness * 0.004;

    // mist drift
    const pos = this.mist.geometry.attributes.position;
    for (let i = 0; i < this.mistSeeds.length; i++) {
      const s = this.mistSeeds[i];
      let x = s.x + dirX * c.windStrength * 3.2 * Math.sin(t * 0.07 * s.s + s.a) + Math.sin(t * 0.11 * s.s + s.a) * 2.5;
      let z = s.z + dirZ * c.windStrength * 3.2 * Math.sin(t * 0.07 * s.s + s.a) + Math.cos(t * 0.09 * s.s + s.a) * 2.5;
      pos.setXYZ(i, x, s.y + Math.sin(t * 0.2 * s.s + s.a) * 0.25, z);
    }
    pos.needsUpdate = true;
    this.mistMat.opacity = c.mist * (0.75 + 0.25 * Math.sin(t * 0.5));
  }
}