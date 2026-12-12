// Instanced, articulated footballer figures + procedural poses.
// One InstancedMesh per body part → ~8 draw calls for every player on the pitch.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const SKIN = ['#e8c19c', '#d7a77f', '#c68d63', '#a8714c', '#8a5a3b', '#f0cfae'];

function capsule(r, len, y, sx = 1, sz = 1) { const g = new THREE.CapsuleGeometry(r, len, 3, 8); g.scale(sx, 1, sz); g.translate(0, y, 0); return g; }
function colored(g, rgb) {
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = rgb[0]; c[i * 3 + 1] = rgb[1]; c[i * 3 + 2] = rgb[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}

export function createFigures(N) {
  const group = new THREE.Group(); group.name = 'figures';
  const geo = {
    pelvis: (() => { const g = new THREE.BoxGeometry(0.33, 0.24, 0.21); g.translate(0, -0.06, 0); return g; })(),
    torso: capsule(0.165, 0.3, 0.33, 1.15, 0.7),
    head: (() => { const g = new THREE.SphereGeometry(0.112, 12, 10); g.scale(0.92, 1.05, 1); return g; })(),
    upperArm: capsule(0.052, 0.2, -0.14),
    forearm: capsule(0.045, 0.2, -0.14),
    thigh: capsule(0.075, 0.3, -0.22),
    shin: (() => {
      const leg = colored(capsule(0.058, 0.32, -0.22), [1, 1, 1]).toNonIndexed();
      const boot = colored(new THREE.BoxGeometry(0.11, 0.08, 0.27), [0.08, 0.08, 0.09]); boot.translate(0, -0.47, 0.05);
      return mergeGeometries([leg, boot.toNonIndexed()], false);
    })(),
  };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.75 });
  const matVC = new THREE.MeshStandardMaterial({ roughness: 0.75, vertexColors: true });
  const counts = { pelvis: N, torso: N, head: N, upperArm: 2 * N, forearm: 2 * N, thigh: 2 * N, shin: 2 * N };
  const mesh = {};
  for (const k of Object.keys(geo)) {
    mesh[k] = new THREE.InstancedMesh(geo[k], k === 'shin' ? matVC : mat, counts[k]);
    mesh[k].instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh[k].frustumCulled = false;
    group.add(mesh[k]);
  }

  /** kit: {shirt, shorts, socks, sleeves?, gloves?} */
  function setColors(i, kit, skin) {
    const c = new THREE.Color();
    mesh.torso.setColorAt(i, c.set(kit.shirt)); mesh.pelvis.setColorAt(i, c.set(kit.shorts)); mesh.head.setColorAt(i, c.set(skin));
    for (const s of [0, 1]) {
      mesh.upperArm.setColorAt(i * 2 + s, c.set(kit.shirt));
      mesh.forearm.setColorAt(i * 2 + s, c.set(kit.longSleeves ? kit.shirt : skin));
      mesh.thigh.setColorAt(i * 2 + s, c.set(kit.longLegs ? kit.shorts : skin));
      mesh.shin.setColorAt(i * 2 + s, c.set(kit.socks));
    }
  }
  function commitColors() { for (const m of Object.values(mesh)) m.instanceColor.needsUpdate = true; }

  const M = { root: new THREE.Matrix4(), hip: new THREE.Matrix4(), torso: new THREE.Matrix4(), t: new THREE.Matrix4(), r: new THREE.Matrix4(), z: new THREE.Matrix4(), a: new THREE.Matrix4(), b: new THREE.Matrix4() };
  const rotX = (a) => M.r.makeRotationX(a), rotZ = (a) => M.z.makeRotationZ(a);
  /** pose: {thigh:[l,r], knee:[l,r], arm:[l,r], abd, elbow, lean, bob, roll} */
  function writePose(i, x, z, yaw, pose) {
    M.root.makeRotationY(yaw);
    if (pose.roll) M.root.multiply(rotZ(pose.roll));
    M.root.setPosition(x, pose.bob || 0, z);
    M.hip.copy(M.root).multiply(M.t.makeTranslation(0, 0.95, 0));
    mesh.pelvis.setMatrixAt(i, M.hip);
    M.torso.copy(M.hip).multiply(rotX(pose.lean || 0));
    mesh.torso.setMatrixAt(i, M.torso);
    mesh.head.setMatrixAt(i, M.a.copy(M.torso).multiply(M.t.makeTranslation(0, 0.7, 0.02)));
    for (const s of [0, 1]) {
      const sg = s ? 1 : -1;
      M.a.copy(M.torso).multiply(M.t.makeTranslation(sg * 0.235, 0.48, 0)).multiply(rotX(pose.arm[s])).multiply(rotZ(sg * (pose.abd ?? 0.1)));
      mesh.upperArm.setMatrixAt(i * 2 + s, M.a);
      M.b.copy(M.a).multiply(M.t.makeTranslation(0, -0.29, 0)).multiply(rotX(-(pose.elbow ?? 0.3)));
      mesh.forearm.setMatrixAt(i * 2 + s, M.b);
      M.a.copy(M.hip).multiply(M.t.makeTranslation(sg * 0.1, -0.03, 0)).multiply(rotX(pose.thigh[s]));
      mesh.thigh.setMatrixAt(i * 2 + s, M.a);
      M.b.copy(M.a).multiply(M.t.makeTranslation(0, -0.44, 0)).multiply(rotX(pose.knee[s]));
      mesh.shin.setMatrixAt(i * 2 + s, M.b);
    }
  }
  function commit() { for (const m of Object.values(mesh)) m.instanceMatrix.needsUpdate = true; }
  return { group, setColors, commitColors, writePose, commit, meshes: mesh };
}

