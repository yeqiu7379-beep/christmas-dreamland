// ============================================================
// Shared material registry — every building shares these so
// merged geometry batches stay small and draw calls stay low.
//
// Phase A2 (realistic material pass):
//   Architecture, ground and snow now use CC0 photo-scanned PBR texture
//   sets (Poly Haven: colour + tangent normal + AO/Roughness/Metal map),
//   sampled through world-space box-projected UVs (see MeshBuilder) so
//   every wall plank / plaster patch / roof slate keeps a consistent
//   real-world scale (metres per tile in mat.userData.worldUV).
//   Signs, windows, rugs, candy stripes … keep their own hand-made UVs.
// ============================================================
import * as THREE from 'three';

export function createMaterials(tex, pbr) {
  const std = (o) => new THREE.MeshStandardMaterial(o);

  /**
   * Photo-scanned PBR material.
   *  slot   key inside pbr (see PbrTextures.js)
   *  opts   colour tint, roughness multiplier (× arm.G), normal strength,
   *         ao intensity, envMapIntensity and tile size in metres
   */
  const pbrMat = (slot, opts = {}) => {
    const s = pbr[slot];
    const {
      color = 0xffffff, roughness = 1.0, metalness = 0.0, normalScale = 1.0,
      ao = 0.75, env = 0.7, tile = 2.0, roughTex = s.rough, ...rest
    } = opts;
    const m = std({
      map: s.map,
      color,
      roughness,
      metalness,
      normalMap: s.normal,
      normalScale: new THREE.Vector2(normalScale, normalScale),
      roughnessMap: roughTex,
      aoMap: s.arm || undefined,
      aoMapIntensity: ao,
      envMapIntensity: env,
      ...rest,
    });
    m.userData.worldUV = tile;
    m.userData.pbrSlot = slot;
    return m;
  };

  // frozen lake ice: ambientCG Ice003 colour + normal + roughness (tiled 3×2 across the lake)
  const iceMap = pbr.ice.map.clone(); iceMap.repeat.set(3, 2); iceMap.needsUpdate = true;
  const iceNormal = pbr.ice.normal.clone(); iceNormal.repeat.set(3, 2); iceNormal.needsUpdate = true;
  const iceRough = pbr.iceRough.rough.clone(); iceRough.repeat.set(3, 2); iceRough.needsUpdate = true;

  // Window light: each tone (warm / bright / dim) comes with five lived-in
  // interior variants (drapes, lamp, tree, bookshelf, lace) that BuildingFactory
  // picks per window, so no two neighbours glow alike.
  const makeWindowSet = (tone, emissive, intensity, color = 0x3a230f) => {
    const base = std({ color, emissive, emissiveIntensity: intensity, emissiveMap: tex.windowGlow, roughness: 0.35 });
    base.userData.winTone = tone;
    const variants = tex.windowInterior.map((t) => std({ color, emissive, emissiveIntensity: intensity * 0.94, emissiveMap: t, roughness: 0.38 }));
    return { base, variants };
  };
  const winWarm = makeWindowSet('warm', 0xffb86c, 1.95, 0x38230f);
  const winBright = makeWindowSet('bright', 0xffcf92, 2.55, 0x38230f);
  const winDim = makeWindowSet('dim', 0xffa356, 0.85, 0x2c1b0d);

  const M = {
    // --- snow & ground ---
    snow: pbrMat('snow', { color: 0xcfdcf3, roughness: 0.95, normalScale: 1.15, ao: 0.6, env: 0.55, tile: 4.6 }),
    snowRoof: pbrMat('snow', { color: 0xe4eeff, roughness: 0.92, normalScale: 0.95, ao: 0.6, env: 0.55, tile: 2.3 }),
    snowBright: pbrMat('snow', { color: 0xf4f8ff, roughness: 0.86, normalScale: 0.6, ao: 0.5, env: 0.6, tile: 1.5 }),
    shore: new THREE.MeshBasicMaterial({ map: tex.shore, transparent: true, opacity: 0.55, depthWrite: false, color: 0xd0dcf4 }),
    ice: new THREE.MeshPhysicalMaterial({
      map: iceMap, color: 0xa9c1ea,
      normalMap: iceNormal, normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: iceRough, roughness: 1.0, metalness: 0.06,
      clearcoat: 0.9, clearcoatRoughness: 0.055, envMapIntensity: 1.35,
    }),
    rock: std({ color: 0x505b70, roughness: 0.95, flatShading: true, bumpMap: tex.snowBump, bumpScale: 0.4 }),
    reed: std({ color: 0x4f4a2b, roughness: 0.92 }),
    cattail: std({ color: 0x5c3a22, roughness: 0.9 }),

    // --- architecture (photo-scanned PBR) ---
    stone: pbrMat('stone', { color: 0xb9c2d8, roughness: 1.0, normalScale: 1.1, env: 0.55, tile: 2.6 }),
    stoneLight: pbrMat('stone', { color: 0xd6deef, roughness: 1.0, normalScale: 0.9, env: 0.55, tile: 2.1 }),
    brick: pbrMat('brick', { color: 0xd4c6be, roughness: 1.0, normalScale: 1.0, env: 0.5, tile: 1.5 }),
    plasterA: pbrMat('plasterA', { color: 0xebe5da, roughness: 1.0, normalScale: 0.9, env: 0.5, tile: 3.8 }),
    plasterB: pbrMat('plasterB', { color: 0xe4d8c4, roughness: 1.0, normalScale: 0.9, env: 0.5, tile: 3.8 }),
    plasterC: pbrMat('plasterC', { color: 0xd3dcee, roughness: 1.0, normalScale: 0.9, env: 0.55, tile: 3.8 }),
    woodDark: pbrMat('woodDark', { color: 0xd8cabc, roughness: 1.0, normalScale: 1.05, env: 0.5, tile: 1.45 }),
    woodMid: pbrMat('woodMid', { color: 0xdccbb4, roughness: 1.0, normalScale: 1.0, env: 0.5, tile: 1.6 }),
    woodLight: pbrMat('woodLight', { color: 0xe6d8c4, roughness: 1.0, normalScale: 0.95, env: 0.5, tile: 1.6 }),
    // roofs: grey slate PBR set tinted by the material colour
    roofSlate: pbrMat('roof', { color: 0x6f82ad, roughness: 0.92, metalness: 0.08, normalScale: 1.15, env: 0.9, tile: 1.9 }),
    roofBurgundy: pbrMat('roof', { color: 0xa85a66, roughness: 0.95, metalness: 0.04, normalScale: 1.15, env: 0.7, tile: 1.9 }),
    roofGreen: pbrMat('roof', { color: 0x55907f, roughness: 0.95, metalness: 0.05, normalScale: 1.15, env: 0.7, tile: 1.9 }),
    roofBrown: pbrMat('roof', { color: 0x94715d, roughness: 0.95, metalness: 0.03, normalScale: 1.15, env: 0.7, tile: 1.9 }),

    // glowing panes: emissiveMap gives each window a layered interior; the
    // base (plain radial glow) is kept for fanlights & doors, the variants
    // are grouped on M.windowVariants below for BuildingFactory's picker.
    windowWarm: winWarm.base,
    windowBright: winBright.base,
    windowDim: winDim.base,
    windowCurtain: winWarm.variants[0],
    windowLamp: winWarm.variants[1],
    windowTree: winWarm.variants[2],
    windowShelf: winWarm.variants[3],
    windowLace: winWarm.variants[4],
    // gift-shop display bay: golden showcase with shelves, gifts & fairy bulbs
    windowShop: std({ color: 0x3a230f, emissive: 0xffc478, emissiveIntensity: 1.5, emissiveMap: tex.windowShop, roughness: 0.34 }),
    windowNight: new THREE.MeshBasicMaterial({ map: tex.windowNight, toneMapped: true }),

    // --- metal & accents ---
    gold: std({ color: 0xdfae55, roughness: 0.27, metalness: 0.92, emissive: 0x2a1a05, emissiveIntensity: 0.7, envMapIntensity: 1.3 }),
    goldGlow: std({ color: 0x6b4a18, emissive: 0xffb54a, emissiveIntensity: 2.3, roughness: 0.35, metalness: 0.6 }),
    iron: std({ color: 0x15171e, roughness: 0.42, metalness: 0.85, envMapIntensity: 1.0 }),
    lampGlass: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.45, 1.72, 0.85), toneMapped: false }),
    lampGlassBlue: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 2.0, 2.8), toneMapped: false }),
    wire: std({ color: 0x0b0d14, roughness: 0.85 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xbfd8ff, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.28, depthWrite: false, envMapIntensity: 1.2 }),

    // --- nature ---
    pine1: std({ map: tex.pineNeedle, color: 0x234f3c, roughness: 0.93, bumpMap: tex.pineNeedle, bumpScale: 0.16 }),
    pine2: std({ map: tex.pineNeedle, color: 0x30664c, roughness: 0.93, bumpMap: tex.pineNeedle, bumpScale: 0.16 }),
    pine3: std({ map: tex.pineNeedle, color: 0x1c4234, roughness: 0.93, bumpMap: tex.pineNeedle, bumpScale: 0.16 }),
    pineFar: std({ color: 0xffffff, roughness: 1.0 }),
    trunk: pbrMat('bark', { color: 0x9a8b7d, roughness: 1.0, normalScale: 1.25, ao: 0.75, env: 0.35, tile: 1.15 }),
    // real fir twig cards (Poly Haven fir_tree_01 atlas, re-graded to a deep neutral pine green):
    firBough: std({
      map: pbr.fir.map, color: 0xf5f6ea,
      normalMap: pbr.fir.normal, normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: pbr.fir.arm, roughness: 0.96, metalness: 0.0,
      aoMap: pbr.fir.arm, aoMapIntensity: 0.35,
      // faint self-coloured fill (fake translucency) so shaded needles stay deep green under the cool moonlight
      emissive: 0xffffff, emissiveMap: pbr.fir.map, emissiveIntensity: 0.24,
      alphaTest: 0.42, side: THREE.DoubleSide, envMapIntensity: 0.2,
    }),
    // matching depth material so the alpha-cut twigs cast proper lacy shadows
    firDepth: new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking, map: pbr.fir.map, alphaTest: 0.42, side: THREE.DoubleSide,
    }),
    snowBough: pbrMat('snow', {
      color: 0xf3f2ef, roughness: 0.88, normalScale: 0.8, ao: 0.5, env: 0.35, tile: 1.6,
      // faint neutral fill so snow on the boughs stays moonlit white instead of sinking into violet shadow
      emissive: 0x35322e, emissiveIntensity: 0.5,
    }),
    firCore: std({ map: tex.pineNeedle, color: 0x0c1f17, roughness: 1.0, bumpMap: tex.pineNeedle, bumpScale: 0.2 }),
    // distant forest: vertex colours × instance colour (deep teal fir tones) + pale snow shoulders
    firFar: std({ color: 0xffffff, roughness: 1.0, vertexColors: true }),
    firFarSnow: std({ color: 0xc9d9f0, roughness: 0.95, vertexColors: true }),

    // --- fabrics & interiors ---
    redFabric: std({ color: 0x7c2029, roughness: 0.88 }),
    scarlet: std({ color: 0xa62730, roughness: 0.9 }),
    greenFabric: std({ color: 0x204736, roughness: 0.88 }),
    holly: std({ color: 0x1c4a34, roughness: 0.85 }),
    creamFabric: std({ color: 0xd8c8a8, roughness: 0.9 }),
    leather: std({ color: 0x5a2a22, roughness: 0.66 }),
    rug: std({ map: tex.rug, roughness: 0.96, bumpMap: tex.rug, bumpScale: 0.06 }),
    woodFloor: pbrMat('woodMid', { color: 0xd2b898, roughness: 0.68, normalScale: 0.95, ao: 0.8, env: 0.7, tile: 2.5 }),
    woodWall: pbrMat('woodMid', { color: 0xd6bfa4, roughness: 0.95, normalScale: 0.95, ao: 0.8, env: 0.4, tile: 1.8 }),
    woodCeil: pbrMat('woodDark', { color: 0xcdb59b, roughness: 0.97, normalScale: 1.0, ao: 0.85, env: 0.35, tile: 2.0 }),
    darkStone: pbrMat('stone', { color: 0x3a3f4f, roughness: 1.0, normalScale: 1.0, ao: 0.6, env: 0.4, tile: 1.2 }),
    ember: std({ color: 0x2a0d04, emissive: 0xff5a1a, emissiveIntensity: 1.15, roughness: 0.9 }),
    candle: std({ color: 0x7a6a50, emissive: 0xffcf80, emissiveIntensity: 1.8, roughness: 0.6 }),
    stripe: std({ map: tex.stripe, roughness: 0.7 }),
    candy: std({ map: tex.stripe, roughness: 0.35, metalness: 0.05 }),
    book1: std({ color: 0x6a2c2c, roughness: 0.85 }),
    book2: std({ color: 0x2c4a63, roughness: 0.85 }),
    book3: std({ color: 0x5a6b38, roughness: 0.85 }),

    // --- toys & gifts ---
    toyRed: std({ color: 0x9a2a30, roughness: 0.55 }),
    toyGreen: std({ color: 0x25553f, roughness: 0.55 }),
    toyBlue: std({ color: 0x2c4b86, roughness: 0.5 }),
    toyGold: std({ color: 0xd0a04c, roughness: 0.35, metalness: 0.65, envMapIntensity: 1.2 }),
    toyCream: std({ color: 0xe4d6bc, roughness: 0.6 }),
    giftWrapWhite: std({ color: 0xffffff, roughness: 0.45, metalness: 0.15 }),
  };

  // interior variants per window tone (see addWindow in BuildingFactory)
  M.windowVariants = { warm: winWarm.variants, bright: winBright.variants, dim: winDim.variants };

  return M;
}