// Shared GLSL helpers (hash, value noise, anti-aliased rectangle).
export const GLSL_COMMON = /* glsl */ `
float cityHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float cityNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = cityHash(vec3(i, 0.0)), b = cityHash(vec3(i + vec2(1.0, 0.0), 0.0));
  float c = cityHash(vec3(i + vec2(0.0, 1.0), 0.0)), d = cityHash(vec3(i + vec2(1.0, 1.0), 0.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float cityFbm(vec2 p) {
  return 0.55 * cityNoise(p) + 0.3 * cityNoise(p * 2.13 + 7.1) + 0.15 * cityNoise(p * 4.37 + 3.3);
}
// 1 inside the centered box of half-size h (meters), anti-aliased over aa.
float cityBox(vec2 p, vec2 h, float aa) {
  vec2 m = 1.0 - smoothstep(-aa, aa, abs(p) - h);
  return m.x * m.y;
}
// Street lamps jittered on a 30 m grid (70% lit): bulbs plus soft light pools, summed over the
// neighbouring cells so pools are round. Far away (aa = meters per pixel) it fades to the average.
float cityLamps(vec2 p, float aa) {
  vec2 base = floor(p / 30.0);
  float light = 0.0;
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      vec2 c = base + vec2(float(dx), float(dy));
      if (cityHash(vec3(c, 3.0)) < 0.3) continue;
      vec2 lamp = (c + 0.2 + 0.6 * vec2(cityHash(vec3(c, 1.0)), cityHash(vec3(c, 2.0)))) * 30.0;
      float d = length(p - lamp);
      light += 4.0 * (1.0 - smoothstep(0.5, 0.5 + aa * 1.5, d)) + 0.45 * exp(-d * d / 110.0);
    }
  }
  return mix(light, 0.15, smoothstep(1.0, 6.0, aa));
}`;

// Bevel profile: tilt of a stone face toward the nearest joint (d0 / d1 = distance to each
// joint in cell units, jw = mortar half-width, bw = bevel width).
export const GLSL_BEVEL = /* glsl */ `
float cityBevel(float d0, float d1, float jw, float bw) {
  return (1.0 - smoothstep(jw, bw, d0)) - (1.0 - smoothstep(jw, bw, d1));
}`;
