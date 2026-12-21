// ============================================================
// Mountains — sculpted snow-wall ranges ringing the valley.
//
// The ranges echo the silhouette of the original backdrop — one great
// continuous snow wall filling the horizon, its crest rolling up to a
// high dome just right of the plaza vista, a lower shoulder on the left
// and broad descending snow slopes. Every ridge line is genuine 3D
// geometry (polar heightfields with a crag field carved into the front
// faces), lit by the moon, painted with an unbroken snow sheet carrying
// embossed rib shadows, crease/crest lines and thin rock ribs, and
// melted into the night with aerial haze.
// ============================================================
import * as THREE from 'three';
import { TAU, clamp, noise2, fbm } from '../core/Utils.js?v=mxxgmrqc';

// Each range is sampled in its own rotated frame so the value-noise
// ridges never line up with the world axes.
const ROT = { c: Math.cos(0.62), s: Math.sin(0.62) };
const DEG = Math.PI / 180;

// Crest "lobes" of the main wall: [centre bearing°, half-width°, height m].
// Bearing is atan2(z, x); the plaza's opening vista (the overview the town
// opens on, and the lit overview) looks toward ≈204°, seeing bearings
// ≈163°–245°: a lower snowy shoulder on the left, climbing to the hero
// summit just right of centre (≈221°), then easing down toward the right.
const WALL_LOBES = [
  [221, 27, 60],   // hero summit (just right of the vista centre)
  [215, 46, 22],   // broad massif body under it
  [178, 30, 12],   // left snowy shoulder
  [242, 26, 16],   // right shoulder
  [60, 36, 44],    // ranges round the rest of the ring
  [105, 28, 30],
  [332, 32, 38],
  [10, 26, 26],
  [285, 26, 20],
];

/** Smooth cosine-window lobe centred on c0 (deg), half-width w (deg) */
function lobe(a, c0, w) {
  let d = a - c0 * DEG;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  const t = Math.abs(d) / (w * DEG);
  if (t >= 1) return 0;
  const s = 0.5 + 0.5 * Math.cos(Math.PI * t);
  return s * s;
}

/**
 * Designed crest height (world Y, metres) of a wall layer at bearing a.
 * Broad rolling lobes + slow undulation + fine serration along the ridge.
 */
function crestWall(o, a) {
  const a2 = a - o.shiftDeg * DEG;
  let c = 125;
  for (let i = 0; i < WALL_LOBES.length; i++) {
    const L = WALL_LOBES[i];
    c += L[2] * lobe(a2, L[0], L[1]);
  }
  const j1 = fbm(Math.cos(a2) * 2.6 + o.seed * 1.9, Math.sin(a2) * 2.6 + o.seed * 0.7, 3) - 0.47;
  const j2 = fbm(Math.cos(a2) * 8.5 + o.seed * 3.7, Math.sin(a2) * 8.5 + o.seed * 1.1, 3) - 0.47;
  c += j1 * 12 + j2 * 5;
  return Math.max(20, c * o.scale);
}

/**
 * Height of one range at (x, z).
 * crest(bearing) · radial envelope · domain-warped crag field
 */
function rangeHeight(o, x, z, crest) {
  const r = Math.hypot(x, z);
  const u = (r - o.r0) / (o.r1 - o.r0);
  if (u <= 0) return o.yBase;
  // radial envelope: long rising snow face toward the crest, gentler back slope
  let D;
  if (u < o.crest) {
    const s = u / o.crest;
    D = s * s * (3 - 2 * s);
    D *= 0.52 + 0.48 * s;
  } else {
    const s = Math.min(1, (u - o.crest) / (1 - o.crest));
    D = 1 - 0.94 * s * s * (3 - 2 * s);
  }
  // the crest line depends only on the bearing, so the ring builder passes
  // a precomputed per-column value (saves a full crest evaluation per vertex)
  const hc = (crest !== undefined ? crest : crestWall(o, Math.atan2(z, x))) - o.yBase;

  // domain-warped ridged multifractal → buttresses, couloirs & crags
  const rx = x * ROT.c - z * ROT.s;
  const rz = x * ROT.s + z * ROT.c;
  const wf = o.freq * 0.58;
  const wx = rx + o.warp * (fbm(rx * wf + 4.7 + o.seed, rz * wf + 9.2, 3) - 0.47) * 2.0;
  const wz = rz + o.warp * (fbm(rx * wf + 17.3, rz * wf + 2.1 + o.seed, 3) - 0.47) * 2.0;
  let sum = 0, amp = 0.5, f = o.freq, weight = 1, norm = 0;
  for (let i = 0; i < o.oct; i++) {
    let n = noise2(wx * f + o.seed * 3.1 + i * 23.7, wz * f + o.seed * 1.9 + i * 11.3);
    n = 1 - Math.abs(2 * n - 1);
    n *= n;
    n *= weight;
    weight = clamp(n * 2.1, 0, 1);
    sum += n * amp;
    norm += amp;
    f *= 2.07;
    amp *= o.gainAmp || 0.52;
  }
  const ridge = clamp((sum / norm) * 1.16, 0, 1);
  // the crest line keeps to the designed silhouette; the flanks carry more relief
  const flank = 1.0 - 0.50 * D;
  const M = Math.max(0.55, 1 + o.detailAmp * (ridge - 0.5) * 2 * flank);
  return o.yBase + hc * D * M;
}

