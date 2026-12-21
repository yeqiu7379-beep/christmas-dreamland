// ============================================================
// Ground — snow terrain, plaza, snow roads, frozen lake & dock.
// ============================================================
import * as THREE from 'three';
import { LAYOUT } from './Layout.js?v=mxxgmrqc';
import { smoothstep, fbm, mulberry32, clamp } from '../core/Utils.js?v=mxxgmrqc';
import { MeshBuilder } from './MeshBuilder.js?v=mxxgmrqc';
import { placeLocal as place, UNIT_GEO as G } from './BuildingFactory.js?v=mxxgmrqc';

const LAKE = LAYOUT.lake;

/** Height of the snow terrain (hills outside the village, carved lake bed) */
export function terrainHeight(x, z) {
  const r = Math.hypot(x, z);
  let h = 0;
  const k = smoothstep(44, 96, r);
  h += k * (2.5 + 10.5 * fbm(x * 0.021 + 4.1, z * 0.021 + 1.7, 4));
  h += smoothstep(118, 132, r) * 5;
  const ex = (x - LAKE.x) / (LAKE.rx * 1.12), ez = (z - LAKE.z) / (LAKE.rz * 1.12);
  h -= 0.6 * smoothstep(1.15, 0.78, ex * ex + ez * ez);
  return h;
}

/** Height the player's camera focus should follow (walkable ice counts as ground) */
export function walkHeight(x, z) {
  const ex = (x - LAKE.x) / LAKE.rx, ez = (z - LAKE.z) / LAKE.rz;
  if (ex * ex + ez * ez < 1.0) return 0.07;
  return terrainHeight(x, z);
}

/** Snow blanket mask for the plaza overlay (uv 0..1 spans the overlay disc).
 *  Most of the square lies under a deep snow blanket; only a few beaten patches of wet
 *  cobbles stay exposed — around the tree foot, along the busiest paths to the doors and
 *  where the wind swept the snow aside — so the lamps still glint on wet stone.
 *  Feathered to zero at the disc edge so no hard circular seam ever shows. */
function plazaSnowMask(size = 512, seed = 311) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const rnd = mulberry32(seed);
  // a few "trampled clear" lanes radiating from the tree toward the doors
  const lanes = [];
  for (let i = 0; i < 4; i++) lanes.push({ a: rnd() * Math.PI * 2, w: 0.1 + rnd() * 0.07, r0: 0.14 + rnd() * 0.08 });
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * 2 - 1, ny = (y / size) * 2 - 1;
      const r = Math.hypot(nx, ny);          // 1.0 = plaza rim (overlay radius = R + 0.3 m)
      const ang = Math.atan2(ny, nx);
      // organic noisy edges: big drift shapes, fine scallops, broad coverage variation
      const n1 = fbm(nx * 3.4 + 11.3, ny * 3.4 - 4.7, 3) - 0.5;
      const n2 = fbm(nx * 9.0 - 2.2, ny * 9.0 + 6.1, 2) - 0.5;
      const n3 = fbm(nx * 1.7 + 3.3, ny * 1.7 + 8.4, 2) - 0.5;
      // 1) beaten clearing wrapping the tree foot — wet cobbles show near the stone ring
      const bare = smoothstep(0.47, 0.21, r + n1 * 0.28 + n2 * 0.06);
      // 2) footpaths trampled out to the four doors
      let lane = 0;
      for (const L of lanes) {
        let da = Math.abs(ang - L.a); if (da > Math.PI) da = Math.PI * 2 - da;
        const w = L.w * (0.40 + 0.80 * smoothstep(0.2, 0.85, r));
        lane = Math.max(lane, smoothstep(w, w * 0.25, da + n2 * 0.08) * smoothstep(L.r0, L.r0 + 0.14, r) * (1 - smoothstep(0.86, 0.97, r)));
      }
      // 3) a few small bare patches where the wind swept the snow aside
      const patches = smoothstep(0.54, 0.70, fbm(nx * 2.6 - 5.6, ny * 2.6 + 1.9, 3) + n3 * 0.55)
        * smoothstep(0.30, 0.46, r) * (1 - smoothstep(0.80, 0.95, r));
      // how much wet stone stays exposed at this point
      const exposed = clamp(Math.max(bare, lane * 0.92, patches * 0.9), 0, 1);
      // snow everywhere else; keep a faint frost dusting inside the clearings
      let a = Math.max(1.0 - exposed, 0.06 + 0.04 * smoothstep(0.25, 0.8, r));
      // solid snow collar right at the plaza rim so the cobble disc edge is fully hidden
      a = Math.max(a, smoothstep(0.915, 0.96, r));
      // feather out to nothing just past the rim (over the open terrain snow, no step)
      a *= 1.0 - smoothstep(0.985, 1.0, r);
      a = clamp(a, 0, 1);
      const i = (y * size + x) * 4;
      // three.js alphaMap reads the GREEN channel (not the alpha channel),
      // so store the snow amount as a greyscale colour.
      const g = Math.round(a * 255);
      d[i] = g; d[i + 1] = g; d[i + 2] = g; d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function cloneTiled(t, rx, ry) {
  const c = t.clone();
  c.wrapS = c.wrapT = THREE.RepeatWrapping;
  c.repeat.set(rx, ry);
  c.needsUpdate = true;
  return c;
}

