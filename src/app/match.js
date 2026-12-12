// Live match director: the home side (Uzbekistan) plays a 4-3-3 against a 4-2-3-1,
// builds attacks with scripted passing moves, scores, celebrates, and the opponent kicks off again.
// Off-ball players keep a moving team shape; the nearest defender presses the ball.
import * as THREE from 'three';
import { createFigures, Pose, SKIN, HAIR } from './figures.js';

// shirt numbers by role
const NUMBERS = { GK: 1, RB: 2, LB: 3, RCB: 4, LCB: 5, CDM: 6, DM1: 6, RW: 7, RAM: 7, RCM: 8, DM2: 8, ST: 9, LCM: 10, AM: 10, LW: 11, LAM: 11 };

const GOAL_X = 52.5;
const H_HOME = { GK: [-48, 0], RB: [-27, 22], RCB: [-33, 8], LCB: [-33, -8], LB: [-27, -22], CDM: [-18, 0], RCM: [-9, 12], LCM: [-9, -12], RW: [3, 25], ST: [5, 0], LW: [3, -25] };
const A_HOME = { GK: [49.5, 0], RB: [33, -22], RCB: [37, -8], LCB: [37, 8], LB: [33, 22], DM1: [27, -7], DM2: [27, 7], RAM: [17, -20], AM: [15, 0], LAM: [17, 20], ST: [5, 0] };
// kickoff positions: everyone in their own half
// (the defending side stays outside the centre circle at kickoff)
const H_KICK = { GK: [-48, 0], RB: [-22, 22], RCB: [-28, 8], LCB: [-28, -8], LB: [-22, -22], CDM: [-9.6, -3], RCM: [-7, 9.5], LCM: [-7, -9.5], RW: [-2.5, 24], ST: [-1.5, 10.2], LW: [-2.5, -24] };
const A_KICK = { ...A_HOME, ST: [0.4, 0], AM: [3, -6], DM1: [11, -5], DM2: [11, 5] };

