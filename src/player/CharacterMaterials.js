// Surface response for the main character. The model only has base colour, so everything looked
// like matt plastic. Detail is computed in the shader from the position in the bind pose, which
// has no texture seams, stays sharp at any distance and adds nothing to the download:
//
//   coat     matt wool: a soft edge sheen, small creases, blacks lifted off zero
//   boots    worn leather
//   skin     warm light wrap (a cheap stand-in for light passing through skin), fine pores
//   beard    strands
//   hat      real fur: layered shells over the shtreimel, so the outline breaks up into hair
//   tallit   woven wool with rib and soft folds pressed in
//
// All hooks are ordinary onBeforeCompile functions; the lighting module chains its own after them.

import * as THREE from 'three';

const ANISOTROPY = 8;

const NOISE = /* glsl */ `
  float cHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float cNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(cHash(i), cHash(i + vec3(1,0,0)), f.x), mix(cHash(i + vec3(0,1,0)), cHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(cHash(i + vec3(0,0,1)), cHash(i + vec3(1,0,1)), f.x), mix(cHash(i + vec3(0,1,1)), cHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  // 1 while a detail of this size (metres) is larger than a pixel, 0 once it would only shimmer.
  float cKeep(float size, float pixel) { return 1.0 - smoothstep(0.1, 0.3, pixel / size); }
  // Bends the normal by a height field given in metres (Mikkelsen).
  vec3 cBump(vec3 N, vec3 viewPos, float h, float face) {
    vec3 sx = dFdx(viewPos), sy = dFdy(viewPos), r1 = cross(sy, N), r2 = cross(N, sx);
    float det = dot(sx, r1) * face;
    vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
    return normalize(abs(det) * N - g);
  }`;

/** Regions of the body in the bind pose (metres): used by the shader and to cut out the hat. */
const HAT = { y: 1.533, slope: 0.4375 };
export const isHat = (x, y, z) => y > HAT.y + HAT.slope * z || (y > 1.478 && (Math.abs(x) > 0.122 || z < -0.095));