/** Polar heightfield ring → BufferGeometry with analytic world normals */
function buildRangeGeometry(o) {
  const seg = o.seg, rings = o.rings;
  const cols = seg + 1;
  const RA = new Float32Array(rings + 1);
  const H = new Float32Array((rings + 1) * seg);
  const CA = new Float32Array(seg), SA = new Float32Array(seg), CR = new Float32Array(seg);
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * TAU;
    CA[i] = Math.cos(a); SA[i] = Math.sin(a);
    CR[i] = crestWall(o, a);
  }

  for (let j = 0; j <= rings; j++) {
    const r = o.r0 + (o.r1 - o.r0) * (j / rings);
    RA[j] = r;
    for (let i = 0; i < seg; i++) {
      H[j * seg + i] = rangeHeight(o, CA[i] * r, SA[i] * r, CR[i]);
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
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), o.r1 + 170);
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
  uniform vec3 uFillDir;
  uniform vec3 uFillCol;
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
    // azimuthal coordinate that stays seamless around the full ring
    vec2 ring = dirxz * 34.0 + uSeed;
    vec2 q = P.xz;

    // ---- relief fields: one continuous snow sheet ----------------------
    // Fall-line ribs laid on the unit circle, sheared slowly with height so
    // the ribs lean and merge as they run down the snow face.
    vec2 shA = vec2(h * 0.020, h * 0.011);
    float sA = fbmA(ring + shA);
#ifdef LITE
    // phone-lite path: the same formula as uDetail = 0, but compiled without
    // the detail branches and two faint secondary noise fields — half the
    // per-pixel noise work and a smaller shader for mobile GPU compilers.
    float streak = sA;                               // 0..1
    float emboss = (streak - 0.5) * 0.30;
    float crestLine = 0.0;
#else
    float sB = sA;
    if (uDetail > 0.5) {
      sB = fbmA(ring * 2.35 + vec2(uSeed * 3.7, h * 0.036));
    }
    float streak = sA * 0.55 + sB * 0.45;            // 0..1

    // Lateral slope of the rib field → each rib gets a lit flank and a
    // shadowed flank (sculpted light/shade, plus crisp crest lines).
    float emboss = (streak - 0.5) * 0.30;
    float crestLine = 0.0;
    if (uDetail > 0.5) {
      float e = 0.055;
      float sAx = fbmA(ring + shA + vec2(e, 0.0));
      float sBx = fbmA(ring * 2.35 + vec2(uSeed * 3.7 + e * 2.35, h * 0.036));
      float dS = ((sAx - sA) * 0.55 + (sBx - sB) * 0.45) / e;
      emboss = clamp(dS * 0.20, -0.38, 0.38);
      float crest = 1.0 - smoothstep(0.0, 0.070, abs(streak - 0.74));
      crestLine = crest * crest;
    }
#endif
    float creaseLine = 1.0 - smoothstep(0.0, 0.050, abs(streak - 0.40));   // thin dark couloir lines
    float blotch = fbmA(q * 0.0125 + vec2(h * 0.006, uSeed * 1.3));        // broad soft patches
    float grain = vn(q * 0.21 + vec2(h * 0.17, uSeed));
#ifdef LITE
    float crossLine = 0.0;
    float cloudShade = blotch;
