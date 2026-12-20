// ============================================================
// SkyDome — procedural midnight sky:
// gradient, two star layers, soft moon with halo, drifting moonlit
// cloud wisps, aurora curtains and the occasional shooting star.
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

    // faint milky way band
    float band = exp(-pow(dot(dir, normalize(vec3(0.45, 0.35, -0.82))) * 2.6, 2.0));
    col += vec3(0.045, 0.06, 0.11) * band * (0.35 + 0.65 * fbm(dir.xz * 5.0 + dir.y * 2.0)) * smoothstep(0.02, 0.3, h);

    // moon direction terms used by several layers
    float md = dot(dir, uMoonDir);
    vec3 moonH = normalize(vec3(uMoonDir.x, 0.0, uMoonDir.z) + 1e-5);
    float az = max(dot(normalize(vec3(dir.x, 0.0, dir.z) + 1e-5), moonH), 0.0);
    // silvery glow hugging the horizon beneath the moon
    col += vec3(0.06, 0.09, 0.17) * pow(1.0 - h, 7.0) * (0.3 + 0.7 * pow(az, 3.0)) * 1.5;
    // faint warm town haze along the horizon (balances the cool sky)
    col += vec3(0.085, 0.052, 0.03) * pow(1.0 - h, 10.0) * 0.6;

    // ---- stars: layer 1 (medium, crisp) ----
    float starFade = smoothstep(0.02, 0.18, h) * (1.0 - 0.75 * smoothstep(0.9, 0.995, md));
    vec3 sp = dir * 190.0;
    vec3 id = floor(sp);
    vec3 f = fract(sp);
    float rnd = hash13(id);
    vec3 c = vec3(hash13(id + 1.7), hash13(id + 5.3), hash13(id + 9.1)) * 0.7 + 0.15;
    float d = length(f - c);
    float star = smoothstep(0.075, 0.0, d) * step(0.9925, rnd);
    float tw = 0.55 + 0.45 * sin(uTime * (1.2 + rnd * 3.5) + rnd * 60.0);
    vec3 starCol = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.9, 0.75), hash13(id + 3.3));
    col += starCol * star * tw * starFade * 2.6;

    // ---- stars: layer 2 (fine diamond dust) ----
    vec3 sp2 = dir * 330.0 + 13.7;
    vec3 id2 = floor(sp2);
    vec3 f2 = fract(sp2);
    float rnd2 = hash13(id2 + 2.9);
    vec3 c2 = vec3(hash13(id2 + 4.1), hash13(id2 + 8.3), hash13(id2 + 12.7)) * 0.6 + 0.2;
    float d2 = length(f2 - c2);
    float star2 = smoothstep(0.06, 0.0, d2) * step(0.994, rnd2);
    float tw2 = 0.45 + 0.55 * sin(uTime * (1.8 + rnd2 * 4.2) + rnd2 * 90.0);
    col += mix(vec3(0.8, 0.88, 1.0), vec3(1.0, 0.86, 0.72), hash13(id2 + 6.6)) * star2 * tw2 * starFade * 1.35;

    // ---- moon ----
    float glow = pow(max(md, 0.0), 420.0) * 1.1 + pow(max(md, 0.0), 38.0) * 0.3 + pow(max(md, 0.0), 8.0) * 0.085;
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

    // ---- drifting moonlit cloud wisps near the horizon ----
    float cloudBand = smoothstep(0.012, 0.09, dir.y) * smoothstep(0.52, 0.15, dir.y);
    if (cloudBand > 0.002) {
      vec2 cp = dir.xz / (dir.y + 0.24);
      float cl = fbm(cp * 0.85 + vec2(uTime * 0.007, uTime * 0.0025));
      float cl2 = fbm(cp * 2.0 - vec2(uTime * 0.011, 0.0) + 5.0);
      float dens = smoothstep(0.47, 0.8, cl + cl2 * 0.24);
      float moonLit = pow(max(md, 0.0), 3.0);
      vec3 ccol = mix(vec3(0.032, 0.052, 0.115), vec3(0.2, 0.27, 0.45), moonLit);
      col = mix(col, ccol, dens * cloudBand * 0.72);
      // silver lining where the wisp passes near the moon
      col += vec3(0.2, 0.26, 0.4) * dens * cloudBand * pow(max(md, 0.0), 14.0) * 0.5;
    }

    // ---- aurora curtains (layered, with a bright lower hem) ----
    if (dir.y > 0.012) {
      vec2 auv = dir.xz / (dir.y + 0.38);
      float warp = fbm(auv * 0.5 + vec2(uTime * 0.018, 3.1));
      float n = fbm(vec2(auv.x * 1.05 + warp * 0.85 + uTime * 0.03, auv.y * 0.55 - uTime * 0.012));
      float n2 = fbm(vec2(auv.x * 2.9 - uTime * 0.045, auv.y * 1.5 + warp + 4.0));
      float curtain = smoothstep(0.38, 0.7, n + n2 * 0.24);
      float pat = 0.4 + 0.6 * smoothstep(0.28, 0.66, fbm(auv * 0.33 + 9.0));
      float vert = smoothstep(0.03, 0.17, dir.y) * smoothstep(0.8, 0.28, dir.y);
      float rays = pow(0.5 + 0.5 * sin(auv.x * 23.0 + n2 * 10.0 + uTime * 0.5 + auv.y * 6.0), 2.0);
      float fine = 0.72 + 0.28 * sin(auv.x * 57.0 + n * 19.0 + uTime * 1.1);
      float hem = exp(-pow((dir.y - (0.115 + 0.06 * n2)) * 8.5, 2.0));
      vec3 acol = mix(vec3(0.09, 0.86, 0.64), vec3(0.26, 0.6, 1.0), smoothstep(0.3, 0.75, n2));
      acol = mix(acol, vec3(0.52, 0.38, 0.96), smoothstep(0.6, 0.9, n) * 0.5);
      float k = (0.1 + 0.58 * uAurora) * pat;
      col += acol * (curtain * vert * (0.45 + 0.8 * rays * fine) + hem * curtain * 0.6) * k;
    }

    // ---- shooting star (one every ~8 s, sometimes) ----
    {
      float seg = floor(uTime / 8.0);
      float stp = fract(uTime / 8.0);
      float hsh = hash13(vec3(seg, 7.31, 3.17));
      if (stp < 0.17 && hsh > 0.3 && dir.y > 0.1) {
        float p = stp / 0.17;
        float azs = hsh * 6.2831;
        float els = 0.32 + hash13(vec3(seg, 1.7, 9.2)) * 0.6;
        vec3 p0 = normalize(vec3(cos(azs) * cos(els), sin(els), sin(azs) * cos(els)));
        vec3 tg = normalize(cross(up, p0)) * (hsh > 0.65 ? 1.0 : -1.0);
        float s = mix(-0.14, 0.5, p);
        float fade = sin(p * 3.14159) * smoothstep(0.0, 0.12, p);
        float streak = 0.0;
        for (int k = 0; k < 5; k++) {
          float fk = float(k);
          vec3 hp = normalize(p0 + tg * (s - fk * 0.028));
          float da = acos(clamp(dot(dir, hp), -1.0, 1.0));
          streak += smoothstep(0.011 + fk * 0.002, 0.0, da) * (1.0 - fk * 0.19);
        }
        col += vec3(0.78, 0.88, 1.0) * streak * fade * 2.2;
      }
    }

    // below horizon fade to night fog
    col = mix(vec3(0.03, 0.05, 0.11), col, smoothstep(-0.08, 0.02, dir.y));

    gl_FragColor = vec4(col, 1.0);
  }`;

export class SkyDome {
  constructor(scene, moonDir) {
    this.uniforms = {
      uTime: { value: 0 },
      uAurora: { value: 0.42 },
      uMoonDir: { value: moonDir.clone() },
      uZenith: { value: new THREE.Color(0.008, 0.018, 0.062) },
      uHorizon: { value: new THREE.Color(0.05, 0.105, 0.27) },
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
    this.auroraTarget = 0.42;
  }

  setAurora(v) { this.auroraTarget = v; }

  update(dt, t) {
    this.uniforms.uTime.value = t;
    const u = this.uniforms.uAurora;
    u.value += (this.auroraTarget - u.value) * (1 - Math.exp(-0.8 * dt));
  }
}