export class Ground {
  constructor(scene, M, tex, pbr, opts = {}) {
    this.group = new THREE.Group();
    this.group.name = 'Ground';
    scene.add(this.group);
    const rnd = mulberry32(77);

    // ---------- far ground plane (fills the horizon under the fog) ----------
    const far = new THREE.Mesh(
      new THREE.CircleGeometry(700, 48),
      new THREE.MeshBasicMaterial({ color: 0x0d1730, fog: true })
    );
    far.rotation.x = -Math.PI / 2;
    far.position.y = -0.4;
    this.group.add(far);

    // ---------- terrain ----------
    const size = 264, seg = 132;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const tuv = geo.attributes.uv;
    const snowTile = (M.snow.userData && M.snow.userData.worldUV) || 4.5;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      let y = terrainHeight(x, z);
      // tiny snow relief inside the village (kept off the plaza/roads level)
      const r = Math.hypot(x, z);
      if (r > 15) y += (fbm(x * 0.35, z * 0.35, 2) - 0.5) * 0.08;
      pos.setY(i, y);
      // photo-scanned snow tiles at a constant real-world scale (metres per tile)
      tuv.setXY(i, x / snowTile, z / snowTile);
    }
    geo.computeVertexNormals();
    const terrain = new THREE.Mesh(geo, M.snow);
    terrain.receiveShadow = true;
    terrain.castShadow = false;
    this.group.add(terrain);
    this.terrain = terrain;

