// Instanced, articulated footballer figures + procedural poses.
// Anatomical shapes (shoulders, waist, tapered limbs, neck, hair, boots), shirt numbers on the back,
// and a pose model with hip/shoulder counter-rotation and a head that tracks the ball.
// One InstancedMesh per body part → ~9 draw calls for every player on the pitch.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const SKIN = ['#e8c19c', '#d7a77f', '#c68d63', '#a8714c', '#8a5a3b', '#f0cfae'];
export const HAIR = ['#14100c', '#1f1610', '#2c1d12', '#3e2a1b', '#0b0b0b', '#6b4a2b', '#b08a52'];

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function colored(g, rgb) {
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = rgb[0]; c[i * 3 + 1] = rgb[1]; c[i * 3 + 2] = rgb[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
/** capsule hanging down from its joint (y=0) with a per-height radius profile */
function limb(len, r0, r1, bulge = 0, segs = 10) {
  const g = new THREE.CapsuleGeometry(1, len, 4, segs);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), t = (y + len / 2 + 1) / (len + 2); // 0 bottom … 1 top
    const r = r1 + (r0 - r1) * t + bulge * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.35) / 0.55)));
    p.setX(i, p.getX(i) * r); p.setZ(i, p.getZ(i) * r);
    p.setY(i, y >= len / 2 ? len / 2 + (y - len / 2) * r : y <= -len / 2 ? -len / 2 + (y + len / 2) * r : y);
  }
  g.translate(0, -(len / 2 + r0 * 0.6), 0);
  g.computeVertexNormals();
  return g;
}
function torsoGeometry() {
  const g = new THREE.CapsuleGeometry(1, 0.36, 6, 16);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i); // -0.18-1 … 0.18+1 (cap radius 1)
    const h = THREE.MathUtils.clamp((y + 1.18) / 2.36, 0, 1); // 0 waist … 1 neck
    const w = 0.135 + 0.05 * smooth(0.15, 0.62, h) + 0.012 * smooth(0.62, 0.78, h) - 0.03 * smooth(0.86, 1.0, h); // waist → chest → shoulders
    const d = 0.095 + 0.02 * smooth(0.25, 0.6, h);
    const yy = THREE.MathUtils.lerp(0, 0.6, h);
    p.setXYZ(i, p.getX(i) * w, yy, p.getZ(i) * d);
  }
  g.computeVertexNormals();
  return g;
}

