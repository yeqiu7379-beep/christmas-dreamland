// ============================================================
// PbrTextures — decodes the embedded CC0 photo-scanned textures
// (see src/assets/pbrData.js) into ready-to-use three.js textures.
// Every texture is loaded from a data URL (Image.decode under the
// hood), so it works from GitHub Pages, a local server and the
// single-file offline build alike.
// ============================================================
import * as THREE from 'three';

const LOADER = new THREE.TextureLoader();

/**
 * Fetch a big data module while reporting real download progress (0..1),
 * then evaluate it from a blob URL. Falls back to the bundler-inlined
 * module (single-file build / offline file://) whenever streaming is not
 * possible.
 */
async function importAssetModule(relUrl, fallback, onBytes) {
  try {
    if (typeof fetch !== 'function' || typeof ReadableStream === 'undefined' || (typeof location !== 'undefined' && location.protocol === 'file:')) {
      throw new Error('streaming unavailable');
    }
    const res = await fetch(new URL(relUrl, import.meta.url));
    if (!res.ok) throw new Error('http ' + res.status);
    const total = Number(res.headers.get('content-length')) || 0;
    const reader = res.body && res.body.getReader ? res.body.getReader() : null;
    let text;
    if (reader) {
      const chunks = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        got += value.length;
        if (onBytes) onBytes(total ? Math.min(0.99, got / total) : 0.5);
      }
      text = await new Blob(chunks).text();
    } else {
      text = await res.text();
    }
    if (onBytes) onBytes(1);
    const url = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
    try { return await import(url); } finally { URL.revokeObjectURL(url); }
  } catch (e) {
    // offline / single-file build: the module is already inlined by the bundler
    return fallback();
  }
}

function loadOne(url, { srgb = false, aniso = 8, name = '', clamp = false } = {}) {
  return new Promise((resolve, reject) => {
    LOADER.load(
      url,
      (t) => {
        t.name = name;
        t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.anisotropy = aniso;
        t.generateMipmaps = true;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.magFilter = THREE.LinearFilter;
        t.needsUpdate = true;
        resolve(t);
      },
      undefined,
      (e) => reject(new Error('texture decode failed: ' + name + ' ' + (e && e.message ? e.message : '')))
    );
  });
}

/**
 * Load every embedded PBR set.
 * All decodes are kicked off at once (instead of set-by-set) so the browser
 * can decode images in parallel — on phones this alone halves the wait.
 * @param {number} maxAnisotropy renderer.capabilities.getMaxAnisotropy()
 * @param {(ratio:number)=>void} [onProgress] 0..1
 */
export async function loadPbrTextures(maxAnisotropy = 8, onProgress, onDownload) {
  // The photo-scanned sets are multi-megabyte data modules: import them lazily
  // so the page's module graph (and the loading bar) starts immediately on
  // slow mobile networks instead of blocking on these downloads first.
  // both files stream in parallel; keep the overall download figure monotonic
  let dlMax = 0;
  const report = (v) => { if (v > dlMax) { dlMax = v; if (onDownload) onDownload(dlMax); } };
  const [pbrMod, treeMod] = await Promise.all([
    importAssetModule('../assets/pbrData.js', () => import('../assets/pbrData.js?v=mxxgmrqc'), (r) => report(r * 0.9)),
    importAssetModule('../assets/treeData.js', () => import('../assets/treeData.js?v=mxxgmrqc'), (r) => report(0.9 + r * 0.1)),
  ]);
  const PBR_SETS = pbrMod.PBR_SETS;
  const PBR_HDRI = pbrMod.PBR_HDRI;
  const FIR_ATLAS = treeMod.FIR_ATLAS;
  const aniso = Math.max(1, Math.min(8, maxAnisotropy || 1));
  const slots = Object.keys(PBR_SETS);
  let total = 4; // hdri + 3 fir maps
  for (const slot of slots) {
    const s = PBR_SETS[slot];
    total += (s.diff ? 1 : 0) + (s.nor ? 1 : 0) + (s.arm ? 1 : 0) + (s.rough ? 1 : 0);
  }
  let done = 0;
  const tick = () => { done++; if (onProgress) onProgress(done / total); };
  const jobs = [];
  const pbr = {};

  for (const slot of slots) {
    const s = PBR_SETS[slot];
    const entry = {};
    pbr[slot] = entry;
    if (s.diff) jobs.push(loadOne(s.diff, { srgb: true, aniso, name: slot + '_diff' }).then((t) => { entry.map = t; tick(); }));
    if (s.nor) jobs.push(loadOne(s.nor, { srgb: false, aniso, name: slot + '_nor' }).then((t) => { entry.normal = t; tick(); }));
    if (s.arm) jobs.push(loadOne(s.arm, { srgb: false, aniso, name: slot + '_arm' }).then((t) => { entry.arm = t; entry.rough = t; tick(); }));
    if (s.rough) jobs.push(loadOne(s.rough, { srgb: false, aniso, name: slot + '_rough' }).then((t) => { entry.rough = t; tick(); }));
  }
  // night sky equirect (deep midnight-blue graded) — used for scene.environment IBL
  jobs.push(loadOne(PBR_HDRI, { srgb: true, aniso: 1, name: 'night_hdri' }).then((t) => {
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    pbr.hdri = t;
    tick();
  }));
  // real fir twig atlas (Poly Haven fir_tree_01, CC0): RGBA cutout colour + normal + arm
  const fir = {};
  pbr.fir = fir;
  jobs.push(loadOne(FIR_ATLAS.map, { srgb: true, aniso, name: 'fir_atlas_map', clamp: true }).then((t) => { fir.map = t; tick(); }));
  jobs.push(loadOne(FIR_ATLAS.normal, { srgb: false, aniso, name: 'fir_atlas_nor', clamp: true }).then((t) => { fir.normal = t; tick(); }));
  jobs.push(loadOne(FIR_ATLAS.arm, { srgb: false, aniso, name: 'fir_atlas_arm', clamp: true }).then((t) => { fir.arm = t; tick(); }));

  await Promise.all(jobs);
  if (onProgress) onProgress(1);
  return pbr;
}

/** Build a PMREM environment map from the night-sky HDRI */
export function buildEnvironment(renderer, hdriTexture) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromEquirectangular(hdriTexture);
  pmrem.dispose();
  return rt;
}