// ---------- poses ----------
export const Pose = {
  idle: (t, k) => ({ thigh: [0, 0], knee: [0.06, 0.06], arm: [Math.sin(t * 0.9 + k) * 0.05, -Math.sin(t * 0.9 + k) * 0.05], abd: 0.13, elbow: 0.3, lean: 0.03 + Math.sin(t * 0.7 + k) * 0.02 }),
  /** gait at a given phase; amp 0 (walk) .. 1 (sprint) */
  run: (ph, amp = 1) => ({
    thigh: [-0.65 * Math.sin(ph) * amp, 0.65 * Math.sin(ph) * amp],
    knee: [0.2 + 1.0 * Math.max(0, Math.sin(ph - 1.6)) * amp, 0.2 + 1.0 * Math.max(0, Math.sin(ph + Math.PI - 1.6)) * amp],
    arm: [0.6 * Math.sin(ph) * amp, -0.6 * Math.sin(ph) * amp], abd: 0.12, elbow: 0.6 + 0.8 * amp, lean: 0.05 + 0.16 * amp, bob: Math.abs(Math.sin(ph)) * 0.055 * amp,
  }),
  kick: (u, s = 1) => { // u 0..1 over the kick
    const back = u < 0.35 ? u / 0.35 : 1 - (u - 0.35) / 0.65;
    const th = u < 0.35 ? 0.6 * back : 0.6 - 1.7 * ((u - 0.35) / 0.65) * (u < 0.8 ? 1 : (1 - u) / 0.2);
    const p = Pose.idle(0, 0); p.thigh[s] = th; p.knee[s] = 1.15 * back + 0.1; p.abd = 0.5; p.arm = [0.3, -0.2]; p.lean = 0.12; return p;
  },
  keeperReady: () => ({ thigh: [-0.35, -0.35], knee: [0.55, 0.55], arm: [-0.5, -0.5], abd: 0.5, elbow: 0.9, lean: 0.32, bob: -0.08 }),
  dive: (u, dir) => ({ thigh: [-0.3, 0.2], knee: [0.3, 0.6], arm: [-2.6, -2.6], abd: 0.3, elbow: 0.1, lean: 0.1, roll: -dir * Math.min(1, u * 1.6) * 1.35, bob: Math.sin(Math.min(1, u) * Math.PI) * 0.45 - Math.min(1, u) * 0.55 }),
  airplane: (t) => ({ ...Pose.run(t * 9, 0.7), arm: [-0.2, -0.2], abd: 1.45, elbow: 0.05, lean: 0.25 }),
  cheer: (t, k) => { const j = Math.max(0, Math.sin(t * 7 + k)); return { thigh: [-0.2 * j, -0.2 * j], knee: [0.5 * j, 0.5 * j], arm: [-2.7, -2.7], abd: 0.35, elbow: 0.2, lean: -0.05, bob: j * 0.28 }; },
  dejected: (t, k) => (k % 2 ? { ...Pose.idle(t, k), arm: [-2.2, -2.2], abd: 0.55, elbow: 2.3, lean: 0.12 } : { ...Pose.idle(t, k), arm: [0.25, 0.25], abd: 0.85, elbow: 1.7, lean: 0.25 }),
};
