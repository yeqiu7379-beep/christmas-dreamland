// ============================================================
// WishCardSystem — visitors hang little wish cards on the hero
// tree. Cards are shared through a tiny public text store
// (textdb.online · no account needed) so that every visitor —
// including friends on the other side of the link — sees the
// same cards hanging on the tree.
//
//  • one canvas-painted paper card per wish (swaying on a string)
//  • optimistic local add → push → read-back verify → retry
//  • offline: falls back to localStorage and syncs later
//  • polls the store every 25 s so other people's new cards
//    appear on the tree while you watch
// ============================================================
import * as THREE from 'three';
import { TAU, clamp, mulberry32 } from '../core/Utils.js?v=mxxgmrqc';
import { TIERS, treeRadiusAt } from '../world/TreeSystem.js?v=mxxgmrqc';

export const CARD_MAX_TEXT = 40;
export const CARD_MAX_NAME = 12;
export const CARD_ANON_NAME = '匿名旅人';

const CARD_MAX_ON_TREE = 54;   // physical wish tags hanging on the tree (latest ones)
const CARD_MAX_STORED = 150;   // cards kept in the shared document
const CARD_POLL_MS = 25000;
const CARD_RETRY_MS = 12000;
const CARD_MIN_GAP_MS = 5000;  // per-device cooldown between two posts
const CARD_DAILY_LIMIT = 20;   // per-device cards per day

// Shared document (textdb.online key — 6..60 chars of [0-9a-zA-Z-_], random enough to avoid collisions)
const STORE_BASE = 'https://textdb.online';
const STORE_KEY = 'christmas-dreamland-wishcards-8f3kqz7m2x';

const LOCAL_KEY = 'christmas_dreamland_cards_v1';
const MINE_KEY = 'christmas_dreamland_mycards_v1';
const RATE_KEY = 'christmas_dreamland_cardrate_v1';

const FONT_TEXT = '"KaiTi","STKaiti","Kaiti SC","Songti SC","Noto Serif SC","SimSun",serif';
const FONT_SIGN = '"KaiTi","STKaiti","Kaiti SC","Songti SC","Noto Serif SC","SimSun",serif';
const ACCENTS = ['#a8323c', '#2f6b4c', '#3c5c9e', '#b07d2c', '#7d4585', '#c2603c'];

const CARD_W = 0.98;
const CARD_H = CARD_W * (300 / 384);
const STRING_LEN = 0.30;
const TEX_W = 384;
const TEX_H = 300;

// Hanging slots per tier (index 0 = ground tier is skipped): 11+10+9+8+8+8 = 54
const TIER_COUNTS = [0, 11, 10, 9, 8, 8, 8];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- small helpers ----------
function hashStr(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h >>> 0;
}
function randomId() {
  const a = Date.now().toString(36);
  let b = '';
  for (let i = 0; i < 6; i++) b += Math.floor(Math.random() * 36).toString(36);
  return `${a}${b}`;
}
function cleanField(s, max) {
  return String(s == null ? '' : s)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}
