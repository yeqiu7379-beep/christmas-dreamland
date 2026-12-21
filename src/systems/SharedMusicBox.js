// ============================================================
// SharedMusicBox — "梦境电台 · 共享音乐盒"
// A zero-cost, no-signup shared jukebox: any visitor can upload a
// short clip (≤ 60 s). The browser compresses it to a small mono
// MP3, stores it as base64 chunks in the shared textdb text store
// and registers it in one shared playlist every visitor can play.
// ============================================================
import {
  encodeClipToMp3, bytesToBase64, base64ToBytes, RadioError, formatDuration, RADIO_AUDIO,
} from '../lib/audioEncode.js?v=mxxgmrqc';

const STORE_BASE = 'https://textdb.online';
const META_KEY = 'christmas-dreamland-musicbox-8f3kqz7m2x';
const CHUNK_PREFIX = `${META_KEY}-c-`;
const LOCAL_LIST_KEY = 'cd_radio_list_v1';
const LOCAL_MINE_KEY = 'cd_radio_mine_v1';
const LOCAL_RATE_KEY = 'cd_radio_rate_v1';
const LOCAL_NAME_KEY = 'cd_radio_name_v1';

export const RADIO_MAX_TRACKS = 18;
export const RADIO_DAILY_LIMIT = 3;
const CHUNK_CHARS = 180000; // textdb value limit is 200 000 chars → keep a safe margin
const POLL_MS = 30000;
const COOLDOWN_MS = 8000;
const MAX_INPUT_MB = 80;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function randId() {
  const A = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 10; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}

function cleanText(s, max) {
  return String(s == null ? '' : s)
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function sanitizeTrack(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '');
  if (!/^[a-z0-9]{6,16}$/.test(id)) return null;
  const title = cleanText(raw.title, 24) || '未命名旋律';
  const by = cleanText(raw.by, 12) || '雪夜旅人';
  const dur = Math.max(1, Math.min(62, Number(raw.dur) || 0));
  const chunks = Math.max(1, Math.min(8, Math.round(Number(raw.chunks) || 1)));
  const bytes = Math.max(100, Math.min(1200000, Math.round(Number(raw.bytes) || 0)));
  const ts = Number(raw.ts) || 0;
  const touch = Number(raw.touch || raw.ts) || ts;
  return { id, title, by, dur, chunks, bytes, ts, touch, sr: RADIO_AUDIO.sampleRate, br: RADIO_AUDIO.bitrate };
}

export class SharedMusicBox {
  constructor() {
    this.tracks = [];
    this.status = 'idle'; // idle | loading | ok | error
    this.error = '';
    this.mine = {}; // id → { ts, title }  (uploaded on this device)
    this.uploading = null; // { pct, text, done }
    this.loadingId = null; // track currently being fetched for playback
    this.onChange = null;
    this.onRemoteNew = null;

    this._started = false;
    this._loadedOnce = false;
    this._seq = 0;
    this._refreshing = null;
    this._pollTimer = null;
    this._bufCache = new Map(); // id → AudioBuffer (LRU, newest last)
    this._bufCacheMax = 5;
    this._uploadedHandler = null; // (id, meta, buffer) => void, set by main
  }

  // ============================================================
  // Lifecycle
  // ============================================================
  start() {
    if (this._started) return;
    this._started = true;
    this._loadLocal();
    this.status = this.tracks.length ? 'ok' : 'loading';
    this._emit();
    this.refresh();
    this._pollTimer = setInterval(() => {
      if (document.hidden) return;
      if (this.uploading) return;
      this.refresh();
    }, POLL_MS);
  }

