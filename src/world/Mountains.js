// ============================================================
// Mountains — real 3D snow ranges ringing the valley.
//
// Three stacked heightfield rings (foothills → main range → far
// range) generated in polar grids from a ridged multifractal, so
// every summit, spur and saddle is genuine geometry with real
// parallax. A moon-lit terrain shader paints snow and rock from
// slope, altitude and fall-line streaks, then melts each range
// into the night with aerial haze and valley mist.
// ============================================================
import * as THREE from 'three';
import { TAU, clamp, smoothstep, noise2, fbm } from '../core/Utils.js';

// Each range is sampled in its own rotated frame so the value-noise
// ridges never line up with the world axes.
const ROT = { c: Math.cos(0.62), s: Math.sin(0.62) };

/**
 * Height of one range at (x, z).
 * envelope(r) · azimuth massifs · domain-warped ridged multifractal
 */
function rangeHeight(o, x, z) {
  const r = Math.hypot(x, z);
  const u = (r - o.r0) / (o.r1 - o.r0);
  if (u <= 0) return o.yBase;
  // radial envelope: long rising flank toward the crest, gentler fall behind it
  let D;
  if (u < o.crest) {
    const s = u / o.crest;
    D = s * s * (3 - 2 * s);
    D *= 0.52 + 0.48 * s;
  } else {
    const s = Math.min(1, (u - o.crest) / (1 - o.crest));
    D = 1 - 0.92 * s * s * (3 - 2 * s);
  }
  // which bearings carry the big massifs and which are low passes
  const a = Math.atan2(z, x);
  const az = fbm(Math.cos(a) * 1.15 + o.seed * 1.7, Math.sin(a) * 1.15 + o.seed * 0.9, 3);
  const A = o.azLo + (o.azHi - o.azLo) * smoothstep(0.28, 0.74, az);

  // domain-warped ridged multifractal
  const rx = x * ROT.c - z * ROT.s;
  const rz = x * ROT.s + z * ROT.c;
  const wf = o.freq * 0.55;
  const wx = rx + o.warp * (fbm(rx * wf + 4.7 + o.seed, rz * wf + 9.2, 3) - 0.47) * 2.0;
  const wz = rz + o.warp * (fbm(rx * wf + 17.3, rz * wf + 2.1 + o.seed, 3) - 0.47) * 2.0;
  let sum = 0, amp = 0.5, f = o.freq, weight = 1, norm = 0;
  for (let i = 0; i < o.oct; i++) {
    let n = noise2(wx * f + o.seed * 3.1 + i * 23.7, wz * f + o.seed * 1.9 + i * 11.3);
    n = 1 - Math.abs(2 * n - 1);
    n *= n;
    n *= weight;
    weight = clamp(n * 2.15, 0, 1);
    sum += n * amp;
    norm += amp;
    f *= 2.07;
    amp *= o.gainAmp || 0.5;
  }
  const ridge = clamp((sum / norm) * 1.18, 0, 1);
  const body = o.valley + (1 - o.valley) * Math.pow(ridge, 0.92);
  return o.yBase + o.peak * D * A * body;
}

/** Polar heightfield ring → BufferGeometry with analytic world normals */
function buildRangeGeometry(o) {
  const seg = o.seg, rings = o.rings;
  const cols = seg + 1;
  const RA = new Float32Array(rings + 1);
  const H = new Float32Array((rings + 1) * seg);

  for (let j = 0; j <= rings; j++) {
    const r = o.r0 + (o.r1 - o.r0) * (j / rings);
    RA[j] = r;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * TAU;
      H[j * seg + i] = rangeHeight(o, Math.cos(a) * r, Math.sin(a) * r);
    }
  }
  const hv = (j, i) => H[j * seg + ((i % seg) + seg) % seg];

  const nVerts = (rings + 1) * cols;
  const pos = new Float32Array(nVerts * 3);
  const nor = new Float32Array(nVerts * 3);
  const da = TAU / seg;

  for (let j = 0; j <= rings; j++) {
    const r = RA[j];
    const jm = Math.max(0, j - 1), jp = Math.min(rings, j + 1);
    const dr = Math.max(1e-4, RA[jp] - RA[jm]);
    for (let i = 0; i <= seg; i++) {
      const ii = i % seg;
      const a = (i / seg) * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      const k = (j * cols + i) * 3;
      pos[k] = ca * r;
      pos[k + 1] = H[j * seg + ii];
      pos[k + 2] = sa * r;
      // analytic normal from the grid (wraps across the azimuth seam)
      const hr = (hv(jp, ii) - hv(jm, ii)) / dr;                  // ∂H/∂r
      const ha = (hv(j, ii + 1) - hv(j, ii - 1)) / (2 * da);      // ∂H/∂θ
      let nx = ha * sa - r * hr * ca;
      let ny = r;
      let nz = -r * hr * sa - ha * ca;
      const il = 1 / Math.hypot(nx, ny, nz);
      nor[k] = nx * il;
      nor[k + 1] = ny * il;
      nor[k + 2] = nz * il;
    }
  }

  const idx = new Uint32Array(rings * seg * 6);
  let q = 0;
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < seg; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      idx[q++] = a; idx[q++] = b; idx[q++] = c;
      idx[q++] = b; idx[q++] = d; idx[q++] = c;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), o.r1 + o.peak * 1.5);
  return geo;
}

