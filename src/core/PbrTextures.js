// ============================================================
// PbrTextures — decodes the embedded CC0 photo-scanned textures
// (see src/assets/pbrData.js) into ready-to-use three.js textures.
// Every texture is loaded from a data URL (Image.decode under the
// hood), so it works from GitHub Pages, a local server and the
// single-file offline build alike.
// ============================================================
import * as THREE from 'three';
import { PBR_SETS, PBR_HDRI } from '../assets/pbrData.js';
import { FIR_ATLAS } from '../assets/treeData.js';

function loadOne(url, { srgb = false, aniso = 8, name = '', clamp = false } = {}) {
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(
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
 * @param {number} maxAnisotropy renderer.capabilities.getMaxAnisotropy()
 * @param {(ratio:number)=>void} [onProgress] 0..1
 */
export async function loadPbrTextures(maxAnisotropy = 8, onProgress) {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy || 1));
  const slots = Object.keys(PBR_SETS);
  const total = slots.length * 3 + 2 + 3;
  let done = 0;
  const tick = () => { done++; if (onProgress) onProgress(done / total); };

  const pbr = {};
  // run in small batches so the browser can paint the loading bar between decodes
  for (const slot of slots) {
    const s = PBR_SETS[slot];
    const jobs = [];
    const entry = {};
    if (s.diff) jobs.push(loadOne(s.diff, { srgb: true, aniso, name: slot + '_diff' }).then((t) => { entry.map = t; tick(); }));
    if (s.nor) jobs.push(loadOne(s.nor, { srgb: false, aniso, name: slot + '_nor' }).then((t) => { entry.normal = t; tick(); }));
    if (s.arm) jobs.push(loadOne(s.arm, { srgb: false, aniso, name: slot + '_arm' }).then((t) => { entry.arm = t; entry.rough = t; tick(); }));
    if (s.rough) jobs.push(loadOne(s.rough, { srgb: false, aniso, name: slot + '_rough' }).then((t) => { entry.rough = t; tick(); }));
    await Promise.all(jobs);
    pbr[slot] = entry;
  }
  // night sky equirect (deep midnight-blue graded) — used for scene.environment IBL
  const hdri = await loadOne(PBR_HDRI, { srgb: true, aniso: 1, name: 'night_hdri' });
  hdri.mapping = THREE.EquirectangularReflectionMapping;
  hdri.wrapS = THREE.RepeatWrapping;
  hdri.wrapT = THREE.ClampToEdgeWrapping;
  pbr.hdri = hdri;
  tick();
  // real fir twig atlas (Poly Haven fir_tree_01, CC0): RGBA cutout colour + normal + arm
  const fir = {};
  fir.map = await loadOne(FIR_ATLAS.map, { srgb: true, aniso, name: 'fir_atlas_map', clamp: true });
  tick();
  fir.normal = await loadOne(FIR_ATLAS.normal, { srgb: false, aniso, name: 'fir_atlas_nor', clamp: true });
  tick();
  fir.arm = await loadOne(FIR_ATLAS.arm, { srgb: false, aniso, name: 'fir_atlas_arm', clamp: true });
  tick();
  pbr.fir = fir;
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