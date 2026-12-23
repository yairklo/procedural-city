// Three quality levels. Pick one with ?quality=performance|high|ultra or the O key (remembered);
// otherwise integrated and mobile GPUs start on Performance and the rest on High.
//
// Performance and High also adapt: the internal resolution drops when frames take too long and
// comes back when there is room (createAdaptiveResolution). Ultra never does.

export const QUALITY = Object.freeze({
  performance: Object.freeze({
    name: 'performance', pixelRatio: 1, minScale: 0.6, targetMs: 30, samples: 2,
    cascades: 3, shadowMap: 1024, farShadowMap: 512, shadowFar: 280,
    ao: null, bloom: true, bloomScale: 0.25, shafts: 0, rooms: 0,
    world: { nearDistance: 260, mediumDistance: 760, propDrawDistance: 165 },
  }),
  high: Object.freeze({
    name: 'high', pixelRatio: 1.5, minScale: 0.7, targetMs: 16.6, samples: 4,
    cascades: 4, shadowMap: 2048, farShadowMap: 1024, shadowFar: 600,
    ao: { scale: 0.5, samples: 8, pdSamples: 8 }, bloom: true, bloomScale: 0.25, shafts: 16, rooms: 1,
    world: { nearDistance: 340, mediumDistance: 1100, propDrawDistance: 270 },
  }),
  ultra: Object.freeze({
    name: 'ultra', pixelRatio: 2, minScale: 1, targetMs: 0, samples: 4,
    cascades: 4, shadowMap: 3072, farShadowMap: 1536, shadowFar: 900,
    ao: { scale: 0.75, samples: 16, pdSamples: 12 }, bloom: true, bloomScale: 0.5, shafts: 32, rooms: 1,
    world: { nearDistance: 500, mediumDistance: 1450, propDrawDistance: 440 },
  }),
});

const WEAK_GPU = /intel|uhd|iris|radeon\(tm\) graphics|radeon graphics|vega \d|mali|adreno|powervr|swiftshader|llvmpipe|basic render/i;

export function gpuName(renderer) {
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
}

/** Pure choice, so it can be tested: URL, then the remembered choice, then the GPU. */
export function chooseQuality({ requested = null, saved = null, gpu = '' } = {}) {
  return QUALITY[requested] ?? QUALITY[saved] ?? (WEAK_GPU.test(gpu) ? QUALITY.performance : QUALITY.high);
}

const KEY = 'jerusalem-quality';
const storage = () => { try { return window.localStorage; } catch { return null; } };

export function loadQuality(renderer) {
  return chooseQuality({
    requested: new URLSearchParams(window.location.search).get('quality'),
    saved: storage()?.getItem(KEY), gpu: gpuName(renderer),
  });
}

/** Remembers the next level and reloads (cascades and render targets are set up once). */
export function cycleQuality(current) {
  const names = Object.keys(QUALITY);
  const next = names[(names.indexOf(current.name) + 1) % names.length];
  storage()?.setItem(KEY, next);
  const url = new URL(window.location.href);
  url.searchParams.delete('quality');
  window.location.replace(url);
}

/**
 * Keeps frame time near the target by scaling the internal resolution in small steps, at most
 * once every 1.5 s, with a dead band so it does not oscillate.
 */
export function createAdaptiveResolution(q, apply) {
  let scale = 1, sum = 0, n = 0, since = 0;
  return {
    get scale() { return scale; },
    update(dt) {
      if (!q.targetMs || dt > 0.5) return; // off, or a hitch (tab switch, tile upload)
      sum += dt * 1000; n++; since += dt;
      if (since < 1.5) return;
      const ms = sum / n;
      sum = n = since = 0;
      const next = ms > q.targetMs * 1.15 ? scale - 0.1 : ms < q.targetMs * 0.8 ? scale + 0.05 : scale;
      const clamped = Math.round(Math.min(1, Math.max(q.minScale, next)) * 100) / 100;
      if (clamped !== scale) apply((scale = clamped));
    },
  };
}
