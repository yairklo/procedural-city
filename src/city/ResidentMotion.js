// Draws the people near the camera: instanced, posed in the vertex shader from the joint angles
// of Gait.js, dressed per instance. One material (and one depth material) for the whole cast.
//
// Two versions of each member of the cast: the full model for the nearest few dozen, a light one
// with the same outline further out. Beyond that PedestrianSystem draws its small mannequins.

import * as THREE from 'three';
import { CAST_NAMES, JOINT, SKELETON, ZONE, isChild, residentGeometry } from './CrowdKit.js';
import { dress } from './Wardrobe.js';
import { pose } from './Gait.js';

export const CROWD_LOD = Object.freeze({
  near: 12, // m: full model up to here ...
  nearMax: 18, // ... for at most this many people
  far: 34, // m: light model up to here
  vendorFar: 44,
  blend: 1.5, // m of slack before anyone changes model again
  fadeFrom: 1.25, // m from the camera: people dissolve ...
  fadeTo: 0.75, // ... and are gone here
});

const CAPACITY = [32, 96];
const POSE = ['aPoseA', 'aPoseB', 'aPoseC', 'aPoseD'];
const LOOK = ['aTop', 'aLow', 'aTrim'];

const vec = (k) => ['hip', 'knee', 'ankle', 'shoulder', 'elbow', 'neck', 'shoulderX', 'waist'].map((n) => k[n].toFixed(4));
const [A, C] = [vec(SKELETON.adult), vec(SKELETON.child)];

const POSE_GLSL = /* glsl */ `
#define aJoint floor((aMat.w + 0.5) / ${JOINT}.0)
attribute vec4 aBend, aMat, aPoseA, aPoseB, aPoseC, aPoseD, aTop, aLow, aTrim;
varying float vGone;
bool rBit(float mask, float bit) { return mod(floor(mask / exp2(bit)), 2.0) > 0.5; }
void rX(inout vec3 p, inout vec3 n, float y, float z, float a) {
  float c = cos(a), s = sin(a);
  p.yz -= vec2(y, z);
  p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z) + vec2(y, z);
  n.yz = vec2(c * n.y - s * n.z, s * n.y + c * n.z);
}
void rY(inout vec3 p, inout vec3 n, float x, float a) {
  float c = cos(a), s = sin(a);
  p.x -= x;
  p.xz = vec2(c * p.x + s * p.z, c * p.z - s * p.x);
  p.x += x;
  n.xz = vec2(c * n.x + s * n.z, c * n.z - s * n.x);
}
void rZ(inout vec3 p, inout vec3 n, vec2 o, float a) {
  float c = cos(a), s = sin(a);
  p.xy -= o;
  p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + o;
  n.xy = vec2(c * n.x - s * n.y, s * n.x + c * n.y);
}
void rLeg(inout vec3 p, inout vec3 n, vec3 k, vec3 a, vec3 w) {
  rX(p, n, k.z, 0.0, a.z * w.z);
  rX(p, n, k.y, 0.0, a.y * w.y);
  rX(p, n, k.x, 0.0, a.x * w.x);
}
void poseResident(inout vec3 p, inout vec3 n) {
  // Parts this person does not wear collapse to a point.
  float option = aMat.w - aJoint * ${JOINT}.0;
  if (option > 0.5) {
    bool off = option > 10.5;
    if (rBit(aTrim.w, (off ? option - 10.0 : option) - 1.0) == off) { p = vec3(0.0, 0.5, 0.0); return; }
  }
  if (aBend.w > 0.5) return; // stands on the ground
  bool kid = rBit(aTrim.w, 8.0);
  vec3 K = kid ? vec3(${C.slice(0, 3)}) : vec3(${A.slice(0, 3)}); // hip, knee, ankle
  vec4 U = kid ? vec4(${C.slice(3, 7)}) : vec4(${A.slice(3, 7)}); // shoulder, elbow, neck, shoulder x
  vec3 legA = aPoseA.xyz, legB = vec3(aPoseA.w, aPoseB.xy);
  float y0 = p.y, twist = aPoseC.z;
  if (aJoint > 1.5 && aJoint < 5.5) {
    rLeg(p, n, K, aJoint < 3.5 ? legA : legB, aBend.xyz);
  } else {
    if (aJoint > 5.5) {
      bool a = aJoint < 7.5;
      float side = a ? -1.0 : 1.0, sh = a ? aPoseB.z : aPoseC.x, el = a ? aPoseB.w : aPoseC.y;
      float fold = smoothstep(0.35, 1.6, -el);
      rY(p, n, side * U.w * 1.2, -side * 0.75 * fold * aBend.y); // forearms close in front of the body
      rX(p, n, U.y, 0.0, el * aBend.y);
      rX(p, n, U.x, 0.0, sh);
      rZ(p, n, vec2(side * U.w, U.x), side * (0.035 + 0.05 * fold));
    } else if (aJoint > 0.5) {
      rX(p, n, U.z, 0.0, aPoseD.w);
      rY(p, n, 0.0, aPoseD.z);
    } else if (aBend.x > 0.001) {
      // Skirts and coat tails: carried by both legs, pushed out by whichever is ahead or behind.
      vec3 pa = p, pb = p, na = n, nb = n;
      vec3 w = vec3(0.72, aBend.y * 0.72, 0.0); // cloth lags behind the leg inside it
      rLeg(pa, na, K, legA, w);
      rLeg(pb, nb, K, legB, w);
      float s = smoothstep(-0.11, 0.11, p.x), front = smoothstep(-0.06, 0.06, p.z);
      vec3 q = mix(pa, pb, s);
      q.z = mix(q.z, mix(min(pa.z, pb.z), max(pa.z, pb.z), front), 0.45);
      q.x += sign(p.x) * 0.012 * aBend.x;
      p = mix(p, q, aBend.x);
      n = normalize(mix(n, mix(na, nb, s), aBend.x * 0.6));
    }
    float up = aJoint > 0.5 ? 1.0 : smoothstep(K.x, U.y + 0.12, y0);
    rY(p, n, 0.0, mix(0.65 * twist * smoothstep(K.x - 0.35, K.x, y0), -twist, up));
    rX(p, n, K.x, 0.0, aPoseD.x * smoothstep(K.x - 0.02, K.x + 0.16, y0));
  }
  p.x += aPoseD.y * clamp(p.y / K.x, 0.0, 1.0);
  p.y += aPoseC.w;
}
`;

