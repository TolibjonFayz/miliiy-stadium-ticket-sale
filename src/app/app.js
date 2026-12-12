import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import QRCode from 'qrcode';
import { buildLayout, availability } from '../core/layout.js';
import { P } from '../core/geometry.js';
import { buildStadium } from './stadium.js';
import { buildCity, buildSky } from './city.js';
import { MATCHES, T, fmtUZS, matchLabel, matchWhen, priceOf, GATES, KITS, SHORT } from './data.js';
import { createMatch } from './match.js';
import { createCrowdAudio } from './audio.js';
import { uzFlagTexture } from './textures.js';
import { pickTier, TIER_LABEL, TIERS, targetDpr } from './quality.js';
import { createTimeOfDay } from './timeofday.js';
import * as API from './api.js';

const LOGO = `<svg viewBox="0 0 64 40" aria-hidden="true"><path d="M2 38 L2 22 Q8 4 14 22 Q20 4 26 22 Q32 2 38 22 Q44 4 50 22 Q56 4 62 22 L62 38" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round"/><path d="M14 22 L14 38 M26 22 L26 38 M38 22 L38 38 M50 22 L50 38" stroke="currentColor" stroke-width="2.4"/></svg>`;
const HEAT = [[400000, '#ffc935'], [250000, '#ff7a59'], [90000, '#b18cff'], [60000, '#38bdf8'], [0, '#2ff5a8']];
const heatColor = (p) => HEAT.find(([min]) => p >= min)[1];
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export async function startApp() {
  const Q = pickTier();            // low | medium | high (auto, or forced with ?q= / the quality button)
  const quality = Q.modules;       // 'pro' geometry for medium/high, 'lite' for phones
  const hi = Q.post;               // post-processing pipeline on medium/high
  let degrade = 0;                 // runtime auto-degrade steps (0 = everything on)
  console.info('[milliy] quality', Q.tier, Q.auto ? '(auto)' : '(forced)', Q.gpu || '');
  const S = {
    lang: localStorage.getItem('milliy-lang') || 'uz',
    match: MATCHES[0], free: null, cart: new Map(), mode: 'intro',
    section: null, seat: -1, hoverSection: null, hoverSeat: -1, roof: true, crowd: true, mine: new Set(),
  };
  const t = () => T[S.lang];

  // ---------------------------------------------------------------- DOM
  const root = document.getElementById('app');
  root.innerHTML = `
  <canvas id="gl"></canvas>
  <div id="loader"><div class="ld-logo">${LOGO}</div><div class="ld-title">MILLIY STADIUM</div><div class="ld-bar"><i></i></div><div class="ld-txt"></div></div>
  <header id="top">
    <a class="brand" href="#" data-act="home">${LOGO}<b>MILLIY STADIUM</b><span class="sep"></span><span data-t="tickets"></span></a>
    <div class="top-r">
      <button class="match-btn" data-act="matches"><span class="dot"></span><span class="m-title"></span><span class="m-when"></span><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>
      <select class="sel lang-sel" aria-label="Til / Язык / Language"><option value="uz">O'zbekcha</option><option value="ru">Русский</option><option value="en">English</option></select>
      <button class="tod-btn" data-act="tod" title="">🌙</button>
      <select class="sel q-sel" aria-label="Sifat / Качество / Quality"></select>
      <button class="snd-btn" data-act="sound" title="Sound"><svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path class="w1" d="M16 9a4 4 0 010 6" fill="none" stroke="currentColor" stroke-width="1.8"/><path class="w2" d="M18.5 6.5a8 8 0 010 11" fill="none" stroke="currentColor" stroke-width="1.8"/><path class="x" d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="1.8"/></svg></button>
      <button class="cart-btn" data-act="cart"><svg viewBox="0 0 24 24"><path d="M3 5h3l2.2 10.2a2 2 0 002 1.6h7.6a2 2 0 002-1.5L21 8H7" fill="none" stroke="currentColor" stroke-width="1.8"/></svg><i class="badge">0</i></button>
    </div>
    <div id="match-menu" class="menu"></div>
  </header>
  <section id="hero">
    <div class="eyebrow"></div>
    <h1>MILLIY<br/>STADIUM</h1>
    <p class="sub" data-t="heroSub"></p>
    <div class="fixture"><div class="teams"></div><div class="when"></div></div>
    <div class="hero-cta"><button class="btn gold" data-act="choose"><span data-t="choose"></span> →</button><button class="btn ghost" data-act="tv">📺 <span data-t="watch"></span></button></div>
    <button class="install-btn" data-act="install" hidden>⬇ <span data-t="install"></span></button>
  </section>
  <div id="info"><div class="code"></div><div class="lines"><div class="l1"></div><div class="l2"></div></div></div>
  <div id="actions"></div>
  <div id="legend"></div>
  <div id="hint"></div>
  <div id="tip"></div>
  <div id="toast"></div>
  <div id="tvbug"><b class="h"></b><span class="sc"></span><b class="a"></b><i class="min"></i><em class="rp" data-t="replay"></em></div>
  <div id="credit">Ovoz / Sound: <a href="https://opengameart.org/content/free-crowd-cheering-sounds" target="_blank" rel="noopener">Gregor Quendel</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC-BY 4.0</a> · Textures: Poly Haven (CC0)</div>
  ${API.DEMO ? '<div id="demo" data-t="demo"></div>' : ''}
  <div id="todfade"><div class="tf-ic"></div><div class="tf-t"></div><div class="tf-bar"><i></i></div></div>
  <div id="ctxlost"><div class="ld-logo">${LOGO}</div><p></p></div>
  <aside id="drawer"><div class="dr-inner"></div></aside>
  <div id="scrim"></div>`;
  const $ = (s) => root.querySelector(s);
  const canvas = $('#gl');
  const setLoad = (p, txt) => { $('#loader .ld-bar i').style.width = `${Math.round(p * 100)}%`; if (txt) $('#loader .ld-txt').textContent = txt; };
  setLoad(0.03, t().loading + '…');
  await new Promise((r) => setTimeout(r, 30));

  // ---------------------------------------------------------------- Renderer
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !hi, powerPreference: 'high-performance', stencil: false, depth: true });
  renderer.setPixelRatio(targetDpr(Q)); // high/ultra supersample above the screen's pixel density
  if (Q.shadows) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = hi ? THREE.NoToneMapping : THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x070a14, hi ? 0.00055 : 0.0009);
  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.3, 9000);
  camera.position.set(250, 105, 270);
  if (camera.aspect < 0.9) { camera.fov = 64; camera.updateProjectionMatrix(); }

  // Real HDRIs (Poly Haven, CC0): night-city reflections + real starry sky
  const { HDRLoader } = await import('three/examples/jsm/loaders/HDRLoader.js');
  const hdrLoader = new HDRLoader();
  const [envHdr, skyHdr] = await Promise.all([
    hdrLoader.loadAsync('hdri/env_night_512.hdr'),
    new THREE.TextureLoader().loadAsync('hdri/sky_night.webp'), // gamma-coded 8-bit sky (decoded in the sky shader)
  ]);
  {
    envHdr.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromEquirectangular(envHdr).texture;
    scene.environmentIntensity = 0.12;
    envHdr.dispose(); pm.dispose();
    skyHdr.minFilter = THREE.LinearFilter; skyHdr.magFilter = THREE.LinearFilter; skyHdr.generateMipmaps = false;
  }
  const hemi = new THREE.HemisphereLight(0x8aa2e6, 0x1a2418, hi ? 0.16 : 0.3); scene.add(hemi);
  // Floodlights: spotlights on the inner roof ring aimed across the bowl (they don't light the city)
  const floodTargets = [];
  for (let k = 0; k < Q.spots; k++) {
    const a = (k / Q.spots) * Math.PI * 2 + Math.PI / 4;
    const sp = new THREE.SpotLight(0xfff1de, (hi ? 6500 : 7000) * (4 / Q.spots), 280, 1.15, 0.7, 1.6);
    if (Q.shadows && k % 2 === 0) { // two crossing floodlight shadows for players, ball and goals
      const sm = Q.tier === 'ultra' ? 4096 : 2048; sp.castShadow = true; sp.shadow.mapSize.set(sm, sm); sp.shadow.camera.near = 20; sp.shadow.camera.far = 170;
      sp.shadow.bias = -0.0004; sp.shadow.normalBias = 0.03; sp.shadow.focus = 0.55; // tight frustum on the pitch → crisp shadows
    }
    if (Q.shadows) sp.intensity *= k % 2 === 0 ? 1.5 : 0.5; // shadow-casting floodlights dominate so the shadows read
    sp.position.set(Math.cos(a) * 62, 35, Math.sin(a) * 46);
    sp.target.position.set(-Math.cos(a) * 26, 0, -Math.sin(a) * 18);
    scene.add(sp, sp.target); floodTargets.push(sp);
  }
  const moon = new THREE.DirectionalLight(0x8fa6ff, 0.12); moon.position.set(-300, 260, -450); scene.add(moon);

  const sky = buildSky(skyHdr); scene.add(sky);
  setLoad(0.08);

  // ---------------------------------------------------------------- Content
  const layout = buildLayout();
  setLoad(0.14);
  const stadium = await buildStadium(renderer, layout, { quality, Q, onProgress: (p) => setLoad(p) });
  scene.add(stadium.group);
  const city = buildCity(renderer, { quality, Q });
  scene.add(city);
  const audio = createCrowdAudio();
  const crowdU = { uTime: { value: 0 }, uWaveAng: { value: 0 }, uWaveAmp: { value: 0 }, uCheer: { value: 0 } };
  const cheer = { until: -1 };
  let matchMinute = 23;
  const redrawScreen = (goal = false) => stadium.screenTex.redraw({ ...matchLabel(S.match, S.lang), when: matchWhen(S.match, S.lang), score: game.score, minute: Math.floor(matchMinute), goal });
  const game = createMatch({
    kits: KITS[MATCHES[0].id],
    onAttack: (on) => audio.attack(on),
    onGoal: () => {
      cheer.until = clock.getElapsed() + 9; // the whole crowd jumps
      if (S.mode === 'tv') tv.replayAt = clock.getElapsed() + 3.6;
      audio.goal();                         // and roars, loud
      redrawScreen();                       // scoreboard just updates the score, no on-screen text
    },
  });
  scene.add(game.group);
  if (Q.tier !== 'low') game.group.traverse((o) => { if (o.isMesh) o.castShadow = true; }); // floodlight (high) and sun (medium/high) shadows
  const wave = { next: 14, t0: -1, ang0: 0 };
  setLoad(0.92);

  // ---------------------------------------------------------------- Post-processing (Pro)
  let composer = null, dof = null, dofPass = null, n8 = null, bloom = null, toneFx = null, PPmod = null;
  if (hi) {
    const PP = await import('postprocessing');
    const { N8AOPostPass } = await import('n8ao');
    composer = new PP.EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
    composer.addPass(new PP.RenderPass(scene, camera));
    n8 = new N8AOPostPass(scene, camera, window.innerWidth, window.innerHeight);
    n8.configuration.aoRadius = 2.5; n8.configuration.distanceFalloff = 1.0; n8.configuration.intensity = 2.2;
    n8.configuration.halfRes = Q.aoHalf; n8.configuration.gammaCorrection = false; n8.configuration.aoSamples = Q.aoSamples; n8.configuration.denoiseSamples = Q.tier === 'ultra' ? 12 : Q.tier === 'high' ? 8 : 6;
    composer.addPass(n8);
    dof = new PP.DepthOfFieldEffect(camera, { worldFocusDistance: 60, worldFocusRange: 70, bokehScale: 0, resolutionScale: Q.dofRes });
    dofPass = new PP.EffectPass(camera, dof); dofPass.enabled = false;
    composer.addPass(dofPass);
    bloom = new PP.BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.0, luminanceSmoothing: 0.3, intensity: 0.95, radius: 0.7 });
    const vignette = new PP.VignetteEffect({ darkness: 0.55, offset: 0.28 });
    const tone = new PP.ToneMappingEffect({ mode: PP.ToneMappingMode.AGX }); toneFx = tone; PPmod = PP;
    composer.addPass(new PP.EffectPass(camera, bloom, vignette, tone));
    composer.addPass(new PP.EffectPass(camera, new PP.SMAAEffect({ preset: PP.SMAAPreset[Q.smaa] ?? PP.SMAAPreset.MEDIUM })));
    // contrast-adaptive sharpening: crisp detail without halos (clamped to the local min/max)
    if (Q.sharpen > 0) {
      class SharpenEffect extends PP.Effect {
        constructor(amount) {
          super('Sharpen', `uniform float amount;
            void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
              vec3 n = texture2D(inputBuffer, uv + vec2(0.0, texelSize.y)).rgb, s = texture2D(inputBuffer, uv - vec2(0.0, texelSize.y)).rgb;
              vec3 e = texture2D(inputBuffer, uv + vec2(texelSize.x, 0.0)).rgb, w = texture2D(inputBuffer, uv - vec2(texelSize.x, 0.0)).rgb;
              vec3 c = inputColor.rgb, mn = min(c, min(min(n, s), min(e, w))), mx = max(c, max(max(n, s), max(e, w)));
              outputColor = vec4(clamp(c + (4.0 * c - n - s - e - w) * amount, mn, mx), inputColor.a);
            }`, { attributes: PP.EffectAttribute.CONVOLUTION, uniforms: new Map([['amount', new THREE.Uniform(amount)]]) });
        }
      }
      composer.addPass(new PP.EffectPass(camera, new SharpenEffect(Q.sharpen)));
    }
  }

  // ---------------------------------------------------------------- Night / day / sunset
  const tod = createTimeOfDay({ scene, renderer, stadium, city, nightSky: sky, hemi, moon, spots: floodTargets, Q, bloom });
  let todFog = null;
  const TOD_ORDER = ['night', 'day', 'sunset'], TOD_ICON = { night: '🌙', day: '☀️', sunset: '🌇' };
  function setTod(name) {
    // AgX keeps the floodlit night natural; ACES gives daylight its colour
    if (toneFx) toneFx.mode = name === 'night' ? PPmod.ToneMappingMode.AGX : PPmod.ToneMappingMode.ACES_FILMIC;
    // (phones keep AgX: changing renderer.toneMapping would recompile every material)
    const r = tod.set(name);
    for (const o of stadium.overlays.children) { o.material.blending = name === 'night' ? THREE.AdditiveBlending : THREE.NormalBlending; o.material.needsUpdate = true; }
    if (S.free) repaint(); todFog = r.fog ? r : null; localStorage.setItem('milliy-tod', name); const b = root.querySelector('.tod-btn'); if (b) { b.textContent = TOD_ICON[name]; b.title = T[S.lang][name]; } }
  // smooth switch: cover the screen with a soft sky-coloured card, swap the lighting underneath, reveal
  let todBusy = false;
  const waitFrames = (n) => new Promise((res) => { const f = () => (--n <= 0 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  async function switchTod(name) {
    if (todBusy || name === tod.current) return;
    todBusy = true;
    const f = $('#todfade'); f.dataset.tod = name;
    f.querySelector('.tf-ic').textContent = TOD_ICON[name]; f.querySelector('.tf-t').textContent = T[S.lang][name];
    f.classList.add('on');
    await new Promise((r) => setTimeout(r, 420));
    try { setTod(name); } catch (e) { console.error('[milliy] time of day', e); }
    await waitFrames(4);
    f.classList.remove('on');
    await new Promise((r) => setTimeout(r, 600));
    todBusy = false;
  }

  // ---------------------------------------------------------------- Controls & camera flights
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.06;
  controls.target.set(0, 12, 0);
  controls.autoRotate = true; controls.autoRotateSpeed = 0.35;
  controls.maxPolarAngle = 1.42; controls.minDistance = 60; controls.maxDistance = 520;
  controls.enablePan = false;

  // portrait phones need the camera further back to fit the stadium
  const portrait = () => camera.aspect < 0.9;
  const fit = () => (portrait() ? 1.12 : 1);
  const fovFor = (m) => (portrait() ? { intro: 64, map: 66, section: 64, seat: 78 } : { intro: 42, map: 42, section: 45, seat: 62 })[m];
  let flight = null;
  function flyTo(pos, target, { dur = 1.9, via = null, done = null, fov = null } = {}) {
    const p0 = camera.position.clone(), t0 = controls.target.clone();
    const c = via || p0.clone().lerp(pos, 0.5).add(new THREE.Vector3(0, p0.distanceTo(pos) * 0.15, 0));
    flight = { p0, p1: pos.clone(), c, t0, t1: target.clone(), k: 0, dur, done, f0: camera.fov, f1: fov ?? camera.fov };
    controls.enabled = false; controls.autoRotate = false;
  }
  function stepFlight(dt) {
    if (!flight) return;
    flight.k = Math.min(1, flight.k + dt / flight.dur);
    const e = ease(flight.k), u = 1 - e;
    camera.position.set(
      u * u * flight.p0.x + 2 * u * e * flight.c.x + e * e * flight.p1.x,
      u * u * flight.p0.y + 2 * u * e * flight.c.y + e * e * flight.p1.y,
      u * u * flight.p0.z + 2 * u * e * flight.c.z + e * e * flight.p1.z);
    controls.target.lerpVectors(flight.t0, flight.t1, e);
    camera.fov = flight.f0 + (flight.f1 - flight.f0) * e; camera.updateProjectionMatrix();
    camera.lookAt(controls.target);
    if (flight.k >= 1) { const d = flight.done; flight = null; d && d(); }
  }

  // In the intro the picture is shifted right so the hero text has room
  let viewShift = 0, viewShiftTarget = 0.17;
  function applyViewShift() {
    const w = window.innerWidth, h = window.innerHeight;
    const portrait = w < 760;
    if (Math.abs(viewShift) < 1e-4) { if (camera.view) camera.clearViewOffset(); return; }
    camera.setViewOffset(w, h, portrait ? 0 : -viewShift * w, portrait ? viewShift * 0.5 * h : 0, w, h);
  }

  // atmosphere per mode: beams, glare and floodlit haze inside the bowl
  const ATM = { intro: [0.45, 1, 0.00055], map: [0, 0.5, 0.0005], section: [0.3, 1, 0.0012], seat: [0.55, 1, 0.0014], tv: [0.4, 1, 0.0011] };
  const atm = { b: 0.55, g: 1, f: 0.00055 };
  const fogDark = new THREE.Color(0x070a14), fogLit = new THREE.Color(0x24252c);

  // roof fade animation
  let roofTarget = 1, roofVal = 1;
  const fadeRoof = (v) => { roofTarget = v; };

  // ---------------------------------------------------------------- Availability
  async function loadMatch(m) {
    if (S.match !== m) { game.resetScore(); matchMinute = 23; }
    S.match = m;
    S.free = availability(layout, m.seed);
    for (const i of await API.fetchSold(m.id)) S.free[i] = 0;
    S.cart.clear(); S.mine = new Set(JSON.parse(localStorage.getItem('milliy-mine-v2-' + m.id) || '[]'));
    S.stats = layout.sections.map((s) => { let n = 0; for (let i = s.seatStart; i < s.seatStart + s.seatCount; i++) n += S.free[i]; return n; });
    redrawScreen();
    game.setKits(KITS[m.id]);
    crowd?.dispose(); crowd = Q.crowd > 0 ? buildCrowd() : null;
    repaint(); renderText();
  }
  const secFree = (s) => S.stats[s.index];

  function repaint() {
    stadium.seats.paint({
      free: S.free,
      section: S.mode === 'section' ? S.section : null,
      cart: new Set(S.cart.keys()),
      mine: S.mine,
      hover: S.mode === 'section' ? S.hoverSeat : -1,
    });
    for (const o of stadium.overlays.children) {
      const s = o.userData.section;
      let op = 0;
      const dayK = tod.current === 'night' ? 1 : 2.1; // additive glow at night, solid tint by day
      if (S.mode === 'map') { op = Math.min(0.85, (s === S.hoverSection ? 0.62 : 0.2) * dayK); o.material.color.set(s === S.hoverSection ? '#ffffff' : heatColor(priceOf(s, S.match))); }
      else if (S.mode === 'section' && s === S.hoverSection && s !== S.section) { op = Math.min(0.8, 0.35 * dayK); o.material.color.set('#ffffff'); }
      o.material.opacity = op; o.visible = op > 0 || true;
    }
  }

  // ---------------------------------------------------------------- Crowd (Pro) for the view from a seat
  let crowd = null;
  function buildCrowd() {
    const { seats } = layout;
    // built once per match (no hitch when you pick a seat); neighbours of your seat are hidden via hideAround()
    const idx = [];
    for (let i = 0; i < seats.n; i++) {
      if (S.free[i] || S.cart.has(i)) continue;
      if (Q.crowd < 1 && ((i * 2654435761) >>> 0) / 4294967296 > Q.crowd) continue; // fewer fans on phones
      idx.push(i);
    }
    const body = new THREE.CapsuleGeometry(0.155, 0.3, 3, 8); body.scale(1.15, 1, 0.8); body.translate(0, 0.72, 0.06);
    const head = new THREE.SphereGeometry(0.095, 10, 8); head.scale(0.9, 1.05, 1); head.translate(0, 1.1, 0.07);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    const mesh = new THREE.InstancedMesh(body, mat, idx.length);
    const headMesh = new THREE.InstancedMesh(head, new THREE.MeshStandardMaterial({ roughness: 0.7 }), idx.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    const palette = ['#f2f2f2', '#1d4ed8', '#16a34a', '#111827', '#e5e7eb', '#2563eb', '#b91c1c', '#374151', '#0e7490', '#f8fafc'];
    const hair = ['#1b1410', '#2a1d14', '#120d0a', '#3b2a1e', '#0d0d0d', '#5a4632'];
    const rnd = (k) => { const x = Math.sin(k * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
    const fanMatrix = (i, hidden) => {
      const h = rnd(i), h2 = rnd(i + 0.5);
      const standing = h > 0.93 ? 0.32 : 0;
      v.set(seats.pos[i * 3] + (h2 - 0.5) * 0.05, seats.pos[i * 3 + 1] + standing, seats.pos[i * 3 + 2]);
      q.setFromAxisAngle(up, seats.yaw[i] + (h - 0.5) * 0.5);
      const s = hidden ? 0 : 0.9 + h2 * 0.18; sc.set(s, s, s);
      return m4.compose(v, q, sc);
    };
    idx.forEach((i, k) => {
      const h = rnd(i), h2 = rnd(i + 0.5);
      fanMatrix(i, false); mesh.setMatrixAt(k, m4); headMesh.setMatrixAt(k, m4);
      c.set(palette[Math.floor(h * palette.length)]); mesh.setColorAt(k, c);
      c.set(h2 > 0.82 ? '#c99a74' : hair[Math.floor(h2 * hair.length)]); headMesh.setColorAt(k, c);
    });
    // living crowd: sway, the odd jumping fan, and Mexican waves running round the bowl (all on the GPU)
    const CROWD_GLSL = `
      vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      float cid = float(gl_InstanceID);
      float hsh = fract(sin(cid * 12.9898) * 43758.5453);
      float da = mod(atan(ip.z, ip.x) - uWaveAng + 3.14159, 6.28318) - 3.14159;
      float wv = exp(-da * da / 0.09) * uWaveAmp; vWv = wv;
      float jump = step(0.965, hsh) * max(0.0, sin(uTime * 5.5 + cid)) * 0.14;
      float goalJump = uCheer * max(0.0, sin(uTime * (6.0 + hsh * 2.0) + cid * 2.3)) * (0.18 + 0.2 * hsh);
      jump = max(jump, goalJump); vWv = max(vWv, uCheer * 0.25);
      transformed.y += wv * 0.55 + jump; transformed.xz *= 1.0 + wv * 0.25 * step(0.6, transformed.y); // standing, arms out
      transformed.x += sin(uTime * (1.1 + hsh) + cid) * 0.03 * max(0.0, transformed.y - 0.4);`;
    const living = (m, key) => {
      m.customProgramCacheKey = () => 'crowd-' + key;
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, crowdU);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWv;')
          .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95), vWv * 0.4);');
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uWaveAng; uniform float uWaveAmp; uniform float uCheer; varying float vWv;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + CROWD_GLSL + (key === 'flag' ? '\n transformed.z += sin(uv.x * 6.0 - uTime * 4.0 + cid) * 0.07 * uv.x; transformed.x += sin(uTime * 2.4 + cid * 1.3) * 0.22;' : ''));
      };
    };
    living(mat, 'body'); living(headMesh.material, 'head');
    mesh.add(headMesh);
    // ~5% of fans wave flags
    const flagIdx = Q.flags ? idx.filter((i) => rnd(i + 0.25) < 0.05) : [];
    const fg = new THREE.PlaneGeometry(0.85, 0.52, 8, 2); fg.translate(0.42, 0, 0);
    const fm = new THREE.MeshStandardMaterial({ map: uzFlagTexture(), side: THREE.DoubleSide, roughness: 0.9 });
    living(fm, 'flag');
    const flags = new THREE.InstancedMesh(fg, fm, flagIdx.length);
    flagIdx.forEach((i, k) => {
      v.set(seats.pos[i * 3], seats.pos[i * 3 + 1] + 1.6, seats.pos[i * 3 + 2]);
      q.setFromAxisAngle(up, seats.yaw[i] + Math.PI / 2); m4.compose(v, q, sc.set(1, 1, 1)); flags.setMatrixAt(k, m4);
    });
    mesh.add(flags);
    const g = body;
    mesh.visible = false;
    scene.add(mesh);
    const flagOf = new Map(flagIdx.map((i, k) => [i, k]));
    let hiddenNow = [];
    const flagMatrix = (i, hidden) => { v.set(seats.pos[i * 3], seats.pos[i * 3 + 1] + 1.6, seats.pos[i * 3 + 2]); q.setFromAxisAngle(up, seats.yaw[i] + Math.PI / 2); return m4.compose(v, q, sc.setScalar(hidden ? 0 : 1)); };
    function setHidden(k, hidden) {
      const i = idx[k]; fanMatrix(i, hidden); mesh.setMatrixAt(k, m4); headMesh.setMatrixAt(k, m4);
      if (flagOf.has(i)) flags.setMatrixAt(flagOf.get(i), flagMatrix(i, hidden));
    }
    /** keep the people right around your seat out of the way so the view stays open */
    function hideAround(seatIndex) {
      for (const k of hiddenNow) setHidden(k, false);
      hiddenNow = [];
      const px = seats.pos[seatIndex * 3], pz = seats.pos[seatIndex * 3 + 2];
      for (let k = 0; k < idx.length; k++) { const i = idx[k], dx = seats.pos[i * 3] - px, dz = seats.pos[i * 3 + 2] - pz; if (dx * dx + dz * dz < 2.4 * 2.4) { setHidden(k, true); hiddenNow.push(k); } }
      mesh.instanceMatrix.needsUpdate = true; headMesh.instanceMatrix.needsUpdate = true; flags.instanceMatrix.needsUpdate = true;
    }
    return { mesh, hideAround, dispose() { scene.remove(mesh); g.dispose(); head.dispose(); mat.dispose(); fg.dispose(); fm.dispose(); } };
  }

  // ---------------------------------------------------------------- Modes
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  function setMode(m) {
    S.mode = m; root.dataset.mode = m;
    if (m !== 'tv' && typeof tv !== 'undefined') { tv.replay = null; tv.replayAt = -1; root.classList.remove('replaying'); }
    viewShiftTarget = m === 'intro' ? (window.innerWidth < 760 ? 0.2 : window.innerWidth > 900 ? 0.17 : 0) : 0;
    S.hoverSection = null; S.hoverSeat = -1; tip(null);
    if (crowd) crowd.mesh.visible = (m === 'seat' || m === 'tv') && S.crowd;
    if (m === 'tv' && crowd) crowd.hideAround(-1);
    if (dofPass) dofPass.enabled = m === 'seat' && Q.dof && degrade < 3;
    audio.setLevel({ intro: 0.22, map: 0.3, section: 0.6, seat: 1, tv: 0.85 }[m] ?? 0.3);
    repaint(); renderText();
  }

  function goIntro() {
    setMode('intro'); fadeRoof(1);
    flyTo(V(250, 105, 270), V(0, 12, 0), { dur: 2.2, fov: fovFor('intro'), done: () => { controls.enabled = true; controls.autoRotate = true; setOrbitLimits('intro'); } });
  }
  function goMap() {
    setMode('map'); fadeRoof(S.roof ? 0.08 : 0.08);
    const from = camera.position.clone();
    const dir = new THREE.Vector3(from.x, 0, from.z).normalize();
    const pos = dir.multiplyScalar(175 * fit()).add(V(0, 215 * fit(), 0));
    flyTo(pos, V(0, 0, 0), { dur: 2.0, fov: fovFor('map'), done: () => { controls.enabled = true; setOrbitLimits('map'); } });
  }
  function goSection(s) {
    S.section = s; setMode('section'); fadeRoof(1);
    const [cx, cy, cz] = s.center, [nx, nz] = s.normal;
    const upper = s.tier === 'upper';
    const D = upper ? 40 : 34, H = upper ? 2 : 10;
    const pos = V(cx - nx * D, Math.min(cy + H, 29), cz - nz * D);
    const target = V(cx, cy + 0.5, cz);
    const via = camera.position.y > 60 ? V(pos.x * 0.35, 120, pos.z * 0.35) : null;
    flyTo(pos, target, { dur: via ? 2.4 : 1.6, via, fov: fovFor('section'), done: () => { controls.enabled = true; setOrbitLimits('section'); } });
  }
  const look = { yaw: 0, pitch: 0, baseYaw: 0, basePitch: 0, dragging: false };
  function goSeat(i) {
    S.seat = i;
    if (Q.crowd > 0) { if (!crowd) crowd = buildCrowd(); crowd.hideAround(i); }
    setMode('seat');
    const { seats } = layout;
    const yaw = seats.yaw[i];
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const eye = V(seats.pos[i * 3] - fx * 0.05, seats.pos[i * 3 + 1] + 1.22, seats.pos[i * 3 + 2] - fz * 0.05);
    const tgt = V(0, 0.5, 0);
    look.baseYaw = Math.atan2(tgt.x - eye.x, tgt.z - eye.z);
    look.basePitch = Math.atan2(tgt.y - eye.y, Math.hypot(tgt.x - eye.x, tgt.z - eye.z));
    look.yaw = 0; look.pitch = 0; look.eye = eye;
    if (dof) { const dd = eye.distanceTo(tgt); dof.cocMaterial.worldFocusDistance = dd; dof.cocMaterial.worldFocusRange = dd * 2.4; }
    flyTo(eye, eye.clone().add(V(Math.sin(look.baseYaw), Math.tan(look.basePitch), Math.cos(look.baseYaw))), { dur: 1.7, fov: fovFor('seat'), done: () => { controls.enabled = false; } });
  }
  // ---------------------------------------------------------------- TV mode: broadcast camera + goal replays
  const tv = { look: new THREE.Vector3(0, 0.6, 0), pos: new THREE.Vector3(0, 21.5, 61.5), cut: 'main', replay: null, replayAt: -1, fov: 26, lastBall: new THREE.Vector3() };
  function goTV() {
    setMode('tv'); fadeRoof(1); controls.autoRotate = false;
    tv.cut = 'main'; tv.replay = null; tv.replayAt = -1;
    const b = game.ball; tv.look.set(b.x, 0.6, b.z * 0.85);
    flyTo(V(0, 21.5, 61.5), tv.look.clone(), { dur: 2.0, fov: 28, done: () => { controls.enabled = false; } });
  }
  function hfovToV(hdeg) { return THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(hdeg) / 2) / camera.aspect)); }
  function tvUpdate(dt) {
    const st = game.state, b = game.ball, now = clock.getElapsed();
    // goal replay: last 6 s, half speed, from behind the goal
    if (tv.replayAt > 0 && now > tv.replayAt && !tv.replay) {
      const frames = game.getReplay(6);
      if (frames.length > 10) { tv.replay = { frames, t: 0, i: 0 }; tv.cut = 'replay'; root.classList.add('replaying'); }
      tv.replayAt = -1;
    }
    let wantPos, wantLook, fov, snap = false;
    if (tv.replay) {
      const r = tv.replay; r.t += dt * 0.5;
      while (r.i < r.frames.length - 1 && r.frames[r.i + 1].t <= r.t) r.i++;
      const f = r.frames[r.i]; game.applyFrame(f);
      wantLook = V(f.ball[0], Math.max(0.6, f.ball[1]), f.ball[2]);
      wantPos = V(56.8, 3.0, st.shotZ * 0.3 + 6.5); // behind-the-goal camera, between the goal and the boards
      fov = hfovToV(46);
      if (r.i === 0) snap = true;
      if (r.t >= r.frames[r.frames.length - 1].t) { tv.replay = null; tv.cut = 'main'; snap = true; root.classList.remove('replaying'); }
    } else if ((st.phase === 'celebrate' || st.phase === 'goal') && st.scorer) {
      const sc = st.scorer, sz = Math.sign(sc.z || 1);
      wantPos = V(sc.x - 8, 2.3, sc.z - sz * 7); wantLook = V(sc.x, 1.25, sc.z); fov = hfovToV(40);
      if (tv.cut !== 'close') { tv.cut = 'close'; snap = true; }
    } else {
      if (tv.cut !== 'main') { tv.cut = 'main'; snap = true; }
      const vx = (b.x - tv.lastBall.x) / Math.max(dt, 1e-3);
      wantLook = V(b.x + THREE.MathUtils.clamp(vx, -8, 8) * 0.6, 0.6, b.z * 0.85);
      wantPos = V(THREE.MathUtils.clamp(b.x * 0.12, -6, 6), 21.5, 61.5); // main camera position on the west stand, just in front of the upper tier
      const dist = wantPos.distanceTo(wantLook);
      fov = THREE.MathUtils.clamp(hfovToV(THREE.MathUtils.radToDeg(2 * Math.atan(26 / dist))), 9, 40);
    }
    tv.lastBall.copy(b);
    const k = snap ? 1 : Math.min(1, dt * 2.2);
    tv.pos.lerp(wantPos, snap ? 1 : Math.min(1, dt * 1.2)); tv.look.lerp(wantLook, k);
    tv.fov += (fov - tv.fov) * (snap ? 1 : Math.min(1, dt * 1.5));
    camera.position.copy(tv.pos); camera.lookAt(tv.look);
    if (Math.abs(camera.fov - tv.fov) > 0.01) { camera.fov = tv.fov; camera.updateProjectionMatrix(); }
    const bug = $('#tvbug'); bug.querySelector('.sc').textContent = `${game.score[0]} – ${game.score[1]}`; bug.querySelector('.min').textContent = `${Math.floor(matchMinute)}'`;
  }

  function setOrbitLimits(m) {
    if (m === 'intro') { controls.minDistance = 120; controls.maxDistance = 520; controls.maxPolarAngle = 1.42; controls.minPolarAngle = 0.2; controls.enableZoom = true; }
    if (m === 'map') { controls.minDistance = 110; controls.maxDistance = 420; controls.maxPolarAngle = 1.2; controls.minPolarAngle = 0.0; }
    if (m === 'section') { controls.minDistance = 8; controls.maxDistance = 48; controls.maxPolarAngle = 1.75; controls.minPolarAngle = 0.5; }
  }

  // ---------------------------------------------------------------- Picking
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2(); let mouseClient = [0, 0], needPick = false;
  function pick() {
    ray.setFromCamera(mouse, camera);
    if (S.mode === 'map' || S.mode === 'section') {
      const hits = ray.intersectObjects(stadium.overlays.children, false);
      const h = hits[0];
      const sec = h ? h.object.userData.section : null;
      if (S.mode === 'map') {
        if (sec !== S.hoverSection) { S.hoverSection = sec; repaint(); }
        if (sec) tip(`<b>${sec.id}</b> · ${sec.standName[S.lang]}<br/><span>${t()[sec.tier]} · ${t().seatsFrom(secFree(sec), fmtUZS(priceOf(sec, S.match)))}</span>`);
        else tip(null);
        canvas.style.cursor = sec ? 'pointer' : '';
      } else {
        let seat = -1, other = null;
        if (sec === S.section) {
          const p = h.point; let best = 1e9;
          for (let i = sec.seatStart; i < sec.seatStart + sec.seatCount; i++) {
            const dx = layout.seats.pos[i * 3] - p.x, dy = layout.seats.pos[i * 3 + 1] + 1.25 - p.y, dz = layout.seats.pos[i * 3 + 2] - p.z;
            const d = dx * dx + dy * dy + dz * dz; if (d < best) { best = d; seat = i; }
          }
          if (best > 0.6) seat = -1;
        } else if (sec) other = sec;
        if (seat !== S.hoverSeat || other !== S.hoverSection) { S.hoverSeat = seat; S.hoverSection = other; repaint(); }
        if (seat >= 0) {
          const st = S.mine.has(seat) ? '✓ ' + t().yours : S.cart.has(seat) ? t().yours : S.free[seat] ? t().free : t().sold;
          tip(`<b>${t().row} ${layout.seats.row[seat] + 1} · ${t().seat} ${layout.seats.num[seat] + 1}</b><br/><span>${S.section.id} · ${fmtUZS(priceOf(S.section, S.match))} · ${st}</span>`);
        } else if (other) tip(`<b>${other.id}</b> · ${other.standName[S.lang]}<br/><span>${t().seatsFrom(secFree(other), fmtUZS(priceOf(other, S.match)))}</span>`);
        else tip(null);
        canvas.style.cursor = seat >= 0 || other ? 'pointer' : '';
      }
    }
  }
  function onClick() {
    if (flight) return;
    if (S.mode === 'intro') { goMap(); return; }
    if (S.mode === 'map' && S.hoverSection) { goSection(S.hoverSection); return; }
    if (S.mode === 'section') {
      if (S.hoverSeat >= 0) {
        if (!S.free[S.hoverSeat] && !S.mine.has(S.hoverSeat)) { toast(t().sold); return; }
        goSeat(S.hoverSeat); return;
      }
      if (S.hoverSection) { goSection(S.hoverSection); }
    }
  }
  let down = null;
  canvas.addEventListener('pointerdown', (e) => {
    down = [e.clientX, e.clientY];
    if (S.mode === 'seat' && !flight) { look.dragging = true; look.sx = e.clientX; look.sy = e.clientY; look.y0 = look.yaw; look.p0 = look.pitch; canvas.setPointerCapture(e.pointerId); }
    if (S.mode === 'intro') controls.autoRotate = false;
  });
  canvas.addEventListener('pointermove', (e) => {
    mouse.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1); // view offset is already in the projection matrix
    mouseClient = [e.clientX, e.clientY]; needPick = true;
    if (look.dragging) {
      look.yaw = THREE.MathUtils.clamp(look.y0 - (e.clientX - look.sx) * 0.004, -1.3, 1.3);
      look.pitch = THREE.MathUtils.clamp(look.p0 + (e.clientY - look.sy) * 0.003, -0.6, 0.5);
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    look.dragging = false;
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) { needPick = true; pick(); onClick(); }
    down = null;
  });
  canvas.addEventListener('pointerleave', () => tip(null));
  canvas.addEventListener('wheel', (e) => { if (S.mode === 'seat') { camera.fov = THREE.MathUtils.clamp(camera.fov + e.deltaY * 0.02, 28, 75); camera.updateProjectionMatrix(); } }, { passive: true });

  // ---------------------------------------------------------------- UI text & actions
  function tip(html) {
    const el = $('#tip');
    if (!html) { el.classList.remove('on'); return; }
    el.innerHTML = html; el.classList.add('on');
    const x = Math.min(window.innerWidth - el.offsetWidth - 12, mouseClient[0] + 16), y = Math.max(12, mouseClient[1] - el.offsetHeight - 10);
    el.style.transform = `translate(${x}px, ${y}px)`;
  }
  let toastT = 0;
  function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2200); }

  function renderText() {
    const L = t();
    root.querySelectorAll('[data-t]').forEach((el) => { const v = L[el.dataset.t]; if (typeof v === 'string') el.textContent = v; });
    $('.lang-sel').value = S.lang;
    $('.q-sel').innerHTML = ['auto', 'low', 'medium', 'high', 'ultra'].map((k) => `<option value="${k}">${TIER_LABEL[k][S.lang]}${k === 'auto' ? ' · ' + TIER_LABEL[Q.detected][S.lang] : ''}</option>`).join('');
    $('.q-sel').value = Q.auto ? 'auto' : Q.tier;
    const ml = matchLabel(S.match, S.lang);
    $('.m-title').textContent = `${ml.home} — ${ml.away}`;
    $('.m-when').textContent = matchWhen(S.match, S.lang);
    $('#hero .eyebrow').textContent = ml.comp;
    $('#hero .teams').innerHTML = `<span>${ml.home}</span><em>vs</em><span>${ml.away}</span>`;
    $('#hero .when').textContent = matchWhen(S.match, S.lang);
    { const b = $('.tod-btn'); if (b && typeof tod !== 'undefined') b.title = L[tod.current]; }
    $('.badge').textContent = S.cart.size; $('.badge').classList.toggle('on', S.cart.size > 0);
    $('#match-menu').innerHTML = MATCHES.map((m) => { const l = matchLabel(m, S.lang); return `<button data-match="${m.id}" class="${m === S.match ? 'on' : ''}"><b>${l.home} — ${l.away}</b><span>${l.comp} · ${matchWhen(m, S.lang)}</span></button>`; }).join('');

    // info + actions per mode
    const info = $('#info'), act = $('#actions'), hint = $('#hint'), legend = $('#legend');
    info.classList.toggle('on', S.mode === 'section' || S.mode === 'seat');
    if (S.mode === 'section') {
      const s = S.section;
      info.querySelector('.code').textContent = s.id;
      info.querySelector('.l1').textContent = `${s.standName[S.lang]} · ${L[s.tier]}`;
      info.querySelector('.l2').textContent = L.seatsFrom(secFree(s), fmtUZS(priceOf(s, S.match)));
      act.innerHTML = `<button class="btn ghost" data-act="map">← ${L.allSections}</button>`;
      hint.innerHTML = `<i class="sw free"></i>${L.free} <i class="sw sold"></i>${L.sold} <i class="sw pick"></i>${L.yours} <span>·</span> ${L.pickFree}`;
    } else if (S.mode === 'seat') {
      const i = S.seat, s = layout.sections[layout.seats.sec[i]];
      info.querySelector('.code').textContent = s.id;
      info.querySelector('.l1').textContent = `${L.row} ${layout.seats.row[i] + 1} · ${L.seat} ${layout.seats.num[i] + 1}`;
      info.querySelector('.l2').textContent = `${s.standName[S.lang]} · ${L[s.tier]}`;
      const inCart = S.cart.has(i);
      act.innerHTML = `<button class="btn ghost" data-act="back">← ${L.back}</button>
        ${Q.crowd > 0 ? `<button class="btn ghost small ${S.crowd ? 'on' : ''}" data-act="crowd">👥</button>` : ''}
        ${S.mine.has(i) ? `<button class="btn gold" data-act="cart">✓ ${L.yours}</button>` : `<button class="btn ghost" data-act="add">${inCart ? '✓ ' + L.yours : L.addCart}</button>
        <button class="btn gold" data-act="buy">${L.buy} <b>${fmtUZS(priceOf(s, S.match))}</b></button>`}`;
      hint.innerHTML = `<span>${L.viewFrom} · ${L.drag}</span>`;
    } else if (S.mode === 'map') {
      act.innerHTML = `<button class="btn ghost" data-act="home">← MILLIY</button>`;
      hint.innerHTML = `<span>${L.hint}</span>`;
    } else if (S.mode === 'tv') {
      act.innerHTML = `<button class="btn ghost" data-act="home">✕ ${L.exitTv}</button>`; hint.innerHTML = '';
    } else { act.innerHTML = ''; hint.innerHTML = ''; }
    { const ml = S.match; const bug = $('#tvbug'); bug.querySelector('.h').textContent = SHORT[ml.homeEn] || ml.homeEn.slice(0, 3).toUpperCase(); bug.querySelector('.a').textContent = SHORT[ml.awayEn] || ml.awayEn.slice(0, 3).toUpperCase(); }
    legend.innerHTML = S.mode === 'map' ? `<span class="lg-t">${L.heat}</span>` + HEAT.slice().reverse().map(([min, c], k, arr) => `<span class="chip"><i style="background:${c}"></i>${min ? fmtUZS(Math.round(min * S.match.mult / 5000) * 5000).replace(" so'm", '') + '+' : '<' + fmtUZS(Math.round(arr[1][0] * S.match.mult / 5000) * 5000).replace(" so'm", '')}</span>`).join('') : '';
    if ($('#drawer').classList.contains('open') && drawerView === 'cart') renderCart();
  }

  // ---------------------------------------------------------------- Cart / checkout drawer
  let drawerView = null;
  const openDrawer = (v) => { drawerView = v; $('#drawer').classList.add('open'); $('#scrim').classList.add('on'); };
  const closeDrawer = () => { drawerView = null; $('#drawer').classList.remove('open'); $('#scrim').classList.remove('on'); };
  function addToCart(i) {
    const s = layout.sections[layout.seats.sec[i]];
    S.cart.set(i, { index: i, section: s.id, row: layout.seats.row[i] + 1, seat: layout.seats.num[i] + 1, price: priceOf(s, S.match), stand: s.stand, tier: s.tier });
  }
  function renderCart() {
    const L = t(), el = $('#drawer .dr-inner');
    const items = [...S.cart.values()];
    const total = items.reduce((a, b) => a + b.price, 0);
    const ml = matchLabel(S.match, S.lang);
    el.innerHTML = `
      <div class="dr-head"><h3>${L.cart}</h3><button class="x" data-act="close">✕</button></div>
      <div class="dr-match"><b>${ml.home} — ${ml.away}</b><span>${ml.comp} · ${matchWhen(S.match, S.lang)}</span></div>
      ${items.length ? `<ul class="items">${items.map((it) => `<li><div class="sq">${it.section}</div><div class="meta"><b>${L.row} ${it.row} · ${L.seat} ${it.seat}</b><span>${L[it.tier]} · ${L.gate} ${GATES[it.stand]}</span></div><div class="pr">${fmtUZS(it.price)}</div><button class="rm" data-rm="${it.index}" title="${L.remove}">✕</button></li>`).join('')}</ul>
      <div class="total"><span>${L.total}</span><b>${fmtUZS(total)}</b></div>
      <form class="buyer" autocomplete="on">
        <label>${L.name}<input name="name" required placeholder="Aziz Karimov"/></label>
        <label>${L.phone}<input name="phone" required inputmode="tel" placeholder="+998 90 123 45 67"/></label>
        <div class="methods-t">${L.method}</div>
        <div class="methods">${['Payme', 'Click', 'Uzum', 'Uzcard / Humo'].map((m, k) => `<label class="mth"><input type="radio" name="method" value="${m}" ${k === 0 ? 'checked' : ''}/><span>${m}</span></label>`).join('')}</div>
        <button class="btn gold wide" type="submit">${L.pay} · ${fmtUZS(total)}</button>
        ${API.DEMO ? `<p class="demo-note">${L.demo}</p>` : ''}
      </form>` : `<p class="empty">${L.empty}</p>`}`;
  }
  async function checkout(form) {
    const L = t(), el = $('#drawer .dr-inner');
    const fd = new FormData(form);
    const seats = [...S.cart.values()];
    el.innerHTML = `<div class="paying"><div class="spin"></div><p>${L.paying}</p></div>`;
    drawerView = 'paying';
    try {
      const res = await API.createOrder({ matchId: S.match.id, seats, buyer: { name: fd.get('name'), phone: fd.get('phone') }, method: fd.get('method') });
      for (const s of seats) { S.free[s.index] = 0; S.stats[layout.seats.sec[s.index]]--; S.mine.add(s.index); }
      localStorage.setItem('milliy-mine-v2-' + S.match.id, JSON.stringify([...S.mine]));
      S.cart.clear(); crowd?.dispose(); crowd = null;
      if (S.mode === 'seat') goSection(S.section); else repaint();
      const ml = matchLabel(S.match, S.lang);
      const qrs = await Promise.all(res.tickets.map((tk) => QRCode.toDataURL(tk.code, { margin: 1, width: 240, color: { dark: '#0b0f14', light: '#ffffff' } })));
      drawerView = 'tickets';
      el.innerHTML = `<div class="dr-head"><h3>✓ ${L.paid}</h3><button class="x" data-act="close">✕</button></div><p class="ok-sub">${L.ticketsReady} · ${res.orderId}</p>
        <div class="tickets">${res.tickets.map((tk, k) => `<div class="ticket"><div class="tk-top">${LOGO}<b>MILLIY STADIUM</b></div>
          <div class="tk-match"><b>${ml.home} — ${ml.away}</b><span>${matchWhen(S.match, S.lang)}</span></div>
          <div class="tk-grid"><div><i>${L.section}</i><b>${tk.section}</b></div><div><i>${L.row}</i><b>${tk.row}</b></div><div><i>${L.seat}</i><b>${tk.seat}</b></div><div><i>${L.gate}</i><b>${GATES[tk.stand]}</b></div></div>
          <img class="qr" src="${qrs[k]}" alt="QR"/><code>${tk.code}</code></div>`).join('')}</div>`;
      renderText();
    } catch (err) {
      toast(err.message || 'Error'); renderCart();
    }
  }

  // ---------------------------------------------------------------- UI events
  root.addEventListener('click', (e) => {
    const a = e.target.closest('[data-act],[data-match],[data-rm]');
    if (!a) { if (!e.target.closest('#match-menu,.match-btn')) $('#match-menu').classList.remove('open'); return; }
    if (a.dataset.match) { $('#match-menu').classList.remove('open'); loadMatch(MATCHES.find((m) => m.id === a.dataset.match)).then(() => { if (S.mode === 'seat' || S.mode === 'section') goMap(); }); return; }
    if (a.dataset.rm) { S.cart.delete(+a.dataset.rm); renderCart(); repaint(); renderText(); return; }
    const act = a.dataset.act;
    e.preventDefault();
    if (act === 'home') { closeDrawer(); goIntro(); }
    else if (act === 'choose') goMap();
    else if (act === 'tv') goTV();
    else if (act === 'install') {
      if (installPrompt) { installPrompt.prompt(); installPrompt.userChoice.finally(() => { installPrompt = null; $('.install-btn').hidden = true; }); }
      else toast(t().iosInstall);
    }
    else if (act === 'map') goMap();
    else if (act === 'matches') $('#match-menu').classList.toggle('open');
    else if (act === 'cart') { renderCart(); openDrawer('cart'); }
    else if (act === 'close') closeDrawer();
    else if (act === 'back') goSection(S.section);
    else if (act === 'tod') { switchTod(TOD_ORDER[(TOD_ORDER.indexOf(tod.current) + 1) % TOD_ORDER.length]); }
    else if (act === 'sound') { audio.setMuted(!audio.muted); localStorage.setItem('milliy-sound', audio.muted ? '0' : '1'); root.classList.toggle('sound-on', !audio.muted); }
    else if (act === 'crowd') { S.crowd = !S.crowd; if (crowd) crowd.mesh.visible = S.crowd; renderText(); }
    else if (act === 'add') { if (S.cart.has(S.seat)) S.cart.delete(S.seat); else addToCart(S.seat); renderText(); }
    else if (act === 'buy') { if (!S.cart.has(S.seat)) addToCart(S.seat); renderText(); renderCart(); openDrawer('cart'); }
  });
  $('#scrim').addEventListener('click', closeDrawer);
  // language and quality are dropdowns
  root.addEventListener('change', (e) => {
    if (e.target.matches('.lang-sel')) {
      S.lang = e.target.value; localStorage.setItem('milliy-lang', S.lang); document.documentElement.lang = S.lang;
      redrawScreen(); renderText(); if (drawerView === 'cart') renderCart();
    } else if (e.target.matches('.q-sel')) {
      const v = e.target.value; // the renderer is built for one tier, so a change reloads the page
      if (v === 'auto') localStorage.removeItem('milliy-q'); else localStorage.setItem('milliy-q', v);
      const u = new URL(location.href); u.searchParams.delete('q'); location.href = u.toString();
    }
  });
  document.documentElement.lang = S.lang;
  root.addEventListener('submit', (e) => { e.preventDefault(); checkout(e.target); });
  // remember the sound choice; browsers only allow audio after a user gesture, so resume on the first tap
  if (localStorage.getItem('milliy-sound') === '1') {
    window.addEventListener('pointerdown', (e) => { if (!e.target.closest('.snd-btn') && audio.muted) { audio.setMuted(false); root.classList.add('sound-on'); } }, { once: true });
  }
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (drawerView) closeDrawer(); else if (S.mode === 'tv') goIntro(); else if (S.mode === 'seat') goSection(S.section); else if (S.mode === 'section') goMap(); else if (S.mode === 'map') goIntro();
  });

  // ---------------------------------------------------------------- Resize & loop
  function onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    composer?.setSize(w, h);
  }
  window.addEventListener('resize', onResize);
  // "Install the app": Chrome/Edge/Android give us a prompt; iPhone/iPad Safari needs Share → Add to Home Screen
  let installPrompt = null;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; $('.install-btn').hidden = false; });
  window.addEventListener('appinstalled', () => { installPrompt = null; $('.install-btn').hidden = true; });
  if (!standalone && /iPhone|iPad|iPod/.test(navigator.userAgent) && !/CriOS|FxiOS/.test(navigator.userAgent)) $('.install-btn').hidden = false;
  // If the GPU driver resets (Windows TDR, low memory on phones) the WebGL context is lost and the canvas
  // goes black. Show a message and reload; if it keeps happening, step the quality down one tier.
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    const n = +(sessionStorage.getItem('milliy-ctxlost') || 0) + 1; sessionStorage.setItem('milliy-ctxlost', n);
    if (n >= 2) { const down = { high: 'medium', medium: 'low' }[Q.tier]; if (down) localStorage.setItem('milliy-q', down); }
    const el = $('#ctxlost'); el.querySelector('p').textContent = { uz: 'Grafika qayta yuklanmoqda…', ru: 'Перезапуск графики…', en: 'Restarting graphics…' }[S.lang];
    el.classList.add('on');
    setTimeout(() => location.reload(), 1200);
  });
  canvas.addEventListener('webglcontextrestored', () => location.reload());

  await loadMatch(MATCHES[0]);
  { const saved = localStorage.getItem('milliy-tod'); if (saved && saved !== 'night' && TOD_ORDER.includes(saved)) setTod(saved); }
  // warm up every shader now, so nothing stalls (or blinks) the first time you open a seat or sector
  {
    const warm = [crowd?.mesh, stadium.group.getObjectByName('grass-shells'), stadium.group.getObjectByName('beams'), tod.sky].filter(Boolean);
    const was = warm.map((o) => o.visible); warm.forEach((o) => (o.visible = true));
    try { await renderer.compileAsync(scene, camera); } catch (e) { console.warn('[milliy] precompile', e); }
    // render the shadow maps once too (their depth materials compile on first use)
    if (tod.sun.castShadow) tod.sun.shadow.needsUpdate = true;
    if (composer) {
      if (dofPass) dofPass.enabled = true; composer.render(0.016); if (dofPass) dofPass.enabled = false;
      if (toneFx) { const m = toneFx.mode; toneFx.mode = PPmod.ToneMappingMode.ACES_FILMIC; composer.render(0.016); toneFx.mode = m; composer.render(0.016); }
    } else renderer.render(scene, camera);
    warm.forEach((o, k) => (o.visible = was[k]));
  }
  setMode('intro');
  setOrbitLimits('intro');
  setLoad(1);
  setTimeout(() => $('#loader').classList.add('done'), 250);
  setTimeout(() => sessionStorage.removeItem('milliy-ctxlost'), 20000); // a stable session resets the counter
  // pre-build the day/sunset reflection maps while the browser is idle, so switching is instant
  (window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(() => { try { tod.prepare(); } catch (e) { console.warn(e); } }, { timeout: 4000 });

  const clock = new THREE.Timer();
  let frames = 0, fpsT = 0, slowCount = 0, fpsCap = 30, dprTrend = 0, lastDprChange = 0;
  window.__milliy = { S, scene, sky, game, audio, crowdU, wave, tod, hemi, setTod, composer, camera, controls, stadium, renderer, goSection, goSeat, goMap, layout, get fps() { return frames; } };
  renderer.setAnimationLoop(() => {
    clock.update(); const dt = Math.min(clock.getDelta(), 0.05), time = clock.getElapsed();
    try {
    stepFlight(dt);
    viewShift += (viewShiftTarget - viewShift) * Math.min(1, dt * 2.5);
    if (Math.abs(viewShift - viewShiftTarget) < 1e-4) viewShift = viewShiftTarget;
    applyViewShift();
    roofVal += (roofTarget - roofVal) * Math.min(1, dt * 3.5);
    if (Math.abs(roofVal - roofTarget) < 0.002) roofVal = roofTarget;
    stadium.setRoofFade(roofVal);
    { const [tb, tg, tf] = ATM[S.mode] || ATM.intro; const k = Math.min(1, dt * 2);
      atm.b += (tb - atm.b) * k; atm.g += (tg - atm.g) * k; atm.f += (tf - atm.f) * k;
      stadium.setAtmos(atm.b * Q.beams * (degrade < 2 ? 1 : 0), atm.g);
      atm.grass = (atm.grass ?? 0) + ((S.mode === 'seat' || S.mode === 'section' ? 1 : 0) - (atm.grass ?? 0)) * k;
      stadium.setGrass(atm.grass > 0.02 && Q.grass && degrade < 2 ? atm.grass : 0);
      if (todFog) { scene.fog.color.copy(todFog.fog); scene.fog.density = todFog.fogD * (0.6 + 0.4 * atm.f / 0.0006); }
      else { scene.fog.density = atm.f; scene.fog.color.copy(fogDark).lerp(fogLit, THREE.MathUtils.clamp((atm.f - 0.0006) / 0.0018, 0, 1)); } }
    stadium.update(time, dt);
    city.userData.update(time);
    if (!(S.mode === 'tv' && tv.replay)) game.update(time, dt);
    { const m0 = Math.floor(matchMinute); matchMinute += dt / 60; if (Math.floor(matchMinute) !== m0) redrawScreen(); }
    crowdU.uCheer.value += ((time < cheer.until ? 1 : 0) - crowdU.uCheer.value) * Math.min(1, dt * 3);
    crowdU.uTime.value = time;
    if (time > wave.next && wave.t0 < 0) { wave.t0 = time; wave.ang0 = Math.random() * Math.PI * 2; if (S.mode === 'seat' || S.mode === 'tv') audio.swell(0.7, 7); }
    if (wave.t0 >= 0) {
      const u = time - wave.t0; // one lap of the bowl in ~8 s
      crowdU.uWaveAng.value = wave.ang0 + u * 0.8;
      crowdU.uWaveAmp.value = Math.min(1, u * 2, Math.max(0, (8.2 - u) * 2));
      if (u > 8.2) { wave.t0 = -1; wave.next = time + 25 + Math.random() * 25; crowdU.uWaveAmp.value = 0; }
    }
    sky.material.uniforms.uTime.value = time;
    if (S.mode === 'tv' && !flight) tvUpdate(dt);
    if (S.mode === 'seat' && !flight && look.eye) {
      const y = look.baseYaw + look.yaw, p = look.basePitch + look.pitch;
      camera.position.copy(look.eye);
      camera.lookAt(look.eye.x + Math.sin(y) * Math.cos(p), look.eye.y + Math.sin(p), look.eye.z + Math.cos(y) * Math.cos(p));
      if (dof) dof.bokehScale += (1.4 - dof.bokehScale) * dt * 2;
    } else {
      if (dof) dof.bokehScale = 0;
      if (!flight && S.mode !== 'tv') controls.update(dt);
    }
    if (needPick && !flight && !look.dragging) { needPick = false; pick(); }
    // depth precision: push the near plane out when the camera is far away (prevents flicker / z-fighting on any GPU)
    { const dist = S.mode === 'seat' ? 1 : S.mode === 'tv' ? camera.position.distanceTo(tv.look) : camera.position.distanceTo(controls.target);
      const nearWanted = THREE.MathUtils.clamp(dist * 0.03, 0.25, 12);
      if (Math.abs(nearWanted - camera.near) / camera.near > 0.08) { camera.near = nearWanted; camera.updateProjectionMatrix(); } }
    } catch (err) { if (!window.__milliyErr) { window.__milliyErr = err; console.error('[milliy] frame update error', err); } }
    if (composer) composer.render(dt); else renderer.render(scene, camera);
    fpsT += dt; frames++;
    if (fpsT > 1.5) {
      const fps = frames / fpsT; window.__milliy.fpsNow = Math.round(fps); frames = 0; fpsT = 0;
      // adaptive resolution: keep it smooth on laptops, sharp on strong GPUs
      const pr = renderer.getPixelRatio(), maxPr = targetDpr(Q);
      let npr = pr;
      const throttled = fps < 6 || document.hidden; // a hidden/occluded tab is not a slow GPU
      if (!throttled) {
        fpsCap = Math.max(fpsCap * 0.97, fps);                    // the display's real refresh (60, 40, 120 …)
        // resolution changes reallocate the effect buffers (a visible blink), so change rarely:
        // only on a sustained trend, never while you drag the view or the camera is flying
        const want = fps < Math.min(40, fpsCap * 0.8) ? -1 : fps > fpsCap * 0.93 ? 1 : 0;
        dprTrend = want && want === Math.sign(dprTrend) ? dprTrend + want : want;
        const busy = down || flight || look.dragging;
        if (!busy && Math.abs(dprTrend) >= 3 && clock.getElapsed() - lastDprChange > 6) {
          if (dprTrend < 0 && pr > Q.minDpr) npr = Math.max(Q.minDpr, pr - 0.2);
          else if (dprTrend > 0 && pr < maxPr) npr = Math.min(maxPr, pr + 0.15);
          dprTrend = 0;
        }
        if (npr !== pr) { renderer.setPixelRatio(npr); onResize(); lastDprChange = clock.getElapsed(); }
        // still too slow at the lowest resolution: switch effects off step by step
        slowCount = fps < Math.min(24, fpsCap * 0.5) && pr <= Q.minDpr + 0.01 ? slowCount + 1 : 0;
        if (slowCount >= 3 && degrade < 3) {
          degrade++; slowCount = 0;
          if (degrade === 1 && n8) n8.enabled = false;          // ambient occlusion off
          if (degrade === 3 && dofPass) dofPass.enabled = false; // depth of field off
          console.info('[milliy] auto-degrade step', degrade);
        }
      }
    }
  });
}

function mergeSimple(geos) {
  const arr = geos.map((g) => g.index ? g.toNonIndexed() : g);
  let n = 0; arr.forEach((a) => (n += a.attributes.position.count));
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const a of arr) { pos.set(a.attributes.position.array, o * 3); nor.set(a.attributes.normal.array, o * 3); o += a.attributes.position.count; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return g;
}
