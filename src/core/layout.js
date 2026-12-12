// Sections and seats of Milliy Stadium, generated from the shared geometry.
import * as THREE from 'three';
import { P, rr, arcTable, CORNER_S, rowFrontD, rowY } from './geometry.js';

// Sector scheme follows the published Milliy Stadium plan: lower tier stands 1–4, upper tier 5–8,
// letters run clockwise from a corner. Lower long stands A–F, lower ends A–E, upper stands A–H → 54 sectors.
export const STANDS = [
  { key: 'W', lower: 1, upper: 5, s0: CORNER_S[3] - 1, s1: CORNER_S[0], lc: 6, uc: 8, name: { uz: "G'arbiy tribuna", ru: 'Западная трибуна', en: 'West Stand' }, main: true },
  { key: 'N', lower: 2, upper: 6, s0: CORNER_S[0], s1: CORNER_S[1], lc: 5, uc: 8, name: { uz: 'Shimoliy tribuna', ru: 'Северная трибуна', en: 'North Stand' } },
  { key: 'E', lower: 3, upper: 7, s0: CORNER_S[1], s1: CORNER_S[2], lc: 6, uc: 8, name: { uz: 'Sharqiy tribuna', ru: 'Восточная трибуна', en: 'East Stand' } },
  { key: 'S', lower: 4, upper: 8, s0: CORNER_S[2], s1: CORNER_S[3], lc: 5, uc: 8, name: { uz: 'Janubiy tribuna', ru: 'Южная трибуна', en: 'South Stand' } },
];
const LETTERS = 'ABCDEFGH';

// Price structure from real Uzbekistan home-match ticketing (stadion.uz, Uzbekistan–Qatar):
// lower centre 500k, lower sides 300k, upper centre 100k, upper sides 75k (scaled per match).
function priceFor(stand, tier, k, count) {
  const long = stand.key === 'W' || stand.key === 'E';
  const centre = long && Math.abs((k + 0.5) / count - 0.5) < (tier === 'lower' ? 0.2 : 0.26);
  if (tier === 'lower') return centre ? 500000 : 300000;
  return centre ? 100000 : 75000;
}

function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15); return (n >>> 0) / 4294967296; }

