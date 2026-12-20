// ============================================================
// Decorations — street lamps, fairy-light strings, snow piles,
// fences, pines, distant forest, mountains and chimney smoke.
// ============================================================
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYOUT } from './Layout.js';
import { MeshBuilder } from './MeshBuilder.js';
import { placeLocal as place, UNIT_GEO as G } from './BuildingFactory.js';
import { terrainHeight } from './Ground.js';
import { mulberry32, TAU } from '../core/Utils.js';

const D = Math.PI / 180;

function mergeParts(parts) {
  const geos = parts.map(({ geo, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] }) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(...scale)
    );
    g.applyMatrix4(m);
    for (const name of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    }
    return g;
  });
  return BufferGeometryUtils.mergeGeometries(geos, false);
}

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

    // ============================================================
    // 1. Street lamps
    // ============================================================
    const lb = new MeshBuilder();
    const addLamp = (x, z, h = 1) => {
      lb.add(M.iron, G.cyl, [x, 0.24, z], [0, 0, 0], [0.36, 0.48, 0.36]);
      lb.add(M.iron, G.cyl, [x, 0.6, z], [0, 0, 0], [0.22, 0.3, 0.22]);
      lb.add(M.iron, G.cyl, [x, 2.35 * h, z], [0, 0, 0], [0.085, 3.5 * h, 0.085]);
      lb.add(M.gold, G.cyl, [x, 1.2, z], [0, 0, 0], [0.125, 0.1, 0.125]);
      lb.add(M.gold, G.cyl, [x, 4.06 * h, z], [0, 0, 0], [0.16, 0.12, 0.16]);
      lb.add(M.iron, G.box, [x, 4.2 * h, z], [0, 0, 0], [0.6, 0.07, 0.6]);
      for (const [fx, fz] of [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]]) {
        lb.add(M.iron, G.box, [x + fx, 4.55 * h, z + fz], [0, 0, 0], [0.06, 0.68 * h, 0.06]);
      }
      lb.add(lampLightMat, G.box, [x, 4.56 * h, z], [0, 0, 0], [0.44, 0.62 * h, 0.44]);
      lb.add(M.iron, cone4, [x, 5.02 * h, z], [0, Math.PI / 4, 0], [0.56, 0.36, 0.56]);
      lb.add(M.snowRoof, cone4, [x, 5.13 * h, z], [0, Math.PI / 4, 0], [0.46, 0.25, 0.46]);
      lb.add(M.gold, G.sphere, [x, 5.34 * h, z], [0, 0, 0], [0.085, 0.085, 0.085]);
      this.colliders.push({ x, z, r: 0.55 });
    };
    LAYOUT.lamps.forEach((l) => addLamp(l.x, l.z, 1));
    LAYOUT.dockLamps.forEach((l) => addLamp(l.x, l.z, 0.86));
    this.lampTops = LAYOUT.lamps.map((l) => new THREE.Vector3(l.x, 5.0, l.z));
    const lampGroup = lb.build({ castShadow: true, receiveShadow: true, name: 'Lamps' });
    this.group.add(lampGroup);

    // ============================================================
    // 2. Fairy-light strings (instanced bulbs + sagging cables)
    // ============================================================
    const wireB = new MeshBuilder();
    const bulbPos = [];
    const addString = (a, b, sag, bulbs, radius = 0.024) => {
      const mid = a.clone().add(b).multiplyScalar(0.5);
      mid.y -= sag;
      const curve = new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone());
      const tube = new THREE.TubeGeometry(curve, 20, radius, 5, false);
      wireB.addRaw(M.wire, tube.toNonIndexed ? (tube.index ? tube.toNonIndexed() : tube) : tube);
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
    // radial strings from the hero tree down to every other lamp
    const treeAnchorY = 12.4;
    for (const idx of [0, 2, 4, 6]) {
      const lamp = this.lampTops[idx];
      const dir = new THREE.Vector3(lamp.x, 0, lamp.z).normalize();
      const a = new THREE.Vector3(dir.x * 1.45, treeAnchorY, dir.z * 1.45);
      addString(a, lamp, 1.7, 17, 0.02);
    }
    const wireGroup = wireB.build({ castShadow: false, receiveShadow: false, name: 'LightCables' });
    this.group.add(wireGroup);

    // bulbs (instanced, HDR warm colours)
    const strandBulbGeo = new THREE.SphereGeometry(0.1, 8, 6);
    const strandBulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.strandBulbs = new THREE.InstancedMesh(strandBulbGeo, strandBulbMat, bulbPos.length);
    this.strandBulbs.frustumCulled = false;
    const palette = [0xffc36a, 0xffe0a8, 0xff9d4a, 0xffd27a];
    this.strandData = [];
    const dm = new THREE.Object3D();
    bulbPos.forEach((p, i) => {
      dm.position.copy(p);
      dm.scale.setScalar(0.85 + rnd() * 0.4);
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
    const pileGeo = new THREE.IcosahedronGeometry(1, 2);
    const pp = pileGeo.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i);
      const n = 1 + 0.12 * Math.sin(x * 5.1 + y * 3.3) * Math.sin(z * 4.7 + 1.3);
      pp.setXYZ(i, x * n, Math.max(y, -0.25) * n, z * n);
    }
    pileGeo.computeVertexNormals();
    const pileSpots = [];
    // plaza rim drifts (between lamps)
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU + 0.12 + (rnd() - 0.5) * 0.12;
      const r = 15.0 + rnd() * 1.4;
      pileSpots.push([Math.cos(a) * r, Math.sin(a) * r, 1.0 + rnd() * 0.9, 0.42 + rnd() * 0.3]);
    }
    // along road edges
    for (const road of LAYOUT.roads) {
      const dx = Math.cos(road.deg * D), dz = Math.sin(road.deg * D);
      const px = -dz, pz = dx;
      for (let k = 0; k < 9; k++) {
        const s = 16 + rnd() * 28, off = (rnd() > 0.5 ? 1 : -1) * (road.width / 2 + 0.9 + rnd() * 1.2);
        pileSpots.push([dx * s + px * off, dz * s + pz * off, 0.9 + rnd() * 1.1, 0.35 + rnd() * 0.3]);
      }
    }
    // lake shore drifts
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + rnd() * 0.1;
      const rx = LAYOUT.lake.rx * (1.02 + rnd() * 0.07), rz = LAYOUT.lake.rz * (1.02 + rnd() * 0.07);
      const x = LAYOUT.lake.x + Math.cos(a) * rx, z = LAYOUT.lake.z + Math.sin(a) * rz;
      // don't block the dock entrance
      if (Math.abs(x - LAYOUT.dock.x) < 2.4 && z < LAYOUT.dock.zStart + 1.5) continue;
      pileSpots.push([x, z, 1.2 + rnd() * 1.2, 0.4 + rnd() * 0.3]);
    }
    // by the hero tree base
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.3;
      pileSpots.push([Math.cos(a) * 6.6, Math.sin(a) * 6.6, 1.1 + rnd() * 0.8, 0.3 + rnd() * 0.2]);
    }
    this.piles = new THREE.InstancedMesh(pileGeo, M.snow, pileSpots.length);
    this.piles.castShadow = true;
    this.piles.receiveShadow = true;
    pileSpots.forEach(([x, z, sx, sy], i) => {
      const h = terrainHeight(x, z);
      dm.position.set(x, h + sy * 0.22 - (Math.hypot(x, z) < 15 ? 0.02 : 0), z);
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
          if (Math.hypot(cx - LAYOUT.lake.x, cz - LAYOUT.lake.z) < 13.5) continue;
          const h = terrainHeight(cx, cz);
          fb.add(M.woodDark, G.box, [cx, h + 0.52, cz], [0, road.deg * D, 0], [0.14, 1.05, 0.14]);
          fb.add(M.snowRoof, G.box, [cx, h + 1.08, cz], [0, road.deg * D, 0], [0.2, 0.08, 0.2]);
          // two rails reaching halfway to the next post
          const nx = dx * 1.2, nz = dz * 1.2;
          for (const ry of [0.4, 0.8]) {
            fb.add(M.woodMid, G.box, [cx + nx, h + ry, cz + nz], [0, -road.deg * D, 0], [2.4, 0.09, 0.06]);
          }
          fb.add(M.snowRoof, G.box, [cx + nx, h + 0.88, cz + nz], [0, -road.deg * D, 0], [2.3, 0.06, 0.1]);
        }
      }
    }
    const fenceGroup = fb.build({ castShadow: true, receiveShadow: true, name: 'Fences' });
    this.group.add(fenceGroup);

    // ============================================================
    // 5. Near pines (detailed, merged)
    // ============================================================
    const nearSpots = [
      [18, 20.5, 1.1], [63, 20.8, 0.95], [79, 21.2, 1.15], [118, 20.6, 1.0], [151, 20.9, 1.2],
      [171, 21.0, 0.95], [197, 20.8, 1.1], [239, 21.0, 1.0], [259, 20.6, 1.2], [284, 19.2, 1.0],
      [322, 20.9, 1.1], [346, 21.2, 0.95], [30, 41.5, 1.4], [160, 41.0, 1.5], [300, 41.5, 1.35],
      [12, 41.0, 1.2],
    ];
    const pb = new MeshBuilder();
    nearSpots.forEach(([deg, r, s], k) => {
      const x = Math.cos(deg * D) * r, z = Math.sin(deg * D) * r;
      const h = terrainHeight(x, z);
      const base = { x, y: h, z };
      place(pb, M.trunk, G.cyl, base, 0, 0, 0.7 * s, 0, 0.22 * s, 1.4 * s, 0.22 * s);
      for (let t = 0; t < 3; t++) {
        const ty = (1.4 + t * 1.15) * s;
        const tr = (1.55 - t * 0.36) * s;
        place(pb, t % 2 ? M.pine2 : M.pine1, G.cone, base, k * 0.9 + t * 0.4, 0, ty + 0.75 * s, 0, tr, 1.9 * s, tr);
        place(pb, M.snowRoof, G.cone, base, k * 0.9 + t * 0.4, 0, ty + 1.18 * s, 0, tr * 0.8, 0.72 * s, tr * 0.8);
      }
      this.colliders.push({ x, z, r: 0.8 * s });
    });
    const pineGroup = pb.build({ castShadow: true, receiveShadow: true, name: 'NearPines' });
    this.group.add(pineGroup);

    // ============================================================
    // 6. Distant pine forest (instanced, single draw call)
    // ============================================================
    const farGeo = mergeParts([
      { geo: new THREE.ConeGeometry(1.75, 2.9, 7), pos: [0, 2.0, 0] },
      { geo: new THREE.ConeGeometry(1.3, 2.5, 7), pos: [0, 3.4, 0] },
      { geo: new THREE.ConeGeometry(0.85, 2.1, 7), pos: [0, 4.7, 0] },
    ]);
    const farMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
    const FAR_N = 260;
    this.farForest = new THREE.InstancedMesh(farGeo, farMat, FAR_N);
    this.farForest.castShadow = false;
    this.farForest.receiveShadow = false;
    const cA = new THREE.Color(0x16362c), cB = new THREE.Color(0x0c2024);
    let fi = 0, guard = 0;
    while (fi < FAR_N && guard++ < 4000) {
      const a = rnd() * TAU, r = 52 + Math.pow(rnd(), 0.8) * 58;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      // keep the lake and its shore clear
      const ex = (x - LAYOUT.lake.x) / (LAYOUT.lake.rx * 1.25), ez = (z - LAYOUT.lake.z) / (LAYOUT.lake.rz * 1.25);
      if (ex * ex + ez * ez < 1.05) continue;
      const y = terrainHeight(x, z) - 0.25;
      const s = 0.9 + rnd() * 1.3;
      dm.position.set(x, y, z);
      dm.rotation.set(0, rnd() * TAU, 0);
      dm.scale.set(s * (0.85 + rnd() * 0.3), s, s * (0.85 + rnd() * 0.3));
      dm.updateMatrix();
      this.farForest.setMatrixAt(fi, dm.matrix);
      this.farForest.setColorAt(fi, cA.clone().lerp(cB, rnd()));
      fi++;
    }
    this.farForest.count = fi;
    this.farForest.instanceMatrix.needsUpdate = true;
    if (this.farForest.instanceColor) this.farForest.instanceColor.needsUpdate = true;
    this.group.add(this.farForest);

    // ============================================================
    // 7. Distant snowy mountains
    // ============================================================
    const mtnMat = new THREE.MeshStandardMaterial({ color: 0x8298cf, roughness: 1, flatShading: true });
    const mtns = new MeshBuilder();
    const mtnDefs = [
      [200, 235, 95, 120], [228, 250, 76, 105], [255, 240, 105, 130], [282, 255, 88, 115],
      [305, 235, 72, 100], [330, 245, 98, 125], [356, 240, 70, 95], [20, 250, 86, 110],
      [60, 260, 100, 135], [110, 255, 92, 120], [150, 240, 78, 105], [176, 250, 100, 125],
    ];
    for (const [deg, r, h, w] of mtnDefs) {
      const a = deg * D;
      mtns.add(mtnMat, new THREE.ConeGeometry(1, 1, 6), [Math.cos(a) * r, h * 0.5 - 4, Math.sin(a) * r], [0, a * 1.7, 0], [w, h, w * (0.75 + rnd() * 0.3)]);
    }
    const mtnGroup = mtns.build({ castShadow: false, receiveShadow: false, name: 'Mountains' });
    this.group.add(mtnGroup);

    // ============================================================
    // 8. Chimney smoke (single Points plume system)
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

  update(dt, t) {
    // twinkling fairy-light strands
    const cols = this.strandBulbs.instanceColor.array;
    for (let i = 0; i < this.strandData.length; i++) {
      const b = this.strandData[i];
      const tw = 0.72 + 0.28 * Math.sin(t * 2.1 + b.phase) * Math.sin(t * 0.73 + b.phase * 0.5);
      const k = tw * 2.6;
      cols[i * 3] = b.r * k; cols[i * 3 + 1] = b.g * k; cols[i * 3 + 2] = b.b * k;
    }
    this.strandBulbs.instanceColor.needsUpdate = true;
    if (this.smokeUniforms) this.smokeUniforms.uTime.value = t;
  }
}