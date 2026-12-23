// Jerusalem stone facades: MeshStandardMaterial extended in the shader, so any footprint works
// without UVs. All lengths are metres.
//
//   masonry   courses of staggered blocks; each block has its own tone (cream, gold, rose, grey),
//             a slightly tilted chiselled face, worn edges and sunken joints; stains run down from
//             sills and copings, dust gathers at the foot. Old City stones are larger and rougher.
//   windows   real depth without geometry: the view ray continues into the opening and meets the
//             reveal, the sill or the glass 24 cm in, then a room behind the glass. Reveals get
//             their own normal and their own sun shadow. Roller shutters, curtains, painted leaves.
//   shops     glazed fronts or roll-down shutters under sign bands
//   roofs     patched membranes and whitewash; terracotta on sloped faces
//
// Vertex inputs
//   color    stone (or tile) tint
//   aFacade  seed, window density 0..1 (-1: smooth coping stone), shop + 2 * style, ground-floor Y
//   aWall    metres along the wall, wall length, height above the ground floor where windows stop

import * as THREE from 'three';
import { bazaarAtlas } from './Bazaar.js';
import { streetShopAtlas } from './ShopArt.js';
import { GLSL_LAYOUT } from './facade.js';
import { GLSL_BEVEL, GLSL_COMMON } from './glsl.js';
import { sunDirection } from '../render/sun.js';

export function createStoneMaterial(uniforms, floorHeight, { rooms = true } = {}) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.86, metalness: 0 });
  const atlas = bazaarAtlas(), street = streetShopAtlas();
  mat.addEventListener('dispose', () => { atlas?.dispose(); street?.dispose(); });
  mat.customProgramCacheKey = () => `jerusalem-stone-v10-${rooms}`;
  const s = sunDirection();

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = uniforms.uNight;
    shader.uniforms.uBazaar = { value: atlas };
    shader.uniforms.uStreetShops = { value: street };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aFacade;
attribute vec3 aWall;
varying vec3 vCityPos;
varying vec3 vCityNormal;
varying vec4 vCityFacade;
varying vec3 vCityWall;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vCityPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vCityNormal = normalize(mat3(modelMatrix) * objectNormal);
  vCityFacade = aFacade;
  vCityWall = aWall;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uNight;
