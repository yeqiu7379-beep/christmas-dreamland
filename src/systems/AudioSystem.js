// ============================================================
// AudioSystem — 100% procedural Web Audio soundtrack & SFX.
// No audio files: music boxes, FM sleigh bells, pads, wind,
// crackling hearth, chimes and shimmering stingers are synthesised
// in the browser with the Web Audio API.
// ============================================================

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export function n2m(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) return 60;
  let v = SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return v + (parseInt(m[3], 10) + 1) * 12;
}
/** "G4:3 A4:1 ..." → [{beat, midi, dur}] accumulating durations */
function parseMelody(str) {
  const out = [];
  let beat = 0;
  for (const tok of str.trim().split(/\s+/)) {
    const [n, d] = tok.split(':');
    const dur = parseFloat(d || '1');
    out.push({ beat, midi: n2m(n), dur });
    beat += dur;
  }
  return { notes: out, length: beat };
}

const CHORDS = {
  C: [48, 52, 55, 60], F: [41, 45, 48, 53], G: [43, 47, 50, 55], Am: [45, 48, 52, 57], Dm: [38, 41, 45, 50], Em: [40, 43, 47, 52],
};

// ------------------------------------------------------------
// Track definitions
// ------------------------------------------------------------
const TRACK_DEFS = [
  {
    id: 'silent', title: 'Silent Night · 平安夜', sub: '八音盒与弦乐 · 慢板 3/4',
    bpm: 132, beatPerBar: 6, leadType: 'musicbox', bassType: 'soft', padGain: 0.04, arpGain: 0,
    chords: ['C', 'C', 'C', 'C', 'F', 'C', 'C', 'G', 'F', 'C', 'G', 'C', 'F', 'C', 'G', 'C', 'C', 'G', 'C', 'C'],
    lead: 'G4:3 A4:1 G4:2 E4:6  G4:3 A4:1 G4:2 E4:6  D5:3 D5:1 B4:2 C5:6  C5:3 G4:1 A4:2 G4:2 E4:4  D5:3 D5:1 B4:2 C5:3 D5:1 E5:2 C5:3 G4:1 A4:2 G4:2 E4:4  D5:3 D5:1 B4:2 C5:3 D5:1 E5:2 G5:6  E5:3 E5:1 C5:2 D5:6  C5:3 G4:1 A4:2 G4:2 E4:4  C5:3 G4:1 A4:2 G4:2 E4:4',
  },
  {
    id: 'jingle', title: 'Jingle Bells · 铃儿响叮当', sub: '雪橇铃与拨弦 · 轻快 4/4',
    bpm: 124, beatPerBar: 4, leadType: 'bell', bassType: 'pluck', padGain: 0.022, arpGain: 0.045, perc: true,
    chords: ['C', 'C', 'C', 'C', 'C', 'C', 'C', 'G', 'C', 'C', 'C', 'C', 'C', 'C', 'G', 'C'],
    lead: 'E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1 D4:1 E4:4  F4:1 F4:1 F4:1 F4:1 F4:1 E4:1 E4:1 E4:1 E4:1 D4:1 D4:1 E4:1 D4:2 G4:2  E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1 D4:1 E4:4  F4:1 F4:1 F4:1 F4:1 F4:1 E4:1 E4:1 E4:1 G4:1 G4:1 F4:1 D4:1 C4:4  E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1 D4:1 E4:4  F4:1 F4:1 F4:1 F4:1 F4:1 E4:1 E4:1 E4:1 E4:1 D4:1 D4:1 E4:1 D4:2 G4:2  E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1 D4:1 E4:4  F4:1 F4:1 F4:1 F4:1 F4:1 E4:1 E4:1 E4:1 G4:1 G4:1 F4:1 D4:1 C4:4',
  },
  {
    id: 'waltz', title: 'Dreamland Waltz · 梦境圆舞曲', sub: '原创八音盒圆舞曲 · 3/4',
    bpm: 112, beatPerBar: 6, leadType: 'musicbox', bassType: 'soft', padGain: 0.034, arpGain: 0.05,
    chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G', 'F', 'C', 'G', 'Am', 'F', 'G', 'C', 'C'],
    lead: 'E5:2 A5:1 G5:2 E5:1  F5:2 C5:1 A4:3  E5:2 G5:1 E5:2 C5:1  D5:2 B4:1 G4:3  E5:2 A5:1 G5:2 E5:1  F5:2 A5:1 C6:3  B5:2 G5:1 E5:2 C5:1  D5:2 B4:1 D5:3  C6:2 A5:1 F5:2 A5:1  G5:2 E5:1 C5:3  B4:2 D5:1 G5:2 F5:1  E5:3 C5:3  A5:2 F5:1 C5:2 F5:1  D5:2 G5:1 B5:3  C6:3 G5:2 E5:1  E5:3 rest:3',
  },
];

