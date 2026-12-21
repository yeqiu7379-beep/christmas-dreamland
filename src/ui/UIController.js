// ============================================================
// UIController — glass/gold HUD, side control panel, toasts,
// interaction prompt, modals and the intro screen.
// ============================================================
import { compassName } from '../systems/WeatherSystem.js?v=mxxgmrqc';

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PANEL_META = {
  tree: { kicker: 'THE HERO TREE', title: '圣诞巨松' },
  cards: { kicker: 'WISH CARDS', title: '心愿卡片' },
  weather: { kicker: 'WINTER SKY', title: '风雪天气' },
  gifts: { kicker: 'HIDDEN GIFTS', title: '神秘礼物' },
  music: { kicker: 'SOUNDTRACK', title: '梦境乐章' },
  settings: { kicker: 'PREFERENCES', title: '设置' },
};

const HINT_OUTDOOR = {
  desktop: '拖拽环顾 · 滚轮缩放 · WASD 漫游 · 点击场景互动',
  touch: '单指拖动环顾 · 双指缩放 · 轻点场景互动',
};
const INTRO_FOOT = {
  desktop: '建议佩戴耳机 · 鼠标拖拽旋转视角 · WASD 漫游小镇',
  touch: '建议佩戴耳机 · 拖动屏幕旋转视角 · 左下摇杆漫游小镇',
};
function fmtCardDate(ts) {
  const d = new Date(ts || Date.now());
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function fmtSec(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class UIController {
  constructor(handlers) {
    this.h = handlers;
    this.activePanel = null;
    this.modalOpen = false;
    this.introDone = false;
    this._toastSeq = 0;

    // ---------- intro ----------
    this.elIntro = $('intro');
    this.elLoader = $('loader');
    this.elLoaderBar = $('loaderBar');
    this.elLoaderPct = $('loaderPct');
    this.elLoaderText = $('loaderText');
    this.elLoaderTime = $('loaderTime');
    // boot stopwatch + per-stage log (shown on the loader and in Settings → 加载诊断)
    this._bootT0 = performance.now();
    this._bootStages = [];
    this._bootReport = null;
    this._bootInfo = null;
    this._bootDone = false;
    this._loaderClock = setInterval(() => {
      if (this._bootDone || !this.elLoaderTime) return;
      this.elLoaderTime.textContent = `${((performance.now() - this._bootT0) / 1000).toFixed(1)}s`;
    }, 100);
    this.elBootDiag = $('bootDiag');
    this.elBootDiagSummary = $('bootDiagSummary');
    this.elBootDiagList = $('bootDiagList');
    this.elEnter = $('enterBtn');
    this.elHud = $('hud');
    this.elFade = $('fade');
    this.elFatal = $('fatal');

    this.elEnter.addEventListener('click', () => {
      if (this.elEnter.disabled || this.introDone) return;
      this.introDone = true;
      this.h.onEnter && this.h.onEnter();
    });

    // ---------- hud elements ----------
    this.elPrompt = $('prompt');
    this.elPromptText = $('promptText');
    this.elToastWrap = $('toastWrap');
    this.elChipWeatherText = $('chipWeatherText');
    this.elChipGifts = $('chipGifts');
    this.elChipGiftsText = $('chipGiftsText');
    this.elChipWeather = $('chipWeather');
    this.elHintbar = $('hintbar');
    this.elLocName = $('locName');
    this._location = this.elLocName ? this.elLocName.textContent : '中央广场';
    this._weatherText = this.elChipWeatherText ? this.elChipWeatherText.textContent : '';
    this.elIntroFoot = document.querySelector('.intro-foot');
    this.isTouch = false;
    this._inCabin = false;
    this.elExitBar = $('exitBar');
    this.btnExitCabin = $('btnExitCabin');
    this.btnExitCabin.addEventListener('click', () => this.h.onExitCabin && this.h.onExitCabin());

    // ---------- dock & panel ----------
    this.elDock = $('dock');
    this.elPanel = $('panel');
    this.elPanelTitle = $('panelTitle');
    this.elPanelKicker = $('panelKicker');
    this.elPanelClose = $('panelClose');
    this.bodies = Array.from(document.querySelectorAll('.panel-body'));

    this.elDockBtns = Array.from(this.elDock.querySelectorAll('.dock-btn'));
    this.elRoamBtn = this.elDock.querySelector('.dock-btn[data-panel="roam"]');
    this.elDockBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.panel === 'roam') this.closePanel();
        else this.togglePanel(btn.dataset.panel);
      });
    });
    this.elPanelClose.addEventListener('click', () => this.closePanel());

    // ---------- tree panel ----------
    this.elTreeStatus = $('treeStatus');
    this.elTreeLitBadge = $('treeLitBadge');
    this.btnIgnite = $('btnIgnite');
    this.btnIgnite.addEventListener('click', () => this.h.onTreeIgnite && this.h.onTreeIgnite());
    this.elTreeColors = $('treeColors');
    this.elTreeColors.querySelectorAll('.swatch').forEach((sw) => {
      sw.addEventListener('click', () => {
        this.elTreeColors.querySelectorAll('.swatch').forEach((s) => s.classList.remove('is-active'));
        sw.classList.add('is-active');
        this.h.onTreeColor && this.h.onTreeColor(sw.dataset.palette);
      });
    });
    this.elTreeModes = $('treeModes');
    this.elTreeModes.querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', () => {
        this.elTreeModes.querySelectorAll('button').forEach((x) => x.classList.remove('is-active'));
        b.classList.add('is-active');
        this.h.onTreeMode && this.h.onTreeMode(b.dataset.mode);
      });
    });
    this.elOrnCount = $('ornCount');
    this.elOrnDots = $('ornDots');
    for (let i = 0; i < 30; i++) this.elOrnDots.appendChild(document.createElement('i'));

    // ---------- weather panel ----------
    this.elPresets = $('weatherPresets');
    this.elPresets.querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', () => this.h.onWeatherPreset && this.h.onWeatherPreset(b.dataset.preset));
    });
    this.elDensity = $('densityRange');
    this.elDensityVal = $('densityVal');
    this.elWindDir = $('windDirRange');
    this.elWindDirVal = $('windDirVal');
    this.elCompassArrow = $('compassArrow');
    this.elWindStr = $('windStrRange');
    this.elWindStrVal = $('windStrVal');
    this.elStatFlakes = $('statFlakes');
    this.elStatVis = $('statVis');
    this.elStatFeel = $('statFeel');
    const onRange = (el) => {
      el.addEventListener('input', () => {
        this._paintRange(el);
        if (el === this.elDensity) this.h.onDensity && this.h.onDensity(el.value / 100);
        if (el === this.elWindDir) this.h.onWindAngle && this.h.onWindAngle(+el.value);
        if (el === this.elWindStr) this.h.onWindStrength && this.h.onWindStrength(el.value / 100);
      });
    };
    [this.elDensity, this.elWindDir, this.elWindStr].forEach(onRange);

    // ---------- gifts panel ----------
    this.elGiftFound = $('giftFound');
    this.elGiftBadge = $('giftBadge');
    this.elGiftProgressBar = $('giftProgressBar');
    this.elGiftList = $('giftList');

    // ---------- cards panel ----------
    this.elCardCount = $('cardCount');
    this.elCardSyncBadge = $('cardSyncBadge');
    this.elCardSyncHint = $('cardSyncHint');
    this.elCardText = $('cardText');
    this.elCardName = $('cardName');
    this.elCardCounter = $('cardCounter');
    this.btnCardSubmit = $('btnCardSubmit');
    this.btnCardRefresh = $('btnCardRefresh');
    this.elWishList = $('wishList');
    this.elWishEmpty = $('wishEmpty');
    this.elCardFormHint = $('cardFormHint');
    this.cardSubmitting = false;
    this.elCardText.addEventListener('input', () => {
      const n = Array.from(this.elCardText.value).length;
      this.elCardCounter.textContent = `${n} / 40`;
      this.elCardCounter.classList.toggle('is-near', n >= 36);
    });
    this.elCardText.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); this._submitCard(); }
    });
    this.elCardName.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); this._submitCard(); }
    });
    this.btnCardSubmit.addEventListener('click', () => this._submitCard());
    this.btnCardRefresh.addEventListener('click', () => this.h.onCardRefresh && this.h.onCardRefresh());

    // ---------- music panel ----------
    this.elTrackNow = $('trackNow');
    this.elTrackNowSub = $('trackNowSub');
    this.elTrackList = $('trackList');
    this.btnPrev = $('btnPrev');
    this.btnNext = $('btnNext');
    this.btnPlay = $('btnPlay');
    this.elPlayIcon = $('playIcon');
    this.elEq = $('eq');
    this.btnPrev.addEventListener('click', () => this.h.onPrev && this.h.onPrev());
    this.btnNext.addEventListener('click', () => this.h.onNext && this.h.onNext());
    this.btnPlay.addEventListener('click', () => this.h.onPlayPause && this.h.onPlayPause());
    this.elMusicVol = $('musicVol');
    this.elMusicVolVal = $('musicVolVal');
    this.elSfxVol = $('sfxVol');
    this.elSfxVolVal = $('sfxVolVal');
    this.elMusicVol.addEventListener('input', () => {
      this._paintRange(this.elMusicVol); this.elMusicVolVal.textContent = this.elMusicVol.value + '%';
      this.h.onMusicVol && this.h.onMusicVol(this.elMusicVol.value / 100);
    });
    this.elSfxVol.addEventListener('input', () => {
      this._paintRange(this.elSfxVol); this.elSfxVolVal.textContent = this.elSfxVol.value + '%';
      this.h.onSfxVol && this.h.onSfxVol(this.elSfxVol.value / 100);
    });
    this.elToggleMusic = $('toggleMusic');
    this.elToggleSfx = $('toggleSfx');
    this.elToggleAmbience = $('toggleAmbience');
    this.elToggleMusic.addEventListener('click', () => this._toggle(this.elToggleMusic, this.h.onToggleMusic));
    this.elToggleSfx.addEventListener('click', () => this._toggle(this.elToggleSfx, this.h.onToggleSfx));
    this.elToggleAmbience.addEventListener('click', () => this._toggle(this.elToggleAmbience, this.h.onToggleAmbience));

    // ---------- dream radio · shared music box ----------
    this.elSharedCount = $('sharedCount');
    this.elSharedTitle = $('sharedTitle');
    this.elSharedBy = $('sharedBy');
    this.elSharedFile = $('sharedFile');
    this.btnSharedPick = $('btnSharedPick');
    this.elSharedProgress = $('sharedProgress');
    this.elSharedProgressBar = $('sharedProgressBar');
    this.elSharedStatusText = $('sharedStatusText');
    this.elSharedTrackList = $('sharedTrackList');
    this.elSharedEmpty = $('sharedEmpty');
    this.btnSharedRefresh = $('btnSharedRefresh');
    this._delArmId = null;
    this._delArmTimer = 0;
    this._lastRadio = null;
    this.btnSharedPick.addEventListener('click', () => {
      if (this.elSharedFile.disabled) return;
      this.elSharedFile.click();
    });
    this.elSharedFile.addEventListener('change', () => {
      const file = this.elSharedFile.files && this.elSharedFile.files[0];
      this.elSharedFile.value = '';
      if (!file) return;
      this.h.onSharedUpload && this.h.onSharedUpload(file, this.elSharedTitle.value.trim(), this.elSharedBy.value.trim());
    });
    this.btnSharedRefresh.addEventListener('click', () => {
      this.h.onSharedRefresh && this.h.onSharedRefresh();
    });

    // ---------- settings panel ----------
    this.elQualitySeg = $('qualitySeg');
    this.elQualityHint = $('qualityHint');
    this.elQualitySeg.querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', () => {
        this.elQualitySeg.querySelectorAll('button').forEach((x) => x.classList.remove('is-active'));
        b.classList.add('is-active');
        this.h.onQuality && this.h.onQuality(b.dataset.quality);
      });
    });
    this.elToggleBloom = $('toggleBloom');
    this.elToggleShadows = $('toggleShadows');
    this.elToggleBloom.addEventListener('click', () => this._toggle(this.elToggleBloom, this.h.onToggleBloom));
    this.elToggleShadows.addEventListener('click', () => this._toggle(this.elToggleShadows, this.h.onToggleShadows));
    this.btnResetView = $('btnResetView');
    this.btnResetView.addEventListener('click', () => this.h.onResetView && this.h.onResetView());

    // ---------- modal ----------
    this.elModal = $('modal');
    this.elModalSeal = $('modalSeal');
    this.elModalKicker = $('modalKicker');
    this.elModalTitle = $('modalTitle');
    this.elModalText = $('modalText');
    this.elModalSub = $('modalSub');
    this.elModalActions = $('modalActions');
    this.elModal.addEventListener('click', (e) => { if (e.target === this.elModal) this.h.onModalClose && this.h.onModalClose(); });

    // initialize range fills
    [this.elDensity, this.elWindDir, this.elWindStr, this.elMusicVol, this.elSfxVol].forEach((el) => this._paintRange(el));
  }

  _paintRange(el) {
    const min = +el.min, max = +el.max, v = +el.value;
    el.style.setProperty('--p', `${((v - min) / (max - min)) * 100}%`);
  }
  _toggle(el, cb) {
    const next = el.getAttribute('aria-pressed') !== 'true';
    el.setAttribute('aria-pressed', String(next));
    cb && cb(next);
  }
  setToggle(el, on) { el.setAttribute('aria-pressed', String(!!on)); }
  _submitCard() {
    if (this.cardSubmitting) return;
    const text = this.elCardText.value;
    const name = this.elCardName.value;
    if (!text.trim()) {
      this.elCardText.focus();
      this.elCardText.classList.add('is-shake');
      setTimeout(() => this.elCardText.classList.remove('is-shake'), 500);
      return;
    }
    this.h.onCardSubmit && this.h.onCardSubmit(text, name);
  }

  // ============================================================
  // Intro / loading
  // ============================================================
  setProgress(pct, text) {
    const p = Math.round(pct);
    this.elLoaderBar.style.width = `${pct}%`;
    this.elLoaderPct.textContent = `${p}%`;
    if (text) this.elLoaderText.textContent = text;
    const label = this.elLoaderText.textContent;
    const prev = this._bootStages[this._bootStages.length - 1];
    if (!prev || prev.p !== p || prev.text !== label) {
      this._bootStages.push({ p, text: label, t: Math.round(performance.now() - this._bootT0) });
    }
  }
  finishLoading() {
    this.setProgress(100, '雪夜已就绪');
    this._bootDone = true;
    if (this._loaderClock) { clearInterval(this._loaderClock); this._loaderClock = null; }
    const totalMs = Math.round(performance.now() - this._bootT0);
    if (this.elLoaderTime) this.elLoaderTime.textContent = `${(totalMs / 1000).toFixed(1)}s`;
    this._bootReport = this._makeBootReport(totalMs);
    this._saveBootReport();
    this._renderBootDiag();
    this.elLoader.classList.add('is-done');
    this.elEnter.disabled = false;
  }

  /** Collapse the recorded percent steps into one row per loading stage. */
  _makeBootReport(totalMs) {
    const rows = [];
    let cur = null;
    this._bootStages.forEach((s) => {
      if (!cur || cur.label !== s.text) {
        if (cur) cur.end = s.t;
        cur = { label: s.text, start: s.t, end: s.t, p: s.p };
        rows.push(cur);
      }
      cur.end = Math.max(cur.end, s.t);
    });
    if (rows.length) rows[rows.length - 1].end = totalMs;
    const stages = rows.map((r) => ({ label: r.label, p: r.p, ms: Math.max(0, r.end - r.start) }));
    const nav = (typeof navigator !== 'undefined') ? navigator : {};
    return {
      at: Date.now(), totalMs, stages,
      ua: nav.userAgent || '', cores: nav.hardwareConcurrency || 0, mem: nav.deviceMemory || 0,
      dpr: Math.round((window.devicePixelRatio || 1) * 100) / 100,
      ...(this._bootInfo || {}),
    };
  }

  /** Filled in by main once the renderer / quality are known. */
  setBootInfo(info) {
    this._bootInfo = { ...(this._bootInfo || {}), ...info };
    if (this._bootReport) {
      Object.assign(this._bootReport, info);
      this._saveBootReport();
      this._renderBootDiag();
    }
  }

  _saveBootReport() {
    try { if (this._bootReport) localStorage.setItem('christmas_boot_last', JSON.stringify(this._bootReport)); } catch (e) { /* ignore */ }
  }

  _detectShell(ua) {
    ua = ua || '';
    if (/MicroMessenger/i.test(ua)) return '微信内置';
    if (/QQ\//i.test(ua)) return 'QQ 内置';
    if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS WebKit';
    if (/Android/i.test(ua)) { const m = ua.match(/Chrome\/(\d+)/); return m ? `Android Chrome ${m[1]}` : 'Android 浏览器'; }
    if (/Edg\//i.test(ua)) return 'Edge 桌面';
    if (/Chrome\//i.test(ua)) return 'Chrome 桌面';
    return '桌面浏览器';
  }

  _renderBootDiag() {
    if (!this.elBootDiagList || !this.elBootDiagSummary) return;
    let rep = this._bootReport;
    if (!rep) { try { rep = JSON.parse(localStorage.getItem('christmas_boot_last') || 'null'); } catch (e) { rep = null; } }
    if (!rep || !rep.totalMs) { this.elBootDiagSummary.textContent = '暂无记录'; return; }
    const secs = (ms) => `${(ms / 1000).toFixed(ms >= 10000 ? 1 : 2)}s`;
    this.elBootDiagSummary.textContent = secs(rep.totalMs);
    const list = this.elBootDiagList;
    list.innerHTML = '';
    const addRow = (label, value, cls = '') => {
      const li = document.createElement('li');
      if (cls) li.className = cls;
      const b = document.createElement('b'); b.textContent = label;
      const sp = document.createElement('span'); sp.textContent = value;
      li.append(b, sp); list.appendChild(li);
    };
    (rep.stages || []).forEach((s) => {
      if (s.ms < 25 && s.label !== '正在唤醒雪夜…') return;
      addRow(`${s.p}% · ${s.label}`, secs(s.ms), s.ms > 6000 ? 'is-slow' : '');
    });
    const dev = [this._detectShell(rep.ua), rep.cores ? `${rep.cores} 核` : '', rep.mem ? `${rep.mem}GB 内存` : '', rep.dpr ? `DPR ${rep.dpr}` : ''].filter(Boolean).join(' · ');
    addRow('设备', dev, 'is-head');
    const qn = { low: '流畅', medium: '均衡', high: '电影' }[rep.quality] || rep.quality;
    addRow('画质', `${qn || '—'}${rep.touch ? ' · 触屏' : ''}`, 'is-head');
    if (rep.gpu) addRow('渲染器', String(rep.gpu).length > 52 ? String(rep.gpu).slice(0, 52) + '…' : String(rep.gpu), 'is-head');
  }
  hideIntro() {
    this.elIntro.classList.add('is-out');
    this.elHud.classList.remove('is-hidden');
    setTimeout(() => { this.elIntro.style.display = 'none'; }, 1500);
  }
  showFatal(msg) {
    this.elFatal.textContent = msg;
    this.elFatal.classList.remove('is-hidden');
  }

  // ============================================================
  // HUD basics
  // ============================================================
  toast(text, { icon = '✦', duration = 3600 } = {}) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span class="t-mark">${icon}</span><span>${text}</span>`;
    this.elToastWrap.appendChild(el);
    while (this.elToastWrap.children.length > 3) this.elToastWrap.removeChild(this.elToastWrap.firstChild);
    setTimeout(() => {
      el.classList.add('is-out');
      setTimeout(() => el.remove(), 520);
    }, duration);
  }

  setPrompt(info, x, y) {
    if (!info) {
      this.elPrompt.classList.add('is-hidden');
      return;
    }
    this.elPromptText.textContent = info.label || '互动';
    const px = Math.min(window.innerWidth - 140, Math.max(140, x));
    const py = Math.max(70, y);
    this.elPrompt.style.left = `${px}px`;
    this.elPrompt.style.top = `${py}px`;
    this.elPrompt.classList.remove('is-hidden');
  }

  setWeatherChip(text) {
    this._weatherText = text;
    if (!this._inCabin) this.elChipWeatherText.textContent = text;
  }
  setLocation(name) {
    if (!this.elLocName || !name || name === this._location) return;
    this._location = name;
    this.elLocName.textContent = name;
  }
  pulseChip(el) {
    if (!el) return;
    el.classList.remove('pulse');
    void el.offsetWidth;
    el.classList.add('pulse');
  }
  setGiftChip(found, total) {
    this.elChipGiftsText.textContent = `${found}/${total}`;
    this.pulseChip(this.elChipGifts);
  }
  fadeHintbar() { this.elHintbar.classList.add('is-faded'); }
  /** Switch hint texts & body class for touch devices */
  setTouchMode(on) {
    this.isTouch = !!on;
    document.body.classList.toggle('is-touch', this.isTouch);
    if (this.elIntroFoot) this.elIntroFoot.textContent = this.isTouch ? INTRO_FOOT.touch : INTRO_FOOT.desktop;
    if (!this._inCabin) this.elHintbar.textContent = this.isTouch ? HINT_OUTDOOR.touch : HINT_OUTDOOR.desktop;
  }
  setInCabin(on) {
    this._inCabin = !!on;
    document.body.classList.toggle('in-cabin', this._inCabin);
    this.elExitBar.classList.toggle('is-hidden', !on);
    if (on) {
      this.setLocation('壁炉小屋');
      this.elChipWeatherText.textContent = '炉火正暖 · 温暖如春';
      this.elHintbar.textContent = this.isTouch
        ? '摇杆在屋内行走 · 轻点圣诞袜、壁炉或木门'
        : 'WASD 在屋内行走 · 点击圣诞袜、壁炉或木门';
      this.elHintbar.classList.remove('is-faded');
    } else {
      this.elChipWeatherText.textContent = this._weatherText;
      this.elHintbar.textContent = this.isTouch ? HINT_OUTDOOR.touch : HINT_OUTDOOR.desktop;
      this.elHintbar.classList.add('is-faded');
    }
  }

  // ============================================================
  // Panel
  // ============================================================
  togglePanel(tab) {
    if (this.activePanel === tab) this.closePanel();
    else this.openPanel(tab);
  }
  openPanel(tab) {
    if (!PANEL_META[tab]) return;
    this.activePanel = tab;
    this.elPanelKicker.textContent = PANEL_META[tab].kicker;
    this.elPanelTitle.textContent = PANEL_META[tab].title;
    this.bodies.forEach((b) => b.classList.toggle('is-active', b.dataset.body === tab));
    this.elPanel.classList.remove('is-hidden');
    this.elPanel.setAttribute('aria-hidden', 'false');
    document.body.classList.add('panel-open');
    this.elDockBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.panel === tab));
    this.h.onPanelOpen && this.h.onPanelOpen(tab);
    this.h.onUiSound && this.h.onUiSound('panel');
  }
  closePanel() {
    if (!this.activePanel) return;
    this.activePanel = null;
    this.elPanel.classList.add('is-hidden');
    this.elPanel.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('panel-open');
    this.elDockBtns.forEach((b) => b.classList.toggle('is-active', b === this.elRoamBtn));
    this.h.onPanelClose && this.h.onPanelClose();
  }

  // ---------- refresh helpers ----------
  refreshTree({ lit, palette, mode, ornCount, maxOrn, orbColors }) {
    if (typeof lit === 'boolean') {
      this.elTreeStatus.textContent = lit ? '灯火通明 · 星光闪耀' : '尚未点亮 · 静候星火';
      this.elTreeLitBadge.textContent = lit ? '已点亮' : '未点亮';
      this.elTreeLitBadge.classList.toggle('is-on', lit);
      this.btnIgnite.querySelector('.btn-gold-inner').textContent = lit ? '熄灭圣诞树' : '点亮圣诞树';
    }
    if (palette) {
      this.elTreeColors.querySelectorAll('.swatch').forEach((s) => s.classList.toggle('is-active', s.dataset.palette === palette));
    }
    if (mode) {
      this.elTreeModes.querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === mode));
    }
    if (typeof ornCount === 'number') {
      this.elOrnCount.textContent = String(ornCount);
      const dots = this.elOrnDots.children;
      for (let i = 0; i < dots.length; i++) {
        dots[i].classList.toggle('is-on', i < ornCount);
        if (orbColors && orbColors[i]) dots[i].style.setProperty('--c', orbColors[i]);
      }
    }
  }

  refreshWeather({ density, windAngle, windStrength, preset, flakes, vis, feel }) {
    if (typeof density === 'number') {
      this.elDensity.value = Math.round(density * 100);
      this._paintRange(this.elDensity);
      this.elDensityVal.textContent = `${Math.round(density * 100)}%`;
    }
    if (typeof windAngle === 'number') {
      this.elWindDir.value = Math.round(windAngle);
      this._paintRange(this.elWindDir);
      this.elWindDirVal.textContent = `${compassName(windAngle)} · ${Math.round(windAngle)}°`;
      this.elCompassArrow.style.transform = `rotate(${windAngle}deg)`;
    }
    if (typeof windStrength === 'number') {
      this.elWindStr.value = Math.round(windStrength * 100);
      this._paintRange(this.elWindStr);
      this.elWindStrVal.textContent = windStrength < 0.18 ? '微风' : windStrength < 0.45 ? '轻柔' : windStrength < 0.7 ? '呼啸' : '狂风';
    }
    if (preset) {
      this.elPresets.querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', b.dataset.preset === preset));
    }
    if (flakes !== undefined) this.elStatFlakes.textContent = `${flakes}`;
    if (vis !== undefined) this.elStatVis.textContent = vis;
    if (feel !== undefined) this.elStatFeel.textContent = feel;
  }

  refreshGifts(gifts, found, total) {
    this.elGiftFound.textContent = String(found);
    this.elGiftProgressBar.style.width = `${(found / total) * 100}%`;
    this.elGiftBadge.textContent = found >= total ? '全部寻获' : found > 0 ? `已寻获 ${found}` : '藏于雪夜';
    this.elGiftBadge.classList.toggle('is-on', found >= total);
    this.elGiftList.innerHTML = '';
    gifts.forEach((g) => {
      const li = document.createElement('li');
      li.className = 'gift-item' + (g.found ? ' is-found' : '');
      li.innerHTML = `
        <span class="g-mark">${g.found ? '✦' : '?'}</span>
        <span class="g-text">
          <span class="g-name">${g.found ? g.name : '未寻获的礼物'}</span>
          <span class="g-hint">${g.found ? g.blessingTitle : g.hinted ? g.clue : '在镇上四处走走，留意雪地里的微光…'}</span>
        </span>
        <span class="g-state">${g.found ? '已开启' : g.hinted ? '有线索' : '未发现'}</span>`;
      this.elGiftList.appendChild(li);
    });
  }

  // ---------- wish cards ----------
  setCardSubmitting(on) {
    this.cardSubmitting = !!on;
    this.btnCardSubmit.disabled = this.cardSubmitting;
    this.btnCardSubmit.querySelector('.btn-gold-inner').textContent = this.cardSubmitting ? '正在挂上树…' : '挂到圣诞树上';
  }
  clearCardForm(keepName = true) {
    this.elCardText.value = '';
    if (!keepName) this.elCardName.value = '';
    this.elCardCounter.textContent = '0 / 40';
    this.elCardCounter.classList.remove('is-near');
  }
  focusCardForm() {
    setTimeout(() => { try { this.elCardText.focus(); } catch (e) { /* noop */ } }, 420);
  }
  refreshCards({ cards = [], status = 'idle', pending = 0, myIds = null } = {}) {
    this.elCardCount.textContent = String(cards.length);
    // sync badge + hint
    let badge = '连接中', badgeOn = false, hint = '写一张小卡片挂到广场的圣诞树上。所有打开这个链接的人都会在树上看到它，你也能看到别人写下的卡片。';
    if (status === 'ok' && pending === 0) { badge = '已同步'; badgeOn = true; }
    else if (status === 'ok' && pending > 0) { badge = `待同步 ${pending}`; }
    else if (status === 'loading' || status === 'syncing') { badge = '同步中'; }
    else if (status === 'offline') {
      badge = pending > 0 ? `待同步 ${pending}` : '离线 · 仅本机';
      hint = '暂时连不上共享卡片服务器：你现在写的卡片会先保存在这台设备上，联网后会自动同步给大家，别人的卡片也会重新出现。';
    }
    this.elCardSyncBadge.textContent = badge;
    this.elCardSyncBadge.classList.toggle('is-on', badgeOn);
    this.elCardSyncHint.textContent = hint;

    // list (newest first)
    this.elWishList.innerHTML = '';
    const ordered = cards.slice().reverse();
    ordered.forEach((c) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wish-item' + (myIds && myIds.has(c.id) ? ' is-mine' : '');
      btn.dataset.cardId = c.id;
      const mark = document.createElement('span');
      mark.className = 'w-mark'; mark.textContent = '✎';
      const body = document.createElement('span');
      body.className = 'w-body';
      const txt = document.createElement('span');
      txt.className = 'w-text'; txt.textContent = c.t;
      const meta = document.createElement('span');
      meta.className = 'w-meta';
      meta.textContent = `—— ${c.n || '匿名旅人'} · ${fmtCardDate(c.ts)}${myIds && myIds.has(c.id) ? ' · 我写的' : ''}`;
      body.appendChild(txt); body.appendChild(meta);
      btn.appendChild(mark); btn.appendChild(body);
      btn.addEventListener('click', () => this.h.onCardSelect && this.h.onCardSelect(c.id));
      li.appendChild(btn);
      this.elWishList.appendChild(li);
    });
    this.elWishEmpty.classList.toggle('is-hidden', cards.length > 0);
  }

  refreshMusic({ title, sub, playing, tracks, index, musicOn, sfxOn, ambienceOn, musicVol, sfxVol }) {
    this.elTrackNow.textContent = title;
    this.elTrackNowSub.textContent = sub;
    this.elEq.classList.toggle('is-playing', !!(playing && musicOn));
    // play/pause icon
    if (playing && musicOn) {
      this.elPlayIcon.innerHTML = '<path d="M7 4.5h3.6v15H7zM13.4 4.5H17v15h-3.6z"/>';
    } else {
      this.elPlayIcon.innerHTML = '<path d="M7 4.5l12 7.5-12 7.5z"/>';
    }
    if (tracks) {
      this.elTrackList.innerHTML = '';
      tracks.forEach((t, i) => {
        const b = document.createElement('button');
        b.className = 'track-item' + (i === index ? ' is-active' : '');
        b.innerHTML = `<span class="t-idx">0${i + 1}</span><span class="t-name">${t.title}</span><span class="t-desc">${i === index && playing && musicOn ? '播放中' : '播放'}</span>`;
        b.addEventListener('click', () => this.h.onTrackSelect && this.h.onTrackSelect(i));
        this.elTrackList.appendChild(b);
      });
    }
    if (typeof musicOn === 'boolean') this.setToggle(this.elToggleMusic, musicOn);
    if (typeof sfxOn === 'boolean') this.setToggle(this.elToggleSfx, sfxOn);
    if (typeof ambienceOn === 'boolean') this.setToggle(this.elToggleAmbience, ambienceOn);
    if (typeof musicVol === 'number') {
      this.elMusicVol.value = Math.round(musicVol * 100);
      this._paintRange(this.elMusicVol);
      this.elMusicVolVal.textContent = `${Math.round(musicVol * 100)}%`;
    }
    if (typeof sfxVol === 'number') {
      this.elSfxVol.value = Math.round(sfxVol * 100);
      this._paintRange(this.elSfxVol);
      this.elSfxVolVal.textContent = `${Math.round(sfxVol * 100)}%`;
    }
  }

  // ---------- dream radio (shared music box) ----------
  scrollToShared() {
    const body = this.elSharedTrackList.closest('.panel-body');
    const box = this.elSharedTrackList.closest('.radio-box');
    if (!body || !box) return;
    const br = body.getBoundingClientRect();
    const r = box.getBoundingClientRect();
    const top = Math.max(0, body.scrollTop + (r.top - br.top) - 8);
    try { body.scrollTo({ top, behavior: 'smooth' }); } catch (e) { body.scrollTop = top; }
  }
  setRadioName(name) {
    if (this.elSharedBy && name && !this.elSharedBy.value) this.elSharedBy.value = name;
  }
  showSharedError(text) {
    this._radioErr = { text: String(text || '出了点小问题，请稍后再试'), until: Date.now() + 6500 };
    if (this._lastRadio) this.refreshSharedMusic(this._lastRadio);
    if (this._radioErrTimer) clearTimeout(this._radioErrTimer);
    this._radioErrTimer = setTimeout(() => {
      if (this._lastRadio) this.refreshSharedMusic(this._lastRadio);
    }, 6800);
  }
  _clearDelArm() {
    this._delArmId = null;
    if (this._delArmTimer) { clearTimeout(this._delArmTimer); this._delArmTimer = 0; }
  }
  _armDel(id) {
    this._delArmId = id;
    if (this._delArmTimer) clearTimeout(this._delArmTimer);
    this._delArmTimer = setTimeout(() => {
      this._delArmId = null;
      this._delArmTimer = 0;
      if (this._lastRadio) this.refreshSharedMusic(this._lastRadio);
    }, 6000);
    if (this._lastRadio) this.refreshSharedMusic(this._lastRadio);
  }

  refreshSharedMusic({
    tracks = [], activeId = null, playing = false, loadingId = null,
    uploading = null, mineIds = null, status = 'ok', error = '', busy = false, max = 18,
  } = {}) {
    this._lastRadio = { tracks, activeId, playing, loadingId, uploading, mineIds, status, error, busy, max };

    // skip the DOM rebuild when nothing visible changed (keeps periodic refreshes from stealing clicks)
    const errOn = !!(this._radioErr && Date.now() < this._radioErr.until);
    const sig = JSON.stringify([
      tracks.map((t) => [t.id, t.title, t.by, t.dur]),
      activeId, playing, loadingId,
      uploading ? [Math.round((uploading.pct || 0) * 100), uploading.text, !!uploading.done] : null,
      mineIds ? Array.from(mineIds).sort() : null,
      status, error, busy, max, errOn ? this._radioErr.text : '', this._delArmId,
    ]);
    if (sig === this._radioSig) return;
    this._radioSig = sig;

    // header count
    if (status === 'loading' && !tracks.length) this.elSharedCount.textContent = '连接中…';
    else if (status === 'error' && !tracks.length) this.elSharedCount.textContent = '暂未连上';
    else this.elSharedCount.textContent = tracks.length ? `${tracks.length} / ${max} 首` : '';

    // upload progress / inline error
    if (uploading) {
      this.elSharedProgress.hidden = false;
      this.elSharedProgressBar.style.width = `${Math.round((uploading.pct || 0) * 100)}%`;
      this.elSharedStatusText.textContent = uploading.text || '';
      this.elSharedStatusText.className = 'radio-status' + (uploading.done ? ' is-done' : '');
    } else if (errOn) {
      this.elSharedProgress.hidden = false;
      this.elSharedProgressBar.style.width = '0%';
      this.elSharedStatusText.textContent = this._radioErr.text;
      this.elSharedStatusText.className = 'radio-status is-error';
    } else {
      this._radioErr = null;
      this.elSharedProgress.hidden = true;
    }
    const uploadBusy = !!(uploading && !uploading.done);
    this.btnSharedPick.classList.toggle('is-busy', uploadBusy);
    this.elSharedFile.disabled = uploadBusy;
    this.btnSharedPick.querySelector('.btn-gold-inner').textContent = uploadBusy ? '✦ 正在上传…' : '✧ 选择音频并上传';
    this.btnSharedRefresh.classList.toggle('is-busy', !!busy);

    // playlist
    this.elSharedTrackList.innerHTML = '';
    tracks.forEach((t) => {
      const row = document.createElement('div');
      row.className = 'shared-row';
      const active = activeId === t.id;
      const loadingThis = loadingId === t.id;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'track-item shared-item' + (active ? ' is-active' : '') + (loadingThis ? ' is-loading' : '');
      const idx = document.createElement('span');
      idx.className = 't-idx';
      idx.textContent = loadingThis ? '…' : active && playing ? '♪' : '♫';
      const main = document.createElement('span');
      main.className = 't-main';
      const name = document.createElement('span');
      name.className = 't-name';
      name.textContent = t.title || '未命名旋律';
      const by = document.createElement('span');
      by.className = 't-by';
      by.textContent = `—— ${t.by || '雪夜旅人'} · ${fmtSec(t.dur)}`;
      main.appendChild(name);
      main.appendChild(by);
      const desc = document.createElement('span');
      desc.className = 't-desc';
      desc.textContent = loadingThis ? '载入中…' : active ? (playing ? '播放中' : '已暂停') : '播放';
      b.appendChild(idx);
      b.appendChild(main);
      b.appendChild(desc);
      b.addEventListener('click', () => {
        if (this.h.onSharedSelect) this.h.onSharedSelect(t.id);
      });
      row.appendChild(b);
      if (mineIds && mineIds.has(t.id)) {
        const del = document.createElement('button');
        del.type = 'button';
        const armed = this._delArmId === t.id;
        del.className = 'shared-del' + (armed ? ' is-armed' : '');
        del.textContent = armed ? '确认移除' : '移除';
        del.title = '从共享歌单移除（仅本机上传的音频可移除）';
        del.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this._delArmId === t.id) {
            this._clearDelArm();
            this.h.onSharedDelete && this.h.onSharedDelete(t.id);
          } else {
            this._armDel(t.id);
          }
        });
        row.appendChild(del);
      }
      this.elSharedTrackList.appendChild(row);
    });

    // empty / status line
    if (tracks.length || uploading || errOn) {
      this.elSharedEmpty.classList.add('is-hidden');
    } else {
      this.elSharedEmpty.classList.remove('is-hidden');
      if (status === 'loading') this.elSharedEmpty.textContent = '正在连接梦境电台…';
      else if (status === 'error') this.elSharedEmpty.textContent = error || '暂时连不上梦境电台，点下方刷新再试一次';
      else this.elSharedEmpty.textContent = '还没有人留下声音——你可以是第一个。';
    }
  }

  refreshSettings({ quality, bloom, shadows, hint }) {
    if (quality) {
      this.elQualitySeg.querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', b.dataset.quality === quality));
    }
    if (bloom !== undefined) this.setToggle(this.elToggleBloom, bloom);
    if (shadows !== undefined) this.setToggle(this.elToggleShadows, shadows);
    if (hint) this.elQualityHint.textContent = hint;
    this._renderBootDiag();
  }

  // ============================================================
  // Modal
  // ============================================================
  showModal({ kicker = '', title = '', text = '', sub = '', seal = '✦', actions = [] }) {
    this.modalOpen = true;
    this.elModalSeal.textContent = seal;
    this.elModalKicker.textContent = kicker;
    this.elModalTitle.textContent = title;
    this.elModalText.textContent = text;
    this.elModalSub.textContent = sub;
    this.elModalSub.style.display = sub ? '' : 'none';
    this.elModalActions.innerHTML = '';
    actions.forEach((a) => {
      const btn = document.createElement('button');
      if (a.primary) {
        btn.className = 'btn-gold';
        btn.innerHTML = `<span class="btn-gold-inner">${a.label}</span>`;
      } else {
        btn.className = 'btn-ghost';
        btn.textContent = a.label;
      }
      btn.addEventListener('click', () => { a.onClick && a.onClick(); });
      this.elModalActions.appendChild(btn);
    });
    this.elModal.classList.remove('is-hidden');
  }
  hideModal() {
    if (!this.modalOpen) return;
    this.modalOpen = false;
    this.elModal.classList.add('is-hidden');
    this.h.onModalClose && this.h.onModalClose();
  }

  // ============================================================
  // Scene transition fade
  // ============================================================
  async fadeThrough(action) {
    this.elFade.classList.add('is-on');
    await sleep(580);
    await action();
    await sleep(160);
    this.elFade.classList.remove('is-on');
  }
}