uniform sampler2D uBazaar;
uniform sampler2D uStreetShops;
varying vec3 vCityPos;
varying vec3 vCityNormal;
varying vec4 vCityFacade;
varying vec3 vCityWall;
const float FLOOR_H = ${floorHeight.toFixed(3)};
const vec3 SUN_DIR = vec3(${s.x.toFixed(5)}, ${s.y.toFixed(5)}, ${s.z.toFixed(5)});
${GLSL_COMMON}
${GLSL_BEVEL}
${GLSL_LAYOUT}
${HELPERS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${rooms ? '#define CITY_ROOMS' : ''}\n${COLOR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(clamp(roughnessFactor + cityRough, 0.0, 1.0), 0.06, cityGlass);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec3 tV = normalize((viewMatrix * vec4(cityT, 0.0)).xyz), uV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  if (dot(cityN, cityN) > 0.5) normal = normalize((viewMatrix * vec4(cityN, 0.0)).xyz);
  normal = normalize(normal + tV * cityBump.x + uV * cityBump.y);
}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  material.specularColor = mix(material.specularColor, vec3(0.1), cityGlass); // two panes, four faces`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  reflectedLight.directDiffuse *= citySun;
  reflectedLight.directSpecular *= citySun;
  reflectedLight.indirectDiffuse *= cityAo;
  reflectedLight.indirectSpecular *= mix(cityAo, 1.0, cityGlass);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += cityGlow;
  totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.56, 0.25) * cityWash * uNight * 0.5;`);
  };
  return mat;
}

const HELPERS = /* glsl */ `
// Signed distance to a window outline (rectangle, or round-arched) in the wall plane.
float cityOpening(vec2 p, vec2 hs, bool arched) {
  vec2 q = abs(p) - hs;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  if (arched && p.y > hs.y - hs.x) d = length(vec2(p.x, p.y - hs.y + hs.x)) - hs.x;
  return d;
}
// A furnished-looking room behind the glass: which wall, floor or ceiling the ray meets.
vec3 cityRoom(vec2 p, vec3 v, vec2 id, float seed, float bay) {
  vec3 size = vec3(bay * 0.5, FLOOR_H * 0.5, 3.4);
  vec3 r = vec3(cityHash(vec3(id, seed + 0.3)), cityHash(vec3(id, seed + 0.6)), cityHash(vec3(id, seed + 0.9)));
  vec3 o = vec3(p, 0.0), dv = vec3(v.x, v.y, max(v.z, 0.05));
  vec3 t = vec3((sign(dv.x) * size.x - o.x) / (abs(dv.x) < 1e-3 ? 1e-3 : dv.x), (sign(dv.y) * size.y - o.y) / (abs(dv.y) < 1e-3 ? 1e-3 : dv.y), size.z / dv.z);
  float hit = min(t.x, min(t.y, t.z));
  vec3 h = o + dv * hit;
  vec3 wall = mix(vec3(0.62, 0.55, 0.45), mix(vec3(0.42, 0.5, 0.52), vec3(0.62, 0.45, 0.34), r.y), step(0.55, r.x));
  vec3 c = wall * 0.85;
  if (hit == t.y) c = dv.y < 0.0 ? vec3(0.36, 0.25, 0.16) : vec3(0.72, 0.69, 0.63);
  else if (hit == t.z) {
    // Back wall: a door, a picture or a shelf.
    vec2 q = h.xy - vec2((r.z - 0.5) * size.x, -0.35);
    c = mix(c, vec3(0.2, 0.13, 0.08) * (0.6 + r.y), step(abs(q.x), 0.42 + 0.5 * step(0.5, r.y)) * step(abs(q.y), 0.75));
  }
  // Furniture: a dark mass on the floor.
  float low = smoothstep(-0.55, -0.7, h.y) * step(0.6, h.z);
  c = mix(c, vec3(0.16, 0.12, 0.1) + 0.12 * r, low * step(abs(h.x - (r.x - 0.5)), 0.9));
  return c * exp(-h.z * 0.5) * (0.65 + 0.35 * smoothstep(-size.y, size.y, h.y));
}`;

const COLOR = /* glsl */ `
float cityGlass = 0.0;       // share of the pixel that is window glass
vec3 cityGlow = vec3(0.0);   // light from rooms and shops
float cityWash = 0.0;        // street-lamp light on the lower wall at night
float cityRough = 0.0;
float citySun = 1.0;         // sun reaching recessed surfaces
float cityAo = 1.0;          // sky and bounce light reaching this point
vec2 cityBump = vec2(0.0);   // normal tilt along (cityT, up)
vec3 cityT = vec3(1.0, 0.0, 0.0);
vec3 cityN = vec3(0.0);      // replaces the wall normal inside openings
{
  vec3 n = normalize(vCityNormal);
  vec3 P = vCityPos;
  float seed = vCityFacade.x;

  if (vCityFacade.y < -0.5) {
    // Coping: smooth sawn stone slabs, darkened by rain on top.
    vec2 t2 = n.y > 0.5 ? vec2(0.7071) : normalize(vec2(-n.z, n.x));
    float u = dot(P.xz, t2);
    float j = min(fract(u / 0.9), 1.0 - fract(u / 0.9)) * 0.9;
    float aa = fwidth(u) + 1e-4;
    diffuseColor.rgb *= mix(0.92, 1.06, cityHash(vec3(floor(u / 0.9), seed, 6.0))) * mix(0.8, 1.02, cityFbm(P.xz * 1.7 + seed));
    diffuseColor.rgb *= 1.0 - 0.4 * (1.0 - smoothstep(0.004, 0.012 + aa, j)) * (1.0 - smoothstep(0.03, 0.2, aa));
  } else if (n.y > 0.97) {
    // Flat roof: whitewash or grey membrane in strips, patches, puddle stains, dust in corners.
    float white = step(0.5, cityHash(vec3(seed, 4.0, 2.0)));
    float stain = cityFbm(P.xz * 0.4 + seed * 40.0), fine = cityFbm(P.xz * 2.6 + seed * 9.0);
    vec3 roof = mix(vec3(0.40, 0.375, 0.335), vec3(0.62, 0.585, 0.52), white);
    roof *= mix(0.72, 1.1, stain) * mix(0.9, 1.06, fine);
    float ang = seed * 6.2832;
    vec2 rp = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * P.xz;
    float aa = fwidth(rp.x) + 1e-4;
    float seam = 1.0 - smoothstep(0.015, 0.03 + aa, min(fract(rp.x), 1.0 - fract(rp.x)));
    roof *= 1.0 - (white > 0.5 ? 0.06 : 0.2) * seam * (1.0 - smoothstep(0.05, 0.3, aa));
    vec2 cellP = floor(rp / vec2(3.7, 5.1));
    float patchy = step(0.8, cityHash(vec3(cellP, seed + 1.0))) * step(0.25, cityNoise(rp * 0.9));
    roof = mix(roof, vec3(0.27, 0.265, 0.25), patchy * 0.55);
    roof = mix(roof, vec3(0.45, 0.38, 0.28), smoothstep(0.55, 0.85, cityFbm(P.xz * 0.23 + 3.0)) * 0.45);
    diffuseColor.rgb = roof;
    cityRough = 0.06;
  } else if (n.y > 0.25) {
    // Terracotta: staggered barrel tiles, shadowed overlaps, sun-bleached and lichen-dark ones.
    vec2 th = normalize(vec2(-n.z, n.x));
    float u = dot(P.xz, th), rows = P.y / 0.1, row = floor(rows), cu = u / 0.23 + 0.5 * mod(row, 2.0);
    vec2 f = fract(vec2(cu, rows)), aa = fwidth(vec2(cu, rows)) + 1e-4;
    float fade = smoothstep(0.3, 0.7, max(aa.x, aa.y));
    float tone = cityHash(vec3(floor(cu), row, 13.0));
    float lap = smoothstep(0.0, 0.3 + aa.y, f.y), barrel = 0.72 + 0.28 * sin(f.x * 3.14159);
    float weather = cityFbm(P.xz * 0.5 + 3.0);
    vec3 base = mix(diffuseColor.rgb, vec3(0.45, 0.33, 0.24), step(0.78, tone) * 0.5);
    base = mix(base, base * vec3(0.5, 0.5, 0.48), smoothstep(0.5, 0.85, weather) * 0.6) * mix(0.8, 1.12, tone);
    diffuseColor.rgb = mix(base * mix(0.45, 1.0, lap) * barrel, base * 0.72, fade);
    cityT = vec3(th.x, 0.0, th.y);
    cityBump = vec2(cos(f.x * 3.14159) * 0.5, (1.0 - lap) * 0.6) * (1.0 - fade);
    cityRough = -0.08;
  } else if (n.y > -0.5) {
    vec2 t2 = normalize(vec2(-n.z, n.x));
    cityT = vec3(t2.x, 0.0, t2.y);
    float u = dot(P.xz, t2);              // world-anchored: masonry
    float w = vCityWall.x;                // wall-anchored: windows and shops
    float y = P.y - vCityFacade.w;        // height above the ground floor
    float style = floor(vCityFacade.z * 0.5 + 0.01); // 0 modern, 1 Old City, 2 historic, 3 downtown
    bool isOld = style > 0.5 && style < 1.5, isHist = style > 1.5 && style < 2.5, isDown = style > 2.5;

    // --- Masonry ---
    float course = isOld ? 0.44 : isHist ? 0.4 : 0.3 + 0.08 * step(0.5, cityHash(vec3(seed, 1.0, 7.0)));
    float cy = P.y / course, row = floor(cy);
    float blockLen = (isOld ? 0.6 : 0.5) + (isOld ? 0.75 : 0.42) * cityHash(vec3(row, seed * 17.0, 2.0));
    float cu = u / blockLen + cityHash(vec3(row, 5.0, seed));
    vec2 sf = fract(vec2(cu, cy)), block = vec2(floor(cu), row);
    vec2 saa = fwidth(vec2(u, P.y)) / vec2(blockLen, course) + 1e-4;
    float stoneFade = smoothstep(0.14, 0.5, max(saa.x, saa.y));
    float h1 = cityHash(vec3(block, seed * 31.0)), h2 = cityHash(vec3(block, seed * 13.0 + 4.0));
    // Joints wander a little and edges are worn where the noise says so.
    float wobble = (cityNoise(vec2(u, P.y) * 7.0) - 0.5) * (isOld ? 0.022 : isHist ? 0.012 : 0.004);
    vec2 edge = min(sf, 1.0 - sf) * vec2(blockLen, course) + wobble;
    vec2 jw = vec2(isOld ? 0.013 : isHist ? 0.009 : 0.005);
    vec2 px = saa * vec2(blockLen, course);
    float mortar = max(1.0 - smoothstep(jw.x, jw.x + px.x + 0.004, edge.x), 1.0 - smoothstep(jw.y, jw.y + px.y + 0.004, edge.y));
    float bevel = isOld ? 0.06 : isHist ? 0.045 : 0.02;
    vec2 slope = vec2((sf.x < 0.5 ? 1.0 : -1.0) * (1.0 - smoothstep(jw.x, bevel, edge.x)), (sf.y < 0.5 ? 1.0 : -1.0) * (1.0 - smoothstep(jw.y, bevel, edge.y)));
    float fineFade = 1.0 - smoothstep(0.01, 0.05, max(px.x, px.y));
    vec2 chiselP = vec2(u, P.y) * (isOld ? 13.0 : 24.0);
    vec2 chisel = vec2(cityNoise(chiselP), cityNoise(chiselP + 31.0)) - 0.5;
    float rough = isOld ? 0.55 : isHist ? 0.45 : cityHash(vec3(seed, 1.0, 9.0)) > 0.5 ? 0.35 : 0.1;
    cityBump = -slope * 0.42 * (1.0 - stoneFade) + chisel * rough * fineFade + (vec2(h1, h2) - 0.5) * (isOld ? 0.12 : 0.05) * (1.0 - stoneFade);

    float patina = cityFbm(vec2(u * 0.13, y * 0.2) + seed * 11.0);
    float grain = cityNoise(vec2(u, P.y) * 31.0), erosion = cityFbm(vec2(u, P.y) * 3.1 + seed);
    vec3 base = diffuseColor.rgb;
    // Quiet families of stone: mostly cream, some gold, a few rose or grey.
    vec3 tint = h2 < 0.6 ? vec3(1.0) : h2 < 0.8 ? vec3(1.05, 0.975, 0.84) : h2 < 0.91 ? vec3(1.03, 0.94, 0.88) : vec3(0.93, 0.945, 0.95);
    float spread = isOld ? 0.3 : isHist ? 0.22 : 0.13;
    vec3 stone = base * mix(vec3(1.0), tint, isOld || isHist ? 1.0 : 0.55) * (1.0 - spread * 0.55 + spread * h1);
    stone *= mix(1.0, 0.86 + 0.22 * erosion + 0.1 * grain, fineFade);
    stone = mix(stone, base * (isOld ? vec3(0.5, 0.44, 0.36) : vec3(0.68, 0.61, 0.52)), mortar * (isOld || isHist ? 0.9 : 0.65));
    vec3 wall = mix(stone, base * (1.0 - spread * 0.12), stoneFade);
    // Age: broad patina, rain streaks from the top, splash and dust at the foot.
    float age = isOld ? 1.0 : isHist ? 0.75 : 0.45;
    wall *= mix(vec3(1.0), mix(vec3(0.7, 0.67, 0.63), vec3(1.04, 1.02, 0.99), smoothstep(0.2, 0.7, patina)), age * 0.75);
    float below = max(vCityWall.z - y, 0.0);
    float streak = smoothstep(0.52, 0.85, cityNoise(vec2(u * 2.1 + seed * 7.0, y * 0.12))) * exp(-below * 0.28) * step(0.01, vCityWall.z);
    wall *= 1.0 - 0.36 * age * streak;
    wall *= mix(vec3(0.68, 0.6, 0.49), vec3(1.0), smoothstep(-0.1, 1.5, y + erosion * 0.9));
    diffuseColor.rgb = wall;
    cityRough = 0.06 * mortar;
    // Streets are canyons: less sky reaches the lower storeys, and what does is warm bounce.
    cityAo = vCityWall.z > 0.0 ? mix(0.62, 1.0, smoothstep(0.0, max(vCityWall.z, 9.0), y)) : 0.85;
    // Street lamps wash the lower wall at night.
    float pool = 0.5 + 0.5 * cos(u * 6.2832 / 28.0 + seed * 6.0);
    cityWash = (1.0 - smoothstep(1.5, 11.0, y)) * (0.2 + 0.8 * pool * pool);

    float density = vCityFacade.y, len = vCityWall.y;
    bool shopWall = vCityFacade.z - style * 2.0 > 0.5;
    float nShop = shopWall ? cityBays(len, cityShopBay(style), isOld ? 2.8 : 3.4) : 0.0;
    vec3 V = normalize(P - cameraPosition);
    vec3 v = vec3(dot(V, cityT), V.y, max(-dot(V, n), 0.03));     // along the wall, up, into the wall
    vec3 sun = vec3(dot(SUN_DIR, cityT), SUN_DIR.y, dot(SUN_DIR, n));

    if (density > 0.0 && nShop > 0.0 && y < FLOOR_H * 1.05) {
      // --- Shops ---
      float sb = len / nShop, su = w / sb, sid = floor(su);
      vec2 sp = vec2((fract(su) - 0.5) * sb, y);
      float aam = fwidth(w) + 1e-4;
      vec2 hsS = isOld ? vec2(1.1, 1.3) : isDown ? vec2(min(2.0, sb * 0.5 - 0.22), 1.25) : vec2(min(1.55, sb * 0.5 - 0.22), 1.15);
      vec2 pS = vec2(sp.x, sp.y - (isOld ? 1.3 : 1.45));
      bool archS = isOld || (isDown && cityHash(vec3(seed, 21.0, 4.0)) > 0.55); // some fronts stand in round arches
      float dS = cityOpening(pS, hsS, archS);
      float front = 1.0 - smoothstep(-aam, aam, dS);
      float surround = max(0.0, (1.0 - smoothstep(-aam, aam, dS - (isOld ? 0.2 : 0.14))) - front);
      float signBand = isOld ? 0.0 : cityBox(vec2(sp.x, sp.y - 2.95), vec2(hsS.x + 0.2, isDown ? 0.3 : 0.22), aam);
      float k1 = cityHash(vec3(sid, seed, 4.0));
      float shut = step(mix(isDown ? 0.86 : 0.68, 0.24, uNight), cityHash(vec3(sid, seed, 5.0)));
      // The glazing sits 30 cm behind the wall: step along the view ray to it.
      float depth = shut > 0.5 ? 0.12 : 0.3;
      float near = 1.0 - smoothstep(0.02, 0.12, aam);
      vec2 inner = pS + v.xy / v.z * depth * near;
      float dI = cityOpening(inner, hsS, archS);
      float side = smoothstep(0.0, aam * 2.0 + 0.004, dI) * front;
      vec2 local = vec2(0.5, -0.5) * clamp(inner / hsS, -1.0, 1.0) + 0.5; // the tangent points left from the street
      vec2 tile = isOld ? vec2(mod(floor(k1 * 8.0), 4.0), floor(k1 * 2.0)) : vec2(floor(k1 * 4.0), floor(fract(k1 * 4.0) * 4.0));
      vec2 uvShop = vec2(0.012, 0.155) + local * vec2(0.976, 0.835);
      vec2 uvSign = vec2(0.01, 0.012) + clamp(vec2(0.5 - sp.x / (2.0 * hsS.x + 0.4), 0.5 - (y - 2.95) / (isDown ? 0.6 : 0.44)), 0.0, 1.0) * vec2(0.98, 0.116);
      vec2 tex = (tile + mix(uvShop, uvSign, step(0.5, signBand))) * 0.25;
      tex.y = 1.0 - tex.y - (isOld ? 0.5 * shut : 0.0);
      // Both are sampled with explicit gradients: tiles and signs jump, their mip level must not.
      vec2 gx = dFdx(vec2(w, y)) * vec2(0.12, 0.1), gy = dFdy(vec2(w, y)) * vec2(0.12, 0.1);
      vec3 display = isOld ? textureGrad(uBazaar, tex, gx, gy).rgb : textureGrad(uStreetShops, tex, gx, gy).rgb;
      if (!isOld && shut > 0.5 && signBand < 0.5) {
        // A roll-down shutter, dusty at the bottom.
        float slat = abs(fract(y / 0.09) - 0.5) * 2.0;
        display = mix(vec3(0.33, 0.34, 0.34), mix(vec3(0.16, 0.23, 0.27), vec3(0.36, 0.33, 0.27), step(0.5, k1)), 0.7) * mix(0.72 + 0.35 * slat, 0.92, smoothstep(0.02, 0.06, aam));
        display *= mix(vec3(0.75, 0.7, 0.62), vec3(1.0), smoothstep(0.0, 0.9, y));
      }
      float visible = 1.0 - smoothstep(0.09, 0.32, aam);
      float joint = isOld && pS.y > 0.2 ? atan(pS.y - 0.2, pS.x) * 4.138 : y * 2.9;
      vec3 trim = base * mix(0.86, 1.1, cityHash(vec3(floor(joint), sid, seed))) * (1.0 - 0.45 * smoothstep(0.425, 0.5, abs(fract(joint) - 0.5)) * visible);
      diffuseColor.rgb = mix(diffuseColor.rgb, trim, surround);
      vec3 panel = mix(vec3(0.1, 0.075, 0.055), display * (shut > 0.5 ? 0.8 : 0.42), visible);
      panel = mix(panel, base * 0.62, side);
      diffuseColor.rgb = mix(diffuseColor.rgb, panel, max(front, signBand));
      cityBump *= 1.0 - max(front, signBand);
      if (front > 0.5) {
        vec2 lit = inner + sun.xy / max(sun.z, 0.02) * depth;
        citySun = sun.z > 0.0 ? 1.0 - smoothstep(-0.02, 0.05, cityOpening(lit, hsS, archS)) : 0.0;
        cityAo *= mix(0.75, 1.0, 1.0 - near);
      }
      cityGlass = front * (1.0 - shut) * (1.0 - side) * 0.75;
      // Shop lights are on, but by day the street is far brighter than the shop.
      cityGlow = display * display * visible * (front * (1.0 - side) * (1.0 - shut) * mix(0.34, 1.35, uNight) + signBand * mix(0.02, 0.45, uNight));
    } else if (density > 0.0 && len > 0.0) {
      // --- Windows ---
      float count = cityBays(len, cityWindowBay(style, density), 1.9);
      if (count > 0.0) {
      float bay = len / count;
      // Storeys count down from the roof, so rows line up around the building on any slope.
      float under = (vCityWall.z - 0.35 - y) / FLOOR_H, storeyY = y - (1.0 - fract(under)) * FLOOR_H; // floor level of this row
      float row1 = step(0.0, under) * step(shopWall ? 3.0 : -0.8, storeyY);
      vec2 id = vec2(floor(w / bay), floor(under)), f = vec2(fract(w / bay), 1.0 - fract(under)) - 0.5;
      vec2 aa = fwidth(vec2(w, y)) + 1e-4;
      float aam = max(aa.x, aa.y);
      vec2 pm = vec2(f.x * bay, (f.y + 0.04) * FLOOR_H);
      float k0 = cityHash(vec3(id.x, floor(len * 3.0), seed * 7.0)), k1 = cityHash(vec3(id, seed + 2.0)), k2 = cityHash(vec3(id, seed + 9.0)), look = cityHash(vec3(seed, 3.0, 9.0));
      float uc = (id.x + 0.5) * bay;
      bool door = storeyY > 2.4 && cityBalcony(style, seed, id.x, uc, len, bay);
      vec2 hs = isOld ? vec2(0.4, 0.68) : isHist ? vec2(0.48, 0.98) : isDown ? vec2(0.72, 0.9) : vec2(look > 0.5 ? 0.78 : 0.6, 0.76);
      if (!isOld && !isHist && !door && k0 > 0.8) hs.x *= 0.58;                    // a bathroom window now and then
      if (door) { hs = vec2(isHist ? 0.6 : 0.95, 1.12); pm.y = (f.y + 0.5) * FLOOR_H - 1.2; }
      hs.x = min(hs.x, bay * 0.5 - 0.3);
      bool arched = isOld || (isHist && look > 0.4) || (isDown && look > 0.62);
      float d = cityOpening(pm, hs, arched);
      float present = step(isOld ? 0.42 : 0.05, isOld ? k2 : k0) * row1;
      float opening = (1.0 - smoothstep(-aam, aam, d)) * present;
      float fade = smoothstep(0.1, 0.42, aam);                            // metres per pixel
      float frameW = isOld ? 0.16 : isHist ? 0.17 : 0.1;
      float surround = max(0.0, (1.0 - smoothstep(-aam, aam, d - frameW)) * present - opening);
      float sill = cityBox(vec2(pm.x, pm.y + hs.y + 0.06), vec2(hs.x + 0.13, 0.06), aam) * present * (door ? 0.0 : 1.0);

      // Leaves (historic, some modern) or roller shutters (most newer flats).
      float sh = cityHash(vec3(seed, 8.0, 1.0));
      bool leafy = isHist || (isDown ? sh > 0.45 : !isOld && sh > 0.72);
      bool roller = !leafy && !isOld;
      vec3 leafCol = sh > 0.93 ? vec3(0.07, 0.17, 0.12) : sh > 0.86 ? vec3(0.09, 0.19, 0.26) : sh > 0.5 ? vec3(0.055, 0.125, 0.105) : vec3(0.19, 0.115, 0.065);
      float closed = leafy ? step(k1, mix(0.22, 0.6, uNight)) : 0.0;
      float drop = roller ? (k1 < 0.16 ? 1.0 : k1 < 0.52 ? 0.2 + 0.55 * k2 : 0.0) : 0.0;
      if (roller && uNight > 0.5) drop = max(drop, step(k1, 0.5));
      float leaves = leafy ? cityBox(vec2(abs(pm.x) - hs.x * 1.5 - 0.1, pm.y), vec2(hs.x * 0.48, hs.y), aam) * present * (1.0 - closed) : 0.0;
      float louver = 0.72 + 0.28 * smoothstep(0.2, 0.5, abs(fract(pm.y * 13.0) - 0.5) * 2.0 + aam * 8.0);

      // Trim. A drip shadow under the sill and beside open leaves.
      diffuseColor.rgb = mix(diffuseColor.rgb, base * mix(0.94, 1.08, cityHash(vec3(floor(pm.y * 2.6), id.x, seed))), surround * (1.0 - fade));
      diffuseColor.rgb = mix(diffuseColor.rgb, base * 1.08, sill * (1.0 - fade));
      float drip = cityBox(vec2(pm.x, pm.y + hs.y + 0.19), vec2(hs.x + 0.11, 0.07), aam + 0.05) * present;
      float stainW = cityBox(vec2(pm.x, pm.y + hs.y + 0.7), vec2(hs.x + 0.05, 0.55), 0.2) * present * smoothstep(0.3, 0.8, cityNoise(vec2(u * 9.0, seed)));
      diffuseColor.rgb *= 1.0 - (0.38 * drip * step(0.0, sun.z) + 0.2 * age * stainW) * (1.0 - fade);
      diffuseColor.rgb = mix(diffuseColor.rgb, leafCol * louver, leaves * (1.0 - fade));
      cityBump = mix(cityBump * (1.0 - max(opening, leaves)), vec2(0.0, 0.35), sill * (1.0 - fade) * step(0.02, pm.y + hs.y + 0.09));

      float litRate = 0.03 + 0.17 * pow(cityHash(vec3(seed, 12.0, 3.0)), 2.0);
      float lit = step(1.0 - litRate, cityHash(vec3(id, n.x * 3.0 + n.z * 5.0 + seed * 97.0)));
      vec3 lamp = mix(vec3(1.0, 0.62, 0.3), vec3(0.8, 0.88, 1.0), step(0.9, k2));

      if (opening > 0.0 && fade < 1.0) {
        // March the outline along the view ray: reveal if it leaves the opening before the glass.
        const float DEPTH = 0.24;
        vec2 step2 = v.xy / v.z;
        float speed = max(length(step2), 1e-3), z = 0.0;
        vec2 q = pm;
        for (int i = 0; i < 6; i++) {
          float dd = -cityOpening(q, hs, arched);
          z += max(dd, 0.0) / speed + 0.0015;
          q = pm + step2 * min(z, DEPTH);
          if (z >= DEPTH) break;
        }
        bool onGlass = z >= DEPTH;
        float zz = min(z, DEPTH);
        // The front of a roller shutter or closed leaves sits forward of the glass.
        float cover = closed > 0.5 ? 0.05 : 0.1;
        vec2 qc = pm + step2 * cover;
        bool blind = (closed > 0.5 || qc.y > hs.y - 2.0 * hs.y * drop) && cityOpening(qc, hs, arched) < 0.0 && (closed > 0.5 || drop > 0.0);
        vec3 col; float g = 0.0; vec3 glow = vec3(0.0);
        if (blind) {
          q = qc; zz = cover;
          float slat = abs(fract(q.y / 0.055) - 0.5) * 2.0, sFade = 1.0 - smoothstep(0.012, 0.035, aam);
          col = closed > 0.5 ? leafCol * louver : mix(vec3(0.66, 0.61, 0.52), vec3(0.5, 0.45, 0.37), step(0.6, sh)) * mix(1.0, 0.7 + 0.3 * smoothstep(0.0, 0.5, slat), sFade);
        } else if (onGlass) {
          float edgeD = -cityOpening(q, hs, arched);
          float bars = min(min(edgeD, abs(q.x)), isHist || isDown ? abs(q.y - 0.3) : 9.0);
          float frame = 1.0 - smoothstep(0.035, 0.045 + aam, bars);
          float drape = step(0.62, k2) * smoothstep(0.35, 0.55, abs(q.x) / hs.x + 0.12 * sin(q.x * 40.0));
          col = vec3(0.012);
          vec3 room = vec3(0.12, 0.1, 0.08);
          #ifdef CITY_ROOMS
          room = cityRoom(q, v, id, seed, bay);
          #endif
          room = mix(room, vec3(0.6, 0.56, 0.48) * (0.7 + 0.3 * sin(q.x * 38.0)), drape * 0.75);
          glow = room * (1.0 - uNight) * 0.17 + room * lamp * lit * uNight * 1.9 + room * vec3(0.01, 0.013, 0.02) * uNight;
          vec3 frameCol = isHist ? leafCol * 1.2 : isOld ? vec3(0.1, 0.08, 0.06) : look > 0.7 ? vec3(0.5, 0.49, 0.46) : vec3(0.09, 0.085, 0.08);
          col = mix(col, frameCol, frame);
          glow *= 1.0 - frame;
          g = 1.0 - frame;
          cityBump = (vec2(k1, k2) - 0.5) * 0.035 * g;                    // panes a hair out of true
          if (isOld || (storeyY < 1.5 && !isDown)) {                         // iron grille at the front
            vec2 gr = abs(fract(vec2(pm.x / 0.16, pm.y / 0.3)) - 0.5);
            float iron = max(1.0 - smoothstep(0.05, 0.07 + aam * 6.0, gr.x), 1.0 - smoothstep(0.028, 0.04 + aam * 3.4, gr.y)) * (1.0 - smoothstep(0.02, 0.06, aam));
            col = mix(col, vec3(0.05, 0.045, 0.04), iron); glow *= 1.0 - iron; g *= 1.0 - iron;
          }
        } else {
          // Reveal: jamb, sill or lintel, with its own normal.
          vec2 e = vec2(0.004, 0.0);
          vec2 grad = normalize(vec2(cityOpening(q + e, hs, arched) - cityOpening(q - e, hs, arched), cityOpening(q + e.yx, hs, arched) - cityOpening(q - e.yx, hs, arched)) + 1e-5);
          cityN = -(cityT * grad.x + vec3(0.0, 1.0, 0.0) * grad.y);
          col = base * 0.95;
          cityBump = vec2(0.0);
        }
        // Sun inside the recess: does the way out toward the sun pass through the opening?
        float ld = sun.z > 0.01 ? cityOpening(q + sun.xy / sun.z * zz, hs, arched) : 1.0;
        citySun = mix(citySun, 1.0 - smoothstep(-0.012, 0.012 + aam, ld), opening * (1.0 - fade));
        cityAo *= mix(1.0, 1.0 - 0.5 * zz / DEPTH, opening * (1.0 - fade));
        diffuseColor.rgb = mix(diffuseColor.rgb, col, opening * (1.0 - fade));
        cityGlow += glow * opening * (1.0 - fade);
        cityGlass = g * opening * (1.0 - fade);
      }
      if (fade > 0.0) {
        // Far away: the average of glass, blinds and shaded reveals.
        float sharp = 1.0 - smoothstep(0.35, 1.3, aam);
        float share = (2.0 * hs.x / bay) * (2.0 * hs.y / FLOOR_H) * row1;
        float c = mix(share, opening, sharp) * fade;
        vec3 avg = mix(vec3(0.085, 0.08, 0.08), roller ? vec3(0.4, 0.36, 0.3) : leafCol, max(closed, drop * 0.8) * sharp + 0.2 * (1.0 - sharp));
        diffuseColor.rgb = mix(diffuseColor.rgb, avg, c);
        diffuseColor.rgb = mix(diffuseColor.rgb, leafCol, leaves * fade * sharp);
        cityGlass = max(cityGlass, c * 0.35);
        cityGlow += lamp * uNight * mix(share * litRate, opening * lit * (1.0 - closed), sharp) * fade * 0.7;
      }
      }
    }
  }
}`;