function buildEvents(def) {
  const ev = [];
  const { notes, length } = parseMelody(def.lead);
  for (const n of notes) {
    if (n.midi > 0) ev.push({ beat: n.beat, type: 'lead', midi: n.midi, dur: n.dur, vel: 0.85 });
  }
  const bars = def.chords.length;
  const bpb = def.beatPerBar;
  for (let b = 0; b < bars; b++) {
    const ch = CHORDS[def.chords[b]] || CHORDS.C;
    if (def.padGain > 0) ev.push({ beat: b * bpb, type: 'pad', midis: ch.map((m) => m + 12), dur: bpb, vel: 1 });
    // bass
    if (def.beatPerBar === 6) {
      ev.push({ beat: b * bpb, type: 'bass', midi: ch[0] - 12 + 12, dur: 2.4, vel: 0.8 });
      ev.push({ beat: b * bpb + 3, type: 'bass', midi: ch[2] - 12 + 12, dur: 1.6, vel: 0.5 });
    } else {
      ev.push({ beat: b * bpb, type: 'bass', midi: ch[0], dur: 1.4, vel: 0.85 });
      ev.push({ beat: b * bpb + 2, type: 'bass', midi: ch[2], dur: 1.2, vel: 0.6 });
    }
    // arpeggio sparkle
    if (def.arpGain > 0) {
      const pattern = [0, 1, 2, 1, 3, 2];
      for (let k = 0; k < bpb; k++) {
        const idx = pattern[k % pattern.length];
        ev.push({ beat: b * bpb + k, type: 'arp', midi: ch[idx % ch.length] + 24, dur: 0.9, vel: 0.6 + (k % 2) * 0.15 });
      }
    }
    // sleigh bell backbeat
    if (def.perc) {
      for (let k = 0; k < bpb; k++) ev.push({ beat: b * bpb + k, type: 'sleigh', vel: k % 2 === 0 ? 0.55 : 0.95 });
    }
  }
  ev.sort((a, b) => a.beat - b.beat);
  return { events: ev, length: Math.max(length, bars * bpb) };
}

const TRACKS = TRACK_DEFS.map((d) => ({ ...d, ...buildEvents(d) }));

