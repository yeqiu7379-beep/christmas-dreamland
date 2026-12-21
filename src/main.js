// ============================================================
// Christmas Dreamland — Main entry
// Wires together scene, world, weather, lighting, interaction,
// audio and UI, then drives the render loop.
// ============================================================
import * as THREE from 'three';
import { SceneManager, QUALITY_PRESETS } from './core/SceneManager.js?v=mxxgmrqc';
import { createTextures } from './core/Textures.js?v=mxxgmrqc';
import { loadPbrTextures, buildEnvironment } from './core/PbrTextures.js?v=mxxgmrqc';
import { createMaterials } from './world/Materials.js?v=mxxgmrqc';
import { LightManager } from './systems/LightManager.js?v=mxxgmrqc';
import { WeatherSystem, WEATHER_PRESETS, compassName } from './systems/WeatherSystem.js?v=mxxgmrqc';
import { InteractionSystem } from './systems/InteractionSystem.js?v=mxxgmrqc';
import { SparkBurstSystem } from './systems/Particles.js?v=mxxgmrqc';
import { AudioSystem } from './systems/AudioSystem.js?v=mxxgmrqc';
import { UIController } from './ui/UIController.js?v=mxxgmrqc';
import { World } from './world/World.js?v=mxxgmrqc';
import { LAYOUT } from './world/Layout.js?v=mxxgmrqc';
import { PALETTES, LIGHT_MODES, treeRadiusAt } from './world/TreeSystem.js?v=mxxgmrqc';
import { BLESSINGS } from './entities/GiftSystem.js?v=mxxgmrqc';
import { WishCardSystem } from './entities/WishCardSystem.js?v=mxxgmrqc';
import { SharedMusicBox, RADIO_MAX_TRACKS } from './systems/SharedMusicBox.js?v=mxxgmrqc';
import { clamp, damp, TAU } from './core/Utils.js?v=mxxgmrqc';

const STORE_KEY = 'christmas_dreamland_prefs_v1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

const HOUSE_STORIES = [
  { title: '姜饼香的小屋', text: '窗台上晾着刚出炉的姜饼，糖霜还没干透。屋里传来孩子们数着日子等雪的声音。', sub: 'A house that smells of gingerbread.' },
  { title: '挂满干花的小屋', text: '门廊上挂着风干的松枝与橙片，屋主说，这是把夏天晒干，留给冬天慢慢闻。', sub: 'Summer, dried and saved for winter.' },
  { title: '钟表匠的小屋', text: '阁楼的圆窗后摆满了各式各样的钟。奇怪的是，它们都停在了同一个下雪的午夜。', sub: 'Every clock stopped at the same snowy midnight.' },
  { title: '看书人的小屋', text: '暖黄的灯下摊开着一本旧童话，最后一页写着：“读到这里的人，今夜会做一个好梦。”', sub: 'A storybook left open under a warm lamp.' },
];

class ChristmasDreamland {
  constructor() {
    this.t = 0;
    this._timeline = [];
    this._uiTimer = 0;
    this.settings = {
      quality: 'high',
      bloom: true,
      shadows: true,
      musicVol: 0.7,
      sfxVol: 0.8,
      musicOn: true,
      sfxOn: true,
      ambienceOn: true,
    };
    this.prefs = this._loadPrefs();
    this.qualityKey = this.prefs.quality || null;
    this.giftHinted = new Set();
    this.entered = false;
    this._lastWeatherChip = '';
    this._sharedTok = 0;
  }

