// ============================================================
// Shared material registry — every building shares these so
// merged geometry batches stay small and draw calls stay low.
// ============================================================
import * as THREE from 'three';

export function createMaterials(tex) {
  const std = (o) => new THREE.MeshStandardMaterial(o);

  const M = {
    // --- snow & ground ---
    snow: std({ color: 0xd3e0f6, roughness: 0.92, metalness: 0.0, bumpMap: tex.snowBump, bumpScale: 0.5 }),
    snowRoof: std({ color: 0xe6efff, roughness: 0.86, metalness: 0.0 }),
    snowBright: std({ color: 0xf2f7ff, roughness: 0.8 }),
    shore: new THREE.MeshBasicMaterial({ map: tex.shore, transparent: true, opacity: 0.9, depthWrite: false, color: 0xdce8ff }),
    ice: new THREE.MeshPhysicalMaterial({
      map: tex.ice, color: 0xa9c8ff, roughness: 0.07, metalness: 0.3,
      clearcoat: 1.0, clearcoatRoughness: 0.05, envMapIntensity: 0.4,
    }),
    rock: std({ color: 0x505b70, roughness: 0.95, flatShading: true }),
    reed: std({ color: 0x4f4a2b, roughness: 0.92 }),
    cattail: std({ color: 0x5c3a22, roughness: 0.9 }),

    // --- architecture ---
    stone: std({ map: tex.stone, color: 0xa9b0c2, roughness: 0.95 }),
    stoneLight: std({ map: tex.stone, color: 0xc9d0e0, roughness: 0.9 }),
    brick: std({ map: tex.brick, color: 0xc9b2aa, roughness: 0.92 }),
    plasterA: std({ map: tex.plasterA, roughness: 0.9 }),
    plasterB: std({ map: tex.plasterB, roughness: 0.9 }),
    plasterC: std({ map: tex.plasterC, roughness: 0.9 }),
    woodDark: std({ map: tex.woodDark, color: 0xc8b8a8, roughness: 0.82 }),
    woodMid: std({ map: tex.woodMid, color: 0xc9b8a4, roughness: 0.8 }),
    woodLight: std({ map: tex.woodLight, color: 0xd8c8b4, roughness: 0.78 }),
    roofSlate: std({ color: 0x222a3e, roughness: 0.62, metalness: 0.15 }),
    roofBurgundy: std({ color: 0x56212a, roughness: 0.7, metalness: 0.05 }),
    roofGreen: std({ color: 0x1f443c, roughness: 0.68, metalness: 0.08 }),
    roofBrown: std({ color: 0x3d2c24, roughness: 0.76 }),

    windowWarm: std({ color: 0x3a230f, emissive: 0xffb055, emissiveIntensity: 1.9, roughness: 0.35 }),
    windowBright: std({ color: 0x3a230f, emissive: 0xffc878, emissiveIntensity: 2.7, roughness: 0.3 }),
    windowDim: std({ color: 0x2c1b0d, emissive: 0xff9c4a, emissiveIntensity: 0.75, roughness: 0.4 }),
    windowNight: new THREE.MeshBasicMaterial({ map: tex.windowNight, toneMapped: true }),

    // --- metal & accents ---
    gold: std({ color: 0xd8a349, roughness: 0.3, metalness: 0.92, emissive: 0x2a1a05, emissiveIntensity: 0.7 }),
    goldGlow: std({ color: 0x6b4a18, emissive: 0xffc45e, emissiveIntensity: 1.85, roughness: 0.35, metalness: 0.6 }),
    iron: std({ color: 0x15171e, roughness: 0.48, metalness: 0.8 }),
    lampGlass: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.45, 1.72, 0.85), toneMapped: false }),
    lampGlassBlue: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 2.0, 2.8), toneMapped: false }),
    wire: std({ color: 0x0b0d14, roughness: 0.85 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xbfd8ff, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.28, depthWrite: false }),

    // --- nature ---
    pine1: std({ color: 0x17392a, roughness: 0.95 }),
    pine2: std({ color: 0x214a36, roughness: 0.95 }),
    pine3: std({ color: 0x123026, roughness: 0.95 }),
    pineFar: std({ color: 0xffffff, roughness: 1.0 }),
    trunk: std({ map: tex.woodDark, color: 0x8d7f72, roughness: 0.95 }),

    // --- fabrics & interiors ---
    redFabric: std({ color: 0x7c2029, roughness: 0.88 }),
    scarlet: std({ color: 0xa62730, roughness: 0.9 }),
    greenFabric: std({ color: 0x204736, roughness: 0.88 }),
    holly: std({ color: 0x1c4a34, roughness: 0.85 }),
    creamFabric: std({ color: 0xd8c8a8, roughness: 0.9 }),
    leather: std({ color: 0x5a2a22, roughness: 0.66 }),
    rug: std({ map: tex.rug, roughness: 0.96 }),
    woodFloor: std({ map: tex.woodFloor, roughness: 0.62, color: 0xc9b6a2 }),
    woodWall: std({ map: tex.woodWall, roughness: 0.86, color: 0xc9b6a0 }),
    woodCeil: std({ map: tex.woodCeil, roughness: 0.88, color: 0xbca892 }),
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