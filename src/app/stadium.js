// Assembles the stadium: architecture (procedural or Blender-baked GLB), pitch, goals,
// LED boards, floodlights, screens, instanced seats and section overlays.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { P, rr } from '../core/geometry.js';
import { buildShell, floodlightLayout } from '../core/shell.js';
import { sectionSurface } from '../core/layout.js';
import * as TX from './textures.js';
import { buildDetails } from './details.js';

const FLAME_GLSL = `
  vec3 flameColor(vec3 wp, float t){
    float ang = atan(wp.z, wp.x);
    float w = 0.5 + 0.5 * sin(ang * 3.0 - t * 0.35);
    float w2 = 0.5 + 0.5 * sin(ang * 7.0 + t * 0.6);
    vec3 blue = vec3(0.04, 0.22, 1.0), violet = vec3(0.42, 0.08, 1.0), magenta = vec3(1.0, 0.12, 0.55);
    vec3 c = mix(blue, violet, w);
    c = mix(c, magenta, smoothstep(0.75, 1.0, w2) * 0.6);
    return c;
  }`;

function glassTexture(floorH = 4.2, mullion = 1.6, warm = true) {
  // Dark glazing with a softly lit interior behind it (hospitality boxes / concourse)
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const n = 8, pw = W / n;
  for (let i = 0; i < n; i++) {
    const on = Math.random() < 0.75, v = on ? 0.18 + Math.random() * 0.4 : 0.04;
    const gr = g.createLinearGradient(0, 0, 0, H);
    const col = warm ? [255, 196 + Math.random() * 30, 130 + Math.random() * 40] : [120, 170, 255];
    gr.addColorStop(0, `rgba(${col},${v * 1.3})`); gr.addColorStop(0.55, `rgba(${col},${v})`); gr.addColorStop(1, `rgba(${col},${v * 0.35})`);
    g.fillStyle = gr; g.fillRect(i * pw, 0, pw, H);
    if (on && warm) { g.fillStyle = `rgba(255,240,210,${v * 1.6})`; g.fillRect(i * pw + pw * 0.2, 14, pw * 0.6, 5); } // ceiling light
  }
  g.fillStyle = 'rgba(0,0,0,0.85)';
  for (let i = 0; i <= n; i++) g.fillRect(i * pw - 2, 0, 4, H); // mullions
  g.fillRect(0, H * 0.62, W, 3); g.fillRect(0, 0, W, 6); g.fillRect(0, H - 8, W, 8);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.userData = { floorH, mullion };
  return t;
}