export function buildLayout() {
  const sections = [];
  const seats = { n: 0 };
  const pos = [], yaw = [], sec = [], row = [], num = [], tierA = [], uG = [], col = [];
  const tmp = {}, tmp2 = {};
  const C_GREEN = new THREE.Color('#1a9a54'), C_GREEN2 = new THREE.Color('#14803f'), C_WHITE = new THREE.Color('#e9efe9');
  const C_NAVY = new THREE.Color('#1b2756'), C_BLUE = new THREE.Color('#2747a3');
  const c = new THREE.Color();

  for (const tierName of ['lower', 'upper']) {
    const tier = P[tierName];
    for (const st of STANDS) {
      const count = tierName === 'lower' ? st.lc : st.uc;
      for (let k = 0; k < count; k++) {
        const s0 = st.s0 + (st.s1 - st.s0) * (k / count);
        const s1 = st.s0 + (st.s1 - st.s0) * ((k + 1) / count);
        const id = `${tierName === 'lower' ? st.lower : st.upper}${LETTERS[k]}`;
        const section = {
          index: sections.length, id, tier: tierName, stand: st.key, standName: st.name,
          s0, s1, rows: tier.rows, seatStart: pos.length / 3, seatCount: 0,
          price: priceFor(st, tierName, k, count), rowStarts: [],
        };
        for (let r = 0; r < tier.rows; r++) {
          const d = rowFrontD(tier, r) + 0.42;
          const y = rowY(tier, r);
          const T = arcTable(s0, s1, d, 200);
          const usable = T.length - P.seat.aisle;
          const n = Math.max(0, Math.floor(usable / P.seat.w));
          const startLen = (T.length - n * P.seat.w) / 2 + P.seat.w / 2;
          section.rowStarts.push(pos.length / 3);
          const perimD = 4 * (P.HX - P.R) + 4 * (P.HZ - P.R) + 2 * Math.PI * (P.R + d);
          for (let i = 0; i < n; i++) {
            const s = T.sAt(startLen + i * P.seat.w);
            rr(s, d, tmp);
            // keep the last upper rows clear behind the two big screens at the ends
            if (tierName === 'upper' && (st.key === 'N' || st.key === 'S') && r >= tier.rows - 4 && Math.abs(tmp.z) < 6.5) continue;
            // players' tunnel under the first rows of the main stand
            if (tierName === 'lower' && st.key === 'W' && r < 4 && Math.abs(tmp.x) < 2.6) continue;
            pos.push(tmp.x, y, tmp.z);
            yaw.push(Math.atan2(-tmp.nx, -tmp.nz));
            sec.push(section.index); row.push(r); num.push(i); tierA.push(tierName === 'lower' ? 0 : 1);
            const u = (((s % 1) + 1) % 1) * perimD;
            uG.push(u);
            // Seat colours modelled on Milliy: green lower bowl with white diagonals, navy upper bowl with white flecks.
            const h = hash(pos.length * 7919 + 13);
            if (tierName === 'lower') {
              const stripe = ((u * 0.55 + r * 1.1) % 11 + 11) % 11 < 1.35;
              c.copy(stripe ? C_WHITE : (h < 0.5 ? C_GREEN : C_GREEN2));
            } else {
              c.copy(h < 0.16 ? C_WHITE : h < 0.32 ? C_BLUE : C_NAVY);
            }
            col.push(c.r, c.g, c.b);
            section.seatCount++;
          }
        }
        // centre point (middle row) and outward normal for camera framing
        const sm = (s0 + s1) / 2, rm = Math.floor(tier.rows / 2);
        rr(sm, rowFrontD(tier, rm), tmp2);
        section.center = [tmp2.x, rowY(tier, rm), tmp2.z];
        section.normal = [tmp2.nx, tmp2.nz];
        sections.push(section);
      }
    }
  }
  seats.n = pos.length / 3;
  seats.pos = new Float32Array(pos);
  seats.yaw = new Float32Array(yaw);
  seats.sec = new Uint16Array(sec);
  seats.row = new Uint8Array(row);
  seats.num = new Uint16Array(num);
  seats.tier = new Uint8Array(tierA);
  seats.u = new Float32Array(uG);
  seats.color = new Float32Array(col);
  return { sections, seats };
}

/** Surface over a section's seats: used for hover picking and the highlight overlay. */
export function sectionSurface(section, nu = 18) {
  const tier = P[section.tier];
  const tmp = {};
  const rows = tier.rows;
  const pos = [], idx = [], uv = [];
  for (let i = 0; i <= nu; i++) {
    const s = section.s0 + (section.s1 - section.s0) * (i / nu);
    for (let r = 0; r <= rows; r++) {
      const rr0 = Math.min(r, rows - 1);
      const d = rowFrontD(tier, r) + (r === rows ? 0 : 0.05);
      const y = rowY(tier, rr0) + 1.25;
      rr(s, d, tmp);
      pos.push(tmp.x, y, tmp.z);
      uv.push(i / nu, r / rows);
    }
  }
  const W = rows + 1;
  for (let i = 0; i < nu; i++) for (let r = 0; r < rows; r++) {
    const a = i * W + r, b = (i + 1) * W + r, c = a + 1, d = b + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Deterministic availability for a match (true = free). Clustered like real sales. */
export function availability(layout, matchSeed, soldBase = 0.62) {
  const { seats, sections } = layout;
  const free = new Uint8Array(seats.n);
  const vnoise = (x, y, seed) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const h = (a, b) => hash((a * 73856093) ^ (b * 19349663) ^ seed);
    const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  for (let i = 0; i < seats.n; i++) {
    const s = sections[seats.sec[i]];
    const demand = s.price >= 500000 ? 0.06 : s.price <= 75000 ? 0.14 : 0; // the cheapest upper seats sell out first
    const n = vnoise(seats.u[i] / 7, seats.row[i] / 3 + seats.tier[i] * 50, matchSeed) * 0.75 + hash(i * 31 + matchSeed) * 0.25;
    free[i] = n > soldBase + demand ? 1 : 0;
  }
  return free;
}
