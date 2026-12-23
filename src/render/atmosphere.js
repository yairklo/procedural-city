// One model of the air for everything: the sky dome, the light it casts (image-based ambient)
// and the haze on every fogged material come from the same functions, so the far city always
// melts into the sky behind it.
//
// The haze replaces three.js' fog chunks for all materials. It is directional: pale gold when
// looking toward the sun, soft blue-grey away from it, thicker low over the city than up high.
//
// scene.fog carries its settings, because three.js uploads exactly these three values to every
// material:   fog.color = haze colour away from the sun
//             fog.near  = density at ground level (1/m), NOT a distance
//             fog.far   = strength of the sun's glow in the haze (0 at night)

import * as THREE from 'three';

const v3 = (a) => `vec3(${a.map((x) => x.toFixed(5)).join(', ')})`;

/** Linear HDR radiances (sunlit limestone is ~0.7). */
export const SKY = Object.freeze({
  zenith: [0.038, 0.12, 0.36],
  mid: [0.12, 0.26, 0.52],
  horizon: [0.52, 0.57, 0.62],
  sunHaze: [0.98, 0.7, 0.43],
  hazeDay: [0.36, 0.43, 0.53],
  hazeNight: [0.012, 0.016, 0.03],
  ground: [0.27, 0.22, 0.165], // sunlit stone and paving seen from above: the warm bounce
});

export function installHaze(sunDir) {
  const sun = v3(sunDir.toArray());
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n  varying vec3 vFogView;\n#endif';
  THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n  vFogView = mvPosition.xyz;\n#endif';
  THREE.ShaderChunk.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogNear;
  uniform float fogFar;
  varying vec3 vFogView;
  // rgb = haze colour in this direction, a = how much of the surface it hides.
  vec4 cityHaze() {
    float dist = length(vFogView);
    vec3 d = (vFogView / max(dist, 1e-3)) * mat3(viewMatrix); // view -> world
    // Exponential height falloff (scale height 260 m), integrated along the ray.
    float k = d.y * dist / 260.0;
    float fall = abs(k) < 1e-3 ? 1.0 : (1.0 - exp(-k)) / k;
    float low = exp(-max(cameraPosition.y, 0.0) / 260.0);
    // The nearest few hundred metres stay clear: air shows between layers of the city, not on the street.
    float deep = dist * dist / (dist + 420.0);
    float amount = 1.0 - exp(-fogNear * deep * low * clamp(fall, 0.0, 6.0));
    float s = max(dot(normalize(vec3(d.x, d.y * 0.6, d.z)), ${sun}), 0.0);
    float glow = (0.32 * pow(s, 3.0) + 0.68 * pow(s, 14.0)) * fogFar;
    // Thin air scatters blue, thick air goes pale: this is what separates one ridge from the next.
    vec3 air = fogColor * mix(vec3(0.7, 0.93, 1.28), vec3(1.0), smoothstep(0.1, 0.75, amount));
    vec3 col = mix(air, ${v3(SKY.sunHaze)}, min(glow, 0.92) * step(1e-4, fogFar));
    return vec4(col, amount);
  }
#endif`;
  THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  { vec4 haze = cityHaze(); gl_FragColor.rgb = mix(gl_FragColor.rgb, haze.rgb, haze.a); }
#endif`;
}

const SKY_GLSL = (sunDir) => /* glsl */ `
const vec3 SUN = ${v3(sunDir.toArray())};
float aHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float aNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(aHash(i), aHash(i + vec2(1, 0)), f.x), mix(aHash(i + vec2(0, 1)), aHash(i + vec2(1, 1)), f.x), f.y);
}
const mat2 AROT = mat2(0.8, 0.6, -0.6, 0.8);
float aFbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * aNoise(p); p = AROT * p * 2.07 + 3.1; a *= 0.5; } return s; }
vec3 daySky(vec3 d) {
  float h = max(d.y, 0.0);
  float mu = max(dot(d, SUN), 0.0);
  vec3 c = mix(${v3(SKY.horizon)}, ${v3(SKY.mid)}, smoothstep(0.0, 0.24, h));
  c = mix(c, ${v3(SKY.zenith)}, smoothstep(0.1, 0.7, h));
  // Gold low toward the sun, a faint rose-grey belt opposite.
  float low = exp(-h * 5.0);
  float az = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), normalize(SUN.xz));
  c = mix(c, vec3(0.98, 0.74, 0.47), low * pow(az, 3.0) * 0.72);
  c = mix(c, vec3(0.52, 0.49, 0.53), low * pow(1.0 - az, 2.0) * 0.4);
  c += vec3(1.0, 0.72, 0.42) * (0.34 * pow(mu, 9.0) + 0.7 * pow(mu, 64.0));
  return c;
}`;