// ---- attacking moves (spots are [x, z]; +x is the opponent goal, +z the main-stand side) ----
const SEQS = [
  { // 1) build from the keeper, right flank, low cut-back, first-time finish
    start: 'H.GK', ball: [-47.2, 0], kickoff: false,
    acts: [
      { k: 'pass', from: 'H.GK', to: 'H.RCB', spot: [-37, 10], dur: 1.5 },
      { k: 'pass', from: 'H.RCB', to: 'H.CDM', spot: [-23, 3], dur: 1.25 },
      { k: 'pass', from: 'H.CDM', to: 'H.RCM', spot: [-7, 14], dur: 1.3 },
      { k: 'dribble', who: 'H.RCM', spot: [3, 13], dur: 1.3 },
      { k: 'pass', from: 'H.RCM', to: 'H.RW', spot: [24, 28], dur: 1.7, loft: 1.6 },
      { k: 'dribble', who: 'H.RW', spot: [40, 26], dur: 2.0 },
      { k: 'pass', from: 'H.RW', to: 'H.ST', spot: [44.5, 3], dur: 0.95 },
      { k: 'shot', from: 'H.ST', target: [53.3, -2.4, 0.5], dur: 0.42 },
    ],
    runs: [{ at: 3, who: 'H.RW', spot: [18, 27] }, { at: 3, who: 'H.ST', spot: [32, 3] }, { at: 5, who: 'H.ST', spot: [42, 4] }, { at: 4, who: 'H.LW', spot: [40, -11] }, { at: 4, who: 'H.RB', spot: [28, 31] }, { at: 5, who: 'H.LCM', spot: [33, -4] }],
  },
  { // 2) kickoff, CDM intercepts, wall pass with the striker, through ball, finish
    start: 'A.ST', ball: [0, 0], kickoff: true,
    acts: [
      { k: 'pass', from: 'A.ST', to: 'A.DM2', spot: [10, 4], dur: 1.1 },
      { k: 'pass', from: 'A.DM2', to: 'H.CDM', spot: [3, -8], dur: 1.2 },
      { k: 'pass', from: 'H.CDM', to: 'H.ST', spot: [16, -1], dur: 1.1 },
      { k: 'pass', from: 'H.ST', to: 'H.LW', spot: [22, -16], dur: 0.9 },
      { k: 'pass', from: 'H.LW', to: 'H.ST', spot: [38, -2], dur: 1.45 },
      { k: 'dribble', who: 'H.ST', spot: [45, -1], dur: 0.95 },
      { k: 'shot', from: 'H.ST', target: [53.3, 2.6, 0.35], dur: 0.4 },
    ],
    runs: [{ at: 0, who: 'H.CDM', spot: [1, -7] }, { at: 0, who: 'H.ST', spot: [9, 3] }, { at: 2, who: 'H.LW', spot: [19, -17] }, { at: 3, who: 'H.ST', spot: [32, -2], speed: 9 }, { at: 3, who: 'H.RW', spot: [40, 12] }, { at: 3, who: 'H.RCM', spot: [30, 8] }],
  },
  { // 3) kickoff, RCM intercepts, right side combination, striker finishes high
    start: 'A.ST', ball: [0, 0], kickoff: true,
    acts: [
      { k: 'pass', from: 'A.ST', to: 'A.DM1', spot: [10, -4], dur: 1.1 },
      { k: 'pass', from: 'A.DM1', to: 'H.RCM', spot: [4, 9], dur: 1.2 },
      { k: 'pass', from: 'H.RCM', to: 'H.RW', spot: [14, 25], dur: 1.3 },
      { k: 'dribble', who: 'H.RW', spot: [28, 24], dur: 1.5 },
      { k: 'pass', from: 'H.RW', to: 'H.RCM', spot: [30, 12], dur: 1.0 },
      { k: 'pass', from: 'H.RCM', to: 'H.ST', spot: [41, 1], dur: 0.9 },
      { k: 'shot', from: 'H.ST', target: [53.3, -2.9, 1.9], dur: 0.42 },
    ],
    runs: [{ at: 0, who: 'H.RCM', spot: [2, 8] }, { at: 1, who: 'H.RW', spot: [11, 25] }, { at: 2, who: 'H.RCM', spot: [26, 13] }, { at: 3, who: 'H.ST', spot: [36, 2] }, { at: 4, who: 'H.LW', spot: [40, -9] }],
  },
  { // 4) kickoff, LCM intercepts, left wing, one-two, curler into the top corner
    start: 'A.ST', ball: [0, 0], kickoff: true,
    acts: [
      { k: 'pass', from: 'A.ST', to: 'A.DM2', spot: [10, 4], dur: 1.1 },
      { k: 'pass', from: 'A.DM2', to: 'H.LCM', spot: [3, -9], dur: 1.2 },
      { k: 'pass', from: 'H.LCM', to: 'H.LW', spot: [12, -26], dur: 1.5, loft: 1.2 },
      { k: 'dribble', who: 'H.LW', spot: [27, -23], dur: 1.6 },
      { k: 'pass', from: 'H.LW', to: 'H.LCM', spot: [30, -9], dur: 1.0 },
      { k: 'dribble', who: 'H.LCM', spot: [33, -6], dur: 0.7 },
      { k: 'shot', from: 'H.LCM', target: [53.3, 2.9, 2.1], dur: 0.75, curve: 2.5 },
    ],
    runs: [{ at: 0, who: 'H.LCM', spot: [1, -8] }, { at: 1, who: 'H.LW', spot: [9, -25] }, { at: 2, who: 'H.LCM', spot: [24, -10] }, { at: 3, who: 'H.ST', spot: [40, 3] }, { at: 3, who: 'H.RW', spot: [38, 15] }],
  },
];

const clamp = THREE.MathUtils.clamp;
const easeOut = (t) => 1 - (1 - t) * (1 - t);

