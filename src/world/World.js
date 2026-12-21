// ============================================================
// World — assembles the town: ground, sky, hero tree, buildings,
// decorations, hidden gifts and the enterable hearth cabin.
// Building is split into a few async stages so the loader can keep
// painting between the heavy steps (mobile browsers stay responsive
// and the progress bar moves smoothly instead of freezing).
// ============================================================
import * as THREE from 'three';
import { LAYOUT } from './Layout.js?v=mxxgmrqc';
import { Ground, walkHeight } from './Ground.js?v=mxxgmrqc';
import { SkyDome } from './SkyDome.js?v=mxxgmrqc';
import { TreeSystem } from './TreeSystem.js?v=mxxgmrqc';
import { Decorations } from './Decorations.js?v=mxxgmrqc';
import { buildHouse, buildWorkshop, buildGiftShop, buildCabin, HOUSE_VARIANTS } from './BuildingFactory.js?v=mxxgmrqc';
import { GiftSystem } from '../entities/GiftSystem.js?v=mxxgmrqc';
import { CabinInterior } from '../entities/FireplaceCabin.js?v=mxxgmrqc';
import { VolumetricLights } from '../systems/VolumetricLights.js?v=mxxgmrqc';

const nextFrame = () => new Promise((r) => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => r());
  else setTimeout(r, 0);
});

export class World {
  constructor(scene, { tex, M, light, interaction, particles, pbr, quality }) {
    this.scene = scene;
    this.tex = tex;
    this.M = M;
    this.pbr = pbr;
    this.light = light;
    this.interaction = interaction;
    this.particles = particles;
    this.quality = quality || 'high';
    // plaza snow-mask resolution: a soft alpha mask, so 256 px looks identical to 512 once stretched
    this.maskSize = this.quality === 'low' ? 256 : this.quality === 'medium' ? 320 : 384;
    this.inCabin = false;
    this.smokePoints = [];
    this.colliders = [];
    this.houses = [];
  }

  /** Build the whole town; yields a frame between stages so the loading bar keeps animating. */
  async build(onStage) {
    const stage = async (pct, label) => {
      if (onStage) onStage(pct, label);
      await nextFrame();
    };
    const placeBuilding = (h, def, info, extraColliders = []) => {
      h.group.position.set(def.x, 0, def.z);
      h.group.rotation.y = def.rot;
      h.group.updateMatrixWorld(true);
      this.scene.add(h.group);
      // convert local smoke anchors to world space
      for (const p of h.smoke) {
        this.smokePoints.push(p.clone().applyMatrix4(h.group.matrixWorld));
      }
      this.colliders.push({ x: def.x, z: def.z, r: h.colliderR });
      for (const c of extraColliders) {
        const w = c.local.clone().applyMatrix4(h.group.matrixWorld);
        this.colliders.push({ x: w.x, z: w.z, r: c.r });
      }
      if (info) this.interaction.addOutdoor(h.group, info);
      return h;
    };

    // ---------- sky & ground ----------
    await stage(44, '正在铺开雪地与冰湖…');
    this.sky = new SkyDome(this.scene, this.light.moonDir);
    this.ground = new Ground(this.scene, this.M, this.tex, this.pbr, { maskSize: this.maskSize });

    // ---------- hero tree ----------
    await stage(50, '正在立起中央圣诞巨松…');
    this.tree = new TreeSystem(this.scene, this.M, this.tex, this.light);
    this.colliders.push({ x: LAYOUT.tree.x, z: LAYOUT.tree.z, r: 5.0 });

    // ---------- special buildings ----------
    await stage(54, '正在搭建木屋与工作室…');
    const S = LAYOUT.specials;
    this.workshop = placeBuilding(
      buildWorkshop(this.M), S.workshop,
      { type: 'building', id: 'workshop', label: '点击 · 圣诞老人工作室' },
      [{ local: new THREE.Vector3(7.4, 0, -0.4), r: 3.1 }]
    );
    this.giftshop = placeBuilding(
      buildGiftShop(this.M), S.giftshop,
      { type: 'building', id: 'giftshop', label: '点击 · 圣诞礼品店' }
    );
    this.cabin = placeBuilding(
      buildCabin(this.M), S.cabin,
      { type: 'building', id: 'cabin', label: '点击 · 推门进入壁炉小屋' }
    );

    // ---------- regular timber houses (in two batches so the main thread can breathe) ----------
    const houseCount = LAYOUT.houses.length;
    const half = Math.ceil(houseCount / 2);
    const buildHouseAt = (i) => {
      const hdef = LAYOUT.houses[i];
      const v = HOUSE_VARIANTS[hdef.variant % HOUSE_VARIANTS.length];
      const s = hdef.scale;
      const o = { ...v, w: v.w * s, d: v.d * s, wallH: v.wallH * s, roofH: v.roofH * s, name: `House_${i}` };
      o.wallMat = this.M[v.wallMat];
      o.roofMat = this.M[v.roofMat];
      o.shutterMat = v.shutterMat ? this.M[v.shutterMat] : null;
      o.timber = this.M.woodDark;
      // vary window warmth per house
      const h = buildHouse(this.M, o);
      this.houses.push(placeBuilding(h, hdef, { type: 'house', index: i, label: '点击 · 看看这栋木屋' }));
    };
    for (let i = 0; i < half; i++) buildHouseAt(i);
    await stage(60, '正在搭建另一侧的木屋…');
    for (let i = half; i < houseCount; i++) buildHouseAt(i);

    // ---------- decorations (lamps, strings, piles, forest, mountains, smoke) ----------
    await stage(64, '正在种下雪松与堆起远山…');
    this.decorations = new Decorations(this.scene, this.M, this.tex, this.smokePoints);
    this.colliders.push(...this.decorations.colliders);
    this.interaction.setColliders(this.colliders);

    // ---------- volumetric light cones, hidden gifts & the interior cabin ----------
    await stage(70, '正在挂起灯串与藏好礼物…');
    this.volumetrics = new VolumetricLights(this.scene);
    this.gifts = new GiftSystem(this.scene, this.M, this.tex, this.particles);
    this.gifts.gifts.forEach((g) => {
      this.interaction.addOutdoor(g.group, { type: 'gift', index: g.index, id: g.def.id, label: '点击 · 打开神秘礼物' });
    });
    // hero tree is clickable
    this.interaction.addOutdoor(this.tree.group, { type: 'tree', label: '点击 · 为圣诞树挂上一枚新装饰' });
    // interior cabin
    this.cabinInterior = new CabinInterior(this.scene, this.M, this.tex, this.light);
    this.cabinInterior.stockings.forEach((s, i) => {
      this.interaction.addInterior(s.group, { type: 'stocking', index: i, label: '点击 · 看看圣诞袜里藏着什么' });
    });
    this.interaction.addInterior(this.cabinInterior.fireHit, { type: 'fire', label: '点击 · 添柴 / 拨弄炉火' });
    this.interaction.addInterior(this.cabinInterior.doorHit, { type: 'exit', label: '点击 · 推门回到雪夜小镇' });
    this.cabinInterior.onSpark = (pos, opts) => this.particles && this.particles.burst(pos, opts);
  }

  /** Smooth camera height helper re-exported for main */
  walkHeight(x, z) { return walkHeight(x, z); }

  /** Build one distant snow-range layer (called per frame after the loader ends on phones) */
  buildMountainsStep() {
    const m = this.decorations && this.decorations.mountains;
    return m ? m.buildNext() : null;
  }

  mountainsBuilt() {
    const m = this.decorations && this.decorations.mountains;
    return !m || m.isBuilt;
  }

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