  refresh() {
    if (this._refreshing) return this._refreshing;
    const run = (async () => {
      const seq = ++this._seq;
      if (!this.tracks.length && this.status !== 'ok') {
        this.status = 'loading';
        this._emit();
      }
      try {
        const doc = await this._readMeta();
        if (seq !== this._seq) return;
        const prevIds = new Set(this.tracks.map((t) => t.id));
        this.tracks = doc.tracks;
        this.status = 'ok';
        this.error = '';
        this._saveLocal();
        const added = doc.tracks.filter((t) => !prevIds.has(t.id) && !this.mine[t.id]);
        if (this._loadedOnce && added.length && this.onRemoteNew) {
          try { this.onRemoteNew(added); } catch (e) { /* noop */ }
        }
        this._loadedOnce = true;
        this._emit();
      } catch (e) {
        if (seq !== this._seq) return;
        this.status = this.tracks.length ? 'ok' : 'error';
        this.error = '连接不上梦境电台，稍后再试';
        this._emit();
      }
    })();
    this._refreshing = run;
    return run.finally(() => { if (this._refreshing === run) this._refreshing = null; });
  }

  // ============================================================
  // Remote store (textdb.online)
  // ============================================================
  async _readMeta() {
    const url = `${STORE_BASE}/${META_KEY}?t=${Date.now().toString(36)}`;
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw new Error('read ' + res.status);
    const txt = await res.text();
    if (!txt || !txt.trim()) return { v: 1, tracks: [] };
    if (txt.length > 400000) throw new Error('too large');
    let doc;
    try { doc = JSON.parse(txt); } catch (e) { return { v: 1, tracks: [] }; }
    const out = [];
    const seen = new Set();
    if (doc && Array.isArray(doc.tracks)) {
      for (const raw of doc.tracks) {
        const t = sanitizeTrack(raw);
        if (t && !seen.has(t.id)) { seen.add(t.id); out.push(t); }
      }
    }
    out.sort((a, b) => a.ts - b.ts);
    return { v: 1, tracks: out.slice(-RADIO_MAX_TRACKS) };
  }

  async _writeMeta(tracks) {
    await this._writeKey(META_KEY, JSON.stringify({ v: 1, tracks }));
  }

