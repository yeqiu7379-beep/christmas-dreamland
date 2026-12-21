// ============================================================
// GiftSystem — six hidden gift boxes around town.
//  • soft pulsing shimmer + bobbing so they can be discovered
//  • click → shake → lid pops off → sparkle burst → blessing card
//  • Gift Shop hint lights a guiding beam over one hidden box
// ============================================================
import * as THREE from 'three';
import { LAYOUT } from '../world/Layout.js?v=mxxgmrqc';
import { clamp, damp, mulberry32, TAU } from '../core/Utils.js?v=mxxgmrqc';

const WRAP_COLORS = { toyRed: 0x8f2029, toyBlue: 0x26457c, toyGreen: 0x1f4a38, toyCream: 0xd9c9a9, toyGold: 0xc7963f };
const RIBBON_COLORS = { toyGold: 0xe6b355, toyRed: 0xa82630, toyCream: 0xefe3cc };

export const BLESSINGS = {
  g1: { title: '愿你被温柔以待', text: '雪落无声，而有人把你放在心上。愿这个冬天，所有等待都有回音，所有归途都亮着灯。', sub: 'May you be held gently by this winter.', seal: '❄' },
  g2: { title: '愿你步履生光', text: '冰面会映出月光，努力会留下回响。愿你走过的每一步，都通向心之所向的地方。', sub: 'May every step you take reflect the light.', seal: '✦' },
  g3: { title: '愿你常有惊喜', text: '生活不必盛大，一点烛火、一声问候、一只藏在角落的礼盒，就足以照亮整个夜晚。', sub: 'May small wonders find you often.', seal: '✧' },
  g4: { title: '愿你心有炉火', text: '外面风雪再大，也总有一盏灯、一炉火、一个可以回去的地方。愿你永远有人等，有处归。', sub: 'May your heart always keep a hearth.', seal: '❈' },
  g5: { title: '愿你梦想成真', text: '圣诞老人记下了你的愿望——不是因为你乖巧，而是因为你一直认真而用力地生活着。', sub: 'May the wish you whisper come true.', seal: '★' },
  g6: { title: '愿你岁岁平安', text: '最后一份礼物藏在雪里，它不贵重，却最难得：平安、健康、被爱。愿你新岁胜旧年。', sub: 'Peace, health and love, year after year.', seal: '❤' },
};

