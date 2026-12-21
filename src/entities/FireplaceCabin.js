// ============================================================
// CabinInterior — the enterable log cabin hearth room, built far
// away from the town (x = 300) and shown only while inside.
//  • stone fireplace with a shader-driven flame + glow + flicker
//  • four clickable stockings hiding little surprises
//  • armchair, rug, side table, bookshelf, small lit tree
// ============================================================
import * as THREE from 'three';
import { LAYOUT } from '../world/Layout.js?v=mxxgmrqc';
import { MeshBuilder } from '../world/MeshBuilder.js?v=mxxgmrqc';
import { placeLocal as place, UNIT_GEO as G } from '../world/BuildingFactory.js?v=mxxgmrqc';
import { mulberry32, clamp, damp, TAU } from '../core/Utils.js?v=mxxgmrqc';

const ROOM = { halfW: 5.5, halfD: 4.0, height: 5.4 };

const STOCKING_SURPRISES = [
  { title: '一袋焦糖栗子', text: '还带着炉火的温度，剥开一颗，整个冬夜都甜了。', en: 'Warm chestnuts, straight from the hearth.', color: 0xd98c4a },
  { title: '手写的愿望清单', text: '“愿每个晚归的人，都能看见一盏为自己亮着的灯。”', en: 'A wish list, signed by someone far away.', color: 0xf0c36a },
  { title: '会唱歌的八音盒', text: '轻轻上紧发条，它哼起了一首你小时候听过的摇篮曲。', en: 'A tiny music box humming an old lullaby.', color: 0x7fc8ff },
  { title: '来自北极的信', text: '信封上盖着驯鹿蹄印的邮戳：“今年，你也在好孩子名单上。”', en: 'A letter from the North Pole, sealed in frost.', color: 0xff8a9a },
];

