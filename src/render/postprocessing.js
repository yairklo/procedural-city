// The image pipeline. The scene is drawn once; everything after it reads that picture and its
// depth (the ambient occlusion used to redraw the whole city for its own normals).
//
//   scene     HDR, MSAA, with a depth texture
//   -> GTAO   contact shading from depth, at reduced resolution
//   -> shafts light streaming past rooftops when the sun is in view (marched on the sky mask)
//   -> mix    occlusion (tinted: light inside a stone corner stays warm), shafts, firefly clamp
//   -> bloom  only light sources and glints: sunlit stone (~0.8) stays below the threshold
//   -> finish vignette, AgX tone curve with a little punch, fine grain against banding, sRGB

import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

export function createPostProcessing(renderer, scene, camera, { quality, sunDirection }) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const hdr = { type: THREE.HalfFloatType };
  const sceneRT = new THREE.WebGLRenderTarget(size.x, size.y, { ...hdr, samples: quality.samples });
  sceneRT.depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType);
  const mixRT = new THREE.WebGLRenderTarget(size.x, size.y, { ...hdr, depthBuffer: false });

  // Ambient occlusion ------------------------------------------------------------------------
  let gtao = null;
  if (quality.ao) {
    gtao = new GTAOPass(scene, camera, 4, 4);
    gtao.setGBuffer(sceneRT.depthTexture, undefined); // normals come from the depth
    gtao.output = GTAOPass.OUTPUT.Off; // we mix it ourselves
    gtao.updateGtaoMaterial({ radius: 1.1, distanceExponent: 1.2, thickness: 1.4, distanceFallOff: 0.9, scale: 1.0, samples: quality.ao.samples, screenSpaceRadius: false });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1, rings: 2, samples: quality.ao.pdSamples ?? 12 });
  }

  // Light shafts -----------------------------------------------------------------------------
  const shaftRT = quality.shafts ? new THREE.WebGLRenderTarget(4, 4, { ...hdr, depthBuffer: false }) : null;
  const shaftQuad = shaftRT && new FullScreenQuad(new THREE.ShaderMaterial({
    ...SHAFTS, defines: { STEPS: quality.shafts },
    uniforms: { tDepth: { value: sceneRT.depthTexture }, sun: { value: new THREE.Vector2() }, aspect: { value: 1 } },
  }));

  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
  const mixQuad = new FullScreenQuad(new THREE.ShaderMaterial({
    ...MIX,
    uniforms: {
      tScene: { value: sceneRT.texture }, tAO: { value: gtao ? gtao.pdRenderTarget.texture : white }, tShafts: { value: shaftRT?.texture ?? black },
      shafts: { value: 0 }, limit: { value: 6 }, aoAmount: { value: 1 },
    },
  }));
  const bloomScale = quality.bloomScale ?? 0.5;
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.round(size.x * bloomScale)), Math.max(1, Math.round(size.y * bloomScale))),
    BLOOM.day.strength, BLOOM.day.radius, BLOOM.day.threshold,
  );
  const finish = new FullScreenQuad(new THREE.RawShaderMaterial({
    ...FINISH,
    uniforms: { tDiffuse: { value: mixRT.texture }, toneMappingExposure: { value: 1 }, time: { value: 0 }, night: { value: 0 }, vignette: { value: 0.2 } },
  }));

  let night = 0;
  const sunView = new THREE.Vector3();
  const api = {
    gtao, bloom, sceneRT,
    enabled: true, // off: no occlusion, shafts or bloom, still tone mapped
    render(dt) {
      renderer.setRenderTarget(sceneRT);
      renderer.render(scene, camera);

      const mu = mixQuad.material.uniforms, on = this.enabled;
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      if (gtao && on) gtao.render(renderer, null, null);
      mu.aoAmount.value = gtao && on ? 1 : 0;

      let shaft = 0;
      if (shaftQuad && on) {
        // Strength fades as the sun leaves the picture, and is off at night or facing away.
        sunView.copy(sunDirection).transformDirection(camera.matrixWorldInverse);
        if (sunView.z < -0.05) {
          sunView.multiplyScalar(100).applyMatrix4(camera.projectionMatrix);
          shaft = (1 - night) * THREE.MathUtils.smoothstep(2.1 - Math.max(Math.abs(sunView.x), Math.abs(sunView.y)), 0, 1.2);
          shaftQuad.material.uniforms.sun.value.set(sunView.x * 0.5 + 0.5, sunView.y * 0.5 + 0.5);
          shaftQuad.material.uniforms.aspect.value = camera.aspect;
        }
        if (shaft > 0.001) {
          renderer.setRenderTarget(shaftRT);
          shaftQuad.render(renderer);
        }
      }
      mu.shafts.value = shaft;
      renderer.setRenderTarget(mixRT);
      mixQuad.render(renderer);
      if (quality.bloom && on) bloom.render(renderer, null, mixRT, dt, false);

      const fu = finish.material.uniforms;
      fu.toneMappingExposure.value = renderer.toneMappingExposure;
      fu.time.value = (fu.time.value + dt) % 10;
      renderer.setRenderTarget(null);
      finish.render(renderer);
      renderer.autoClear = autoClear;
    },
    setSize() {
      renderer.getDrawingBufferSize(size);
      sceneRT.setSize(size.x, size.y);
      mixRT.setSize(size.x, size.y);
      const k = quality.ao?.scale ?? 1;
      gtao?.setSize(Math.max(1, Math.round(size.x * k)), Math.max(1, Math.round(size.y * k)));
      shaftRT?.setSize(Math.max(1, size.x >> 2), Math.max(1, size.y >> 2));
      bloom.setSize(Math.max(1, Math.round(size.x * bloomScale)), Math.max(1, Math.round(size.y * bloomScale)));
    },
    setNight(t) {
      night = t;
      const a = BLOOM.day, b = BLOOM.night, L = THREE.MathUtils.lerp;
      bloom.strength = L(a.strength, b.strength, t);
      bloom.radius = L(a.radius, b.radius, t);
      bloom.threshold = L(a.threshold, b.threshold, t);
      bloom.highPassUniforms.smoothWidth.value = L(a.knee, b.knee, t);
      finish.material.uniforms.night.value = t;
    },
  };
  api.setSize();
  return api;
}