const VERTEX_COLOR = /* glsl */ `
  {
    float z = aMat.x, m = aTrim.w;
    vec3 c = vec3(0.5);
    float kind = 1.0; // 1 cloth, 2 skin, 3 hair, 4 smooth
    float rough = 0.86;
    vec3 skin = mix(mix(vec3(0.68, 0.44, 0.33), vec3(0.50, 0.29, 0.185), smoothstep(0.0, 0.6, aTop.w)), vec3(0.155, 0.076, 0.044), smoothstep(0.72, 1.0, aTop.w));
    vec3 hair = aLow.w > 0.9 ? vec3(0.46, 0.44, 0.41) : aLow.w > 0.8 ? vec3(0.17, 0.16, 0.15)
      : mix(vec3(0.018, 0.013, 0.011), aLow.w > 0.66 ? vec3(0.27, 0.15, 0.06) : vec3(0.075, 0.037, 0.019), smoothstep(0.1, 0.75, aLow.w));
    if (z < 1.5) { c = mix(skin, skin * vec3(1.13, 0.68, 0.62), 0.75 * aMat.z / 255.0); kind = 2.0; rough = 0.56; }
    else if (z < 2.5) { c = hair; kind = 3.0; rough = 0.5; }
    else if (z < 3.5) c = aTop.rgb;
    else if (z < 4.5) c = aLow.rgb;
    else if (z < 5.5) c = aTrim.rgb;
    else if (z < 6.5) c = vec3(0.76, 0.735, 0.675);
    else if (z < 7.5) { c = vec3(0.028, 0.022, 0.019); kind = 4.0; rough = 0.42; }
    else if (z < 8.5) { c = vec3(0.70, 0.67, 0.63); kind = 4.0; rough = 0.25; }
    else if (z < 9.5) { c = aTop.w < 0.25 && aLow.w > 0.55 ? vec3(0.07, 0.115, 0.125) : vec3(0.035, 0.018, 0.010); kind = 4.0; rough = 0.12; }
    else if (z < 10.5) { c = vec3(1.0); kind = 5.0; }
    else if (z < 11.5) { c = skin * mix(vec3(0.86, 0.52, 0.48), vec3(0.95, 0.40, 0.40), aMat.z / 255.0); kind = 2.0; rough = 0.42; }
    else if (z < 12.5) c = vec3(0.017, 0.016, 0.018);
    else if (z < 13.5) { c = vec3(0.36, 0.35, 0.33); kind = 4.0; rough = 0.3; }
    else if (z < 14.5) { c = vec3(0.19, 0.098, 0.050); kind = 4.0; rough = 0.6; }
    else if (z < 15.5) { c = vec3(0.5); kind = 4.0; }
    else if (z < 16.5) { c = hair * 0.6; kind = 3.0; rough = 0.8; }
    else { c = vec3(0.012); kind = 4.0; rough = 0.08; }
    vTint = c;
    vStuff = vec4(kind, rough, aMat.y / 255.0, aPoseD.x * 0.0 + fract(aTop.w * 7.3 + aLow.w * 5.1) * 9.0);
    float pattern = 0.0;
    if (z > 2.5 && z < 3.5) pattern = rBit(m, 9.0) ? 1.0 : rBit(m, 10.0) ? 2.0 : rBit(m, 11.0) ? 3.0 : 0.0;
    if (z > 5.5 && z < 6.5 && aJoint > 0.5 && aJoint < 1.5 && rBit(m, 12.0)) pattern = 4.0;
    vPattern = pattern;
    vBind = position;
  }`;

