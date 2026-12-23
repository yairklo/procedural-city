// Sun, sky and ambient light: late afternoon over Jerusalem.
//
// - Low warm sun from the west-south-west with Cascaded Shadow Maps: crisp shadows next to the
//   camera, softer (lower texel density) with distance, out to the quality level's `shadowFar`. Far cascades are
//   redrawn less often than near ones.
// - Sky, haze and image-based ambient light from one model (atmosphere.js). The ambient light
//   includes the warm bounce from sunlit stone, so shadows stay neutral instead of blue.
// - A day <-> night blend (N key in the demo).

import * as THREE from 'three';
import { CSM } from 'three/addons/csm/CSM.js';
import { SUN, sunDirection } from './sun.js';
import { SKY, createEnvironment, createSky, installHaze } from './atmosphere.js';

export { SUN, sunDirection };

installHaze(sunDirection()); // before any material compiles

const rgb = (a) => new THREE.Color().setRGB(...a); // linear
const LOOK = {
  // haze: density per metre near the ground; glow: gold toward the sun (see atmosphere.js)
  day: {
    fog: rgb(SKY.hazeDay), haze: 0.00036, glow: 1,
    hemiSky: new THREE.Color(0xbfd3e6), hemiGround: new THREE.Color(0xe0bd8c), hemi: 0.12,
    sun: new THREE.Color(0xffdfb0), sunIntensity: 4.6, env: 0.92, exposure: 1.0,
  },
  night: {
    // Moonlight from above, warm bounce of the street lamps from below.
    fog: rgb(SKY.hazeNight), haze: 0.0003, glow: 0,
    hemiSky: new THREE.Color(0x3d5284), hemiGround: new THREE.Color(0xa06a3a), hemi: 0.85,
    sun: new THREE.Color(0xa8bcff), sunIntensity: 0.34, env: 0.04, exposure: 1.25,
  },
};

export function createLighting({ renderer, scene, camera, quality }) {
  const dir = sunDirection();
  const { mesh: sky, uniforms: skyUniforms } = createSky(dir);
  scene.add(sky);
  scene.environment = createEnvironment(renderer, dir);

  const hemi = new THREE.HemisphereLight(LOOK.day.hemiSky, LOOK.day.hemiGround, LOOK.day.hemi);
  scene.add(hemi);

  const csm = new CSM({
    camera,
    parent: scene,
    cascades: quality.cascades,
    maxFar: quality.shadowFar,
    mode: 'practical',
    shadowMapSize: quality.shadowMap,
    lightDirection: dir.clone().negate(),
    lightIntensity: LOOK.day.sunIntensity,
    lightNear: 1,
    lightFar: 3000,
    lightMargin: 250,
    shadowBias: -0.00015,
  });
  csm.fade = true;
  for (const light of csm.lights) {
    light.color.copy(LOOK.day.sun);
    light.shadow.normalBias = 0.35;
  }

  csm.updateFrustums();

  scene.fog = new THREE.Fog(LOOK.day.fog.clone(), LOOK.day.haze, LOOK.day.glow);

  // Shadow refresh: the two near cascades every frame; the far ones in turn, or at once when the
  // view has moved enough for a stale cascade to show.
  const lastView = csm.lights.map(() => ({ p: new THREE.Vector3(Infinity, 0, 0), q: new THREE.Quaternion(), frame: -1e9 }));
  let frame = 0;
  const refreshShadows = () => {
    frame++;
    csm.lights.forEach((light, i) => {
      if (i < 2) return;
      const v = lastView[i], every = i === 2 ? 3 : 6;
      const turned = 1 - Math.abs(v.q.dot(camera.quaternion)) > 4e-4; // about 3 degrees
      const moved = v.p.distanceToSquared(camera.position) > (i === 2 ? 4 : 64);
      const due = turned || moved || frame - v.frame >= every;
      light.shadow.autoUpdate = false;
      light.shadow.needsUpdate = due;
      if (due) { v.p.copy(camera.position); v.q.copy(camera.quaternion); v.frame = frame; }
    });
  };

  const patched = new WeakSet();
  return {
    csm,
    hemi,
    sky,
    sunDirection: dir,

    /**
     * Enables cascaded shadows on a material. CSM installs its own onBeforeCompile, so any
     * existing hook (our procedural shaders) is kept and run first.
     */
    setupMaterial(material) {
      if (patched.has(material) || !(material.isMeshStandardMaterial || material.isMeshPhongMaterial || material.isMeshLambertMaterial)) return;
      patched.add(material);
      const own = material.onBeforeCompile;
      csm.setupMaterial(material);
      const csmHook = material.onBeforeCompile;
      material.onBeforeCompile = function (shader, r) {
        own.call(this, shader, r);
        csmHook.call(this, shader, r);
      };
    },

    /**
     * Small props (an InstancedMesh) cast shadows only in the `cascades` nearest cascades,
     * where their shadows are big enough to see. In the others the instance count is set to
     * 0 for that one shadow draw. (Layers can't do this: three.js tests shadow casters
     * against the main camera's layers, not the cascade's.)
     */
    nearShadowsOnly(mesh, cascades = 2) {
      const near = new Set(csm.lights.slice(0, cascades).map((l) => l.shadow.camera));
      let saved = -1;
      mesh.onBeforeShadow = (r, obj, cam, shadowCamera) => {
        if (!near.has(shadowCamera)) {
          saved = obj.count;
          obj.count = 0;
        }
      };
      mesh.onAfterShadow = (r, obj) => {
        if (saved >= 0) {
          obj.count = saved;
          saved = -1;
        }
      };
    },

    releaseMaterial(material) {
      csm.shaders.delete(material);
    },

    /** 0 = day, 1 = night. */
    setNight(t) {
      const a = LOOK.day, b = LOOK.night;
      skyUniforms.uNight.value = t;
      scene.fog.color.lerpColors(a.fog, b.fog, t);
      scene.fog.near = THREE.MathUtils.lerp(a.haze, b.haze, t);
      scene.fog.far = THREE.MathUtils.lerp(a.glow, b.glow, t);
      hemi.color.lerpColors(a.hemiSky, b.hemiSky, t);
      hemi.groundColor.lerpColors(a.hemiGround, b.hemiGround, t);
      hemi.intensity = THREE.MathUtils.lerp(a.hemi, b.hemi, t);
      for (const light of csm.lights) {
        light.color.lerpColors(a.sun, b.sun, t);
        light.intensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, t);
      }
      scene.environmentIntensity = THREE.MathUtils.lerp(a.env, b.env, t);
      renderer.toneMappingExposure = THREE.MathUtils.lerp(a.exposure, b.exposure, t);
    },

    /** Call once per frame after the camera moved. */
    update() {
      skyUniforms.uSkyTime.value = performance.now() / 1000;
      csm.update();
      refreshShadows();
    },

    onResize() {
      csm.updateFrustums();
    },
  };
}