// ------------------------------------------------------------
// Shader — moon-lit snow & rock with fall-line streaks, aerial
// perspective and valley mist. Output is linear HDR: the scene's
// ACES output pass + film grade finish it like everything else.
// ------------------------------------------------------------
const VERT = /* glsl */`
  varying vec3 vWPos;
  varying vec3 vWN;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWPos = wp.xyz;
    vWN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uMoonDir;
  uniform vec3 uMoonCol;
  uniform vec3 uSkyCol;
  uniform vec3 uRockA;
  uniform vec3 uRockB;
  uniform vec3 uSnowCol;
  uniform vec3 uHazeCol;
  uniform float uHazeK;
  uniform float uMistY;
  uniform float uMistH;
  uniform float uMistK;
  uniform float uSnowLine;
  uniform float uSnowSpan;
  uniform float uSnowCover;
  uniform float uDetail;
  uniform float uSeed;

  varying vec3 vWPos;
  varying vec3 vWN;

  float h21(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float vn(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x),
               mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbmA(vec2 p) { return vn(p) * 0.64 + vn(p * 2.07 + 11.3) * 0.36; }

  void main() {
    vec3 N = normalize(vWN);
    vec3 P = vWPos;
    float h = P.y;
    float r = length(P.xz);
    vec2 dirxz = P.xz / max(r, 1e-3);
    // coordinates that stay seamless around the full ring
    vec2 ring = dirxz * 68.0 + uSeed;

    // ---- terrain detail ------------------------------------------------
    // fall-line streaks: a noise field laid on the unit circle, slid slowly
    // with height so the couloirs and rock ribs lean with the slope
    float stA = fbmA(ring + vec2(h * 0.012, h * 0.006));
    float stB = stA;
    float blotch = fbmA(dirxz * 3.6 + vec2(uSeed * 1.3, h * 0.055));
    float grain = vn(P.xz * 0.33 + vec2(P.y * 0.21, uSeed));
    if (uDetail > 0.5) {
      stB = fbmA(ring * 2.47 + vec2(uSeed * 3.7, -h * 0.022 + h * 0.008));
    }
    float streak = stA * 0.58 + stB * 0.42;          // 0..1
    float rib = 1.0 - abs(2.0 * streak - 1.0);       // bright crest lines in the snow

    // ---- snow vs rock --------------------------------------------------
    float slope = N.y;
    float alt = (h - uSnowLine) / uSnowSpan;
    float hold = slope + alt * 0.34 + (streak - 0.5) * 0.62 + (blotch - 0.5) * 0.34;
    float snow = smoothstep(uSnowCover, uSnowCover + 0.20, hold);
    // bright couloirs pouring down steep faces
    float chute = smoothstep(0.56, 0.80, streak) * smoothstep(0.36, 0.60, slope + 0.10 * alt);
    snow = clamp(snow + chute * 0.80 * (1.0 - snow), 0.0, 1.0);

    vec3 rock = mix(uRockB, uRockA, clamp(blotch * 0.55 + grain * 0.45 + rib * 0.20, 0.0, 1.0));
    rock *= 0.75 + 0.50 * grain;
    vec3 snowC = uSnowCol * (0.86 + 0.18 * streak + 0.08 * grain + 0.06 * rib);
    vec3 albedo = mix(rock, snowC, snow);

    // ---- moonlight + sky ambient --------------------------------------
    float ndl = dot(N, uMoonDir);
    float wrap = clamp((ndl + 0.16) / 1.16, 0.0, 1.0);
    float skyW = 0.5 + 0.5 * N.y;
    vec3 light = uMoonCol * (0.10 + 0.90 * wrap * wrap) + uSkyCol * (0.25 + 0.75 * skyW);
    // per-pixel relief: grooves between ribs sit a touch darker
    float groove = mix(0.86, 1.08, streak);
    vec3 col = albedo * light * groove;

    // faint silver sheen on high snow turned toward the moon
    float sheen = smoothstep(0.55, 0.95, wrap) * snow * smoothstep(uSnowLine, uSnowLine + uSnowSpan * 1.6, h);
    col += vec3(0.10, 0.13, 0.20) * sheen * (0.35 + 0.65 * rib);
    // snow scatters the sky's glow at grazing angles → soft frosty rim on the ridges
    vec3 V = normalize(cameraPosition - P);
    float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
    col += uSkyCol * snow * fres * 1.5;

    // ---- aerial perspective + valley mist ------------------------------
    float dist = length(P - cameraPosition);
    float fogF = 1.0 - exp(-dist * uHazeK);
    float mist = exp(-max(h - uMistY, 0.0) / uMistH) * uMistK;
    float haze = clamp(fogF + mist * (1.0 - fogF), 0.0, 0.965);
    // distant haze softly brightens toward the horizon line
    vec3 hazeC = uHazeCol * (0.92 + 0.14 * exp(-max(h, 0.0) / 55.0));
    col = mix(col, hazeC, haze);

    gl_FragColor = vec4(col, 1.0);
  }`;

