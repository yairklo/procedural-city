// The rest of the city beyond the modelled area, so it doesn't sit in a void:
//
// - A distant skyline ring (~1.8 km out): hills covered with low buildings, drawn as one
//   procedural cylinder. By day it is a hazy ridge; by night a dark silhouette with scattered
//   warm windows and an orange street-light glow along its base.
// One draw call, fully procedural. (The night sky is part of the sky dome, see atmosphere.js.)

import * as THREE from 'three';
import { sunDirection } from './sun.js';
import { SKY } from './atmosphere.js';

const GLSL_HASH = /* glsl */ `
float sHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float sNoise(float x) {
  float i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(sHash(vec2(i, 7.0)), sHash(vec2(i + 1.0, 7.0)), f);
}`;

/**
 * @param {object} o
 * @param {number} [o.radius]        skyline distance (keep below the camera far plane)
 * @param {boolean} [o.followCamera] keep the ring centred on the camera (an "at infinity"
 *                                    backdrop, for worlds larger than the ring)
 */
export function createSurroundings({ scene, center = new THREE.Vector3(), radius = 3300, followCamera = true }) {
  const uniforms = {
    uNight: { value: 0 },
    uFogColor: { value: scene.fog?.color ?? new THREE.Color(0xd4cbbb) },
    uRadius: { value: radius },
    uSun: { value: sunDirection() },
    uSunHaze: { value: new THREE.Vector3(...SKY.sunHaze) },
  };

  // --- Skyline ring ---------------------------------------------------------------------
  // Reaches far down: from the air its lower part is the hazy land in front of the ridge.
  const ringGeo = new THREE.CylinderGeometry(radius, radius, 1000, 512, 1, true).translate(0, -340, 0);
  const ringMat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false, // at infinity: contact shading (GTAO) reads noise from depths this far
    vertexShader: /* glsl */ `
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      uniform vec3 uFogColor;
      uniform float uRadius;
      uniform vec3 uSun, uSunHaze;
      varying vec3 vLocal;
      ${GLSL_HASH}
      void main() {
        float ang = atan(vLocal.z, vLocal.x);            // -pi..pi
        float s = (ang + 3.14159265) * uRadius;          // meters along the ring
        float y = vLocal.y;
        // Rolling Jerusalem hills.
        float hill = 32.0 * sNoise(s / 900.0) + 14.0 * sNoise(s / 260.0 + 3.0) - 12.0;
        // Buildings 10–22 m wide, mostly 3–8 floors, a rare tower.
        float col = floor(s / 16.0);
        float hb = sHash(vec2(col, 1.0));
        float top = hill + 9.0 + 16.0 * hb + step(0.985, sHash(vec2(col, 2.0))) * 45.0;
        // A second, higher ridge far behind the first.
        float far = 34.0 + 46.0 * sNoise(s / 1500.0 + 9.0) + 16.0 * sNoise(s / 420.0 + 5.0) + 2.5 * sNoise(s / 45.0);
        if (y > max(top, far)) discard;
        bool behind = y > top;
        bool building = y > hill && !behind;

        // Windows: 3.2 m floors, 3.5 m bays, ~7% lit; fade to their average when sub-pixel.
        vec2 cell = vec2(s / 3.5, (y - hill) / 3.2);
        vec2 f = fract(cell) - 0.5;
        vec2 aa = fwidth(cell);
        float win = step(abs(f.x), 0.2) * step(abs(f.y), 0.25);
        float lit = step(0.93, sHash(floor(cell) + col * 0.37));
        float fade = smoothstep(0.3, 0.8, max(aa.x, aa.y));
        float windows = building ? mix(win * lit, 0.2 * 0.5 * 0.07, fade) : 0.0;

        // Street lights along the slopes below the rooftops.
        float streets = exp(-max(y - hill, 0.0) / 10.0) * (building ? 0.35 : 0.5);
        streets *= (0.6 + 0.4 * sNoise(s / 40.0)) * exp(min(y - hill, 0.0) / 45.0) * (behind ? 0.12 : 1.0);

        vec3 dayStone = building ? vec3(0.62, 0.56, 0.47) * mix(0.85, 1.05, hb) : vec3(0.42, 0.4, 0.3);
        // Haze like everywhere else (atmosphere.js): gold toward the sun.
        float s1 = max(dot(normalize(vec3(vLocal.x, 60.0, vLocal.z)), uSun), 0.0);
        vec3 haze = mix(uFogColor, uSunHaze, min(0.32 * pow(s1, 3.0) + 0.68 * pow(s1, 14.0), 0.92));
        vec3 day = mix(dayStone, haze, behind ? 0.95 : 0.8);
        // From the air: nearer ridges step down in front of it, each a little clearer, with villages on them.
        float lamps = 0.0;
        for (int i = 1; i < 6; i++) {
          float k = float(i), wide = 760.0 - 70.0 * k;
          float crest = hill - 6.0 - 30.0 * pow(k, 1.35) + (16.0 + 9.0 * k) * (sNoise(s / wide + k * 17.0) - 0.5) + 5.0 * sNoise(s / 130.0 + k * 5.0);
          if (y > crest) break;
          vec2 plot = vec2(s / (13.0 + k), (y + 3.0 * sNoise(s / 60.0)) / 5.5);
          float village = smoothstep(0.46, 0.66, sNoise(s / 330.0 + k * 31.0)) * smoothstep(-70.0, -4.0, y - crest);
          float house = step(0.5, sHash(floor(plot) + k)) * village * (1.0 - 0.6 * smoothstep(0.4, 1.2, max(fwidth(plot.x), fwidth(plot.y))));
          vec3 land = mix(vec3(0.3, 0.27, 0.19), vec3(0.2, 0.22, 0.15), sNoise(s / 210.0 + k * 3.0));
          land = mix(land, vec3(0.6, 0.54, 0.44), house * 0.55);
          land *= 0.82 + 0.3 * smoothstep(-60.0, 0.0, y - crest);
          day = mix(land, haze * vec3(1.04, 1.0, 0.93), 0.72 - 0.07 * k);
          lamps = house * step(0.9, sHash(floor(plot) + k + 4.0));
        }
        windows = max(windows, lamps * 0.35);
        vec3 night = vec3(0.012, 0.012, 0.018)
          + windows * vec3(1.0, 0.62, 0.3) * 1.3
          + streets * vec3(0.9, 0.45, 0.16) * 0.35;
        gl_FragColor = vec4(mix(day, night, uNight), 1.0);
      }`,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.name = 'DistantCity';
  ring.position.copy(center);
  ring.frustumCulled = false;
  ring.renderOrder = 1001; // after the sky, whose depth is too close to the ring's to tell apart
  scene.add(ring);

  let base = 0;
  return {
    uniforms,
    /** Puts the skyline's base at the surrounding terrain level. */
    setBaseHeight(y) {
      base = ring.position.y = center.y + y;
    },
    setNight(t) {
      uniforms.uNight.value = t;
    },
    update(camera) {
      if (followCamera) {
        ring.position.x = camera.position.x;
        ring.position.z = camera.position.z;
        // It stands in for hills much farther off, so it keeps to the horizon when the camera climbs.
        ring.position.y = Math.max(base, camera.position.y - 34);
      }
    },
    dispose() {
      scene.remove(ring);
      ringGeo.dispose();
      ringMat.dispose();
    },
  };
}
