// ============================================================
// SkyDome — procedural midnight sky:
// gradient, twinkling stars, soft moon with halo, drifting aurora.
// ============================================================
import * as THREE from 'three';

const vertexShader = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
  }`;

const fragmentShader = /* glsl */`
  precision highp float;
  uniform float uTime;
  uniform float uAurora;
  uniform vec3 uMoonDir;
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  varying vec3 vDir;

  float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float hash12(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
               mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * vnoise(p); p = p * 2.02 + 7.3; a *= 0.5; }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float h = clamp(dir.y, 0.0, 1.0);

    // base gradient
    vec3 col = mix(uHorizon, uZenith, pow(h, 0.48));
    // faint milky band
    float band = exp(-pow(dot(dir, normalize(vec3(0.45, 0.35, -0.82))) * 2.6, 2.0));
    col += vec3(0.045, 0.06, 0.11) * band * (0.35 + 0.65 * fbm(dir.xz * 5.0 + dir.y * 2.0)) * smoothstep(0.02, 0.3, h);

    // ---- stars ----
    vec3 sp = dir * 190.0;
    vec3 id = floor(sp);
    vec3 f = fract(sp);
    float rnd = hash13(id);
    vec3 c = vec3(hash13(id + 1.7), hash13(id + 5.3), hash13(id + 9.1)) * 0.7 + 0.15;
    float d = length(f - c);
    float star = smoothstep(0.075, 0.0, d) * step(0.9925, rnd);
    float tw = 0.55 + 0.45 * sin(uTime * (1.2 + rnd * 3.5) + rnd * 60.0);
    vec3 starCol = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.9, 0.75), hash13(id + 3.3));
    col += starCol * star * tw * smoothstep(0.02, 0.18, h) * 2.6;

    // ---- moon ----
    float md = dot(dir, uMoonDir);
    float glow = pow(max(md, 0.0), 320.0) * 0.9 + pow(max(md, 0.0), 32.0) * 0.22 + pow(max(md, 0.0), 6.0) * 0.06;
    vec3 up = vec3(0.0, 1.0, 0.0);
    vec3 tx = normalize(cross(up, uMoonDir));
    vec3 ty = cross(uMoonDir, tx);
    vec2 mp = vec2(dot(dir, tx), dot(dir, ty)) / 0.034;
    float disc = smoothstep(0.9990, 0.99945, md);
    float crat = fbm(mp * 2.4 + 4.0);
    float limb = smoothstep(1.05, 0.25, length(mp));
    vec3 moonCol = vec3(0.92, 0.95, 1.0);
    col += moonCol * glow * 0.5;
    col += moonCol * disc * (2.6 + 0.9 * crat) * (0.72 + 0.28 * limb);

    // ---- aurora curtains ----
    if (dir.y > 0.02) {
      vec2 auv = dir.xz / (dir.y + 0.42);
      float n = fbm(vec2(auv.x * 1.35 + uTime * 0.035, auv.y * 0.9 - uTime * 0.015));
      float n2 = fbm(vec2(auv.x * 3.1 - uTime * 0.05, auv.y * 1.7 + 4.0));
      float mask = smoothstep(0.34, 0.78, n + n2 * 0.28);
      float vert = smoothstep(0.05, 0.24, dir.y) * smoothstep(0.82, 0.32, dir.y);
      float rays = pow(0.5 + 0.5 * sin(auv.x * 16.0 + n2 * 9.0 + uTime * 0.4 + auv.y * 5.0), 2.4);
      vec3 acol = mix(vec3(0.12, 0.85, 0.62), vec3(0.42, 0.36, 0.95), smoothstep(0.25, 0.75, n2));
      acol = mix(acol, vec3(0.25, 0.75, 0.95), 0.25);
      float k = 0.10 + 0.55 * uAurora;
      col += acol * mask * vert * rays * k;
    }

    // below horizon fade to night fog
    col = mix(vec3(0.03, 0.05, 0.11), col, smoothstep(-0.08, 0.02, dir.y));

    gl_FragColor = vec4(col, 1.0);
  }`;

export class SkyDome {
  constructor(scene, moonDir) {
    this.uniforms = {
      uTime: { value: 0 },
      uAurora: { value: 0.25 },
      uMoonDir: { value: moonDir.clone() },
      uZenith: { value: new THREE.Color(0.011, 0.022, 0.072) },
      uHorizon: { value: new THREE.Color(0.068, 0.12, 0.27) },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(430, 48, 28), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
    this.mesh.name = 'SkyDome';
    scene.add(this.mesh);
    this.auroraTarget = 0.25;
  }

  setAurora(v) { this.auroraTarget = v; }

  update(dt, t) {
    this.uniforms.uTime.value = t;
    const u = this.uniforms.uAurora;
    u.value += (this.auroraTarget - u.value) * (1 - Math.exp(-0.8 * dt));
  }
}