function sanitizeIncoming(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const t = cleanField(typeof raw.t === 'string' ? raw.t : '', CARD_MAX_TEXT);
  if (!t) return null;
  const idRaw = typeof raw.id === 'string' ? raw.id : '';
  const id = /^[a-z0-9_-]{4,40}$/i.test(idRaw) ? idRaw : 'r' + hashStr(t + '|' + (raw.ts || 0)).toString(36);
  const n = cleanField(typeof raw.n === 'string' ? raw.n : '', CARD_MAX_NAME);
  const tsNum = Number(raw.ts);
  const ts = Number.isFinite(tsNum) && tsNum > 0 ? Math.min(tsNum, Date.now() + 6 * 3600 * 1000) : Date.now();
  return { id, t, n, ts };
}
/** merge several card lists, dedupe by id (latest version wins), sort oldest → newest, cap */
function mergeCards(...lists) {
  const map = new Map();
  for (const list of lists) {
    if (!list) continue;
    for (const c of list) {
      if (!c || !c.id) continue;
      const prev = map.get(c.id);
      if (!prev || (c.ts || 0) >= (prev.ts || 0)) map.set(c.id, c);
    }
  }
  const arr = Array.from(map.values()).sort((a, b) => a.ts - b.ts);
  return arr.length > CARD_MAX_STORED ? arr.slice(arr.length - CARD_MAX_STORED) : arr;
}
function sameCardList(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i].id !== b[i].id) return false;
  return true;
}
const backOut = (p) => 1 + 2.2 * Math.pow(p - 1, 3) + 1.2 * Math.pow(p - 1, 2);
const easeOutCubic = (p) => 1 - Math.pow(1 - p, 3);
function roundPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}
function wrapLines(ctx, text, maxW) {
  const lines = [];
  let cur = '';
  for (const ch of Array.from(text)) {
    if (ch === '\n') { lines.push(cur); cur = ''; continue; }
    const test = cur + ch;
    if (cur && ctx.measureText(test).width > maxW) { lines.push(cur); cur = ch; } else cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Static hanging layout for all 54 wish tags: every tier (1..6) carries two
 *  staggered rows — an outer row whose tags dangle at the drooping bough
 *  skirt, and a second row higher up the tier where the hull has narrowed,
 *  so the tree reads as covered in many small layered paper tags.
 *  The radial offset samples treeRadiusAt() along the whole hanging span
 *  (string + paper) so tags never sink into branches, baubles or garland. */
function buildSlots() {
  const slots = [];
  let idx = 0;
  for (let k = 1; k < TIER_COUNTS.length; k++) {
    const count = TIER_COUNTS[k];
    const tier = TIERS[k];
    const rows = [
      { n: Math.ceil(count / 2), yBase: tier.baseY + 0.10, yJit: 0.16, aOff: 0.0 },        // outer skirt row
      { n: Math.floor(count / 2), yBase: tier.baseY + 1.06, yJit: 0.24, aOff: Math.PI / 5 }, // inner, higher row
    ];
    for (let row = 0; row < rows.length; row++) {
      const R = rows[row];
      for (let i = 0; i < R.n; i++) {
        const rnd = mulberry32(3100 + idx * 97);
        const y = R.yBase + rnd() * R.yJit;
        const a = (i / R.n) * TAU + k * 0.83 + R.aOff + (rnd() - 0.5) * 0.26;
        // widest hull radius anywhere along the hanging card (top thread → paper bottom)
        let hull = 0;
        for (let s = 0; s <= 6; s++) {
          hull = Math.max(hull, treeRadiusAt(y - 0.06 - (s / 6) * (STRING_LEN + CARD_H - 0.06)));
        }
        // 0.58 base clearance leaves room for baubles (+0.46) and the sway (±0.07)
        const r = hull + 0.58 + rnd() * 0.10;
        slots.push({
          x: Math.cos(a) * r, y, z: Math.sin(a) * r, a,
          yaw: Math.PI / 2 - a,
          phase: rnd() * TAU,
          tilt: (rnd() - 0.5) * 0.14,
          accent: Math.floor(rnd() * ACCENTS.length),
          scale: 0.84 + rnd() * 0.14,
        });
        idx++;
      }
    }
  }
  return slots;
}

function snowflake(ctx, x, y, r, color, alpha = 0.85, lw = 1.2) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r); ctx.stroke();
    ctx.lineWidth = lw * 0.75;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.55); ctx.lineTo(r * 0.28, -r * 0.78);
    ctx.moveTo(0, -r * 0.55); ctx.lineTo(-r * 0.28, -r * 0.78);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