const FRAGMENT = /* glsl */ `
  {
    vec3 V = normalize(vViewPosition);
    float dist = length(vViewPosition), close = 1.0 - smoothstep(5.0, 13.0, dist);
    vec3 tint = vTint;
    vec3 q = vBind;
    if (vStuff.x < 1.5) {
      if (close > 0.01) {
        // Creases: a slow, slanted height field; its screen-space slope tilts the normal.
        float t = vStuff.w;
        float h = sin(q.y * 27.0 + 3.1 * sin(q.x * 13.0 + t) + 2.2 * sin(q.z * 15.0 - t)) * 0.0022
                + sin(q.y * 61.0 - 4.0 * sin(q.x * 21.0 - t * 2.0) + 3.0 * q.z * 20.0) * 0.0007;
        if (vPattern > 2.5 && vPattern < 3.5) h += 0.0007 * sin(atan(q.x, q.z) * 90.0) * (0.6 + 0.4 * sin(q.y * 900.0));
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1);
        vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
        normal = normalize(abs(det) * normal - close * grad);
        // Weave.
        float weave = sin(q.x * 1500.0) * sin(q.y * 1500.0) * (1.0 - smoothstep(0.6, 1.6, dist));
        tint *= 1.0 + 0.05 * weave;
      }
      float fine = 1.0 - smoothstep(6.0, 16.0, dist);
      if (vPattern > 0.5 && vPattern < 1.5) {
        vec2 g = abs(fract(vec2(atan(q.x, q.z + 0.001) * 5.0, q.y * 26.0)) - 0.5);
        vec2 l = smoothstep(0.30, 0.36, g);
        tint *= mix(0.86, 1.0 - 0.26 * (l.x + l.y) * 0.8, fine);
      } else if (vPattern > 1.5 && vPattern < 2.5) {
        tint *= mix(0.84, 1.0 - 0.42 * smoothstep(0.24, 0.30, abs(fract(q.y * 19.0) - 0.5)), fine);
      } else if (vPattern > 3.5) {
        vec2 g = abs(fract(vec2(q.x * 52.0 + q.y * 30.0, q.y * 52.0 - q.x * 30.0)) - 0.5);
        tint *= mix(0.62, 1.0 - 0.85 * smoothstep(0.31, 0.36, max(g.x, g.y)), fine);
      }
      // A soft nap catches light at grazing angles; it also keeps black cloth from going dead.
      float graze = pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 2.5);
      tint += (tint * 0.55 + 0.020) * graze;
      tint = max(tint, vec3(0.0125, 0.0120, 0.0135));
      tint *= 0.955 + 0.09 * sin(q.x * 9.0 + vStuff.w) * sin(q.y * 7.0 + q.z * 8.0); // sun-faded, never one flat colour
    } else if (vStuff.x < 2.5) {
      // Skin: light bleeds warmly around the form.
      float graze = pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 2.2);
      tint *= mix(vec3(1.0), vec3(1.22, 0.86, 0.76), graze * 0.8);
    } else if (vStuff.x < 3.5) {
      float a = atan(q.x, q.z);
      float lock = sin(a * 46.0 + 2.5 * sin(q.y * 34.0 + vStuff.w)) * 0.5 + 0.5 * sin(a * 19.0 + q.y * 25.0);
      tint *= 1.0 + 0.30 * lock * (1.0 - smoothstep(4.0, 12.0, dist));
      tint += vec3(0.010, 0.008, 0.006);
    }
    float ao = vStuff.z;
    diffuseColor.rgb = tint * mix(ao, 1.0, 0.12);
    roughnessFactor = vStuff.y;
    if (vStuff.x > 4.5) totalEmissiveRadiance += vec3(0.55);
  }`;

