// ============================================================
// Shared material registry — every building shares these so
// merged geometry batches stay small and draw calls stay low.
// Phase A: realistic materials (wood grain, ashlar stone, kiln brick,
// weathered shingles, frosted needles, wet plaza, glowing panes …)
// ============================================================
import * as THREE from 'three';

export function createMaterials(tex) {
  const std = (o) => new THREE.MeshStandardMaterial(o);

  const M = {
    // --- snow & ground ---
    snow: std({ color: 0xd6e2f7, roughness: 0.88, metalness: 0.0, bumpMap: tex.snowBump, bumpScale: 0.78 }),
    snowRoof: std({ color: 0xe7f0ff, roughness: 0.84, metalness: 0.0, bumpMap: tex.snowBump, bumpScale: 0.45 }),
    snowBright: std({ color: 0xf2f7ff, roughness: 0.78, bumpMap: tex.snowBump, bumpScale: 0.3 }),
    shore: new THREE.MeshBasicMaterial({ map: tex.shore, transparent: true, opacity: 0.9, depthWrite: false, color: 0xdce8ff }),
    ice: new THREE.MeshPhysicalMaterial({
      map: tex.ice, color: 0xaecbff, roughness: 0.065, metalness: 0.3,
      bumpMap: tex.ice, bumpScale: 0.05,
      clearcoat: 1.0, clearcoatRoughness: 0.045, envMapIntensity: 0.5,
    }),
    rock: std({ color: 0x505b70, roughness: 0.95, flatShading: true, bumpMap: tex.snowBump, bumpScale: 0.4 }),
    reed: std({ color: 0x4f4a2b, roughness: 0.92 }),
    cattail: std({ color: 0x5c3a22, roughness: 0.9 }),

    // --- architecture ---
    stone: std({ map: tex.stone, color: 0x7a839e, roughness: 0.93, bumpMap: tex.stone, bumpScale: 0.18 }),
    stoneLight: std({ map: tex.stone, color: 0x919cba, roughness: 0.88, bumpMap: tex.stone, bumpScale: 0.14 }),
    brick: std({ map: tex.brick, color: 0xcbb6ae, roughness: 0.9, bumpMap: tex.brick, bumpScale: 0.16 }),
    plasterA: std({ map: tex.plasterA, roughness: 0.88, bumpMap: tex.plasterA, bumpScale: 0.05 }),
    plasterB: std({ map: tex.plasterB, roughness: 0.88, bumpMap: tex.plasterB, bumpScale: 0.05 }),
    plasterC: std({ map: tex.plasterC, roughness: 0.88, bumpMap: tex.plasterC, bumpScale: 0.05 }),
    woodDark: std({ map: tex.woodDark, color: 0xd2c2b2, roughness: 0.8, bumpMap: tex.woodDark, bumpScale: 0.16 }),
    woodMid: std({ map: tex.woodMid, color: 0xd4c2ae, roughness: 0.78, bumpMap: tex.woodMid, bumpScale: 0.16 }),
    woodLight: std({ map: tex.woodLight, color: 0xe0d0bc, roughness: 0.76, bumpMap: tex.woodLight, bumpScale: 0.14 }),
    // roofs: grayscale shingle texture is tinted by the material colour
    roofSlate: std({ map: tex.shingle, color: 0x3d4a6b, roughness: 0.5, metalness: 0.2, bumpMap: tex.shingle, bumpScale: 0.22 }),
    roofBurgundy: std({ map: tex.shingle, color: 0x99404f, roughness: 0.62, metalness: 0.08, bumpMap: tex.shingle, bumpScale: 0.22 }),
    roofGreen: std({ map: tex.shingle, color: 0x3d7a6c, roughness: 0.6, metalness: 0.1, bumpMap: tex.shingle, bumpScale: 0.22 }),
    roofBrown: std({ map: tex.shingle, color: 0x6e5245, roughness: 0.68, metalness: 0.05, bumpMap: tex.shingle, bumpScale: 0.22 }),

    // glowing panes: emissiveMap gives each window a warm core and dimmer corners
    windowWarm: std({ color: 0x3a230f, emissive: 0xffb055, emissiveIntensity: 2.3, emissiveMap: tex.windowGlow, roughness: 0.35 }),
    windowBright: std({ color: 0x3a230f, emissive: 0xffc878, emissiveIntensity: 3.3, emissiveMap: tex.windowGlow, roughness: 0.3 }),
    windowDim: std({ color: 0x2c1b0d, emissive: 0xff9c4a, emissiveIntensity: 0.9, emissiveMap: tex.windowGlow, roughness: 0.4 }),
    windowNight: new THREE.MeshBasicMaterial({ map: tex.windowNight, toneMapped: true }),

    // --- metal & accents ---
    gold: std({ color: 0xdfae55, roughness: 0.27, metalness: 0.92, emissive: 0x2a1a05, emissiveIntensity: 0.7 }),
    goldGlow: std({ color: 0x6b4a18, emissive: 0xffc45e, emissiveIntensity: 1.85, roughness: 0.35, metalness: 0.6 }),
    iron: std({ color: 0x15171e, roughness: 0.42, metalness: 0.85 }),
    lampGlass: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.45, 1.72, 0.85), toneMapped: false }),
    lampGlassBlue: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 2.0, 2.8), toneMapped: false }),
    wire: std({ color: 0x0b0d14, roughness: 0.85 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xbfd8ff, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.28, depthWrite: false }),

    // --- nature ---
    pine1: std({ map: tex.pineNeedle, color: 0x234f3c, roughness: 0.93, bumpMap: tex.pineNeedle, bumpScale: 0.16 }),
    pine2: std({ map: tex.pineNeedle, color: 0x30664c, roughness: 0.93, bumpMap: tex.pineNeedle, bumpScale: 0.16 }),
    pine3: std({ map: tex.pineNeedle, color: 0x1c4234, roughness: 0.93, bumpMap: tex.pineNeedle, bumpScale: 0.16 }),
    pineFar: std({ color: 0xffffff, roughness: 1.0 }),
    trunk: std({ map: tex.woodDark, color: 0x8d7f72, roughness: 0.95, bumpMap: tex.woodDark, bumpScale: 0.2 }),

    // --- fabrics & interiors ---
    redFabric: std({ color: 0x7c2029, roughness: 0.88 }),
    scarlet: std({ color: 0xa62730, roughness: 0.9 }),
    greenFabric: std({ color: 0x204736, roughness: 0.88 }),
    holly: std({ color: 0x1c4a34, roughness: 0.85 }),
    creamFabric: std({ color: 0xd8c8a8, roughness: 0.9 }),
    leather: std({ color: 0x5a2a22, roughness: 0.66 }),
    rug: std({ map: tex.rug, roughness: 0.96, bumpMap: tex.rug, bumpScale: 0.06 }),
    woodFloor: std({ map: tex.woodFloor, roughness: 0.56, color: 0xcdbaa6, bumpMap: tex.woodFloor, bumpScale: 0.1 }),
    woodWall: std({ map: tex.woodWall, roughness: 0.84, color: 0xcdbaa4, bumpMap: tex.woodWall, bumpScale: 0.12 }),
    woodCeil: std({ map: tex.woodCeil, roughness: 0.86, color: 0xc0ac96, bumpMap: tex.woodCeil, bumpScale: 0.12 }),
    darkStone: std({ color: 0x1c1a1c, roughness: 0.95 }),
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
    toyGold: std({ color: 0xd0a04c, roughness: 0.35, metalness: 0.65 }),
    toyCream: std({ color: 0xe4d6bc, roughness: 0.6 }),
    giftWrapWhite: std({ color: 0xffffff, roughness: 0.45, metalness: 0.15 }),
  };

  return M;
}