#else
    // faint cross wrinkles sweeping over the face
    float cw = fbmA(q * 0.0105 + vec2(h * 0.024, uSeed * 2.3));
    float crossLine = 1.0 - smoothstep(0.0, 0.055, abs(cw - 0.5));
    // big soft drifting shadow patches
    float cloudShade = fbmA(q * 0.0042 + vec2(uSeed * 5.1, h * 0.003));
#endif

    // ---- snow vs rock: the snow sheet stays unbroken; rock only breaks
    // through where the face is genuinely steep (thin ribs / crag bands) ----
    float slope = N.y;
    float alt = (h - uSnowLine) / uSnowSpan;
    float steep = 1.0 - smoothstep(0.40, 0.78, slope);
    float exposure = smoothstep(0.55, 0.80, blotch + (streak - 0.5) * 0.35);
    float rockField = steep * 0.95 + exposure * 0.22 + creaseLine * steep * 0.30;
    float rock = smoothstep(0.62, 0.86, rockField + (0.5 - blotch) * 0.10);
    rock *= mix(1.0, 0.60, smoothstep(0.30, 0.95, alt));   // high faces stay snow-white

    vec3 rockC = mix(uRockB, uRockA, clamp(blotch * 0.55 + grain * 0.45, 0.0, 1.0));
    rockC *= 0.74 + 0.52 * grain;
    vec3 snowC = uSnowCol * (0.82 + 0.20 * blotch + 0.10 * streak + 0.06 * grain + 0.04 * cloudShade);
    snowC *= 1.0 + emboss;                                 // lit rib flank / shadowed rib flank
    snowC = mix(snowC, snowC * vec3(0.50, 0.60, 0.82), clamp(creaseLine * 0.62 + crossLine * 0.22, 0.0, 1.0));
    snowC += uSnowCol * 0.17 * crestLine;                  // crisp bright crest line
    vec3 albedo = mix(snowC, rockC, rock);

    // ---- moonlight + soft sky-glow key + ambient -----------------------
    float ndl = dot(N, uMoonDir);
    float wrap = clamp((ndl + 0.20) / 1.20, 0.0, 1.0);
    float nfl = dot(N, uFillDir);
    float fill = clamp((nfl + 0.12) / 1.12, 0.0, 1.0);
    float skyW = 0.5 + 0.5 * N.y;
    // broad cool shadow pooling in the hollows of the snow face
    float hollow = clamp(0.66 + 0.34 * smoothstep(0.25, 0.92, N.y)
                       + 0.24 * (streak - 0.5) + 0.22 * (cloudShade - 0.5), 0.42, 1.10);
    vec3 light = (uMoonCol * (0.10 + 0.90 * wrap * wrap)
               + uFillCol * (0.10 + 0.90 * fill * fill)
               + uSkyCol * (0.22 + 0.78 * skyW)) * hollow;
    // per-pixel groove shading between ribs
    float groove = mix(0.88, 1.07, streak);
    vec3 col = albedo * light * groove;

    // faint silver sheen on high snow turned toward the light
    float snowW = 1.0 - rock;
    float sheen = smoothstep(0.55, 0.95, wrap) * snowW * smoothstep(uSnowLine, uSnowLine + uSnowSpan * 1.6, h);
    col += vec3(0.10, 0.13, 0.20) * sheen * (0.35 + 0.65 * max(crestLine, streak * 0.6));
    // snow scatters the sky's glow at grazing angles → soft frosty rim on the ridges
    vec3 V = normalize(cameraPosition - P);
    float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
    col += uSkyCol * snowW * fres * 1.5;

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
  { // foothill ridge in front of the great wall
    key: 'near', seg: 360, rings: 30,
    r0: 140, r1: 310, crest: 0.54, yBase: -5,
    scale: 0.24, shiftDeg: 12, seed: 3.7, freq: 0.028, oct: 3, warp: 9, detailAmp: 0.26, gainAmp: 0.50,
    moon: [0.24, 0.30, 0.47], sky: [0.036, 0.055, 0.130], fill: [0.13, 0.17, 0.29],
    rockA: [0.062, 0.074, 0.112], rockB: [0.024, 0.030, 0.050],
    snow: [0.56, 0.64, 0.84],
    haze: [0.014, 0.029, 0.074], hazeK: 0.0017, mistY: 6, mistH: 12, mistK: 0.88,
    snowLine: 4, snowSpan: 12, snowCover: 0.56, seedF: 1.7,
  },
  { // the great snow wall
    key: 'mid', seg: 800, rings: 68,
    r0: 346, r1: 640, crest: 0.445, yBase: -8,
    scale: 1.0, shiftDeg: 0, seed: 5.3, freq: 0.0125, oct: 4, warp: 28, detailAmp: 0.21, gainAmp: 0.54,
    moon: [0.27, 0.34, 0.53], sky: [0.042, 0.064, 0.142], fill: [0.21, 0.27, 0.43],
    rockA: [0.078, 0.092, 0.140], rockB: [0.032, 0.040, 0.066],
    snow: [0.66, 0.74, 0.93],
    haze: [0.028, 0.054, 0.124], hazeK: 0.00105, mistY: 10, mistH: 18, mistK: 0.62,
    snowLine: 30, snowSpan: 60, snowCover: 0.65, seedF: 4.3,
  },
  { // hazier range beyond the wall
    key: 'far', seg: 520, rings: 44,
    r0: 500, r1: 800, crest: 0.40, yBase: -10,
    scale: 1.12, shiftDeg: -20, seed: 17.9, freq: 0.0085, oct: 4, warp: 34, detailAmp: 0.19, gainAmp: 0.54,
    moon: [0.27, 0.34, 0.53], sky: [0.042, 0.064, 0.142], fill: [0.20, 0.25, 0.40],
    rockA: [0.078, 0.092, 0.140], rockB: [0.032, 0.040, 0.066],
    snow: [0.68, 0.76, 0.94],
    haze: [0.040, 0.072, 0.160], hazeK: 0.00155, mistY: 16, mistH: 24, mistK: 0.66,
    snowLine: 40, snowSpan: 80, snowCover: 0.62, seedF: 8.8,
  },
];

