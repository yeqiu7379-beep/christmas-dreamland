// ============================================================
// Procedural canvas textures — the whole town is generated at
// runtime, no external image assets are required.
// ============================================================
import * as THREE from 'three';
import { mulberry32 } from './Utils.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function toTexture(canvas, { repeat = [1, 1], srgb = true, aniso = 4 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = aniso;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function grain(ctx, w, h, rnd, amount = 14, count = 2600) {
  for (let i = 0; i < count; i++) {
    const x = rnd() * w, y = rnd() * h;
    const v = rnd() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${(rnd() * amount) / 255})`;
    ctx.fillRect(x, y, 1 + rnd() * 2, 1 + rnd() * 2);
  }
}

// ------------------------------------------------------------
// Wood planks
// ------------------------------------------------------------
export function woodTexture({ base = '#5e3d22', dark = '#33200f', light = '#7a5330', planks = 6, vertical = false, seed = 7, size = 256 } = {}) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  ctx.fillStyle = base; ctx.fillRect(0, 0, size, size);
  ctx.save();
  if (vertical) { ctx.translate(size, 0); ctx.rotate(Math.PI / 2); }
  const pw = size / planks;
  for (let i = 0; i < planks; i++) {
    const shade = (rnd() - 0.5) * 22;
    ctx.fillStyle = `rgba(${shade > 0 ? 255 : 0},${shade > 0 ? 220 : 0},${shade > 0 ? 170 : 0},${Math.abs(shade) / 160})`;
    ctx.fillRect(0, i * pw, size, pw);
    // grain streaks
    for (let g = 0; g < 26; g++) {
      const y = i * pw + rnd() * pw;
      const x = rnd() * size, len = 30 + rnd() * 130;
      ctx.strokeStyle = rnd() > 0.5 ? dark : light;
      ctx.globalAlpha = 0.1 + rnd() * 0.16;
      ctx.lineWidth = 0.6 + rnd() * 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + len * 0.3, y + (rnd() - 0.5) * 4, x + len * 0.6, y + (rnd() - 0.5) * 4, x + len, y + (rnd() - 0.5) * 3);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // gap between planks
    ctx.fillStyle = 'rgba(8,5,2,0.65)';
    ctx.fillRect(0, i * pw, size, 2);
    ctx.fillStyle = 'rgba(255,235,200,0.07)';
    ctx.fillRect(0, i * pw + 2, size, 1);
  }
  ctx.restore();
  grain(ctx, size, size, rnd, 16, 1200);
  return toTexture(c);
}

// ------------------------------------------------------------
// Plaster wall
// ------------------------------------------------------------
export function plasterTexture(base = '#d6c7ab', seed = 3, size = 256) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  ctx.fillStyle = base; ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) {
    const x = rnd() * size, y = rnd() * size, r = 20 + rnd() * 60;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = rnd() > 0.5;
    g.addColorStop(0, dark ? 'rgba(90,70,45,0.07)' : 'rgba(255,250,235,0.08)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  grain(ctx, size, size, rnd, 18, 1600);
  return toTexture(c);
}

// ------------------------------------------------------------
// Snow bump (grayscale noise)
// ------------------------------------------------------------
export function snowBumpTexture(size = 256, seed = 11) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d'), img = ctx.createImageData(size, size), rnd = mulberry32(seed);
  for (let i = 0; i < size * size; i++) {
    const v = 110 + rnd() * 40;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  // soft drifts
  for (let i = 0; i < 70; i++) {
    const x = rnd() * size, y = rnd() * size, r = 10 + rnd() * 40;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const t = toTexture(c, { srgb: false });
  return t;
}

// ------------------------------------------------------------
// Snowy path (runs along V / vertical axis)
// ------------------------------------------------------------
export function pathTexture(seed = 21, size = 512) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  const g = ctx.createLinearGradient(0, 0, size, 0);
  g.addColorStop(0, '#93a9cc'); g.addColorStop(0.16, '#b9cbe8'); g.addColorStop(0.5, '#c9d8f1');
  g.addColorStop(0.84, '#b9cbe8'); g.addColorStop(1, '#93a9cc');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  // trampled icy sheen
  for (let i = 0; i < 160; i++) {
    const x = size * 0.15 + rnd() * size * 0.7, y = rnd() * size, r = 8 + rnd() * 36;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, rnd() > 0.45 ? 'rgba(160,200,245,0.28)' : 'rgba(240,248,255,0.3)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // two sleigh tracks
  for (const tx of [0.32, 0.68]) {
    for (let y = 0; y < size; y += 2) {
      ctx.fillStyle = `rgba(70,98,150,${0.1 + rnd() * 0.08})`;
      const w = 12 + Math.sin(y * 0.03) * 2;
      ctx.fillRect(size * tx - w / 2 + (rnd() - 0.5) * 2, y, w, 2.5);
    }
  }
  // side snow banks
  for (let y = 0; y < size; y += 6) {
    for (const sx of [0.04, 0.96]) {
      ctx.fillStyle = `rgba(238,246,255,${0.25 + rnd() * 0.25})`;
      ctx.beginPath(); ctx.ellipse(size * sx, y, 26 + rnd() * 10, 10, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  grain(ctx, size, size, rnd, 26, 3000);
  return toTexture(c);
}

// ------------------------------------------------------------
// Plaza — circular cobble & snow with a star inlay
// ------------------------------------------------------------
export function plazaTexture(size = 1024, seed = 31) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  const cx = size / 2, cy = size / 2, R = size / 2;
  ctx.fillStyle = '#b7c6df'; ctx.fillRect(0, 0, size, size);
  // cobble rings
  const rings = 26;
  for (let r = rings; r >= 1; r--) {
    const rr = (r / rings) * R;
    const count = Math.max(8, Math.round((rr / R) * 110));
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + r * 0.37;
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      const tone = 150 + rnd() * 55;
      const snowMix = rnd();
      const col = snowMix > 0.42
        ? `rgb(${tone + 55},${tone + 68},${tone + 86})`
        : `rgb(${82 + rnd() * 30},${92 + rnd() * 30},${112 + rnd() * 30})`;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(x, y, (R / rings) * (0.56 + rnd() * 0.16), (R / rings) * (0.42 + rnd() * 0.12), a, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // soft snow dusting
  for (let i = 0; i < 260; i++) {
    const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * R;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr, r = 10 + rnd() * 46;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(235,244,255,0.35)'); g.addColorStop(1, 'rgba(235,244,255,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // golden inlay ring + star
  ctx.strokeStyle = 'rgba(214,170,92,0.55)'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.62, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.66, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.9, 0, Math.PI * 2); ctx.lineWidth = 5; ctx.stroke();
  // 8-point compass star inlay
  const starR = R * 0.42;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const len = i % 2 === 0 ? starR : starR * 0.62;
    const w = i % 2 === 0 ? 0.12 : 0.08;
    ctx.fillStyle = 'rgba(222,182,104,0.5)';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    ctx.lineTo(cx + Math.cos(a + w + 1.2) * len * 0.22, cy + Math.sin(a + w + 1.2) * len * 0.22);
    ctx.lineTo(cx + Math.cos(a - w - 1.2) * len * 0.22, cy + Math.sin(a - w - 1.2) * len * 0.22);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(238,196,112,0.65)';
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.07, 0, Math.PI * 2); ctx.fill();
  grain(ctx, size, size, rnd, 22, 4000);
  return toTexture(c, { repeat: [1, 1] });
}

// ------------------------------------------------------------
// Lake ice
// ------------------------------------------------------------
export function iceTextures(seed = 41, size = 512) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  const g = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size * 0.62);
  g.addColorStop(0, '#1d4a86'); g.addColorStop(0.55, '#163a6e'); g.addColorStop(1, '#122c56');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  // frozen clouds under the ice
  for (let i = 0; i < 46; i++) {
    const x = rnd() * size, y = rnd() * size, r = 24 + rnd() * 90;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, rnd() > 0.5 ? 'rgba(120,175,240,0.16)' : 'rgba(200,225,255,0.12)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // frost patches
  for (let i = 0; i < 36; i++) {
    const x = rnd() * size, y = rnd() * size, r = 14 + rnd() * 46;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, 'rgba(225,240,255,0.34)'); rg.addColorStop(1, 'rgba(225,240,255,0)');
    ctx.fillStyle = rg; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // cracks
  const crack = (x, y, a, len, depth, w) => {
    let px = x, py = y, ang = a;
    ctx.strokeStyle = `rgba(215,235,255,${0.25 + rnd() * 0.3})`;
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(px, py);
    const steps = 6 + Math.floor(rnd() * 6);
    for (let i = 0; i < steps; i++) {
      ang += (rnd() - 0.5) * 0.9;
      px += Math.cos(ang) * (len / steps); py += Math.sin(ang) * (len / steps);
      ctx.lineTo(px, py);
      if (depth > 0 && rnd() > 0.62) crack(px, py, ang + (rnd() > 0.5 ? 1 : -1) * (0.5 + rnd() * 0.6), len * 0.55, depth - 1, w * 0.7);
    }
    ctx.stroke();
  };
  for (let i = 0; i < 16; i++) crack(rnd() * size, rnd() * size, rnd() * Math.PI * 2, 60 + rnd() * 120, 2, 1.6);
  // sparkle dots
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = `rgba(230,242,255,${rnd() * 0.5})`;
    ctx.fillRect(rnd() * size, rnd() * size, 1.4, 1.4);
  }
  return toTexture(c);
}

/** Frost ring composited on a plane larger than the lake */
export function lakeShoreTexture(rx, rz, seed = 43, size = 512) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2, cy = size / 2;
  const scale = 1.32;
  const erx = size / 2 / scale, ery = erx * (rz / rx);
  for (let i = 0; i < 900; i++) {
    const a = rnd() * Math.PI * 2;
    const off = (rnd() - 0.45) * 0.26;
    const x = cx + Math.cos(a) * erx * (1 + off);
    const y = cy + Math.sin(a) * ery * (1 + off);
    const r = 6 + rnd() * 20;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(232,242,255,${0.22 + rnd() * 0.3})`);
    g.addColorStop(1, 'rgba(232,242,255,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return toTexture(c);
}

