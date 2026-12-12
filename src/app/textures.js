// Procedural canvas textures: pitch, LED ribbons, big screens, concrete, membrane, noise.
import * as THREE from 'three';
import { P } from '../core/geometry.js';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function rnd(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9 >>> 0) / 4294967296); }

export function pitchTexture(renderer, size = 4096) {
  // Covers the rectangle x∈[-HX,HX], z∈[-HZ,HZ]
  const W = size, H = Math.round(size * (P.HZ / P.HX));
  const [c, g] = canvas(W, H);
  const sx = W / (2 * P.HX), sz = H / (2 * P.HZ);
  const X = (x) => (x + P.HX) * sx, Z = (z) => (z + P.HZ) * sz;
  const r = rnd(7);
  g.fillStyle = '#2f6b2a'; g.fillRect(0, 0, W, H);
  // mowing stripes across the length + subtle cross-cut
  const stripe = P.pitch.L / 18;
  for (let i = -12; i < 12; i++) {
    const x0 = i * stripe;
    g.fillStyle = i % 2 === 0 ? 'rgba(120,190,90,0.05)' : 'rgba(10,40,10,0.05)';
    g.fillRect(X(x0), 0, stripe * sx, H);
  }
  for (let j = -8; j < 8; j++) {
    g.fillStyle = j % 2 === 0 ? 'rgba(255,255,255,0.012)' : 'rgba(0,0,0,0.015)';
    g.fillRect(0, Z(j * stripe), W, stripe * sz);
  }
  // grain
  const img = g.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * 22;
    d[i] += n * 0.6; d[i + 1] += n; d[i + 2] += n * 0.4;
  }
  g.putImageData(img, 0, 0);
  // wear in goalmouths and centre
  for (const [x, z, rad] of [[-P.pitch.L / 2 + 6, 0, 7], [P.pitch.L / 2 - 6, 0, 7], [0, 0, 5]]) {
    const gr = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), rad * sx);
    gr.addColorStop(0, 'rgba(120,110,60,0.22)'); gr.addColorStop(1, 'rgba(120,110,60,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(X(x), Z(z), rad * sx, 0, Math.PI * 2); g.fill();
  }
  // markings
  const L = P.pitch.L, Wd = P.pitch.W, hl = L / 2, hw = Wd / 2;
  g.strokeStyle = 'rgba(245,248,240,0.92)'; g.lineWidth = 0.12 * sx; g.lineJoin = 'miter';
  const rect = (x0, z0, x1, z1) => g.strokeRect(X(x0), Z(z0), (x1 - x0) * sx, (z1 - z0) * sz);
  rect(-hl, -hw, hl, hw);
  g.beginPath(); g.moveTo(X(0), Z(-hw)); g.lineTo(X(0), Z(hw)); g.stroke();
  g.beginPath(); g.arc(X(0), Z(0), 9.15 * sx, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'rgba(245,248,240,0.95)';
  const spot = (x, z) => { g.beginPath(); g.arc(X(x), Z(z), 0.13 * sx, 0, Math.PI * 2); g.fill(); };
  spot(0, 0);
  for (const sgn of [-1, 1]) {
    const gx = sgn * hl;
    rect(Math.min(gx, gx - sgn * 16.5), -20.16, Math.max(gx, gx - sgn * 16.5), 20.16);
    rect(Math.min(gx, gx - sgn * 5.5), -9.16, Math.max(gx, gx - sgn * 5.5), 9.16);
    const px = gx - sgn * 11; spot(px, 0);
    const a = Math.acos(5.5 / 9.15);
    g.beginPath();
    if (sgn < 0) g.arc(X(px), Z(0), 9.15 * sx, -a, a); else g.arc(X(px), Z(0), 9.15 * sx, Math.PI - a, Math.PI + a);
    g.stroke();
    for (const sz2 of [-1, 1]) {
      g.beginPath();
      const cx = X(gx), cz = Z(sz2 * hw);
      const start = sgn < 0 ? (sz2 < 0 ? 0 : -Math.PI / 2) : (sz2 < 0 ? Math.PI / 2 : Math.PI);
      g.arc(cx, cz, 1 * sx, start, start + Math.PI / 2); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  t.generateMipmaps = true;
  return t;
}

/** Smooth, tileable value noise (for large-scale colour variation). */
export function smoothNoiseTexture(size = 256, cells = 16, seed = 21) {
  const r = rnd(seed);
  const small = document.createElement('canvas'); small.width = small.height = cells;
  const sg = small.getContext('2d'), img = sg.createImageData(cells, cells);
  for (let i = 0; i < img.data.length; i += 4) { const v = r() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
  sg.putImageData(img, 0, 0);
  // tile 3x3 then crop the centre so the smoothed result wraps seamlessly
  const big = document.createElement('canvas'); big.width = big.height = size * 3; const bg = big.getContext('2d');
  bg.imageSmoothingEnabled = true; bg.imageSmoothingQuality = 'high';
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) bg.drawImage(small, x * size, y * size, size, size);
  const [c, g] = canvas(size, size); g.drawImage(big, size, size, size, size, 0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/** Grass blade mask: per-texel random heights with clumping, 1 texel ≈ 7 mm at the scale used. */
export function bladeTexture(size = 128, seed = 77) {
  const r = rnd(seed); const [c, g] = canvas(size, size);
  const img = g.createImageData(size, size), d = img.data;
  const clump = new Float32Array(16 * 16); for (let i = 0; i < clump.length; i++) clump[i] = r();
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const cl = clump[((y >> 3) & 15) * 16 + ((x >> 3) & 15)];
    const v = Math.min(1, Math.pow(r(), 0.8) * (0.65 + 0.5 * cl));
    const i = (y * size + x) * 4; d[i] = d[i + 1] = d[i + 2] = v * 255; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

export function noiseTexture(size = 256, amp = 1, seed = 3, base = 128) {
  const [c, g] = canvas(size, size);
  const img = g.createImageData(size, size), d = img.data, r = rnd(seed);
  for (let i = 0; i < d.length; i += 4) { const v = base + (r() - 0.5) * 255 * amp; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function concreteTexture() {
  const S = 512; const [c, g] = canvas(S, S); const r = rnd(11);
  g.fillStyle = '#9a9c9f'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) { const v = 120 + r() * 90; g.fillStyle = `rgba(${v},${v},${v + 3},${0.08 + r() * 0.1})`; g.fillRect(r() * S, r() * S, 1 + r() * 3, 1 + r() * 3); }
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(60,60,60,${r() * 0.05})`; g.beginPath(); g.arc(r() * S, r() * S, 10 + r() * 60, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function membraneTexture() {
  const W = 256, H = 512; const [c, g] = canvas(W, H);
  g.fillStyle = '#f2f2ee'; g.fillRect(0, 0, W, H);
  // panel seams running up each petal
  for (let i = 0; i <= 8; i++) { g.fillStyle = 'rgba(150,150,145,0.35)'; g.fillRect(i * (W / 8) - 1, 0, 2, H); }
  for (let j = 0; j < H; j += 4) { g.fillStyle = `rgba(0,0,0,${0.01 + 0.01 * Math.sin(j)})`; g.fillRect(0, j, W, 1); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Scrolling LED ribbon. Returns texture; caller animates offset.x */
export function ledTexture(lines) {
  const W = 4096, H = 128; const [c, g] = canvas(W, H);
  g.fillStyle = '#05080c'; g.fillRect(0, 0, W, H);
  const seg = W / lines.length;
  lines.forEach((ln, i) => {
    const x0 = i * seg;
    g.fillStyle = ln.bg || '#071018'; g.fillRect(x0 + 2, 6, seg - 4, H - 12);
    g.font = `800 ${ln.size || 64}px Inter, "Segoe UI", Arial, sans-serif`;
    g.textBaseline = 'middle'; g.textAlign = 'center';
    g.fillStyle = ln.color || '#e8fff4';
    g.fillText(ln.text, x0 + seg / 2, H / 2 + 2);
    if (ln.accent) { g.fillStyle = ln.accent; g.fillRect(x0 + 18, H / 2 - 18, 10, 36); g.fillRect(x0 + seg - 28, H / 2 - 18, 10, 36); }
  });
  // LED pixel grid
  g.fillStyle = 'rgba(0,0,0,0.35)';
  for (let x = 0; x < W; x += 4) g.fillRect(x, 0, 1, H);
  for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function screenTexture(match) {
  const W = 1024, H = 540; const [c, g] = canvas(W, H);
  const draw = () => {
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, '#062a4a'); gr.addColorStop(1, '#0b5e3c');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,0.06)';
    for (let i = 0; i < 14; i++) g.fillRect(i * 80 - 40, 0, 30, H);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    g.font = '800 46px Inter, "Segoe UI", Arial'; g.fillText('MILLIY STADIUM', W / 2, 70);
    g.font = '900 60px Inter, "Segoe UI", Arial';
    g.fillText(match ? match.home.toUpperCase() : "O'ZBEKISTON", W / 2 - 265, 250);
    g.fillText(match ? match.away.toUpperCase() : '', W / 2 + 265, 250);
    g.fillStyle = '#ffd34d'; g.font = '900 96px Inter, "Segoe UI", Arial';
    g.fillText(match && match.score ? `${match.score[0]} : ${match.score[1]}` : 'VS', W / 2, 250);
    g.fillStyle = '#cfe8ff'; g.font = '600 40px Inter, "Segoe UI", Arial';
    g.fillText(match ? (match.minute ? `${match.minute}'` : match.when) : '', W / 2, 400);
    g.fillStyle = 'rgba(0,0,0,0.3)'; for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
  };
  draw();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.redraw = (m) => { match = m; draw(); t.needsUpdate = true; };
  return t;
}

export function adBoardTexture() {
  const W = 4096, H = 96; const [c, g] = canvas(W, H);
  const items = [['MILLIY STADIUM', '#0aa35a'], ["O'ZBEKISTON", '#1d4ed8'], ['TOSHKENT 2027', '#e11d48'], ['CHIPTALAR ONLAYN', '#f59e0b'], ['UZBEKISTAN', '#0aa35a'], ['FOOTBALL', '#7c3aed']];
  const seg = W / items.length;
  items.forEach(([t, col], i) => {
    g.fillStyle = col; g.fillRect(i * seg, 0, seg, H);
    g.fillStyle = '#fff'; g.font = '900 56px Inter, "Segoe UI", Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(t, i * seg + seg / 2, H / 2 + 2);
  });
  const tx = new THREE.CanvasTexture(c); tx.wrapS = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; return tx;
}

export function netTexture() {
  const S = 128; const [c, g] = canvas(S, S);
  g.clearRect(0, 0, S, S); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3;
  g.strokeRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/** Flag of Uzbekistan (blue / white / green, red fimbriations, crescent and 12 stars). */
export function uzFlagTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#0099b5'; g.fillRect(0, 0, 512, 256 / 3);
  g.fillStyle = '#ffffff'; g.fillRect(0, 256 / 3, 512, 256 / 3);
  g.fillStyle = '#1eb53a'; g.fillRect(0, 512 / 3, 512, 256 / 3 + 1);
  g.fillStyle = '#ce1126'; g.fillRect(0, 256 / 3 - 4, 512, 8); g.fillRect(0, 512 / 3 - 4, 512, 8);
  // crescent
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(70, 43, 30, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#0099b5'; g.beginPath(); g.arc(82, 43, 26, 0, Math.PI * 2); g.fill();
  // 12 stars: rows of 3, 4, 5
  g.fillStyle = '#ffffff';
  const star = (x, y, r) => { g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr2 = k % 2 ? r * 0.42 : r; g.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); } g.fill(); };
  [[3, 18], [4, 43], [5, 68]].forEach(([n, y]) => { for (let i = 0; i < n; i++) star(200 - i * 24, y, 7.5); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
