// Night / day / sunset. Day and sunset use a physically based sky (Rayleigh + Mie scattering),
// a real sun with shadows (medium/high tiers) and sky reflections; floodlights and the facade
// lighting switch off by day and run at half power at sunset.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

const PRESETS = {
  night: null,
  day: { elev: 52, azim: 215, turbidity: 1.4, rayleigh: 2.0, mie: 0.0025, g: 0.78, sun: 0xfff1de, sunI: 2.4, hemiSky: 0xbcd6ff, hemiGround: 0x5f6f4c, hemiI: 0.45, fog: 0xa9bfd8, fogD: 0.00011, env: 0.5, night: 0, floods: 0, exposure: 1.0 },
  sunset: { elev: 5, azim: 255, turbidity: 8, rayleigh: 2.4, mie: 0.007, g: 0.86, sun: 0xffa35c, sunI: 2.0, hemiSky: 0xf0b48a, hemiGround: 0x3b3a44, hemiI: 0.35, fog: 0xb98b74, fogD: 0.00022, env: 0.5, night: 0.35, floods: 0.6, exposure: 1.05 },
};

export function createTimeOfDay({ scene, renderer, stadium, city, nightSky, hemi, moon, spots, Q, bloom }) {
  const night = {
    env: scene.environment, envI: scene.environmentIntensity, hemiSky: hemi.color.clone(), hemiGround: hemi.groundColor.clone(), hemiI: hemi.intensity,
    spotI: spots.map((s) => s.intensity), spotShadow: spots.map((s) => s.castShadow), bloomT: bloom?.luminanceMaterial?.threshold,
  };
  const sky = new Sky(); sky.scale.setScalar(4000); sky.visible = false; sky.frustumCulled = false; scene.add(sky);
  // The set of lights never changes (only intensities): adding/removing a light or toggling a shadow
  // forces every material to recompile, which can stall a weak GPU long enough to lose the context.
  const sun = new THREE.DirectionalLight(0xffffff, 0);
  scene.add(sun, sun.target);
  const moonI = moon.intensity;
  if (Q.tier !== 'low') {
    sun.castShadow = true;
    const S = Q.tier === 'high' ? 4096 : 2048;
    sun.shadow.mapSize.set(S, S);
    Object.assign(sun.shadow.camera, { left: -135, right: 135, top: 120, bottom: -120, near: 50, far: 700 });
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
    sun.shadow.autoUpdate = false; // only redrawn by day
    if (renderer.shadowMap) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
  }
  const envCache = {};
  let current = 'night';

  function sunDir(p) {
    const e = THREE.MathUtils.degToRad(p.elev), a = THREE.MathUtils.degToRad(p.azim);
    return new THREE.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
  }
  function skyEnv(name, p) {
    if (envCache[name]) return envCache[name];
    const tmp = new THREE.Scene(); const s = new Sky(); s.scale.setScalar(1000); tmp.add(s);
    s.material.uniforms.turbidity.value = p.turbidity; s.material.uniforms.rayleigh.value = p.rayleigh;
    s.material.uniforms.mieCoefficient.value = p.mie; s.material.uniforms.mieDirectionalG.value = p.g;
    s.material.uniforms.sunPosition.value.copy(sunDir(p));
    const pm = new THREE.PMREMGenerator(renderer);
    envCache[name] = pm.fromScene(tmp, 0.02).texture; pm.dispose(); s.geometry.dispose(); s.material.dispose();
    return envCache[name];
  }

  function set(name) {
    current = name;
    const p = PRESETS[name];
    if (!p) { // back to the floodlit night
      sky.visible = false; nightSky.visible = true; sun.intensity = 0; sun.shadow.autoUpdate = false; moon.intensity = moonI;
      scene.environment = night.env; scene.environmentIntensity = night.envI;
      hemi.color.copy(night.hemiSky); hemi.groundColor.copy(night.hemiGround); hemi.intensity = night.hemiI;
      spots.forEach((s, k) => { s.intensity = night.spotI[k]; if (s.castShadow) s.shadow.autoUpdate = true; });
      stadium.setNight(1); city.userData.setNight(1);
      if (bloom && night.bloomT != null) bloom.luminanceMaterial.threshold = night.bloomT;
      return { fog: null };
    }
    const d = sunDir(p);
    const u = sky.material.uniforms;
    u.turbidity.value = p.turbidity; u.rayleigh.value = p.rayleigh; u.mieCoefficient.value = p.mie; u.mieDirectionalG.value = p.g;
    u.sunPosition.value.copy(d);
    sky.visible = true; nightSky.visible = false; moon.intensity = 0;
    sun.color.set(p.sun); sun.intensity = p.sunI; if (sun.castShadow) { sun.shadow.autoUpdate = true; sun.shadow.needsUpdate = true; }
    sun.position.copy(d).multiplyScalar(320); sun.target.position.set(0, 0, 0);
    scene.environment = skyEnv(name, p); scene.environmentIntensity = p.env;
    hemi.color.set(p.hemiSky); hemi.groundColor.set(p.hemiGround); hemi.intensity = p.hemiI;
    spots.forEach((s, k) => { s.intensity = night.spotI[k] * p.floods; if (s.castShadow) s.shadow.autoUpdate = p.floods > 0.01; });
    stadium.setNight(p.night, p.floods); city.userData.setNight(p.night);
    if (bloom && night.bloomT != null) bloom.luminanceMaterial.threshold = name === 'day' ? 4.0 : 2.0; // sunlit white shirts and membrane must not glow
    return { fog: new THREE.Color(p.fog), fogD: p.fogD };
  }
  /** build the day/sunset reflection maps ahead of time (called when the browser is idle) */
  function prepare() { skyEnv('day', PRESETS.day); skyEnv('sunset', PRESETS.sunset); }
  return { set, prepare, get current() { return current; }, sun, sky, PRESETS };
}