export class CabinInterior {
  constructor(scene, M, tex, lightManager) {
    this.scene = scene;
    this.light = lightManager;
    this.origin = new THREE.Vector3(LAYOUT.interior.x, 0, LAYOUT.interior.z);
    this.group = new THREE.Group();
    this.group.name = 'CabinInterior';
    this.group.position.copy(this.origin);
    this.group.visible = false;
    scene.add(this.group);

    this.onStockingOpened = null;
    this.onSpark = null;
    this.onFireToggled = null;
    this.fireOn = true;
    this.firePower = 1;
    this.rnd = mulberry32(808);
    const rnd = this.rnd;

    const b = new MeshBuilder();
    const W = ROOM.halfW, D = ROOM.halfD, H = ROOM.height;

    // ---------------- shell ----------------
    b.add(M.woodFloor, G.box, [0, -0.1, 0], [0, 0, 0], [W * 2, 0.2, D * 2]);
    b.add(M.woodCeil, G.box, [0, H + 0.12, 0], [0, 0, 0], [W * 2 + 0.6, 0.24, D * 2 + 0.6]);
    // ceiling beams
    for (const z of [-3.1, -1.55, 0, 1.55, 3.1]) {
      b.add(M.woodDark, G.cyl, [0, H - 0.16, z], [0, 0, Math.PI / 2], [0.17, W * 2, 0.17]);
    }
    // back wall (behind the fireplace)
    b.add(M.woodWall, G.box, [0, H / 2, -D - 0.12], [0, 0, 0], [W * 2 + 0.5, H, 0.25]);
    // front wall with a doorway gap
    b.add(M.woodWall, G.box, [-(W + 0.8) / 2, H / 2, D + 0.12], [0, 0, 0], [W - 0.8, H, 0.25]);
    b.add(M.woodWall, G.box, [(W + 0.8) / 2, H / 2, D + 0.12], [0, 0, 0], [W - 0.8, H, 0.25]);
    b.add(M.woodWall, G.box, [0, 2.3 + (H - 2.3) / 2, D + 0.12], [0, 0, 0], [1.7, H - 2.3, 0.25]);
    // right wall solid
    b.add(M.woodWall, G.box, [W + 0.12, H / 2, 0], [0, 0, 0], [0.25, H, D * 2 + 0.4]);
    // left wall with a window opening (z -1.2..1.4, y 1.75..3.55)
    const wz0 = -1.25, wz1 = 1.35, wy0 = 1.75, wy1 = 3.55;
    b.add(M.woodWall, G.box, [-W - 0.12, H / 2, (wz0 - D) / 2], [0, 0, 0], [0.25, H, wz0 + D]);
    b.add(M.woodWall, G.box, [-W - 0.12, H / 2, (wz1 + D) / 2], [0, 0, 0], [0.25, H, D - wz1]);
    b.add(M.woodWall, G.box, [-W - 0.12, wy0 / 2, (wz0 + wz1) / 2], [0, 0, 0], [0.25, wy0, wz1 - wz0]);
    b.add(M.woodWall, G.box, [-W - 0.12, (wy1 + H) / 2, (wz0 + wz1) / 2], [0, 0, 0], [0.25, H - wy1, wz1 - wz0]);
    // window frame + cross mullions + sill
    const wzc = (wz0 + wz1) / 2, wyc = (wy0 + wy1) / 2, wwZ = wz1 - wz0, wwY = wy1 - wy0;
    b.add(M.woodDark, G.box, [-W - 0.04, wy1 + 0.09, wzc], [0, 0, 0], [0.42, 0.2, wwZ + 0.44]);
    b.add(M.woodDark, G.box, [-W - 0.04, wy0 - 0.09, wzc], [0, 0, 0], [0.42, 0.2, wwZ + 0.44]);
    b.add(M.woodDark, G.box, [-W - 0.04, wyc, wz0 - 0.09], [0, 0, 0], [0.42, wwY + 0.2, 0.18]);
    b.add(M.woodDark, G.box, [-W - 0.04, wyc, wz1 + 0.09], [0, 0, 0], [0.42, wwY + 0.2, 0.18]);
    b.add(M.woodDark, G.box, [-W - 0.02, wyc, wzc], [0, 0, 0], [0.12, wwY, 0.09]);
    b.add(M.woodDark, G.box, [-W - 0.02, wyc, wzc], [0, 0, 0], [0.12, 0.09, wwZ]);
    b.add(M.woodDark, G.box, [-W + 0.22, wy0 - 0.2, wzc], [0, 0, 0], [0.55, 0.09, wwZ + 0.6]);
    b.add(M.snowRoof, G.box, [-W + 0.26, wy0 - 0.13, wzc], [0, 0, 0], [0.42, 0.07, wwZ + 0.5]);
    // window pane (emissive snowy night)
    b.add(M.windowNight, G.box, [-W - 0.06, wyc, wzc], [0, 0, 0], [0.06, wwY, wwZ]);

    // ---------------- fireplace ----------------
    // hearth
    b.add(M.stone, G.box, [0, 0.1, -3.3], [0, 0, 0], [3.9, 0.2, 1.45]);
    // pillars
    for (const sx of [-1.36, 1.36]) {
      b.add(M.stone, G.box, [sx, 1.1, -3.56], [0, 0, 0], [0.74, 2.0, 0.92]);
      b.add(M.woodDark, G.box, [sx, 2.06, -3.52], [0, 0, 0], [0.82, 0.14, 1.0]);
    }
    // lintel & chimney breast
    b.add(M.stone, G.box, [0, 2.28, -3.54], [0, 0, 0], [3.95, 0.46, 1.0]);
    b.add(M.stone, G.box, [0, 3.95, -3.72], [0, 0, 0], [2.8, 2.9, 0.72]);
    // mantel shelf
    b.add(M.woodDark, G.box, [0, 2.6, -3.46], [0, 0, 0], [4.3, 0.17, 1.14]);
    for (const sx of [-1.7, 1.7]) b.add(M.woodDark, G.box, [sx, 2.42, -3.06], [0, 0, 0], [0.16, 0.28, 0.3]);
    // firebox interior (dark)
    b.add(M.darkStone, G.box, [0, 1.08, -3.94], [0, 0, 0], [2.24, 1.92, 0.12]);
    b.add(M.darkStone, G.box, [0, 1.08, -3.12], [0, 0, 0], [2.1, 0.1, 0.5]);
    // glowing fireback
    b.add(M.ember, G.box, [0, 1.0, -3.86], [0, 0, 0], [1.9, 1.5, 0.05]);
    // logs
    b.add(M.trunk, G.cyl, [-0.15, 0.52, -3.42], [0, 0, Math.PI / 2], [0.19, 1.7, 0.19]);
    b.add(M.trunk, G.cyl, [0.2, 0.5, -3.62], [0.25, 0.2, Math.PI / 2], [0.17, 1.5, 0.17]);
    b.add(M.trunk, G.cyl, [-0.05, 0.78, -3.5], [0, -0.35, Math.PI / 2], [0.16, 1.45, 0.16]);
    // embers under logs
    b.add(M.ember, G.box, [0, 0.36, -3.45], [0, 0, 0], [1.5, 0.14, 0.7]);
    // iron grate
    for (const gx of [-0.65, 0, 0.65]) b.add(M.iron, G.box, [gx, 0.32, -3.38], [0, 0, 0], [0.07, 0.24, 0.75]);
    b.add(M.iron, G.box, [0, 0.2, -3.0], [0, 0, 0], [1.7, 0.07, 0.07]);
    for (const gx of [-0.8, 0.8]) b.add(M.iron, G.box, [gx, 0.3, -3.0], [0, 0, 0], [0.07, 0.3, 0.07]);
    // mantel candles
    for (const [cx, ch] of [[-1.72, 0.34], [-1.45, 0.24], [1.68, 0.3]]) {
      b.add(M.gold, G.cyl, [cx, 2.72, -3.42], [0, 0, 0], [0.12, 0.05, 0.12]);
      b.add(M.candle, G.cyl, [cx, 2.76 + ch / 2, -3.42], [0, 0, 0], [0.06, ch, 0.06]);
      b.add(M.lampGlass, G.sphere, [cx, 2.78 + ch + 0.05, -3.42], [0, 0, 0], [0.035, 0.07, 0.035]);
    }

    // ---------------- rug ----------------
    b.add(M.rug, G.box, [0, 0.015, -0.75], [0, 0, 0], [5.8, 0.03, 3.5]);

    // ---------------- armchair ----------------
    const chairBase = { x: -3.05, y: 0, z: -0.1 };
    const chairRot = 0.95; // facing the hearth from the left side
    const cb = (mat, geo, lx, ly, lz, sx, sy, sz, rx = 0, ry = 0, rz = 0) => place(b, mat, geo, chairBase, chairRot, lx, ly, lz, sx, sy, sz, rx, ry, rz);
    cb(M.leather, G.box, 0, 0.62, 0, 1.45, 0.5, 1.3);            // seat base
    cb(M.creamFabric, G.box, 0, 0.95, 0.05, 1.15, 0.2, 1.05);    // cushion
    cb(M.leather, G.box, 0, 1.5, -0.58, 1.45, 1.45, 0.34, -0.1); // back
    cb(M.creamFabric, G.box, 0, 1.48, -0.4, 0.8, 0.62, 0.14, -0.1); // back pillow
    for (const sx of [-0.74, 0.74]) {
      cb(M.leather, G.box, sx, 0.92, 0, 0.3, 0.75, 1.3);         // arms
      cb(M.creamFabric, G.box, sx, 1.31, 0.05, 0.32, 0.08, 1.1); // arm rest trim
    }
    for (const [sx, sz] of [[-0.6, 0.5], [0.6, 0.5], [-0.6, -0.5], [0.6, -0.5]]) {
      cb(M.woodDark, G.cyl, sx, 0.19, sz, 0.07, 0.38, 0.07);
    }
    cb(M.creamFabric, G.box, 0.78, 1.06, 0.42, 0.5, 0.1, 0.72, 0.1, 0.35, 0.2); // throw blanket

    // ---------------- side table with mug & candle ----------------
    const tb = { x: -0.85, y: 0, z: 0.55 };
    place(b, M.woodDark, G.cyl, tb, 0, 0, 0.74, 0, 0.48, 0.08, 0.48);
    place(b, M.woodDark, G.cyl, tb, 0, 0, 0.4, 0, 0.07, 0.68, 0.07);
    place(b, M.woodDark, G.cyl, tb, 0, 0, 0.05, 0, 0.3, 0.07, 0.3);
    place(b, M.toyCream, G.cyl, tb, 0, 0.16, 0.88, 0.12, 0.075, 0.2, 0.075); // mug
    place(b, M.toyCream, G.torus, tb, 0, 0.245, 0.88, 0.12, 0.055, 0.055, 0.3, 0, 0, 0.2);
    place(b, M.gold, G.cyl, tb, 0, -0.18, 0.8, -0.1, 0.1, 0.04, 0.1);       // candle dish
    place(b, M.candle, G.cyl, tb, 0, -0.18, 0.93, -0.1, 0.05, 0.22, 0.05);
    place(b, M.lampGlass, G.sphere, tb, 0, -0.18, 1.07, -0.1, 0.03, 0.06, 0.03);
    // open book on the table
    place(b, M.toyCream, G.box, tb, 0, 0.12, 0.775, -0.22, 0.3, 0.04, 0.22, 0, 0.4, 0);
    place(b, M.book2, G.box, tb, 0, 0.12, 0.762, -0.22, 0.32, 0.02, 0.24, 0, 0.4, 0);

    // ---------------- bookshelf on the right wall ----------------
    const shX = W - 0.34, shZ = 1.35;
    b.add(M.woodDark, G.box, [shX, 2.1, shZ], [0, 0, 0], [0.42, 3.0, 2.4]);
    b.add(M.woodMid, G.box, [shX - 0.06, 2.1, shZ], [0, 0, 0], [0.42, 2.84, 2.24]);
    for (let s = 0; s < 4; s++) {
      const sy = 0.95 + s * 0.72;
      b.add(M.woodDark, G.box, [shX - 0.26, sy, shZ], [0, 0, 0], [0.1, 0.07, 2.28]);
      let zz = shZ - 1.0;
      while (zz < shZ + 0.98) {
        const bw = 0.07 + rnd() * 0.07, bh = 0.36 + rnd() * 0.2;
        if (rnd() > 0.15) {
          b.add(rnd() > 0.66 ? (rnd() > 0.5 ? M.book1 : M.book2) : (rnd() > 0.5 ? M.book3 : M.book1),
            G.box, [shX - 0.24, sy + 0.04 + bh / 2, zz + bw / 2], [0, 0, 0], [0.24, bh, bw]);
        }
        zz += bw + 0.012;
      }
    }

    // ---------------- small Christmas tree (corner) ----------------
    const tx = 3.9, tz = -2.75;
    b.add(M.roofBurgundy, G.cyl, [tx, 0.35, tz], [0, 0, 0], [0.42, 0.7, 0.42]);
    b.add(M.trunk, G.cyl, [tx, 0.9, tz], [0, 0, 0], [0.12, 0.9, 0.12]);
    for (let k = 0; k < 3; k++) {
      const r = 1.15 - k * 0.28, ty = 1.45 + k * 0.85;
      b.add(k % 2 ? M.pine1 : M.pine2, G.cone, [tx, ty, tz], [0, k * 0.6, 0], [r, 1.6, r]);
      b.add(M.snowRoof, G.cone, [tx, ty + 0.42, tz], [0, k * 0.6, 0], [r * 0.78, 0.62, r * 0.78]);
    }
    b.add(M.goldGlow, G.sphere, [tx, 3.55, tz], [0, 0, 0], [0.17, 0.17, 0.17]);

    // ---------------- front door ----------------
    b.add(M.woodDark, G.box, [-0.82, 1.3, D - 0.02], [0, 0, 0], [0.18, 2.6, 0.3]);
    b.add(M.woodDark, G.box, [0.82, 1.3, D - 0.02], [0, 0, 0], [0.18, 2.6, 0.3]);
    b.add(M.woodDark, G.box, [0, 2.66, D - 0.02], [0, 0, 0], [1.82, 0.2, 0.3]);
    b.add(M.woodMid, G.box, [0, 1.28, D - 0.06], [0, 0, 0], [1.5, 2.56, 0.14]);
    for (let i = -1; i <= 1; i++) b.add(M.woodDark, G.box, [i * 0.42, 1.28, D - 0.14], [0, 0, 0], [0.04, 2.44, 0.03]);
    b.add(M.windowWarm, G.box, [0, 1.85, D - 0.14], [0, 0, 0], [0.6, 0.5, 0.03]);
    b.add(M.gold, G.sphere, [0.52, 1.2, D - 0.16], [0, 0, 0], [0.07, 0.07, 0.07]);

    // coat rack & boots near door
    b.add(M.woodDark, G.cyl, [1.75, 1.0, 3.35], [0, 0, 0], [0.06, 2.0, 0.06]);
    b.add(M.woodDark, G.cyl, [1.75, 0.04, 3.35], [0, 0, 0], [0.3, 0.08, 0.3]);
    b.add(M.redFabric, G.box, [1.82, 1.55, 3.32], [0, 0.3, 0.06], [0.5, 0.9, 0.22]);
    b.add(M.leather, G.box, [1.15, 0.2, 3.45], [0, 0.3, 0], [0.24, 0.4, 0.5]);
    b.add(M.leather, G.box, [1.42, 0.2, 3.5], [0, 0.25, 0], [0.24, 0.4, 0.5]);

    const shell = b.build({ castShadow: true, receiveShadow: true, name: 'CabinShell' });
    this.group.add(shell);

    // ---------------- painted star on a little canvas (right wall) ----------------
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, 1.6),
      new THREE.MeshStandardMaterial({ color: 0x1a2a44, roughness: 0.8, emissive: 0x0f1e3a, emissiveIntensity: 0.6 }));
    frame.position.set(W - 0.18, 3.45, -1.6);
    this.group.add(frame);
    const moonDot = new THREE.Mesh(new THREE.CircleGeometry(0.26, 20),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.7, 1.9), toneMapped: false }));
    moonDot.position.set(W - 0.23, 3.65, -1.85);
    moonDot.rotation.y = -Math.PI / 2;
    this.group.add(moonDot);

    // ---------------- painting above the mantel ----------------
    const pframe = new THREE.Mesh(G.box, M.woodDark);
    pframe.scale.set(1.72, 1.24, 0.12); pframe.position.set(0, 4.05, -3.33);
    this.group.add(pframe);
    const pcanvas = new THREE.Mesh(G.box, new THREE.MeshStandardMaterial({
      color: 0x1b3158, roughness: 0.75, emissive: 0x152a52, emissiveIntensity: 0.85,
    }));
    pcanvas.scale.set(1.5, 1.04, 0.06); pcanvas.position.set(0, 4.05, -3.27);
    this.group.add(pcanvas);
    const pmoon = new THREE.Mesh(new THREE.CircleGeometry(0.17, 20),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.45, 1.2), toneMapped: false }));
    pmoon.position.set(0.38, 4.3, -3.235);
    this.group.add(pmoon);
    // painted snowy pines (simple triangles) inside the canvas
    const pgold = new THREE.Mesh(new THREE.CircleGeometry(0.045, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.2, 0.55), toneMapped: false }));
    pgold.position.set(-0.4, 4.4, -3.235);
    this.group.add(pgold);
    for (const [px2, ph, pw] of [[-0.42, 0.46, 0.42], [0.04, 0.34, 0.34], [-0.02, 0.5, 0.36]]) {
      const tri = new THREE.Mesh(G.cone, new THREE.MeshStandardMaterial({ color: 0x0f1d33, roughness: 0.9, emissive: 0x0a152a, emissiveIntensity: 0.5 }));
      tri.scale.set(pw, ph, 0.05); tri.position.set(px2, 3.68 + ph * 0.5, -3.235);
      this.group.add(tri);
    }
    // snow line along the bottom of the painting
    const pbase = new THREE.Mesh(G.box, new THREE.MeshStandardMaterial({ color: 0x9fb4d8, roughness: 0.9, emissive: 0x3a4f7a, emissiveIntensity: 0.4 }));
    pbase.scale.set(1.5, 0.12, 0.055); pbase.position.set(0, 3.56, -3.24);
    this.group.add(pbase);

    // ---------------- clickable hit volumes ----------------
    // fireplace firebox
    this.fireHit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.9, 0.8), new THREE.MeshBasicMaterial({ visible: false }));
    this.fireHit.position.set(0, 1.1, -3.4);
    this.group.add(this.fireHit);

    // exit door
    this.doorHit = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.7, 0.4), new THREE.MeshBasicMaterial({ visible: false }));
    this.doorHit.position.set(0, 1.35, D - 0.05);
    this.group.add(this.doorHit);

    // ---------------- stockings ----------------
    this.stockings = [];
    const stockingColors = ['toyRed', 'toyGreen', 'toyRed', 'toyGreen'];
    const toeDir = [1, -1, 1, -1];
    const xs = [-1.5, -0.52, 0.52, 1.5];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      g.position.set(xs[i], 2.56, -2.9);
      // cuff
      const cuff = new THREE.Mesh(G.box, new THREE.MeshStandardMaterial({ color: 0xe9dfcb, roughness: 0.9 }));
      cuff.scale.set(0.4, 0.2, 0.16); cuff.position.y = -0.08;
      g.add(cuff);
      // body (extruded stocking shape)
      const shape = new THREE.Shape();
      const s = toeDir[i];
      shape.moveTo(-0.16 * s, -0.16);
      shape.lineTo(0.16 * s, -0.16);
      shape.lineTo(0.16 * s, -0.66);
      shape.lineTo(0.44 * s, -0.7);
      shape.quadraticCurveTo(0.62 * s, -0.82, 0.44 * s, -0.98);
      shape.lineTo(0.1 * s, -1.0);
      shape.quadraticCurveTo(-0.16 * s, -1.0, -0.16 * s, -0.8);
      shape.closePath();
      const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2 });
      bodyGeo.translate(0, 0, -0.06);
      const body = new THREE.Mesh(bodyGeo, M[stockingColors[i]]);
      body.castShadow = true;
      g.add(body);
      // heel/toe patch
      const patch = new THREE.Mesh(G.sphere, new THREE.MeshStandardMaterial({ color: 0xe9dfcb, roughness: 0.9 }));
      patch.scale.set(0.14, 0.14, 0.11); patch.position.set(0.46 * s, -0.84, 0.0);
      g.add(patch);
      // hanging loop
      const loop = new THREE.Mesh(G.torus, M.gold);
      loop.scale.set(0.07, 0.07, 0.14); loop.position.set(0, 0.04, 0);
      g.add(loop);
      g.userData = { stockingIndex: i, opened: false };
      this.group.add(g);
      this.stockings.push({ group: g, opened: false, reveal: null, t: 0 });
    }

    // ---------------- fire VFX ----------------
    this._buildFire(tex);

    // ---------------- small tree bulbs (instanced twinkling) ----------------
    const SB = 34;
    const sbGeo = new THREE.SphereGeometry(0.062, 8, 6);
    const sbMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.smallBulbs = new THREE.InstancedMesh(sbGeo, sbMat, SB);
    this.smallBulbData = [];
    const dm = new THREE.Object3D();
    const cols = [0xffc36a, 0xff5a66, 0x5ad1ff, 0x59e39a, 0xffd98a];
    for (let i = 0; i < SB; i++) {
      const u = i / SB;
      const y = 1.1 + u * 2.15;
      const tierR = 1.15 - Math.floor((y - 1.0) / 0.86) * 0.28;
      const r = Math.max(0.12, tierR * (1 - ((y - 1.0) % 0.86) / 1.6) + 0.05);
      const a = i * 2.4 + rnd() * 0.4;
      dm.position.set(tx + Math.cos(a) * r, y, tz + Math.sin(a) * r);
      dm.scale.setScalar(0.8 + rnd() * 0.5);
      dm.updateMatrix();
      this.smallBulbs.setMatrixAt(i, dm.matrix);
      const c = new THREE.Color(cols[Math.floor(rnd() * cols.length)]);
      this.smallBulbs.setColorAt(i, new THREE.Color(0, 0, 0));
      this.smallBulbData.push({ phase: rnd() * TAU, r: c.r, g: c.g, b: c.b });
    }
    this.smallBulbs.instanceMatrix.needsUpdate = true;
    this.smallBulbs.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.smallBulbs);

    // garland bulbs along the mantel (merged glow spheres already?) add small instanced warm dots
    this._glowNeedle = tex.dot;
  }

  _buildFire(tex) {
    const N = 96;
    const rnd = mulberry32(313);
    const seeds = new Float32Array(N * 3);
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      seeds[i * 3] = rnd();
      seeds[i * 3 + 1] = rnd();
      seeds[i * 3 + 2] = rnd();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, -3.4), 4);
    this.fireUniforms = {
      uTime: { value: 0 },
      uPower: { value: 1 },
      uPix: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uScale: { value: 1 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.fireUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute vec3 aSeed;
        uniform float uTime; uniform float uPower; uniform float uPix; uniform float uScale;
        varying float vLife; varying float vSeed;
        void main() {
          float life = fract(uTime * (0.70 + aSeed.x * 0.55) + aSeed.x * 7.31);
          vLife = life; vSeed = aSeed.z;
          float spread = 0.12 + life * (0.62 + aSeed.y * 0.26);
          vec3 p = vec3(0.0);
          p.x = (aSeed.y - 0.5) * 2.0 * spread + sin(uTime * 3.2 + aSeed.x * 21.0 + life * 5.5) * 0.12 * life;
          p.y = life * (1.05 + aSeed.z * 0.55) * uScale;
          p.z = (aSeed.z - 0.5) * spread * 0.55 + cos(uTime * 2.7 + aSeed.x * 17.0 + life * 4.0) * 0.08 * life;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float sz = (0.58 * (1.0 - life * 0.68) + 0.14) * (0.65 + aSeed.z * 0.6) * uPower;
          gl_PointSize = clamp(sz * uPix * (330.0 / max(0.6, -mv.z)), 0.0, 90.0 * uPix);
        }`,
      fragmentShader: /* glsl */`
        precision highp float;
        varying float vLife; varying float vSeed;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.02, d);
          vec3 col = mix(vec3(1.0, 0.86, 0.48), vec3(1.0, 0.42, 0.08), smoothstep(0.0, 0.5, vLife));
          col = mix(col, vec3(0.62, 0.1, 0.02), smoothstep(0.5, 1.0, vLife));
          float fade = smoothstep(0.0, 0.07, vLife) * (1.0 - smoothstep(0.45, 0.98, vLife));
          float alpha = a * fade * 0.42;
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(col * (0.9 + a * 0.55), alpha);
        }`,
    });
    this.flame = new THREE.Points(geo, mat);
    this.flame.position.set(0, 0.75, -3.42);
    this.flame.frustumCulled = false;
    this.flame.renderOrder = 7;
    this.group.add(this.flame);

    // warm bloom sprite around the firebox
    const gmat = new THREE.SpriteMaterial({
      map: tex.glow, color: 0xff8a3c, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    this.fireGlow = new THREE.Sprite(gmat);
    this.fireGlow.position.set(0, 1.15, -3.25);
    this.fireGlow.scale.setScalar(4.4);
    this.group.add(this.fireGlow);

    // tiny ember sparks handled via the global spark system (callback)
    this._sparkTimer = 0;
    this._sparkOrigin = new THREE.Vector3(this.origin.x, 1.1, this.origin.z - 3.3);
  }

  setVisible(on) {
    this.group.visible = on;
  }

  /** Toggle the hearth fire; returns the new state */
  toggleFire() {
    this.fireOn = !this.fireOn;
    if (this.onFireToggled) this.onFireToggled(this.fireOn);
    return this.fireOn;
  }

  /** World-space position of a stocking (for sparkles) */
  stockingWorldPos(i, out = new THREE.Vector3()) {
    const g = this.stockings[i].group;
    return out.set(this.origin.x + g.position.x, this.origin.y + g.position.y - 0.9, this.origin.z + g.position.z + 0.3);
  }

  /** Open a stocking (called from interaction). Returns surprise data or null. */
  openStocking(i) {
    const s = this.stockings[i];
    if (!s || s.opened) return null;
    s.opened = true;
    s.t = 0;
    const g = s.group;
    g.userData.opened = true;
    const surprise = STOCKING_SURPRISES[i % STOCKING_SURPRISES.length];
    // create a little gift that pops out
    const gift = new THREE.Group();
    const cube = new THREE.Mesh(G.box, new THREE.MeshStandardMaterial({ color: surprise.color, roughness: 0.4, metalness: 0.25, emissive: surprise.color, emissiveIntensity: 0.35 }));
    cube.scale.set(0.24, 0.24, 0.24);
    gift.add(cube);
    const rib = new THREE.Mesh(G.box, M_goldMat());
    rib.scale.set(0.26, 0.05, 0.26);
    const rib2 = new THREE.Mesh(G.box, M_goldMat());
    rib2.scale.set(0.05, 0.26, 0.26);
    gift.add(rib, rib2);
    gift.position.set(0, -0.25, 0.18);
    gift.scale.setScalar(0.001);
    g.add(gift);
    s.reveal = gift;
    // the hero/global spark system gets notified through main via callback
    if (this.onStockingOpened) this.onStockingOpened(i, surprise, this.stockingWorldPos(i));
    return surprise;
  }

  update(dt, t) {
    if (!this.group.visible) return;
    // fire power smoothing
    const target = this.fireOn ? 1 : 0;
    this.firePower = damp(this.firePower, target, 3.5, dt);
    this.fireUniforms.uTime.value = t;
    this.fireUniforms.uPower.value = this.firePower;
    const flick = 0.86 + 0.1 * Math.sin(t * 9.7) + 0.06 * Math.sin(t * 17.3 + 1.2);
    this.fireGlow.material.opacity = 0.05 + this.firePower * 0.24 * flick;
    this.fireGlow.scale.setScalar(3.2 + this.firePower * (0.8 + 0.25 * Math.sin(t * 6.1)));
    // embers floating up from the fire
    if (this.fireOn && this.onSpark) {
      this._sparkTimer -= dt;
      if (this._sparkTimer <= 0) {
        this._sparkTimer = 0.16 + Math.random() * 0.25;
        this.onSpark(this._sparkOrigin, {
          count: 5, colors: [0xffb04a, 0xff7a2a, 0xffd27a], speed: 0.9, spread: 0.9,
          life: 1.25, gravity: 0.6, size: 0.075, upBias: 1.7,
        });
      }
    }

    // small tree bulbs twinkle
    const cols = this.smallBulbs.instanceColor.array;
    for (let i = 0; i < this.smallBulbData.length; i++) {
      const b = this.smallBulbData[i];
      const k = (0.55 + 0.45 * Math.sin(t * 2.6 + b.phase)) * 2.4;
      cols[i * 3] = b.r * k; cols[i * 3 + 1] = b.g * k; cols[i * 3 + 2] = b.b * k;
    }
    this.smallBulbs.instanceColor.needsUpdate = true;

    // stocking reveal animation
    for (let i = 0; i < this.stockings.length; i++) {
      const s = this.stockings[i];
      if (!s.opened || !s.reveal) continue;
      if (s.t < 1.4) {
        s.t = Math.min(1.4, s.t + dt);
        const p = s.t / 1.4;
        const e = 1 - Math.pow(1 - p, 3);
        const g = s.group;
        const bounce = Math.sin(p * Math.PI * 3) * (1 - p) * 0.12;
        g.scale.set(1 + bounce, 1 - bounce * 0.6, 1);
        s.reveal.scale.setScalar(Math.min(1, e * 2.2));
        s.reveal.position.y = -0.3 + e * 0.95 + Math.sin(p * Math.PI) * 0.25;
        s.reveal.rotation.y = e * 5.2;
        s.reveal.position.z = 0.18 + e * 0.25;
      }
    }
  }
}

// tiny helper: gold ribbon material reused for stocking reveals
let _goldMat = null;
function M_goldMat() {
  if (!_goldMat) _goldMat = new THREE.MeshStandardMaterial({ color: 0xe8b04e, roughness: 0.3, metalness: 0.9, emissive: 0x3a2608, emissiveIntensity: 0.8 });
  return _goldMat;
}

export { STOCKING_SURPRISES };