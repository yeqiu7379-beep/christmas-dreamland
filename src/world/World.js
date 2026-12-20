// ============================================================
// World — assembles the town: ground, sky, hero tree, buildings,
// decorations, hidden gifts and the enterable hearth cabin.
// ============================================================
import * as THREE from 'three';
import { LAYOUT } from './Layout.js';
import { Ground, walkHeight } from './Ground.js';
import { SkyDome } from './SkyDome.js';
import { TreeSystem } from './TreeSystem.js';
import { Decorations } from './Decorations.js';
import { buildHouse, buildWorkshop, buildGiftShop, buildCabin, HOUSE_VARIANTS } from './BuildingFactory.js';
import { GiftSystem } from '../entities/GiftSystem.js';
import { CabinInterior } from '../entities/FireplaceCabin.js';
import { VolumetricLights } from '../systems/VolumetricLights.js';

export class World {
  constructor(scene, { tex, M, light, interaction, particles, pbr }) {
    this.scene = scene;
    this.tex = tex;
    this.M = M;
    this.pbr = pbr;
    this.light = light;
    this.interaction = interaction;
    this.particles = particles;
    this.inCabin = false;
    this.smokePoints = [];
    this.colliders = [];

    // ---------- sky & ground ----------
    this.sky = new SkyDome(scene, light.moonDir);
    this.ground = new Ground(scene, M, tex, pbr);

    // ---------- hero tree ----------
    this.tree = new TreeSystem(scene, M, tex, light);
    this.colliders.push({ x: LAYOUT.tree.x, z: LAYOUT.tree.z, r: 5.0 });

    // ---------- special buildings ----------
    const S = LAYOUT.specials;
    const placeBuilding = (h, def, info, extraColliders = []) => {
      h.group.position.set(def.x, 0, def.z);
      h.group.rotation.y = def.rot;
      h.group.updateMatrixWorld(true);
      scene.add(h.group);
      // convert local smoke anchors to world space
      for (const p of h.smoke) {
        this.smokePoints.push(p.clone().applyMatrix4(h.group.matrixWorld));
      }
      this.colliders.push({ x: def.x, z: def.z, r: h.colliderR });
      for (const c of extraColliders) {
        const w = c.local.clone().applyMatrix4(h.group.matrixWorld);
        this.colliders.push({ x: w.x, z: w.z, r: c.r });
      }
      if (info) interaction.addOutdoor(h.group, info);
      return h;
    };

    this.workshop = placeBuilding(
      buildWorkshop(M), S.workshop,
      { type: 'building', id: 'workshop', label: '点击 · 圣诞老人工作室' },
      [{ local: new THREE.Vector3(7.4, 0, -0.4), r: 3.1 }]
    );
    this.giftshop = placeBuilding(
      buildGiftShop(M), S.giftshop,
      { type: 'building', id: 'giftshop', label: '点击 · 圣诞礼品店' }
    );
    this.cabin = placeBuilding(
      buildCabin(M), S.cabin,
      { type: 'building', id: 'cabin', label: '点击 · 推门进入壁炉小屋' }
    );

    // ---------- regular timber houses ----------
    this.houses = [];
    LAYOUT.houses.forEach((hdef, i) => {
      const v = HOUSE_VARIANTS[hdef.variant % HOUSE_VARIANTS.length];
      const s = hdef.scale;
      const o = { ...v, w: v.w * s, d: v.d * s, wallH: v.wallH * s, roofH: v.roofH * s, name: `House_${i}` };
      o.wallMat = M[v.wallMat];
      o.roofMat = M[v.roofMat];
      o.shutterMat = v.shutterMat ? M[v.shutterMat] : null;
      o.timber = M.woodDark;
      // vary window warmth per house
      const h = buildHouse(M, o);
      this.houses.push(placeBuilding(h, hdef, { type: 'house', index: i, label: '点击 · 看看这栋木屋' }));
    });

    // ---------- decorations (lamps, strings, piles, forest, mountains, smoke) ----------
    this.decorations = new Decorations(scene, M, tex, this.smokePoints);
    this.colliders.push(...this.decorations.colliders);
    interaction.setColliders(this.colliders);

    // ---------- volumetric light cones (lantern shafts + hero tree halo) ----------
    this.volumetrics = new VolumetricLights(scene);

    // ---------- hidden gifts ----------
    this.gifts = new GiftSystem(scene, M, tex, particles);
    this.gifts.gifts.forEach((g) => {
      interaction.addOutdoor(g.group, { type: 'gift', index: g.index, id: g.def.id, label: '点击 · 打开神秘礼物' });
    });

    // ---------- hero tree is clickable ----------
    interaction.addOutdoor(this.tree.group, { type: 'tree', label: '点击 · 为圣诞树挂上一枚新装饰' });

    // ---------- interior cabin ----------
    this.cabinInterior = new CabinInterior(scene, M, tex, light);
    this.cabinInterior.stockings.forEach((s, i) => {
      interaction.addInterior(s.group, { type: 'stocking', index: i, label: '点击 · 看看圣诞袜里藏着什么' });
    });
    interaction.addInterior(this.cabinInterior.fireHit, { type: 'fire', label: '点击 · 添柴 / 拨弄炉火' });
    interaction.addInterior(this.cabinInterior.doorHit, { type: 'exit', label: '点击 · 推门回到雪夜小镇' });
    this.cabinInterior.onSpark = (pos, opts) => particles && particles.burst(pos, opts);
  }

  /** Smooth camera height helper re-exported for main */
  walkHeight(x, z) { return walkHeight(x, z); }

  /** Forward quality preset to detail-heavy systems */
  applyQuality(key) {
    if (this.decorations.applyQuality) this.decorations.applyQuality(key);
    if (this.tree.applyQuality) this.tree.applyQuality(key);
    if (this.volumetrics) this.volumetrics.applyQuality(key);
  }

  enterCabin() {
    this.inCabin = true;
    this.cabinInterior.setVisible(true);
    this.sky.mesh.visible = false;
    this.decorations.group.visible = false;
    this.volumetrics.group.visible = false;
    this.light.setInterior(true);
  }

  exitCabin() {
    this.inCabin = false;
    this.cabinInterior.setVisible(false);
    this.sky.mesh.visible = true;
    this.decorations.group.visible = true;
    this.volumetrics.group.visible = true;
    this.light.setInterior(false);
  }

  update(dt, t) {
    this.sky.update(dt, t);
    this.light.update(dt, t);
    this.ground.update(dt, t);
    this.tree.update(dt, t);
    // the lit hero tree spills a soft pool of its palette colour onto the plaza
    if (this.decorations.setTreePool) {
      this._poolCol = this._poolCol || new THREE.Color();
      this._poolCol.set(this.tree.palette.glow);
      this.decorations.setTreePool(this._poolCol, this.tree.litAnim);
    }
    this.volumetrics.update(dt, t, { treeLit: this.tree.litAnim, treeColor: this._poolCol || null });
    this.decorations.update(dt, t);
    this.gifts.update(dt, t);
    this.cabinInterior.update(dt, t);
  }
}