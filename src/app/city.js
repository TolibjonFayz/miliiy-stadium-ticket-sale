// Night-time Tashkent around the stadium: sky, ground, roads, buildings with lit windows,
// streetlights, moving traffic, park trees and plaza lamps.
import * as THREE from 'three';
import { rr } from '../core/geometry.js';

function rnd(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9 >>> 0) / 4294967296); }

const BLOCK = 140, ROAD = 22;

export function buildSky(skyTex = null) {
  const geo = new THREE.SphereGeometry(5000, 48, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime: { value: 0 }, uSky: { value: skyTex }, uSkyK: { value: 0.35 } },
    defines: skyTex ? { USE_HDRI: 1 } : {},
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `varying vec3 vDir; uniform float uTime; uniform sampler2D uSky; uniform float uSkyK;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164)))*43758.5453); }
      void main(){
        float y = vDir.y;
        vec3 top = vec3(0.012,0.02,0.06);
        vec3 mid = vec3(0.025,0.04,0.10);
        vec3 hor = vec3(0.16,0.11,0.14);
        vec3 col = mix(hor, mid, smoothstep(-0.02, 0.18, y));
        col = mix(col, top, smoothstep(0.18, 0.75, y));
        #ifdef USE_HDRI
        // real night sky (Poly Haven HDRI) with Tashkent light pollution near the horizon
        vec2 suv = vec2(atan(vDir.z, vDir.x) * 0.15915494 + 0.5, asin(clamp(vDir.y, -1.0, 1.0)) * 0.31830989 + 0.5);
        vec3 sk = texture2D(uSky, suv).rgb; vec3 hdr = sk * sk / 3.0 * uSkyK; // stored as sqrt(3·v)
        col = hdr + hor * (1.0 - smoothstep(-0.02, 0.22, y)) * 0.9 + mid * 0.25;
        #else
        // stars
        vec3 p = floor(vDir * 420.0);
        float s = step(0.9975, h(p)) * smoothstep(0.08, 0.4, y);
        col += vec3(0.9,0.95,1.0) * s * (0.5 + 0.5*sin(uTime*2.0 + h(p+1.0)*30.0));
        // moon
        vec3 md = normalize(vec3(-0.5, 0.42, -0.75));
        float m = smoothstep(0.9993, 0.9996, dot(vDir, md));
        col += vec3(1.0,0.97,0.9) * m * 3.0 + vec3(0.25,0.3,0.45) * pow(max(dot(vDir, md),0.0), 400.0) * 0.6;
        #endif
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat); m.renderOrder = -10; m.frustumCulled = false;
  return m;
}

function roadTexture(renderer) {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const px = S / BLOCK, rw = ROAD * px;
  g.fillStyle = '#16191a'; g.fillRect(0, 0, S, S); // block interior (dark courtyards)
  const r = rnd(5);
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${30 + r() * 30},${40 + r() * 40},${25 + r() * 20},0.5)`; g.beginPath(); g.arc(r() * S, r() * S, 2 + r() * 10, 0, 7); g.fill(); }
  const c0 = S / 2 - rw / 2, sw = 3 * px; // road centred in the tile so flips/rotation don't matter
  g.fillStyle = '#3b3d3f'; g.fillRect(0, c0 - sw, S, rw + 2 * sw); g.fillRect(c0 - sw, 0, rw + 2 * sw, S); // sidewalks
  g.fillStyle = '#2a2c2e'; g.fillRect(0, c0, S, rw); g.fillRect(c0, 0, rw, S); // asphalt
  g.strokeStyle = 'rgba(230,220,180,0.55)'; g.lineWidth = 0.25 * px; g.setLineDash([3 * px, 4 * px]);
  g.beginPath(); g.moveTo(0, S / 2); g.lineTo(S, S / 2); g.moveTo(S / 2, 0); g.lineTo(S / 2, S); g.stroke();
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

function glowSprite() {
  const S = 64, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.15, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(c);
}

