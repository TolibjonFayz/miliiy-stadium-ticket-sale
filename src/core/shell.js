// Builds the static architecture of Milliy Stadium as named BufferGeometries.
// Pure three.js (no DOM) so the same code feeds the browser and the Blender bake pipeline.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { P, rr, arcTable, rowFrontD, rowY, archEdge, crownEdge } from './geometry.js';

const tmp = {};

/** Grid surface. fn(i/nu, j/nv) -> [x,y,z, u, v]. Winding gives normal = dV × dU. */
function grid(nu, nv, fn, flip = false) {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3);
  const uv = new Float32Array((nu + 1) * (nv + 1) * 2);
  let p = 0, q = 0;
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nv; j++) {
      const r = fn(i / nu, j / nv);
      pos[p++] = r[0]; pos[p++] = r[1]; pos[p++] = r[2];
      uv[q++] = r[3] ?? i / nu; uv[q++] = r[4] ?? j / nv;
    }
  }
  const idx = [];
  const W = nv + 1;
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = i * W + j, b = (i + 1) * W + j, c = i * W + j + 1, d = (i + 1) * W + j + 1;
      if (!flip) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const perim = (d) => 4 * (P.HX - P.R) + 4 * (P.HZ - P.R) + 2 * Math.PI * (P.R + d);

/** Sweep a polyline profile [[d,y],...] around the bowl; each segment is its own strip (hard edges). */
function sweep(profile, S, { flip = false, uvScale = 0.25 } = {}) {
  const geos = [];
  let vAcc = 0;
  for (let k = 0; k < profile.length - 1; k++) {
    const [d0, y0] = profile[k], [d1, y1] = profile[k + 1];
    const segLen = Math.hypot(d1 - d0, y1 - y0);
    if (segLen < 1e-4) continue;
    const vStart = vAcc;
    geos.push(grid(S, 1, (u, v) => {
      const d = d0 + (d1 - d0) * v, y = y0 + (y1 - y0) * v;
      rr(u, d, tmp);
      return [tmp.x, y, tmp.z, u * perim(d) * uvScale, (vStart + segLen * v) * uvScale];
    }, flip));
    vAcc += segLen;
  }
  return mergeGeometries(geos, false);
}

export function lowerProfile() {
  const L = P.lower, pts = [[0, 0], [0, 0.9], [L.d0, 0.9]];
  let yPrev = 0.9;
  for (let i = 0; i < L.rows; i++) {
    const d = rowFrontD(L, i), y = rowY(L, i);
    pts.push([d, yPrev], [d, y], [d + L.depth, y]);
    yPrev = y;
  }
  pts.push([P.vip.d, yPrev]);
  return pts;
}
export function upperProfile() {
  const U = P.upper, F = P.fascia;
  const pts = [[F.d, F.y1], [U.d0, F.y1]];
  let yPrev = F.y1;
  for (let i = 0; i < U.rows; i++) {
    const d = rowFrontD(U, i), y = rowY(U, i);
    pts.push([d, yPrev], [d, y], [d + U.depth, y]);
    yPrev = y;
  }
  const dBack = rowFrontD(U, U.rows);
  pts.push([dBack, P.backWall.top]);
  return pts;
}

export const lowerTopY = () => rowY(P.lower, P.lower.rows - 1);

