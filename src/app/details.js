// Stadium details that make it read as a real, used building:
// aisle steps with safety nosing, handrails, painted row numbers, entrance portals with sector signs,
// upper-tier glass balustrade, players' tunnel, dugouts, corner flags, TV cameras and plaza flags.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { P, rr, rowFrontD, rowY } from '../core/geometry.js';
import { uzFlagTexture } from './textures.js';

const UP = new THREE.Vector3(0, 1, 0);
const tmp = {};
const perim = (d) => 4 * (P.HX - P.R) + 4 * (P.HZ - P.R) + 2 * Math.PI * (P.R + d);

/** Matrix for a box centred on the bowl curve at (s, d, y): local X = along the row, Z = outward. */
function frameAt(s, d, y, sx = 1, sy = 1, sz = 1) {
  rr(s, d, tmp);
  const n = new THREE.Vector3(tmp.nx, 0, tmp.nz), t = new THREE.Vector3(tmp.nz, 0, -tmp.nx);
  const m = new THREE.Matrix4().makeBasis(t, UP, n);
  m.scale(new THREE.Vector3(sx, sy, sz));
  m.setPosition(tmp.x, y, tmp.z);
  return m;
}
function atlas(labels, { cell = 128, cols = 8, bg = '#0c3b26', fg = '#ffffff', font = 'bold 74px Inter, "Segoe UI", Arial', plate = true } = {}) {
  const rows = Math.ceil(labels.length / cols);
  const c = document.createElement('canvas'); c.width = cols * cell; c.height = rows * cell * 0.5;
  const g = c.getContext('2d');
  labels.forEach((l, i) => {
    const x = (i % cols) * cell, y = Math.floor(i / cols) * cell * 0.5;
    if (plate) { g.fillStyle = typeof bg === 'function' ? bg(l) : bg; g.fillRect(x + 3, y + 3, cell - 6, cell * 0.5 - 6); }
    g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(l, x + cell / 2, y + cell * 0.25 + 2);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { tex: t, uv: (i) => { const u0 = (i % cols) / cols, v1 = 1 - Math.floor(i / cols) / rows; return [u0, v1 - 1 / rows, u0 + 1 / cols, v1]; } };
}
/** A quad (w × h) facing local -Z (toward the pitch) transformed by m, with uv rect. */
function quad(m, w, h, [u0, v0, u1, v1]) {
  const g = new THREE.PlaneGeometry(w, h); g.rotateY(Math.PI);
  const uv = g.attributes.uv; uv.setXY(0, u0, v1); uv.setXY(1, u1, v1); uv.setXY(2, u0, v0); uv.setXY(3, u1, v0);
  g.applyMatrix4(m); return g;
}

export function buildDetails(layout, { concrete, uniforms, quality = 'pro' }) {
  const group = new THREE.Group(); group.name = 'details';
  const hi = quality === 'pro';
  const M = {
    step: concrete,
    yellow: new THREE.MeshStandardMaterial({ color: 0xf2c200, roughness: 0.6 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xc9ced3, metalness: 0.9, roughness: 0.28 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.9 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf1f1ee, roughness: 0.5 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xbfd8e6, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }),
    poly: new THREE.MeshStandardMaterial({ color: 0xd9eef7, metalness: 0.1, roughness: 0.1, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }),
  };

  // ---------- aisles: half-steps, safety nosing, handrails, row numbers ----------
  const aisleW = P.seat.aisle - 0.1;
  const stepGeos = [], noseGeos = [], railGeos = [], numGeos = [];
  const nums = atlas(Array.from({ length: 22 }, (_, i) => String(i + 1)), { cell: 96, cols: 11, bg: 'rgba(0,0,0,0)', fg: '#f4f4f0', font: 'bold 40px Inter, "Segoe UI", Arial', plate: false });
  const box = new THREE.BoxGeometry(1, 1, 1);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, hi ? 8 : 5);
  const segment = (a, b, r) => { // cylinder from a to b
    const g = cyl.clone(); const len = a.distanceTo(b);
    const q = new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize());
    g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(r, len, r)));
    return g;
  };
  const aisles = [];
  for (const sec of layout.sections) aisles.push({ s: sec.s0, tier: sec.tier, secA: sec });
  for (const a of aisles) {
    const T = P[a.tier];
    const railPts = [];
    for (let r = 0; r < T.rows; r++) {
      const d = rowFrontD(T, r), y = rowY(T, r), yPrev = r ? rowY(T, r - 1) : (a.tier === 'lower' ? 0.9 : P.fascia.y1);
      const dPrevMid = r ? rowFrontD(T, r - 1) + T.depth / 2 : d - T.depth / 2;
      const hh = (y - yPrev) / 2;
      // half step on the back half of the row below
      const dm = (dPrevMid + d) / 2;
      stepGeos.push(box.clone().applyMatrix4(frameAt(a.s, dm, yPrev + hh / 2, aisleW, hh, d - dPrevMid)));
      // yellow nosing on both step edges
      noseGeos.push(box.clone().applyMatrix4(frameAt(a.s, dPrevMid + 0.03, yPrev + hh + 0.006, aisleW, 0.014, 0.06)));
      noseGeos.push(box.clone().applyMatrix4(frameAt(a.s, d + 0.03, y + 0.006, aisleW, 0.014, 0.06)));
      // painted row number on the riser, either side of the aisle
      // on the upper riser inside the aisle, near both edges (visible from the pitch and the aisle)
      for (const side of [-1, 1]) {
        const ds = (side * (aisleW / 2 - 0.2)) / perim(d);
        numGeos.push(quad(frameAt(a.s + ds, d - 0.012, yPrev + hh * 1.5), 0.24, Math.min(0.17, hh * 0.85), nums.uv(r)));
      }
      railPts.push(new THREE.Vector3().copy((rr(a.s, d + 0.18, tmp), new THREE.Vector3(tmp.x, y + 0.95, tmp.z))));
    }
    // centre handrail with posts every third row
    for (let k = 0; k < railPts.length - 1; k++) railGeos.push(segment(railPts[k], railPts[k + 1], 0.024));
    for (let k = 0; k < railPts.length; k += 3) railGeos.push(segment(railPts[k], railPts[k].clone().setY(railPts[k].y - 0.95), 0.022));
  }
  const add = (geos, mat, name) => { if (!geos.length) return null; const m = new THREE.Mesh(mergeGeometries(geos.map((g) => { g.deleteAttribute('uv'); return g; }), false), mat); m.name = name; group.add(m); return m; };
  add(stepGeos, M.step, 'aisle-steps');
  add(noseGeos, M.yellow, 'nosing');
  add(railGeos, M.steel, 'handrails');
  { const m = new THREE.Mesh(mergeGeometries(numGeos, false), new THREE.MeshStandardMaterial({ map: nums.tex, transparent: true, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.name = 'row-numbers'; group.add(m); }

  // ---------- entrance portals with sector signs ----------
  {
    const codes = layout.sections.map((s) => s.id);
    const signs = atlas(codes, { bg: (l) => (+l[0] <= 4 ? '#0b5a34' : '#13306e') });
    const frameG = [], holeG = [], signG = [];
    const yLow = rowY(P.lower, P.lower.rows - 1), dBack = rowFrontD(P.upper, P.upper.rows);
    layout.sections.forEach((s, i) => {
      const sm = (s.s0 + s.s1) / 2;
      const lower = s.tier === 'lower';
      const d = lower ? P.vip.d - 0.03 : dBack - 0.03, y0 = lower ? yLow : rowY(P.upper, P.upper.rows - 1);
      const W = 2.6, H = 2.5;
      holeG.push(quad(frameAt(sm, d - 0.01, y0 + H / 2), W, H, [0, 0, 1, 1]));
      for (const [ox, oy, w, h] of [[-W / 2 - 0.12, H / 2, 0.24, H + 0.24], [W / 2 + 0.12, H / 2, 0.24, H + 0.24], [0, H + 0.12, W + 0.48, 0.24]]) {
        frameG.push(box.clone().applyMatrix4(frameAt(sm + ox / perim(d), d - 0.1, y0 + oy, w, h, 0.2)));
      }
      signG.push(quad(frameAt(sm, d - 0.06, y0 + H + 0.75), 1.5, 0.75, signs.uv(i)));
    });
    // dark tunnel mouth with a warm glow from the concourse behind
    const hc = document.createElement('canvas'); hc.width = 64; hc.height = 128; const hg = hc.getContext('2d');
    const gr = hg.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#000'); gr.addColorStop(0.55, '#140c06'); gr.addColorStop(1, '#5a3a1c');
    hg.fillStyle = gr; hg.fillRect(0, 0, 64, 128);
    const holeTex = new THREE.CanvasTexture(hc); holeTex.colorSpace = THREE.SRGBColorSpace;
    const hole = new THREE.Mesh(mergeGeometries(holeG, false), new THREE.MeshBasicMaterial({ map: holeTex, fog: true, polygonOffset: true, polygonOffsetFactor: -3 }));
    hole.name = 'portals'; group.add(hole);
    add(frameG, M.white, 'portal-frames');
    const sm = new THREE.MeshStandardMaterial({ map: signs.tex, emissive: 0xffffff, emissiveMap: signs.tex, emissiveIntensity: 0.35, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -3 });
    const sign = new THREE.Mesh(mergeGeometries(signG, false), sm); sign.name = 'sector-signs'; group.add(sign);
  }

  // ---------- upper-tier glass balustrade with steel top rail ----------
  {
    const S = hi ? 480 : 240, dG = P.fascia.d + 0.25, y0 = P.fascia.y1, y1 = P.fascia.y1 + 1.05;
    const pos = [], idx = [];
    for (let i = 0; i <= S; i++) { rr(i / S, dG, tmp); pos.push(tmp.x, y0, tmp.z, tmp.x, y1, tmp.z); }
    for (let i = 0; i < S; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const glass = new THREE.Mesh(g, M.glass); glass.renderOrder = 3; glass.name = 'balustrade'; group.add(glass);
    const rail = [];
    for (let i = 0; i < S; i++) {
      rr(i / S, dG, tmp); const a = new THREE.Vector3(tmp.x, y1 + 0.03, tmp.z);
      rr((i + 1) / S, dG, tmp); const b = new THREE.Vector3(tmp.x, y1 + 0.03, tmp.z);
      rail.push(segment(a, b, 0.035));
    }
    add(rail, M.steel, 'balustrade-rail');
  }

  // ---------- players' tunnel (main stand, halfway line) ----------
  {
    const zF = P.HZ, L = 7.5, R = 1.45;
    const g = new THREE.Group(); g.name = 'players-tunnel';
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(R, R, L, 24, 1, true, -Math.PI / 2, Math.PI), new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.55, side: THREE.DoubleSide }));
    tube.rotation.x = -Math.PI / 2; tube.position.set(0, 0, zF - L / 2); g.add(tube);
    const ribs = [];
    for (let k = 0; k <= 9; k++) { const t = new THREE.TorusGeometry(R + 0.03, 0.05, 6, 24, Math.PI); t.translate(0, 0, zF - (k / 9) * L); ribs.push(t); }
    g.add(new THREE.Mesh(mergeGeometries(ribs, false), M.steel));
    const mouth = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.7), M.dark); mouth.position.set(0, 1.35, zF - 0.02); mouth.rotation.y = Math.PI; g.add(mouth);
    // concrete housing over the tunnel where the first rows were removed
    const yTop = rowY(P.lower, 3) + 0.05, dTop = rowFrontD(P.lower, 4);
    const house = new THREE.Mesh(new THREE.BoxGeometry(4.6, yTop, dTop), M.step); house.position.set(0, yTop / 2, zF + dTop / 2); g.add(house);
    group.add(g);
  }

  // ---------- dugouts and fourth official ----------
  {
    for (const [cx, col] of [[-9.5, 0x1d4ed8], [9.5, 0xb91c1c]]) {
      const g = new THREE.Group(); g.position.set(cx, 0, 41.2);
      const len = 11, dep = 2.2, h = 2.25;
      const back = new THREE.Mesh(new THREE.BoxGeometry(len, h, 0.12), M.dark); back.position.set(0, h / 2, dep / 2); g.add(back);
      for (const sx of [-1, 1]) { const side = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, dep), M.poly); side.position.set(sx * len / 2, h / 2, 0); g.add(side); }
      const rg = new THREE.CylinderGeometry(dep, dep, len, 20, 1, true, Math.PI / 2, Math.PI / 2);
      rg.rotateZ(Math.PI / 2); rg.scale(1, 0.55, 1); rg.translate(0, h - 0.55 * dep, dep / 2); // curved canopy: high at the back, down to the front
      g.add(new THREE.Mesh(rg, M.poly));
      const seatM = new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 });
      const seatG = [];
      for (let row = 0; row < 2; row++) for (let i = 0; i < 13; i++) {
        const pan = new THREE.BoxGeometry(0.46, 0.08, 0.46); pan.translate(-len / 2 + 0.55 + i * 0.76, 0.45 + row * 0.35, 0.55 - row * 0.75); seatG.push(pan);
        const bk = new THREE.BoxGeometry(0.46, 0.55, 0.08); bk.translate(-len / 2 + 0.55 + i * 0.76, 0.75 + row * 0.35, 0.78 - row * 0.75); seatG.push(bk);
      }
      g.add(new THREE.Mesh(mergeGeometries(seatG, false), seatM));
      const step = new THREE.Mesh(new THREE.BoxGeometry(len, 0.35, 0.8), M.step); step.position.set(0, 0.175, -0.2 + 0.75); g.add(step);
      group.add(g);
    }
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 0.7), M.white); desk.position.set(0, 0.4, 39.5); group.add(desk);
  }

  // ---------- corner flags ----------
  {
    const fc = document.createElement('canvas'); fc.width = 64; fc.height = 48; const fg = fc.getContext('2d');
    fg.fillStyle = '#ffd400'; fg.fillRect(0, 0, 64, 48); fg.fillStyle = '#e11d48'; fg.beginPath(); fg.moveTo(0, 0); fg.lineTo(64, 48); fg.lineTo(0, 48); fg.fill();
    const flagM = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(fc), side: THREE.DoubleSide, roughness: 0.9 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 6), M.white); pole.position.set(sx * P.pitch.L / 2, 0.75, sz * P.pitch.W / 2); group.add(pole);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.32), flagM); flag.position.set(sx * P.pitch.L / 2 + 0.23 * -sx, 1.33, sz * P.pitch.W / 2); group.add(flag);
    }
  }

  // ---------- TV cameras (tripods at pitch level, main gantry on the west fascia) ----------
  {
    const camG = [];
    const rig = (x, z, yaw, y = 0) => {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, yaw), new THREE.Vector3(1, 1, 1));
      const parts = [];
      for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; parts.push(segment(new THREE.Vector3(Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45), new THREE.Vector3(0, 1.35, 0), 0.02)); }
      const body = new THREE.BoxGeometry(0.32, 0.34, 0.6); body.translate(0, 1.55, 0); parts.push(body);
      const lens = new THREE.CylinderGeometry(0.1, 0.13, 0.5, 10); lens.rotateX(Math.PI / 2); lens.translate(0, 1.58, -0.5); parts.push(lens);
      camG.push(...parts.map((p) => { const q = p.index ? p.toNonIndexed() : p; q.deleteAttribute('uv'); return q.applyMatrix4(m); }));
    };
    // inside the ad boards (pitch side) so no camera blocks a spectator's view
    rig(-55.5, 10, -Math.PI / 2); rig(55.5, -10, Math.PI / 2); rig(-40, 36.3, 0); rig(40, 36.3, 0); rig(-20, -36.3, Math.PI); rig(20, -36.3, Math.PI);
    // main camera gantry on the west upper-tier fascia
    rr(0, P.fascia.d + 0.3, tmp); rig(tmp.x - 1.2, tmp.z, 0, P.fascia.y1); rig(tmp.x + 1.2, tmp.z, 0, P.fascia.y1);
    const camM = new THREE.MeshStandardMaterial({ color: 0x1b1d21, metalness: 0.5, roughness: 0.45 });
    group.add(new THREE.Mesh(mergeGeometries(camG, false), camM));
  }

  // ---------- Uzbekistan flags on the plaza (waving) ----------
  const flagMat = (() => {
    const t = uzFlagTexture();
    const m = new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.85 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uniforms.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float w = uv.x; float ph = float(gl_InstanceID) * 1.7;
          transformed.z += sin(w * 7.0 - uTime * 3.2 + ph) * 0.22 * w + sin(w * 13.0 - uTime * 5.0 + ph) * 0.05 * w;
          transformed.y -= w * w * 0.25;`);
    };
    return m;
  })();
  {
    const n = 14, poles = [], flagG = new THREE.PlaneGeometry(3, 1.5, 24, 6); flagG.translate(1.5, 0, 0);
    const flags = new THREE.InstancedMesh(flagG, flagMat, n);
    for (let i = 0; i < n; i++) {
      const s = (i - (n - 1) / 2) * 0.0105; // along the main (west) plaza
      rr(s, 64, tmp);
      const p = new THREE.Vector3(tmp.x, 0, tmp.z);
      poles.push(segment(p, p.clone().setY(14), 0.07));
      const m = new THREE.Matrix4().compose(new THREE.Vector3(tmp.x, 13.1, tmp.z), new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-tmp.nz, tmp.nx) + 0.4), new THREE.Vector3(1, 1, 1));
      flags.setMatrixAt(i, m);
    }
    add(poles, M.steel, 'flagpoles');
    flags.name = 'flags'; group.add(flags);
  }

  return group;
}