export class Mountains {
  constructor(parent, moonDir, qualityKey = 'high') {
    this.group = new THREE.Group();
    this.group.name = 'MountainRanges';
    parent.add(this.group);
    const md = (moonDir ? moonDir.clone() : new THREE.Vector3(-0.42, 0.5, -0.76)).normalize();
    this.moonDir = md;
    // soft sky-glow key light falling on the snow wall from the aurora side
    this.fillDir = new THREE.Vector3(0.36, 0.52, 0.93).normalize();
    this.layers = [];
    this.qualityKey = qualityKey;
    this.nearDef = LAYERS[0];
    // NOTE: geometry is built lazily via buildNext() / buildAll() — on phones
    // the ranges are streamed in one layer per frame after the loader ends,
    // so they never sit on the critical path to the "进入" button.
  }

  /** True once every range layer has been built */
  get isBuilt() { return this.layers.length >= LAYERS.length; }

  /** Build the next range layer (foothills → great wall → far range). */
  buildNext() {
    const i = this.layers.length;
    if (i >= LAYERS.length) return null;
    const def = LAYERS[i];
    const geo = buildRangeGeometry(def);
    const lite = this.qualityKey === 'low';
    const mat = new THREE.ShaderMaterial({
      defines: lite ? { LITE: 1 } : {},
      uniforms: {
        uMoonDir: { value: this.moonDir },
        uMoonCol: { value: new THREE.Vector3(...def.moon) },
        uFillDir: { value: this.fillDir },
        uFillCol: { value: new THREE.Vector3(...def.fill) },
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
        uDetail: { value: lite ? 0 : 1 },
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
    return mesh;
  }

  /** Build every remaining layer synchronously (used when finishing instantly). */
  buildAll() {
    while (!this.isBuilt) this.buildNext();
    return this;
  }

  /** Terrain height of the near foothill ring (for planting treelines on it) */
  nearHeightAt(x, z) {
    return rangeHeight(this.nearDef, x, z);
  }

  /** Quality scaling: low/medium drop the detail noise (and swap to the lite shader on low) */
  applyQuality(key) {
    this.qualityKey = key;
    const lite = key === 'low';
    const detail = lite ? 0 : 1;
    for (const l of this.layers) {
      const wasLite = !!(l.mat.defines && l.mat.defines.LITE);
      if (wasLite !== lite) {
        l.mat.defines = lite ? { LITE: 1 } : {};
        l.mat.needsUpdate = true;
      }
      l.mat.uniforms.uDetail.value = detail;
    }
  }
}