export function buildShell({ quality = 'pro' } = {}) {
  const hi = quality === 'pro';
  const S = hi ? 720 : 320; // samples around the bowl
  const F = P.facade, Rf = P.roof;
  const parts = {};

  // --- Concrete bowl ---------------------------------------------------------------
  const yLowTop = lowerTopY();
  const lower = sweep(lowerProfile(), S);
  const upper = sweep(upperProfile(), S);
  const soffit = sweep([[P.vip.d, P.fascia.y0], [P.fascia.d, P.fascia.y0]], S);
  parts.bowl = mergeGeometries([lower, upper, soffit], false);

  parts.glass = sweep([[P.vip.d, yLowTop], [P.vip.d, P.fascia.y0]], S, { uvScale: 1 });

  // LED ribbon on the upper-tier fascia. u = metres along the ring, v = 0..1
  parts.fascia = grid(S * 2, 1, (u, v) => {
    rr(u, P.fascia.d - 0.02, tmp);
    return [tmp.x, P.fascia.y0 + (P.fascia.y1 - P.fascia.y0) * v, tmp.z, u * perim(P.fascia.d), v];
  });

  // --- Facade crown: uniform bays by arc length at the column line -------------------
  const T = arcTable(0, 1, F.dCol, 4000);
  const perBay = hi ? 24 : 10;
  const NU = F.bays * perBay;
  const sOf = (q) => T.sAt(q * T.length);
  const xOf = (q) => { const f = (q * F.bays) % 1; return Math.abs(2 * f - 1); };
  const crownD = (x) => F.dCol + F.flare * (0.35 + 0.65 * x);

  parts.facade = grid(NU, hi ? 30 : 10, (q, v) => {
    const x = xOf(q), s = sOf(q);
    const yb = archEdge(x), yt = crownEdge(x);
    const ev = v * v * (3 - 2 * v) * 0.35 + v * 0.65;
    const y = yb + (yt - yb) * ev;
    const sag = 1.1 * Math.sin(Math.PI * v) * (1 - x) - 0.5 * Math.sin(Math.PI * v) * x;
    const d = F.dCol + F.flare * Math.pow(v, 1.4) * (0.35 + 0.65 * x) - sag;
    rr(s, d, tmp);
    return [tmp.x, y, tmp.z, q * F.bays, v];
  }, true);

  // Roof top membrane: from the inner ring outward to the crown, pleats grow toward the edge.
  parts.roofTop = grid(NU, hi ? 36 : 12, (q, t) => {
    const x = xOf(q), s = sOf(q);
    const d = Rf.dIn + (crownD(x) - Rf.dIn) * t;
    const e = t * t * (3 - 2 * t);
    const y = Rf.yInTop + (crownEdge(x) - Rf.yInTop) * (0.25 * t + 0.75 * e) - 0.6 * Math.sin(Math.PI * t) * (1 - x) * t;
    rr(s, d, tmp);
    return [tmp.x, y, tmp.z, q * F.bays, t * 6];
  });

  // Roof underside (seen from the stands): smooth, gently sloping outward.
  parts.roofUnder = grid(hi ? S : S / 2, hi ? 20 : 6, (u, t) => {
    const d = Rf.dIn + (Rf.dUnderEnd - Rf.dIn) * t;
    const y = Rf.yInUnder + (Rf.yUnderEnd - Rf.yInUnder) * t;
    rr(u, d, tmp);
    return [tmp.x, y, tmp.z, u * perim(d) * 0.1, t * 4];
  }, true);

  // Inner roof edge band (floodlight gantry face)
  parts.roofEdge = sweep([[Rf.dIn, Rf.yInUnder], [Rf.dIn, Rf.yInTop]], S, { flip: false });

  // Glazed concourse behind the arches, and the closing wall up to the roof.
  parts.concourse = grid(S, 1, (u, v) => {
    rr(u, P.concourse.d, tmp);
    return [tmp.x, P.concourse.h * v, tmp.z, u * perim(P.concourse.d), v];
  }, true);
  parts.closure = sweep([[P.concourse.d, P.concourse.h], [Rf.dUnderEnd, Rf.yUnderEnd]], S, { flip: true });
  // Closing ring between the back wall top and the roof underside.
  parts.bowl = mergeGeometries([parts.bowl, sweep([[rowFrontD(P.upper, P.upper.rows), P.backWall.top], [rowFrontD(P.upper, P.upper.rows) + 0.01, Rf.yUnderEnd + 0.9]], S)], false);

  // Plaza ring around the stadium
  parts.plaza = grid(S, hi ? 48 : 2, (u, t) => {
    const d = 30 + 70 * t;
    rr(u, d, tmp);
    return [tmp.x, 0.02, tmp.z, tmp.x / 6, tmp.z / 6];
  });

  // Columns under each bay junction
  {
    const geos = [];
    const proto = new THREE.CylinderGeometry(0.32, 0.55, F.spring + 0.6, hi ? 12 : 6, 1);
    proto.translate(0, (F.spring + 0.6) / 2, 0);
    for (let k = 0; k < F.bays; k++) {
      const s = sOf(k / F.bays);
      rr(s, F.dCol, tmp);
      const g = proto.clone();
      g.translate(tmp.x, 0, tmp.z);
      geos.push(g);
    }
    parts.columns = mergeGeometries(geos, false);
  }

  // Radial roof trusses under the membrane (one per bay) + two ring girders
  {
    const geos = [];
    const box = new THREE.BoxGeometry(0.45, 1.1, 1, 1, 1, hi ? 8 : 1);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), mid = new THREE.Vector3();
    const m = new THREE.Matrix4(), qn = new THREE.Quaternion(), sc = new THREE.Vector3();
    for (let k = 0; k < F.bays; k++) {
      const s = sOf(k / F.bays);
      rr(s, Rf.dIn + 0.3, tmp); a.set(tmp.x, Rf.yInUnder - 0.6, tmp.z);
      rr(s, Rf.dUnderEnd, tmp); b.set(tmp.x, Rf.yUnderEnd - 0.6, tmp.z);
      mid.addVectors(a, b).multiplyScalar(0.5);
      const len = a.distanceTo(b);
      const dir = b.clone().sub(a).normalize();
      const up = new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(up, dir).normalize();
      const up2 = new THREE.Vector3().crossVectors(dir, right);
      m.makeBasis(right, up2, dir);
      qn.setFromRotationMatrix(m);
      sc.set(1, 1, len);
      m.compose(mid, qn, sc);
      const g = box.clone(); g.applyMatrix4(m); geos.push(g);
    }
    for (const t of [0.04, 0.5]) {
      const d = Rf.dIn + (Rf.dUnderEnd - Rf.dIn) * t;
      const y = Rf.yInUnder + (Rf.yUnderEnd - Rf.yInUnder) * t - 0.9;
      geos.push(sweep([[d, y], [d, y + 0.6]], hi ? 360 : 160));
    }
    parts.trusses = mergeGeometries(geos.map((g) => { g.deleteAttribute('uv'); return g; }), false);
  }

  return parts;
}

/** Floodlight heads along the inner roof edge: returns array of {pos:[x,y,z], n:[nx,nz]} */
export function floodlightLayout(spacing = 1.6) {
  const Rf = P.roof;
  const T = arcTable(0, 1, Rf.dIn + 0.6, 2000);
  const n = Math.floor(T.length / spacing);
  const out = [];
  for (let k = 0; k < n; k++) {
    const s = T.sAt((k + 0.5) * spacing);
    rr(s, Rf.dIn + 0.6, tmp);
    out.push({ pos: [tmp.x, Rf.yInUnder - 0.45, tmp.z], n: [tmp.nx, tmp.nz] });
  }
  return out;
}