export function buildCity(renderer, { quality = 'pro', Q = {} } = {}) {
  const hi = quality === 'pro';
  const group = new THREE.Group(); group.name = 'city';
  const R_OUT = Q.city === 'big' ? 2200 : Q.city === 'small' ? 650 : hi ? 1700 : 700, R_PARK = 250;
  const r = rnd(42);
  const sprite = glowSprite();

  // Ground with road grid
  const rt = roadTexture(renderer);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(R_OUT * 2.4, R_OUT * 2.4), new THREE.MeshStandardMaterial({ map: rt, roughness: 0.95, metalness: 0 }));
  const A = R_OUT * 1.2;
  rt.repeat.set((2 * A) / BLOCK, (2 * A) / BLOCK);
  const off = (((0.5 - A / BLOCK) % 1) + 1) % 1; rt.offset.set(off, off); // road centrelines at x,z = k*BLOCK
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.8; // well below the park and plaza: no z-fighting ground.receiveShadow = false;
  group.add(ground);

  // Park around the stadium (lawns + paths)
  {
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
    g.fillStyle = '#1d3a1c'; g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 6000; i++) { g.fillStyle = `rgba(${20 + r() * 40},${50 + r() * 50},${20 + r() * 25},0.35)`; g.fillRect(r() * 1024, r() * 1024, 3, 3); }
    g.strokeStyle = '#5b5a55'; g.lineWidth = 7;
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; g.beginPath(); g.moveTo(512, 512); g.lineTo(512 + Math.cos(a) * 520, 512 + Math.sin(a) * 520); g.stroke(); }
    g.beginPath(); g.arc(512, 512, 430, 0, 7); g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const park = new THREE.Mesh(new THREE.CircleGeometry(R_PARK, 96), new THREE.MeshStandardMaterial({ map: t, roughness: 1 }));
    park.rotation.x = -Math.PI / 2; park.position.y = -0.4;
    group.add(park);
  }

  // Buildings: instanced boxes with procedural windows in the shader
  const boxes = [];
  const nB = Math.ceil(R_OUT / BLOCK) + 1;
  for (let bx = -nB; bx <= nB; bx++) for (let bz = -nB; bz <= nB; bz++) {
    const cx = (bx + 0.5) * BLOCK, cz = (bz + 0.5) * BLOCK;
    const dist = Math.hypot(cx, cz);
    if (dist < R_PARK + 60 || dist > R_OUT) continue;
    const inner = BLOCK - ROAD - 10;
    const pattern = r();
    const tall = r() < 0.12 && dist < 900;
    const items = pattern < 0.5
      ? [[-inner / 4, 0, inner / 2 - 8, inner - 10], [inner / 4, 0, inner / 2 - 8, inner - 10]]
      : pattern < 0.8 ? [[0, -inner / 3, inner - 10, 16], [0, inner / 3, inner - 10, 16], [-inner / 3, 0, 16, inner / 3]]
        : [[0, 0, inner * 0.55, inner * 0.55]];
    for (const [ox, oz, w, d] of items) {
      const floors = tall ? 16 + Math.floor(r() * 22) : 4 + Math.floor(r() * (r() < 0.5 ? 6 : 12));
      boxes.push({ x: cx + ox, z: cz + oz, w, d, h: floors * 3.2 });
    }
  }
  const bGeo = new THREE.BoxGeometry(1, 1, 1); bGeo.translate(0, 0.5, 0);
  const bMat = new THREE.MeshStandardMaterial({ color: 0x4a4846, roughness: 0.85, metalness: 0.05 });
  const nightU = { value: 1 };
  bMat.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = nightU;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLoc; varying vec3 vNrm; varying float vId;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 scl = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vLoc = position * scl; vNrm = normal; vId = float(gl_InstanceID);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vLoc; varying vec3 vNrm; varying float vId; uniform float uNight;
        float hh(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (abs(vNrm.y) < 0.5) {
          float a = abs(vNrm.x) > 0.5 ? vLoc.z : vLoc.x;
          vec2 cell = vec2(a / 3.1, vLoc.y / 3.2);
          vec2 id = floor(cell); vec2 f = fract(cell);
          float win = step(0.18, f.x) * step(f.x, 0.82) * step(0.25, f.y) * step(f.y, 0.8) * step(1.0, id.y);
          float rnd = hh(vec3(id, vId + sign(vNrm.x) * 3.0 + sign(vNrm.z) * 7.0));
          float lit = step(0.7, rnd);
          vec3 warm = mix(vec3(1.0, 0.72, 0.38), vec3(0.75, 0.85, 1.0), step(0.9, rnd));
          totalEmissiveRadiance += win * lit * warm * (0.5 + 1.1 * hh(vec3(id.yx, vId))) * uNight;
          diffuseColor.rgb *= mix(1.0, 0.35, win);
        } else { diffuseColor.rgb *= 0.5; }`);
  };
  const bInst = new THREE.InstancedMesh(bGeo, bMat, boxes.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const tint = new THREE.Color();
  boxes.forEach((b, i) => {
    p.set(b.x, 0, b.z); s.set(b.w, b.h, b.d); m4.compose(p, q, s); bInst.setMatrixAt(i, m4);
    tint.setHSL(0.08 + r() * 0.06, 0.08 + r() * 0.1, 0.3 + r() * 0.25); bInst.setColorAt(i, tint);
  });
  bInst.instanceMatrix.needsUpdate = true;
  group.add(bInst);

  // Streetlights along the road grid (glow points)
  const lights = [];
  const lim = R_OUT;
  for (let k = -nB; k <= nB; k++) {
    const line = k * BLOCK;
    for (let t = -lim; t <= lim; t += 32) {
      for (const side of [-ROAD / 2 - 1, ROAD / 2 + 1]) {
        const a = [line + side, t], b = [t, line + side];
        for (const [x, z] of [a, b]) { const dd = Math.hypot(x, z); if (dd > R_PARK && dd < lim) lights.push(x, 7.5, z); }
      }
    }
  }
  const lGeo = new THREE.BufferGeometry(); lGeo.setAttribute('position', new THREE.Float32BufferAttribute(lights, 3));
  const lMat = new THREE.PointsMaterial({ map: sprite, color: 0xffb35c, size: hi ? 14 : 10, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const streetPts = new THREE.Points(lGeo, lMat); group.add(streetPts);

  // Traffic: moving head/tail light points animated in the vertex shader
  if (hi && Q.traffic !== false) {
    const n = 1600; const start = [], dir = [], spd = [], colr = [];
    for (let i = 0; i < n; i++) {
      const k = Math.floor((r() - 0.5) * 2 * (nB - 1));
      const along = r() < 0.5; const fwd = r() < 0.5 ? 1 : -1;
      const lane = fwd > 0 ? -3.5 : 3.5;
      const line = k * BLOCK + lane;
      start.push(along ? line : -lim, 0.8, along ? -lim : line);
      dir.push(along ? 0 : fwd, 0, along ? fwd : 0);
      spd.push(8 + r() * 10, r() * 2 * lim);
      const head = r() < 0.5; colr.push(head ? 1 : 1, head ? 0.92 : 0.12, head ? 0.75 : 0.08);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(start, 3));
    g.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 3));
    g.setAttribute('aSpd', new THREE.Float32BufferAttribute(spd, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      uniforms: { uTime: { value: 0 }, uMap: { value: sprite }, uLen: { value: lim * 2 } },
      vertexShader: `attribute vec3 aDir; attribute vec2 aSpd; uniform float uTime; uniform float uLen; varying vec3 vCol; varying float vFade;
        void main(){ vCol = color; float t = mod(aSpd.y + uTime * aSpd.x, uLen);
          vec3 p = position + aDir * t;
          vFade = 1.0 - smoothstep(${(lim * 0.8).toFixed(1)}, ${lim.toFixed(1)}, length(p.xz)) ;
          float park = smoothstep(${R_PARK.toFixed(1)}, ${(R_PARK + 20).toFixed(1)}, length(p.xz)); vFade *= park;
          vec4 mv = modelViewMatrix * vec4(p,1.0); gl_PointSize = 900.0 / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uMap; varying vec3 vCol; varying float vFade; void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(vCol * 2.0, t.a * vFade); }`,
    });
    const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.userData.traffic = mat;
    group.add(pts);
    group.userData.traffic = mat;
  }

  // Trees in the park ring + plaza lamp posts
  {
    const n = hi ? 900 : 300;
    const tg = new THREE.IcosahedronGeometry(1, 1); tg.translate(0, 1, 0);
    const tm = new THREE.MeshStandardMaterial({ color: 0x22401f, roughness: 1, flatShading: true });
    const ti = new THREE.InstancedMesh(tg, tm, n);
    const col = new THREE.Color(); let placed = 0; const tmp = {};
    while (placed < n) {
      const s0 = r(), d = 108 + r() * 90;
      rr(s0, d, tmp);
      if (Math.hypot(tmp.x, tmp.z) > R_PARK - 6) continue;
      const ang = Math.atan2(tmp.z, tmp.x); if (Math.abs(((ang / (Math.PI * 2 / 12)) % 1 + 1) % 1 - 0.5) > 0.44) continue; // keep radial paths clear
      const h = 2.2 + r() * 3.6;
      p.set(tmp.x, 1.2, tmp.z); s.set(h * 0.55, h * 0.75, h * 0.55); m4.compose(p, q, s);
      ti.setMatrixAt(placed, m4); col.setHSL(0.28 + r() * 0.06, 0.4, 0.12 + r() * 0.08); ti.setColorAt(placed, col); placed++;
    }
    group.add(ti);

    const lamps = []; const lampN = 120;
    for (let i = 0; i < lampN; i++) { rr(i / lampN, 72, tmp); lamps.push(tmp.x, 9, tmp.z); rr((i + 0.5) / lampN, 100, tmp); lamps.push(tmp.x, 9, tmp.z); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lamps, 3));
    const plazaPts = new THREE.Points(lg, new THREE.PointsMaterial({ map: sprite, color: 0xffdfae, size: 5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    group.add(plazaPts); group.userData.plazaPts = plazaPts;
    const poleG = (() => {
      const pole = new THREE.CylinderGeometry(0.06, 0.1, 9, 8); pole.translate(0, 4.5, 0);
      const head = new THREE.CylinderGeometry(0.28, 0.18, 0.35, 10); head.translate(0, 9.1, 0);
      const a2 = pole.toNonIndexed(), b2 = head.toNonIndexed();
      const g = new THREE.BufferGeometry();
      for (const k of ['position', 'normal']) {
        const arr = new Float32Array(a2.attributes[k].array.length + b2.attributes[k].array.length);
        arr.set(a2.attributes[k].array); arr.set(b2.attributes[k].array, a2.attributes[k].array.length);
        g.setAttribute(k, new THREE.BufferAttribute(arr, 3));
      }
      return g;
    })();
    const poles = new THREE.InstancedMesh(poleG, new THREE.MeshStandardMaterial({ color: 0x8a8f95, metalness: 0.7, roughness: 0.35 }), lamps.length / 3);
    for (let i = 0; i < lamps.length / 3; i++) { p.set(lamps[i * 3], 0, lamps[i * 3 + 2]); s.set(1, 1, 1); m4.compose(p, q, s); poles.setMatrixAt(i, m4); }
    group.add(poles);
  }

  group.userData.update = (t) => { if (group.userData.traffic) group.userData.traffic.uniforms.uTime.value = t; };
  /** 1 = night (windows, streetlights, headlights on), 0 = day */
  group.userData.setNight = (k) => {
    nightU.value = 0.04 + 0.96 * k;
    streetPts.visible = k > 0.15; lMat.opacity = k;
    if (group.userData.plazaPts) { group.userData.plazaPts.visible = k > 0.15; group.userData.plazaPts.material.opacity = k; }
    group.traverse((o) => { if (o.isPoints && o.material.uniforms?.uMap && o !== streetPts) o.visible = k > 0.15; });
  };
  return group;
}
