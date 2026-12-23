// The game's GLSL helpers (src/city/CityGenerator.js, GLSL_COMMON / GLSL_BEVEL), ported 1:1 to OSL.
#define FR(x) ((x) - floor(x))
float SS(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
float h3(float a, float b, float c) {
  float x = FR(a * 0.1031), y = FR(b * 0.1030), z = FR(c * 0.0973);
  float d = x * (y + 33.33) + y * (x + 33.33) + z * (z + 33.33);
  x += d; y += d; z += d;
  return FR((x + y) * z);
}
float cnoise(float px, float py) {
  float ix = floor(px), iy = floor(py), fx = px - ix, fy = py - iy;
  fx = fx * fx * (3.0 - 2.0 * fx); fy = fy * fy * (3.0 - 2.0 * fy);
  return mix(mix(h3(ix, iy, 0), h3(ix + 1, iy, 0), fx), mix(h3(ix, iy + 1, 0), h3(ix + 1, iy + 1, 0), fx), fy);
}
float cfbm(float x, float y) { return 0.55 * cnoise(x, y) + 0.3 * cnoise(x * 2.13 + 7.1, y * 2.13 + 7.1) + 0.15 * cnoise(x * 4.37 + 3.3, y * 4.37 + 3.3); }
float cbox(float px, float py, float hx, float hy, float aa) { return (1.0 - SS(-aa, aa, abs(px) - hx)) * (1.0 - SS(-aa, aa, abs(py) - hy)); }
float bevel(float d0, float d1, float jw, float bw) { return (1.0 - SS(jw, bw, d0)) - (1.0 - SS(jw, bw, d1)); }
#define FW(x) (abs(Dx(x)) + abs(Dy(x)))
#define STEP(e, x) ((x) >= (e) ? 1.0 : 0.0)
// working frame (X right, Y street, Z up) -> game world (x east, y up, z south)
point game(point p, vector o) {
  float ch = -0.5591929034707469, sh = 0.8290375725550417;   // cos / sin of the 124 deg heading
  return point(p[0] * ch + p[1] * sh + o[0], p[2] + o[1], p[0] * sh - p[1] * ch + o[2]);
}
vector gamev(vector p) { return (vector)game((point)p, vector(0)); }
vector framev(vector g) {
  float ch = -0.5591929034707469, sh = 0.8290375725550417;
  return vector(g[0] * ch + g[2] * sh, g[0] * sh - g[2] * ch, g[1]);
}
