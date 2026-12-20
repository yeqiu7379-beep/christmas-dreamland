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

    // base gradient: deep midnight navy overhead melting into hazy steel blue at the horizon
    vec3 col = mix(uHorizon, uZenith, pow(h, 0.42));
    // subtle band of extra depth right at the top of the dome
    col *= 1.0 - 0.18 * smoothstep(0.45, 0.95, h);

    // faint milky way band
    float band = exp(-pow(dot(dir, normalize(vec3(0.45, 0.35, -0.82))) * 2.6, 2.0));
    col += vec3(0.040, 0.055, 0.105) * band * (0.35 + 0.65 * fbm(dir.xz * 5.0 + dir.y * 2.0)) * smoothstep(0.02, 0.3, h);

    // moon direction terms used by several layers
    float md = dot(dir, uMoonDir);
    vec3 moonH = normalize(vec3(uMoonDir.x, 0.0, uMoonDir.z) + 1e-5);
    float az = max(dot(normalize(vec3(dir.x, 0.0, dir.z) + 1e-5), moonH), 0.0);
    // silvery glow hugging the horizon beneath the moon
    col += vec3(0.055, 0.085, 0.16) * pow(1.0 - h, 7.0) * (0.3 + 0.7 * pow(az, 3.0)) * 1.5;
    // faint warm town haze along the horizon (balances the cool sky)
    col += vec3(0.085, 0.052, 0.03) * pow(1.0 - h, 11.0) * 0.55;

    // ---- stars: layer 1 (medium, crisp pinpoints) ----
    float starFade = smoothstep(0.02, 0.18, h) * (1.0 - 0.75 * smoothstep(0.9, 0.995, md));
    vec3 sp = dir * 210.0;
    vec3 id = floor(sp);
    vec3 f = fract(sp);
    float rnd = hash13(id);
    vec3 c = vec3(hash13(id + 1.7), hash13(id + 5.3), hash13(id + 9.1)) * 0.7 + 0.15;
    float d = length(f - c);
    float star = smoothstep(0.062, 0.0, d) * step(0.9932, rnd);
    float tw = 0.55 + 0.45 * sin(uTime * (1.2 + rnd * 3.5) + rnd * 60.0);
    vec3 starCol = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.9, 0.75), hash13(id + 3.3));
    col += starCol * star * tw * starFade * 2.1;

    // ---- stars: layer 2 (fine diamond dust) ----
    vec3 sp2 = dir * 360.0 + 13.7;
    vec3 id2 = floor(sp2);
    vec3 f2 = fract(sp2);
    float rnd2 = hash13(id2 + 2.9);
    vec3 c2 = vec3(hash13(id2 + 4.1), hash13(id2 + 8.3), hash13(id2 + 12.7)) * 0.6 + 0.2;
    float d2 = length(f2 - c2);
    float star2 = smoothstep(0.052, 0.0, d2) * step(0.9945, rnd2);
    float tw2 = 0.45 + 0.55 * sin(uTime * (1.8 + rnd2 * 4.2) + rnd2 * 90.0);
    col += mix(vec3(0.8, 0.88, 1.0), vec3(1.0, 0.86, 0.72), hash13(id2 + 6.6)) * star2 * tw2 * starFade * 1.05;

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
    float cloudBand = smoothstep(0.012, 0.085, dir.y) * smoothstep(0.56, 0.17, dir.y);
    if (cloudBand > 0.002) {
      vec2 cp = dir.xz / (dir.y + 0.24);
      float cl = fbm(cp * 0.85 + vec2(uTime * 0.007, uTime * 0.0025));
      float cl2 = fbm(cp * 2.0 - vec2(uTime * 0.011, 0.0) + 5.0);
      float dens = smoothstep(0.47, 0.8, cl + cl2 * 0.24);
      float moonLit = pow(max(md, 0.0), 3.0);
      vec3 ccol = mix(vec3(0.028, 0.047, 0.108), vec3(0.17, 0.24, 0.42), moonLit);
      col = mix(col, ccol, dens * cloudBand * 0.76);
      // silver lining where the wisp passes near the moon
      col += vec3(0.2, 0.26, 0.4) * dens * cloudBand * pow(max(md, 0.0), 14.0) * 0.5;
    }

    // ---- aurora ribbons: two flowing curtains with a bright lower hem and drifting rays ----
    if (dir.y > 0.02) {
      // azimuth measured from the moon's bearing: 0 = toward the moon, + = to its right
      float mAz = atan(uMoonDir.x, -uMoonDir.z);
      float look = atan(dir.x, -dir.z) - mAz;
      float el = dir.y;
      float flow = uTime * 0.028;

      // ---- ribbon A: the bright drape sweeping down to the right of the moon ----
      {
        float wob = fbm(vec2(look * 2.3 + flow * 1.3, 1.7)) - 0.5;
        float elC = 0.37 + 0.075 * sin((look - 0.30) * 2.7 + uTime * 0.045) + 0.105 * wob - 0.075 * (look - 0.30);
        float eff = el - elC;
        float dAz = look - 0.34;                 // centred ~ +20° right of the moon
        float azMask = exp(-pow(dAz / 0.66, 2.0) * 1.25);
        // crisp vertical curtain rays: fine noises stretched along elevation, drifting sideways
        float r1 = vnoise(vec2(look * 44.0 + el * 5.0 - uTime * 0.055, el * 1.5 + 3.7));
        float r2 = vnoise(vec2(look * 98.0 - el * 8.0 + uTime * 0.09, el * 2.3 + 9.1));
        float rays = 0.20 + 0.80 * pow(clamp(r1 * 0.68 + r2 * 0.46, 0.0, 1.0), 1.3);
        float hem = exp(-pow(eff / 0.026, 2.0));
        float body = eff > 0.0 ? exp(-eff * 8.2) * rays : exp(-eff * eff * 720.0) * 0.4;
        // soft folds dissolve the ribbon into patches so it never reads as a solid band
        float fold = 0.36 + 0.64 * smoothstep(0.34, 0.72, fbm(vec2(look * 2.2 + flow * 2.2, 6.2)) + 0.18 * sin(look * 6.0 + uTime * 0.06));
        float inten = azMask * fold * (hem * 1.25 + body * 0.98);
        vec3 cBody = mix(vec3(0.15, 0.88, 0.82), vec3(0.24, 0.52, 1.0), clamp(eff * 4.2, 0.0, 1.0));
        vec3 acol = mix(cBody, vec3(0.44, 1.0, 0.88), clamp(hem * 1.15, 0.0, 1.0));
        acol = mix(acol, vec3(0.50, 0.36, 0.96), smoothstep(0.26, 0.55, eff) * 0.5);
        col += acol * inten * (0.12 + 1.0 * uAurora);
      }

      // ---- ribbon B: a quieter fold drifting on the left of the moon ----
      {
        float wob = fbm(vec2(look * 2.1 - flow * 1.1, 9.4)) - 0.5;
        float elC = 0.41 + 0.065 * sin((look + 0.52) * 2.3 - uTime * 0.035) + 0.095 * wob + 0.065 * (look + 0.52);
        float eff = el - elC;
        float dAz = look + 0.60;                 // centred ~ -34° left of the moon
        float azMask = exp(-pow(dAz / 0.44, 2.0) * 1.4);
        float r1 = vnoise(vec2(look * 40.0 - el * 5.0 + uTime * 0.05, el * 1.5 + 1.3));
        float r2 = vnoise(vec2(look * 88.0 + el * 7.0 - uTime * 0.08, el * 2.2 + 5.7));
        float rays = 0.22 + 0.78 * pow(clamp(r1 * 0.66 + r2 * 0.46, 0.0, 1.0), 1.3);
        float hem = exp(-pow(eff / 0.024, 2.0));
        float body = eff > 0.0 ? exp(-eff * 9.2) * rays : exp(-eff * eff * 780.0) * 0.35;
        float fold = 0.32 + 0.68 * smoothstep(0.36, 0.74, fbm(vec2(look * 1.9 - flow * 1.6, 3.3)) + 0.15 * sin(look * 5.0 - uTime * 0.05));
        float inten = azMask * fold * (hem * 1.05 + body * 0.78);
        vec3 cBody = mix(vec3(0.14, 0.84, 0.80), vec3(0.28, 0.52, 1.0), clamp(eff * 4.5, 0.0, 1.0));
        vec3 acol = mix(cBody, vec3(0.42, 1.0, 0.88), clamp(hem, 0.0, 1.0));
        acol = mix(acol, vec3(0.48, 0.38, 0.96), smoothstep(0.26, 0.5, eff) * 0.5);
        col += acol * inten * (0.10 + 0.76 * uAurora);
      }

      // faint high-altitude airglow hugging the bright ribbon (never washes the whole dome)
      float air = exp(-pow((look - 0.34) / 1.15, 2.0)) * smoothstep(0.02, 0.22, el) * (1.0 - smoothstep(0.50, 0.9, el));
      col += vec3(0.018, 0.095, 0.105) * air * (0.22 + 0.80 * uAurora);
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
    col = mix(vec3(0.026, 0.048, 0.108), col, smoothstep(-0.08, 0.02, dir.y));

    gl_FragColor = vec4(col, 1.0);
  }`;

export class SkyDome {
  constructor(scene, moonDir) {
    this.uniforms = {
      uTime: { value: 0 },
      uAurora: { value: 0.42 },
      uMoonDir: { value: moonDir.clone() },
      uZenith: { value: new THREE.Color(0.0045, 0.011, 0.040) },
      uHorizon: { value: new THREE.Color(0.034, 0.072, 0.182) },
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