function bodyMaterial(old, bind) {
  const m = new THREE.MeshPhysicalMaterial({
    name: old.name, map: old.map, roughness: 0.85, metalness: 0, side: old.side,
    sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color(1, 1, 1), specularIntensity: 0.6,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uBind = { value: bind };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uBind; varying vec3 vBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = (uBind * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vBind;\n${NOISE}\nfloat cSkin, cHair, cHat, cCoat, cBoot, cPix, cStrand;`)
      .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
        {
          vec3 p = vBind, c = diffuseColor.rgb;
          float lum = dot(c, vec3(0.3, 0.59, 0.11)), warm = c.r / max(c.b, 1e-3);
          cPix = max(length(dFdx(p)), length(dFdy(p)));
          bool hat = p.y > ${HAT.y} + ${HAT.slope} * p.z || (p.y > 1.478 && (abs(p.x) > 0.122 || p.z < -0.095));
          cHat = hat ? 1.0 : 0.0;
          float head = (1.0 - cHat) * smoothstep(1.31, 1.34, p.y);
          // White scraps painted on the upper sleeves (the old tallit's edge): back to coat black.
          float sleeve = smoothstep(0.17, 0.2, abs(p.x)) * (1.0 - smoothstep(0.35, 0.38, abs(p.x))) * smoothstep(0.98, 1.02, p.y) * (1.0 - head);
          c *= mix(1.0, min(1.0, 0.02 / max(lum, 1e-3)), sleeve); lum = min(lum, mix(1.0, 0.02, sleeve));
          float hands = smoothstep(0.40, 0.43, abs(p.x)) * smoothstep(0.68, 0.7, p.y);
          float face = head * smoothstep(0.1, 0.115, p.z) * (1.0 - smoothstep(0.075, 0.095, abs(p.x))) * smoothstep(1.45, 1.475, p.y);
          cSkin = clamp(face * smoothstep(1.5, 2.1, warm) + hands * smoothstep(0.12, 0.25, lum), 0.0, 1.0);
          cHair = head * (1.0 - cSkin) * smoothstep(0.02, 0.09, lum) * smoothstep(1.05, 1.3, warm);
          cBoot = 1.0 - smoothstep(0.2, 0.23, p.y);
          cCoat = (1.0 - cHat) * (1.0 - cSkin) * (1.0 - cHair) * (1.0 - cBoot) * (1.0 - smoothstep(0.05, 0.16, lum));
          // Coat: real black wool reflects about 3 %; the texture is painted at zero.
          c += cCoat * vec3(0.0125, 0.012, 0.0125) * (0.75 + 0.5 * cNoise(p * 38.0));
          c += cBoot * vec3(0.012, 0.008, 0.005);
          // Hair: strands run down, with grey ones among them.
          cStrand = cNoise(vec3(p.x * 420.0 + 6.0 * cNoise(p * 30.0), p.y * 22.0, p.z * 420.0));
          float coarse = cNoise(vec3(p.x * 130.0 + 5.0 * cNoise(p * 18.0), p.y * 11.0, p.z * 130.0));
          cStrand = mix(coarse, mix(coarse, cStrand, 0.55), 1.0 - smoothstep(0.0008, 0.0022, cPix));
          c = mix(c, c * (0.62 + 0.8 * cStrand) + 0.02 * smoothstep(0.7, 0.95, cStrand), cHair);
          c = mix(c, mix(c, vec3(0.045, 0.026, 0.016), 0.75), cHat);
          c = mix(c, c * vec3(1.06, 0.99, 0.95), cSkin);
          diffuseColor.rgb = c;
        }`)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.5 + 0.12 * cNoise(vBind * 90.0), cSkin);
        roughnessFactor = mix(roughnessFactor, 0.55, cHair);
        roughnessFactor = mix(roughnessFactor, 0.42 + 0.3 * cNoise(vBind * 55.0), cBoot);
        roughnessFactor = mix(roughnessFactor, 1.0, cHat);`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          vec3 p = vBind;
          float h = 0.0;
          // Creases across the body (cloth folds run round the limbs), then nap, then weave.
          h += cCoat * 0.0045 * cNoise(vec3(p.x * 9.0, p.y * 26.0 + 3.0 * cNoise(p * 7.0), p.z * 9.0)) * cKeep(0.03, cPix);
          h += cCoat * 0.0011 * cNoise(p * 95.0) * cKeep(0.009, cPix);
          h += cCoat * 0.00022 * sin(p.y * 2400.0 + (p.x + p.z) * 2400.0) * cKeep(0.0024, cPix);
          h += cHair * 0.0022 * cStrand;
          h += cSkin * (0.00035 * cNoise(p * 520.0) * cKeep(0.0018, cPix) + 0.0006 * cNoise(p * 140.0));
          h += cBoot * (0.0016 * cNoise(p * vec3(60.0, 110.0, 60.0)) + 0.0004 * cNoise(p * 320.0) * cKeep(0.003, cPix));
          normal = cBump(normal, -vViewPosition, h, faceDirection);
        }`)
      .replace('#include <lights_physical_fragment>', /* glsl */ `#include <lights_physical_fragment>
        material.sheenColor = cCoat * vec3(0.075, 0.075, 0.085) + cHair * vec3(0.16, 0.14, 0.12) + cSkin * vec3(0.10, 0.035, 0.02) + cHat * vec3(0.08, 0.055, 0.04);
        material.sheenRoughness = clamp(mix(0.42, 0.6, cSkin), 0.07, 1.0);
        cSkinNow = cSkin;`)
      // Skin: light creeps past the edge of the lit side, red first.
      .replace('#include <lights_physical_pars_fragment>', /* glsl */ `#include <lights_physical_pars_fragment>
        float cSkinNow = 0.0;
        void RE_Direct_Character(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
          RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          float nl = dot(geometryNormal, directLight.direction);
          vec3 wrap = max(vec3(0.0), (vec3(nl) + vec3(0.42, 0.16, 0.1)) / vec3(1.42, 1.16, 1.1)) - max(0.0, nl);
          reflectedLight.directDiffuse += cSkinNow * max(wrap, 0.0) * directLight.color * BRDF_Lambert(material.diffuseColor);
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Character`);
  };
  m.customProgramCacheKey = () => 'character-body';
  return m;
}