// ------------------------------------------------------------
// Sprite / glow helpers
// ------------------------------------------------------------
export function softDotTexture(size = 128, inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.35)') {
  const c = makeCanvas(size, size), ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner); g.addColorStop(0.28, mid); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  return toTexture(c);
}

export function cloudTexture(size = 256, seed = 51) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  for (let i = 0; i < 26; i++) {
    const x = size / 2 + (rnd() - 0.5) * size * 0.42;
    const y = size / 2 + (rnd() - 0.5) * size * 0.42;
    const r = size * (0.1 + rnd() * 0.17);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return toTexture(c);
}

export function stripeTexture(c1 = '#a7262f', c2 = '#f3e9d2', seed = 61, size = 128) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d');
  ctx.fillStyle = c2; ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = c1; ctx.lineWidth = size * 0.26;
  for (let i = -size * 2; i < size * 2; i += size * 0.52) {
    ctx.beginPath(); ctx.moveTo(i, size * 1.6); ctx.lineTo(i + size * 1.6, 0); ctx.stroke();
  }
  grain(ctx, size, size, mulberry32(seed), 18, 400);
  return toTexture(c);
}

// ------------------------------------------------------------
// Wooden sign board with gilded serif text
// ------------------------------------------------------------
export function signTexture(title, sub = '', { w = 512, h = 160, bg = '#231710', fg = '#f6d690', seed = 71 } = {}) {
  const c = makeCanvas(w, h), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 30; i++) {
    ctx.strokeStyle = `rgba(${rnd() > 0.5 ? '90,60,35' : '10,6,4'},${0.15 + rnd() * 0.2})`;
    ctx.lineWidth = 1 + rnd() * 2;
    const y = rnd() * h;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(w * 0.3, y + 6, w * 0.6, y - 6, w, y + 2); ctx.stroke();
  }
  // border
  ctx.strokeStyle = 'rgba(240,200,120,0.75)'; ctx.lineWidth = 4; ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.strokeStyle = 'rgba(240,200,120,0.35)'; ctx.lineWidth = 1.5; ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = fg;
  ctx.shadowColor = 'rgba(255,190,90,0.6)'; ctx.shadowBlur = 14;
  ctx.font = `600 ${sub ? Math.round(h * 0.36) : Math.round(h * 0.42)}px "Cormorant Garamond","Noto Serif SC",Georgia,serif`;
  ctx.fillText(title, w / 2, sub ? h * 0.42 : h * 0.52);
  if (sub) {
    ctx.shadowBlur = 6;
    ctx.fillStyle = 'rgba(250,228,180,0.82)';
    ctx.font = `500 ${Math.round(h * 0.17)}px "Cormorant Garamond","Noto Serif SC",Georgia,serif`;
    ctx.fillText(sub, w / 2, h * 0.74);
  }
  return toTexture(c);
}