    // ---------- plaza ----------
    // wet photo-scanned cobbles: real colour + normal + baked wet roughness map
    const R = LAYOUT.plazaRadius;
    const cob = pbr.cobble;
    const cobTile = 3.7;
    const cobRep = (R * 2) / cobTile;
    const plazaMat = new THREE.MeshStandardMaterial({
      map: cloneTiled(cob.map, cobRep, cobRep),
      normalMap: cloneTiled(cob.normal, cobRep, cobRep),
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughnessMap: cloneTiled(pbr.cobbleWet.rough, cobRep, cobRep),
      roughness: 1.0,
      metalness: 0.12,
      color: 0xb6c2da,
      aoMap: cloneTiled(cob.arm, cobRep, cobRep),
      aoMapIntensity: 0.8,
      envMapIntensity: 0.95,
    });
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(R, 72), plazaMat);
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.y = 0.06;
    plaza.receiveShadow = true;
    this.group.add(plaza);
    this.plaza = plaza;

    // gilded inlay rings sunk just under the snow dusting
    const inlayMat = new THREE.MeshStandardMaterial({
      color: 0xd4a858, metalness: 0.55, roughness: 0.42, emissive: 0x3a2408, emissiveIntensity: 0.75, envMapIntensity: 1.3,
    });
    for (const [r0, r1] of [[8.05, 8.13], [8.32, 8.37], [12.19, 12.26]]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 120), inlayMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.066;
      ring.receiveShadow = true;
      this.group.add(ring);
    }

    // snow creeping in from the plaza rim onto the wet cobbles (no hard curb ring any more)
    const ovR = R + 0.3;
    const ovRep = (ovR * 2) / ((M.snowRoof.userData && M.snowRoof.userData.worldUV) || 2.3);
    const mask = plazaSnowMask(opts.maskSize || 512);   // soft alpha mask — 256 px is indistinguishable once stretched over the plaza
    const overlayMat = new THREE.MeshStandardMaterial({
      map: cloneTiled(pbr.snow.map, ovRep, ovRep),
      normalMap: cloneTiled(pbr.snow.normal, ovRep, ovRep),
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: cloneTiled(pbr.snow.rough, ovRep, ovRep),
      roughness: 0.93,
      color: 0xcfdcf3,
      aoMap: cloneTiled(pbr.snow.arm, ovRep, ovRep),
      aoMapIntensity: 0.6,
      alphaMap: mask,
      transparent: true,
      depthWrite: false,
      envMapIntensity: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const overlay = new THREE.Mesh(new THREE.CircleGeometry(ovR, 72), overlayMat);
    overlay.rotation.x = -Math.PI / 2;
    overlay.position.y = 0.072;
    overlay.receiveShadow = true;
    overlay.renderOrder = 1;
    this.group.add(overlay);
    this.plazaSnow = overlay;

    // ---------- snow roads (trampled, slightly icier snow track) ----------
    const roadMat = new THREE.MeshStandardMaterial({
      map: pbr.snow.map,
      normalMap: pbr.snow.normal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: pbr.snow.rough,
      roughness: 0.66,
      metalness: 0.04,
      color: 0xa9bbe0,
      envMapIntensity: 1.0,
    });
    const roadTile = 2.9;
    for (const r of LAYOUT.roads) {
      const rw = r.width, rl = r.end - r.start + 1.5;
      const rg = new THREE.PlaneGeometry(rw, rl);
      const ruv = rg.attributes.uv;
      for (let i = 0; i < ruv.count; i++) ruv.setXY(i, ruv.getX(i) * (rw / roadTile), ruv.getY(i) * (rl / roadTile));
      ruv.needsUpdate = true;
      const road = new THREE.Mesh(rg, roadMat);
      road.rotation.x = -Math.PI / 2;
      road.rotation.z = Math.atan2(-r.x, -r.z); // align the road length with its radial direction
      road.position.set(r.x, 0.045, r.z);
      road.receiveShadow = true;
      this.group.add(road);
    }

    // ---------- frozen lake ----------
    const iceGeo = new THREE.CircleGeometry(1, 72);
    const ice = new THREE.Mesh(iceGeo, M.ice);
    ice.rotation.x = -Math.PI / 2;
    ice.scale.set(LAKE.rx, LAKE.rz, 1);
    ice.position.set(LAKE.x, 0.06, LAKE.z);
    ice.receiveShadow = true;
    this.group.add(ice);
    this.ice = ice;

    // frosty shore ring
    const shore = new THREE.Mesh(new THREE.PlaneGeometry(LAKE.rx * 2.64, LAKE.rz * 2.64), M.shore);
    shore.rotation.x = -Math.PI / 2;
    shore.position.set(LAKE.x, 0.085, LAKE.z);
    shore.renderOrder = 1;
    this.group.add(shore);

    // icy rim where the frozen lake meets the bank
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(0.948, 1.0, 96),
      new THREE.MeshBasicMaterial({ color: 0x9cc4ff, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
    );
    rim.rotation.x = -Math.PI / 2;
    rim.scale.set(LAKE.rx, LAKE.rz, 1);
    rim.position.set(LAKE.x, 0.075, LAKE.z);
    rim.renderOrder = 1;
    this.group.add(rim);

    // twinkling frost crystals on the ice
    const sparkGeo = new THREE.BufferGeometry();
    const sp = [];
    for (let i = 0; i < 170; i++) {
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * 0.93;
      sp.push(LAKE.x + Math.cos(a) * rr * LAKE.rx, 0.11, LAKE.z + Math.sin(a) * rr * LAKE.rz);
    }
    sparkGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.iceSparkMat = new THREE.PointsMaterial({
      map: tex.dot, color: 0xcfe4ff, size: 0.42, sizeAttenuation: true, transparent: true,
      opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    this.iceSpark = new THREE.Points(sparkGeo, this.iceSparkMat);
    this.group.add(this.iceSpark);

    // ---------- wooden dock & rowboat ----------
    const b = new MeshBuilder();
    const D = LAYOUT.dock;
    const len = D.zEnd - D.zStart, midZ = (D.zStart + D.zEnd) / 2;
    const planks = Math.round(len / 0.62);
    for (let i = 0; i < planks; i++) {
      const z = D.zStart + (i + 0.5) * (len / planks);
      b.add(i % 3 === 0 ? M.woodMid : M.woodLight, G.box, [D.x, D.y, z], [0, (i % 2 ? 1 : -1) * 0.012, 0], [D.width + (i % 2 ? 0.1 : 0), 0.1, len / planks - 0.05]);
    }
    for (const sz of [-1, 1]) {
      b.add(M.woodDark, G.box, [D.x + sz * (D.width / 2 - 0.14), D.y - 0.14, midZ], [0, 0, 0], [0.16, 0.2, len]);
    }
    for (const [px, pz, ph] of [[-1, D.zStart + 0.6, 1.25], [1, D.zStart + 0.6, 1.25], [-1, midZ, 1.1], [1, midZ, 1.1], [-1, D.zEnd - 0.4, 1.15], [1, D.zEnd - 0.4, 1.15]]) {
      b.add(M.woodDark, G.cyl, [D.x + px * (D.width / 2 + 0.02), D.y - 0.45 + ph / 2, pz], [0, 0, 0], [0.11, ph + 0.9, 0.11]);
      b.add(M.snowRoof, G.cyl, [D.x + px * (D.width / 2 + 0.02), D.y - 0.45 + ph + 0.06, pz], [0, 0, 0], [0.15, 0.1, 0.15]);
    }
    // snow patches on the deck
    for (let i = 0; i < 5; i++) {
      b.add(M.snowRoof, G.box, [D.x + (rnd() - 0.5) * 1.5, D.y + 0.07, D.zStart + 1 + rnd() * (len - 2)], [0, rnd(), 0], [0.5 + rnd() * 0.5, 0.05, 0.3 + rnd() * 0.3]);
    }
    // rowboat moored beside the dock
    const bx = D.x - 2.3, bz = midZ + 1.2;
    b.add(M.woodMid, G.sphere, [bx, 0.16, bz], [0, 0.25, 0], [0.78, 0.36, 2.05]);
    b.add(M.woodDark, G.sphere, [bx, 0.22, bz], [0, 0.25, 0], [0.66, 0.3, 1.9]);
    b.add(M.woodLight, G.box, [bx, 0.4, bz - 0.45], [0, 0.25, 0], [1.2, 0.07, 0.28]);
    b.add(M.woodLight, G.box, [bx, 0.4, bz + 0.55], [0, 0.25, 0], [1.25, 0.07, 0.28]);
    b.add(M.woodLight, G.box, [bx + 0.45, 0.42, bz + 0.05], [0.5, 0.25, 0.4], [0.06, 0.06, 2.4]);
    b.add(M.snowRoof, G.sphere, [bx, 0.42, bz + 1.35], [0, 0.25, 0], [0.5, 0.14, 0.6]);
    const dockGroup = b.build({ castShadow: true, receiveShadow: true, name: 'Dock' });
    this.group.add(dockGroup);

    // low ice-boundary snow mounds will be added by Decorations (instanced)
  }

  update(dt, t) {
    // gentle twinkle of frost crystals
    this.iceSparkMat.opacity = 0.5 + 0.3 * Math.sin(t * 1.6) * Math.sin(t * 0.47 + 1.0);
    this.iceSparkMat.size = 0.36 + 0.1 * Math.sin(t * 2.1);
  }
}