function woolMaterial(old, { depthBias = 0, side = THREE.FrontSide } = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    name: old.name, map: old.map, roughness: 0.92, metalness: 0, side, specularIntensity: 0.35,
    sheen: 1, sheenRoughness: 0.55, sheenColor: new THREE.Color(0.14, 0.13, 0.115),
  });
  m.onBeforeCompile = (shader) => {
    // Drawn as if slightly nearer: a coat fold that comes within this distance can't poke through.
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 near = projectionMatrix * vec4(mvPosition.xy, min(mvPosition.z + ${depthBias.toFixed(4)}, -0.02), 1.0); gl_Position.z = near.z / near.w * gl_Position.w; }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}\nfloat cPix; vec2 cM;`)
      .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
        {
          cM = vMapUv * vec2(1.9, 0.95); // metres along the cloth
          cPix = max(length(dFdx(cM)), length(dFdy(cM)));
          vec3 q = vec3(cM, 0.0);
          // Slubs in the yarn and a slightly uneven, lived-in white.
          float yarn = cNoise(q * vec3(28.0, 900.0, 1.0)) * cNoise(q * vec3(900.0, 28.0, 1.0));
          diffuseColor.rgb *= mix(1.0, 0.8 + 0.7 * yarn, 0.5 * cKeep(0.0014, cPix));
          diffuseColor.rgb *= 0.9 + 0.13 * cNoise(q * 5.0) - 0.05 * cNoise(q * 21.0);
          diffuseColor.rgb = pow(diffuseColor.rgb, vec3(1.0, 1.015, 1.05));
        }`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          float h = 0.0003 * (sin(cM.x * 2600.0) * sin(cM.y * 2600.0)) * cKeep(0.0024, cPix); // weave
          h += 0.0002 * sin(cM.x * 700.0) * cKeep(0.009, cPix); // rib
          h += 0.006 * cNoise(vec3(cM * vec2(16.0, 5.0), 3.0)) + 0.0028 * cNoise(vec3(cM * vec2(34.0, 24.0), 9.0)); // soft creases
          vec2 f = abs(fract(cM / vec2(0.38, 0.32) + 0.5) - 0.5) * vec2(0.38, 0.32); // folds pressed in from being folded away
          h -= 0.0016 * (exp(-f.x * f.x * 9000.0) + exp(-f.y * f.y * 9000.0));
          normal = cBump(normal, -vViewPosition, h, faceDirection);
        }`);
  };
  m.customProgramCacheKey = () => `character-wool-${depthBias}`;
  return m;
}

const SHELLS = 20, FUR = 0.02; // layers, hair length (m)

/** The shtreimel's fur: copies of the hat's surface pushed outward, each keeping only its hairs. */
function furHat(body, head, bind) {
  const g = body.geometry, pos = g.getAttribute('position'), nor = g.getAttribute('normal'), uv = g.getAttribute('uv'), idx = g.index.array;
  const inverse = body.skeleton.boneInverses[body.skeleton.bones.indexOf(head)];
  const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(inverse), map = new Map(), P = [], N = [], U = [], I = [];
  const hat = new Uint8Array(pos.count);
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(bind); hat[i] = isHat(v.x, v.y, v.z) ? 1 : 0; }
  // Smooth normals across texture seams, or the shells would split there.
  const key = (i) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`, sum = new Map();
  for (let i = 0; i < pos.count; i++) if (hat[i]) { const k = key(i), s = sum.get(k) ?? sum.set(k, new THREE.Vector3()).get(k); s.x += nor.getX(i); s.y += nor.getY(i); s.z += nor.getZ(i); }
  const vert = (i) => {
    if (!map.has(i)) {
      map.set(i, P.length / 3);
      v.fromBufferAttribute(pos, i).applyMatrix4(inverse); P.push(v.x, v.y, v.z);
      v.copy(sum.get(key(i))).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z);
      U.push(uv.getX(i), uv.getY(i));
    }
    return map.get(i);
  };
  for (let t = 0; t < idx.length; t += 3) if (hat[idx[t]] && hat[idx[t + 1]] && hat[idx[t + 2]]) I.push(vert(idx[t]), vert(idx[t + 1]), vert(idx[t + 2]));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  geo.setIndex(I);
  geo.setAttribute('aShell', new THREE.InstancedBufferAttribute(Float32Array.from({ length: SHELLS }, (_, i) => (i + 1) / SHELLS), 1));

  const m = new THREE.MeshPhysicalMaterial({
    name: 'Fur_mat', map: body.material.map, roughness: 0.62, specularIntensity: 0.4, alphaTest: 0.02, alphaToCoverage: true,
    sheen: 1, sheenRoughness: 0.35, sheenColor: new THREE.Color(0.13, 0.095, 0.07),
  });
  m.userData.sway = { value: new THREE.Vector3() };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uSway = m.userData.sway;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aShell; uniform vec3 uSway; varying float vShell; varying vec3 vRoot;')
      .replace('#include <begin_vertex>', /* glsl */ `
        vShell = aShell; vRoot = position;
        // Brushed around the hat and slightly down, bending more toward the tips.
        vec3 comb = normalize(cross(vec3(0.0, 1.0, 0.25), normal) + vec3(1e-4)) * 0.55 - vec3(0.0, 0.5, 0.0) + uSway;
        vec3 transformed = position + (normal * (aShell - 0.18 * aShell * aShell) + comb * aShell * aShell * 0.75) * ${FUR};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vShell; varying vec3 vRoot;\n${NOISE}`)
      .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
        {
          float pix = max(length(dFdx(vRoot)), length(dFdy(vRoot)));
          float tuft = cNoise(vRoot * 105.0), hair = cNoise(vRoot * 330.0), fine = cNoise(vRoot * 760.0);
          float k = 1.0 - smoothstep(0.0012, 0.0045, pix), kf = 1.0 - smoothstep(0.0005, 0.0013, pix);
          float field = mix(tuft, tuft * 0.42 + mix(hair, 0.5 * (hair + fine), kf) * 0.58, k);
          float cut = mix(0.18, 0.74, pow(vShell, 0.8));
          float w = fwidth(field) * 0.7 + 0.035;
          diffuseColor.a = smoothstep(cut - w, cut + w, field);
          // Sable: near-black brown at the root, chestnut toward the tips, a few pale guard hairs.
          vec3 brown = mix(vec3(0.012, 0.007, 0.004), vec3(0.070, 0.040, 0.023), pow(vShell, 1.3));
          brown = mix(brown, vec3(0.17, 0.11, 0.068), smoothstep(0.62, 0.86, hair) * vShell * 0.7);
          brown *= 0.7 + 0.6 * cNoise(vRoot * 14.0);
          diffuseColor.rgb = mix(brown, diffuseColor.rgb * (0.4 + vShell), 0.22);
        }`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        normal = normalize(normal + 0.55 * (vec3(cNoise(vRoot * 150.0), cNoise(vRoot * 150.0 + 40.0), cNoise(vRoot * 150.0 + 80.0)) - 0.5));`);
  };
  m.customProgramCacheKey = () => 'character-fur';
  const mesh = new THREE.InstancedMesh(geo, m, SHELLS);
  const id = new THREE.Matrix4();
  for (let i = 0; i < SHELLS; i++) mesh.setMatrixAt(i, id);
  mesh.name = 'ShtreimelFur';
  mesh.castShadow = false; // the hat below already casts it
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  // Passes that replace the material (ambient occlusion) can't see single hairs: leave them the plain hat.
  mesh.onBeforeRender = (r, s, c, gg, material) => { mesh.count = material === m ? SHELLS : 0; };
  mesh.onAfterRender = () => { mesh.count = SHELLS; };
  head.add(mesh);
  return mesh;
}

/** Swaps the model's plain materials for the ones above and grows the fur. */
export function dressCharacter(model, rig, cloth) {
  const body = model.getObjectByName('Body');
  const hips = body.skeleton.bones.indexOf(rig.root);
  const bind = new THREE.Matrix4().multiplyMatrices(rig.bones.Hips.m, body.skeleton.boneInverses[hips]);
  const crisp = (t) => { if (t) { t.anisotropy = ANISOTROPY; t.needsUpdate = true; } };
  const old = body.material;
  crisp(old.map);
  body.material = bodyMaterial(old, bind);
  const fur = furHat(body, rig.bones.Head.o, bind);
  old.dispose();
  if (cloth) {
    const wool = cloth.mesh.material;
    crisp(wool.map);
    cloth.mesh.material = woolMaterial(wool, { depthBias: 0.03 });
    cloth.skinned.material = woolMaterial(wool, { side: THREE.DoubleSide });
    wool.dispose();
  }
  return { fur };
}