/** The sky dome: gradient, sun, clouds by day; deep blue, city glow and stars by night. */
export function createSky(sunDir) {
  const uniforms = { uNight: { value: 0 }, uSkyTime: { value: 0 }, uDisc: { value: 1 } };
  const material = new THREE.ShaderMaterial({
    name: 'CitySky',
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = p.xyww; // on the far plane: drawn last, only where nothing else is
        gl_Position.z *= 0.999999;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight, uSkyTime, uDisc;
      varying vec3 vDir;
      ${SKY_GLSL(sunDir)}
      void main() {
        vec3 d = normalize(vDir);
        vec3 day = daySky(d);
        float mu = max(dot(d, SUN), 0.0);
        float cloud = 0.0;
        if (d.y > 0.015) {
          // Two flat layers: thin wind-drawn cirrus and a few small fair-weather clouds.
          vec2 q = d.xz / (d.y + 0.09);
          float fadeLow = smoothstep(0.015, 0.16, d.y);
          float ci = aFbm(AROT * q * vec2(0.55, 1.9) + vec2(uSkyTime * 0.0012, 4.0));
          float cirrus = smoothstep(0.5, 0.82, ci) * 0.5;
          vec2 w = q * 0.95 + vec2(uSkyTime * 0.002, 0.0);
          float cu = aFbm(w + 11.0);
          float body = smoothstep(0.56, 0.74, cu);
          // Thinner toward the sun means a lit edge.
          float edge = clamp((cu - aFbm(w + 11.0 + normalize(SUN.xz) * 0.16)) * 3.2 + 0.5, 0.0, 1.0);
          vec3 lit = mix(vec3(0.44, 0.45, 0.52), vec3(1.0, 0.9, 0.76), edge) * (1.0 + 0.8 * pow(mu, 8.0));
          day = mix(day, vec3(0.95, 0.88, 0.8) * (1.0 + 0.6 * pow(mu, 8.0)), cirrus * fadeLow);
          day = mix(day, lit, body * 0.85 * fadeLow);
          cloud = max(cirrus, body) * fadeLow;
        }
        day += vec3(1.0, 0.84, 0.6) * smoothstep(0.99985, 0.99994, dot(d, SUN)) * 14.0 * (1.0 - cloud) * uDisc;
        if (d.y < 0.0) day = mix(day, ${v3(SKY.hazeDay)}, smoothstep(0.0, -0.12, d.y));

        // Night: navy, a low warm glow over the city lights, moonlit cloud, soft stars.
        float h = max(d.y, 0.0);
        vec3 night = mix(vec3(0.02, 0.027, 0.05), vec3(0.003, 0.006, 0.018), smoothstep(0.0, 0.6, h));
        night += vec3(0.05, 0.028, 0.013) * exp(-h * 9.0);
        night += vec3(0.02, 0.022, 0.03) * cloud;
        vec3 sp = d * 220.0;
        vec2 g = abs(d.y) > 0.7 ? sp.xz : vec2(atan(d.z, d.x) * 220.0, sp.y);
        vec2 id = floor(g), f = fract(g) - 0.5;
        float st = aHash(id);
        vec2 off = (vec2(aHash(id + 7.0), aHash(id + 13.0)) - 0.5) * 0.6;
        float star = step(0.994, st) * exp(-dot(f - off, f - off) * 60.0) * (0.3 + aHash(id + 3.0));
        night += vec3(0.7, 0.76, 0.9) * star * 0.6 * smoothstep(0.08, 0.4, h) * (1.0 - cloud);
        gl_FragColor = vec4(mix(day, night, uNight), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material);
  mesh.name = 'Sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = 1000; // after every opaque surface
  return { mesh, uniforms };
}

/**
 * Ambient light from the sky above and the sunlit ground below. The lower half is what keeps
 * shaded limestone warm: without it every shadow takes the colour of the blue sky alone.
 */
export function createEnvironment(renderer, sunDir) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      ${SKY_GLSL(sunDir)}
      void main() {
        vec3 d = normalize(vDir);
        // What reaches a street is less blue than the sky itself: it has crossed haze and cloud
        // and most of it arrives past sunlit walls.
        vec3 sky = daySky(d);
        sky = mix(sky, dot(sky, vec3(0.2126, 0.7152, 0.0722)) * vec3(0.98, 1.0, 1.05), 0.62) * 0.86;
        // City around the horizon: warm walls up to ~14 degrees, brighter where they face the sun.
        float faces = 0.5 - 0.5 * dot(normalize(d.xz + 1e-5), normalize(SUN.xz));
        vec3 walls = mix(vec3(0.12, 0.11, 0.1), vec3(0.54, 0.44, 0.33), faces * faces);
        vec3 c = mix(walls, sky, smoothstep(0.12, 0.5, d.y));
        c = mix(${v3(SKY.ground)}, c, smoothstep(-0.12, 0.02, d.y));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const geo = new THREE.SphereGeometry(100, 48, 32);
  scene.add(new THREE.Mesh(geo, mat));
  const target = pmrem.fromScene(scene, 0, 1, 500);
  geo.dispose();
  mat.dispose();
  pmrem.dispose();
  return target.texture;
}
