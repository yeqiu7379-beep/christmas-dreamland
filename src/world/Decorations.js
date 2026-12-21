// ============================================================
// Decorations — street lamps, fairy-light strings, snow piles,
// fences, snowmen, benches, lake reeds, pines, distant forest,
// snowy mountains, chimney smoke, lamp halos, light pools and
// sparkling snow glints.
// ============================================================
import * as THREE from 'three';
import { LAYOUT } from './Layout.js';
import { MeshBuilder } from './MeshBuilder.js';
import { placeLocal as place, UNIT_GEO as G } from './BuildingFactory.js';
import { terrainHeight } from './Ground.js';
import { makeSmallFir, makeFarFirGeometry } from './FirBuilder.js';
import { mulberry32, TAU, fbm, clamp, smoothstep } from '../core/Utils.js';
import { SKYLINE_DATA, SKYLINE_META } from '../assets/skylineData.js';

const D = Math.PI / 180;
const LAKE = LAYOUT.lake;

export class Decorations {
  constructor(scene, M, tex, smokePoints = []) {
    this.group = new THREE.Group();
    this.group.name = 'Decorations';
    scene.add(this.group);
    this.colliders = [];
    this.rnd = mulberry32(555);
    const rnd = this.rnd;
    const lampLightMat = M.lampGlass;
    const cone4 = new THREE.ConeGeometry(1, 1, 4);
    this.lampFoci = [];
    const poolList = []; // { x, z, r, color:[r,g,b], y }

    // ============================================================
    // 1. Street lamps (stone plinth, turned shaft, wrought-iron
    //    lantern, wreath, icicles, snow cap)
    // ============================================================
    const lb = new MeshBuilder();
    const addLamp = (x, z, h = 1, idx = 0) => {
      const base = { x, y: 0, z };
      const P = (mat, geo, lx, ly, lz, sx, sy, sz, rx = 0, ry = 0, rz = 0) => place(lb, mat, geo, base, 0, lx, ly, lz, sx, sy, sz, rx, ry, rz);
      // octagonal stone plinth + iron collar + snow
      P(M.stone, G.cylLow, 0, 0.13, 0, 0.54, 0.26, 0.54);
      P(M.stoneLight, G.cylLow, 0, 0.3, 0, 0.44, 0.1, 0.44);
      P(M.snowRoof, G.cylLow, 0, 0.4, 0, 0.46, 0.08, 0.46);
      P(M.iron, G.cylLow, 0, 0.52, 0, 0.3, 0.3, 0.3);
      P(M.gold, G.cylLow, 0, 0.7, 0, 0.34, 0.07, 0.34);
      // shaft: thick base tube + slender upper pole + gold collars
      P(M.iron, G.cyl, 0, 1.2, 0, 0.105, 1.05, 0.105);
      P(M.iron, G.cyl, 0, 2.7 * h, 0, 0.072, 3.0 * h, 0.072);
      P(M.gold, G.cyl, 0, 1.72, 0, 0.15, 0.085, 0.15);
      P(M.gold, G.cyl, 0, 4.06 * h, 0, 0.165, 0.1, 0.165);
      // lantern: base plate, frame, glass, corner ribs, top plate
      P(M.iron, G.box, 0, 4.2 * h, 0, 0.64, 0.08, 0.64);
      P(M.gold, G.box, 0, 4.25 * h, 0, 0.68, 0.03, 0.68);
      for (const [fx, fz] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) {
        P(M.iron, G.box, fx, 4.58 * h, fz, 0.06, 0.7 * h, 0.06);
        // icicles under the lantern corners
        P(M.snowBright, G.cone, fx * 1.04, 4.05 * h, fz * 1.04, 0.042, 0.2 + ((idx + (fx > 0 ? 1 : 0)) % 3) * 0.09, 0.042, Math.PI, 0, 0);
      }
      P(lampLightMat, G.box, 0, 4.58 * h, 0, 0.46, 0.64 * h, 0.46);
      P(M.iron, G.box, 0, 4.96 * h, 0, 0.66, 0.08, 0.66);
      // roof + snow + finial spike
      P(M.iron, cone4, 0, 5.16 * h, 0, 0.68, 0.38, 0.68, 0, Math.PI / 4, 0);
      P(M.snowRoof, cone4, 0, 5.32 * h, 0, 0.56, 0.27, 0.56, 0, Math.PI / 4, 0);
      P(M.gold, G.sphere, 0, 5.52 * h, 0, 0.085, 0.085, 0.085);
      P(M.gold, G.cone, 0, 5.67 * h, 0, 0.042, 0.24, 0.042);
      // hanging ring under the roof corner
      P(M.gold, G.torus, 0, 5.04 * h, 0.36, 0.09, 0.09, 0.09);
      // wreath on an iron bracket, alternating sides (not on the short dock lamps)
      if (h > 0.9) {
        const ws = idx % 2 ? 1 : -1;
        const wy = 3.05 * h;
        P(M.iron, G.box, ws * 0.22, wy + 0.32, 0, 0.34, 0.04, 0.04);
        P(M.gold, G.sphere, ws * 0.42, wy + 0.32, 0, 0.042, 0.042, 0.042);
        P(M.pine1, G.torus, ws * 0.5, wy, 0, 0.24, 0.24, 0.34, 0, Math.PI / 2, 0);
        P(M.holly, G.torus, ws * 0.5, wy, 0, 0.165, 0.165, 0.3, 0, Math.PI / 2, 0);
        P(M.scarlet, G.box, ws * 0.5, wy - 0.25, 0.03, 0.16, 0.13, 0.06, 0, 0, 0.78);
        P(M.scarlet, G.box, ws * 0.5 - 0.08, wy - 0.19, 0.03, 0.14, 0.11, 0.06, 0, 0, -0.6);
        P(M.snowRoof, G.sphere, ws * 0.5, wy + 0.2, 0, 0.05, 0.16, 0.09);
      }
      this.colliders.push({ x, z, r: 0.6 });
      const focus = new THREE.Vector3(x, 4.58 * h, z);
      this.lampFoci.push(focus);
      poolList.push({ x, z, r: h > 0.9 ? 7.6 : 5.6, color: [0.62, 0.36, 0.17], y: 0.065 });
    };
    LAYOUT.lamps.forEach((l, i) => addLamp(l.x, l.z, 1, i));
    LAYOUT.dockLamps.forEach((l, i) => addLamp(l.x, l.z, 0.86, i + 20));
    this.lampTops = LAYOUT.lamps.map((l) => new THREE.Vector3(l.x, 5.0, l.z));
    this.group.add(lb.build({ castShadow: true, receiveShadow: true, name: 'Lamps' }));

    // warm halo around every lantern (single additive Points draw call)
    {
      const hg = new THREE.BufferGeometry().setFromPoints(this.lampFoci);
      this.lampHaloMat = new THREE.PointsMaterial({
        map: tex.glow, color: new THREE.Color(1.0, 0.7, 0.38), size: 4.6, sizeAttenuation: true,
        transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending,
        fog: false, toneMapped: false,
      });
      this.lampHalo = new THREE.Points(hg, this.lampHaloMat);
      this.lampHalo.frustumCulled = false;
      this.lampHalo.renderOrder = 3;
      this.group.add(this.lampHalo);
    }

    // warm pools of light on the plaza, roads and doorsteps (instanced additive decals)
    {
      const spec = LAYOUT.specials;
      const toWorld = (sp, lx, lz) => {
        const c = Math.cos(sp.rot), s = Math.sin(sp.rot);
        return { x: sp.x + lx * c + lz * s, z: sp.z - lx * s + lz * c };
      };
      const doors = [
        { ...toWorld(spec.workshop, 0, 6.2), r: 9.5, color: [0.5, 0.3, 0.14] },
        { ...toWorld(spec.giftshop, -2.85, 6.4), r: 9.0, color: [0.55, 0.34, 0.16] },
        { ...toWorld(spec.giftshop, 1.2, 5.6), r: 8.0, color: [0.42, 0.26, 0.12] },
        { ...toWorld(spec.cabin, 0, 6.6), r: 8.5, color: [0.5, 0.28, 0.12] },
      ];
      for (const d of doors) poolList.push({ ...d, y: 0.085 });
      const n = poolList.length;
      const pg = new THREE.PlaneGeometry(1, 1);
      const pm = new THREE.MeshBasicMaterial({
        map: tex.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        toneMapped: false, fog: false,
      });
      this.pools = new THREE.InstancedMesh(pg, pm, n);
      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      poolList.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(p.r * 2, p.r * 2, 1);
        dummy.updateMatrix();
        this.pools.setMatrixAt(i, dummy.matrix);
        this.pools.setColorAt(i, col.setRGB(p.color[0], p.color[1], p.color[2]));
      });
      this.pools.instanceMatrix.needsUpdate = true;
      this.pools.instanceColor.needsUpdate = true;
      this.pools.renderOrder = 1;
      this.pools.frustumCulled = false;
      this.group.add(this.pools);
    }

    // soft glow pool of the hero tree (driven by the tree's light state)
    {
      const tg = new THREE.PlaneGeometry(1, 1);
      const tm = new THREE.MeshBasicMaterial({
        map: tex.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        toneMapped: false, fog: false, color: new THREE.Color(0, 0, 0),
      });
      this.treePool = new THREE.Mesh(tg, tm);
      this.treePool.rotation.x = -Math.PI / 2;
      this.treePool.position.set(0, 0.095, 0);
      this.treePool.scale.set(46, 46, 1);
      this.treePool.renderOrder = 1;
      this.group.add(this.treePool);
    }

    // ============================================================
    // 2. Fairy-light strings (instanced bulbs + sagging cables)
    // ============================================================
    const wireB = new MeshBuilder();
    const bulbPos = [];
    const addString = (a, b, sag, bulbs, radius = 0.024) => {
      const mid = a.clone().add(b).multiplyScalar(0.5);
      mid.y -= sag;
      const curve = new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone());
      let tube = new THREE.TubeGeometry(curve, 20, radius, 5, false);
      if (tube.index) tube = tube.toNonIndexed();
      for (const name of Object.keys(tube.attributes)) {
        if (!['position', 'normal', 'uv'].includes(name)) tube.deleteAttribute(name);
      }
      wireB.addRaw(M.wire, tube);
      for (let i = 0; i < bulbs; i++) {
        const u = (i + 0.5) / bulbs;
        const p = curve.getPoint(u);
        p.y -= 0.09;
        bulbPos.push(p);
      }
    };
    // ring strings between neighbouring plaza lamps
    for (let i = 0; i < this.lampTops.length; i++) {
      const a = this.lampTops[i], b = this.lampTops[(i + 1) % this.lampTops.length];
      addString(a, b, 1.15, 15);
    }
    // radial strings from the hero tree down to every plaza lamp
    const treeAnchorY = 12.4;
    for (let idx = 0; idx < this.lampTops.length; idx++) {
      const lamp = this.lampTops[idx];
      const dir = new THREE.Vector3(lamp.x, 0, lamp.z).normalize();
      const a = new THREE.Vector3(dir.x * 1.45, treeAnchorY, dir.z * 1.45);
      addString(a, lamp, 1.7, 17, 0.02);
    }
    // rope lights along the dock handrails
    {
      const Dk = LAYOUT.dock;
      for (const sx of [-1, 1]) {
        const rx = Dk.x + sx * (Dk.width / 2 + 0.02);
        const p0 = new THREE.Vector3(rx, 1.26, Dk.zStart + 0.6);
        const p1 = new THREE.Vector3(rx, 1.12, (Dk.zStart + Dk.zEnd) / 2);
        const p2 = new THREE.Vector3(rx, 1.17, Dk.zEnd - 0.4);
        addString(p0, p1, 0.16, 7, 0.014);
        addString(p1, p2, 0.16, 8, 0.014);
      }
    }
    this.group.add(wireB.build({ castShadow: false, receiveShadow: false, name: 'LightCables' }));

    // bulbs (instanced, HDR warm colours)
    const strandBulbGeo = new THREE.SphereGeometry(0.085, 12, 8);
    const strandBulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.strandBulbs = new THREE.InstancedMesh(strandBulbGeo, strandBulbMat, bulbPos.length);
    this.strandBulbs.frustumCulled = false;
    const palette = [0xffc36a, 0xffe0a8, 0xff9d4a, 0xffd27a];
    this.strandData = [];
    const dm = new THREE.Object3D();
    bulbPos.forEach((p, i) => {
      dm.position.copy(p);
      dm.scale.setScalar(0.8 + rnd() * 0.32);
      dm.updateMatrix();
      this.strandBulbs.setMatrixAt(i, dm.matrix);
      this.strandBulbs.setColorAt(i, new THREE.Color(0, 0, 0));
      const c = new THREE.Color(palette[Math.floor(rnd() * palette.length)]);
      this.strandData.push({ phase: rnd() * TAU, r: c.r, g: c.g, b: c.b });
    });
    this.strandBulbs.instanceMatrix.needsUpdate = true;
    this.strandBulbs.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.strandBulbs);

    // ============================================================
    // 3. Snow piles (instanced, flattened icosahedrons)
    // ============================================================
    const pileGeo = new THREE.IcosahedronGeometry(1, 3);
    const pp = pileGeo.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i);
      const n = 1 + 0.055 * Math.sin(x * 4.1 + y * 2.6) * Math.sin(z * 3.9 + 1.3);
      pp.setXYZ(i, x * n, Math.max(y, -0.2) * n, z * n);
    }
    pileGeo.computeVertexNormals();
    const pileSpots = [];
    const benchDegs = [0, 90, 180, 270];
    // plaza rim drifts (kept clear of the benches)
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU + 0.12 + (rnd() - 0.5) * 0.12;
      const deg = ((a * 180 / Math.PI) % 360 + 360) % 360;
      if (benchDegs.some((bd) => Math.min(Math.abs(deg - bd), 360 - Math.abs(deg - bd)) < 12)) continue;
      const r = 15.4 + rnd() * 1.4;
      pileSpots.push([Math.cos(a) * r, Math.sin(a) * r, 0.95 + rnd() * 0.7, 0.3 + rnd() * 0.22]);
    }
    // along road edges
    for (const road of LAYOUT.roads) {
      const dx = Math.cos(road.deg * D), dz = Math.sin(road.deg * D);
      const px = -dz, pz = dx;
      for (let k = 0; k < 9; k++) {
        const s = 16 + rnd() * 28, off = (rnd() > 0.5 ? 1 : -1) * (road.width / 2 + 0.9 + rnd() * 1.2);
        pileSpots.push([dx * s + px * off, dz * s + pz * off, 0.9 + rnd() * 0.9, 0.28 + rnd() * 0.22]);
      }
    }
    // lake shore drifts
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + rnd() * 0.1;
      const rx = LAKE.rx * (1.02 + rnd() * 0.07), rz = LAKE.rz * (1.02 + rnd() * 0.07);
      const x = LAKE.x + Math.cos(a) * rx, z = LAKE.z + Math.sin(a) * rz;
      if (Math.abs(x - LAYOUT.dock.x) < 2.4 && z < LAYOUT.dock.zStart + 1.5) continue;
      pileSpots.push([x, z, 1.15 + rnd() * 1.0, 0.3 + rnd() * 0.22]);
    }
    // by the hero tree base
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.3;
      pileSpots.push([Math.cos(a) * 6.6, Math.sin(a) * 6.6, 1.05 + rnd() * 0.65, 0.24 + rnd() * 0.16]);
    }
    this.piles = new THREE.InstancedMesh(pileGeo, M.snow, pileSpots.length);
    this.piles.castShadow = true;
    this.piles.receiveShadow = true;
    pileSpots.forEach(([x, z, sx, sy], i) => {
      const h = terrainHeight(x, z);
      dm.position.set(x, h + sy * 0.06 - (Math.hypot(x, z) < 15 ? 0.02 : 0), z);
      dm.rotation.set(0, rnd() * TAU, 0);
      dm.scale.set(sx, sy, sx * (0.7 + rnd() * 0.5));
      dm.updateMatrix();
      this.piles.setMatrixAt(i, dm.matrix);
    });
    this.piles.instanceMatrix.needsUpdate = true;
    this.group.add(this.piles);

    // ============================================================
    // 4. Wooden fences along the roads
    // ============================================================
    const fb = new MeshBuilder();
    for (const road of LAYOUT.roads) {
      const dx = Math.cos(road.deg * D), dz = Math.sin(road.deg * D);
      const px = -dz, pz = dx;
      for (const side of [-1, 1]) {
        const off = side * (road.width / 2 + 0.55);
        for (let s = 22; s < 46; s += 2.4) {
          const cx = dx * s + px * off, cz = dz * s + pz * off;
          if (Math.hypot(cx - LAKE.x, cz - LAKE.z) < 13.5) continue;
          const h = terrainHeight(cx, cz);
          // weathered posts with a slight lean for a hand-built feel
          const lean = ((Math.round(s * 10) % 5) - 2) * 0.012;
          fb.add(M.woodDark, G.box, [cx, h + 0.52, cz], [lean, road.deg * D, lean * 0.6], [0.14, 1.05, 0.14]);
          fb.add(M.snowRoof, G.box, [cx, h + 1.08, cz], [0, road.deg * D, 0], [0.2, 0.09, 0.2]);
          fb.add(M.snowRoof, G.cone, [cx, h + 1.18, cz], [0, road.deg * D + 0.6, 0], [0.1, 0.14, 0.1]);
          const nx = dx * 1.2, nz = dz * 1.2;
          for (const ry of [0.4, 0.8]) {
            fb.add(M.woodMid, G.box, [cx + nx, h + ry, cz + nz], [0, -road.deg * D, 0], [2.4, 0.09, 0.06]);
          }
          fb.add(M.snowRoof, G.box, [cx + nx, h + 0.88, cz + nz], [0, -road.deg * D, 0], [2.3, 0.06, 0.1]);
        }
      }
    }
    // tidy little garden fences beside the houses would crowd the roads — skipped
    this.group.add(fb.build({ castShadow: true, receiveShadow: true, name: 'Fences' }));

    // ============================================================
    // 5. Near pines — real fir models baked from the twig atlas (2 variants,
    //    instanced) standing on snow mounds, with warm gold tips
    // ============================================================
    const nearSpots = [
      [18, 20.5, 1.1], [63, 20.8, 0.95], [79, 21.2, 1.15], [118, 20.6, 1.0], [151, 20.9, 1.2],
      [171, 21.0, 0.95], [197, 20.8, 1.1], [239, 21.0, 1.0], [259, 20.6, 1.2], [284, 19.2, 1.0],
      [322, 20.9, 1.1], [346, 21.2, 0.95], [30, 41.5, 1.4], [160, 41.0, 1.5], [300, 41.5, 1.35],
      [12, 41.0, 1.2],
    ];
    const pb = new MeshBuilder();
    const firPack = [makeSmallFir(0), makeSmallFir(1)];
    const firBuckets = [[], []];
    {
      const q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3();
      const AX_Y = new THREE.Vector3(0, 1, 0);
      nearSpots.forEach(([deg, r, s], k) => {
        const x = Math.cos(deg * D) * r, z = Math.sin(deg * D) * r;
        const h = terrainHeight(x, z);
        const base = { x, y: h, z };
        // snow mound hugging the roots
        place(pb, M.snow, G.sphere, base, 0, 0, 0.04, 0, 1.3 * s, 0.24 * s, 1.3 * s);
        place(pb, M.trunk, G.cyl, base, 0, 0, 0.72 * s, 0, 0.2 * s, 1.45 * s, 0.2 * s);
        // a little warm gold tip on top of each near pine
        place(pb, M.goldGlow, G.sphere, base, 0, 0, 5.62 * s, 0, 0.075 * s, 0.09 * s, 0.075 * s);
        q.setFromAxisAngle(AX_Y, rnd() * TAU);
        pos.set(x, h, z);
        scl.set(s, s * (0.95 + rnd() * 0.14), s);
        firBuckets[k % 2].push(new THREE.Matrix4().compose(pos, q, scl));
        this.colliders.push({ x, z, r: 0.8 * s });
      });
      for (let v = 0; v < 2; v++) {
        const list = firBuckets[v];
        const fm = new THREE.InstancedMesh(firPack[v].foliage, M.firBough, list.length);
        list.forEach((mat, i) => fm.setMatrixAt(i, mat));
        fm.instanceMatrix.needsUpdate = true;
        fm.castShadow = true; fm.receiveShadow = true; fm.frustumCulled = false;
        fm.customDepthMaterial = M.firDepth;
        const sm = new THREE.InstancedMesh(firPack[v].snow, M.snowBough, list.length);
        list.forEach((mat, i) => sm.setMatrixAt(i, mat));
        sm.instanceMatrix.needsUpdate = true;
        sm.castShadow = false; sm.receiveShadow = true; sm.frustumCulled = false;
        this.group.add(fm, sm);
      }
    }
    this.group.add(pb.build({ castShadow: true, receiveShadow: true, name: 'NearPines' }));

    // ============================================================
    // 6. Distant fir forest (instanced, two draw calls: needles + snow shoulders)
    // ============================================================
    const farPack = makeFarFirGeometry();
    const farMat = M.firFar;
    const farSnowMat = M.firFarSnow;
    const FAR_N = 260;
    this.farForest = new THREE.InstancedMesh(farPack.green, farMat, FAR_N);
    this.farForest.castShadow = false;
    this.farForest.receiveShadow = false;
    this.farSnow = new THREE.InstancedMesh(farPack.snow, farSnowMat, FAR_N);
    this.farSnow.castShadow = false;
    this.farSnow.receiveShadow = false;
    const cA = new THREE.Color(0x183b29), cB = new THREE.Color(0x0b2320);
    let fi = 0, guard = 0;
    while (fi < FAR_N && guard++ < 4000) {
      const a = rnd() * TAU, r = 52 + Math.pow(rnd(), 0.8) * 58;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const ex = (x - LAKE.x) / (LAKE.rx * 1.25), ez = (z - LAKE.z) / (LAKE.rz * 1.25);
      if (ex * ex + ez * ez < 1.05) continue;
      const y = terrainHeight(x, z) - 0.25;
      const sc = 0.9 + rnd() * 1.3;
      dm.position.set(x, y, z);
      dm.rotation.set(0, rnd() * TAU, 0);
      dm.scale.set(sc * (0.85 + rnd() * 0.3), sc, sc * (0.85 + rnd() * 0.3));
      dm.updateMatrix();
      this.farForest.setMatrixAt(fi, dm.matrix);
      this.farSnow.setMatrixAt(fi, dm.matrix);
      const col = cA.clone().lerp(cB, rnd());
      this.farForest.setColorAt(fi, col);
      this.farSnow.setColorAt(fi, new THREE.Color(0.82 + rnd() * 0.18, 0.86 + rnd() * 0.14, 0.92 + rnd() * 0.08));
      fi++;
    }
    this.farForest.count = fi;
    this.farSnow.count = fi;
    this.farForestMax = fi;
    this.farForest.instanceMatrix.needsUpdate = true;
    this.farSnow.instanceMatrix.needsUpdate = true;
    if (this.farForest.instanceColor) this.farForest.instanceColor.needsUpdate = true;
    if (this.farSnow.instanceColor) this.farSnow.instanceColor.needsUpdate = true;
    this.group.add(this.farForest, this.farSnow);

    // ============================================================
    // 7. Distant snowy mountains — sculpted multi-summit massifs with
    //    wind-scoured snow streaks and moon-facing highlights. Painted
    //    backdrop (unlit, vertex-coloured) so the peaks stay a calm
    //    silhouette near the sky tone, never washed purple by town lights.
    // ============================================================
    {
      const moonAzW = Math.atan2(-0.42, -0.76); // world bearing of the moon
      const mPos = [], mCol = [];
      const _c = new THREE.Color(), _s = new THREE.Color(), _h = new THREE.Color();
      const addMassif = (o) => {
        const { deg, r, h, w, depth = 0.85, seed, seg = 104, rings = 20, snowLine = 0.52, foot = 0.55, dark = 0, crag = 0.12 } = o;
        const cRockLo = o.cRockLo ?? 0x081226, cRockHi = o.cRockHi ?? 0x182d55;
        const cSnowLo = o.cSnowLo ?? 0x24395f, cSnowHi = o.cSnowHi ?? 0x4f6ca2;
        const cHaze = o.cHaze ?? 0x132650, cDark = o.cDark ?? 0x07122c;
        const a0 = deg * D;
        const cx = Math.cos(a0) * r, cz = Math.sin(a0) * r;
        const rot = seed * 1.7;
        // broad ridge crest: gentle main dome + shoulders + ridged alpine notches
        const crest = (aw) => {
          let c = 0.58;
          c += 0.36 * Math.pow(0.5 + 0.5 * Math.cos(aw + seed * 2.2), 1.7);
          c += 0.24 * Math.pow(0.5 + 0.5 * Math.cos(aw * 2.0 + seed * 4.3 + 1.1), 2.0);
          c += 0.11 * Math.pow(0.5 + 0.5 * Math.cos(aw * 3.0 + seed * 6.1), 2.4);
          const jn = fbm(Math.cos(aw) * 6.4 + seed * 3.1, Math.sin(aw) * 6.4 + seed * 1.3, 3);
          const jag = 1 - Math.abs(2 * fbm(Math.cos(aw) * 11.5 + seed, Math.sin(aw) * 11.5 + seed * 2.2, 3) - 1);
          c += (jn - 0.47) * 0.22 + (jag - 0.5) * 0.16;
          // soft-compress the extremes so summits & saddles never flatten into slabs
          if (c > 1.0) c = 1.0 + (c - 1.0) * 0.34;
          if (c < 0.62) c = 0.62 - (0.62 - c) * 0.42;
          return c;
        };
        const P = [];
        for (let j = 0; j <= rings; j++) {
          const t = j / rings;                       // 0 crest → 1 base skirt
          const vf = 1 - t;                          // 0 base → 1 crest
          const row = [];
          for (let i = 0; i <= seg; i++) {
            const a = ((i % seg) / seg) * TAU;
            const aw = a + rot;                      // world bearing of this radial
            const cH = crest(aw);
            // radial reach: elongated spurs, buttresses and crags
            const spur = 1 + 0.18 * Math.sin(aw * 3.0 + seed * 2.9) + 0.09 * Math.sin(aw * 7.0 + seed * 5.3)
              + 0.045 * Math.sin(aw * 13.0 + seed) + 0.028 * Math.sin(aw * 23.0 + seed * 7.7);
            const rg = fbm(Math.cos(aw) * 4.6 + seed, Math.sin(aw) * 4.6 + t * 2.6 + seed * 0.7) - 0.47;
            const fin = 1 - Math.abs(2 * fbm(Math.cos(aw) * 15.0 + seed * 4.2, Math.sin(aw) * 15.0 + t * 4.5 + seed, 3) - 1);
            const rr = Math.pow(t, 0.86) * spur * (0.82 + 0.18 * cH) * (1 + rg * crag * 2.0 + (fin - 0.55) * crag * 0.9);
            const px = cx + Math.cos(a) * rr * w * 0.5;
            const pz = cz + Math.sin(a) * rr * w * 0.5 * depth;
            // profile: rounded alpine ridge, gully ribs & rock fins carved down the fall line
            const gully = (fbm(Math.cos(aw) * 9.0 + seed * 1.7, Math.sin(aw) * 9.0 + t * 1.3 + seed) - 0.47) * crag * 1.5;
            const py = Math.max(0.02, Math.pow(vf, 0.90) * cH * (1 + gully)) * h - 4;
            // ---- vertex colour ----
            const side = 0.5 + 0.5 * Math.cos(aw - moonAzW); // 1 = slope turned toward the moon
            // ridge-facet shading: flanks that drop away from the crest sit in shadow
            const facet = clamp(0.5 + (crest(aw + 0.10) - crest(aw - 0.10)) * 1.9 * Math.min(1, t * 1.7), 0, 1);
            const shade = clamp(side * 0.60 + facet * 0.40, 0, 1);
            const n = fbm(Math.cos(aw) * 2.6 + seed * 1.1, Math.sin(aw) * 2.6 + t * 2.2 + seed);
            const streak = fbm(Math.cos(aw) * 9.5 + seed * 0.7, Math.sin(aw) * 9.5 + t * 0.9, 3);
            const fine = fbm(Math.cos(aw) * 23.0 + seed * 2.3, Math.sin(aw) * 23.0 + t * 6.0 + seed, 2);
            // snow chutes: narrow bright couloirs running down the faces
            const chute = Math.pow(1 - Math.abs(2 * fbm(Math.cos(aw) * 13.0 + seed * 1.9 + t * 0.5, Math.sin(aw) * 13.0 + seed * 0.6, 3) - 1), 2.4);
            const hf = clamp((py + 4) / h, 0, 1.3);
            const sl = snowLine + (n - 0.47) * 0.42 - (streak - 0.47) * 0.34 + (0.5 - shade) * 0.18 - chute * 0.16;
            const snBase = smoothstep(sl, sl + 0.20, hf);
            const litSnow = smoothstep(0.30, 0.76, shade + 0.55 * (streak - 0.47) + 0.25 * (n - 0.47));
            const sn = clamp(snBase * clamp(litSnow + chute * 0.55, 0, 1), 0, 1);
            _c.setHex(cRockLo).lerp(_s.setHex(cRockHi), clamp(shade * 0.66 + 0.26 * n + (hf - 0.5) * 0.26 + 0.12 * (fine - 0.47), 0, 1));
            _s.setHex(cSnowLo).lerp(_h.setHex(cSnowHi), clamp(shade * 0.72 + 0.22 * streak + 0.34 * chute + 0.10 * fine, 0, 1));
            _c.lerp(_s, sn);
            _c.lerp(_h.setHex(cDark), 0.20 + 0.10 * (0.5 - shade));
            if (dark > 0) _c.lerp(_h.setHex(cDark), clamp(dark + 0.12 * (fine - 0.47), 0, 1));
            // moonlight rim on the upper snow faces turned toward the moon
            const rim = smoothstep(0.60, 0.95, hf) * Math.max(0, side - 0.35) * sn;
            _c.lerp(_h.setRGB(0.66, 0.78, 0.96), rim * 0.16);
            // atmospheric haze: melt the foot of the slope into horizon mist
            _c.lerp(_h.setHex(cHaze), 0.10 + (1 - smoothstep(0.0, foot, vf)) * 0.84);
            row.push([px, py, pz, _c.r, _c.g, _c.b]);
          }
          P.push(row);
        }
        const tri = (A, B, C) => {
          mPos.push(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2]);
          mCol.push(A[3], A[4], A[5], B[3], B[4], B[5], C[3], C[4], C[5]);
        };
        for (let j = 0; j < rings; j++) {
          for (let i = 0; i < seg; i++) {
            const A = P[j][i], B = P[j][i + 1], C = P[j + 1][i], D2 = P[j + 1][i + 1];
            tri(A, B, C); tri(B, D2, C);
          }
        }
      };
      // broad snow-dusted massifs: low, soft, hazy foothill ridges in front of the
      // photo-realistic skyline ranges (never competing snow pyramids)
      const mtnDefs = [
        [200, 276, 38, 250], [230, 286, 33, 220], [257, 280, 42, 280], [284, 290, 36, 240],
        [308, 278, 31, 210], [332, 284, 41, 270], [357, 278, 29, 205], [22, 284, 36, 236],
        [60, 290, 42, 282], [110, 286, 38, 250], [150, 280, 33, 220], [176, 286, 41, 264],
      ];
      mtnDefs.forEach(([deg, r, h, w], i) => addMassif({ deg, r, h, w, depth: 0.74 + rnd() * 0.16, seed: 1.3 + i * 1.37, snowLine: 0.62 + rnd() * 0.05 }));
      // lower, darker foothill ridges in front for depth
      for (let i = 0; i < 10; i++) {
        addMassif({
          deg: 8 + i * 36 + (rnd() - 0.5) * 12, r: 186 + rnd() * 22, h: 22 + rnd() * 14, w: 160 + rnd() * 60,
          depth: 0.72 + rnd() * 0.18, seed: 21.4 + i * 2.11, seg: 72, rings: 13, snowLine: 0.66, foot: 0.55, dark: 0.5, crag: 0.10,
          cRockLo: 0x0c1a3a, cRockHi: 0x1d3766, cSnowLo: 0x385489, cSnowHi: 0x7090c2, cHaze: 0x1a3363,
        });
      }
      const mg = new THREE.BufferGeometry();
      mg.setAttribute('position', new THREE.Float32BufferAttribute(mPos, 3));
      mg.setAttribute('color', new THREE.Float32BufferAttribute(mCol, 3));
      const mtnMesh = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
      mtnMesh.name = 'Mountains';
      this.group.add(mtnMesh);

      // ---- photo-derived realistic skylines (night-graded RGBA strips) ----
      // Two great back-drop cylinders beyond the sculpted massifs: a nearer
      // twin-peak range and a hazier far horizon. Textures load async from
      // embedded WebP data URLs and fade in; alpha carries the ridge profile.
      const addSkyline = (key, { radius, baseY, repeat, rotY, tint, opacity, order, squash }) => {
        const meta = SKYLINE_META[key];
        const arc = (radius * TAU) / repeat;
        const height = arc * (meta.h / meta.w) * squash; // squash < 1 broadens the range into the distance
        const geo = new THREE.CylinderGeometry(radius, radius, height, 120, 1, true);
        const pos = geo.attributes.position;
        const col = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
          const aw = Math.atan2(vz, vx) + rotY;
          const side = 0.5 + 0.5 * Math.cos(aw - moonAzW);
          const vN = clamp((vy + height / 2) / height, 0, 1);
          const lit = 0.70 + 0.36 * side * (0.30 + 0.70 * vN);
          col[i * 3] = lit * tint[0];
          col[i * 3 + 1] = lit * tint[1];
          col[i * 3 + 2] = lit * tint[2];
        }
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        const mat = new THREE.MeshBasicMaterial({
          transparent: true, opacity: 0, depthWrite: false, depthTest: true,
          fog: false, side: THREE.BackSide, vertexColors: true, color: 0xffffff,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.y = rotY;
        mesh.position.y = baseY + height / 2;
        mesh.renderOrder = order;
        mesh.frustumCulled = false;
        mesh.name = 'Skyline_' + key;
        this.group.add(mesh);
        new THREE.TextureLoader().load(SKYLINE_DATA[key], (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          t.wrapS = THREE.RepeatWrapping;
          t.wrapT = THREE.ClampToEdgeWrapping;
          t.repeat.set(repeat, 1);
          t.minFilter = THREE.LinearMipmapLinearFilter;
          t.magFilter = THREE.LinearFilter;
          t.anisotropy = 4;
          mat.map = t;
          mat.opacity = opacity;
          mat.needsUpdate = true;
        });
        return mesh;
      };
      addSkyline('far', { radius: 690, baseY: -24, repeat: 3, rotY: 1.15, tint: [0.92, 0.97, 1.06], opacity: 0.92, order: -9, squash: 0.60 });
      addSkyline('mid', { radius: 560, baseY: -20, repeat: 2, rotY: 2.35, tint: [1.0, 1.0, 1.02], opacity: 0.96, order: -8, squash: 0.44 });
    }

    // ============================================================
    // 8. Snowmen (three charming sentinels)
    // ============================================================
    {
      const sb = new MeshBuilder();
      const addSnowman = (x, z, s, rot, hat) => {
        const gy = terrainHeight(x, z);
        const base = { x, y: gy, z };
        const P = (mat, geo, lx, ly, lz, sx, sy, sz, rx = 0, ry = 0, rz = 0) => place(sb, mat, geo, base, rot, lx, ly, lz, sx, sy, sz, rx, ry, rz);
        // snowy skirt + three snowballs
        P(M.snow, G.sphere, 0, 0.06, 0, 1.3 * s, 0.24 * s, 1.25 * s);
        P(M.snowBright, G.sphere, 0, 0.86 * s, 0, 0.9 * s, 0.92 * s, 0.9 * s);
        P(M.snowBright, G.sphere, 0, 1.97 * s, 0, 0.65 * s, 0.67 * s, 0.65 * s);
        P(M.snowBright, G.sphere, 0, 2.8 * s, 0, 0.47 * s, 0.47 * s, 0.47 * s);
        // coal buttons
        for (const [by, bz] of [[1.72, 0.57], [1.96, 0.63], [2.19, 0.55]]) P(M.iron, G.sphere, 0, by * s, bz * s, 0.06 * s, 0.06 * s, 0.045 * s);
        // eyes, carrot nose, coal smile
        P(M.iron, G.sphere, -0.16 * s, 2.89 * s, 0.39 * s, 0.055 * s, 0.06 * s, 0.05 * s);
        P(M.iron, G.sphere, 0.16 * s, 2.89 * s, 0.39 * s, 0.055 * s, 0.06 * s, 0.05 * s);
        P(M.toyGold, G.cone, 0, 2.78 * s, 0.62 * s, 0.075 * s, 0.42 * s, 0.075 * s, Math.PI / 2, 0, 0);
        for (const [mx, my] of [[-0.14, 2.64], [-0.05, 2.6], [0.05, 2.6], [0.14, 2.64]]) P(M.iron, G.sphere, mx * s, my * s, 0.42 * s, 0.035 * s, 0.035 * s, 0.03 * s);
        // scarf (ring + hanging tail)
        P(M.scarlet, G.torus, 0, 2.44 * s, 0, 0.44 * s, 0.44 * s, 0.3 * s, Math.PI / 2, 0, 0);
        P(M.scarlet, G.box, 0.26 * s, 2.12 * s, 0.36 * s, 0.19 * s, 0.62 * s, 0.07 * s, 0.12, 0, -0.12);
        P(M.creamFabric, G.box, 0.26 * s, 1.8 * s, 0.4 * s, 0.2 * s, 0.07 * s, 0.08 * s, 0.12, 0, -0.12);
        // twig arms with a little fork at the end
        for (const sx of [-1, 1]) {
          P(M.trunk, G.cyl, sx * 0.92 * s, 2.2 * s, 0, 0.04 * s, 1.05 * s, 0.04 * s, 0, 0, sx * 1.12);
          P(M.trunk, G.cyl, sx * 1.42 * s, 2.44 * s, 0.04 * s, 0.03 * s, 0.3 * s, 0.03 * s, 0, 0, sx * 0.45);
        }
        if (hat === 'top') {
          P(M.iron, G.cyl, 0, 3.2 * s, 0, 0.52 * s, 0.06 * s, 0.52 * s);
          P(M.iron, G.cyl, 0, 3.45 * s, 0, 0.33 * s, 0.46 * s, 0.33 * s);
          P(M.scarlet, G.cyl, 0, 3.3 * s, 0, 0.345 * s, 0.1 * s, 0.345 * s);
          P(M.snowRoof, G.sphere, 0.12 * s, 3.24 * s, 0.1 * s, 0.2 * s, 0.05 * s, 0.2 * s);
        } else {
          // knitted bobble hat
          P(M.greenFabric, G.sphere, 0, 3.12 * s, 0, 0.48 * s, 0.32 * s, 0.48 * s);
          P(M.creamFabric, G.torus, 0, 3.02 * s, 0, 0.46 * s, 0.46 * s, 0.26 * s, Math.PI / 2, 0, 0);
          P(M.creamFabric, G.sphere, 0, 3.46 * s, 0, 0.13 * s, 0.13 * s, 0.13 * s);
        }
        this.colliders.push({ x, z, r: 1.0 * s });
      };
      const sp = (deg, r) => [Math.cos(deg * D) * r, Math.sin(deg * D) * r];
      const [s1x, s1z] = sp(84, 17.2);
      const [s2x, s2z] = sp(262, 17.0);
      addSnowman(s1x, s1z, 1.05, Math.atan2(-s1x, -s1z), 'top');
      addSnowman(s2x, s2z, 0.94, Math.atan2(-s2x, -s2z), 'knit');
      addSnowman(-32.4, 29.6, 0.88, 0.5, 'top');
      this.group.add(sb.build({ castShadow: true, receiveShadow: true, name: 'Snowmen' }));
    }

    // ============================================================
    // 9. Benches around the plaza (facing the tree)
    // ============================================================
    {
      const bb = new MeshBuilder();
      [0, 90, 180, 270].forEach((deg) => {
        const a = deg * D;
        const x = Math.cos(a) * 14.55, z = Math.sin(a) * 14.55;
        const rot = Math.atan2(-Math.cos(a), -Math.sin(a));
        const base = { x, y: 0, z };
        const P = (mat, geo, lx, ly, lz, sx, sy, sz, rx = 0, ry = 0, rz = 0) => place(bb, mat, geo, base, rot, lx, ly, lz, sx, sy, sz, rx, ry, rz);
        for (const sx of [-0.8, 0.8]) {
          P(M.iron, G.box, sx, 0.25, 0.16, 0.07, 0.5, 0.07);
          P(M.iron, G.box, sx, 0.25, -0.18, 0.07, 0.5, 0.07);
          P(M.iron, G.box, sx, 0.52, 0, 0.07, 0.07, 0.52);
          P(M.iron, G.box, sx, 0.82, -0.3, 0.07, 0.64, 0.07, -0.22, 0, 0);
          P(M.iron, G.box, sx, 0.68, 0.2, 0.06, 0.06, 0.36);
          P(M.gold, G.sphere, sx, 0.74, 0.36, 0.055, 0.055, 0.055);
        }
        for (const zz of [-0.17, 0, 0.17]) P(M.woodMid, G.box, 0, 0.57, zz, 1.9, 0.055, 0.13);
        for (const yy of [0.8, 0.98]) P(M.woodMid, G.box, 0, yy, -0.31 - (yy - 0.62) * 0.22, 1.9, 0.14, 0.05, -0.22, 0, 0);
        // snow resting on the seat & the top rail
        P(M.snowRoof, G.box, 0, 0.62, 0.01, 1.86, 0.08, 0.46);
        P(M.snowRoof, G.box, 0, 1.09, -0.42, 1.9, 0.09, 0.12, -0.22, 0, 0);
        P(M.snowBright, G.sphere, 0.55, 0.68, 0.08, 0.22, 0.06, 0.2);
        this.colliders.push({ x, z, r: 0.95 });
      });
      this.group.add(bb.build({ castShadow: true, receiveShadow: true, name: 'Benches' }));
    }

    // ============================================================
    // 10. Reeds & cattails along the lake shore
    // ============================================================
    {
      const rb = new MeshBuilder();
      for (let c = 0; c < 30; c++) {
        const a = rnd() * TAU;
        const k = 1.01 + rnd() * 0.075;
        const bx = LAKE.x + Math.cos(a) * LAKE.rx * k, bz = LAKE.z + Math.sin(a) * LAKE.rz * k;
        if (Math.abs(bx - LAYOUT.dock.x) < 3.6 && bz < LAYOUT.dock.zStart + 3.0) continue;
        if (Math.hypot(bx - LAYOUT.dock.x, bz - LAYOUT.dock.zStart) < 2.6) continue;
        const nStems = 2 + Math.floor(rnd() * 3);
        for (let i = 0; i < nStems; i++) {
          const x = bx + (rnd() - 0.5) * 0.9, z = bz + (rnd() - 0.5) * 0.9;
          const gy = terrainHeight(x, z);
          const hh = 1.0 + rnd() * 1.0;
          const lean = (rnd() - 0.5) * 0.34;
          const lx = (rnd() - 0.5) * 0.1;
          rb.add(M.reed, G.cyl, [x, gy + hh / 2, z], [lx, 0, lean], [0.022, hh, 0.022]);
          const tx = x - Math.sin(lean) * hh * 0.45, ty = gy + hh * 0.86, tz = z + Math.sin(lx) * hh * 0.45;
          if (rnd() > 0.3) rb.add(M.cattail, G.cyl, [tx, ty, tz], [lx, 0, lean], [0.058, hh * 0.2, 0.058]);
          else rb.add(M.snowBright, G.sphere, [tx, ty + 0.04, tz], [0, 0, 0], [0.06, 0.14, 0.06]);
        }
      }
      this.group.add(rb.build({ castShadow: false, receiveShadow: false, name: 'Reeds' }));
    }

    // ============================================================
    // 11. Sparkling snow glints (twinkling diamond-dust on the snow)
    // ============================================================
    {
      const COUNT = 340;
      const pos = new Float32Array(COUNT * 3);
      const seeds = new Float32Array(COUNT * 2);
      let n = 0, g2 = 0;
      while (n < COUNT && g2++ < 5000) {
        const a = rnd() * TAU;
        const r = 4 + Math.pow(rnd(), 0.85) * 44;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        const ex = (x - LAKE.x) / LAKE.rx, ez = (z - LAKE.z) / LAKE.rz;
        let y;
        if (ex * ex + ez * ez < 0.98) y = 0.12;
        else if (r < 13.3) y = 0.1;
        else y = Math.max(terrainHeight(x, z) + 0.07, 0.07);
        pos[n * 3] = x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = z;
        seeds[n * 2] = rnd();
        seeds[n * 2 + 1] = 0.7 + rnd() * 1.5;
        n++;
      }
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      gg.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 2));
      this.glintUniforms = { uTime: { value: 0 }, uPix: { value: Math.min(window.devicePixelRatio || 1, 2) }, uIntensity: { value: 1.0 } };
      const gm = new THREE.ShaderMaterial({
        uniforms: this.glintUniforms,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */`
          attribute vec2 aSeed;
          uniform float uTime; uniform float uPix; uniform float uIntensity;
          varying float vA;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            float tw = pow(0.5 + 0.5 * sin(uTime * (1.1 + aSeed.x * 2.2) + aSeed.x * 43.0), 6.0);
            vA = tw * uIntensity * smoothstep(120.0, 30.0, -mv.z);
            gl_PointSize = aSeed.y * uPix * (150.0 / max(2.0, -mv.z)) * (0.55 + 0.9 * tw);
          }`,
        fragmentShader: /* glsl */`
          precision highp float;
          varying float vA;
          void main() {
            vec2 q = gl_PointCoord - 0.5;
            float d = length(q);
            float a = smoothstep(0.5, 0.02, d);
            a *= a;
            gl_FragColor = vec4(vec3(0.78, 0.88, 1.0) * vA * a * 1.8, a * vA);
          }`,
      });
      this.glint = new THREE.Points(gg, gm);
      this.glint.frustumCulled = false;
      this.glint.renderOrder = 2;
      this.glintCount = n;
      this.group.add(this.glint);
    }

    // ============================================================
    // 12. Chimney smoke (single Points plume system)
    // ============================================================
    this.smokePoints = smokePoints;
    if (smokePoints.length) {
      const PER = 26;
      const count = smokePoints.length * PER;
      const origins = new Float32Array(count * 3);
      const seeds = new Float32Array(count * 3);
      for (let c = 0; c < smokePoints.length; c++) {
        for (let i = 0; i < PER; i++) {
          const idx = c * PER + i;
          const p = smokePoints[c];
          origins[idx * 3] = p.x; origins[idx * 3 + 1] = p.y; origins[idx * 3 + 2] = p.z;
          seeds[idx * 3] = i / PER + rnd() * 0.03;
          seeds[idx * 3 + 1] = 0.09 + rnd() * 0.07;
          seeds[idx * 3 + 2] = 0.6 + rnd() * 0.8;
        }
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.BufferAttribute(origins, 3));
      sg.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
      this.smokeUniforms = {
        uTime: { value: 0 },
        uWind: { value: new THREE.Vector2(0.6, 0.2) },
        uPix: { value: Math.min(window.devicePixelRatio || 1, 2) },
      };
      const sm = new THREE.ShaderMaterial({
        uniforms: this.smokeUniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */`
          attribute vec3 aSeed;
          uniform float uTime; uniform vec2 uWind; uniform float uPix;
          varying float vLife; varying float vSeed;
          void main() {
            vSeed = aSeed.z;
            float life = fract(uTime * aSeed.y + aSeed.x);
            vLife = life;
            vec3 p = position;
            p.y += life * 8.5;
            p.x += uWind.x * life * life * 5.5 + sin(life * 7.0 + aSeed.x * 40.0) * 0.5 * life;
            p.z += uWind.y * life * life * 5.5 + cos(life * 6.0 + aSeed.x * 31.0) * 0.4 * life;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = (0.9 + life * 3.4) * aSeed.z * uPix * (90.0 / max(1.0, -mv.z));
          }`,
        fragmentShader: /* glsl */`
          precision highp float;
          varying float vLife; varying float vSeed;
          void main() {
            vec2 q = gl_PointCoord - 0.5;
            float d = length(q);
            float a = smoothstep(0.5, 0.05, d);
            a *= smoothstep(0.0, 0.1, vLife) * pow(1.0 - vLife, 1.5);
            vec3 col = mix(vec3(0.62, 0.66, 0.8), vec3(0.32, 0.4, 0.62), vLife);
            gl_FragColor = vec4(col, a * 0.2);
          }`,
      });
      this.smoke = new THREE.Points(sg, sm);
      this.smoke.frustumCulled = false;
      this.smoke.renderOrder = 4;
      this.group.add(this.smoke);
    }
  }

  /** The hero tree shines a soft pool of coloured light on the plaza */
  setTreePool(color, amount) {
    if (!this.treePool) return;
    const k = Math.max(0, amount) * 0.3;
    this.treePool.material.color.setRGB(color.r * k, color.g * k, color.b * k);
  }

  /** Quality scaling: trim the heaviest extras on low-end devices */
  applyQuality(key) {
    const low = key === 'low';
    const farCount = low ? Math.floor(this.farForestMax * 0.62) : this.farForestMax;
    if (this.farForest) this.farForest.count = farCount;
    if (this.farSnow) this.farSnow.count = farCount;
    if (this.glintUniforms) {
      this.glintUniforms.uIntensity.value = low ? 0.55 : 1.0;
      this.glint.geometry.setDrawRange(0, low ? Math.floor(this.glintCount * 0.5) : this.glintCount);
    }
    if (this.lampHaloMat) this.lampHaloMat.opacity = low ? 0.3 : 0.42;
  }

  update(dt, t) {
    // twinkling fairy-light strands
    const cols = this.strandBulbs.instanceColor.array;
    for (let i = 0; i < this.strandData.length; i++) {
      const b = this.strandData[i];
      const tw = 0.72 + 0.28 * Math.sin(t * 2.1 + b.phase) * Math.sin(t * 0.73 + b.phase * 0.5);
      const k = tw * 2.05;
      cols[i * 3] = b.r * k; cols[i * 3 + 1] = b.g * k; cols[i * 3 + 2] = b.b * k;
    }
    this.strandBulbs.instanceColor.needsUpdate = true;
    if (this.smokeUniforms) this.smokeUniforms.uTime.value = t;
    if (this.glintUniforms) this.glintUniforms.uTime.value = t;
    if (this.lampHaloMat) this.lampHaloMat.opacity = 0.4 + 0.035 * Math.sin(t * 1.6) + 0.02 * Math.sin(t * 5.3);
  }
}