// Quality tiers: phones and weak GPUs get a light, smooth version; strong GPUs get everything.
// Auto-detected from the GPU string, device type and memory; override with ?q=low|medium|high
// or the quality button (stored in localStorage).
export const TIERS = {
  low: {
    tier: 'low', maxDpr: 1.0, minDpr: 0.6, post: false, ao: false, aoHalf: true, aoSamples: 8, dof: false,
    beams: 0, grass: 0, crowd: 0.35, flags: false, city: 'small', traffic: false, pitchTex: 2048, pbr: false,
    shadows: false, spots: 2, glb: true, modules: 'lite',
  },
  medium: {
    tier: 'medium', maxDpr: 1.5, minDpr: 0.75, post: true, ao: true, aoHalf: true, aoSamples: 12, dof: true,
    beams: 1, grass: 12, crowd: 1, flags: true, city: 'full', traffic: true, pitchTex: 4096, pbr: true,
    shadows: false, spots: 4, glb: true, modules: 'pro',
  },
  high: {
    tier: 'high', maxDpr: 2.0, minDpr: 1.0, post: true, ao: true, aoHalf: false, aoSamples: 16, dof: true,
    beams: 1.15, grass: 16, crowd: 1, flags: true, city: 'big', traffic: true, pitchTex: 4096, pbr: true,
    shadows: true, spots: 4, glb: true, modules: 'pro',
  },
};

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
  if (forced && TIERS[forced]) return { ...TIERS[forced], auto: false };
  const { gpu } = gpuInfo();
  const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 4;
  let tier = 'medium';
  if (isMobile()) tier = 'low';
  else if (/SwiftShader|llvmpipe|Software|Basic Render/i.test(gpu)) tier = 'low';
  else if (/RTX|GTX 1[06-9]\d|GTX 16|RX ?[5-9]\d{3}|RX ?6\d{2}0|RX ?7\d{2}0|Radeon Pro|Arc\(TM\) A[57]|Apple M\d (Pro|Max|Ultra)|Apple M[3-9]/i.test(gpu) && mem >= 8 && cores >= 6) tier = 'high';
  else if (/Intel.*(HD Graphics [2-5]\d{2}|HD Graphics$)|Mali-[GT][3-6]\d|Adreno.*[3-5]\d{2}|PowerVR/i.test(gpu) || mem <= 4) tier = 'low';
  return { ...TIERS[tier], auto: true, gpu };
}

export const TIER_LABEL = { low: { uz: 'Past', ru: 'Низкое', en: 'Low' }, medium: { uz: "O'rta", ru: 'Среднее', en: 'Medium' }, high: { uz: 'Yuqori', ru: 'Высокое', en: 'High' } };