function materials() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.customProgramCacheKey = () => 'residents-3';
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${POSE_GLSL}\nvarying vec3 vTint, vBind;\nvarying vec4 vStuff;\nvarying float vPattern;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, bodyPoint = position;\n  poseResident(bodyPoint, objectNormal);')
      .replace('#include <begin_vertex>', `vec3 transformed = bodyPoint;
${VERTEX_COLOR}
  vGone = smoothstep(${CROWD_LOD.fadeTo.toFixed(2)}, ${CROWD_LOD.fadeFrom.toFixed(2)}, distance((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz, cameraPosition.xz));
  if (abs((modelMatrix * instanceMatrix * vec4(0.0, 1.0, 0.0, 1.0)).y - cameraPosition.y) > 1.9) vGone = 1.0;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTint, vBind;\nvarying vec4 vStuff;\nvarying float vPattern, vGone;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  // Someone about to walk through the lens dissolves instead.
  if (vGone < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= vGone) discard;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FRAGMENT}`);
  };
  depth.customProgramCacheKey = () => 'residents-depth-3';
  depth.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${POSE_GLSL}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = position, bodyNormal = normal;\n  poseResident(transformed, bodyNormal);\n  vGone = 1.0;');
  };
  return { mat, depth };
}

const linear = new THREE.Color();
const rgb = (hex) => { linear.setHex(hex); return [linear.r, linear.g, linear.b]; };

/** Everything about a person that does not change from frame to frame, kept on the person. */
function prepare(a, about) {
  if (a.outfit) return a.outfit;
  const d = a.cast ? a : dress(a, about);
  a.child = isChild(d.cast);
  a.carry = d.carry ?? null;
  a.step = (a.stride ?? 1) * ({ modest: 0.86, hijabi: 0.82, girl: 0.92, elder: 0.86 }[d.cast] ?? 1);
  a.stoop ??= d.cast === 'elder' ? 0.1 : 0;
  // Children are modelled at 1.22 m, which is where the simulation's 0.7 puts them.
  a.size = a.child ? a.scale / 0.7 : a.scale;
  return (a.outfit = { cast: CAST_NAMES.indexOf(d.cast), top: [...rgb(d.color), a.skin ?? 0.4], low: [...rgb(d.lower), d.hair ?? a.hair ?? 0.4], trim: [...rgb(d.accent ?? 0x8a7a5a), d.mask ?? 0] });
}

export class ResidentCrowd {
  constructor(vendors = []) {
    this.vendors = vendors;
    this.group = new THREE.Group();
    this.group.name = 'Neighbourhood residents';
    const { mat, depth } = materials();
    this.material = mat;
    this.depth = depth;
    /** parts[cast + detail * CAST_NAMES.length] */
    this.parts = [0, 1].flatMap((detail) => CAST_NAMES.map((name) => {
      const g = residentGeometry(name, detail), max = CAPACITY[detail];
      for (const key of [...POSE, ...LOOK]) g.setAttribute(key, new THREE.InstancedBufferAttribute(new Float32Array(4 * max), 4).setUsage(THREE.DynamicDrawUsage));
      const mesh = new THREE.InstancedMesh(g, mat, max);
      mesh.name = `Resident(${name}${detail ? ', light' : ''})`;
      mesh.count = 0;
      mesh.frustumCulled = false; // the crowd is culled person by person in add()
      mesh.customDepthMaterial = depth;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.userData.shadowCascades = detail ? 2 : 1;
      this.group.add(mesh);
      return mesh;
    }));
    this.matrix = new THREE.Matrix4();
    this._pose = new Float32Array(16);
  }