/** Bloom by time of day (thresholds are linear-HDR luminance, before exposure). */
export const BLOOM = Object.freeze({
  day: { strength: 0.16, radius: 0.55, threshold: 1.9, knee: 0.8 },
  night: { strength: 0.34, radius: 0.5, threshold: 0.95, knee: 0.5 },
});

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** How much open sky lies between this pixel and the sun on screen, falling off with distance. */
const SHAFTS = {
  name: 'LightShafts', vertexShader: VERT, depthTest: false, depthWrite: false,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDepth;
    uniform vec2 sun;
    uniform float aspect;
    varying vec2 vUv;
    void main() {
      vec2 to = sun - vUv;
      float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float sum = 0.0, w = 0.0;
      for (int i = 0; i < STEPS; i++) {
        float t = (float(i) + jitter) / float(STEPS);
        vec2 p = vUv + to * t;
        vec2 inside = step(vec2(0.0), p) * step(p, vec2(1.0));
        float near = 1.0 - smoothstep(0.0, 0.32, length((p - sun) * vec2(aspect, 1.0)));
        float weight = 0.35 + near;
        sum += step(0.9999, texture2D(tDepth, clamp(p, 0.0, 1.0)).x) * inside.x * inside.y * weight * near;
        w += weight;
      }
      float d = length(to * vec2(aspect, 1.0));
      gl_FragColor = vec4(vec3(sum / w * exp(-d * 1.5)), 1.0);
    }`,
};

const MIX = {
  name: 'Mix', vertexShader: VERT, depthTest: false, depthWrite: false,
  fragmentShader: /* glsl */ `
    uniform sampler2D tScene, tAO, tShafts;
    uniform float shafts, limit, aoAmount;
    varying vec2 vUv;
    void main() {
      vec3 c = max(texture2D(tScene, vUv).rgb, 0.0);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // Occlusion hides ambient light, not the sun, so bright surfaces take less of it; the
      // light that remains in a stone corner has bounced more often and is warmer.
      float ao = mix(1.0, max(texture2D(tAO, vUv).r, 0.3), aoAmount * mix(1.0, 0.45, smoothstep(0.25, 0.8, l)));
      c *= pow(vec3(ao), vec3(0.92, 1.0, 1.1));
      if (shafts > 0.001) c += vec3(1.0, 0.76, 0.46) * texture2D(tShafts, vUv).r * shafts * 0.13;
      // One-pixel sun glints must not turn into flashing halos.
      l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      if (l > limit) c *= (limit + log(1.0 + l - limit)) / l;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

const FINISH = {
  name: 'Finish', depthTest: false, depthWrite: false,
  vertexShader: `precision highp float;
    attribute vec3 position; attribute vec2 uv;
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float time, night, vignette;
    varying vec2 vUv;
    #include <tonemapping_pars_fragment>
    #include <colorspace_pars_fragment>
    // AgX (as in three.js) with a look applied in its log space: more contrast and saturation
    // than the very flat default, but highlights still roll off to white without hue shifts.
    vec3 agx(vec3 color) {
      const mat3 inset = mat3(0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859);
      const mat3 outset = mat3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405);
      color = inset * (LINEAR_SRGB_TO_LINEAR_REC2020 * color);
      color = clamp((log2(max(color, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
      color = agxDefaultContrastApprox(color);
      color = pow(max(color, 0.0), vec3(1.42));
      color = max(mix(vec3(dot(color, vec3(0.2126, 0.7152, 0.0722))), color, 1.32), 0.0);
      color = pow(max(outset * color, 0.0), vec3(2.2));
      return clamp(LINEAR_REC2020_TO_LINEAR_SRGB * color, 0.0, 1.0);
    }
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec2 q = vUv - 0.5;
      c *= 1.0 - vignette * smoothstep(0.12, 0.62, dot(q, q) * 1.35);
      c = agx(c * toneMappingExposure * 2.05);
      c = sRGBTransferOETF(vec4(c, 1.0)).rgb;
      float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy + time * 57.0, vec2(0.06711056, 0.00583715))));
      gl_FragColor = vec4(c + (g - 0.5) * mix(0.012, 0.018, night), 1.0);
    }`,
};