export function createFigures(N) {
  const group = new THREE.Group(); group.name = 'figures';
  const geo = {
    // shorts: the waist part rides on the hips, the legs ride on each thigh (so they move with the legs)
    pelvis: (() => { const g = new THREE.CylinderGeometry(0.152, 0.172, 0.17, 16, 1); g.scale(1, 1, 0.72); g.translate(0, -0.01, 0); return g; })(),
    shortLeg: (() => { const g = new THREE.CylinderGeometry(0.1, 0.092, 0.24, 14, 1); g.translate(0, -0.1, 0); return g; })(),
    torso: torsoGeometry(),
    head: (() => {
      const h = new THREE.SphereGeometry(0.108, 16, 12); h.scale(0.9, 1.08, 1); h.translate(0, 0.02, 0.005);
      const neck = new THREE.CylinderGeometry(0.048, 0.056, 0.12, 10); neck.translate(0, -0.1, -0.01);
      const nose = new THREE.SphereGeometry(0.018, 6, 4); nose.scale(0.8, 1, 1.2); nose.translate(0, 0.01, 0.1);
      return mergeGeometries([h.toNonIndexed(), neck.toNonIndexed(), nose.toNonIndexed()], false);
    })(),
    hair: (() => { const g = new THREE.SphereGeometry(0.114, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52); g.scale(0.93, 1.06, 1.04); g.translate(0, 0.03, -0.004); g.rotateX(-0.25); return g; })(),
    upperArm: limb(0.2, 0.052, 0.042, 0.006),
    forearm: limb(0.19, 0.041, 0.032, 0.004),
    thigh: limb(0.3, 0.084, 0.058, 0.01),
    shin: (() => {
      const leg = colored(limb(0.32, 0.056, 0.038, 0.012), [1, 1, 1]).toNonIndexed();
      const boot = colored(new THREE.BoxGeometry(0.1, 0.075, 0.26, 1, 1, 2), [0.07, 0.07, 0.08]);
      { const bp = boot.attributes.position; for (let i = 0; i < bp.count; i++) if (bp.getZ(i) > 0.05) { bp.setX(i, bp.getX(i) * 0.75); bp.setY(i, bp.getY(i) * 0.8); } }
      boot.translate(0, -0.43, 0.055);
      return mergeGeometries([leg, boot.toNonIndexed()], false);
    })(),
  };
  // per-instance shirt number on the back (0 = none) and its ink (1 = white, 0 = dark)
  const numAttr = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  const inkAttr = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  geo.torso.setAttribute('aNum', numAttr); geo.torso.setAttribute('aInk', inkAttr);
  const atlas = (() => { // numbers 1..24 in a 6×4 grid
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#fff'; g.font = '900 54px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let n = 1; n <= 24; n++) { const k = n - 1, x = (k % 6) * (512 / 6) + 512 / 12, y = Math.floor(k / 6) * 64 + 34; g.fillText(String(n), x, y); }
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  })();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.75 });
  const matVC = new THREE.MeshStandardMaterial({ roughness: 0.75, vertexColors: true });
  const shirt = new THREE.MeshStandardMaterial({ roughness: 0.68 });
  shirt.customProgramCacheKey = () => 'shirt-numbers';
  shirt.onBeforeCompile = (sh) => {
    sh.uniforms.uNums = { value: atlas };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aNum; attribute float aInk; varying float vNum; varying float vInk; varying vec3 vLoc;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNum = aNum; vInk = aInk; vLoc = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uNums; varying float vNum; varying float vInk; varying vec3 vLoc;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vNum > 0.5 && vLoc.z < -0.02) {
          vec2 q = vec2((vLoc.x + 0.1) / 0.2, (vLoc.y - 0.2) / 0.22); // patch on the back
          if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) {
            float k = vNum - 1.0; vec2 cell = vec2(mod(k, 6.0), floor(k / 6.0));
            vec2 uvN = vec2((cell.x + 1.0 - q.x) / 6.0, 1.0 - (cell.y + 1.0 - q.y) / 4.0);
            float ink = texture2D(uNums, uvN).r;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(vInk > 0.5 ? 0.96 : 0.06), ink);
          }
        }
        // collar trim
        diffuseColor.rgb *= 1.0 - 0.35 * smoothstep(0.55, 0.6, vLoc.y) * (1.0 - smoothstep(0.6, 0.63, vLoc.y));`);
  };
  const counts = { pelvis: N, shortLeg: 2 * N, torso: N, head: N, hair: N, upperArm: 2 * N, forearm: 2 * N, thigh: 2 * N, shin: 2 * N };
  const mesh = {};
  for (const k of Object.keys(geo)) {
    mesh[k] = new THREE.InstancedMesh(geo[k], k === 'shin' ? matVC : k === 'torso' ? shirt : mat, counts[k]);
    mesh[k].instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh[k].frustumCulled = false;
    group.add(mesh[k]);
  }

  /** kit: {shirt, shorts, socks, longSleeves?}; hair: colour or null for shaved */
  function setColors(i, kit, skin, hair = null) {
    const c = new THREE.Color();
    mesh.torso.setColorAt(i, c.set(kit.shirt)); mesh.pelvis.setColorAt(i, c.set(kit.shorts)); mesh.head.setColorAt(i, c.set(skin));
    mesh.hair.setColorAt(i, c.set(hair || skin));
    for (const s of [0, 1]) {
      mesh.upperArm.setColorAt(i * 2 + s, c.set(kit.shirt));
      mesh.forearm.setColorAt(i * 2 + s, c.set(kit.longSleeves ? kit.shirt : skin));
      mesh.thigh.setColorAt(i * 2 + s, c.set(kit.longLegs ? kit.shorts : skin));
      mesh.shortLeg.setColorAt(i * 2 + s, c.set(kit.shorts));
      mesh.shin.setColorAt(i * 2 + s, c.set(kit.socks));
    }
    // number ink contrasts with the shirt
    const sc = new THREE.Color(kit.shirt); inkAttr.setX(i, (0.299 * sc.r + 0.587 * sc.g + 0.114 * sc.b) < 0.55 ? 1 : 0);
  }
  function setNumber(i, n) { numAttr.setX(i, n || 0); }
  function commitColors() { for (const m of Object.values(mesh)) m.instanceColor.needsUpdate = true; numAttr.needsUpdate = true; inkAttr.needsUpdate = true; }

  const M = { root: new THREE.Matrix4(), hip: new THREE.Matrix4(), torso: new THREE.Matrix4(), t: new THREE.Matrix4(), r: new THREE.Matrix4(), y: new THREE.Matrix4(), z: new THREE.Matrix4(), a: new THREE.Matrix4(), b: new THREE.Matrix4() };
  const rotX = (a) => M.r.makeRotationX(a), rotY = (a) => M.y.makeRotationY(a), rotZ = (a) => M.z.makeRotationZ(a);
  /** pose: {thigh:[l,r], knee:[l,r], arm:[l,r], abd, elbow, lean, bob, roll, twist, sway, headYaw, headPitch} */
  function writePose(i, x, z, yaw, pose) {
    M.root.makeRotationY(yaw);
    if (pose.roll) M.root.multiply(rotZ(pose.roll));
    M.root.setPosition(x, pose.bob || 0, z);
    M.hip.copy(M.root).multiply(M.t.makeTranslation(0, 0.95, 0));
    if (pose.hipTwist) M.hip.multiply(rotY(pose.hipTwist));
    mesh.pelvis.setMatrixAt(i, M.hip);
    M.torso.copy(M.hip);
    if (pose.twist) M.torso.multiply(rotY(pose.twist - (pose.hipTwist || 0)));
    M.torso.multiply(rotX(pose.lean || 0));
    if (pose.sway) M.torso.multiply(rotZ(pose.sway));
    mesh.torso.setMatrixAt(i, M.torso);
    M.a.copy(M.torso).multiply(M.t.makeTranslation(0, 0.7, 0.01));
    if (pose.headYaw) M.a.multiply(rotY(pose.headYaw));
    M.a.multiply(rotX((pose.headPitch ?? 0.08) - (pose.lean || 0) * 0.5));
    mesh.head.setMatrixAt(i, M.a); mesh.hair.setMatrixAt(i, M.a);
    for (const s of [0, 1]) {
      const sg = s ? 1 : -1;
      M.a.copy(M.torso).multiply(M.t.makeTranslation(sg * 0.215, 0.53, -0.005)).multiply(rotX(pose.arm[s])).multiply(rotZ(sg * (pose.abd ?? 0.1)));
      mesh.upperArm.setMatrixAt(i * 2 + s, M.a);
      M.b.copy(M.a).multiply(M.t.makeTranslation(0, -0.29, 0)).multiply(rotX(-(pose.elbow ?? 0.3)));
      mesh.forearm.setMatrixAt(i * 2 + s, M.b);
      M.a.copy(M.hip).multiply(M.t.makeTranslation(sg * 0.095, -0.04, 0)).multiply(rotX(pose.thigh[s])).multiply(rotZ(sg * (pose.splay || 0.02)));
      mesh.thigh.setMatrixAt(i * 2 + s, M.a); mesh.shortLeg.setMatrixAt(i * 2 + s, M.a);
      M.b.copy(M.a).multiply(M.t.makeTranslation(0, -0.43, 0)).multiply(rotX(pose.knee[s]));
      mesh.shin.setMatrixAt(i * 2 + s, M.b);
    }
  }
  function commit() { for (const m of Object.values(mesh)) m.instanceMatrix.needsUpdate = true; }
  return { group, setColors, setNumber, commitColors, writePose, commit, meshes: mesh };
}

// ---------- poses ----------
export const Pose = {
  // weight shifts from foot to foot, breathing, arms loose
  idle: (t, k) => {
    const w = Math.sin(t * 0.6 + k * 1.7);
    return { thigh: [0.02 * w, -0.02 * w], knee: [0.08 + 0.05 * Math.max(0, w), 0.08 + 0.05 * Math.max(0, -w)], arm: [Math.sin(t * 0.9 + k) * 0.05 + 0.05, -Math.sin(t * 0.9 + k) * 0.05 + 0.05], abd: 0.12, elbow: 0.35, lean: 0.03 + Math.sin(t * 1.4 + k) * 0.012, sway: 0.03 * w, roll: -0.015 * w };
  },
  /** gait at phase ph; amp 0 (walk) .. 1 (sprint): hips and shoulders counter-rotate, arms bent and pumping */
  run: (ph, amp = 1) => {
    const s = Math.sin(ph), c = Math.cos(ph);
    return {
      thigh: [-0.7 * s * amp - 0.05 * amp, 0.7 * s * amp - 0.05 * amp],
      knee: [0.18 + 1.15 * Math.max(0, Math.sin(ph - 1.3)) * amp + 0.1 * amp, 0.18 + 1.15 * Math.max(0, Math.sin(ph + Math.PI - 1.3)) * amp + 0.1 * amp],
      arm: [0.75 * s * amp, -0.75 * s * amp], abd: 0.14 + 0.05 * amp, elbow: 0.7 + 0.85 * amp, lean: 0.06 + 0.2 * amp,
      bob: Math.abs(c) * 0.06 * amp, hipTwist: 0.12 * s * amp, twist: -0.1 * s * amp, sway: 0.03 * c * amp,
    };
  },
  kick: (u, s = 1) => { // u 0..1 over the kick: back-swing, strike, follow-through, arms out for balance
    const back = u < 0.35 ? u / 0.35 : 1 - (u - 0.35) / 0.65;
    const th = u < 0.35 ? 0.65 * back : 0.65 - 1.8 * ((u - 0.35) / 0.65) * (u < 0.8 ? 1 : (1 - u) / 0.2);
    const p = Pose.idle(0, 0); p.thigh[s] = th; p.knee[s] = 1.2 * back + 0.1; p.knee[1 - s] = 0.25; p.abd = 0.65; p.arm = [s ? 0.35 : -0.4, s ? -0.4 : 0.35];
    p.lean = 0.14 - 0.18 * Math.max(0, (u - 0.35) / 0.65); p.twist = (s ? -1 : 1) * 0.25 * back; p.hipTwist = (s ? 1 : -1) * 0.15 * back; p.headPitch = 0.35; return p;
  },
  keeperReady: () => ({ thigh: [-0.4, -0.4], knee: [0.6, 0.6], arm: [-0.55, -0.55], abd: 0.55, elbow: 0.95, lean: 0.34, bob: -0.09, splay: 0.12, headPitch: -0.1 }),
  dive: (u, dir) => ({ thigh: [-0.3, 0.25], knee: [0.3, 0.7], arm: [-2.7, -2.7], abd: 0.3, elbow: 0.1, lean: 0.1, roll: -dir * Math.min(1, u * 1.6) * 1.35, bob: Math.sin(Math.min(1, u) * Math.PI) * 0.45 - Math.min(1, u) * 0.55 }),
  airplane: (t) => ({ ...Pose.run(t * 9, 0.7), arm: [-0.2, -0.2], abd: 1.45, elbow: 0.05, lean: 0.25, headPitch: -0.25 }),
  cheer: (t, k) => { const j = Math.max(0, Math.sin(t * 7 + k)); return { thigh: [-0.25 * j, -0.25 * j], knee: [0.55 * j, 0.55 * j], arm: [-2.7, -2.6], abd: 0.35, elbow: 0.2, lean: -0.08, bob: j * 0.28, headPitch: -0.35 }; },
  dejected: (t, k) => (k % 2 ? { ...Pose.idle(t, k), arm: [-2.2, -2.2], abd: 0.55, elbow: 2.3, lean: 0.12, headPitch: 0.45 } : { ...Pose.idle(t, k), arm: [0.25, 0.25], abd: 0.85, elbow: 1.7, lean: 0.25, headPitch: 0.5 }),
};
