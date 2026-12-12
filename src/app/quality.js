// Quality tiers: phones and weak GPUs get a light, smooth version; strong GPUs get everything.
// `scale` supersamples (renders above the screen's pixel density, then downsamples) for crisp edges.
// Auto-detected from the GPU string, device type and memory; override with ?q=low|medium|high
// or the quality button (stored in localStorage).
export const TIERS = {
  low: {
    tier: 'low', scale: 1, maxDpr: 1.0, minDpr: 0.6, post: false, smaa: 'MEDIUM', sharpen: 0, dofRes: 0.5, shadowMap: 1024, ao: false, aoHalf: true, aoSamples: 8, dof: false,
    beams: 0, grass: 0, crowd: 0.35, flags: false, city: 'small', traffic: false, pitchTex: 2048, pbr: false,
    shadows: false, spots: 2, glb: true, modules: 'lite',
  },
  medium: {
    tier: 'medium', scale: 1, maxDpr: 1.5, minDpr: 0.75, post: true, smaa: 'MEDIUM', sharpen: 0.12, dofRes: 0.5, shadowMap: 2048, ao: true, aoHalf: true, aoSamples: 12, dof: true,
    beams: 1, grass: 12, crowd: 1, flags: true, city: 'full', traffic: true, pitchTex: 4096, pbr: true,
    shadows: false, spots: 4, glb: true, modules: 'pro',
  },
  high: {
    tier: 'high', scale: 1.25, maxDpr: 2.0, minDpr: 1.0, post: true, smaa: 'HIGH', sharpen: 0.2, dofRes: 0.75, shadowMap: 4096, ao: true, aoHalf: false, aoSamples: 16, dof: true,
    beams: 1.15, grass: 16, crowd: 1, flags: true, city: 'big', traffic: true, pitchTex: 4096, pbr: true,
    shadows: true, spots: 4, glb: true, modules: 'pro',
  },
  ultra: {
    tier: 'ultra', scale: 1.75, maxDpr: 3.0, minDpr: 1.25, post: true, smaa: 'ULTRA', sharpen: 0.3, dofRes: 1, shadowMap: 4096,
    ao: true, aoHalf: false, aoSamples: 24, dof: true,
    beams: 1.2, grass: 20, crowd: 1, flags: true, city: 'big', traffic: true, pitchTex: 4096, pbr: true,
    shadows: true, spots: 4, glb: true, modules: 'pro',
  },
};
/** the pixel ratio a tier renders at on this screen */
export const targetDpr = (Q) => Math.min((window.devicePixelRatio || 1) * Q.scale, Q.maxDpr);

export function gpuInfo() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return { gpu: '', webgl2: false };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const webgl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { gpu: String(gpu || ''), webgl2 };
  } catch { return { gpu: '', webgl2: false }; }
}

export function isMobile() {
  return /Android|iPhone|iPad|iPod|Mobile|Silk/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 820);
}

export function pickTier() {
  const forced = new URLSearchParams(location.search).get('q') || localStorage.getItem('milliy-q');
  if (forced && TIERS[forced]) return { ...TIERS[forced], auto: false, detected: autoTier().tier };
  return autoTier();
}
/** what this device would get automatically */
export function autoTier() {
  const { gpu } = gpuInfo();
  const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 4;
  let tier = 'medium';
  if (isMobile()) tier = 'low';
  else if (/SwiftShader|llvmpipe|Software|Basic Render/i.test(gpu)) tier = 'low';
  else if (/RTX ?(30[7-9]0|40[6-9]0|50\d0)|RX ?(6[89]\d0|7[89]\d0|9\d{3})|Apple M\d (Max|Ultra)/i.test(gpu) && mem >= 8 && cores >= 8) tier = 'ultra';
  else if (/RTX|GTX 1[06-9]\d|GTX 16|RX ?[5-9]\d{3}|RX ?6\d{2}0|RX ?7\d{2}0|Radeon Pro|Arc\(TM\) A[57]|Apple M\d (Pro|Max|Ultra)|Apple M[3-9]/i.test(gpu) && mem >= 8 && cores >= 6) tier = 'high';
  else if (/Intel.*(HD Graphics [2-5]\d{2}|HD Graphics$)|Mali-[GT][3-6]\d|Adreno.*[3-5]\d{2}|PowerVR/i.test(gpu) || mem <= 4) tier = 'low';
  return { ...TIERS[tier], auto: true, gpu, detected: tier };
}

export const TIER_LABEL = { auto: { uz: 'Avto', ru: 'Авто', en: 'Auto' }, low: { uz: 'Past', ru: 'Низкое', en: 'Low' }, medium: { uz: "O'rta", ru: 'Среднее', en: 'Medium' }, high: { uz: 'Yuqori', ru: 'Высокое', en: 'High' }, ultra: { uz: 'Ultra', ru: 'Ультра', en: 'Ultra' } };