export class WishCardSystem {
  /**
   * @param {THREE.Scene} scene
   * @param {{ tree: import('../world/TreeSystem.js?v=mxxgmrqc').TreeSystem }} opts
   */
  constructor(scene, { tree }) {
    this.scene = scene;
    this.tree = tree;

    this.cards = [];        // merged view of the shared document (oldest → newest)
    this.pending = [];      // cards written here that the store has not confirmed yet
    this.mine = [];         // every card ever created on this device (helps self-heal)
    this.status = 'idle';   // idle | loading | syncing | ok | offline
    this.onChange = null;   // () => void — cards / status changed
    this.onRemoteNew = null; // (cards[]) => void — new cards from other visitors arrived

    this._items = new Map(); // cardId → { group, mesh, material, texture, card, slot, phase, appear }
    this._started = false;
    this._loadedOnce = false;
    this._syncing = null;
    this._flushing = null;
    this._pollTimer = 0;
    this._lastAdd = 0;

    // ---------- 3D containers ----------
    this.group = new THREE.Group();
    this.group.name = 'WishCards';
    tree.group.add(this.group);

    this._planeGeo = new THREE.PlaneGeometry(CARD_W, CARD_H);
    this._stringMat = new THREE.LineBasicMaterial({ color: 0xf0c878, transparent: true, opacity: 0.85 });
    this._strGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.0, 0),
      new THREE.Vector3(0, -STRING_LEN, 0),
    ]);

    this._rnd = mulberry32(77123);
    this._slots = buildSlots();
  }

  // ============================================================
  // Public API
  // ============================================================
  get total() { return this.cards.length; }
  get onTreeCount() { return Math.min(this.cards.length, CARD_MAX_ON_TREE); }
  getById(id) { return this.cards.find((c) => c.id === id) || null; }
  isMine(id) { return this.mine.some((c) => c.id === id); }
  getWorldPosition(id) {
    const it = this._items.get(id);
    if (!it) return null;
    return new THREE.Vector3(it.slot.x, it.slot.y - STRING_LEN - CARD_H * 0.5, it.slot.z);
  }

  /** Show local snapshot immediately, then sync with the shared store and keep polling. */
  start() {
    if (this._started) return;
    this._started = true;
    this._loadLocal();
    this._applyCards(this.cards, new Set(), false);
    this._emit();
    this._syncThen(() => {});
    this._onVis = () => {
      if (!document.hidden && this._started) this._syncThen(() => {});
    };
    document.addEventListener('visibilitychange', this._onVis);
  }

  /** Manual refresh (refresh button). Resolves true when the shared store answered. */
  refresh() { return this._syncThen(() => {}); }

  /**
   * Create a card on this device and push it to the shared document.
   * @returns {Promise<{ok:boolean, card?:object, synced?:boolean, reason?:string}>}
   */
  async add(text, name) {
    const t = cleanField(text, CARD_MAX_TEXT);
    if (!t) return { ok: false, reason: 'empty' };
    const now = Date.now();
    if (now - this._lastAdd < CARD_MIN_GAP_MS) return { ok: false, reason: 'fast' };
    if (!this._allowDaily(now)) return { ok: false, reason: 'limit' };

    const card = { id: randomId(), t, n: cleanField(name, CARD_MAX_NAME), ts: now };
    this._lastAdd = now;
    this._bumpDaily(now);
    this.pending.push(card);
    this.mine.push(card);

    const next = mergeCards(this.cards, [card]);
    this._applyCards(next, new Set([card.id]), true);
    this._emit();

    const synced = await this._flush();
    if (!synced) this._setStatus('offline');
    else this._schedulePoll();
    return { ok: true, card, synced };
  }

  /** Per-frame: bob the newly hung cards into place and sway the strings. */
  update(dt, t) {
    if (!this._items.size) return;
    for (const it of this._items.values()) {
      if (it.appear < 1) it.appear = Math.min(1, it.appear + dt / 0.95);
      const p = it.appear;
      const sc = p < 1 ? backOut(p) : 1;
      const drop = (1 - easeOutCubic(p)) * 1.5;
      it.group.position.y = it.slot.y + drop;
      it.group.scale.setScalar(Math.max(0.001, sc * it.slot.scale));
      const sway = (Math.sin(t * 1.15 + it.phase) * 0.075 + Math.sin(t * 0.57 + it.phase * 1.7 + 1.3) * 0.035) * p;
      it.group.rotation.x = sway;
      it.group.rotation.z = it.slot.tilt + Math.sin(t * 0.8 + it.phase) * 0.03 * p;
    }
  }

  dispose() {
    clearTimeout(this._pollTimer);
    if (this._onVis) document.removeEventListener('visibilitychange', this._onVis);
  }

  // ============================================================
  // Sync
  // ============================================================
  _setStatus(s) {
    if (this.status === s) return;
    this.status = s;
    this._emit();
  }
  _emit() { if (this.onChange) { try { this.onChange(); } catch (e) { console.warn(e); } } }

  /** Run one sync pass (flush pending first, otherwise pull remote), then keep polling. */
  _syncThen(cb) {
    if (this._syncing) return this._syncing.then(cb);
    const hasPending = this.pending.length > 0;
    if (!hasPending && this.status === 'idle') this._setStatus('loading');
    else if (!hasPending && this.status === 'ok') this._setStatus('syncing');
    const p = (async () => {
      let ok = false;
      if (this.pending.length) ok = await this._flush();
      else ok = await this._pull();
      return ok;
    })();
    this._syncing = p.finally(() => { this._syncing = null; });
    this._syncing.then((ok) => {
      if (ok) this._schedulePoll(); else this._scheduleRetry();
      cb(ok);
    });
    return this._syncing;
  }

  _schedulePoll() {
    clearTimeout(this._pollTimer);
    this._pollTimer = setTimeout(() => {
      if (!this._started) return;
      if (document.hidden) { this._schedulePoll(); return; }
      this._syncThen(() => {});
    }, CARD_POLL_MS);
  }
  _scheduleRetry() {
    clearTimeout(this._pollTimer);
    this._pollTimer = setTimeout(() => {
      if (!this._started) return;
      this._syncThen(() => {});
    }, CARD_RETRY_MS);
  }

  async _pull() {
    let remote;
    try {
      remote = await this._readRemote();
    } catch (e) {
      this._setStatus('offline');
      return false;
    }
    const prevIds = new Set(this.cards.map((c) => c.id));
    const next = mergeCards(remote, this.mine, this.pending);
    const newOnes = next.filter((c) => !prevIds.has(c.id));
    this._setStatus('ok');
    if (!sameCardList(this.cards, next)) {
      this._applyCards(next, new Set(newOnes.map((c) => c.id)), this._loadedOnce);
      this._saveLocal();
    }
    if (this._loadedOnce && newOnes.length && this.onRemoteNew) {
      const others = newOnes.filter((c) => !this.isMine(c.id));
      if (others.length) { try { this.onRemoteNew(others); } catch (e) { /* noop */ } }
    }
    this._loadedOnce = true;
    this._emit();
    return true;
  }

  async _flush() {
    if (this._flushing) { await this._flushing.catch(() => {}); if (this.pending.length) return this._flush(); return true; }
    const run = (async () => {
      if (!this.pending.length) { return true; }
      this._setStatus('syncing');
      for (let attempt = 0; attempt < 3; attempt++) {
        if (!this.pending.length) break;
        let remote = null;
        try { remote = await this._readRemote(); } catch (e) { remote = null; }
        const base = remote || this.cards;
        const merged = mergeCards(base, this.mine, this.pending);
        try {
          await this._writeRemote(merged);
        } catch (e) {
          await sleep(700 + attempt * 900);
          continue;
        }
        await sleep(900);
        let verified = null;
        try { verified = await this._readRemote(); } catch (e) { verified = null; }
        const remoteNow = verified || merged;
        const remoteIds = new Set(remoteNow.map((c) => c.id));
        this.pending = this.pending.filter((c) => !remoteIds.has(c.id));

        const prevIds = new Set(this.cards.map((c) => c.id));
        const next = mergeCards(remoteNow, this.mine, this.pending);
        const newOnes = next.filter((c) => !prevIds.has(c.id));
        this._applyCards(next, new Set(newOnes.map((c) => c.id)), this._loadedOnce);
        this._saveLocal();
        if (!this.pending.length) {
          if (this._loadedOnce && newOnes.length && this.onRemoteNew) {
            const others = newOnes.filter((c) => !this.isMine(c.id));
            if (others.length) { try { this.onRemoteNew(others); } catch (e) { /* noop */ } }
          }
          this._loadedOnce = true;
          this._setStatus('ok');
          this._emit();
          return true;
        }
      }
      this._saveLocal();
      return this.pending.length === 0;
    })();
    this._flushing = run;
    try { return await run; } finally { this._flushing = null; }
  }

  async _readRemote() {
    const url = `${STORE_BASE}/${STORE_KEY}?t=${Date.now().toString(36)}`;
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(9000) });
    if (!res.ok) throw new Error('read ' + res.status);
    const txt = await res.text();
    if (!txt || !txt.trim()) return [];
    if (txt.length > 600000) throw new Error('too large');
    let doc;
    try { doc = JSON.parse(txt); } catch (e) { return []; }
    if (!doc || !Array.isArray(doc.cards)) return [];
    const out = [];
    const seen = new Set();
    for (const raw of doc.cards.slice(-CARD_MAX_STORED * 2)) {
      const c = sanitizeIncoming(raw);
      if (c && !seen.has(c.id)) { seen.add(c.id); out.push(c); }
    }
    return out.slice(-CARD_MAX_STORED);
  }

  async _writeRemote(cards) {
    const value = JSON.stringify({ v: 1, cards });
    const res = await fetch(`${STORE_BASE}/update`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ key: STORE_KEY, value }).toString(),
      signal: AbortSignal.timeout(16000),
    });
    if (!res.ok) throw new Error('write ' + res.status);
    let j = null;
    try { j = await res.json(); } catch (e) { /* noop */ }
    if (!j || j.status !== 1) throw new Error('write rejected');
  }

  // ============================================================
  // Local persistence
  // ============================================================
  _loadLocal() {
    try {
      const a = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}');
      const b = JSON.parse(localStorage.getItem(MINE_KEY) || '[]');
      const snap = Array.isArray(a.cards) ? a.cards.map(sanitizeIncoming).filter(Boolean) : [];
      const mine = Array.isArray(b) ? b.map(sanitizeIncoming).filter(Boolean) : [];
      this.mine = mine;
      // pending = cards created here that never reached the shared store
      const pend = Array.isArray(a.pending) ? a.pending.map(sanitizeIncoming).filter(Boolean) : [];
      this.pending = pend;
      this.cards = mergeCards(snap, mine);
    } catch (e) {
      this.cards = []; this.mine = []; this.pending = [];
    }
  }
  _saveLocal() {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify({ cards: this.cards, pending: this.pending }));
      localStorage.setItem(MINE_KEY, JSON.stringify(this.mine.slice(-CARD_MAX_STORED)));
    } catch (e) { /* ignore quota */ }
  }
  _allowDaily(now) {
    try {
      const r = JSON.parse(localStorage.getItem(RATE_KEY) || '{}');
      const day = new Date(now).toDateString();
      if (r.day !== day) return true;
      return (r.n || 0) < CARD_DAILY_LIMIT;
    } catch (e) { return true; }
  }
  _bumpDaily(now) {
    try {
      const r = JSON.parse(localStorage.getItem(RATE_KEY) || '{}');
      const day = new Date(now).toDateString();
      const n = r.day === day ? (r.n || 0) + 1 : 1;
      localStorage.setItem(RATE_KEY, JSON.stringify({ day, n }));
    } catch (e) { /* noop */ }
  }

  // ============================================================
  // 3D cards on the tree
  // ============================================================
  // 54 slots: tiers 1..6 × [11,10,9,8,8,8] tags, alternating between the
  // outer bough skirt and a second row tucked a little higher among the tips.
  _slotLayout(slotIndex) {
    return this._slots[slotIndex % this._slots.length];
  }

  _applyCards(list, animIds, allowAnim) {
    this.cards = list;
    const desired = list.slice(-CARD_MAX_ON_TREE);

    // stable slot per card: hash(id) with linear probing
    const used = new Set();
    const slotOf = new Map();
    for (let i = desired.length - 1; i >= 0; i--) {
      const c = desired[i];
      let s = hashStr(c.id) % CARD_MAX_ON_TREE;
      for (let k = 0; k < CARD_MAX_ON_TREE && used.has(s); k++) s = (s + 1) % CARD_MAX_ON_TREE;
      used.add(s);
      slotOf.set(c.id, s);
    }

    // drop cards that no longer belong on the tree
    const keep = new Set(desired.map((c) => c.id));
    for (const [id, it] of Array.from(this._items.entries())) {
      if (!keep.has(id)) {
        this.group.remove(it.group);
        if (it.texture) it.texture.dispose();
        if (it.material) it.material.dispose();
        this._items.delete(id);
      }
    }

    // add newly arrived cards
    for (const c of desired) {
      if (this._items.has(c.id)) continue;
      const slot = this._slotLayout(slotOf.get(c.id));
      const it = this._buildCard(c, slot);
      it.appear = (allowAnim && animIds.has(c.id)) ? 0 : 1;
      if (it.appear < 1) {
        it.group.position.y = slot.y + 1.5;
        it.group.scale.setScalar(0.001);
      }
      this._items.set(c.id, it);
      this.group.add(it.group);
    }
  }

  _buildCard(card, slot) {
    const g = new THREE.Group();
    g.position.set(slot.x, slot.y, slot.z);
    g.rotation.order = 'YXZ';
    g.rotation.y = slot.yaw;
    g.rotation.z = slot.tilt;
    g.scale.setScalar(slot.scale);
    g.userData.interact = { type: 'card', id: card.id, label: '点击 · 读一读这张心愿卡片' };

    const line = new THREE.Line(this._strGeo, this._stringMat);
    g.add(line);

    const canvas = this._paintCard(card, slot.accent);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    // 384×300 is not power-of-two: skip mipmaps so alpha-tested edges stay crisp
    // on every GPU / software rasteriser (generated mips can corrupt with alphaTest)
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    const material = new THREE.MeshStandardMaterial({
      map: texture,
      emissive: 0xffffff,
      emissiveMap: texture,
      emissiveIntensity: 0.46,
      roughness: 0.94,
      metalness: 0,
      transparent: true,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this._planeGeo, material);
    mesh.position.y = -STRING_LEN - CARD_H * 0.5;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    g.add(mesh);

    return { group: g, mesh, material, texture, card, slot, phase: slot.phase, appear: 1 };
  }

  /** Paint one paper wish tag: ivory linen card, gilded double border, brass
   *  eyelet, snowflake corners, delicate divider and a hand-written signature. */
  _paintCard(card, accentIdx) {
    const W = TEX_W, H = TEX_H;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const accent = ACCENTS[accentIdx % ACCENTS.length];
    const rnd = mulberry32(hashStr(card.id) || 1);

    // paper sheet
    ctx.clearRect(0, 0, W, H);
    roundPath(ctx, 4, 4, W - 8, H - 8, 20);
    const paper = ctx.createLinearGradient(0, 0, 0, H);
    paper.addColorStop(0, '#fffbf2');
    paper.addColorStop(0.5, '#f9efdb');
    paper.addColorStop(1, '#eeddbf');
    ctx.fillStyle = paper;
    ctx.fill();

    ctx.save();
    roundPath(ctx, 4, 4, W - 8, H - 8, 20);
    ctx.clip();
    // fine linen weave + fibres
    for (let y = 0; y < H; y += 4) {
      ctx.fillStyle = `rgba(120,88,44,${(0.018 + rnd() * 0.022).toFixed(3)})`;
      ctx.fillRect(0, y, W, 1);
    }
    for (let i = 0; i < 150; i++) {
      ctx.fillStyle = `rgba(122,90,44,${(0.025 + rnd() * 0.045).toFixed(3)})`;
      ctx.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 7, 1);
    }
    // accent washes tucked into opposite corners + warm vignette
    let wg = ctx.createRadialGradient(W, H, 0, W, H, H * 0.9);
    wg.addColorStop(0, accent + '30'); wg.addColorStop(1, accent + '00');
    ctx.fillStyle = wg; ctx.fillRect(0, 0, W, H);
    wg = ctx.createRadialGradient(0, 0, 0, 0, 0, H * 0.8);
    wg.addColorStop(0, accent + '1f'); wg.addColorStop(1, accent + '00');
    ctx.fillStyle = wg; ctx.fillRect(0, 0, W, H);
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.24, W / 2, H / 2, H * 0.92);
    vg.addColorStop(0, 'rgba(255,255,255,0)');
    vg.addColorStop(1, 'rgba(146,100,48,0.20)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
    // faint warm glow around the eyelet
    const eg = ctx.createRadialGradient(W / 2, 27, 0, W / 2, 27, 46);
    eg.addColorStop(0, 'rgba(255,236,186,0.55)'); eg.addColorStop(1, 'rgba(255,236,186,0)');
    ctx.fillStyle = eg; ctx.fillRect(0, 0, W, 80);
    ctx.restore();

    // gilded outer frame + accent inner hairline + dot row
    const gold = ctx.createLinearGradient(0, 0, W, H);
    gold.addColorStop(0, '#c79a45'); gold.addColorStop(0.3, '#f3dc9e');
    gold.addColorStop(0.55, '#b98336'); gold.addColorStop(0.8, '#ecd28c'); gold.addColorStop(1, '#b98336');
    roundPath(ctx, 10, 10, W - 20, H - 20, 15);
    ctx.lineWidth = 2.6; ctx.strokeStyle = gold; ctx.stroke();
    roundPath(ctx, 15.5, 15.5, W - 31, H - 31, 11);
    ctx.lineWidth = 1.1; ctx.strokeStyle = accent; ctx.globalAlpha = 0.72; ctx.stroke();
    ctx.globalAlpha = 1;

    // snowflake motifs in the upper corners
    snowflake(ctx, 38, 56, 8, accent, 0.78, 1.15);
    snowflake(ctx, W - 38, 56, 8, accent, 0.78, 1.15);
    snowflake(ctx, 30, H - 27, 6, '#b98a3c', 0.72, 1.0);

    // brass eyelet + punched hole
    ctx.beginPath(); ctx.arc(W / 2, 27, 10.5, 0, TAU);
    ctx.fillStyle = gold; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(120,80,30,0.55)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(W / 2, 27, 5.2, 0, TAU);
    ctx.fillStyle = '#2a1c10'; ctx.fill();
    ctx.beginPath(); ctx.arc(W / 2 - 2.4, 24.6, 2.4, 0, TAU);
    ctx.fillStyle = 'rgba(255,246,214,0.65)'; ctx.fill();

    // main text — auto-shrink until it fits in up to ~4 lines
    const maxW = W - 76;
    let fs = 27, lh = 36, lines = [];
    for (; fs >= 14; fs--) {
      ctx.font = `${fs}px ${FONT_TEXT}`;
      lines = wrapLines(ctx, card.t, maxW);
      lh = Math.round(fs * 1.32);
      if (lines.length * lh <= 136) break;
    }
    ctx.font = `${fs}px ${FONT_TEXT}`;
    ctx.fillStyle = '#3a2917';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const blockH = lines.length * lh;
    let ty = 64 + Math.max(0, (134 - blockH) / 2) + lh * 0.5;
    for (const ln of lines) { ctx.fillText(ln, W / 2, ty); ty += lh; }

    // divider: two hairlines flanking a tiny diamond
    const dy = 216;
    ctx.strokeStyle = accent; ctx.globalAlpha = 0.6; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(W / 2 - 58, dy); ctx.lineTo(W / 2 - 14, dy);
    ctx.moveTo(W / 2 + 14, dy); ctx.lineTo(W / 2 + 58, dy); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.save(); ctx.translate(W / 2, dy); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#c79a45'; ctx.fillRect(-3, -3, 6, 6);
    ctx.restore();

    // signature (bottom-right, shrinks if the name is long)
    const sign = `—— ${card.n || CARD_ANON_NAME}`;
    let sfs = 20;
    for (; sfs >= 12; sfs--) {
      ctx.font = `${sfs}px ${FONT_SIGN}`;
      if (ctx.measureText(sign).width <= W - 98) break;
    }
    ctx.fillStyle = '#6f4a20';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(sign, W - 26, H - 22);

    return canvas;
  }
}