// passing network for patient build-up play (who looks for whom)
const NET = {
  GK: ['RCB', 'LCB', 'RCB', 'LCB', 'CDM'], RCB: ['LCB', 'RB', 'CDM', 'RB', 'GK', 'LB'], LCB: ['RCB', 'LB', 'CDM', 'LB', 'GK', 'RB'],
  RB: ['RCB', 'RCM', 'RW', 'CDM'], LB: ['LCB', 'LCM', 'LW', 'CDM'], CDM: ['RCB', 'LCB', 'RCM', 'LCM', 'RB', 'LB'],
  RCM: ['CDM', 'RB', 'RW', 'LCM', 'ST'], LCM: ['CDM', 'LB', 'LW', 'RCM', 'ST'], RW: ['RCM', 'RB', 'ST', 'CDM'], LW: ['LCM', 'LB', 'ST', 'CDM'], ST: ['RCM', 'LCM', 'CDM'],
};
const BUILD_SECONDS = 40;   // patient possession before the final move → about one goal a minute

export function createMatch({ kits, onGoal = () => {}, onAttack = () => {} } = {}) {
  const group = new THREE.Group(); group.name = 'match';
  const people = [];
  const byId = {};
  let rs = 5; const rand = () => ((rs = Math.imul(rs ^ (rs >>> 15), 0x2c1b3c6d) + 0x9e3779b9 >>> 0) / 4294967296);
  for (const [team, home] of [['H', H_HOME], ['A', A_HOME]]) {
    for (const role of Object.keys(home)) {
      const p = { id: `${team}.${role}`, team, role, x: home[role][0], z: home[role][1], vx: 0, vz: 0, yaw: team === 'H' ? Math.PI / 2 : -Math.PI / 2, ph: rand() * 6, kickT: -1, skin: SKIN[Math.floor(rand() * SKIN.length)], k: people.length };
      people.push(p); byId[p.id] = p;
    }
  }
  for (const r of ['REF', 'AR1', 'AR2']) { const p = { id: r, team: 'R', role: r, x: 0, z: r === 'AR1' ? 35.5 : r === 'AR2' ? -35.5 : -8, vx: 0, vz: 0, yaw: 0, ph: 0, kickT: -1, skin: SKIN[Math.floor(rand() * SKIN.length)], k: people.length }; people.push(p); byId[p.id] = p; }
  const figs = createFigures(people.length);
  group.add(figs.group);

  const ballTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#16181c'; for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(8 + i * 16, 16 + (i % 2) * 30, 7, 0, 7); g.fill(); } return new THREE.CanvasTexture(c); })();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 12), new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.35 }));
  group.add(ball);
  const ballShadow = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  ballShadow.rotation.x = -Math.PI / 2; group.add(ballShadow);

  function setKits(k) {
    for (const p of people) {
      const kit = p.team === 'R' ? { shirt: '#facc15', shorts: '#111111', socks: '#111111' }
        : p.role === 'GK' ? { shirt: k[p.team === 'H' ? 'home' : 'away'].gk, shorts: '#111827', socks: k[p.team === 'H' ? 'home' : 'away'].gk, longSleeves: true }
          : k[p.team === 'H' ? 'home' : 'away'];
      p.hair ??= rand() < 0.1 ? null : HAIR[Math.floor(rand() * HAIR.length)];
      figs.setColors(p.k, kit, p.skin, p.hair);
      figs.setNumber(p.k, p.team === 'R' ? 0 : NUMBERS[p.role] || 0);
    }
    figs.commitColors();
  }
  setKits(kits);

  // ---------------- state ----------------
  const st = { seq: 0, phase: 'pre', t: 0, act: -1, actT: 0, holder: null, ball: new THREE.Vector3(-47.2, 0.11, 0), bFrom: new THREE.Vector3(), bTo: new THREE.Vector3(), spin: 0, script: {}, score: [0, 0], scorer: null, gkDive: null, shotZ: 0 };
  function startSeq(i, { teleport = false } = {}) {
    const s = SEQS[i]; st.seq = i; st.phase = 'pre'; st.t = 0; st.act = -1; st.script = {}; st.scorer = null; st.gkDive = null;
    st.holder = byId[s.start]; st.ball.set(s.ball[0], 0.11, s.ball[1]);
    // prefix (kickoff + interception), then ~40 s of generated possession, then the scripted final move
    const prefix = s.kickoff ? s.acts.slice(0, 2) : [];
    const final = s.acts.slice(2);
    let cur = (s.kickoff ? s.acts[1].to : s.start).split('.')[1];
    const goalRole = final[0].from.split('.')[1];
    const build = []; let est = 0, prev = null;
    while (est < BUILD_SECONDS) {
      if (cur !== 'GK' && rand() < 0.55) { build.push({ k: 'dribble', who: 'H.' + cur, dyn: true }); est += 1.6; }
      const opts = NET[cur].filter((r) => r !== prev || rand() < 0.15);
      const nxt = opts[Math.floor(rand() * opts.length)];
      build.push({ k: 'pass', from: 'H.' + cur, to: 'H.' + nxt, dyn: true }); est += 1.7;
      prev = cur; cur = nxt;
    }
    // shortest passing route to whoever starts the final move
    if (cur !== goalRole) {
      const q = [[cur]], seen = new Set([cur]); let path = null;
      while (q.length && !path) { const pth = q.shift(); for (const n of NET[pth[pth.length - 1]]) { if (seen.has(n)) continue; const np = [...pth, n]; if (n === goalRole) { path = np; break; } seen.add(n); q.push(np); } }
      for (let k = 1; k < path.length; k++) build.push({ k: 'pass', from: 'H.' + path[k - 1], to: 'H.' + path[k], dyn: true });
    }
    if (goalRole !== 'GK') build.push({ k: 'dribble', who: 'H.' + goalRole, dyn: true });
    st.acts = [...prefix, ...build, ...final];
    st.finalStart = prefix.length + build.length;
    st.runs = s.runs.map((r) => ({ ...r, at: r.at < 2 ? (s.kickoff ? r.at : -1) : r.at - 2 + st.finalStart }));
    st.attacking = false;
    if (teleport) for (const p of people) { const pos = posFor(p, true); p.x = pos[0]; p.z = pos[1]; }
  }

  // team-shape target for a player
  function posFor(p, kickoffSetup = false) {
    const s = SEQS[st.seq], b = st.ball;
    if (p.team === 'R') {
      if (p.role === 'REF') return [clamp(b.x - 9, -40, 40), clamp(b.z * 0.5 - 9, -28, 20)];
      return [clamp(b.x, p.role === 'AR1' ? 0 : -45, p.role === 'AR1' ? 45 : 0) * 0.9 + (p.role === 'AR1' ? 4 : -4), p.role === 'AR1' ? 35.6 : -35.6];
    }
    if (st.phase === 'reset') { const h = (p.team === 'H' ? H_KICK : A_KICK)[p.role]; return [h[0], h[1]]; }
    if ((st.phase === 'pre' && s.kickoff) || kickoffSetup && s.kickoff) {
      const h = (p.team === 'H' ? H_KICK : A_KICK)[p.role]; return [h[0], h[1]];
    }
    if (p.team === 'H') {
      const h = H_HOME[p.role];
      const dx = clamp(b.x * 0.55 + 6, -6, 28) * (p.role === 'GK' ? 0.2 : 1);
      return [clamp(h[0] + dx, -50, 46), h[1] * 0.92 + b.z * 0.22];
    }
    const h = A_HOME[p.role];
    if (p.role === 'GK') return [49.6, clamp(b.z * 0.18, -3, 3)];
    const dx = clamp(b.x * 0.35 - 3, -10, 9);
    return [clamp(h[0] + dx, -40, 47), h[1] * 0.82 + b.z * 0.3];
  }

  function beginAct() {
    st.act++; st.actT = 0;
    for (const r of st.runs) if (r.at === st.act) st.script[r.who] = { spot: r.spot, speed: r.speed || 7.5 };
    if (st.act === st.finalStart && !st.attacking) { st.attacking = true; onAttack(true); }
    const a = st.acts[st.act];
    if (!a) return;
    if (a.dyn && a.k === 'pass') { // pass into where the teammate is in the team shape
      const rec = byId[a.to], sp = posFor(rec);
      let x = sp[0] + (rand() - 0.5) * 5, z = sp[1] + (rand() - 0.5) * 5;
      let dx = x - st.ball.x, dz = z - st.ball.z, d = Math.hypot(dx, dz);
      if (d < 9) { x = st.ball.x + (dx / (d || 1)) * 9; z = st.ball.z + (dz / (d || 1)) * 9; d = 9; }
      a.spot = [clamp(x, -49, 46), clamp(z, -31.5, 31.5)];
      d = Math.hypot(a.spot[0] - st.ball.x, a.spot[1] - st.ball.z);
      a.dur = clamp(d / 12.5 + 0.45, 0.9, 2.8);
      a.loft = d > 30 ? 1.2 + (d - 30) * 0.07 : 0;
    } else if (a.dyn && a.k === 'dribble') { // carry the ball forward a few metres
      const p = byId[a.who];
      a.spot = [clamp(p.x + 2 + rand() * 4, -46, 38), clamp(p.z + (rand() - 0.5) * 4 - p.z * 0.06, -31, 31)];
      a.dur = 1.0 + rand() * 1.3;
    }
    if (a.k === 'pass' || a.k === 'shot') {
      const kicker = byId[a.from]; kicker.kickT = 0; st.holder = null;
      const tgt = a.k === 'shot' ? a.target : [a.spot[0], 0.11, a.spot[1]];
      kicker.yaw = Math.atan2(tgt[0] - kicker.x, (a.k === 'shot' ? tgt[1] : tgt[2]) - kicker.z);
      st.bFrom.copy(st.ball);
      if (a.k === 'shot') { st.bTo.set(tgt[0], tgt[2], tgt[1]); st.shotZ = tgt[1]; const gk = byId['A.GK']; st.gkDive = { t: 0, dir: Math.sign(tgt[1] - gk.z) || 1 }; st.scorer = kicker; }
      else {
        st.bTo.set(a.spot[0], 0.11, a.spot[1]);
        const rec = byId[a.to], dist = Math.hypot(rec.x - a.spot[0], rec.z - a.spot[1]);
        st.script[a.to] = { spot: a.spot, speed: clamp((dist / a.dur) * 1.15, 4, 10) };
      }
    } else if (a.k === 'dribble') {
      const p = byId[a.who]; st.holder = p; st.bFrom.set(p.x, 0, p.z); st.bTo.set(a.spot[0], 0, a.spot[1]);
    }
  }

  function update(t, dt) {
    dt = Math.min(dt, 0.05);
    st.t += dt;
    const s = SEQS[st.seq];
    // ---------- phase logic ----------
    if (st.phase === 'pre' && st.t > (s.kickoff ? 2.8 : 1.6)) { st.phase = 'play'; st.t = 0; beginAct(); }
    if (st.phase === 'play') {
      const a = st.acts[st.act];
      st.actT += dt;
      if (a) {
        const f = clamp(st.actT / a.dur, 0, 1);
        if (a.k === 'pass') {
          const e = easeOut(f);
          st.ball.lerpVectors(st.bFrom, st.bTo, e);
          st.ball.y = 0.11 + (a.loft ? 4 * a.loft * f * (1 - f) : 0);
          st.spin += dt * 18;
        } else if (a.k === 'shot') {
          st.ball.lerpVectors(st.bFrom, st.bTo, f);
          if (a.curve) st.ball.z += Math.sin(f * Math.PI) * a.curve * 0.6;
          st.spin += dt * 40;
        } else if (a.k === 'dribble') {
          const p = st.holder; const e = f;
          const nx = st.bFrom.x + (st.bTo.x - st.bFrom.x) * e, nz = st.bFrom.z + (st.bTo.z - st.bFrom.z) * e;
          p.vx = (nx - p.x) / Math.max(dt, 1e-4); p.vz = (nz - p.z) / Math.max(dt, 1e-4); p.x = nx; p.z = nz;
          const dir = Math.atan2(st.bTo.x - st.bFrom.x, st.bTo.z - st.bFrom.z); p.yaw = dir;
          const touch = 0.55 + 0.35 * Math.abs(Math.sin(st.actT * 4.2));
          st.ball.set(p.x + Math.sin(dir) * touch, 0.11, p.z + Math.cos(dir) * touch);
          st.spin += dt * 10;
        }
        if (f >= 1) {
          if (a.k === 'pass') { const rec = byId[a.to]; st.holder = rec; delete st.script[a.to]; rec.yaw = Math.atan2(GOAL_X - rec.x, -rec.z * 0.2); }
          if (a.k === 'shot') { st.phase = 'goal'; st.t = 0; st.bFrom.copy(st.ball); st.score[0]++; st.joiners = new Set(people.filter((q) => q.team === 'H' && q.role !== 'GK' && Math.hypot(q.x - st.scorer.x, q.z - st.scorer.z) < 36).map((q) => q.id)); st.attacking = false; onAttack(false); onGoal({ score: st.score.slice(), scorer: st.scorer }); }
          else beginAct();
        }
      }
    }
    if (st.phase === 'goal') { // ball hits the net and drops
      const f = clamp(st.t / 0.5, 0, 1);
      st.ball.set(st.bFrom.x + 1.3 * f, Math.max(0.11, st.bFrom.y * (1 - f) + 0.2 * f - f * f * 0.3), st.bFrom.z * (1 - f * 0.1));
      if (st.t > 0.6) { st.phase = 'celebrate'; st.t = 0; }
    }
    if (st.phase === 'celebrate' && st.t > 8.5) { st.phase = 'reset'; st.t = 0; st.ball.set(0, 0.11, 0); }
    if (st.phase === 'reset' && st.t > 6) { startSeq(1 + (st.seq % (SEQS.length - 1))); }

    // ---------- players ----------
    const b = st.ball;
    // nearest opponents press the ball when the home side has it
    let press = [], holderTeam = st.holder?.team;
    if (st.phase === 'play' && holderTeam === 'H') {
      press = people.filter((p) => p.team === 'A' && p.role !== 'GK').sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z)).slice(0, 2);
    }
    const scorer = st.scorer;
    const corner = scorer ? [GOAL_X - 3, Math.sign(scorer.z || 1) * 28] : [45, 25];
    for (const p of people) {
      let tx, tz, cap = 4.2, pose = null;
      if (st.phase === 'celebrate' || st.phase === 'goal') {
        if (p === scorer) { tx = corner[0]; tz = corner[1]; cap = 7; }
        else if (p.team === 'H' && p.role !== 'GK' && st.joiners?.has(p.id)) { const a = p.k * 2.4; tx = (scorer?.x ?? corner[0]) + Math.cos(a) * 1.3; tz = (scorer?.z ?? corner[1]) + Math.sin(a) * 1.3; cap = 7.5; }
        else if (p.team === 'H') { tx = p.x; tz = p.z; }
        else { const h = posFor(p); tx = h[0]; tz = h[1]; cap = 1.4; }
      } else if (p === st.holder && st.acts[st.act]?.k === 'dribble') {
        tx = p.x; tz = p.z; // moved by the dribble script
      } else if (st.script[p.id]) {
        tx = st.script[p.id].spot[0]; tz = st.script[p.id].spot[1]; cap = st.script[p.id].speed;
        const ca = st.acts[st.act]; if (ca && ca.k === 'pass' && ca.to === p.id && st.actT / ca.dur > 0.55) cap = Math.max(cap, 11);
      } else if (p === st.holder) {
        tx = p.x; tz = p.z;
      } else if (press.includes(p)) {
        const k = press.indexOf(p); tx = b.x + (k ? 6 : 2.2); tz = b.z + (k ? -3 : 0.8); cap = k ? 4.5 : 6;
      } else { const h = posFor(p); tx = h[0]; tz = h[1]; cap = st.phase === 'reset' ? 6 : st.phase === 'pre' ? 5.5 : 4.6; }

      const drib = p === st.holder && st.acts[st.act]?.k === 'dribble' && st.phase === 'play';
      if (!drib) {
        const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
        const sp = Math.min(cap, d * 1.6);
        const k = Math.min(1, dt * 3.5);
        p.vx += ((d > 1e-3 ? (dx / d) * sp : 0) - p.vx) * k; p.vz += ((d > 1e-3 ? (dz / d) * sp : 0) - p.vz) * k;
        p.x += p.vx * dt; p.z += p.vz * dt;
      }
      const speed = Math.hypot(p.vx, p.vz);
      // facing: where they run, otherwise watch the ball
      let wantYaw = speed > 1.3 ? Math.atan2(p.vx, p.vz) : Math.atan2(b.x - p.x, b.z - p.z);
      if (p.kickT >= 0) wantYaw = p.yaw;
      let dy = ((wantYaw - p.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; p.yaw += dy * Math.min(1, dt * 6);
      p.ph += dt * (3 + speed * 1.55);

      // pose
      if (p.kickT >= 0) { p.kickT += dt; pose = Pose.kick(Math.min(1, p.kickT / 0.38), 1); if (p.kickT > 0.38) p.kickT = -1; }
      else if (p.id === 'A.GK' && st.gkDive && (st.phase === 'play' || st.phase === 'goal' || (st.phase === 'celebrate' && st.t < 1.2))) {
        st.gkDive.t += dt; pose = Pose.dive(st.gkDive.t / 0.7, st.gkDive.dir); p.z += st.gkDive.dir * dt * (st.gkDive.t < 0.6 ? 3.2 : 0);
      } else if (st.phase === 'celebrate') {
        if (p === scorer) pose = speed > 2 ? Pose.airplane(t) : Pose.cheer(t, p.k);
        else if (p.team === 'H') pose = speed > 2.5 ? Pose.run(p.ph, Math.min(1, speed / 7)) : Pose.cheer(t, p.k);
        else if (p.team === 'A') pose = speed > 0.6 ? Pose.run(p.ph, 0.25) : Pose.dejected(t, p.k);
      } else if (p.role === 'GK' && speed < 1) pose = st.phase === 'play' && Math.abs(b.x - p.x) < 35 ? Pose.keeperReady() : Pose.idle(t, p.k);
      if (!pose) pose = speed < 0.45 ? Pose.idle(t, p.k) : Pose.run(p.ph, clamp(speed / 7.5, 0.22, 1));
      // the head follows the ball (within what a neck can do)
      if (pose.headYaw === undefined) {
        let rel = Math.atan2(b.x - p.x, b.z - p.z) - p.yaw; rel = ((rel + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        pose.headYaw = THREE.MathUtils.clamp(rel, -1.1, 1.1) * 0.85;
      }
      figs.writePose(p.k, p.x, p.z, p.yaw, pose);
    }
    figs.commit();
    // record the last seconds of play for TV replays (instance matrices + ball)
    if (st.phase === 'play' || st.phase === 'goal') {
      clockT += dt;
      const parts = Object.values(figs.meshes);
      const f = rec.length >= REC_MAX ? rec.shift() : { mats: parts.map((m) => new Float32Array(m.instanceMatrix.array.length)), ball: new Float32Array(4) };
      f.t = clockT; parts.forEach((m, k) => f.mats[k].set(m.instanceMatrix.array));
      f.ball[0] = st.ball.x; f.ball[1] = st.ball.y; f.ball[2] = st.ball.z; f.ball[3] = st.spin;
      rec.push(f);
    }

    // ball
    ball.position.copy(st.ball);
    ball.rotation.x = st.spin; ballShadow.position.set(st.ball.x, 0.025, st.ball.z);
    ballShadow.material.opacity = 0.35 / (1 + st.ball.y * 0.8);
  }

  const rec = [], REC_MAX = 600; let clockT = 0; // ~10 s at 60 fps
  /** frames of the last `sec` seconds that were recorded (for the replay) */
  function getReplay(sec = 6) { if (!rec.length) return []; const end = rec[rec.length - 1].t; return rec.filter((f) => f.t >= end - sec).map((f) => ({ ...f, t: f.t - (end - sec) })); }
  function applyFrame(f) {
    Object.values(figs.meshes).forEach((m, k) => { m.instanceMatrix.array.set(f.mats[k]); m.instanceMatrix.needsUpdate = true; });
    ball.position.set(f.ball[0], f.ball[1], f.ball[2]); ball.rotation.x = f.ball[3];
    ballShadow.position.set(f.ball[0], 0.025, f.ball[2]);
  }
  startSeq(0, { teleport: true });
  /** a different match starts 0–0 */
  function resetScore() { st.score = [0, 0]; }
  return { group, update, setKits, resetScore, people, getReplay, applyFrame, get ball() { return st.ball; }, get score() { return st.score; }, get phase() { return st.phase; }, get state() { return st; } };
}