// ------------------------------------------------------------
// Layer definitions (world units ≈ metres, plaza at the origin)
// ------------------------------------------------------------
const LAYERS = [
  {
    key: 'near', seg: 384, rings: 38,
    r0: 148, r1: 302, peak: 30, crest: 0.50, freq: 0.0225, oct: 4, warp: 12,
    valley: 0.30, azLo: 0.58, azHi: 1.22, yBase: -5, seed: 3.7, gainAmp: 0.54,
    moon: [0.24, 0.30, 0.47], sky: [0.036, 0.055, 0.130],
    rockA: [0.040, 0.050, 0.076], rockB: [0.014, 0.018, 0.030],
    snow: [0.66, 0.72, 0.88],
    haze: [0.014, 0.029, 0.074], hazeK: 0.0016, mistY: 8, mistH: 12, mistK: 0.86,
    snowLine: 6, snowSpan: 18, snowCover: 0.60, seedF: 1.7,
  },
  {
    key: 'mid', seg: 768, rings: 64,
    r0: 286, r1: 540, peak: 92, crest: 0.42, freq: 0.0130, oct: 4, warp: 28,
    valley: 0.20, azLo: 0.46, azHi: 1.28, yBase: -8, seed: 11.3, gainAmp: 0.56,
    moon: [0.26, 0.32, 0.50], sky: [0.040, 0.060, 0.135],
    rockA: [0.040, 0.051, 0.078], rockB: [0.013, 0.017, 0.029],
    snow: [0.70, 0.76, 0.90],
    haze: [0.028, 0.054, 0.124], hazeK: 0.00100, mistY: 14, mistH: 24, mistK: 0.58,
    snowLine: 44, snowSpan: 46, snowCover: 0.56, seedF: 4.3,
  },
  {
    key: 'far', seg: 512, rings: 40,
    r0: 520, r1: 720, peak: 158, crest: 0.42, freq: 0.0088, oct: 4, warp: 38,
    valley: 0.26, azLo: 0.50, azHi: 1.25, yBase: -10, seed: 29.1, gainAmp: 0.56,
    moon: [0.26, 0.32, 0.50], sky: [0.040, 0.060, 0.135],
    rockA: [0.040, 0.051, 0.078], rockB: [0.013, 0.017, 0.029],
    snow: [0.70, 0.76, 0.90],
    haze: [0.040, 0.072, 0.160], hazeK: 0.00225, mistY: 22, mistH: 32, mistK: 0.72,
    snowLine: 46, snowSpan: 70, snowCover: 0.52, seedF: 8.8,
  },
];

export class Mountains {
  constructor(parent, moonDir) {
    this.group = new THREE.Group();
    this.group.name = 'MountainRanges';
    parent.add(this.group);
    const md = (moonDir ? moonDir.clone() : new THREE.Vector3(-0.42, 0.5, -0.76)).normalize();
    this.layers = [];

    for (const def of LAYERS) {
      const geo = buildRangeGeometry(def);
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uMoonDir: { value: md },
          uMoonCol: { value: new THREE.Vector3(...def.moon) },
          uSkyCol: { value: new THREE.Vector3(...def.sky) },
          uRockA: { value: new THREE.Vector3(...def.rockA) },
          uRockB: { value: new THREE.Vector3(...def.rockB) },
          uSnowCol: { value: new THREE.Vector3(...def.snow) },
          uHazeCol: { value: new THREE.Vector3(...def.haze) },
          uHazeK: { value: def.hazeK },
          uMistY: { value: def.mistY },
          uMistH: { value: def.mistH },
          uMistK: { value: def.mistK },
          uSnowLine: { value: def.snowLine },
          uSnowSpan: { value: def.snowSpan },
          uSnowCover: { value: def.snowCover },
          uDetail: { value: 1 },
          uSeed: { value: def.seedF },
        },
        vertexShader: VERT,
        fragmentShader: FRAG,
        fog: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = 'Range_' + def.key;
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      this.layers.push({ def, mesh, mat });
    }
    this.nearDef = LAYERS[0];
  }

  /** Terrain height of the near foothill ring (for planting treelines on it) */
  nearHeightAt(x, z) {
    return rangeHeight(this.nearDef, x, z);
  }

  /** Quality scaling: drop the per-pixel detail noise on low-end devices */
  applyQuality(key) {
    const detail = key === 'low' ? 0 : 1;
    for (const l of this.layers) l.mat.uniforms.uDetail.value = detail;
  }
}