  async _writeKey(key, value) {
    const res = await fetch(`${STORE_BASE}/update`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ key, value }).toString(),
      signal: AbortSignal.timeout(22000),
    });
    if (!res.ok) throw new Error('write ' + res.status);
    let j = null;
    try { j = await res.json(); } catch (e) { /* noop */ }
    if (!j || j.status !== 1) throw new Error('write rejected');
  }

  /**
   * Read-modify-write the shared playlist with read-back verification and
   * retries, so simultaneous uploads from different visitors merge instead
   * of overwriting each other.
   */
  async _mutateMeta(mutator, verify) {
    let lastErr = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const doc = await this._readMeta();
        const next = mutator(doc.tracks.slice()).sort((a, b) => a.ts - b.ts).slice(-RADIO_MAX_TRACKS);
        await this._writeMeta(next);
        await sleep(650 + attempt * 350);
        const back = await this._readMeta();
        if (verify(back.tracks)) return back.tracks;
        lastErr = new Error('verify failed');
      } catch (e) {
        lastErr = e;
      }
      await sleep(500 * (attempt + 1));
    }
    throw lastErr || new Error('meta write failed');
  }

  _purgeChunks(track) {
    const jobs = [];
    for (let i = 0; i < track.chunks; i++) {
      jobs.push(this._writeKey(`${CHUNK_PREFIX}${track.id}-${i}`, '').catch(() => {}));
    }
    return Promise.all(jobs);
  }

  // ============================================================
  // Upload
  // ============================================================
  /**
   * Compress a local audio file and publish it to the shared playlist.
   * @returns {Promise<{track: object, buffer: AudioBuffer|null}>}
   */
  async upload(file, { title = '', by = '', ctx = null } = {}) {
    if (this.uploading && !this.uploading.done) throw new RadioError('busy', '正在上传中，请稍候');
    if (!file) throw new RadioError('file', '没有选择音频文件');
    const nameOk = /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|webm|mp4)$/i.test(file.name || '') || /^audio\//i.test(file.type || '');
    if (!nameOk) throw new RadioError('type', '请选择音频文件（MP3 / WAV / M4A / OGG 等）');
    if (file.size > MAX_INPUT_MB * 1024 * 1024) throw new RadioError('size', `文件太大了（上限 ${MAX_INPUT_MB}MB）`);
    if (!this._allowDaily()) throw new RadioError('limit', `今天已经上传了 ${RADIO_DAILY_LIMIT} 首，明天再来吧`);
    const cool = this._cooldownLeft();
    if (cool > 0) throw new RadioError('cool', `刚上传过，请 ${Math.ceil(cool / 1000)} 秒后再试`);

    try {
      this._setUpload(0.03, '正在读取音频…');
      let raw;
      try { raw = await file.arrayBuffer(); } catch (e) { throw new RadioError('file', '读取文件失败，请重新选择'); }

      const out = await encodeClipToMp3(raw, {
        ctx,
        onProgress: (p, stage) => {
          const txt = stage === 'decode' ? '正在解码音频…' : stage === 'render' ? '正在整理声道与响度…' : '正在压缩为轻量 MP3…';
          this._setUpload(0.05 + p * 0.5, txt);
        },
      });

      const b64 = bytesToBase64(out.bytes);
      const chunks = [];
      for (let i = 0; i < b64.length; i += CHUNK_CHARS) chunks.push(b64.slice(i, i + CHUNK_CHARS));

      const id = randId();
      const ts = Date.now();
      const trackTitle = cleanText(title, 24) || cleanText(String(file.name || '').replace(/\.[^.]+$/, ''), 24) || '未命名旋律';
      const trackBy = cleanText(by, 12) || '雪夜旅人';

      // 1) chunks (each one keyed by id, safe to retry)
      for (let i = 0; i < chunks.length; i++) {
        this._setUpload(0.58 + (i / chunks.length) * 0.26, `正在上传音频片段 ${i + 1} / ${chunks.length}…`);
        let ok = false;
        for (let attempt = 0; attempt < 3 && !ok; attempt++) {
          try {
            await this._writeKey(`${CHUNK_PREFIX}${id}-${i}`, chunks[i]);
            ok = true;
          } catch (e) {
            await sleep(700 * (attempt + 1));
          }
        }
        if (!ok) {
          for (let k = 0; k < i; k++) this._writeKey(`${CHUNK_PREFIX}${id}-${k}`, '').catch(() => {});
          throw new RadioError('net', '上传失败，网络不太稳定，请稍后重试');
        }
      }

      // 2) register in the shared playlist
      const meta = {
        id, title: trackTitle, by: trackBy,
        dur: Math.round(out.duration * 10) / 10,
        chunks: chunks.length, bytes: out.bytes.length,
        ts, touch: ts,
      };
      this._setUpload(0.9, '正在登记到梦境电台…');
      const prev = this.tracks.slice();
      const tracks = await this._mutateMeta(
        (list) => {
          const without = list.filter((t) => t.id !== meta.id);
          without.push(meta);
          return without;
        },
        (list) => list.some((t) => t.id === meta.id)
      );

      // clean up any tracks that fell off the end of the playlist (best effort)
      const kept = new Set(tracks.map((t) => t.id));
      for (const old of prev) {
        if (!kept.has(old.id)) this._purgeChunks(old).catch(() => {});
      }

      this.mine[id] = { ts, title: trackTitle };
      this._saveMine();
      this._bumpDaily();
      this._markCooldown();
      this.tracks = tracks;
      this.status = 'ok';
      this.error = '';
      this._saveLocal();

      // decode the clip we just encoded so it can play instantly
      let buffer = null;
      try { buffer = await this._decodeBytes(ctx, out.bytes.slice()); } catch (e) { buffer = null; }
      if (buffer) this._cachePut(id, buffer);

      this._setUpload(1, out.trimmed ? '完成 ✦ 已截取前 60 秒并加入共享歌单' : '完成 ✦ 已加入共享歌单', true);
      this._emit();
      return { track: meta, buffer };
    } catch (e) {
      this.uploading = null;
      this._emit();
      throw e;
    }
  }

  clearUpload() {
    if (this.uploading && this.uploading.done) {
      this.uploading = null;
      this._emit();
    }
  }

  /** Remove a track uploaded on this device. */
  async deleteTrack(id) {
    if (!this.mine[id]) throw new RadioError('perm', '只能移除在这台设备上传的音频');
    const target = this.tracks.find((t) => t.id === id);
    let tracks;
    try {
      tracks = await this._mutateMeta(
        (list) => list.filter((t) => t.id !== id),
        (list) => !list.some((t) => t.id === id)
      );
    } catch (e) {
      throw new RadioError('net', '移除失败，网络不太稳定，请稍后重试');
    }
    if (target) this._purgeChunks(target).catch(() => {});
    delete this.mine[id];
    this._saveMine();
    this._bufCache.delete(id);
    this.tracks = tracks;
    this._saveLocal();
    this._emit();
    return tracks;
  }

  // ============================================================
  // Playback buffer (fetch chunks → decode → LRU cache)
  // ============================================================
  async loadBuffer(track, ctx) {
    if (!track) throw new RadioError('missing', '这首音频已经不在歌单里了');
    if (this._bufCache.has(track.id)) {
      const b = this._bufCache.get(track.id);
      this._bufCache.delete(track.id);
      this._bufCache.set(track.id, b);
      return b;
    }
    if (!ctx) throw new RadioError('audio', '音频还没有准备好，请稍后再试');
    const parts = new Array(track.chunks);
    for (let i = 0; i < track.chunks; i++) {
      let txt = null;
      for (let attempt = 0; attempt < 3 && txt === null; attempt++) {
        try {
          const res = await fetch(`${STORE_BASE}/${CHUNK_PREFIX}${track.id}-${i}?t=${Date.now().toString(36)}`, {
            cache: 'no-store', signal: AbortSignal.timeout(16000),
          });
          if (!res.ok) throw new Error('chunk ' + res.status);
          txt = await res.text();
        } catch (e) {
          await sleep(450 * (attempt + 1));
        }
      }
      if (txt === null) throw new RadioError('net', '音频加载失败，请检查网络后再试');
      parts[i] = txt.replace(/\s+/g, '');
    }
    let bytes;
    try { bytes = base64ToBytes(parts.join('')); } catch (e) { throw new RadioError('decode', '这首音频的数据不完整，换一首试试'); }
    let buffer;
    try { buffer = await this._decodeBytes(ctx, bytes); } catch (e) { throw new RadioError('decode', '这首音频损坏了，换一首试试'); }
    this._cachePut(track.id, buffer);

    // textdb clears entries idle for 30 days: quietly re-touch stale clips when someone plays them
    if (Date.now() - (track.touch || track.ts) > 15 * 86400000) {
      this._renew(track, parts).catch(() => {});
    }
    return buffer;
  }

  async _renew(track, parts) {
    for (let i = 0; i < parts.length; i++) {
      await this._writeKey(`${CHUNK_PREFIX}${track.id}-${i}`, parts[i]);
    }
    const now = Date.now();
    const tracks = await this._mutateMeta(
      (list) => list.map((t) => (t.id === track.id ? { ...t, touch: now } : t)),
      (list) => { const t = list.find((x) => x.id === track.id); return !t || t.touch === now; }
    );
    const cur = tracks.find((t) => t.id === track.id);
    if (cur) {
      this.tracks = tracks;
      this._saveLocal();
      this._emit();
    }
  }

  _decodeBytes(ctx, bytes) {
    const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    return new Promise((resolve, reject) => {
      let settled = false;
      const ok = (b) => { if (!settled) { settled = true; resolve(b); } };
      const bad = (e) => { if (!settled) { settled = true; reject(e || new Error('decode')); } };
      try {
        const probe = ctx || new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100);
        const p = probe.decodeAudioData(ab, ok, bad);
        if (p && typeof p.then === 'function') p.then(ok, bad);
      } catch (e) { bad(e); }
    });
  }

  _cachePut(id, buffer) {
    this._bufCache.set(id, buffer);
    while (this._bufCache.size > this._bufCacheMax) {
      const first = this._bufCache.keys().next().value;
      this._bufCache.delete(first);
    }
  }

  setLoading(id) {
    if (this.loadingId === id) return;
    this.loadingId = id;
    this._emit();
  }

  // ============================================================
  // Local persistence & per-device limits
  // ============================================================
  _loadLocal() {
    try {
      const snap = JSON.parse(localStorage.getItem(LOCAL_LIST_KEY) || '{}');
      if (snap && Array.isArray(snap.tracks)) {
        this.tracks = snap.tracks.map(sanitizeTrack).filter(Boolean).sort((a, b) => a.ts - b.ts).slice(-RADIO_MAX_TRACKS);
      }
    } catch (e) { this.tracks = []; }
    try {
      const m = JSON.parse(localStorage.getItem(LOCAL_MINE_KEY) || '{}');
      this.mine = (m && typeof m === 'object' && !Array.isArray(m)) ? m : {};
    } catch (e) { this.mine = {}; }
  }

  _saveLocal() {
    try { localStorage.setItem(LOCAL_LIST_KEY, JSON.stringify({ tracks: this.tracks })); } catch (e) { /* quota */ }
  }

  _saveMine() {
    try { localStorage.setItem(LOCAL_MINE_KEY, JSON.stringify(this.mine)); } catch (e) { /* quota */ }
  }

  _allowDaily(now = Date.now()) {
    try {
      const r = JSON.parse(localStorage.getItem(LOCAL_RATE_KEY) || '{}');
      const day = new Date(now).toDateString();
      if (r.day !== day) return true;
      return (r.n || 0) < RADIO_DAILY_LIMIT;
    } catch (e) { return true; }
  }

  _bumpDaily(now = Date.now()) {
    try {
      const r = JSON.parse(localStorage.getItem(LOCAL_RATE_KEY) || '{}');
      const day = new Date(now).toDateString();
      const n = r.day === day ? (r.n || 0) + 1 : 1;
      localStorage.setItem(LOCAL_RATE_KEY, JSON.stringify({ day, n, at: now }));
    } catch (e) { /* noop */ }
  }

  _cooldownLeft(now = Date.now()) {
    try {
      const r = JSON.parse(localStorage.getItem(LOCAL_RATE_KEY) || '{}');
      return Math.max(0, COOLDOWN_MS - (now - (r.at || 0)));
    } catch (e) { return 0; }
  }

  _markCooldown(now = Date.now()) {
    try {
      const r = JSON.parse(localStorage.getItem(LOCAL_RATE_KEY) || '{}');
      r.at = now;
      localStorage.setItem(LOCAL_RATE_KEY, JSON.stringify(r));
    } catch (e) { /* noop */ }
  }

  getSavedName() {
    try { return localStorage.getItem(LOCAL_NAME_KEY) || ''; } catch (e) { return ''; }
  }

  saveName(name) {
    try { localStorage.setItem(LOCAL_NAME_KEY, cleanText(name, 12)); } catch (e) { /* noop */ }
  }

  isMine(id) { return !!this.mine[id]; }

  // ============================================================
  // UI helpers
  // ============================================================
  _setUpload(pct, text, done = false) {
    this.uploading = { pct: Math.max(0, Math.min(1, pct)), text, done };
    this._emit();
  }

  _emit() {
    if (this.onChange) {
      try { this.onChange(); } catch (e) { console.warn(e); }
    }
  }
}

export { formatDuration };