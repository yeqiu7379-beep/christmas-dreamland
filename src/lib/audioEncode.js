// ============================================================
// audioEncode — turn any browser-decodable audio clip into a
// small mono 32 kHz MP3 (≈48 kbps via lamejs) that fits the
// shared music box, plus tiny base64 helpers used by the store.
// ============================================================
import lamejs from '../../vendor/lamejs/lame.min.js?v=mxxgmrqc';

export class RadioError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'RadioError';
    this.code = code;
  }
}

export const RADIO_AUDIO = { maxDur: 60, minDur: 2, sampleRate: 32000, bitrate: 48, block: 1152 };

export function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const nextTick = () => new Promise((r) => setTimeout(r, 0));

function manualMono(buf, dur, sampleRate) {
  const frames = Math.max(1, Math.round(dur * sampleRate));
  const out = new Float32Array(frames);
  const ch = buf.numberOfChannels || 1;
  const step = buf.sampleRate / sampleRate;
  for (let i = 0; i < frames; i++) {
    const f = i * step;
    const i0 = Math.min(buf.length - 1, Math.floor(f));
    const i1 = Math.min(buf.length - 1, i0 + 1);
    const fr = f - i0;
    let v = 0;
    for (let c = 0; c < ch; c++) {
      const d = buf.getChannelData(c);
      v += d[i0] * (1 - fr) + d[i1] * fr;
    }
    out[i] = v / ch;
  }
  return out;
}

/**
 * Decode → trim (≤ maxDur) → mono/resample → fade & peak-level → MP3.
 * @param {ArrayBuffer} arrayBuffer raw file bytes
 * @param {{ctx?: BaseAudioContext, maxDur?: number, minDur?: number, sampleRate?: number, bitrate?: number,
 *          onProgress?: (p: number, stage: 'decode'|'render'|'encode'|'done') => void}} opts
 */
export async function encodeClipToMp3(arrayBuffer, opts = {}) {
  const {
    ctx = null,
    maxDur = RADIO_AUDIO.maxDur,
    minDur = RADIO_AUDIO.minDur,
    sampleRate = RADIO_AUDIO.sampleRate,
    bitrate = RADIO_AUDIO.bitrate,
    onProgress = null,
  } = opts;
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const report = (p, stage) => {
    if (!onProgress) return;
    try { onProgress(Math.max(0, Math.min(1, p)), stage); } catch (e) { /* noop */ }
  };

  // 1) decode with the browser's native decoders (mp3 / wav / m4a / aac / flac / ogg / opus …)
  report(0.04, 'decode');
  let decoded;
  try {
    const probe = ctx || new OAC(1, 1, 44100);
    decoded = await new Promise((resolve, reject) => {
      let settled = false;
      const ok = (b) => { if (!settled) { settled = true; resolve(b); } };
      const bad = (e) => { if (!settled) { settled = true; reject(e || new Error('decode failed')); } };
      try {
        const p = probe.decodeAudioData(arrayBuffer.slice(0), ok, bad);
        if (p && typeof p.then === 'function') p.then(ok, bad);
      } catch (e) { bad(e); }
    });
  } catch (e) {
    throw new RadioError('decode', '无法解码这个音频文件，请换一个 MP3 / WAV / M4A 文件');
  }
  if (!decoded || !decoded.length || !(decoded.duration > 0)) throw new RadioError('decode', '这个音频文件是空的，换一个试试');
  const fullDur = decoded.duration;
  if (fullDur < minDur) throw new RadioError('short', '音频太短了，至少需要 2 秒');
  const dur = Math.min(fullDur, maxDur);
  const trimmed = fullDur > maxDur + 0.05;
  report(0.14, 'render');

  // 2) downmix to mono + resample through an OfflineAudioContext
  const frames = Math.max(1, Math.round(dur * sampleRate));
  let mono;
  try {
    const off = new OAC(1, frames, sampleRate);
    const src = off.createBufferSource();
    src.buffer = decoded;
    src.connect(off.destination);
    src.start(0, 0, dur);
    const rendered = await off.startRendering();
    mono = new Float32Array(rendered.getChannelData(0));
  } catch (e) {
    mono = manualMono(decoded, dur, sampleRate);
  }
  if (mono.length < frames) {
    const pad = new Float32Array(frames);
    pad.set(mono);
    mono = pad;
  } else if (mono.length > frames) {
    mono = mono.subarray(0, frames);
  }

  // 3) soft edges + gentle peak normalisation so quiet uploads stay audible
  const n = mono.length;
  const fi = Math.min(n, Math.round(sampleRate * 0.006));
  for (let i = 0; i < fi; i++) mono[i] *= i / fi;
  const fo = Math.min(n, Math.round(sampleRate * (trimmed ? 0.55 : 0.22)));
  for (let i = 0; i < fo; i++) mono[n - 1 - i] *= i / fo;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(mono[i]);
    if (a > peak) peak = a;
  }
  if (peak > 1e-5) {
    const gain = peak < 0.9 ? Math.min(3, 0.9 / peak) : 0.97 / peak;
    if (Math.abs(gain - 1) > 0.01 && gain > 0) {
      for (let i = 0; i < n; i++) mono[i] *= gain;
    }
  }
  report(0.2, 'encode');

  // 4) Int16 + MP3 (lamejs, mono)
  let enc;
  try {
    enc = new lamejs.Mp3Encoder(1, sampleRate, bitrate);
  } catch (e) {
    throw new RadioError('encode', '音频压缩失败，请换一个文件重试');
  }
  const parts = [];
  let total = 0;
  const block = RADIO_AUDIO.block;
  let k = 0;
  for (let i = 0; i < n; i += block, k++) {
    const len = Math.min(block, n - i);
    const s16 = new Int16Array(len);
    for (let j = 0; j < len; j++) {
      const v = mono[i + j];
      s16[j] = v > 1 ? 32767 : v < -1 ? -32768 : (v * 32767) | 0;
    }
    const out = enc.encodeBuffer(s16);
    if (out && out.length) {
      const u = new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
      parts.push(u);
      total += u.length;
    }
    if ((k & 15) === 15) {
      report(0.2 + 0.72 * (i / n), 'encode');
      await nextTick();
    }
  }
  const tail = enc.flush();
  if (tail && tail.length) {
    const u = new Uint8Array(tail.buffer, tail.byteOffset, tail.byteLength);
    parts.push(u);
    total += u.length;
  }
  if (!total) throw new RadioError('encode', '音频压缩失败，请换一个文件重试');
  const bytes = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    bytes.set(p, o);
    o += p.length;
  }
  report(1, 'done');
  return { bytes, duration: dur, size: total, bitrate, sampleRate, trimmed, originalDuration: fullDur };
}

// ------------------------------------------------------------
// base64 helpers (chunked so big clips never blow the call stack)
// ------------------------------------------------------------
export function bytesToBase64(u8) {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < u8.length; i += CH) {
    s += String.fromCharCode.apply(null, u8.subarray(i, Math.min(u8.length, i + CH)));
  }
  return btoa(s);
}

export function base64ToBytes(b64) {
  const bin = atob(String(b64 || '').replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}