// ------------------------------------------------------------
// Interior: ornate rug
// ------------------------------------------------------------
export function rugTexture(size = 512, seed = 81) {
  const c = makeCanvas(size, size * 0.6), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  const W = size, H = Math.round(size * 0.6);
  ctx.fillStyle = '#571d22'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#d7aa5c'; ctx.lineWidth = 10; ctx.strokeRect(14, 14, W - 28, H - 28);
  ctx.strokeStyle = 'rgba(215,170,92,0.45)'; ctx.lineWidth = 3; ctx.strokeRect(30, 30, W - 60, H - 60);
  ctx.fillStyle = '#1c3a34'; ctx.fillRect(42, 42, W - 84, H - 84);
  // diamond lattice
  ctx.strokeStyle = 'rgba(215,170,92,0.55)'; ctx.lineWidth = 2.5;
  const step = 54;
  for (let x = -H; x < W + H; x += step) {
    ctx.beginPath(); ctx.moveTo(x, 42); ctx.lineTo(x + (H - 84) * 0.9, H - 42); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, 42); ctx.lineTo(x - (H - 84) * 0.9, H - 42); ctx.stroke();
  }
  ctx.save();
  ctx.beginPath(); ctx.rect(44, 44, W - 88, H - 88); ctx.clip();
  for (let i = 0; i < 16; i++) {
    const x = 60 + rnd() * (W - 120), y = 60 + rnd() * (H - 120);
    ctx.fillStyle = 'rgba(215,170,92,0.75)';
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, r = k % 2 === 0 ? 13 : 5;
      ctx[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // center medallion
  ctx.fillStyle = 'rgba(87,29,34,0.9)';
  ctx.beginPath(); ctx.ellipse(W / 2, H / 2, 92, 62, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#d7aa5c'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.ellipse(W / 2, H / 2, 92, 62, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(W / 2, H / 2, 64, 42, 0, 0, Math.PI * 2); ctx.stroke();
  grain(ctx, W, H, rnd, 30, 2400);
  return toTexture(c);
}

// ------------------------------------------------------------
// Interior: window pane showing a snowy midnight outside
// ------------------------------------------------------------
export function windowNightTexture(w = 256, h = 256, seed = 91) {
  const c = makeCanvas(w, h), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#16306a'); g.addColorStop(0.55, '#254a8e'); g.addColorStop(1, '#4a6fae');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // moon glow
  const mg = ctx.createRadialGradient(w * 0.72, h * 0.26, 0, w * 0.72, h * 0.26, w * 0.34);
  mg.addColorStop(0, 'rgba(235,242,255,0.95)'); mg.addColorStop(0.18, 'rgba(200,220,255,0.6)'); mg.addColorStop(1, 'rgba(160,190,255,0)');
  ctx.fillStyle = mg; ctx.fillRect(0, 0, w, h);
  // trees silhouette
  ctx.fillStyle = '#0c1830';
  for (let i = 0; i < 9; i++) {
    const x = (i / 8) * w + (rnd() - 0.5) * 14, bh = 40 + rnd() * 46, bw = 22 + rnd() * 14;
    ctx.beginPath(); ctx.moveTo(x, h - 6); ctx.lineTo(x - bw, h); ctx.lineTo(x + bw, h); ctx.closePath(); ctx.fill();
    for (let k = 0; k < 3; k++) {
      const yy = h - bh * (0.3 + k * 0.24), ww = bw * (1.15 - k * 0.25);
      ctx.beginPath(); ctx.moveTo(x, yy - 26); ctx.lineTo(x - ww, yy + 4); ctx.lineTo(x + ww, yy + 4); ctx.closePath(); ctx.fill();
    }
  }
  // snow dots
  for (let i = 0; i < 150; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.35 + rnd() * 0.6})`;
    ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h, 0.8 + rnd() * 2.2, 0, Math.PI * 2); ctx.fill();
  }
  // frost in corners
  for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) {
    const fg = ctx.createRadialGradient(x, y, 0, x, y, w * 0.3);
    fg.addColorStop(0, 'rgba(230,242,255,0.4)'); fg.addColorStop(1, 'rgba(230,242,255,0)');
    ctx.fillStyle = fg; ctx.fillRect(0, 0, w, h);
  }
  return toTexture(c);
}

/** Build the texture registry once */
export function createTextures() {
  return {
    woodDark: woodTexture({ base: '#4b2f1b', dark: '#28170b', light: '#6b4828', planks: 5, seed: 5 }),
    woodMid: woodTexture({ base: '#6b4526', dark: '#3a2413', light: '#8b6038', planks: 6, seed: 6 }),
    woodLight: woodTexture({ base: '#9a6b3f', dark: '#6a4526', light: '#b98a56', planks: 7, seed: 9 }),
    woodFloor: woodTexture({ base: '#6a4527', dark: '#3c2614', light: '#8a5e37', planks: 10, seed: 15 }),
    woodWall: woodTexture({ base: '#7a5330', dark: '#452b16', light: '#9a6c42', planks: 7, seed: 16 }),
    woodCeil: woodTexture({ base: '#5a3a20', dark: '#2e1c0e', light: '#7c5532', planks: 8, seed: 17 }),
    plasterA: plasterTexture('#d9cbb0', 3),
    plasterB: plasterTexture('#c8b294', 4),
    plasterC: plasterTexture('#b6c0d1', 5),
    brick: plasterTexture('#7d4538', 8),
    stone: plasterTexture('#6c7180', 12),
    snowBump: snowBumpTexture(256, 11),
    path: pathTexture(21),
    plaza: plazaTexture(1024, 31),
    ice: iceTextures(41),
    shore: lakeShoreTexture(16, 10, 43),
    dot: softDotTexture(128),
    glow: softDotTexture(128, 'rgba(255,255,255,1)', 'rgba(255,255,255,0.45)'),
    cloud: cloudTexture(256, 51),
    stripe: stripeTexture('#8e1f2a', '#efe3cc', 61),
    rug: rugTexture(512, 81),
    windowNight: windowNightTexture(256, 256, 91),
  };
}