export async function buildStadium(renderer, layout, { quality = 'pro', Q = {}, onProgress = () => {} } = {}) {
  const hi = quality === 'pro';
  const group = new THREE.Group(); group.name = 'stadium';
  const uniforms = { uTime: { value: 0 }, uFlame: { value: 1 }, uRoofFade: { value: 1 } };

  // ---------- Architecture geometry: Blender-baked GLB (pro) or procedural ----------
  let geos = null, baked = false;
  if (Q.glb ?? hi) {
    try {
      const draco = new DRACOLoader().setDecoderPath('draco/');
      const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync('models/stadium_shell.glb', (e) => e.total && onProgress(0.15 + 0.35 * (e.loaded / e.total)));
      geos = {};
      gltf.scene.traverse((o) => { if (o.isMesh) { const key = o.name.replace(/[._]\d+$/, ''); o.updateWorldMatrix(true, false); const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); geos[key] = g; } });
      baked = !!geos.bowl;
      if (!baked) geos = null;
    } catch (e) { console.info('[milliy] no baked GLB, using procedural shell'); }
  }
  if (!geos) geos = buildShell({ quality });
  onProgress(0.55);

  // ---------- Materials ----------
  const memTex = TX.membraneTexture();
  const vc = (g) => baked && !!g?.attributes?.color;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const texLoader = new THREE.TextureLoader();
  const loadTex = (url, { srgb = false, repeat = [1, 1] } = {}) => {
    const t = texLoader.load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = maxAniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  // Photo-scanned PBR materials (Poly Haven, CC0)
  const CONC = 'tex/concrete', PAV = 'tex/pavers', FAB = 'tex/fabric'; // WebP (diffuse 2K, detail maps 1K)
  const pbr = Q.pbr ?? true;
  const concMaps = { map: loadTex(`${CONC}_diff.webp`, { srgb: true, repeat: [1.6, 1.6] }), ...(pbr ? { normalMap: loadTex(`${CONC}_nor.webp`, { repeat: [1.6, 1.6] }), roughnessMap: loadTex(`${CONC}_rough.webp`, { repeat: [1.6, 1.6] }) } : {}) };
  const fabN = pbr ? loadTex(`${FAB}_nor.webp`, { repeat: [6, 10] }) : null, fabR = pbr ? loadTex(`${FAB}_rough.webp`, { repeat: [6, 10] }) : null;

  // Blender light bake (COLOR_1): floodlights + plaza lamps with bounce light and shadows.
  // It replaces real-time direct diffuse light on the static architecture.
  const bakeK = { value: 2.6 }, directK = { value: 0.0 };
  uniforms.uBakeK = bakeK; uniforms.uDirectK = directK;
  const addBake = (m, key, g, k = 1) => {
    if (!baked || !g?.attributes?.color_1) return;
    const prev = m.onBeforeCompile;
    m.customProgramCacheKey = () => 'baked-' + key;
    m.onBeforeCompile = (sh, r) => {
      prev && prev.call(m, sh, r);
      sh.uniforms.uBakeK = bakeK; sh.uniforms.uDirectK = directK; sh.uniforms.uBakeM = { value: k };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 color_1; varying vec3 vBake;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake = color_1;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBake; uniform float uBakeK; uniform float uDirectK; uniform float uBakeM;')
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectDiffuse )\n irradiance += vBake * uBakeK * uBakeM * 3.14159;\n#endif')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse *= uDirectK;');
    };
  };

  const M = {};
  M.bowl = new THREE.MeshStandardMaterial({ color: 0xd2d3d4, ...concMaps, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 1, side: THREE.DoubleSide, vertexColors: vc(geos.bowl) });
  const vipTex = glassTexture(); vipTex.repeat.set(1 / 12, 1);
  M.glass = new THREE.MeshStandardMaterial({ color: 0x0a1116, roughness: 0.04, metalness: 0.85, emissive: 0xffffff, emissiveMap: vipTex, emissiveIntensity: 1.0, envMapIntensity: 1.6 });
  const led = TX.ledTexture([
    { text: 'MILLIY STADIUM', color: '#ffffff', bg: '#0a6b3b', accent: '#fff' },
    { text: "O'ZBEKISTON", color: '#7fd1ff', bg: '#071526' },
    { text: 'TOSHKENT', color: '#ffffff', bg: '#101826', accent: '#22c55e' },
    { text: 'CHIPTALAR ONLAYN', color: '#ffd34d', bg: '#140f04' },
    { text: 'WELCOME', color: '#ffffff', bg: '#0b1a4a', accent: '#60a5fa' },
    { text: 'SUPERLIGA', color: '#c4ffd9', bg: '#06281a' },
  ]);
  led.repeat.set(-1 / 14, 1); // negative: the ring is seen from inside, so un-mirror the text
  M.fascia = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: led, emissiveIntensity: 1.25, roughness: 0.4 });

  const membrane = (opts, mode) => {
    const m = new THREE.MeshStandardMaterial({ color: 0xf3f3ef, map: memTex, normalMap: fabN, normalScale: new THREE.Vector2(0.18, 0.18), roughnessMap: fabR, roughness: 0.75, side: THREE.DoubleSide, transparent: true, ...opts });
    m.customProgramCacheKey = () => 'membrane-' + mode;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed,1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; uniform float uTime; uniform float uFlame; uniform float uRoofFade;\n${FLAME_GLSL}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          ${mode === 'facade'
            ? 'float up = smoothstep(46.0, 4.0, vWp.y); totalEmissiveRadiance += flameColor(vWp, uTime) * (0.3 + 1.1 * up) * uFlame;'
            : 'float pk = smoothstep(38.0, 46.5, vWp.y); totalEmissiveRadiance += flameColor(vWp, uTime) * 0.45 * pk * uFlame + vec3(0.035,0.04,0.05);'}`)
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a *= uRoofFade;');
    };
    return m;
  };
  M.facade = membrane({ vertexColors: vc(geos.facade), color: 0xcfd0cc }, 'facade');
  memTex.repeat.set(1, 1);
  M.roofTop = membrane({ vertexColors: vc(geos.roofTop) }, 'roof');
  M.roofUnder = new THREE.MeshStandardMaterial({ color: 0xe3e6e6, normalMap: fabN, normalScale: new THREE.Vector2(0.15, 0.15), roughness: 0.8, side: THREE.DoubleSide, emissive: 0x9aa6a8, emissiveIntensity: baked ? 0.02 : 0.12, transparent: true, vertexColors: vc(geos.roofUnder) });
  M.roofUnder.onBeforeCompile = (sh) => { sh.uniforms.uRoofFade = uniforms.uRoofFade; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRoofFade;').replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a *= uRoofFade;'); };
  M.roofEdge = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.5, metalness: 0.6, transparent: true });
  M.trusses = new THREE.MeshStandardMaterial({ color: 0xb4b9be, roughness: 0.35, metalness: 0.7, transparent: true });
  M.columns = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.4, vertexColors: vc(geos.columns) });
  const curtain = glassTexture(5, 1.6, false); curtain.repeat.set(1 / 14, 3);
  M.concourse = new THREE.MeshStandardMaterial({ color: 0x0a0f18, roughness: 0.06, metalness: 0.6, emissive: 0xffffff, emissiveMap: curtain, emissiveIntensity: 0.9 });
  M.concourse.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; uniform float uTime; uniform float uFlame;\n${FLAME_GLSL}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= mix(vec3(1.0), flameColor(vWp, uTime) * 1.6, 0.7 * uFlame);');
  };
  M.closure = new THREE.MeshStandardMaterial({ color: 0x8a8c90, ...concMaps, roughness: 1, side: THREE.DoubleSide, vertexColors: vc(geos.closure) });
  M.plaza = new THREE.MeshStandardMaterial({ color: 0xffffff, map: loadTex(`${PAV}_diff.webp`, { srgb: true, repeat: [2.5, 2.5] }), ...(pbr ? { normalMap: loadTex(`${PAV}_nor.webp`, { repeat: [2.5, 2.5] }), roughnessMap: loadTex(`${PAV}_rough.webp`, { repeat: [2.5, 2.5] }) } : {}), roughness: 1, vertexColors: vc(geos.plaza) });
  const BAKE_M = { facade: 0.28, roofTop: 0.5, columns: 0.6 };
  for (const k of ['bowl', 'facade', 'roofTop', 'roofUnder', 'columns', 'closure', 'plaza', 'trusses', 'roofEdge']) if (M[k]) addBake(M[k], k, geos[k], BAKE_M[k] ?? 1);

  const meshes = {};
  for (const [k, g] of Object.entries(geos)) {
    if (!M[k]) continue;
    const m = new THREE.Mesh(g, M[k]); m.name = k; m.matrixAutoUpdate = false; m.updateMatrix();
    meshes[k] = m; group.add(m);
  }
  // roof pieces render after opaque so fading works
  { let o = 2; for (const k of ['roofUnder', 'trusses', 'roofEdge', 'roofTop', 'facade']) if (meshes[k]) meshes[k].renderOrder = o++; } // fixed order: no sorting flicker

  // ---------- Pitch ----------
  {
    const shape = new THREE.Shape(); const tmp = {};
    for (let i = 0; i <= 400; i++) { rr(i / 400, 0, tmp); if (i === 0) shape.moveTo(tmp.x, -tmp.z); else shape.lineTo(tmp.x, -tmp.z); }
    const g = new THREE.ShapeGeometry(shape, 1);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + P.HX) / (2 * P.HX), 1 - (pos.getZ(i) + P.HZ) / (2 * P.HZ));
    const pt = TX.pitchTexture(renderer, Q.pitchTex || (hi ? 4096 : 2048));
    const smooth = TX.smoothNoiseTexture();
    const blades = TX.bladeTexture();
    blades.anisotropy = renderer.capabilities.getMaxAnisotropy();
    // Turf shading shared by the base surface and the grass shells:
    //  - mowing stripes from blades leaning in alternating directions: lighter when they lean away from you
    //  - two scales of colour variation + drier patches
    const TURF = `
      float stripeW = ${(P.pitch.L / 18).toFixed(4)};
      float lean = mod(floor(vWpG.x / stripeW), 2.0) < 0.5 ? 1.0 : -1.0;
      float leanZ = mod(floor(vWpG.z / stripeW), 2.0) < 0.5 ? 1.0 : -1.0;
      vec3 Dv = normalize(vWpG - cameraPosition);
      float sheen = 1.0 + 0.26 * lean * Dv.x + 0.06 * leanZ * Dv.z;
      float n1 = texture2D(uSmooth, vWpG.xz / 13.0).r, n2 = texture2D(uSmooth, vWpG.xz / 2.7).r;
      diffuseColor.rgb *= sheen * (1.0 + (n1 - 0.5) * 0.16 + (n2 - 0.5) * 0.1);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 1.03, 0.78), smoothstep(0.62, 0.9, n1) * 0.3);
      diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114))), diffuseColor.rgb, 1.14);`;
    const grassU = { uSmooth: { value: smooth }, uBlade: { value: blades }, uShells: { value: 0 }, uTime: uniforms.uTime };
    const turf = (m, shell, N = 1) => {
      m.customProgramCacheKey = () => (shell ? 'turf-shell' : 'turf-base');
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, grassU);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWpG; varying float vLayer; uniform float uTime;`)
          .replace('#include <begin_vertex>', shell ? `#include <begin_vertex>
            float layer = (float(gl_InstanceID) + 1.0) / ${N.toFixed(1)}; vLayer = layer;
            float lean0 = mod(floor(transformed.x / ${(P.pitch.L / 18).toFixed(4)}), 2.0) < 0.5 ? 1.0 : -1.0;
            transformed.y += layer * 0.045;
            transformed.x += lean0 * layer * layer * 0.02 + sin(uTime * 1.3 + transformed.x * 0.7 + transformed.z * 0.4) * layer * layer * 0.004;`
            : '#include <begin_vertex>\nvLayer = 0.0;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWpG = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWpG; varying float vLayer; uniform sampler2D uSmooth; uniform sampler2D uBlade; uniform float uShells;')
          .replace('#include <map_fragment>', `#include <map_fragment>
            float camD = length(cameraPosition - vWpG);
            float near = smoothstep(42.0, 10.0, camD) * uShells;
            ${shell ? `
            float bl = texture2D(uBlade, vWpG.xz * 1.1).r;
            if (bl < vLayer || vLayer > near) discard;      // blades thin out toward the tips, shells fade with distance
            diffuseColor.rgb *= mix(0.62, 1.12, vLayer);     // dark roots, bright tips` : `
            diffuseColor.rgb *= mix(1.0, 0.7, near);          // soil/root level under the blades`}
            ${TURF}`);
      };
      return m;
    };
    const mat = turf(new THREE.MeshStandardMaterial({ map: pt, roughness: 0.86, color: 0xffffff }), false);
    if (hi) { const bn = TX.noiseTexture(256, 1, 9); bn.repeat.set(420, 300); mat.bumpMap = bn; mat.bumpScale = 0.6; }
    const pitch = new THREE.Mesh(g, mat); pitch.name = 'pitch'; pitch.position.y = 0.01; pitch.receiveShadow = !!Q.shadows;
    group.add(pitch);
    if (Q.grass ?? (hi ? 12 : 0)) {
      const N = Q.grass ?? 12;
      const shells = new THREE.InstancedMesh(g, turf(new THREE.MeshStandardMaterial({ map: pt, roughness: 0.9, color: 0xffffff }), true, N), N);
      shells.position.y = 0.01; shells.receiveShadow = !!Q.shadows; shells.name = 'grass-shells'; shells.frustumCulled = false; shells.visible = false;
      group.add(shells);
      grassU.shellMesh = shells;
    }
    var setGrass = (on) => { grassU.uShells.value = on; if (grassU.shellMesh) grassU.shellMesh.visible = on > 0.01; };
  }

  // ---------- Goals ----------
  {
    const postM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
    const net = TX.netTexture(); net.repeat.set(30, 10);
    const netM = new THREE.MeshStandardMaterial({ color: 0xffffff, map: net, alphaMap: net, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 1 });
    netM.onBeforeCompile = (sh) => { // nets breathe in the wind, pinned at the edges
      sh.uniforms.uTime = uniforms.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n float pin = sin(uv.x * 3.14159) * sin(uv.y * 3.14159);\n transformed.z += pin * (sin(uTime * 1.6 + position.x * 1.9 + position.y * 1.3) * 0.05 + sin(uTime * 3.1 + position.x * 4.0) * 0.015);');
    };
    for (const sgn of [-1, 1]) {
      const g = new THREE.Group();
      const post = new THREE.CylinderGeometry(0.06, 0.06, 2.44, 10);
      for (const z of [-3.66, 3.66]) { const m = new THREE.Mesh(post, postM); m.position.set(0, 1.22, z); g.add(m); }
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 7.44, 10), postM); bar.rotation.x = Math.PI / 2; bar.position.y = 2.44; g.add(bar);
      const netG = new THREE.Group();
      const back = new THREE.Mesh(new THREE.PlaneGeometry(7.32, 2.44, 24, 8), netM); back.position.set(2.0, 1.22, 0); back.rotation.y = Math.PI / 2; netG.add(back);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 7.32, 6, 24), netM); top.rotation.x = -Math.PI / 2; top.position.set(1.0, 2.44, 0); netG.add(top);
      for (const z of [-3.66, 3.66]) { const side = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.44, 6, 8), netM); side.position.set(1.0, 1.22, z); netG.add(side); }
      g.add(netG);
      g.position.x = sgn * P.pitch.L / 2; if (sgn < 0) g.rotation.y = Math.PI;
      if (Q.shadows) g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      group.add(g);
    }
  }

  // ---------- Pitch-side LED boards ----------
  const adTex = TX.adBoardTexture(); adTex.repeat.set(3, 1);
  {
    const mat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: adTex, emissiveIntensity: 1.1 });
    const backM = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.6 });
    const H = 0.9;
    const segs = [[-33, 38.5, 34, Math.PI], [33, 38.5, 34, Math.PI], [0, -38.5, 100, 0], // gap on the main side for the dugouts
      [57.5, 0, 56, -Math.PI / 2], [-57.5, 0, 56, Math.PI / 2]];
    for (const [x, z, len, ry] of segs) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(len, H, 0.12), [backM, backM, backM, backM, mat, backM]);
      b.position.set(x, H / 2, z); b.rotation.y = ry; group.add(b);
    }
  }

  // ---------- Floodlights on the inner roof edge ----------
  const floods = floodlightLayout(hi ? 1.25 : 2.5);
  {
    const geo = new THREE.BoxGeometry(0.8, 0.5, 0.3);
    const mat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xfff6e8, emissiveIntensity: hi ? 9 : 4 });
    const inst = new THREE.InstancedMesh(geo, mat, floods.length);
    const m4 = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
    floods.forEach((f, i) => { e.set(-0.7, Math.atan2(-f.n[0], -f.n[1]), 0, 'YXZ'); q.setFromEuler(e); v.set(...f.pos); m4.compose(v, q, s); inst.setMatrixAt(i, m4); });
    inst.name = 'floodlights';
    group.add(inst);
    meshes.floods = inst;
  }

  // ---------- Atmosphere: volumetric floodlight beams + lamp glare ----------
  const atmos = { beams: { value: 0 }, glare: { value: 1 } };
  {
    const beamMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uTime: uniforms.uTime, uK: atmos.beams },
      vertexShader: `varying float vT; varying vec3 vN; varying vec3 vV; varying vec3 vWp;
        void main(){ vT = 1.0 - uv.y; vec4 wp = modelMatrix * vec4(position,1.0); vWp = wp.xyz;
          vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `varying float vT; varying vec3 vN; varying vec3 vV; varying vec3 vWp; uniform float uTime; uniform float uK;
        void main(){
          float edge = pow(abs(dot(vN, vV)), 3.5);
          float along = pow(1.0 - vT, 1.6) * smoothstep(0.0, 0.05, vT);
          float dust = 0.7 + 0.3 * sin(vWp.x * 0.35 + uTime * 0.25) * sin(vWp.z * 0.3 - uTime * 0.2 + vWp.y * 0.2);
          float a = edge * along * dust * uK;
          gl_FragColor = vec4(vec3(1.0, 0.95, 0.86), a); // additive: colour * alpha
        }`,
    });
    const beams = new THREE.Group(); beams.name = 'beams';
    const src = floodlightLayout(hi ? 14 : 22);
    const down = new THREE.Vector3(0, -1, 0);
    for (const f of src) {
      const p = new THREE.Vector3(...f.pos), aim = new THREE.Vector3(-f.pos[0] * 0.35, 0, -f.pos[2] * 0.35);
      const dir = aim.clone().sub(p); const len = dir.length(); dir.normalize();
      const g = new THREE.CylinderGeometry(0.6, len * 0.17, len, 20, 1, true); g.translate(0, -len / 2, 0);
      const m = new THREE.Mesh(g, beamMat); m.position.copy(p); m.quaternion.setFromUnitVectors(down, dir);
      m.renderOrder = 4; m.frustumCulled = false; beams.add(m);
    }
    group.add(beams);
    atmos.beamGroup = beams;

    // glare halo on every floodlight head
    const c = document.createElement('canvas'); c.width = c.height = 128; const g2 = c.getContext('2d');
    const gr = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.08, 'rgba(255,248,235,0.9)'); gr.addColorStop(0.3, 'rgba(255,230,200,0.18)'); gr.addColorStop(1, 'rgba(255,220,190,0)');
    g2.fillStyle = gr; g2.fillRect(0, 0, 128, 128);
    const pos = []; for (const f of floods) pos.push(f.pos[0] - f.n[0] * 0.3, f.pos[1] - 0.2, f.pos[2] - f.n[1] * 0.3);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const glareMat = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 7.5, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff, toneMapped: false, fog: false });
    const glare = new THREE.Points(pg, glareMat); glare.renderOrder = 5; glare.name = 'glare';
    group.add(glare);
    atmos.glareMat = glareMat; atmos.glarePts = glare;
  }

  // ---------- Big screens at both ends ----------
  const screenTex = TX.screenTexture(null);
  {
    const mat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: screenTex, emissiveIntensity: 1.4 });
    const frameM = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.5, metalness: 0.5 });
    for (const sgn of [-1, 1]) {
      const W = 10.5, H = 5.6;
      const scr = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.4), [frameM, frameM, frameM, frameM, mat, frameM]);
      scr.position.set(sgn * (P.HX + 33.2), 30.6, 0); scr.rotation.y = sgn > 0 ? -Math.PI / 2 : Math.PI / 2;
      group.add(scr);
    }
  }

  // ---------- Seats (instanced) ----------
  const seats = buildSeats(layout, hi);
  group.add(seats.mesh);

  // ---------- Details: aisle steps, rails, portals, signs, tunnel, dugouts, flags, cameras ----------
  const detailConcrete = new THREE.MeshStandardMaterial({ color: 0xbfc1c3, ...concMaps, roughness: 1 });
  group.add(buildDetails(layout, { concrete: detailConcrete, uniforms, quality }));

  // ---------- Section overlays (hover / picking) ----------
  const overlays = new THREE.Group(); overlays.name = 'overlays';
  for (const s of layout.sections) {
    const m = new THREE.Mesh(sectionSurface(s, hi ? 18 : 10), new THREE.MeshBasicMaterial({ color: 0x3cf2b0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
    m.userData.section = s; m.renderOrder = 8;
    overlays.add(m);
  }
  group.add(overlays);
  onProgress(0.85);

  const update = (t, dt) => {
    uniforms.uTime.value = t;
    led.offset.x = (t * 0.008) % 1;
    adTex.offset.x = (t * 0.02) % 1;
  };

  const setRoofFade = (f) => {
    uniforms.uRoofFade.value = f;
    for (const k of ['roofEdge', 'trusses']) if (meshes[k]) meshes[k].material.opacity = f;
    for (const k of ['roofTop', 'roofUnder', 'facade', 'roofEdge', 'trusses']) if (meshes[k]) { meshes[k].material.depthWrite = f > 0.98; meshes[k].visible = f > 0.01; }
    if (meshes.floods) meshes.floods.visible = f > 0.3;
    atmos.glarePts.visible = f > 0.3;
  };

  /** night = 1 (floodlights, facade lighting, night light bake), 0 = full daylight */
  const floodMat = meshes.floods?.material, baseFlood = floodMat?.emissiveIntensity ?? 1;
  const glassBase = M.glass.emissiveIntensity, concBase = M.concourse.emissiveIntensity, underBase = M.roofUnder.emissiveIntensity;
  const setNight = (k, floods = k) => {
    uniforms.uFlame.value = k;
    uniforms.uBakeK.value = 2.6 * k;          // baked floodlight/lamp light
    uniforms.uDirectK.value = 1 - k;           // real-time sun on the architecture
    if (floodMat) floodMat.emissiveIntensity = 0.25 + (baseFlood - 0.25) * floods;
    M.glass.emissiveIntensity = glassBase * (0.25 + 0.75 * k);
    M.concourse.emissiveIntensity = concBase * (0.15 + 0.85 * k);
    M.roofUnder.emissiveIntensity = underBase * k;
    atmos.nightK = floods;
  };
  if (Q.tier && Q.tier !== 'low') { // daylight shadows: the roof shades the stands, players shade the pitch
    for (const k of ['roofTop', 'roofUnder', 'facade', 'roofEdge', 'trusses', 'bowl', 'columns', 'closure']) if (meshes[k]) meshes[k].castShadow = true;
    for (const k of ['bowl', 'plaza', 'closure', 'columns']) if (meshes[k]) meshes[k].receiveShadow = true;
    seats.mesh.receiveShadow = true;
    group.getObjectByName('pitch').receiveShadow = true;
    const sh = group.getObjectByName('grass-shells'); if (sh) sh.receiveShadow = true;
    group.traverse((o) => { if (o.isMesh && o.parent && o.parent.type === 'Group' && o.geometry?.type === 'CylinderGeometry' && o.material?.color?.getHex?.() === 0xffffff) o.castShadow = true; });
  }

  /** beams: 0..1 strength of volumetric light, glare: 0..1 halo strength */
  const setAtmos = (beams, glare) => {
    const nk = atmos.nightK ?? 1;
    atmos.beams.value = beams * 0.11 * nk; atmos.beamGroup.visible = beams * nk > 0.001;
    atmos.glareMat.opacity = glare * nk; atmos.glarePts.visible = atmos.glarePts.visible && nk > 0.05;
  };
  return { group, meshes, seats, overlays, uniforms, update, setRoofFade, setAtmos, setGrass, setNight, screenTex, baked, floods };
}

function seatGeometry(hi) {
  const parts = [];
  const pan = new THREE.BoxGeometry(0.44, 0.07, 0.4); pan.translate(0, 0.42, 0.05); parts.push(pan);
  const back = new THREE.BoxGeometry(0.44, 0.42, 0.05); back.translate(0, 0.21, 0); back.rotateX(-0.2); back.translate(0, 0.46, -0.16); parts.push(back);
  if (hi) { const stem = new THREE.BoxGeometry(0.07, 0.4, 0.07); stem.translate(0, 0.2, -0.05); parts.push(stem); }
  const merged = new THREE.BufferGeometry();
  // manual merge (all non-indexed to keep it simple)
  const arrays = parts.map((p) => p.toNonIndexed());
  let n = 0; arrays.forEach((a) => (n += a.attributes.position.count));
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const a of arrays) { pos.set(a.attributes.position.array, o * 3); nor.set(a.attributes.normal.array, o * 3); o += a.attributes.position.count; }
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return merged;
}

function buildSeats(layout, hi) {
  const { seats } = layout;
  const geo = seatGeometry(hi);
  const glow = new Float32Array(seats.n);
  geo.setAttribute('aGlow', new THREE.InstancedBufferAttribute(glow, 1));
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.0 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow;');
  };
  const mesh = new THREE.InstancedMesh(geo, mat, seats.n);
  mesh.name = 'seats';
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < seats.n; i++) {
    v.set(seats.pos[i * 3], seats.pos[i * 3 + 1], seats.pos[i * 3 + 2]);
    q.setFromAxisAngle(up, seats.yaw[i]);
    m4.compose(v, q, s); mesh.setMatrixAt(i, m4);
  }
  mesh.instanceMatrix.needsUpdate = true;
  // baked-ish lighting factor per seat: under the upper tier overhang and the roof it gets darker
  const shade = new Float32Array(seats.n);
  for (let i = 0; i < seats.n; i++) {
    const x = seats.pos[i * 3], z = seats.pos[i * 3 + 2];
    const tier = seats.tier[i], r = seats.row[i];
    const f = tier === 0 ? 1.0 - 0.45 * THREE.MathUtils.smoothstep(r, 13, 21) : 0.92 - 0.25 * (r / P.upper.rows);
    shade[i] = f * (0.92 + 0.16 * ((Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1 + 1) % 1 * 0.5);
  }
  const col = new THREE.Color();
  const base = new Float32Array(seats.n * 3);
  for (let i = 0; i < seats.n; i++) { for (let k = 0; k < 3; k++) base[i * 3 + k] = seats.color[i * 3 + k] * shade[i]; }
  mesh.instanceColor = new THREE.InstancedBufferAttribute(base.slice(), 3);

  const FREE = new THREE.Color('#2ff5a8'), SOLD = new THREE.Color('#2a2f36'), PICK = new THREE.Color('#ffc935'), HOVER = new THREE.Color('#ffffff');
  const api = {
    mesh, glow,
    /** colour everything naturally; if section given, show availability in it and dim the rest */
    paint({ free = null, section = null, cart = new Set(), mine = new Set(), hover = -1 } = {}) {
      const ic = mesh.instanceColor.array;
      for (let i = 0; i < seats.n; i++) {
        const inSec = section && seats.sec[i] === section.index;
        let r = base[i * 3], g = base[i * 3 + 1], b = base[i * 3 + 2], gl = 0;
        if (section) {
          if (inSec) {
            const c = cart.has(i) ? PICK : free && free[i] ? FREE : SOLD;
            r = c.r; g = c.g; b = c.b; gl = cart.has(i) ? 0.9 : free && free[i] ? 0.55 : 0;
          } else { r *= 0.55; g *= 0.55; b *= 0.6; }
        }
        if (mine.has(i)) { r = PICK.r; g = PICK.g; b = PICK.b; gl = section && !inSec ? 0.4 : 0.9; }
        if (i === hover) { r = HOVER.r; g = HOVER.g; b = HOVER.b; gl = 1.2; }
        ic[i * 3] = r; ic[i * 3 + 1] = g; ic[i * 3 + 2] = b; glow[i] = gl;
      }
      mesh.instanceColor.needsUpdate = true;
      geo.attributes.aGlow.needsUpdate = true;
    },
    /** fast path: update a handful of seats */
    set(i, c, gl) { const ic = mesh.instanceColor.array; ic[i * 3] = c.r; ic[i * 3 + 1] = c.g; ic[i * 3 + 2] = c.b; glow[i] = gl; mesh.instanceColor.needsUpdate = true; geo.attributes.aGlow.needsUpdate = true; },
    colors: { FREE, SOLD, PICK, HOVER },
  };
  return api;
}