export class GiftSystem {
  constructor(scene, M, tex, particles) {
    this.scene = scene;
    this.particles = particles;
    this.group = new THREE.Group();
    this.group.name = 'Gifts';
    scene.add(this.group);
    this.gifts = [];
    this.onReveal = null;     // (gift, blessing) => void
    this.onLidPop = null;     // (gift) => void (sound)
    this.onOpenedCount = null;

    const glowTex = tex.glow;
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const torusGeo = new THREE.TorusGeometry(1, 0.3, 8, 18);

    LAYOUT.gifts.forEach((def, i) => {
      const wrapColor = WRAP_COLORS[def.wrap] ?? 0x8f2029;
      const ribColor = RIBBON_COLORS[def.ribbon] ?? 0xe6b355;
      const wrapMat = new THREE.MeshStandardMaterial({ color: wrapColor, roughness: 0.36, metalness: 0.18, emissive: wrapColor, emissiveIntensity: 0.12 });
      const ribMat = new THREE.MeshStandardMaterial({ color: ribColor, roughness: 0.3, metalness: 0.7, emissive: ribColor, emissiveIntensity: 0.22 });

      const g = new THREE.Group();
      g.position.set(def.x, def.y, def.z);
      g.rotation.y = def.rot;
      const baseY = def.y;
      const rnd = mulberry32(100 + i * 13);

      // --- base ---
      const base = new THREE.Group();
      const bw = 0.78, bh = 0.6, bd = 0.78;
      const b1 = new THREE.Mesh(boxGeo, wrapMat); b1.scale.set(bw, bh, bd); b1.position.y = bh / 2; b1.castShadow = true; b1.receiveShadow = true;
      const r1 = new THREE.Mesh(boxGeo, ribMat); r1.scale.set(bw + 0.02, bh + 0.02, 0.15); r1.position.y = bh / 2;
      const r2 = new THREE.Mesh(boxGeo, ribMat); r2.scale.set(0.15, bh + 0.02, bd + 0.02); r2.position.y = bh / 2;
      base.add(b1, r1, r2);

      // --- lid (pivot at its bottom so it can lift cleanly) ---
      const lid = new THREE.Group();
      lid.position.y = bh;
      const lw = bw + 0.1, lh = 0.17, ld = bd + 0.1;
      const l1 = new THREE.Mesh(boxGeo, wrapMat); l1.scale.set(lw, lh, ld); l1.position.y = lh / 2; l1.castShadow = true;
      const lr1 = new THREE.Mesh(boxGeo, ribMat); lr1.scale.set(lw + 0.02, lh + 0.02, 0.15); lr1.position.y = lh / 2;
      const lr2 = new THREE.Mesh(boxGeo, ribMat); lr2.scale.set(0.15, lh + 0.02, ld + 0.02); lr2.position.y = lh / 2;
      lid.add(l1, lr1, lr2);
      // bow: two loops + knot
      const bowL = new THREE.Mesh(torusGeo, ribMat); bowL.scale.set(0.14, 0.09, 0.11); bowL.position.set(-0.15, lh + 0.1, 0); bowL.rotation.set(Math.PI / 2, 0, 0.5);
      const bowR = new THREE.Mesh(torusGeo, ribMat); bowR.scale.set(0.14, 0.09, 0.11); bowR.position.set(0.15, lh + 0.1, 0); bowR.rotation.set(Math.PI / 2, 0, -0.5);
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), ribMat); knot.position.set(0, lh + 0.09, 0);
      lid.add(bowL, bowR, knot);

      // inner light that escapes when opened
      const innerGlow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, color: 0xffd88c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      }));
      innerGlow.position.y = 0.5; innerGlow.scale.setScalar(1.6);
      base.add(innerGlow);

      // outer shimmer halo
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, color: 0xffcf7e, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      }));
      halo.position.y = 0.45; halo.scale.setScalar(2.1);
      g.add(halo);

      // hint beam (only visible while highlighted)
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xffd27a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
        depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.08, 8.5, 12, 1, true), beamMat);
      beam.position.y = 4.4;
      g.add(beam);

      g.add(base, lid);
      g.userData = { giftIndex: i, giftId: def.id };
      this.group.add(g);

      this.gifts.push({
        def, index: i, group: g, base, lid, halo, innerGlow, beam, beamMat,
        baseY, found: false, opening: false, openT: 0, lidVel: new THREE.Vector3(), lidSpin: new THREE.Vector3(),
        lidPopped: false, hint: 0, hintTarget: 0, phase: rnd() * TAU, restRot: def.rot, revealed: false,
      });
    });
  }

  /** Gift groups for raycasting */
  get targets() { return this.gifts.map((g) => g.group); }

  /** Find a gift (still hidden) and highlight it with a beam */
  hintGift(seconds = 14, giftId = null) {
    const candidates = this.gifts.filter((g) => !g.found);
    if (!candidates.length) return null;
    let target;
    if (giftId) target = candidates.find((g) => g.def.id === giftId) || candidates[0];
    else target = candidates[0];
    target.hintTarget = seconds;
    return target.def;
  }

  foundCount() { return this.gifts.filter((g) => g.found).length; }
  firstUnfound() { return this.gifts.find((g) => !g.found) || null; }

  /** Restore a gift that was opened in an earlier visit (no animation, lid already gone) */
  restoreFound(id) {
    const gift = this.gifts.find((g) => g.def.id === id);
    if (!gift || gift.found) return false;
    gift.found = true;
    gift.opening = false;
    gift.revealed = true;
    gift.lidPopped = true;
    gift.openT = 1;
    gift.lid.visible = false;
    gift.lidVel.set(0, 0, 0);
    gift.halo.material.opacity = 0.12;
    gift.innerGlow.material.opacity = 0.65;
    gift.hintTarget = 0;
    gift.hint = 0;
    gift.beam.visible = false;
    gift.beamMat.opacity = 0;
    gift.group.position.y = gift.baseY;
    gift.group.rotation.set(0, gift.restRot, 0);
    return true;
  }

  /** Begin the unboxing animation */
  open(gift) {
    if (!gift || gift.found || gift.opening) return false;
    gift.opening = true;
    gift.openT = 0;
    gift.lidPopped = false;
    gift.hintTarget = 0;
    return true;
  }

  update(dt, t) {
    for (const gift of this.gifts) {
      const g = gift.group;
      if (!gift.found) {
        // idle bob + slow sway + halo pulse
        g.position.y = gift.baseY + Math.sin(t * 1.5 + gift.phase) * 0.06;
        g.rotation.y = gift.restRot + Math.sin(t * 0.5 + gift.phase) * 0.38;
        g.rotation.z = 0;
        const pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + gift.phase);
        gift.halo.material.opacity = 0.2 + pulse * 0.22;
        gift.halo.scale.setScalar(1.9 + pulse * 0.5);
      }

      // hint beam
      if (gift.hintTarget > 0) {
        gift.hintTarget -= dt;
        if (gift.hintTarget <= 0) gift.hintTarget = 0;
      }
      gift.hint = damp(gift.hint, gift.hintTarget > 0 ? 1 : 0, 4, dt);
      gift.beamMat.opacity = gift.hint * (0.2 + 0.12 * Math.sin(t * 3.0 + gift.phase));
      gift.beam.scale.set(1 + gift.hint * 0.25 * Math.sin(t * 2.2), 1, 1 + gift.hint * 0.25 * Math.sin(t * 2.2));
      gift.beam.visible = gift.hint > 0.01;
      if (gift.hint > 0.05) {
        gift.halo.material.opacity = Math.max(gift.halo.material.opacity, gift.hint * (0.55 + 0.25 * Math.sin(t * 4.0)));
        gift.halo.scale.setScalar(2.3 + gift.hint * 0.9);
      }

      if (gift.opening) {
        gift.openT += dt;
        const tn = gift.openT;
        g.rotation.y = gift.restRot + Math.sin(tn * 26) * 0.1 * Math.max(0, 1 - tn / 0.5);
        // shake phase
        if (tn < 0.55) {
          const k = tn / 0.55;
          g.rotation.z = Math.sin(tn * 46) * 0.12 * (0.4 + k);
          const s = 1 + Math.sin(k * Math.PI) * 0.12;
          gift.base.scale.setScalar(s);
          g.position.y = gift.baseY + Math.sin(tn * 30) * 0.03;
        } else if (!gift.lidPopped) {
          // pop!
          gift.lidPopped = true;
          g.rotation.z = 0;
          gift.base.scale.setScalar(1);
          gift.lidVel.set((Math.random() - 0.5) * 1.4, 6.2, 1.6 + Math.random());
          gift.lidSpin.set((Math.random() - 0.5) * 8, 3.5, (Math.random() - 0.5) * 6);
          gift.found = true;
          gift.innerGlow.material.opacity = 0.95;
          const wp = new THREE.Vector3();
          g.getWorldPosition(wp); wp.y += 0.9;
          if (this.particles) {
            this.particles.burst(wp, { count: 54, colors: [0xffd27a, 0xffe9b8, 0xffb04a, 0xff8a9a, 0x9fd8ff], speed: 4.4, spread: 0.5, life: 1.25, gravity: -4.2, size: 0.3, upBias: 1.8 });
            this.particles.burst(wp, { count: 26, colors: [0xfff2d0], speed: 1.2, spread: 0.9, life: 1.6, gravity: 0.8, size: 0.16, upBias: 2.2 });
          }
          if (this.onLidPop) this.onLidPop(gift);
        } else {
          // lid flies away with gravity and spin
          gift.lidVel.y -= 11 * dt;
          gift.lid.position.x += gift.lidVel.x * dt;
          gift.lid.position.y += gift.lidVel.y * dt;
          gift.lid.position.z += gift.lidVel.z * dt;
          gift.lid.rotation.x += gift.lidSpin.x * dt;
          gift.lid.rotation.y += gift.lidSpin.y * dt;
          gift.lid.rotation.z += gift.lidSpin.z * dt;
          if (gift.lid.position.y < 0.02 && gift.lidVel.y < 0) {
            // landed: stop with a small bounce clamp
            gift.lid.position.y = 0.02;
            gift.lidVel.y *= -0.32;
            gift.lidVel.x *= 0.5; gift.lidVel.z *= 0.5;
            gift.lidSpin.multiplyScalar(0.4);
          }
        }
        // reveal blessing slightly after the pop
        if (gift.openT > 0.78 && !gift.revealed) {
          gift.revealed = true;
          gift.opening = false;
          g.rotation.z = 0;
          if (this.onReveal) this.onReveal(gift, BLESSINGS[gift.def.id]);
          if (this.onOpenedCount) this.onOpenedCount(this.foundCount());
        }
      } else if (gift.found) {
        // opened: settle halo & inner glow
        gift.halo.material.opacity = damp(gift.halo.material.opacity, 0.12, 2, dt);
        gift.innerGlow.material.opacity = 0.55 + 0.2 * Math.sin(t * 2.4 + gift.phase);
        g.rotation.y = gift.restRot + Math.sin(t * 0.3 + gift.phase) * 0.12;
        g.position.y = damp(g.position.y, gift.baseY, 4, dt);
      }
    }
  }
}