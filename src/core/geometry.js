// Milliy Stadium — shared geometry math (no DOM; usable from Node for the Blender pipeline).
// Coordinates: metres. X = pitch length, Z = pitch width, Y = up. Pitch centre at origin.
// The bowl plan is a rounded rectangle; offsetting a rounded rectangle is exact,
// so every row, wall and roof edge is "the same curve pushed outward by d metres".

export const P = {
  HX: 62, HZ: 44, R: 26, // inner bowl edge (front wall): half-length, half-width, corner radius
  pitch: { L: 105, W: 68 },
  lower: { rows: 22, d0: 1.6, depth: 0.82, y0: 1.2, rise: 0.42, curve: 0.004 },
  upper: { rows: 18, d0: 19.2, depth: 0.86, y0: 18.8, rise: 0.56, curve: 0.006 },
  fascia: { d: 18.7, y0: 16.6, y1: 18.4 },
  vip: { d: 21.5 },
  backWall: { top: 34.2 },
  roof: { dIn: 3, yInTop: 36.6, yInUnder: 35.6, dUnderEnd: 37, yUnderEnd: 33.3 },
  facade: { bays: 52, dCol: 44, spring: 5.2, apex: 17.5, crownLow: 35.6, crownPeak: 46.5, flare: 3.2 },
  concourse: { d: 40, h: 15 },
  seat: { w: 0.52, aisle: 1.25 },
};

const Lx = P.HX - P.R, Lz = P.HZ - P.R;
const HALF_PI = Math.PI / 2;

// Path pieces starting at (0, +HZ) moving +X (around the "west"/main stand first).
// type 'L' = straight: start point (at d=0), direction, normal, length
// type 'A' = arc: centre, start angle, end angle
const PIECES = [
  { t: 'L', p: [0, P.HZ], dir: [1, 0], n: [0, 1], len: Lx },
  { t: 'A', c: [Lx, Lz], a0: HALF_PI, a1: 0 },
  { t: 'L', p: [P.HX, Lz], dir: [0, -1], n: [1, 0], len: 2 * Lz },
  { t: 'A', c: [Lx, -Lz], a0: 0, a1: -HALF_PI },
  { t: 'L', p: [Lx, -P.HZ], dir: [-1, 0], n: [0, -1], len: 2 * Lx },
  { t: 'A', c: [-Lx, -Lz], a0: -HALF_PI, a1: -Math.PI },
  { t: 'L', p: [-P.HX, -Lz], dir: [0, 1], n: [-1, 0], len: 2 * Lz },
  { t: 'A', c: [-Lx, Lz], a0: Math.PI, a1: HALF_PI },
  { t: 'L', p: [-Lx, P.HZ], dir: [1, 0], n: [0, 1], len: Lx },
];

// Allocate the [0,1) parameter by piece length at a reference offset, so tessellation is even-ish.
const D_REF = 18;
const pieceLen = (pc, d) => (pc.t === 'L' ? pc.len : Math.abs(pc.a1 - pc.a0) * (P.R + d));
const lens = PIECES.map((pc) => pieceLen(pc, D_REF));
const total = lens.reduce((a, b) => a + b, 0);
const starts = [];
{ let acc = 0; for (const l of lens) { starts.push(acc / total); acc += l; } }
const fracs = lens.map((l) => l / total);

/** Point on the bowl curve at parameter s∈[0,1) pushed outward by d. Returns x,z and outward normal nx,nz. */
export function rr(s, d, out = {}) {
  s = ((s % 1) + 1) % 1;
  let i = PIECES.length - 1;
  for (let k = 0; k < PIECES.length; k++) {
    if (s < starts[k] + fracs[k]) { i = k; break; }
  }
  const pc = PIECES[i];
  const t = (s - starts[i]) / fracs[i];
  if (pc.t === 'L') {
    out.x = pc.p[0] + pc.dir[0] * pc.len * t + pc.n[0] * d;
    out.z = pc.p[1] + pc.dir[1] * pc.len * t + pc.n[1] * d;
    out.nx = pc.n[0]; out.nz = pc.n[1];
  } else {
    const a = pc.a0 + (pc.a1 - pc.a0) * t;
    const ca = Math.cos(a), sa = Math.sin(a);
    out.x = pc.c[0] + ca * (P.R + d);
    out.z = pc.c[1] + sa * (P.R + d);
    out.nx = ca; out.nz = sa;
  }
  return out;
}

/** Curve length at offset d between s0 and s1 (s1 may exceed 1 for wrap). */
export function arcLength(s0, s1, d, steps = 256) {
  let L = 0; const a = {}, b = {};
  rr(s0, d, a);
  for (let k = 1; k <= steps; k++) {
    rr(s0 + (s1 - s0) * (k / steps), d, b);
    L += Math.hypot(b.x - a.x, b.z - a.z);
    a.x = b.x; a.z = b.z;
  }
  return L;
}

/** Table mapping arc length → s on [s0,s1] at offset d. */
export function arcTable(s0, s1, d, steps = 400) {
  const S = new Float64Array(steps + 1), Lc = new Float64Array(steps + 1);
  const a = {}, b = {};
  rr(s0, d, a); S[0] = s0; Lc[0] = 0;
  for (let k = 1; k <= steps; k++) {
    const s = s0 + (s1 - s0) * (k / steps);
    rr(s, d, b);
    S[k] = s; Lc[k] = Lc[k - 1] + Math.hypot(b.x - a.x, b.z - a.z);
    a.x = b.x; a.z = b.z;
  }
  return {
    length: Lc[steps],
    sAt(len) {
      let lo = 0, hi = steps;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (Lc[m] < len) lo = m; else hi = m; }
      const f = (len - Lc[lo]) / Math.max(1e-9, Lc[hi] - Lc[lo]);
      return S[lo] + (S[hi] - S[lo]) * f;
    },
  };
}

/** s at the middle of each corner arc: [NE, SE, SW, NW] in path order (pieces 1,3,5,7). */
export const CORNER_S = [1, 3, 5, 7].map((i) => starts[i] + fracs[i] / 2);

// Tier profile helpers ---------------------------------------------------------------
export const rowFrontD = (tier, i) => tier.d0 + i * tier.depth;
export const rowY = (tier, i) => tier.y0 + i * tier.rise + tier.curve * i * i;

// Facade: bay-local helpers. x = 0 at bay middle, 1 at a column.
export function bayX(s) {
  const f = (s * P.facade.bays) % 1; // 0 at a column
  return Math.abs(2 * f - 1); // 1 at column, 0 mid-bay
}
export function archEdge(x) {
  const F = P.facade;
  return F.spring + (F.apex - F.spring) * Math.pow(Math.max(0, 1 - x), 0.62);
}
export function crownEdge(x) {
  const F = P.facade;
  return F.crownLow + (F.crownPeak - F.crownLow) * Math.pow(x, 4.5);
}