  _loadPrefs() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  _savePrefs() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(this.prefs)); } catch (e) { /* ignore */ }
  }
  after(delay, fn) { this._timeline.push({ at: this.t + delay, fn }); }
  _runTimeline() {
    if (!this._timeline.length) return;
    const due = [];
    this._timeline = this._timeline.filter((item) => {
      if (item.at <= this.t) { due.push(item); return false; }
      return true;
    });
    due.forEach((d) => { try { d.fn(); } catch (e) { console.warn(e); } });
  }

  // ============================================================
  // Boot sequence
  // ============================================================
  async boot() {
    this.ui = new UIController(this._uiHandlers());
    // touch / phone detection (coarse pointer without a fine pointer available)
    const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const fine = !!(window.matchMedia && window.matchMedia('(any-pointer: fine)').matches);
    this.touchMode = coarse || ((navigator.maxTouchPoints || 0) > 0 && !fine);
    this.ui.setTouchMode(this.touchMode);
    this.ui.setProgress(4, '正在唤醒雪夜…');
    await nextFrame();

    const canvas = document.getElementById('scene');
    // decide the target quality up front so the renderer allocates its HDR targets once
    const preferredQ = this.qualityKey || (this.touchMode ? 'low' : null);
    try {
      this.sm = new SceneManager(canvas, preferredQ);
    } catch (err) {
      console.error(err);
      this.ui.showFatal('无法初始化 WebGL 渲染器。请使用支持 WebGL2 的桌面浏览器（Chrome / Edge / Firefox / Safari 最新版），并确认已开启硬件加速。');
      return;
    }
    this.scene = this.sm.scene;
    this.camera = this.sm.camera;

    // quality: saved preference → auto-detect (phones default to 流畅 so roaming stays smooth)
    const qKey = this.qualityKey || (this.touchMode ? 'low' : (this.sm.autoQuality || 'high'));
    this.qualityKey = qKey;
    if (this.prefs.shadows !== undefined) this.settings.shadows = this.prefs.shadows;
    if (this.prefs.bloom !== undefined) this.settings.bloom = this.prefs.bloom;

    this.ui.setProgress(12, '正在加载写实材质与夜空…');
    await nextFrame();
    this.pbr = await loadPbrTextures(
      this.sm.renderer.capabilities.getMaxAnisotropy(),
      (ratio) => this.ui.setProgress(22 + Math.round(ratio * 5), '正在加载写实材质与夜空…'),
      (ratio) => this.ui.setProgress(12 + Math.round(ratio * 10), '正在加载写实材质与夜空…')
    );
    this.ui.setProgress(27, '研磨雪夜的色彩与木纹…');
    await nextFrame();
    this.tex = createTextures();
    this.M = createMaterials(this.tex, this.pbr);

    this.ui.setProgress(34, '点亮月光与街灯…');
    await nextFrame();
    this.light = new LightManager(this.scene);

    this.ui.setProgress(42, '搭建冬日小镇与圣诞巨松…');
    await nextFrame();
    this.particles = new SparkBurstSystem(this.scene);
    this.weather = new WeatherSystem(this.scene, this.tex);
    this.interaction = new InteractionSystem(this.camera, canvas);
    this.audio = new AudioSystem();
    this.world = new World(this.scene, {
      tex: this.tex, M: this.M, pbr: this.pbr, light: this.light, interaction: this.interaction, particles: this.particles,
      quality: this.qualityKey,
    });
    // build the town in stages so the loader bar keeps painting between the heavy steps
    await this.world.build((pct, label) => this.ui.setProgress(pct, label));

    // night-sky HDRI → image based lighting: cool sky sheen on wet cobbles, ice, gold & glass
    this.envRT = buildEnvironment(this.sm.renderer, this.pbr.hdri);
    this.scene.environment = this.envRT.texture;
    this.envOutdoor = 0.42;
    this.envInterior = 0.14;
    this.scene.environmentIntensity = this.envOutdoor;
    this.outdoorFog = this.scene.fog;
    this.interiorFog = new THREE.FogExp2(0x150d08, 0.02);
    this.outdoorBg = new THREE.Color(0x070d20);
    this.interiorBg = new THREE.Color(0x0b0706);
    this._restoreGiftProgress();

    // shared wish cards hanging on the hero tree (loaded on enter)
    this.cards = new WishCardSystem(this.scene, { tree: this.world.tree });
    this.cards.onChange = () => this.syncCardsUI();
    this.cards.onRemoteNew = (list) => {
      const first = list[0];
      const msg = list.length === 1
        ? `圣诞树上多了一张新卡片 ——「${first.t.slice(0, 14)}${first.t.length > 14 ? '…' : ''}」`
        : `圣诞树上新挂上了 ${list.length} 张卡片`;
      this.ui.toast(msg, { icon: '✎', duration: 4200 });
    };

    // dream radio — shared music box (audience-uploaded clips, one shared playlist)
    this.radio = new SharedMusicBox();
    this.radio.onChange = () => this.syncSharedUI();
    this.radio.onRemoteNew = (list) => {
      const first = list[list.length - 1];
      const msg = list.length === 1
        ? `梦境电台新增了一首《${first.title}》`
        : `梦境电台新增了 ${list.length} 首新声音`;
      this.ui.toast(msg, { icon: '♪', duration: 4200 });
    };
    this.audio.onSharedStep = (dir) => this._stepShared(dir);
    this.audio.onSharedEnded = () => this._stepShared(1);
    this.ui.setRadioName(this.radio.getSavedName());
    this.radio.start();

    this.ui.setProgress(74, '藏好礼物，生起炉火…');
    await nextFrame();
    this._wireWorldCallbacks();
    this._wireInteraction();

    this.ui.setProgress(90, '等待初雪落下…');
    await nextFrame();

    // initial state
    this.applyQuality(this.qualityKey, false);
    this.weather.setPreset('snow');
    this.weather.setWindAngle(315);
    this.syncWeatherUI(true);
    this.syncGiftUI();
    this.syncMusicUI();
    this.ui.refreshTree({ lit: false, palette: 'warm', mode: 'steady', ornCount: 0, orbColors: [] });
    this.ui.refreshSettings({ quality: this.qualityKey, bloom: this.settings.bloom, shadows: this.settings.shadows, hint: QUALITY_PRESETS[this.qualityKey].hint });

    // hidden-tab safety for the audio scheduler
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.audio.ready && this.audio.playing) {
        this.audio._loopStart = this.audio.ctx.currentTime + 0.15;
        this.audio._idx = 0;
      }
    });

    this.ui.setProgress(100, '雪夜已就绪');
    await sleep(260);
    this.ui.finishLoading();
    this.ui.setBootInfo({ quality: this.qualityKey, gpu: this.sm.gpuName || '', touch: this.touchMode });

    // The distant snow ranges stream in one layer per frame right after the
    // loader finishes: they never delay the "进入" button, and by the time
    // the intro fades out the full mountain ring is already standing.
    this._queueMountains();

    this._last = performance.now();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  /** Build the 3D snow ranges layer-by-layer in the background (near → wall → far). */
  _queueMountains() {
    const step = () => {
      if (!this.world || this.world.mountainsBuilt()) return;
      this.world.buildMountainsStep();
      // yield between layers so taps / CSS transitions on the title screen never stutter
      setTimeout(() => requestAnimationFrame(step), 90);
    };
    // let the "推门而入" button settle first; the ranges stream in quietly behind the intro
    setTimeout(() => requestAnimationFrame(step), 650);
  }

  // ============================================================
  // Wiring
  // ============================================================
  _wireWorldCallbacks() {
    const tree = this.world.tree;
    const gifts = this.world.gifts;
    const cabin = this.world.cabinInterior;

    tree.onOrnament = null;

    gifts.onLidPop = (gift) => {
      if (gift && gift.def) this.giftHinted.add(gift.def.id);
      this._saveGiftProgress();
      this.syncGiftUI();
    };
    gifts.onReveal = (gift, blessing) => {
      this._saveGiftProgress();
      const found = gifts.foundCount();
      const total = gifts.gifts.length;
      this.syncGiftUI();
      this.ui.refreshGifts(this._giftListData(), found, total);
      const all = found >= total;
      this.ui.showModal({
        kicker: all ? 'ALL GIFTS FOUND · 圆满' : `MYSTERY GIFT · ${found} / ${total}`,
        title: blessing.title,
        text: blessing.text,
        sub: blessing.sub,
        seal: blessing.seal,
        actions: [{
          label: all ? '迎接极光与烟花' : '收下祝福',
          primary: true,
          onClick: () => {
            this.ui.hideModal();
            this.audio.sfx('ui');
            if (all) this.celebrate();
          },
        }],
      });
      this.ui.pulseChip(this.ui.elChipGifts);
    };
    gifts.onOpenedCount = () => {};

    cabin.onStockingOpened = (i, surprise, pos) => {
      this.particles.burst(pos, { count: 34, colors: [surprise.color, 0xffe1a1, 0xfff3d6], speed: 2.3, spread: 0.35, life: 1.1, gravity: -2.2, size: 0.2, upBias: 1.6 });
    };
    cabin.onFireToggled = (on) => {
      this.audio.sfx('toggleFire', { on });
    };
  }

  _wireInteraction() {
    this.interaction.onHover = (info, x, y) => {
      this.ui.setPrompt(info, x, y);
    };
    this.interaction.onClick = (info, hit) => this._handleClick(info, hit);
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Escape') return;
      if (this.ui.modalOpen) this.ui.hideModal();
      else if (this.world && this.world.inCabin) this.exitCabin();
      else if (this.ui.activePanel) this.ui.closePanel();
    });
  }

  _handleClick(info, hit) {
    if (!this.entered) return;
    const audio = this.audio;
    switch (info.type) {
      case 'tree': {
        const tree = this.world.tree;
        const res = tree.addOrnament();
        if (!res) { this.ui.toast('树上已经挂满了 30 枚彩球，不能再挂啦', { icon: '✦' }); return; }
        const wp = res.position.clone();
        const col = new THREE.Color(res.color);
        this.particles.burst(wp, {
          count: 22, colors: [res.color, 0xffe9b8, 0xffffff], speed: 2.4, spread: 0.25, life: 0.85, gravity: -2.2, size: 0.2, upBias: 1.0,
          dir: new THREE.Vector3(wp.x, 0, wp.z).normalize().multiplyScalar(0.6),
        });
        audio.sfx('ornament');
        const n = tree.ornamentCount;
        this.ui.refreshTree({ ornCount: n, orbColors: this._ornColorList(n) });
        if (n === 1) this.ui.toast('第一枚彩球挂上了巨松，继续点击可以为它添上新装饰', { icon: '✦' });
        else if (n === 30) this.ui.toast('三十枚彩球已全部挂好——这棵圣诞树独一无二', { icon: '✦', duration: 4600 });
        break;
      }
      case 'gift': {
        const gift = this.world.gifts.gifts[info.index];
        if (!gift) return;
        if (gift.found || gift.opening) { this.ui.toast('这份礼物已经开启过了，去别处找找看吧', { icon: '✦' }); return; }
        if (this.world.gifts.open(gift)) {
          audio.sfx('gift');
          this.giftHinted.add(gift.def.id);
          this._saveGiftProgress();
        }
        break;
      }
      case 'house': this._showHouseCard(info.index); break;
      case 'building': this._showBuildingCard(info.id); break;
      case 'stocking': {
        const s = this.world.cabinInterior.openStocking(info.index);
        if (!s) { this.ui.toast('这只圣诞袜已经空了，看看别的袜子吧', { icon: '🧦' }); return; }
        audio.sfx('stocking');
        break;
      }
      case 'fire': {
        this.world.cabinInterior.toggleFire();
        break;
      }
      case 'exit': this.exitCabin(); break;
      case 'card': this._showCardModal(info.id); break;
    }
  }

  // ============================================================
  // Wish cards on the tree
  // ============================================================
  _fmtCardDate(ts) {
    const d = new Date(ts || Date.now());
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  }

  syncCardsUI() {
    if (!this.cards) return;
    const myIds = new Set(this.cards.mine.map((c) => c.id));
    this.ui.refreshCards({ cards: this.cards.cards, status: this.cards.status, pending: this.cards.pending.length, myIds });
    // little dot on the dock button while the panel is closed? (only when there are cards and panel is closed is noise; skip)
  }

  _showCardModal(id) {
    const card = this.cards ? this.cards.getById(id) : null;
    if (!card) { this.ui.toast('这张卡片好像被风带走了…', { icon: '✎' }); return; }
    const mine = this.cards.isMine(card.id);
    this.audio.sfx('chime');
    this.ui.showModal({
      kicker: mine ? 'YOUR WISH ON THE TREE' : 'A WISH ON THE TREE · 心愿卡片',
      seal: '✎',
      title: '一张挂在树上的心愿卡片',
      text: `“${card.t}”`,
      sub: `—— ${card.n || '匿名旅人'} · ${this._fmtCardDate(card.ts)}${mine ? ' · 你写的' : ''}`,
      actions: [
        {
          label: '我也写一张', primary: true,
          onClick: () => {
            this.ui.hideModal();
            this.ui.openPanel('cards');
            this.ui.focusCardForm();
          },
        },
        { label: '轻轻收好', onClick: () => this.ui.hideModal() },
      ],
    });
  }

  async _onCardSubmit(text, name) {
    if (!this.cards) return;
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) { this.ui.toast('先写下一点心愿或祝福吧', { icon: '✎' }); return; }
    this.ui.setCardSubmitting(true);
    const res = await this.cards.add(clean, name);
    this.ui.setCardSubmitting(false);
    if (!res.ok) {
      if (res.reason === 'fast') this.ui.toast('刚挂上一张，喘口气再写下一张吧', { icon: '✎', duration: 2600 });
      else if (res.reason === 'limit') this.ui.toast('今天已经写了 20 张卡片啦，明天再来吧', { icon: '✎', duration: 3200 });
      return;
    }
    this.ui.clearCardForm(true);
    this.audio.sfx('ornament');
    const wp = this.cards.getWorldPosition(res.card.id);
    if (wp) {
      this.particles.burst(wp, {
        count: 26, colors: [0xffe9b8, 0xffd27a, 0xffffff, 0xf7c9c0], speed: 1.9, spread: 0.3, life: 1.0, gravity: 0.25, size: 0.17, upBias: 0.7,
      });
    }
    this.ui.toast(
      res.synced ? '卡片已挂上圣诞树——所有来到这里的人都能看见它' : '卡片已挂上圣诞树（网络不可用，联网后会自动同步给大家）',
      { icon: '✎', duration: res.synced ? 3800 : 5200 }
    );
    this.syncCardsUI();
  }

  async _onCardRefresh() {
    if (!this.cards) return;
    const ok = await this.cards.refresh();
    this.syncCardsUI();
    this.ui.toast(ok ? `卡片已刷新 · 树上共有 ${this.cards.total} 张` : '暂时连不上共享卡片服务器，稍后再试', { icon: '✎', duration: 2600 });
  }

  _ornColorList(n) {
    const cols = ['#e8b04e', '#c22b3c', '#3a63c8', '#d9739f', '#2f9c6a', '#dfe6f2', '#c9743a'];
    return Array.from({ length: n }, (_, i) => cols[i % cols.length]);
  }
  _giftListData() {
    const names = this.world.gifts.gifts.map((g) => g.def);
    return names.map((def, i) => {
      const gift = this.world.gifts.gifts[i];
      return {
        name: def.name,
        clue: def.clue,
        found: gift.found,
        hinted: this.giftHinted.has(def.id),
        blessingTitle: gift.found ? (this._blessingTitle(def.id)) : '',
      };
    });
  }
  _blessingTitle(id) {
    return BLESSINGS[id] ? BLESSINGS[id].title : '';
  }
  /** Gift progress is kept in localStorage so gifts stay opened after a reload / next visit */
  _saveGiftProgress() {
    const gifts = this.world && this.world.gifts;
    if (!gifts) return;
    this.prefs.giftsFound = gifts.gifts.filter((g) => g.found).map((g) => g.def.id);
    this.prefs.giftsHinted = Array.from(this.giftHinted);
    this._savePrefs();
  }
  _restoreGiftProgress() {
    const gifts = this.world && this.world.gifts;
    if (!gifts) return;
    const found = Array.isArray(this.prefs.giftsFound) ? this.prefs.giftsFound : [];
    const hinted = Array.isArray(this.prefs.giftsHinted) ? this.prefs.giftsHinted : [];
    found.forEach((id) => gifts.restoreFound(id));
    hinted.forEach((id) => this.giftHinted.add(id));
  }

  // ============================================================
  // Building cards
  // ============================================================
  _showHouseCard(i) {
    const s = HOUSE_STORIES[i % HOUSE_STORIES.length];
    this.audio.sfx('chime');
    this.ui.showModal({
      kicker: `OLD TOWN HOUSE · No.${i + 1}`,
      title: s.title, text: s.text, sub: s.sub, seal: '❈',
      actions: [
        { label: '在门前许个愿', primary: true, onClick: () => { this.ui.hideModal(); this.audio.sfx('chime'); this._sparkleAtHouse(i); this.ui.toast('屋檐上有细雪被风轻轻扬起 ✦'); } },
        { label: '继续漫步', onClick: () => this.ui.hideModal() },
      ],
    });
  }

  _sparkleAtHouse(i) {
    const h = this.world.houses[i];
    if (!h) return;
    const p = new THREE.Vector3(0, h.wallTop + 0.6, h.d / 2 + 1.2).applyMatrix4(h.group.matrixWorld);
    this.particles.burst(p, { count: 40, colors: [0xffe1a1, 0xfff3d6, 0xbfe0ff], speed: 2.6, spread: 0.8, life: 1.4, gravity: -1.2, size: 0.24, upBias: 1.8 });
  }

  _showBuildingCard(id) {
    const audio = this.audio;
    if (id === 'cabin') { this.enterCabin(); return; }
    if (id === 'giftshop') {
      const def = this.world.gifts.hintGift(14);
      audio.sfx('chime');
      if (!def) {
        this.ui.showModal({
          kicker: 'GIFT SHOP · 礼品店', title: '礼品店老板的祝福',
          text: '“六份礼物都被你找到啦？那我的橱窗可没有什么能难住你了。挑一枚彩球，去把广场的圣诞树打扮得更漂亮吧。”',
          sub: 'You found them all — the shopkeeper is impressed.', seal: '✦',
          actions: [{ label: '谢谢老板', primary: true, onClick: () => this.ui.hideModal() }],
        });
        return;
      }
      this.giftHinted.add(def.id);
      this._saveGiftProgress();
      this.syncGiftUI();
      this.ui.showModal({
        kicker: 'A CLUE FROM THE SHOP', title: '礼品店老板的悄悄话',
        text: `“${def.clue}”`,
        sub: `线索指向「${def.name}」· 一道金色光柱会为你亮起 14 秒`, seal: '✧',
        actions: [
          { label: '记下了，这就去找', primary: true, onClick: () => { this.ui.hideModal(); audio.sfx('hint'); this.ui.toast('金色光柱已经亮起——跟着它走', { icon: '✦' }); } },
          { label: '再逛逛', onClick: () => this.ui.hideModal() },
        ],
      });
      return;
    }
    if (id === 'workshop') {
      audio.sfx('chime');
      this.ui.showModal({
        kicker: "SANTA'S WORKSHOP", title: '圣诞老人工作室',
        text: '炉火噼啪，木槌轻响。精灵们正在为明晚的雪橇做最后的检查。据说摇响门边那串雪橇铃，会为一整年带来好运气。',
        sub: 'Where every wish is wrapped by hand.', seal: '★',
        actions: [
          {
            label: '摇响雪橇铃', primary: true,
            onClick: () => {
              this.ui.hideModal();
              audio.sfx('sleigh');
              this.ui.toast('叮叮当——清脆的铃声回荡在整个雪夜', { icon: '✦', duration: 4200 });
              const w = this.world.workshop;
              const p = new THREE.Vector3(0, w.wallTop + w.roofH + 1.2, 1.2).applyMatrix4(w.group.matrixWorld);
              this.particles.burst(p, { count: 70, colors: [0xffd27a, 0xffe9b8, 0xffb04a, 0xbfe0ff], speed: 5.2, spread: 1.0, life: 1.6, gravity: -2.4, size: 0.32, upBias: 1.6 });
              this.after(0.5, () => {
                const p2 = new THREE.Vector3(7.4, 6.2, 1.5).applyMatrix4(w.group.matrixWorld);
                this.particles.burst(p2, { count: 40, colors: [0xffd27a, 0x9fd8ff], speed: 3.6, spread: 0.8, life: 1.4, gravity: -2.0, size: 0.26, upBias: 1.6 });
              });
              this.world.sky.setAurora(Math.max(this.world.sky.auroraTarget, 0.72));
            },
          },
          { label: '轻轻离开', onClick: () => this.ui.hideModal() },
        ],
      });
    }
  }

  // ============================================================
  // Tree
  // ============================================================
  _toggleTree() {
    const tree = this.world.tree;
    const audio = this.audio;
    if (!tree.isLit) {
      tree.setLit(true);
      audio.sfx('ignite');
      this.ui.toast('圣诞树被点亮了——灯火自树根一路蔓延到星辰', { icon: '✦', duration: 4200 });
      this.ui.pulseChip(this.ui.elChipWeather);
      this.world.sky.setAurora(Math.max(this.world.sky.auroraTarget, 0.68));
      const pal = PALETTES[tree.paletteKey].colors;
      for (let k = 0; k < 26; k++) {
        this.after(k * 0.115, () => {
          const u = k / 25;
          const y = 2.4 + u * 13.6;
          const a = u * 9.0 + Math.random() * 1.2;
          const r = treeRadiusAt(Math.min(y, 15.7)) + 0.35;
          this.particles.burst(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), {
            count: 9, colors: [pal[k % pal.length], 0xfff0cc, 0xffffff], speed: 1.5, spread: 0.4, life: 0.9, gravity: 0.5, size: 0.17, upBias: 1.0,
          });
        });
      }
      this.after(3.3, () => {
        this.particles.burst(new THREE.Vector3(0, 17.0, 0), { count: 70, colors: [0xffe1a1, 0xfff3d6, 0xffc45e], speed: 4.5, spread: 0.4, life: 1.7, gravity: -0.8, size: 0.3, upBias: 1.8 });
        this.audio.sfx('chime');
      });
    } else {
      tree.setLit(false);
      audio.sfx('ui');
      this.ui.toast('圣诞树暂时熄灭了，星光沉入了树梢', { icon: '✦' });
      if (this.world.sky.auroraTarget < 0.6) this.world.sky.setAurora(0.42);
    }
    this.ui.refreshTree({ lit: tree.isLit });
  }

  // ============================================================
  // Gifts celebration
  // ============================================================
  celebrate() {
    this.audio.sfx('complete');
    this.world.sky.setAurora(1.0);
    const palettes = [
      [0xffd27a, 0xffe9b8, 0xffb04a], [0x9fd8ff, 0xd8f2ff, 0x6fb8ff], [0xff8a9a, 0xffc2c8, 0xffd27a],
      [0x8cf5c0, 0xd4ffe6, 0x9fd8ff], [0xc58bff, 0xffb3e6, 0xfff3d6],
    ];
    for (let k = 0; k < 16; k++) {
      this.after(0.35 + k * 0.42, () => {
        const a = Math.random() * TAU, r = 10 + Math.random() * 24;
        const origin = new THREE.Vector3(Math.cos(a) * r, 17 + Math.random() * 12, Math.sin(a) * r);
        this.particles.burst(origin, { count: 86, colors: palettes[k % palettes.length], speed: 8.5, spread: 1.0, life: 2.0, gravity: -1.8, size: 0.5, upBias: 0.15, cone: 0.55 });
        this.particles.burst(origin, { count: 26, colors: [0xfff3d6], speed: 2.5, spread: 1.2, life: 2.4, gravity: -0.6, size: 0.22, upBias: 0.1 });
        if (k % 2 === 0) this.audio.sfx('sleigh');
        else this.audio.sfx('hint');
      });
    }
    this.ui.toast('六份礼物已全部寻获——极光与烟花为你绽放', { icon: '✦', duration: 5600 });
  }

  // ============================================================
  // Cabin transitions
  // ============================================================
  async enterCabin() {
    if (this.world.inCabin) return;
    this.ui.closePanel();
    this.ui.setPrompt(null);
    await this.ui.fadeThrough(() => {
      this.world.enterCabin();
      this.weather.group.visible = false;
      this.interaction.enterInterior();
      this.ui.setInCabin(true);
      this.scene.fog = this.interiorFog;
      this.scene.background.copy(this.interiorBg);
      this.scene.environmentIntensity = this.envInterior;
      this.sm.setExposure(1.02);
    });
    this.audio.sfx('toggleFire', { on: true });
    this.audio.sfx('chime');
    this.ui.toast(this.touchMode ? '欢迎回到壁炉小屋 · 轻点圣诞袜与炉火，或点上方「离开小屋」' : '欢迎回到壁炉小屋 · 点击圣诞袜与炉火，或按 Esc 离开', { icon: '✦', duration: 4200 });
  }

  async exitCabin() {
    if (!this.world.inCabin) return;
    this.ui.setPrompt(null);
    await this.ui.fadeThrough(() => {
      this.world.exitCabin();
      this.weather.group.visible = true;
      this.interaction.exitInterior();
      this.ui.setInCabin(false);
      this.scene.fog = this.outdoorFog;
      this.scene.background.copy(this.outdoorBg);
      this.scene.environmentIntensity = this.envOutdoor;
      this.sm.setExposure(1.05);
    });
    this.audio.sfx('chime');
    this.ui.toast('推开木门，雪夜的凉意扑面而来', { icon: '❄' });
  }

  // ============================================================
  // UI handlers
  // ============================================================
  _uiHandlers() {
    return {
      onEnter: () => this._onEnter(),
      onExitCabin: () => this.exitCabin(),
      onTreeIgnite: () => this._toggleTree(),
      onTreeColor: (p) => {
        this.world.tree.setPalette(p);
        this.audio.sfx('ui');
        this.ui.toast(`彩灯换成了「${PALETTES[p].label}」`, { icon: '✦', duration: 2400 });
      },
      onTreeMode: (m) => {
        this.world.tree.setMode(m);
        this.audio.sfx('ui');
        this.ui.toast(`灯光模式 · ${LIGHT_MODES[m]}`, { icon: '✦', duration: 2400 });
      },
      onWeatherPreset: (p) => {
        this.weather.setPreset(p);
        this.syncWeatherUI(true);
        this.audio.sfx(p === 'blizzard' ? 'hint' : 'ui');
        const msg = { light: '雪势渐小，夜色清澈了几分', snow: '中雪纷飞，正是散步的好时候', blizzard: '暴雪将至——风声呼啸，能见度骤降' };
        this.ui.toast(msg[p], { icon: '❄' });
      },
      onDensity: (v) => { this.weather.setDensity(v); this.weather.preset = 'custom'; this.syncWeatherUI(false); },
      onWindAngle: (v) => { this.weather.setWindAngle(v); this.weather.preset = 'custom'; this.syncWeatherUI(false); },
      onWindStrength: (v) => { this.weather.setWindStrength(v); this.weather.preset = 'custom'; this.syncWeatherUI(false); },
      onTrackSelect: (i) => {
        this.audio.selectTrack(i);
        this.syncMusicUI();
        this.audio.sfx('ui');
      },
      onPlayPause: () => { this.audio.toggle(); this.syncMusicUI(); this.audio.sfx('ui'); },
      onPrev: () => { this.audio.prev(); this.syncMusicUI(); this.audio.sfx('ui'); },
      onNext: () => { this.audio.next(); this.syncMusicUI(); this.audio.sfx('ui'); },
      onMusicVol: (v) => { this.audio.setMusicVolume(v); this.prefs.musicVol = v; this._savePrefs(); },
      onSfxVol: (v) => { this.audio.setSfxVolume(v); this.prefs.sfxVol = v; this._savePrefs(); },
      onToggleMusic: (on) => { this.settings.musicOn = on; this.audio.setMusicOn(on); this.syncMusicUI(); },
      onToggleSfx: (on) => { this.settings.sfxOn = on; this.audio.setSfxOn(on); this.syncMusicUI(); },
      onToggleAmbience: (on) => { this.settings.ambienceOn = on; this.audio.setAmbienceOn(on); this.syncMusicUI(); },
      onSharedSelect: (id) => this._playShared(id),
      onSharedUpload: (file, title, by) => this._uploadShared(file, title, by),
      onSharedDelete: (id) => this._deleteShared(id),
      onSharedRefresh: () => this._refreshRadio(),
      onQuality: (q) => {
        this.applyQuality(q, true);
        this.audio.sfx('ui');
        this.ui.toast(`画质已切换为「${QUALITY_PRESETS[q].name}」`, { icon: '✦', duration: 2600 });
      },
      onToggleBloom: (on) => { this.settings.bloom = on; this.sm.setBloomEnabled(on); this.prefs.bloom = on; this._savePrefs(); },
      onToggleShadows: (on) => {
        this.settings.shadows = on; this.prefs.shadows = on; this._savePrefs();
        this.light.moon.castShadow = on && this.sm.quality.shadows;
      },
      onResetView: () => {
        if (this.world.inCabin) { this.ui.toast('先离开小屋，再回到广场吧', { icon: '✦' }); return; }
        this.interaction.resetView();
        this.audio.sfx('ui');
        this.ui.toast('回到圣诞广场', { icon: '✦', duration: 2000 });
      },
      onPanelOpen: (tab) => {
        if (tab === 'gifts') this.syncGiftUI();
        if (tab === 'weather') this.syncWeatherUI(true);
        if (tab === 'music') { this.syncMusicUI(); if (this.radio) this.radio.refresh(); }
        if (tab === 'settings') this.ui.refreshSettings({ quality: this.qualityKey, bloom: this.settings.bloom, shadows: this.settings.shadows, hint: QUALITY_PRESETS[this.qualityKey].hint });
        if (tab === 'tree') this.ui.refreshTree({ lit: this.world.tree.isLit, palette: this.world.tree.paletteKey, mode: this.world.tree.mode, ornCount: this.world.tree.ornamentCount, orbColors: this._ornColorList(this.world.tree.ornamentCount) });
        if (tab === 'cards' && this.cards) { this.syncCardsUI(); this.cards.refresh(); }
      },
      onPanelClose: () => { this.audio.sfx('ui'); },
      onCardSubmit: (text, name) => this._onCardSubmit(text, name),
      onCardRefresh: () => this._onCardRefresh(),
      onCardSelect: (id) => { this.ui.closePanel(); this._showCardModal(id); },
      onModalClose: () => {
        // keep modal actions explicit; Escape also lands here
      },
      onUiSound: (name) => { if (this.audio) this.audio.sfx(name); },
    };
  }

  _onEnter() {
    if (this.entered) return;
    this.entered = true;
    // finish any pending snow-range layers before the intro curtain lifts
    if (this.world && !this.world.mountainsBuilt()) {
      while (!this.world.mountainsBuilt()) this.world.buildMountainsStep();
    }
    // audio needs the gesture
    try {
      this.audio.init();
      this.audio.setMusicVolume(this.prefs.musicVol ?? 0.7);
      this.audio.setSfxVolume(this.prefs.sfxVol ?? 0.8);
      this.audio.playing = true;
      this.audio._loopStart = this.audio.ctx.currentTime + 0.35;
      this.audio._idx = 0;
      this.audio.onStateChange = () => this.syncMusicUI();
    } catch (e) { console.warn('Audio init failed', e); }
    this.ui.hideIntro();
    this.interaction.startOrbit();
    this.syncMusicUI();
    this.audio.sfx('chime');
    this.cards.start();
    this.after(1.6, () => this.ui.toast('欢迎来到圣诞梦境 · 点击广场的巨松、木屋，或雪地里的微光', { icon: '✦', duration: 5200 }));
    this.after(7.5, () => { if (!this.world.tree.isLit && this.entered) this.ui.toast('广场中央的巨松仍在等待第一束光——去点亮它吧', { icon: '✦', duration: 4600 }); });
    this.after(11, () => { if (this.entered && !this._cardTipShown) { this._cardTipShown = true; this.ui.toast('巨松上可以挂心愿卡片——点「卡片」写一张，别人也能看见', { icon: '✎', duration: 5600 }); } });
    this.after(16, () => this.ui.fadeHintbar());
  }

  /** Human-readable area name shown in the bottom-left HUD readout. */
  _areaName() {
    if (this.world.inCabin) return '壁炉小屋';
    const t = this.interaction.target;
    const x = t.x, z = t.z;
    const L = LAYOUT;
    const dk = L.dock;
    if (Math.abs(x - dk.x) < dk.width * 0.5 + 1.7 && z > dk.zStart - 1.4 && z < dk.zEnd + 1.0) return '冰湖栈道';
    const lake = L.lake;
    const lx = (x - lake.x) / (lake.rx * 1.2);
    const lz = (z - lake.z) / (lake.rz * 1.3);
    if (lx * lx + lz * lz < 1) return '冰湖湖畔';
    const near = (s, r) => Math.hypot(x - s.x, z - s.z) < r;
    if (near(L.specials.workshop, 8.6)) return '圣诞老人工作室';
    if (near(L.specials.giftshop, 9.4)) return '圣诞礼品店';
    if (near(L.specials.cabin, 8.6)) return '壁炉小屋门前';
    const r = Math.hypot(x, z);
    if (r < 15.2) return '中央广场';
    for (const road of L.roads) {
      const a = (road.deg * Math.PI) / 180;
      const ux = Math.cos(a), uz = Math.sin(a);
      const along = x * ux + z * uz;
      const across = Math.abs(-x * uz + z * ux);
      if (along > road.start - 1 && along < road.end + 1 && across < road.width * 0.5 + 1.6) return '雪松小径';
    }
    return '林间雪径';
  }

  // ============================================================
  // Sync helpers
  // ============================================================
  syncWeatherUI(force = false) {
    const w = this.weather;
    const tgt = w.target;
    const presetName = w.preset;
    const presetValid = WEATHER_PRESETS[presetName] ? presetName : null;
    const fog = w.fogDensityTarget;
    const vis = fog > 0.0165 ? '很低' : fog > 0.0125 ? '朦胧' : '清澈';
    const feel = w.blizzardness > 0.45 ? '暴风雪' : tgt.windStrength > 0.55 ? '寒风呼啸' : tgt.density > 0.62 ? '大雪纷飞' : tgt.density < 0.34 ? '细雪轻落' : '温柔雪夜';
    this.ui.refreshWeather({
      density: tgt.density, windAngle: tgt.windAngle, windStrength: tgt.windStrength,
      preset: presetValid, flakes: w.visibleCount, vis, feel,
    });
    const chip = presetValid ? WEATHER_PRESETS[presetValid].label : (tgt.density > 0.8 ? '大雪' : tgt.density > 0.4 ? '中雪' : '小雪');
    const chipFull = `${chip} · ${compassName(tgt.windAngle)}`;
    if (chipFull !== this._lastWeatherChip) {
      this._lastWeatherChip = chipFull;
      this.ui.setWeatherChip(chipFull);
    }
  }

  syncGiftUI() {
    const gifts = this.world.gifts;
    const total = gifts.gifts.length;
    const found = gifts.foundCount();
    this.ui.refreshGifts(this._giftListData(), found, total);
    this.ui.setGiftChip(found, total);
  }

  syncMusicUI() {
    const a = this.audio;
    const np = a.nowPlaying;
    this.ui.refreshMusic({
      title: np.title, sub: np.sub, playing: a.playing,
      tracks: a.tracks, index: np.index,
      musicOn: a.musicOn, sfxOn: a.sfxOn, ambienceOn: a.ambienceOn,
      musicVol: a.musicVol, sfxVol: a.sfxVol,
    });
    if (this.radio) this.syncSharedUI();
  }

  // ============================================================
  // Dream radio · shared music box
  // ============================================================
  syncSharedUI() {
    const r = this.radio;
    if (!r || !this.ui || !this.ui.refreshSharedMusic) return;
    const a = this.audio;
    const np = a ? a.nowPlaying : null;
    const sharedActive = !!(np && np.shared && np.id);
    const playing = !!(a && a.playing && a.musicOn);
    const mineIds = new Set(Object.keys(r.mine || {}).filter((id) => r.tracks.some((t) => t.id === id)));
    this.ui.refreshSharedMusic({
      tracks: r.tracks,
      activeId: sharedActive ? np.id : null,
      playing,
      loadingId: r.loadingId,
      uploading: r.uploading,
      mineIds,
      status: r.status,
      error: r.error,
      busy: !!r._refreshing,
      max: RADIO_MAX_TRACKS,
    });
  }

  async _playShared(id, force = false) {
    const r = this.radio;
    const track = r.tracks.find((t) => t.id === id);
    if (!track) { this.ui.toast('这首音频已经不在歌单里了', { icon: '♪' }); return; }
    const np = this.audio.nowPlaying;
    const same = np && np.shared && np.id === id;
    if (same && !force) {
      // clicking the clip that is already selected toggles play / pause
      this.audio.toggle();
      this.syncMusicUI();
      this.audio.sfx('ui');
      return;
    }
    if (!this.audio.ready) { this.ui.toast('请先推门进入小镇，再点播共享音乐', { icon: '♪' }); return; }
    const tok = ++this._sharedTok;
    r.setLoading(id);
    this.audio.sfx('ui');
    try {
      const buf = await r.loadBuffer(track, this.audio.ctx);
      if (tok !== this._sharedTok) return;
      r.setLoading(null);
      this.audio.playShared(track, buf);
      this.syncMusicUI();
    } catch (e) {
      if (tok !== this._sharedTok) return;
      r.setLoading(null);
      this.ui.toast(e && e.message ? e.message : '音频加载失败，请稍后再试', { icon: '♪', duration: 3800 });
    }
  }

  /** prev / next inside the shared playlist, or auto-advance when a clip ends */
  async _stepShared(dir) {
    const r = this.radio;
    const list = r.tracks || [];
    if (!list.length) {
      if (this.audio.mode === 'shared') this.audio.stopShared(true);
      return;
    }
    const cur = this.audio.sharedTrack && this.audio.sharedTrack.id;
    let i = list.findIndex((t) => t.id === cur);
    if (i < 0) i = dir > 0 ? -1 : 0;
    const next = list[(((i + dir) % list.length) + list.length) % list.length];
    await this._playShared(next.id, true);
  }

  async _uploadShared(file, title, by) {
    const r = this.radio;
    if (r.uploading && !r.uploading.done) return;
    this.audio.sfx('ui');
    try {
      if (by) r.saveName(by);
      const job = r.upload(file, { title, by: by || r.getSavedName(), ctx: this.audio.ctx || null });
      this.ui.scrollToShared();
      const { track, buffer } = await job;
      this.ui.scrollToShared();
      this.ui.elSharedTitle.value = '';
      this.ui.toast(`《${track.title}》已加入梦境电台`, { icon: '♪', duration: 3600 });
      if (buffer && this.audio.ready && this.audio.musicOn) {
        this._sharedTok++;
        this.audio.playShared(track, buffer);
        this.syncMusicUI();
      }
      setTimeout(() => { if (this.radio && this.radio.uploading && this.radio.uploading.done) this.radio.clearUpload(); }, 2800);
    } catch (e) {
      const msg = (e && e.message) ? e.message : '上传失败，请稍后重试';
      this.ui.showSharedError(msg);
      this.ui.scrollToShared();
      this.ui.toast(msg, { icon: '♪', duration: 4200 });
    }
  }

  async _deleteShared(id) {
    const r = this.radio;
    try {
      await r.deleteTrack(id);
      const np = this.audio.nowPlaying;
      if (np && np.shared && np.id === id) this.audio.stopShared(true);
      this.syncMusicUI();
      this.ui.toast('已从共享歌单移除', { icon: '♪', duration: 2800 });
    } catch (e) {
      const msg = (e && e.message) ? e.message : '移除失败，请稍后再试';
      this.ui.showSharedError(msg);
      this.ui.toast(msg, { icon: '♪', duration: 3800 });
    }
  }

  async _refreshRadio() {
    const r = this.radio;
    if (!r || r._refreshing) return;
    this.audio.sfx('ui');
    await r.refresh();
    this.syncSharedUI();
    if (r.status === 'error') this.ui.toast('暂时连不上梦境电台，稍后再试', { icon: '♪' });
  }

  // ============================================================
  // Quality
  // ============================================================
  applyQuality(key, save = false) {
    this.qualityKey = key;
    const q = this.sm.applyQuality(key);
    this.light.applyQuality(q);
    this.light.moon.castShadow = this.settings.shadows && q.shadows;
    this.weather.setQualityFactor(q.snowFactor, Math.min(window.devicePixelRatio || 1, q.dpr));
    this.weather.uniforms.uPix.value = Math.min(window.devicePixelRatio || 1, q.dpr);
    this.particles.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.dpr));
    this.world.cabinInterior.fireUniforms.uPix.value = Math.min(window.devicePixelRatio || 1, q.dpr);
    this.sm.setBloomEnabled(this.settings.bloom);
    this.sm.gradePass.uniforms.uGrain.value = q.grain;
    if (this.world.decorations.smokeUniforms) this.world.decorations.smokeUniforms.uPix.value = dprFor(q);
    this.ui.refreshSettings({ quality: key, bloom: this.settings.bloom, shadows: this.settings.shadows, hint: q.hint });
    if (this.world && this.world.applyQuality) this.world.applyQuality(key);
    if (save) { this.prefs.quality = key; this._savePrefs(); }
  }

  // ============================================================
  // Main loop
  // ============================================================
  _loop(now) {
    requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, Math.max(0.0001, (now - this._last) / 1000));
    this._last = now;
    this.t += dt;

    this._runTimeline();
    this.interaction.update(dt);

    const focus = this.interaction.target;
    this.weather.update(dt, this.t, focus);
    if (!this.world.inCabin) {
      this.outdoorFog.density = damp(this.outdoorFog.density, this.weather.fogDensityTarget, 1.6, dt);
      this.sm.setExposure(1.05 - this.weather.blizzardness * 0.06);
    }
    this.world.update(dt, this.t);
    if (this.cards) this.cards.update(dt, this.t);
    this.particles.update(dt);

    if (this.audio.ready) {
      this.audio.setWeather(this.weather.cur.windStrength, this.weather.blizzardness);
      this.audio.setFire(this.world.inCabin ? this.world.cabinInterior.firePower : 0);
    }

    // periodic UI readouts (weather stats when panel open)
    this._uiTimer -= dt;
    if (this._uiTimer <= 0) {
      this._uiTimer = 0.3;
      if (this.ui.activePanel === 'weather') this.syncWeatherUI(false);
      this.ui.setLocation(this._areaName());
    }

    this.sm.render(dt, this.t);
  }
}

function dprFor(q) { return Math.min(window.devicePixelRatio || 1, q.dpr); }

// ------------------------------------------------------------
const app = new ChristmasDreamland();
window.__dreamland = app;
app.boot().catch((err) => {
  console.error(err);
  try { app.ui && app.ui.showFatal('启动时遇到问题：' + (err && err.message ? err.message : err)); } catch (e) { /* noop */ }
});