// ------------------------------------------------------------
export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.musicOn = true;
    this.sfxOn = true;
    this.ambienceOn = true;
    this.musicVol = 0.7;
    this.sfxVol = 0.8;
    this.trackIndex = 0;
    this.playing = false;
    this._idx = 0;
    this._loopStart = 0;
    this._schedTimer = null;
    this._crackleTimer = null;
    this._windLevel = 0.3;
    this._blizzard = 0;
    this._fireLevel = 0;

    // shared music box playback (audience-uploaded clips)
    this.mode = 'synth'; // 'synth' | 'shared'
    this.sharedTrack = null; // { id, title, by, dur }
    this._sharedBuf = null;
    this._sharedSrc = null;
    this._sharedGain = null;
    this._sharedStartAt = 0; // ctx.currentTime − offset of the running clip
    this._sharedOffset = 0; // seconds into the clip (resume point when paused)
    this.onSharedEnded = null; // clip finished naturally → main advances to the next shared clip
    this.onSharedStep = null; // prev/next pressed while a shared clip is selected (dir: -1 | +1)
  }

  /** Must be called from a user gesture */
  init() {
    if (this.ready) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 3.2; comp.attack.value = 0.006; comp.release.value = 0.24;
    this.master.connect(comp).connect(ctx.destination);

    this.musicBus = ctx.createGain(); this.musicBus.gain.value = this.musicOn ? this.musicVol * 0.62 : 0;
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = this.sfxOn ? this.sfxVol : 0;
    this.ambBus = ctx.createGain(); this.ambBus.gain.value = this.ambienceOn ? 0.9 : 0;
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);
    this.ambBus.connect(this.master);

    // --- noise buffers ---
    const len = ctx.sampleRate * 3;
    const white = ctx.createBuffer(1, len, ctx.sampleRate);
    const wd = white.getChannelData(0);
    for (let i = 0; i < len; i++) wd[i] = Math.random() * 2 - 1;
    const pink = ctx.createBuffer(1, len, ctx.sampleRate);
    const pd = pink.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = wd[i];
      b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
      pd[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22;
    }
    this._whiteBuf = white;
    this._pinkBuf = pink;
    this._noiseLen = len / ctx.sampleRate;

    // --- wind ambience ---
    const windSrc = ctx.createBufferSource(); windSrc.buffer = pink; windSrc.loop = true;
    const windLp = ctx.createBiquadFilter(); windLp.type = 'bandpass'; windLp.frequency.value = 420; windLp.Q.value = 0.6;
    this._windGain = ctx.createGain(); this._windGain.gain.value = 0.0;
    windSrc.connect(windLp).connect(this._windGain).connect(this.ambBus);
    windSrc.start();
    this._windLp = windLp;
    const hissSrc = ctx.createBufferSource(); hissSrc.buffer = white; hissSrc.loop = true;
    const hissBp = ctx.createBiquadFilter(); hissBp.type = 'bandpass'; hissBp.frequency.value = 1800; hissBp.Q.value = 0.45;
    this._hissGain = ctx.createGain(); this._hissGain.gain.value = 0;
    hissSrc.connect(hissBp).connect(this._hissGain).connect(this.ambBus);
    hissSrc.start();

    // --- hearth loop ---
    const fireSrc = ctx.createBufferSource(); fireSrc.buffer = pink; fireSrc.loop = true;
    const fireLp = ctx.createBiquadFilter(); fireLp.type = 'lowpass'; fireLp.frequency.value = 420; fireLp.Q.value = 0.4;
    this._fireGain = ctx.createGain(); this._fireGain.gain.value = 0;
    fireSrc.connect(fireLp).connect(this._fireGain).connect(this.ambBus);
    fireSrc.start();

    this.ready = true;
    this.playing = this.musicOn;
    this._loopStart = ctx.currentTime + 0.25;
    this._idx = 0;
    this._schedTimer = setInterval(() => this._schedule(), 55);
    this._crackleTimer = setInterval(() => this._crackle(), 110);
    // slow wind modulation
    setInterval(() => this._modulateAmbience(), 900);
  }

  // ============================================================
  // Synth voices
  // ============================================================
  _env(gainNode, t, a, peak, decay, sustainLevel = 0.0001, hold = 0) {
    const g = gainNode.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0.0001, t);
    g.linearRampToValueAtTime(peak, t + a);
    if (hold > 0) g.setValueAtTime(peak, t + a + hold);
    g.exponentialRampToValueAtTime(Math.max(0.0001, sustainLevel), t + a + hold + decay);
  }

  _voice(out, { freq, t, dur, type = 'sine', gain = 0.1, attack = 0.005, release = 0.4, filter = null, detune = 0, pan = 0 }) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type; osc.frequency.setValueAtTime(freq, t); osc.detune.value = detune;
    const g = ctx.createGain();
    this._env(g, t, attack, gain, release);
    let node = osc.connect(g);
    if (filter) {
      const f = ctx.createBiquadFilter(); f.type = filter.type || 'lowpass'; f.frequency.value = filter.freq; f.Q.value = filter.q ?? 0.7;
      node = g.connect(f);
    }
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner(); p.pan.value = pan; node.connect(p).connect(out);
    } else {
      node.connect(out);
    }
    osc.start(t);
    osc.stop(t + attack + release + dur + 0.2);
  }

  _musicBox(freq, t, dur, vel = 1, out = this.musicBus, pan = 0) {
    const ctx = this.ctx;
    const long = Math.min(2.2, Math.max(0.55, dur * 0.42));
    const mk = (mult, g, decay) => {
      const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = freq * mult;
      const gg = ctx.createGain();
      gg.gain.setValueAtTime(0.0001, t);
      gg.gain.linearRampToValueAtTime(g * vel, t + 0.004);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      let node = osc.connect(gg);
      if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; node = gg.connect(p); }
      node.connect(out);
      osc.start(t); osc.stop(t + decay + 0.05);
    };
    mk(1, 0.16, long);
    mk(2, 0.05, long * 0.6);
    mk(3.02, 0.018, long * 0.35);
    mk(4.1, 0.008, 0.14);
  }

  _bell(freq, t, vel = 1, out = this.musicBus, pan = 0) {
    const ctx = this.ctx;
    const car = ctx.createOscillator(); car.type = 'sine'; car.frequency.value = freq;
    const mod = ctx.createOscillator(); mod.type = 'sine'; mod.frequency.value = freq * 2.76;
    const modG = ctx.createGain();
    modG.gain.setValueAtTime(freq * 1.7 * vel, t);
    modG.gain.exponentialRampToValueAtTime(1, t + 0.42);
    mod.connect(modG).connect(car.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.11 * vel, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
    car.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(out); }
    else g.connect(out);
    car.start(t); mod.start(t); car.stop(t + 0.95); mod.stop(t + 0.95);
    // sparkle partial
    this._voice(out, { freq: freq * 4.02, t, dur: 0.1, type: 'sine', gain: 0.018 * vel, attack: 0.002, release: 0.22, pan });
  }

  _pad(midis, t, dur, gain = 0.03) {
    const ctx = this.ctx;
    for (const m of midis) {
      const f = mtof(m);
      for (const det of [-5, 5]) {
        const osc = ctx.createOscillator(); osc.type = 'triangle'; osc.frequency.value = f; osc.detune.value = det;
        const g = ctx.createGain();
        const a = Math.max(0.01, dur * 0.32), rel = Math.max(0.5, dur * 0.5);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(gain * 0.5, t + a);
        g.gain.setValueAtTime(gain * 0.5, t + a + Math.max(0.05, dur - a));
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 760; lp.Q.value = 0.4;
        osc.connect(g).connect(lp).connect(this.musicBus);
        osc.start(t); osc.stop(t + dur + rel + 0.1);
      }
    }
  }

  _bass(midi, t, dur, vel = 1, type = 'soft') {
    const f = mtof(midi);
    const osc = this.ctx.createOscillator(); osc.type = type === 'pluck' ? 'triangle' : 'sine'; osc.frequency.value = f;
    const g = this.ctx.createGain();
    const peak = 0.13 * vel;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.35, dur));
    osc.connect(g).connect(this.musicBus);
    osc.start(t); osc.stop(t + Math.max(0.4, dur) + 0.05);
  }

  _sleigh(t, vel = 1) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this._whiteBuf;
    src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 5200 + Math.random() * 1200; bp.Q.value = 2.2;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05 * vel, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    src.connect(bp).connect(hp).connect(g).connect(this.musicBus);
    src.start(t, Math.random() * 2); src.stop(t + 0.16);
  }

  // ============================================================
  // Music scheduling
  // ============================================================
  _schedule() {
    if (!this.ready || !this.playing || this.ctx.state !== 'running') return;
    if (this.mode !== 'synth') return; // a shared clip is playing through musicBus instead
    const ctx = this.ctx, track = TRACKS[this.trackIndex];
    const sec = 60 / track.bpm;
    const horizon = ctx.currentTime + 0.32;
    const loopDur = track.length * sec;
    if (this._loopStart + loopDur < ctx.currentTime - 0.5) {
      // tab was hidden / stalled: restart loop cleanly
      this._loopStart = ctx.currentTime + 0.08;
      this._idx = 0;
    }
    let guard = 0;
    while (this._idx < track.events.length && guard++ < 64) {
      const ev = track.events[this._idx];
      const t = this._loopStart + ev.beat * sec;
      if (t > horizon) break;
      this._playEvent(ev, Math.max(t, ctx.currentTime + 0.01), sec, track);
      this._idx++;
    }
    if (this._idx >= track.events.length && this._loopStart + loopDur < horizon) {
      this._loopStart += loopDur;
      this._idx = 0;
    }
  }

  _playEvent(ev, t, sec, track) {
    switch (ev.type) {
      case 'lead': {
        const f = mtof(ev.midi);
        const dur = ev.dur * sec;
        if (track.leadType === 'bell') this._bell(f, t, ev.vel, this.musicBus, (ev.midi % 5 - 2) * 0.08);
        else this._musicBox(f, t, dur, ev.vel, this.musicBus, (ev.midi % 7 - 3) * 0.07);
        break;
      }
      case 'pad': this._pad(ev.midis, t, ev.dur * sec, track.padGain); break;
      case 'bass': this._bass(ev.midi, t, ev.dur * sec, ev.vel, track.bassType); break;
      case 'arp': this._musicBox(mtof(ev.midi), t, ev.dur * sec, ev.vel * track.arpGain / 0.16, this.musicBus, Math.sin(ev.beat * 1.3) * 0.5); break;
      case 'sleigh': this._sleigh(t, ev.vel); break;
    }
  }

  _modulateAmbience() {
    if (!this.ready || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const wind = this._windLevel, bz = this._blizzard;
    const wg = this.ambienceOn ? (0.05 + wind * 0.2 + bz * 0.22) * (0.8 + 0.2 * Math.sin(t * 0.7)) : 0;
    this._windGain.gain.setTargetAtTime(wg, t, 0.8);
    this._hissGain.gain.setTargetAtTime(this.ambienceOn ? bz * 0.1 : 0, t, 0.8);
    this._windLp.frequency.setTargetAtTime(340 + wind * 420 + bz * 500, t, 1.0);
    const fg = this.ambienceOn ? this._fireLevel * (0.3 + 0.05 * Math.sin(t * 9.0)) : 0;
    this._fireGain.gain.setTargetAtTime(fg, t, 0.25);
  }

  _crackle() {
    if (!this.ready || this.ctx.state !== 'running' || this._fireLevel < 0.03 || !this.ambienceOn) return;
    const ctx = this.ctx;
    const n = Math.random() < 0.55 ? 1 : 2;
    for (let k = 0; k < n; k++) {
      const t = ctx.currentTime + Math.random() * 0.09;
      const src = ctx.createBufferSource(); src.buffer = this._whiteBuf;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1200 + Math.random() * 3200; bp.Q.value = 1.4 + Math.random() * 2;
      const g = ctx.createGain();
      const peak = (0.05 + Math.random() * 0.16) * this._fireLevel * this.sfxVol;
      const dec = 0.018 + Math.random() * 0.05;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      src.connect(bp).connect(g).connect(this.ambBus);
      src.start(t, Math.random() * 2.5); src.stop(t + dec + 0.03);
    }
  }

  // ============================================================
  // Public control API
  // ============================================================
  get nowPlaying() {
    if (this.mode === 'shared' && this.sharedTrack) {
      const s = this.sharedTrack;
      return { index: -1, id: s.id, shared: true, title: s.title, sub: `梦境电台 · ${s.by}`, playing: this.playing && this.musicOn };
    }
    const t = TRACKS[this.trackIndex];
    return { index: this.trackIndex, id: t.id, title: t.title, sub: t.sub, playing: this.playing && this.musicOn };
  }
  get tracks() { return TRACKS.map((t, i) => ({ index: i, id: t.id, title: t.title, sub: t.sub })); }

  setMusicVolume(v) {
    this.musicVol = Math.min(1, Math.max(0, v));
    if (this.ready) this.musicBus.gain.setTargetAtTime(this.musicOn ? this.musicVol * 0.62 : 0, this.ctx.currentTime, 0.08);
  }
  setSfxVolume(v) {
    this.sfxVol = Math.min(1, Math.max(0, v));
    if (this.ready) this.sfxBus.gain.setTargetAtTime(this.sfxOn ? this.sfxVol : 0, this.ctx.currentTime, 0.05);
  }
  setMusicOn(on) {
    this.musicOn = on;
    if (!this.ready) return;
    if (on && this.playing) {
      this.ctx.resume();
      if (this.mode === 'synth') { this._loopStart = this.ctx.currentTime + 0.15; this._idx = 0; }
    }
    this.musicBus.gain.setTargetAtTime(on && this.playing ? this.musicVol * 0.62 : 0, this.ctx.currentTime, 0.15);
    this._emit();
  }
  setSfxOn(on) {
    this.sfxOn = on;
    if (this.ready) this.sfxBus.gain.setTargetAtTime(on ? this.sfxVol : 0, this.ctx.currentTime, 0.05);
  }
  setAmbienceOn(on) {
    this.ambienceOn = on;
    if (this.ready) this._modulateAmbience();
  }
  play() {
    if (!this.ready) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.playing = true;
    if (this.mode === 'shared' && this._sharedBuf) {
      const dur = this._sharedBuf.duration || 0;
      if (this._sharedOffset >= dur - 0.12) this._sharedOffset = 0;
      this._startSharedSrc(0.16);
    } else {
      this._loopStart = this.ctx.currentTime + 0.12; this._idx = 0;
    }
    this.musicBus.gain.setTargetAtTime(this.musicOn ? this.musicVol * 0.62 : 0, this.ctx.currentTime, 0.15);
    this._emit();
  }
  pause() {
    this.playing = false;
    if (this.ready) {
      if (this.mode === 'shared' && this._sharedSrc) {
        const dur = this._sharedBuf ? this._sharedBuf.duration || 0 : 0;
        this._sharedOffset = Math.min(dur, Math.max(0, this.ctx.currentTime - this._sharedStartAt));
        this._stopSharedSrc(0.12);
      }
      this.musicBus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    }
    this._emit();
  }
  toggle() { this.playing ? this.pause() : this.play(); }
  selectTrack(i, autoplay = true) {
    if (this.mode === 'shared') this._leaveShared();
    this.trackIndex = ((i % TRACKS.length) + TRACKS.length) % TRACKS.length;
    if (this.ready) {
      this._loopStart = this.ctx.currentTime + 0.12; this._idx = 0;
      if (autoplay && !this.playing) this.play();
      if (autoplay) { this.musicBus.gain.setTargetAtTime(this.musicOn ? this.musicVol * 0.62 : 0, this.ctx.currentTime, 0.15); }
    } else if (autoplay) { this.playing = true; }
    this._emit();
  }
  next() {
    if (this.mode === 'shared') { if (this.onSharedStep) this.onSharedStep(1); return; }
    this.selectTrack(this.trackIndex + 1);
  }
  prev() {
    if (this.mode === 'shared') { if (this.onSharedStep) this.onSharedStep(-1); return; }
    this.selectTrack(this.trackIndex - 1);
  }

  // ------------------------------------------------------------
  // Shared music box clips (decoded AudioBuffer through musicBus)
  // ------------------------------------------------------------
  /** Start (or switch to) a shared clip; it inherits music volume & the music toggle. */
  playShared(meta, buffer) {
    if (!this.ready || !buffer) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this._stopSharedSrc(0.12);
    this.mode = 'shared';
    this.sharedTrack = { id: meta.id, title: meta.title, by: meta.by, dur: meta.dur };
    this._sharedBuf = buffer;
    this._sharedOffset = 0;
    this.playing = true;
    this._startSharedSrc(0.28);
    this.musicBus.gain.setTargetAtTime(this.musicOn ? this.musicVol * 0.62 : 0, this.ctx.currentTime, 0.14);
    this._emit();
  }

  /** Stop whatever shared clip is playing and go back to the synthesized soundtrack. */
  stopShared(resumeSynth = true) {
    if (this.mode !== 'shared') return;
    this._leaveShared();
    if (this.ready) {
      if (resumeSynth && this.playing) {
        this._loopStart = this.ctx.currentTime + 0.12; this._idx = 0;
        this.musicBus.gain.setTargetAtTime(this.musicOn ? this.musicVol * 0.62 : 0, this.ctx.currentTime, 0.15);
      } else {
        this.musicBus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
      }
    }
    this._emit();
  }

  _leaveShared() {
    this._stopSharedSrc(0.14);
    this.mode = 'synth';
    this.sharedTrack = null;
    this._sharedBuf = null;
    this._sharedOffset = 0;
  }

  _startSharedSrc(fade = 0.2) {
    const ctx = this.ctx;
    const buf = this._sharedBuf;
    if (!buf) return;
    const dur = buf.duration || 0;
    const off = Math.max(0, Math.min(this._sharedOffset, Math.max(0, dur - 0.06)));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(1, t + fade);
    src.connect(g).connect(this.musicBus);
    this._sharedSrc = src;
    this._sharedGain = g;
    this._sharedStartAt = t - off;
    this._sharedOffset = off;
    src.onended = () => {
      // only a natural end still has this source registered; intentional stops detach it first
      if (this._sharedSrc !== src) return;
      this._sharedSrc = null;
      this._sharedGain = null;
      this._sharedOffset = 0;
      if (this.mode === 'shared' && this.playing && this.onSharedEnded) {
        try { this.onSharedEnded(this.sharedTrack); } catch (e) { /* noop */ }
      }
    };
    src.start(t, off);
  }

  _stopSharedSrc(fade = 0.14) {
    const src = this._sharedSrc;
    const g = this._sharedGain;
    this._sharedSrc = null;
    this._sharedGain = null;
    if (!src) return;
    try {
      const t = this.ctx.currentTime;
      if (g) {
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
        g.gain.linearRampToValueAtTime(0.0001, t + fade);
        src.stop(t + fade + 0.03);
      } else {
        src.stop();
      }
    } catch (e) { /* already stopped */ }
  }

  _emit() {
    if (this.onStateChange) this.onStateChange(this.nowPlaying);
  }

  /** Called every frame from main with weather state */
  setWeather(windLevel, blizzard) {
    this._windLevel = windLevel;
    this._blizzard = blizzard;
  }
  setFire(level) { this._fireLevel = level; }

  // ============================================================
  // Sound effects
  // ============================================================
  sfx(name, opt = {}) {
    if (!this.ready || !this.sfxOn || this.ctx.state !== 'running') return;
    const ctx = this.ctx, t = ctx.currentTime + 0.01;
    const bus = this.sfxBus;
    switch (name) {
      case 'ui': {
        this._voice(bus, { freq: 1180, t, dur: 0.02, type: 'sine', gain: 0.05, attack: 0.004, release: 0.16 });
        this._voice(bus, { freq: 1760, t: t + 0.03, dur: 0.02, type: 'sine', gain: 0.03, attack: 0.004, release: 0.2 });
        break;
      }
      case 'panel': {
        this._musicBox(784, t, 0.2, 0.45, bus);
        this._musicBox(1175, t + 0.06, 0.2, 0.32, bus);
        break;
      }
      case 'ornament': {
        const f = 620 + Math.random() * 240;
        this._voice(bus, { freq: f, t, dur: 0.02, type: 'sine', gain: 0.1, attack: 0.004, release: 0.12 });
        this._voice(bus, { freq: f * 1.5, t: t + 0.07, dur: 0.04, type: 'sine', gain: 0.09, attack: 0.004, release: 0.3 });
        this._musicBox(f * 2, t + 0.07, 0.4, 0.5, bus);
        this._shimmer(t + 0.05, 0.55, 0.035);
        break;
      }
      case 'ignite': {
        const seq = ['C5', 'E5', 'G5', 'C6', 'E6', 'G6', 'C7'];
        seq.forEach((n, i) => this._musicBox(mtof(n2m(n)), t + i * 0.11, 1.2, 0.95 - i * 0.05, bus, (i - 3) * 0.15));
        this._pad([48, 55, 60, 64, 67], t + 0.1, 3.2, 0.05);
        this._shimmer(t + 0.2, 3.2, 0.05);
        this._bass(36, t, 3.6, 1.4);
        break;
      }
      case 'gift': {
        // ribbon slides off → sparkle arpeggio → warm chord
        this._shimmer(t, 0.42, 0.06, 900, 4200);
        ['G5', 'C6', 'E6', 'G6', 'C7'].forEach((n, i) => this._bell(mtof(n2m(n)), t + 0.32 + i * 0.075, 0.95, bus, (i - 2) * 0.2));
        this._pad([55, 60, 64, 67, 72], t + 0.55, 1.9, 0.045);
        this._musicBox(mtof(n2m('C6')), t + 0.7, 1.0, 0.6, bus);
        break;
      }
      case 'stocking': {
        this._voice(bus, { freq: 300, t, dur: 0.02, type: 'sine', gain: 0.12, attack: 0.003, release: 0.12 });
        this._bell(mtof(n2m('E6')), t + 0.1, 0.8, bus, -0.2);
        this._bell(mtof(n2m('A6')), t + 0.2, 0.7, bus, 0.2);
        this._shimmer(t + 0.1, 0.4, 0.04);
        break;
      }
      case 'sleigh': {
        for (let i = 0; i < 14; i++) this._sleighTo(bus, t + i * 0.085 + (i % 2) * 0.02, 0.7 + (i % 3) * 0.25);
        break;
      }
      case 'chime': {
        this._bell(mtof(n2m('A5')), t, 0.7, bus, -0.15);
        this._bell(mtof(n2m('E6')), t + 0.16, 0.6, bus, 0.15);
        break;
      }
      case 'hint': {
        ['A5', 'C6', 'E6'].forEach((n, i) => this._musicBox(mtof(n2m(n)), t + i * 0.09, 0.7, 0.7, bus, (i - 1) * 0.3));
        break;
      }
      case 'toggleFire': {
        if (opt.on) this._shimmer(t, 0.6, 0.05, 300, 1400);
        else { const src = ctx.createBufferSource(); src.buffer = this._pinkBuf; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(140, t + 0.5); const g = ctx.createGain(); g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6); src.connect(lp).connect(g).connect(this.ambBus); src.start(t); src.stop(t + 0.7); }
        break;
      }
      case 'complete': {
        ['C5', 'E5', 'G5', 'C6', 'E6', 'G6', 'C7', 'E7'].forEach((n, i) => this._bell(mtof(n2m(n)), t + i * 0.09, 0.9, bus, Math.sin(i * 1.7) * 0.4));
        this._pad([48, 55, 60, 64, 67, 72], t + 0.2, 3.4, 0.055);
        this._shimmer(t + 0.1, 3.4, 0.06);
        for (let i = 0; i < 10; i++) this._sleighTo(bus, t + 0.6 + i * 0.1, 0.5);
        break;
      }
    }
  }

  _sleighTo(bus, t, vel = 1) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this._whiteBuf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 4800 + Math.random() * 1800; bp.Q.value = 2.4;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.14 * vel, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    src.connect(bp).connect(hp).connect(g).connect(bus);
    src.start(t, Math.random() * 2); src.stop(t + 0.18);
  }

  _shimmer(t, dur = 0.6, gain = 0.05, f0 = 2200, f1 = 7000) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this._whiteBuf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(f0, t);
    bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(this.sfxBus);
    src.start(t, Math.random() * 2); src.stop(t + dur + 0.05);
  }
}