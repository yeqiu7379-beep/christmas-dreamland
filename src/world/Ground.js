// ============================================================
// Ground — snow terrain, plaza, snow roads, frozen lake & dock.
// ============================================================
import * as THREE from 'three';
import { LAYOUT } from './Layout.js';
import { smoothstep, fbm, mulberry32, clamp } from '../core/Utils.js';
import { MeshBuilder } from './MeshBuilder.js';
import { placeLocal as place, UNIT_GEO as G } from './BuildingFactory.js';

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

export class Ground {
  constructor(scene, M, tex) {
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
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      let y = terrainHeight(x, z);
      // tiny snow relief inside the village (kept off the plaza/roads level)
      const r = Math.hypot(x, z);
      if (r > 15) y += (fbm(x * 0.35, z * 0.35, 2) - 0.5) * 0.08;
      pos.setY(i, y);
    }
    geo.computeVertexNormals();
    const terrain = new THREE.Mesh(geo, M.snow);
    terrain.receiveShadow = true;
    terrain.castShadow = false;
    this.group.add(terrain);
    this.terrain = terrain;

    // ---------- plaza ----------
    // wet slate cobbles (glossy, per roughnessMap) dusted with snow (rough)
    const plazaMat = new THREE.MeshStandardMaterial({
      map: tex.plaza, roughnessMap: tex.plazaRough, roughness: 1.0, metalness: 0.16, color: 0xeaf1ff,
      bumpMap: tex.plaza, bumpScale: 0.55,
    });
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(LAYOUT.plazaRadius, 72), plazaMat);
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.y = 0.06;
    plaza.receiveShadow = true;
    this.group.add(plaza);
    // snow curb ring
    const curb = new THREE.Mesh(new THREE.RingGeometry(LAYOUT.plazaRadius, LAYOUT.plazaRadius + 0.75, 72), M.snowRoof);
    curb.rotation.x = -Math.PI / 2;
    curb.position.y = 0.055;
    curb.receiveShadow = true;
    this.group.add(curb);

    // ---------- snow roads ----------
    const roadTex = tex.path.clone();
    roadTex.needsUpdate = true;
    roadTex.repeat.set(1, 4.2);
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex, roughness: 0.4, metalness: 0.06, color: 0xdde7fb,
      bumpMap: tex.snowBump, bumpScale: 0.6,
    });
    for (const r of LAYOUT.roads) {
      const road = new THREE.Mesh(new THREE.PlaneGeometry(r.width, r.end - r.start + 1.5), roadMat);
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