  begin(camera, time) {
    this.dt = this.time === undefined ? 0 : Math.min(0.1, Math.max(0, time - this.time));
    this.time = time;
    this.camera = camera.position;
    this.close = 0;
    this.frame = (this.frame ?? 0) + 1;
    for (const m of this.parts) m.count = 0;
    for (const cell of this.cells?.values() ?? []) {
      if (cell.level === 'near') for (const a of cell.data?.visitors ?? []) this.add(a);
    }
    for (const a of this.vendors) this.add(a, true);
  }

  add(a, vendor = false) {
    // Where the person is drawn: the simulated spot plus what keeps them clear of others.
    const x = a.x + (a.ox ?? 0), z = a.z + (a.oz ?? 0);
    const d = Math.hypot(this.camera.x - x, this.camera.z - z, (this.camera.y - a.y - 1) * 0.8);
    const L = CROWD_LOD, shown = a.lod !== undefined && a.lod < 2;
    if (d > (vendor ? L.vendorFar : L.far) + (shown ? L.blend : 0)) { a.lod = 2; a.px = undefined; return false; }
    const outfit = prepare(a, vendor ? { cast: 'vendor' } : undefined);
    const full = d < L.near + (a.lod === 0 ? L.blend : 0) && this.close < L.nearMax;
    let mesh = this.parts[outfit.cast + (full ? 0 : CAST_NAMES.length)];
    if (mesh.count >= mesh.instanceMatrix.count) {
      mesh = this.parts[outfit.cast + CAST_NAMES.length];
      if (mesh.count >= mesh.instanceMatrix.count) return false;
    } else if (full) this.close++;
    a.lod = full ? 0 : 1;
    // Someone just handed over has not "moved"; a teleport is not a stride either.
    let travel = a.px === undefined ? 0 : Math.hypot(x - a.px, z - a.pz);
    if (a.px === undefined || travel > 1) { travel = (a.moving ?? 0) * this.dt; a.v = a.moving ?? 0; a.v /= a.size; }
    a.px = x; a.pz = z;
    const i = mesh.count++, at = mesh.geometry.attributes, p = this._pose;
    pose(a, this.time, this.dt, travel, p, 0, vendor ? 'vendor' : a.seated ? 'sit' : a.mode);
    for (let k = 0; k < 4; k++) at[POSE[k]].array.set(p.subarray(k * 4, k * 4 + 4), i * 4);
    at.aTop.array.set(outfit.top, i * 4);
    at.aLow.array.set(outfit.low, i * 4);
    at.aTrim.array.set(outfit.trim, i * 4);
    const w = Math.min(1.12, Math.max(0.93, a.girth)) * a.size;
    this.matrix.makeRotationY((a.drawYaw ?? a.yaw) + (vendor ? 0 : Math.PI));
    this.matrix.scale({ x: w, y: a.size, z: a.size });
    this.matrix.setPosition(x, a.y, z);
    mesh.setMatrixAt(i, this.matrix);
    return true;
  }

  end() {
    for (const m of this.parts) {
      m.visible = m.count > 0;
      if (!m.visible) continue;
      const send = (attr, size) => { attr.clearUpdateRanges(); attr.addUpdateRange(0, m.count * size); attr.needsUpdate = true; };
      send(m.instanceMatrix, 16);
      for (const key of [...POSE, ...LOOK]) send(m.geometry.attributes[key], 4);
    }
  }

  dispose() {
    for (const m of this.parts) {
      m.geometry.dispose();
      m.dispose();
    }
    this.material.dispose();
    this.depth.dispose();
    this.group.removeFromParent();
  }
}

export { ZONE };
