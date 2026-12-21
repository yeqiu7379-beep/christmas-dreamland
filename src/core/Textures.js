// ============================================================
// Procedural canvas textures — the whole town is generated at
// runtime, no external image assets are required.
// ============================================================
import * as THREE from 'three';
import { mulberry32 } from './Utils.js?v=mxxgmrqc';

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

/** Rounded-rect path helper (avoids relying on ctx.roundRect for older mobile browsers) */
function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad); ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad); ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

// ------------------------------------------------------------
// Wood planks — weathered boards with grain, knots & butt joints
// ------------------------------------------------------------
export function woodTexture({ base = '#5e3d22', dark = '#33200f', light = '#7a5330', planks = 6, vertical = false, seed = 7, size = 512 } = {}) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  ctx.fillStyle = base; ctx.fillRect(0, 0, size, size);
  ctx.save();
  if (vertical) { ctx.translate(size, 0); ctx.rotate(Math.PI / 2); }
  const pw = size / planks;
  for (let i = 0; i < planks; i++) {
    const y0 = i * pw;
    // per-plank tone variation
    const shade = (rnd() - 0.5) * 0.36;
    ctx.fillStyle = shade > 0 ? `rgba(255,214,150,${shade})` : `rgba(8,4,0,${-shade})`;
    ctx.fillRect(0, y0, size, pw);
    // long soft grain bands
    for (let g = 0; g < 20; g++) {
      const gy = y0 + rnd() * pw;
      const gh = 1 + rnd() * pw * 0.09;
      ctx.fillStyle = rnd() > 0.5 ? dark : light;
      ctx.globalAlpha = 0.05 + rnd() * 0.1;
      ctx.fillRect(0, gy, size, gh);
    }
    // fine fibres
    for (let g = 0; g < 52; g++) {
      const gy = y0 + rnd() * pw;
      const x = rnd() * size, len = 40 + rnd() * 210;
      ctx.strokeStyle = rnd() > 0.45 ? dark : light;
      ctx.globalAlpha = 0.08 + rnd() * 0.17;
      ctx.lineWidth = 0.5 + rnd() * 1.15;
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.bezierCurveTo(x + len * 0.33, gy + (rnd() - 0.5) * pw * 0.12, x + len * 0.66, gy + (rnd() - 0.5) * pw * 0.12, x + len, gy + (rnd() - 0.5) * pw * 0.08);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // knots with concentric rings
    const nk = rnd() > 0.45 ? 1 + Math.floor(rnd() * 2) : 0;
    for (let k = 0; k < nk; k++) {
      const kx = rnd() * size, ky = y0 + pw * (0.25 + rnd() * 0.5), kr = pw * (0.07 + rnd() * 0.07);
      for (let r = 3; r >= 0; r--) {
        ctx.strokeStyle = r === 0 ? 'rgba(12,6,2,0.78)' : dark;
        ctx.globalAlpha = r === 0 ? 0.8 : 0.26;
        ctx.lineWidth = r === 0 ? 1.7 : 1.1;
        ctx.beginPath();
        ctx.ellipse(kx, ky, kr * (1 + r * 0.42), kr * (0.62 + r * 0.28), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.55; ctx.fillStyle = dark;
      ctx.beginPath(); ctx.ellipse(kx, ky, kr * 0.7, kr * 0.45, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    // butt joints (short seams where two boards meet)
    const joints = 1 + Math.floor(rnd() * 2);
    for (let j = 0; j < joints; j++) {
      const jx = rnd() * size;
      ctx.fillStyle = 'rgba(6,3,1,0.72)'; ctx.fillRect(jx, y0, 2, pw);
      ctx.fillStyle = 'rgba(255,230,190,0.09)'; ctx.fillRect(jx + 2, y0, 1.5, pw);
    }
    // plank gap: deep shadow + bevel light on the lower lip
    ctx.fillStyle = 'rgba(5,3,1,0.82)'; ctx.fillRect(0, y0, size, 2.6);
    ctx.fillStyle = 'rgba(255,225,180,0.11)'; ctx.fillRect(0, y0 + 2.6, size, 1.6);
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(0, y0 + pw - 2.8, size, 2.8);
  }
  ctx.restore();
  grain(ctx, size, size, rnd, 18, 2600);
  return toTexture(c);
}

// ------------------------------------------------------------
// Plaster wall — lime-washed stucco with trowel sweeps & hairlines
// ------------------------------------------------------------
export function plasterTexture(base = '#d6c7ab', seed = 3, size = 512) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  ctx.fillStyle = base; ctx.fillRect(0, 0, size, size);
  // broad damp / sun-bleached blotches
  for (let i = 0; i < 120; i++) {
    const x = rnd() * size, y = rnd() * size, r = 24 + rnd() * 76;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = rnd() > 0.5;
    g.addColorStop(0, dark ? 'rgba(88,68,44,0.075)' : 'rgba(255,250,235,0.085)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // trowel sweeps (kept subtle so walls read as lime plaster, not brush strokes)
  for (let i = 0; i < 85; i++) {
    const x = rnd() * size, y = rnd() * size;
    const r = 40 + rnd() * 120, a0 = rnd() * Math.PI * 2, span = 0.35 + rnd() * 0.6;
    ctx.strokeStyle = rnd() > 0.5 ? 'rgba(255,252,240,0.055)' : 'rgba(96,78,54,0.045)';
    ctx.lineWidth = 5 + rnd() * 12;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, y, r, a0, a0 + span); ctx.stroke();
  }
  ctx.lineCap = 'butt';
  // hairline cracks
  for (let i = 0; i < 9; i++) {
    let px = rnd() * size, py = rnd() * size, a = rnd() * Math.PI * 2;
    ctx.strokeStyle = 'rgba(70,58,44,0.2)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(px, py);
    for (let k = 0; k < 8; k++) { a += (rnd() - 0.5) * 1.1; px += Math.cos(a) * (8 + rnd() * 16); py += Math.sin(a) * (8 + rnd() * 16); ctx.lineTo(px, py); }
    ctx.stroke();
  }
  grain(ctx, size, size, rnd, 18, 3000);
  return toTexture(c);
}

// ------------------------------------------------------------
// Snow bump — seamless fbm drifts + wind ripples (grayscale)
// ------------------------------------------------------------
export function snowBumpTexture(size = 512, seed = 11) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d'), img = ctx.createImageData(size, size), rnd = mulberry32(seed);
  const weights = [0.46, 0.27, 0.17, 0.1];
  const octs = [5, 11, 27, 64].map((n, i) => {
    const a = new Float32Array(n * n);
    for (let k = 0; k < n * n; k++) a[k] = rnd();
    return { n, w: weights[i], a };
  });
  const sm = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let h = 0;
      for (let o = 0; o < octs.length; o++) {
        const L = octs[o];
        const px = u * L.n, py = v * L.n;
        const ix = Math.floor(px), iy = Math.floor(py);
        const x0 = ix % L.n, y0 = iy % L.n;
        const x1 = (x0 + 1) % L.n, y1 = (y0 + 1) % L.n;
        const fx = sm(px - ix), fy = sm(py - iy);
        const v00 = L.a[y0 * L.n + x0], v10 = L.a[y0 * L.n + x1];
        const v01 = L.a[y1 * L.n + x0], v11 = L.a[y1 * L.n + x1];
        const top = v00 + (v10 - v00) * fx, bot = v01 + (v11 - v01) * fx;
        h += (top + (bot - top) * fy) * L.w;
      }
      // sinuous wind ripples (tileable)
      h += Math.sin((v * 6 + Math.sin(u * Math.PI * 4) * 0.22) * Math.PI * 2) * 0.035;
      const val = Math.max(0, Math.min(255, (0.36 + h * 0.62) * 255));
      const idx = (y * size + x) * 4;
      img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = val;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // soft drifts & dimples
  for (let i = 0; i < 90; i++) {
    const x = rnd() * size, y = rnd() * size, r = 12 + rnd() * 54;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const up = rnd() > 0.45;
    g.addColorStop(0, up ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.16)');
    g.addColorStop(1, up ? 'rgba(255,255,255,0)' : 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return toTexture(c, { srgb: false, aniso: 4 });
}

// ------------------------------------------------------------
// Roof shingles — grayscale weathered tiles (tinted by material color)
// ------------------------------------------------------------
export function shingleTexture(size = 512, seed = 67) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  ctx.fillStyle = '#303030'; ctx.fillRect(0, 0, size, size);
  const rows = 9, rh = size / rows, cols = 7, tw = size / cols;
  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;
    const off = (r % 2) * tw * 0.5;
    for (let k = -1; k <= cols; k++) {
      const x0 = k * tw + off;
      const tone = 132 + rnd() * 74;          // 132..206
      const cool = rnd() * 10;
      ctx.fillStyle = `rgb(${(tone - cool * 0.4) | 0},${(tone - cool * 0.1) | 0},${(tone + cool) | 0})`;
      const w = tw - 2.5, h = rh - 1.5;
      // tile with rounded lower corners
      ctx.beginPath();
      ctx.moveTo(x0 + 1.2, y0);
      ctx.lineTo(x0 + w, y0);
      ctx.lineTo(x0 + w, y0 + h - 7);
      ctx.quadraticCurveTo(x0 + w, y0 + h, x0 + w - 7, y0 + h);
      ctx.lineTo(x0 + 8, y0 + h);
      ctx.quadraticCurveTo(x0 + 1.2, y0 + h, x0 + 1.2, y0 + h - 7);
      ctx.closePath();
      ctx.fill();
      // weather streak
      if (rnd() > 0.55) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.11)';
        ctx.fillRect(x0 + 4 + rnd() * Math.max(1, w - 14), y0 + 2, 2 + rnd() * 5, Math.max(2, h - 4));
      }
      // chipped nick on the edge
      if (rnd() > 0.8) {
        ctx.fillStyle = 'rgba(18,18,18,0.5)';
        ctx.beginPath(); ctx.arc(x0 + 10 + rnd() * Math.max(1, w - 20), y0 + h - 3, 2 + rnd() * 2.6, 0, Math.PI * 2); ctx.fill();
      }
      // bottom lip shadow + side seam
      ctx.fillStyle = 'rgba(0,0,0,0.46)'; ctx.fillRect(x0 + 3, y0 + h, w - 3, 2.4);
      ctx.fillStyle = 'rgba(0,0,0,0.34)'; ctx.fillRect(x0 + 1, y0, 1.6, Math.max(2, h - 4));
    }
    // overlap shadow cast by the row above onto this row's top
    if (r > 0) {
      const grd = ctx.createLinearGradient(0, y0 - 1, 0, y0 + 13);
      grd.addColorStop(0, 'rgba(0,0,0,0.56)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grd; ctx.fillRect(0, y0 - 1, size, 14);
    }
  }
  // matching shadow at the top edge so the texture tiles vertically
  {
    const grd = ctx.createLinearGradient(0, 0, 0, 13);
    grd.addColorStop(0, 'rgba(0,0,0,0.56)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, size, 13);
  }
  // frost / snow dusting caught on tiles
  for (let i = 0; i < 46; i++) {
    const x = rnd() * size, y = rnd() * size, r = 8 + rnd() * 34;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(235,244,255,${0.1 + rnd() * 0.16})`); g.addColorStop(1, 'rgba(235,244,255,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // frost lines along some tile courses
  for (let r = 0; r < rows; r++) {
    if (rnd() > 0.6) {
      ctx.fillStyle = 'rgba(230,240,255,0.2)';
      ctx.fillRect(0, r * rh + rh - 3, size, 2);
    }
  }
  grain(ctx, size, size, rnd, 20, 3200);
  return toTexture(c);
}

// ------------------------------------------------------------
// Brick — kiln-fired bricks with mortar, pitting & frost
// ------------------------------------------------------------
export function brickTexture(size = 512, seed = 73) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  // mortar bed
  ctx.fillStyle = '#8a8890'; ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 60; i++) {
    const x = rnd() * size, y = rnd() * size, r = 10 + rnd() * 30;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rnd() > 0.5 ? 'rgba(50,48,56,0.25)' : 'rgba(220,220,228,0.2)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const rows = 16, bh = size / rows, cols = 8, bw = size / cols;
  for (let r = 0; r < rows; r++) {
    const y0 = r * bh, off = (r % 2) * bw * 0.5;
    for (let k = -1; k < cols + 1; k++) {
      const x0 = k * bw + off + 2, w = bw - 4, h = bh - 4, y = y0 + 2;
      const t = rnd();
      const cr = 100 + t * 54, cg = 42 + t * 27, cb = 34 + t * 23;
      ctx.fillStyle = `rgb(${cr | 0},${cg | 0},${cb | 0})`;
      rr(ctx, x0, y, w, h, 3); ctx.fill();
      // bevel light on top, shade at bottom
      ctx.fillStyle = 'rgba(255,215,190,0.16)'; ctx.fillRect(x0 + 2, y, Math.max(2, w - 4), 2);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x0 + 2, y + h - 2.5, Math.max(2, w - 4), 2.5);
      // pitted surface
      for (let s = 0; s < 3; s++) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(30,14,10,0.3)' : 'rgba(190,120,95,0.22)';
        ctx.fillRect(x0 + 3 + rnd() * Math.max(1, w - 10), y + 3 + rnd() * Math.max(1, h - 10), 2 + rnd() * 4, 1.5 + rnd() * 2);
      }
    }
  }
  // frost dusting in joints & corners
  for (let i = 0; i < 40; i++) {
    const x = rnd() * size, y = rnd() * size, r = 8 + rnd() * 26;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(232,240,252,0.22)'); g.addColorStop(1, 'rgba(232,240,252,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  grain(ctx, size, size, rnd, 16, 2600);
  return toTexture(c);
}

// ------------------------------------------------------------
// Stone — hand-laid ashlar blocks, neutral gray (tinted by material)
// ------------------------------------------------------------
export function stoneTexture(size = 512, seed = 77) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  ctx.fillStyle = '#262b39'; ctx.fillRect(0, 0, size, size); // recessed dark mortar
  let y = 0;
  while (y < size - 1) {
    let rh = size * (0.09 + rnd() * 0.06);
    if (size - (y + rh) < size * 0.07) rh = size - y;
    const off = rnd() * size;
    const widths = [];
    let sum = 0;
    while (sum < size) { const w = size * (0.1 + rnd() * 0.16); widths.push(w); sum += w; }
    const sc = size / sum;
    let cx0 = off;
    for (const w0 of widths) {
      const w = w0 * sc;
      const t = rnd();
      const v = 128 + t * 62;
      const cool = rnd() * 12;
      ctx.fillStyle = `rgb(${(v - cool * 0.5) | 0},${(v - cool * 0.2) | 0},${(v + cool) | 0})`;
      for (const wrap of [-size, 0, size]) {
        rr(ctx, cx0 + wrap + 2, y + 2, Math.max(4, w - 4), Math.max(4, rh - 4), 4); ctx.fill();
      }
      for (const wrap of [-size, 0, size]) {
        const bx = cx0 + wrap;
        const bw = Math.max(4, w - 4);
        // top bevel highlight, bottom shade
        ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(bx + 5, y + 2.5, Math.max(2, bw - 8), 2);
        ctx.fillStyle = 'rgba(0,0,0,0.34)'; ctx.fillRect(bx + 5, y + rh - 5, Math.max(2, bw - 8), 2.5);
        // mottled face
        if (rnd() > 0.4) {
          const mx = bx + 6 + rnd() * Math.max(1, bw - 16), my = y + 6 + rnd() * Math.max(1, rh - 14);
          const mr = Math.min(bw, rh) * (0.3 + rnd() * 0.5);
          const light = rnd() > 0.5;
          const mg = ctx.createRadialGradient(mx, my, 0, mx, my, Math.max(2, mr));
          mg.addColorStop(0, light ? 'rgba(255,255,255,0.12)' : 'rgba(20,24,36,0.2)');
          mg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = mg; ctx.fillRect(bx, y, bw, rh);
        }
        // snow caught on the top ledge
        if (rnd() > 0.55) {
          ctx.fillStyle = 'rgba(232,242,255,0.34)';
          ctx.fillRect(bx + 4, y + 1.5, Math.max(2, bw - 8), 2.6 + rnd() * 2.4);
        }
      }
      cx0 += w;
    }
    y += rh;
  }
  // frost in mortar joints
  for (let i = 0; i < 30; i++) {
    const x = rnd() * size, yy = rnd() * size, r = 8 + rnd() * 24;
    const g = ctx.createRadialGradient(x, yy, 0, x, yy, r);
    g.addColorStop(0, 'rgba(225,236,252,0.16)'); g.addColorStop(1, 'rgba(225,236,252,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, yy - r, r * 2, r * 2);
  }
  grain(ctx, size, size, rnd, 18, 2400);
  return toTexture(c);
}

// ------------------------------------------------------------
// Pine needles — tileable needle / frost speckle (tinted by material)
// ------------------------------------------------------------
export function pineTexture(size = 256, seed = 83) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  ctx.fillStyle = '#c4c6c2'; ctx.fillRect(0, 0, size, size);
  // soft shade blotches
  for (let i = 0; i < 70; i++) {
    const x = rnd() * size, y = rnd() * size, r = 8 + rnd() * 26;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = rnd() > 0.45;
    g.addColorStop(0, dark ? 'rgba(40,50,44,0.34)' : 'rgba(250,255,250,0.26)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // needles: short diagonal strokes, wrapped so the tile repeats cleanly
  ctx.lineCap = 'round';
  for (let i = 0; i < 3200; i++) {
    const x = rnd() * size, y = rnd() * size, a = Math.PI * (0.55 + rnd() * 0.7);
    const len = 5 + rnd() * 9;
    const light = rnd() > 0.42;
    ctx.strokeStyle = light ? `rgba(255,255,250,${0.16 + rnd() * 0.3})` : `rgba(18,30,24,${0.18 + rnd() * 0.3})`;
    ctx.lineWidth = 0.7 + rnd() * 0.9;
    const dx = Math.cos(a) * len, dy = Math.sin(a) * len;
    const draw = (px, py) => { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + dx, py + dy); ctx.stroke(); };
    draw(x, y);
    if (x < len) draw(x + size, y);
    if (x > size - len) draw(x - size, y);
    if (y < len) draw(x, y + size);
    if (y > size - len) draw(x, y - size);
  }
  ctx.lineCap = 'butt';
  // frosty tips (snow dusted on needles)
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = `rgba(240,248,255,${0.3 + rnd() * 0.45})`;
    ctx.beginPath(); ctx.arc(rnd() * size, rnd() * size, 0.8 + rnd() * 1.5, 0, Math.PI * 2); ctx.fill();
  }
  return toTexture(c, { repeat: [3, 2], aniso: 4 });
}

// ------------------------------------------------------------
// Window glow — soft warm core with dim corners (emissiveMap)
// ------------------------------------------------------------
export function windowGlowTexture(size = 128) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size * 0.5, size * 0.56, size * 0.04, size * 0.5, size * 0.52, size * 0.74);
  g.addColorStop(0, 'rgb(255,255,255)');
  g.addColorStop(0.4, 'rgb(236,226,208)');
  g.addColorStop(0.75, 'rgb(150,126,98)');
  g.addColorStop(1, 'rgb(84,64,44)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  // soft drape shading along both sides
  const lg = ctx.createLinearGradient(0, 0, size * 0.12, 0);
  lg.addColorStop(0, 'rgba(30,16,6,0.42)'); lg.addColorStop(1, 'rgba(30,16,6,0)');
  ctx.fillStyle = lg; ctx.fillRect(0, 0, size * 0.12, size);
  const rg2 = ctx.createLinearGradient(size, 0, size * 0.88, 0);
  rg2.addColorStop(0, 'rgba(30,16,6,0.42)'); rg2.addColorStop(1, 'rgba(30,16,6,0)');
  ctx.fillStyle = rg2; ctx.fillRect(size * 0.88, 0, size * 0.12, size);
  return toTexture(c, { aniso: 1 });
}

// Lived-in window interiors (emissive maps): curtains, a table lamp, a little
// tree by the glass, bookshelves, lace sheers — plus variant 5, the wide
// gift-shop showcase — so panes read as warm rooms instead of flat glow.
export function windowInteriorTexture(variant = 0, w = 128, h = 160) {
  const c = makeCanvas(w, h), ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(w * 0.5, h * 0.60, w * 0.03, w * 0.5, h * 0.52, w * 0.92);
  g.addColorStop(0, '#fff8e8');
  g.addColorStop(0.34, '#ffe9c2');
  g.addColorStop(0.66, '#e2aa62');
  g.addColorStop(0.88, '#a86a34');
  g.addColorStop(1, '#6e4220');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const sep = (a) => `rgba(64,32,12,${a})`;

  if (variant === 0) {
    // heavy drapes left & right with soft pleats + scalloped valance
    for (const side of [0, 1]) {
      const x0 = side ? w * 0.82 : 0, cw = w * 0.18;
      const cg = ctx.createLinearGradient(side ? w : 0, 0, side ? w * 0.82 : w * 0.18, 0);
      cg.addColorStop(0, sep(0.72)); cg.addColorStop(0.45, sep(0.48)); cg.addColorStop(1, sep(0.06));
      ctx.fillStyle = cg; ctx.fillRect(x0, 0, cw, h);
      for (let i = 0; i < 5; i++) {
        const lx = x0 + cw * (0.08 + i * 0.2);
        ctx.fillStyle = sep(0.26); ctx.fillRect(lx, 0, 1.6, h);
        ctx.fillStyle = 'rgba(255,224,170,0.18)'; ctx.fillRect(lx + 1.8, 0, 1.2, h);
      }
    }
    const vh = h * 0.13;
    ctx.fillStyle = sep(0.6); ctx.fillRect(0, 0, w, vh);
    for (let i = 0; i < 6; i++) {
      ctx.beginPath(); ctx.ellipse((i + 0.5) * (w / 6), vh, w / 12, w / 22, 0, 0, Math.PI);
      ctx.fillStyle = sep(0.55); ctx.fill();
    }
  } else if (variant === 1) {
    // tied-back curtains + a table lamp glowing on a sideboard
    for (const side of [0, 1]) {
      const cw = w * 0.13;
      const cg = ctx.createLinearGradient(side ? w : 0, 0, side ? w - cw : cw, 0);
      cg.addColorStop(0, sep(0.62)); cg.addColorStop(1, sep(0.05));
      ctx.fillStyle = cg; ctx.beginPath();
      if (side) { ctx.moveTo(w, 0); ctx.lineTo(w, h); ctx.lineTo(w - cw * 1.5, h); ctx.quadraticCurveTo(w - cw * 0.45, h * 0.55, w - cw, 0); }
      else { ctx.moveTo(0, 0); ctx.lineTo(0, h); ctx.lineTo(cw * 1.5, h); ctx.quadraticCurveTo(cw * 0.45, h * 0.55, cw, 0); }
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = sep(0.55); ctx.fillRect(w * 0.16, h * 0.80, w * 0.68, h * 0.2);
    ctx.fillStyle = 'rgba(255,214,150,0.4)'; ctx.fillRect(w * 0.16, h * 0.79, w * 0.68, 1.6);
    const lx = w * 0.62, ly = h * 0.66;
    const halo = ctx.createRadialGradient(lx, ly, 0, lx, ly, w * 0.34);
    halo.addColorStop(0, 'rgba(255,248,226,0.9)'); halo.addColorStop(1, 'rgba(255,232,190,0)');
    ctx.fillStyle = halo; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = sep(0.5); ctx.fillRect(lx - 1.2, ly + h * 0.03, 2.4, h * 0.11);
    ctx.beginPath(); ctx.moveTo(lx - w * 0.11, ly + h * 0.04); ctx.lineTo(lx - w * 0.065, ly - h * 0.06); ctx.lineTo(lx + w * 0.065, ly - h * 0.06); ctx.lineTo(lx + w * 0.11, ly + h * 0.04); ctx.closePath();
    ctx.fillStyle = 'rgba(255,244,214,0.85)'; ctx.fill();
    ctx.strokeStyle = sep(0.5); ctx.lineWidth = 1.2; ctx.stroke();
  } else if (variant === 2) {
    // a little decorated tree on the sill, lower right
    const tx = w * 0.68, base = h * 0.93;
    ctx.fillStyle = sep(0.55); ctx.fillRect(tx - w * 0.045, base - 3, w * 0.09, 3);
    for (let k = 0; k < 3; k++) {
      const yy = base - h * (0.06 + k * 0.11), hw = w * (0.15 - k * 0.038);
      ctx.beginPath(); ctx.moveTo(tx, yy - h * 0.17); ctx.lineTo(tx - hw, yy); ctx.lineTo(tx + hw, yy); ctx.closePath();
      ctx.fillStyle = sep(0.62 - k * 0.05); ctx.fill();
    }
    const cols = ['rgba(255,210,120,0.95)', 'rgba(255,140,110,0.9)', 'rgba(255,236,190,0.95)'];
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = cols[i % 3];
      ctx.beginPath(); ctx.arc(tx + Math.sin(i * 2.1) * w * 0.07, base - h * (0.12 + i * 0.045), 1.7, 0, 6.3); ctx.fill();
    }
    const cg = ctx.createLinearGradient(0, 0, w * 0.12, 0);
    cg.addColorStop(0, sep(0.6)); cg.addColorStop(1, sep(0.03));
    ctx.fillStyle = cg; ctx.fillRect(0, 0, w * 0.12, h);
  } else if (variant === 3) {
    // bookshelf on the left + garland swag across the top
    const sx = w * 0.08, sw = w * 0.40;
    for (let r = 0; r < 2; r++) {
      const sy = h * (0.26 + r * 0.22);
      ctx.fillStyle = sep(0.65); ctx.fillRect(sx, sy, sw, 3);
      let bx = sx + 2;
      for (let i = 0; i < 7; i++) {
        const bw = w * (0.035 + ((i * 37) % 5) * 0.008), bh = h * (0.11 + ((i * 53) % 4) * 0.014);
        ctx.fillStyle = sep(0.42 + (i % 3) * 0.08);
        ctx.fillRect(bx, sy - bh, bw, bh);
        bx += bw + 1.5;
        if (bx > sx + sw - 8) break;
      }
    }
    ctx.strokeStyle = sep(0.6); ctx.lineWidth = 3; ctx.beginPath();
    ctx.moveTo(0, h * 0.07); ctx.quadraticCurveTo(w * 0.35, h * 0.2, w * 0.7, h * 0.06); ctx.quadraticCurveTo(w * 0.86, h * 0.01, w, h * 0.09); ctx.stroke();
    for (let i = 0; i < 7; i++) { ctx.fillStyle = 'rgba(255,216,130,0.95)'; ctx.beginPath(); ctx.arc(w * (0.08 + i * 0.13), h * (0.085 + Math.sin(i * 1.4) * 0.035), 1.7, 0, 6.3); ctx.fill(); }
  } else if (variant === 5) {
    // gift-shop showcase: shelves with wrapped boxes, a tiny tree, bulbs overhead
    ctx.fillStyle = sep(0.48);
    ctx.fillRect(w * 0.03, h * 0.72, w * 0.94, 3);
    ctx.fillStyle = sep(0.30);
    ctx.fillRect(w * 0.03, h * 0.34, w * 0.94, 2.4);
    const boxes = [[0.09, 0.60, 0.07, 0.24, 0.60], [0.17, 0.64, 0.05, 0.16, 0.40], [0.25, 0.58, 0.08, 0.26, 0.52], [0.37, 0.62, 0.06, 0.2, 0.46], [0.45, 0.56, 0.09, 0.3, 0.56], [0.58, 0.63, 0.06, 0.18, 0.40]];
    for (const [bx, by, bw, bh, a] of boxes) {
      ctx.fillStyle = sep(a); ctx.fillRect(w * bx, h * by, w * bw, h * bh);
      ctx.fillStyle = 'rgba(255,222,160,0.34)'; ctx.fillRect(w * bx, h * (by + bh * 0.42), w * bw, 1.6);
    }
    // tiny tree silhouette right side
    const tx = w * 0.80, base = h * 0.84;
    for (let k = 0; k < 3; k++) {
      const yy = base - h * (0.03 + k * 0.11), hw = w * (0.075 - k * 0.019);
      ctx.beginPath(); ctx.moveTo(tx, yy - h * 0.18); ctx.lineTo(tx - hw, yy); ctx.lineTo(tx + hw, yy); ctx.closePath();
      ctx.fillStyle = sep(0.56 - k * 0.05); ctx.fill();
    }
    for (let i = 0; i < 5; i++) { ctx.fillStyle = 'rgba(255,224,150,0.92)'; ctx.beginPath(); ctx.arc(tx + Math.sin(i * 2.3) * w * 0.035, base - h * (0.08 + i * 0.055), 1.6, 0, 6.3); ctx.fill(); }
    // fairy-light bulbs strung across the top
    ctx.strokeStyle = sep(0.5); ctx.lineWidth = 2; ctx.beginPath();
    ctx.moveTo(0, h * 0.09); ctx.quadraticCurveTo(w * 0.25, h * 0.2, w * 0.5, h * 0.1); ctx.quadraticCurveTo(w * 0.75, h * 0.2, w, h * 0.08); ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const bx = w * (0.04 + i * 0.083), by = h * (0.12 + Math.abs(Math.sin(i * 0.52)) * 0.045);
      const bg = ctx.createRadialGradient(bx, by, 0, bx, by, 5);
      bg.addColorStop(0, 'rgba(255,244,206,0.95)'); bg.addColorStop(1, 'rgba(255,214,130,0)');
      ctx.fillStyle = bg; ctx.fillRect(bx - 5, by - 5, 10, 10);
    }
  } else {
    // lace sheers: fine pleats + soft shading toward the sill
    for (let x = 2; x < w; x += 5) {
      ctx.fillStyle = 'rgba(70,38,14,0.16)'; ctx.fillRect(x, 0, 1.6, h);
      ctx.fillStyle = 'rgba(255,232,190,0.14)'; ctx.fillRect(x + 2, 0, 1.2, h);
    }
    const bg = ctx.createLinearGradient(0, h * 0.5, 0, h);
    bg.addColorStop(0, 'rgba(60,30,10,0)'); bg.addColorStop(1, 'rgba(60,30,10,0.45)');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  }

  // shared finishing: corner vignette, reveal shadow top/bottom, frost
  const vg = ctx.createRadialGradient(w * 0.5, h * 0.52, w * 0.28, w * 0.5, h * 0.52, w * 0.9);
  vg.addColorStop(0, 'rgba(30,14,4,0)'); vg.addColorStop(1, 'rgba(30,14,4,0.52)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
  const topS = ctx.createLinearGradient(0, 0, 0, h * 0.08);
  topS.addColorStop(0, 'rgba(28,12,4,0.55)'); topS.addColorStop(1, 'rgba(28,12,4,0)');
  ctx.fillStyle = topS; ctx.fillRect(0, 0, w, h * 0.08);
  const botS = ctx.createLinearGradient(0, h * 0.9, 0, h);
  botS.addColorStop(0, 'rgba(28,12,4,0)'); botS.addColorStop(1, 'rgba(28,12,4,0.5)');
  ctx.fillStyle = botS; ctx.fillRect(0, h * 0.9, w, h * 0.1);
  for (const [fx, fy] of [[0, h], [w, h]]) {
    const fg = ctx.createRadialGradient(fx, fy, 0, fx, fy, w * 0.34);
    fg.addColorStop(0, 'rgba(226,240,255,0.34)'); fg.addColorStop(1, 'rgba(226,240,255,0)');
    ctx.fillStyle = fg; ctx.fillRect(0, 0, w, h);
  }
  return toTexture(c);
}

// ------------------------------------------------------------
// Snowy path (runs along V / vertical axis)
// ------------------------------------------------------------
export function pathTexture(seed = 21, size = 512) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  const g = ctx.createLinearGradient(0, 0, size, 0);
  g.addColorStop(0, '#8fa6c9'); g.addColorStop(0.12, '#b3c5e4'); g.addColorStop(0.5, '#c9d9f2');
  g.addColorStop(0.88, '#b3c5e4'); g.addColorStop(1, '#8fa6c9');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  // packed / trampled snow streaks down the middle
  for (let i = 0; i < 140; i++) {
    const x = size * (0.2 + rnd() * 0.6), y = rnd() * size;
    const len = 40 + rnd() * 130, w = 2 + rnd() * 6;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(236,245,255,0.16)' : 'rgba(118,150,200,0.14)';
    for (const oy of [0, -size]) {
      ctx.beginPath(); ctx.ellipse(x, y + oy, w, len, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // icy sheen patches
  for (let i = 0; i < 160; i++) {
    const x = size * 0.15 + rnd() * size * 0.7, y = rnd() * size, r = 8 + rnd() * 36;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, rnd() > 0.45 ? 'rgba(160,200,245,0.26)' : 'rgba(240,248,255,0.3)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    if (y + r > size) { ctx.fillRect(x - r, y - size - r, r * 2, r * 2); }
  }
  // two sleigh runner tracks (groove + raised highlight lip)
  for (const tx of [0.3, 0.7]) {
    for (let y = 0; y < size; y += 2) {
      const wob = Math.sin((y / size) * Math.PI * 2 * 2 + tx * 9) * 5;
      const w = 11 + Math.sin(y * 0.03) * 2;
      const xL = size * tx - w / 2 + wob;
      ctx.fillStyle = `rgba(52,80,132,${0.1 + rnd() * 0.07})`;
      ctx.fillRect(xL + (rnd() - 0.5) * 2, y, w, 2.5);
      ctx.fillStyle = 'rgba(240,248,255,0.15)';
      ctx.fillRect(xL - 2.5, y, 2, 2.5);
    }
  }
  // footsteps wandering along the centre
  for (let i = 0; i < 46; i++) {
    const y = rnd() * size, side = i % 2 ? 1 : -1;
    const x = size * 0.5 + side * (10 + rnd() * 16);
    ctx.save(); ctx.translate(x, y); ctx.rotate(side * 0.18);
    ctx.fillStyle = `rgba(72,100,150,${0.12 + rnd() * 0.1})`;
    ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 9 + rnd() * 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(245,250,255,0.16)';
    ctx.beginPath(); ctx.ellipse(0, 8, 4.2, 2.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // side snow banks (wrapped vertically)
  for (let y = 0; y < size; y += 5) {
    for (const sx of [0.035, 0.965]) {
      const rx = 24 + rnd() * 12, ry = 9 + rnd() * 5;
      ctx.fillStyle = `rgba(240,247,255,${0.22 + rnd() * 0.26})`;
      for (const oy of [0, -size]) {
        ctx.beginPath(); ctx.ellipse(size * sx, y + oy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // glittering snow specks
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.5})`;
    ctx.fillRect(rnd() * size, rnd() * size, 1.2, 1.2);
  }
  grain(ctx, size, size, rnd, 22, 3000);
  return toTexture(c, { aniso: 8 });
}

// ------------------------------------------------------------
// Plaza — wet cobble & snow with a star inlay.
// Returns both the colour map and a matching roughness map
// (wet stone = glossy, snow = rough) for lamp-lit reflections.
// ------------------------------------------------------------
export function plazaTextures(size = 1024, seed = 31) {
  const mc = makeCanvas(size, size), ctx = mc.getContext('2d');
  const rc = makeCanvas(size, size), rctx = rc.getContext('2d');
  const rnd = mulberry32(seed);
  const cx = size / 2, cy = size / 2, R = size / 2;
  // dark wet stone bed (joints) · lightly snowed joints = semi-rough
  ctx.fillStyle = '#0d1425'; ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = 'rgb(150,150,150)'; rctx.fillRect(0, 0, size, size);
  // cobble rings — each stone gets its own convex shading + dark joint line
  const rings = 36;
  for (let r = rings; r >= 1; r--) {
    const rr0 = (r / rings) * R * 0.99;
    const count = Math.max(8, Math.round((rr0 / R) * 132));
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + r * 0.37;
      const x = cx + Math.cos(a) * rr0, y = cy + Math.sin(a) * rr0;
      const rw = (R / rings) * (0.54 + rnd() * 0.13), rh = (R / rings) * (0.4 + rnd() * 0.1);
      const snow = rnd() < 0.4;
      const tone = rnd();
      if (snow) {
        // rounded snow cap: bright crest, cool shadow at the base
        const sg = ctx.createRadialGradient(x - rw * 0.32, y - rh * 0.38, 0.4, x, y, Math.max(rw, rh) * 1.08);
        sg.addColorStop(0, `rgb(${(214 + tone * 26) | 0},${(224 + tone * 22) | 0},${(242 + tone * 13) | 0})`);
        sg.addColorStop(0.62, `rgb(${(166 + tone * 26) | 0},${(186 + tone * 24) | 0},${(216 + tone * 22) | 0})`);
        sg.addColorStop(1, `rgb(${(98 + tone * 22) | 0},${(120 + tone * 24) | 0},${(160 + tone * 24) | 0})`);
        ctx.fillStyle = sg;
        rctx.fillStyle = 'rgb(234,234,234)';
        ctx.beginPath(); ctx.ellipse(x, y, rw * 0.94, rh * 0.94, a, 0, Math.PI * 2); ctx.fill();
        rctx.beginPath(); rctx.ellipse(x, y, rw, rh, a, 0, Math.PI * 2); rctx.fill();
        ctx.strokeStyle = 'rgba(26,40,74,0.6)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(x, y, rw * 0.94, rh * 0.94, a, 0, Math.PI * 2); ctx.stroke();
      } else {
        // wet slate cobble: cool highlight top-left → deep shade bottom-right
        const b = 72 + tone * 46;
        const lg = ctx.createLinearGradient(x - rw * 0.7, y - rh * 0.9, x + rw * 0.7, y + rh * 0.9);
        lg.addColorStop(0, `rgb(${(b + 22) | 0},${(b + 30) | 0},${(b + 54) | 0})`);
        lg.addColorStop(0.52, `rgb(${(b * 0.84) | 0},${(b * 0.92) | 0},${(b * 1.14) | 0})`);
        lg.addColorStop(1, `rgb(${(b * 0.46) | 0},${(b * 0.54) | 0},${(b * 0.72) | 0})`);
        ctx.fillStyle = lg;
        const rv = 44 + tone * 40; // 0.17 .. 0.33 roughness -> wet sheen
        rctx.fillStyle = `rgb(${rv | 0},${rv | 0},${rv | 0})`;
        ctx.beginPath(); ctx.ellipse(x, y, rw, rh, a, 0, Math.PI * 2); ctx.fill();
        rctx.beginPath(); rctx.ellipse(x, y, rw, rh, a, 0, Math.PI * 2); rctx.fill();
        // dark joint line + crisp wet rim light on the upper edge
        ctx.strokeStyle = 'rgba(4,8,20,0.82)'; ctx.lineWidth = 2.1;
        ctx.beginPath(); ctx.ellipse(x, y, rw, rh, a, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(196,220,255,0.3)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(x, y, rw * 0.84, rh * 0.84, a, Math.PI * 1.02, Math.PI * 1.62); ctx.stroke();
      }
    }
  }
  // large-scale weathering blotches (damp patches / worn traffic lanes)
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * R, r = 44 + rnd() * 110;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    const wg = ctx.createRadialGradient(x, y, 0, x, y, r);
    wg.addColorStop(0, rnd() > 0.5 ? 'rgba(10,18,38,0.2)' : 'rgba(180,204,238,0.11)');
    wg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = wg; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // snow dusting (same positions on both maps so gloss follows the snow)
  const dust = [];
  for (let i = 0; i < 300; i++) {
    dust.push({ a: rnd() * Math.PI * 2, rr: Math.sqrt(rnd()) * R, r: 10 + rnd() * 50, al: 0.12 + rnd() * 0.22 });
  }
  for (const d of dust) {
    const x = cx + Math.cos(d.a) * d.rr, y = cy + Math.sin(d.a) * d.rr;
    const g1 = ctx.createRadialGradient(x, y, 0, x, y, d.r);
    g1.addColorStop(0, `rgba(232,242,255,${d.al})`); g1.addColorStop(1, 'rgba(232,242,255,0)');
    ctx.fillStyle = g1; ctx.fillRect(x - d.r, y - d.r, d.r * 2, d.r * 2);
    const g2 = rctx.createRadialGradient(x, y, 0, x, y, d.r);
    g2.addColorStop(0, `rgba(236,236,236,${Math.min(1, d.al * 3.2)})`); g2.addColorStop(1, 'rgba(236,236,236,0)');
    rctx.fillStyle = g2; rctx.fillRect(x - d.r, y - d.r, d.r * 2, d.r * 2);
  }
  // frost-filled hairline cracks
  for (let i = 0; i < 12; i++) {
    let px = cx + (rnd() - 0.5) * R * 1.2, py = cy + (rnd() - 0.5) * R * 1.2, a = rnd() * Math.PI * 2;
    const segs = 5 + Math.floor(rnd() * 5);
    ctx.strokeStyle = 'rgba(190,214,246,0.35)'; ctx.lineWidth = 1.6;
    rctx.strokeStyle = 'rgba(230,230,230,0.6)'; rctx.lineWidth = 2;
    ctx.beginPath(); rctx.beginPath(); ctx.moveTo(px, py); rctx.moveTo(px, py);
    for (let k = 0; k < segs; k++) {
      a += (rnd() - 0.5) * 1.2;
      const l = 12 + rnd() * 30;
      px += Math.cos(a) * l; py += Math.sin(a) * l;
      ctx.lineTo(px, py); rctx.lineTo(px, py);
    }
    ctx.stroke(); rctx.stroke();
  }
  // golden inlay rings
  const goldRing = (rad, lw, alpha) => {
    ctx.strokeStyle = `rgba(226,184,100,${alpha})`; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
    rctx.strokeStyle = 'rgba(104,104,104,0.7)'; rctx.lineWidth = lw;
    rctx.beginPath(); rctx.arc(cx, cy, rad, 0, Math.PI * 2); rctx.stroke();
  };
  goldRing(R * 0.62, 7, 0.62);
  goldRing(R * 0.66, 2.5, 0.5);
  goldRing(R * 0.9, 5, 0.5);
  // 8-point compass star inlay
  const starR = R * 0.42;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const len = i % 2 === 0 ? starR : starR * 0.62;
    const w = i % 2 === 0 ? 0.12 : 0.08;
    ctx.fillStyle = 'rgba(228,186,104,0.62)';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    ctx.lineTo(cx + Math.cos(a + w + 1.2) * len * 0.22, cy + Math.sin(a + w + 1.2) * len * 0.22);
    ctx.lineTo(cx + Math.cos(a - w - 1.2) * len * 0.22, cy + Math.sin(a - w - 1.2) * len * 0.22);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(246,206,124,0.8)';
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.07, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(246,206,124,0.55)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.115, 0, Math.PI * 2); ctx.stroke();
  grain(ctx, size, size, rnd, 22, 4000);
  return { map: toTexture(mc, { aniso: 8 }), rough: toTexture(rc, { srgb: false, aniso: 8 }) };
}

// ------------------------------------------------------------
// Lake ice — deep blue ice with ribbons, frost flowers, cracks & bubbles
// ------------------------------------------------------------
export function iceTextures(seed = 41, size = 512) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  const g = ctx.createRadialGradient(size * 0.46, size * 0.44, 10, size / 2, size / 2, size * 0.68);
  g.addColorStop(0, '#245596'); g.addColorStop(0.45, '#1a4380'); g.addColorStop(0.8, '#122f61'); g.addColorStop(1, '#0d2148');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  // frozen "aurora" ribbons under the ice
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 7; i++) {
    const y = size * (0.15 + rnd() * 0.7), amp = 20 + rnd() * 40, th = 24 + rnd() * 50;
    const hue = i % 3 === 0 ? '150,210,255' : i % 3 === 1 ? '86,180,200' : '150,130,230';
    const lg = ctx.createLinearGradient(0, y - th, 0, y + th);
    lg.addColorStop(0, `rgba(${hue},0)`); lg.addColorStop(0.5, `rgba(${hue},${0.1 + rnd() * 0.08})`); lg.addColorStop(1, `rgba(${hue},0)`);
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(-10, y);
    for (let x = 0; x <= size + 10; x += 16) ctx.lineTo(x, y + Math.sin(x * 0.012 + i * 1.7) * amp);
    for (let x = size + 10; x >= -10; x -= 16) ctx.lineTo(x, y + th + Math.sin(x * 0.01 + i * 2.3) * amp * 0.7);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // frozen clouds under the ice
  for (let i = 0; i < 54; i++) {
    const x = rnd() * size, y = rnd() * size, r = 24 + rnd() * 90;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, rnd() > 0.5 ? 'rgba(120,175,240,0.17)' : 'rgba(200,225,255,0.13)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // frost blooms & star-shaped frost flowers
  for (let i = 0; i < 30; i++) {
    const x = rnd() * size, y = rnd() * size, r = 10 + rnd() * 34;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, 'rgba(228,242,255,0.4)'); rg.addColorStop(1, 'rgba(228,242,255,0)');
    ctx.fillStyle = rg; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    if (rnd() > 0.55) {
      ctx.strokeStyle = 'rgba(235,246,255,0.35)'; ctx.lineWidth = 1;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + rnd();
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r * 1.15); ctx.stroke();
        for (const t of [0.45, 0.72]) {
          const bx = x + Math.cos(a) * r * 1.15 * t, by = y + Math.sin(a) * r * 1.15 * t;
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a + 0.7) * r * 0.22, by + Math.sin(a + 0.7) * r * 0.22); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a - 0.7) * r * 0.22, by + Math.sin(a - 0.7) * r * 0.22); ctx.stroke();
        }
      }
    }
  }
  // cracks (recursive branches)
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
  for (let i = 0; i < 20; i++) crack(rnd() * size, rnd() * size, rnd() * Math.PI * 2, 70 + rnd() * 150, 2, 1.5);
  // deep main fractures
  for (let i = 0; i < 4; i++) crack(rnd() * size, rnd() * size, rnd() * Math.PI * 2, 230 + rnd() * 140, 3, 2.4);
  // trapped bubbles
  for (let i = 0; i < 130; i++) {
    const x = rnd() * size, y = rnd() * size, r = 1.2 + rnd() * 2.8;
    ctx.strokeStyle = `rgba(210,235,255,${0.25 + rnd() * 0.3})`; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(230,244,255,0.25)';
    ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.4, 0, Math.PI * 2); ctx.fill();
  }
  // sparkle dots
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = `rgba(230,242,255,${rnd() * 0.5})`;
    ctx.fillRect(rnd() * size, rnd() * size, 1.4, 1.4);
  }
  return toTexture(c, { aniso: 8 });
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
const _signCache = new Map();
export function signTexture(title, sub = '', { w = 512, h = 160, bg = '#231710', fg = '#f6d690', seed = 71 } = {}) {
  const key = [title, sub, w, h, bg, fg, seed].join('|');
  if (_signCache.has(key)) return _signCache.get(key);
  const c = makeCanvas(w, h), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 20; i++) {
    ctx.strokeStyle = `rgba(${rnd() > 0.5 ? '90,60,35' : '10,6,4'},${0.15 + rnd() * 0.2})`;
    ctx.lineWidth = 1 + rnd() * 2;
    const y = rnd() * h;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(w * 0.3, y + 6, w * 0.6, y - 6, w, y + 2); ctx.stroke();
  }
  // border
  ctx.strokeStyle = 'rgba(240,200,120,0.75)'; ctx.lineWidth = 4; ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.strokeStyle = 'rgba(240,200,120,0.35)'; ctx.lineWidth = 1.5; ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // gilded title: a light glow pass + a crisp pass (a giant shadowBlur costs more than it shows)
  ctx.fillStyle = fg;
  ctx.font = `600 ${sub ? Math.round(h * 0.36) : Math.round(h * 0.42)}px "Cormorant Garamond","Noto Serif SC",Georgia,serif`;
  const tx = w / 2, ty = sub ? h * 0.42 : h * 0.52;
  ctx.shadowColor = 'rgba(255,190,90,0.6)'; ctx.shadowBlur = Math.max(4, Math.round(h * 0.045));
  ctx.fillText(title, tx, ty);
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
  ctx.fillText(title, tx, ty);
  if (sub) {
    ctx.fillStyle = 'rgba(250,228,180,0.82)';
    ctx.font = `500 ${Math.round(h * 0.17)}px "Cormorant Garamond","Noto Serif SC",Georgia,serif`;
    ctx.fillText(sub, w / 2, h * 0.74);
  }
  const t = toTexture(c);
  _signCache.set(key, t);
  return t;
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

/** Build the procedural texture registry once.
 *  Phase A2: walls, ground, roofs, snow & ice now come from the photo-scanned
 *  PBR sets (src/assets/pbrData.js) — only the hand-authored helpers below
 *  are still painted on canvas (window glow, pine needles, rugs, signs …). */
export function createTextures() {
  return {
    pineNeedle: pineTexture(256, 83),
    windowGlow: windowGlowTexture(128),
    windowInterior: [0, 1, 2, 3, 4].map((v) => windowInteriorTexture(v)),
    windowShop: windowInteriorTexture(5, 256, 132),
    snowBump: snowBumpTexture(384, 11),
    shore: lakeShoreTexture(16, 10, 43),
    dot: softDotTexture(128),
    glow: softDotTexture(128, 'rgba(255,255,255,1)', 'rgba(255,255,255,0.45)'),
    cloud: cloudTexture(256, 51),
    stripe: stripeTexture('#8e1f2a', '#efe3cc', 61),
    rug: rugTexture(512, 81),
    windowNight: windowNightTexture(256, 256, 91),
  };
}