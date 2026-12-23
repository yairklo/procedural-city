// The tallit as real cloth.
//
// The model's tallit is a 25 x 19 grid skinned to a few Tallit_* bones, with its swing baked into
// every clip: it flapped the same way at any speed and swung through the body in crossfades.
// Here each grid point is a particle. The skinned (baked) position is only a goal it is pulled
// toward: firmly over the shoulders, loosely at the hem. Gravity, the air (own speed + breeze),
// stretch limits and collision with the body do the rest.
//
// The simulation runs in a frame that travels with the character (no rotation), so a teleport
// can't tear it and large map coordinates don't cost precision; the character's movement comes
// in as wind and, softened, as inertia. The drawn cloth is a smoother, two-sided copy of the
// grid with a little thickness. The four tassels are pendulums hung from the cloth.

import * as THREE from 'three';
import { clamp, lerp, smoothstep } from './CharacterGait.js';

export const COLS = 25, ROWS = 19;
const FINE_C = COLS * 2 - 1, FINE_R = ROWS * 2 - 1;
const THICKNESS = 0.007;
const MAX_STEP = 1 / 90;
const ITERATIONS = 3;
const GRAVITY = 9.8;
const WIDE = 1.84, DOWN = 0.055; // the cloth laid flat: width, and distance between rows

/** Body shapes the cloth rests on: [bone, bone, radius]. Radii measured from the coat mesh. */
const CAPSULES = [
  ['Hips', 'Spine2', 0.225], ['Spine2', 'Neck', 0.17],
  ['LeftShoulder', 'LeftArm', 0.125], ['RightShoulder', 'RightArm', 0.125],
  ['LeftArm', 'LeftForeArm', 0.115], ['RightArm', 'RightForeArm', 0.115],
  ['LeftForeArm', 'LeftHand', 0.095], ['RightForeArm', 'RightHand', 0.095],
  ['LeftUpLeg', 'LeftLeg', 0.185], ['RightUpLeg', 'RightLeg', 0.185],
  ['LeftLeg', 'LeftFoot', 0.15], ['RightLeg', 'RightFoot', 0.15],
];

/** The particle solver: plain arrays, no scene graph. Exported for tests. */
export class ClothSolver {
  constructor(rest, freedom, cols = COLS, rows = ROWS, wide = WIDE) {
    const n = (this.n = cols * rows);
    this.cols = cols; this.rows = rows;
    this.x = Float64Array.from(rest);
    this.v = new Float64Array(n * 3);
    this.prev = Float64Array.from(rest);
    this.goal = Float64Array.from(rest);
    this.goalFrom = Float64Array.from(rest);
    this.goalNow = Float64Array.from(rest);
    this.normal = new Float64Array(n * 3);
    this.freedom = freedom; // 0 = sewn to the body .. 1 = hem
    this.invMass = Float64Array.from(freedom, (f) => (f < 0.02 ? 0 : 1));
    this.away = new Uint8Array(n); // too far off: ignores the body on its way back
    this.pull = new Float64Array(n); // goal spring frequency (rad/s) per particle
    const c = [];
    const link = (a, b, k) => {
      const d = Math.hypot(rest[a * 3] - rest[b * 3], rest[a * 3 + 1] - rest[b * 3 + 1], rest[a * 3 + 2] - rest[b * 3 + 2]);
      if (this.invMass[a] + this.invMass[b] > 0) c.push([a, b, d, k]);
    };
    for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) {
      const a = r * cols + i;
      if (i + 1 < cols) link(a, a + 1, 1);
      if (r + 1 < rows) link(a, a + cols, 1);
      if (i + 1 < cols && r + 1 < rows) { link(a, a + cols + 1, 0.35); link(a + 1, a + cols, 0.35); }
      if (i + 2 < cols) link(a, a + 2, -0.12); // negative: resists folding only
      if (r + 2 < rows) link(a, a + 2 * cols, -0.12);
    }
    this.links = { a: Uint16Array.from(c, (q) => q[0]), b: Uint16Array.from(c, (q) => q[1]), d: Float64Array.from(c, (q) => q[2]), k: Float64Array.from(c, (q) => q[3]) };
    // The resting cloth hangs gathered (1 m across); held open it is `wide` metres. `spread` goes between the two.
    this.rest = this.links.d.slice();
    this.open = Float64Array.from(c, ([a, b], i) => {
      const across = (Math.abs((a % cols) - (b % cols)) * wide) / (cols - 1), down = Math.floor(b / cols) - Math.floor(a / cols);
      return down === 0 ? Math.max(this.rest[i], across) : across === 0 ? this.rest[i] : Math.max(this.rest[i], Math.hypot(across, down * DOWN));
    });
    this.spread = 0;
    this.shapes = []; // { ax, ay, az, bx, by, bz, r } now; `from` = the frame before
    this.wind = { x: 0, y: 0, z: 0 };
    this.push = { x: 0, y: 0, z: 0 }; // inertia from the character's own acceleration
    this.flutter = 0;
    this.lift = 0; // upward pull of the air on the free part (m/s2): a run fills the cloth like a sail
    this.time = 0;
  }

  reset() {
    this.x.set(this.goal); this.prev.set(this.goal); this.goalFrom.set(this.goal); this.v.fill(0);
  }

  /** Advances to the current `goal` / `shapes`. */
  update(dt) {
    if (!(dt > 0)) return;
    const steps = Math.min(8, Math.ceil(dt / MAX_STEP - 1e-6)), h = dt / steps;
    for (let s = 1; s <= steps; s++) this._step(h, s / steps);
    this.goalFrom.set(this.goal);
    // Anything that went wrong (NaN, or thrown far off) starts again from the pose.
    let bad = false;
    for (let i = 0; i < this.x.length; i++) if (!(Math.abs(this.x[i] - this.goal[i]) < 3)) { bad = true; break; }
    if (bad) this.reset();
  }

  /** 0 = gathered folds, 1 = held open. */
  setSpread(k) {
    if (k === this.spread) return;
    this.spread = k;
    const { d } = this.links;
    for (let i = 0; i < d.length; i++) d[i] = lerp(this.rest[i], this.open[i], k);
  }

  normals(x = this.x, cols = this.cols, rows = this.rows, out = this.normal) {
    for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) {
      const l = (r * cols + Math.max(0, i - 1)) * 3, q = (r * cols + Math.min(cols - 1, i + 1)) * 3;
      const u = (Math.max(0, r - 1) * cols + i) * 3, d = (Math.min(rows - 1, r + 1) * cols + i) * 3;
      const ax = x[q] - x[l], ay = x[q + 1] - x[l + 1], az = x[q + 2] - x[l + 2];
      const bx = x[d] - x[u], by = x[d + 1] - x[u + 1], bz = x[d + 2] - x[u + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1, o = (r * cols + i) * 3;
      out[o] = nx / len; out[o + 1] = ny / len; out[o + 2] = nz / len;
    }
    return out;
  }

  _step(h, t) {
    const { x, v, prev, goal, goalFrom, goalNow, normal, invMass, pull, wind, push, freedom, n } = this;
    this.time += h;
    this.normals();
    prev.set(x);
    const ws = Math.hypot(wind.x, wind.y, wind.z) || 1e-6, wx = wind.x / ws, wy = wind.y / ws, wz = wind.z / ws;
    for (let p = 0; p < n; p++) {
      const o = p * 3;
      for (let k = o; k < o + 3; k++) goalNow[k] = goalFrom[k] + (goal[k] - goalFrom[k]) * t;
      if (!invMass[p]) { x[o] = goalNow[o]; x[o + 1] = goalNow[o + 1]; x[o + 2] = goalNow[o + 2]; continue; }
      const nx = normal[o], ny = normal[o + 1], nz = normal[o + 2];
      // Ripples travel along the cloth with the wind; two sizes so they never line up.
      const along = x[o] * wx + x[o + 1] * wy + x[o + 2] * wz, f = this.flutter * freedom[p];
      const gust = f * (Math.sin(along * 9 - this.time * (4 + ws * 1.3) + p * 0.05) + 0.6 * Math.sin(along * 17 - this.time * (7 + ws * 2.1) + (p % this.cols) * 0.7));
      const rx = wind.x - v[o], ry = wind.y - v[o + 1], rz = wind.z - v[o + 2];
      const face = (nx * rx + ny * ry + nz * rz) * 2.1 + gust;
      // The farther from its place, the harder it is drawn back: a flipped cloth always returns.
      const gx = goalNow[o] - x[o], gy = goalNow[o + 1] - x[o + 1], gz = goalNow[o + 2] - x[o + 2];
      const far = Math.sqrt(gx * gx + gy * gy + gz * gz);
      this.away[p] = far > 0.5 ? 1 : 0;
      const w = Math.min(pull[p] + Math.max(0, far - 0.28) * 26, 0.7 / h), w2 = w * w, c = 0.9 * w;
      const ax = nx * face + rx * 0.35 + push.x + gx * w2 - v[o] * c;
      const ay = ny * face + ry * 0.35 + push.y - GRAVITY + this.lift * freedom[p] + gy * w2 - v[o + 1] * c;
      const az = nz * face + rz * 0.35 + push.z + gz * w2 - v[o + 2] * c;
      v[o] += ax * h; v[o + 1] += ay * h; v[o + 2] += az * h;
      x[o] += v[o] * h; x[o + 1] += v[o + 1] * h; x[o + 2] += v[o + 2] * h;
    }
    const { a, b, d, k } = this.links, m = a.length;
    for (let it = 0; it < ITERATIONS; it++) {
      for (let i = 0; i < m; i++) {
        const p = a[i] * 3, q = b[i] * 3;
        const dx = x[q] - x[p], dy = x[q + 1] - x[p + 1], dz = x[q + 2] - x[p + 2];
        const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
        let kk = k[i];
        if (kk < 0) { if (len > d[i] * 0.92) continue; kk = -kk; }
        const wa = invMass[a[i]], wb = invMass[b[i]], s = (kk * (len - d[i])) / (len * (wa + wb));
        x[p] += dx * s * wa; x[p + 1] += dy * s * wa; x[p + 2] += dz * s * wa;
        x[q] -= dx * s * wb; x[q + 1] -= dy * s * wb; x[q + 2] -= dz * s * wb;
      }
      if (it !== 1) this._collide(t);
    }
    const inv = 1 / h;
    for (let i = 0; i < x.length; i++) v[i] = clamp((x[i] - prev[i]) * inv, -14, 14);
  }

  _collide(t) {
    const { x, invMass, away, n } = this;
    for (const s of this.shapes) {
      const f = s.from ?? s;
      const ax = lerp(f.ax, s.ax, t), ay = lerp(f.ay, s.ay, t), az = lerp(f.az, s.az, t);
      const ex = lerp(f.bx, s.bx, t) - ax, ey = lerp(f.by, s.by, t) - ay, ez = lerp(f.bz, s.bz, t) - az;
      const l2 = ex * ex + ey * ey + ez * ez || 1e-9, r = s.r, r2 = r * r;
      const mx = ex / 2, my = ey / 2, mz = ez / 2, reach = (Math.sqrt(l2) / 2 + r) ** 2; // ball around the capsule: a quick no
      for (let p = 0; p < n; p++) {
        if (!invMass[p] || away[p]) continue;
        const o = p * 3, px = x[o] - ax, py = x[o + 1] - ay, pz = x[o + 2] - az;
        if ((px - mx) * (px - mx) + (py - my) * (py - my) + (pz - mz) * (pz - mz) > reach) continue;
        const u = clamp((px * ex + py * ey + pz * ez) / l2, 0, 1);
        const dx = px - ex * u, dy = py - ey * u, dz = pz - ez * u, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= r2 || d2 < 1e-12) continue;
        const k = r / Math.sqrt(d2) - 1;
        x[o] += dx * k; x[o + 1] += dy * k; x[o + 2] += dz * k;
      }
    }
    const g = this.ground;
    if (g != null) for (let p = 0; p < n; p++) if (invMass[p] && x[p * 3 + 1] < g) x[p * 3 + 1] = g;
  }
}

const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();

export class TallitCloth {
  /** @param {THREE.SkinnedMesh} skinned  the model's tallit. @param {import('./CharacterRig.js').CharacterRig} rig */
  constructor(skinned, rig) {
    this.rig = rig;
    this.skinned = skinned;
    const g = skinned.geometry, uv = g.getAttribute('uv'), pos = g.getAttribute('position');
    const J = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight');
    const bones = skinned.skeleton.bones.map((b) => rig.bones[b.name.replace(/^mixamorig:?/, '')]);
    const names = skinned.skeleton.bones.map((b) => b.name);
    this.skinBones = bones;
    // Grid points vs tassel points (those hang on the Tallit_Tz_* bones).
    const tassel = new Uint8Array(pos.count), index = new Int32Array(COLS * ROWS).fill(-1);
    const rowsV = new Set();
    for (let i = 0; i < pos.count; i++) {
      if (/_Tz_/.test(names[J.getX(i)] ?? '')) tassel[i] = 1;
      else rowsV.add(Math.round(uv.getY(i) * 1000));
    }
    const vs = [...rowsV].sort((a, b) => a - b);
    for (let i = 0; i < pos.count; i++) {
      if (tassel[i]) continue;
      index[vs.indexOf(Math.round(uv.getY(i) * 1000)) * COLS + Math.round(uv.getX(i) * (COLS - 1))] = i;
    }
    if (vs.length !== ROWS || index.includes(-1)) throw new Error('tallit grid not recognised');
    // Skinning data in grid order: bone-local positions per influence.
    const n = COLS * ROWS;
    this.inf = { bone: new Uint8Array(n * 4), w: new Float32Array(n * 4), p: new Float32Array(n * 12) };
    const freedom = new Float32Array(n);
    for (let p = 0; p < n; p++) {
      const i = index[p];
      let total = 0, f = 0;
      for (let k = 0; k < 4; k++) {
        const b = J.getComponent(i, k), w = W.getComponent(i, k);
        this.inf.bone[p * 4 + k] = b; this.inf.w[p * 4 + k] = w; total += w;
        _v.fromBufferAttribute(pos, i).applyMatrix4(skinned.skeleton.boneInverses[b]);
        this.inf.p.set([_v.x, _v.y, _v.z], p * 12 + k * 3);
        const chain = /_[A-Z]\d?_(\d)$/.exec(names[b]);
        f += w * (chain ? +chain[1] / 3 : 0);
      }
      for (let k = 0; k < 4; k++) this.inf.w[p * 4 + k] /= total;
      // The front ends hang free below the chest as well.
      const u = Math.abs((p % COLS) / (COLS - 1) - 0.5) * 2, r = Math.floor(p / COLS) / (ROWS - 1);
      freedom[p] = clamp(Math.max(f / total, (u - 0.55) * 1.1 + r * 0.3, r * 0.9 - 0.08), 0, 1);
    }
    this.skinnedNow = new Float64Array(n * 3);
    this._scratch = new Float64Array(n * 3);
    this.freedom = freedom;
    this._skin();
    this._relax(this.skinnedNow, 3);
    this.solver = new ClothSolver(this.skinnedNow, freedom);
    this.shapes = CAPSULES.map(([a, b, r]) => ({ a: rig.bones[a], b: rig.bones[b], r }));
    this.solver.shapes = this.shapes.map((s) => ({ r: s.r, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, from: {} }));
    // Which way is out? Compare with the direction away from the spine.
    const nrm = this.solver.normals(), mid = rig.bones.Spine1.p;
    let out = 0;
    for (let p = 0; p < n; p++) out += nrm[p * 3] * (this.skinnedNow[p * 3] - mid.x) + nrm[p * 3 + 2] * (this.skinnedNow[p * 3 + 2] - mid.z);
    this.flip = out < 0 ? -1 : 1;
    this._buildMesh(uv, index);
    this._buildTassels(tassel, bones, names, pos, index);
    this.last = null;
    this.hands = 0;
  }

  /** Goal positions: the skinned pose, in model space. */
  _skin() {
    const { bone, w, p } = this.inf, out = this.skinnedNow;
    for (let i = 0; i < COLS * ROWS; i++) {
      let x = 0, y = 0, z = 0;
      for (let k = 0; k < 4; k++) {
        const ww = w[i * 4 + k];
        if (!ww) continue;
        const e = this.skinBones[bone[i * 4 + k]].m.elements, q = i * 12 + k * 3, a = p[q], b = p[q + 1], c = p[q + 2];
        x += ww * (e[0] * a + e[4] * b + e[8] * c + e[12]);
        y += ww * (e[1] * a + e[5] * b + e[9] * c + e[13]);
        z += ww * (e[2] * a + e[6] * b + e[10] * c + e[14]);
      }
      out[i * 3] = x; out[i * 3 + 1] = y; out[i * 3 + 2] = z;
    }
    return out;
  }

  /** Irons out the knots the skinning makes at the shoulders. */
  _relax(x, times) {
    const y = this._scratch, f = this.freedom;
    for (let t = 0; t < times; t++) {
      y.set(x);
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const p = r * COLS + c, k = 0.6 * Math.min(1, f[p] * 4), o = p * 3;
        if (k < 0.02) continue;
        // Borders only slide along themselves, so the cloth does not shrink.
        const inC = c > 0 && c < COLS - 1, inR = r > 0 && r < ROWS - 1;
        if (!inC && !inR) continue;
        for (let i = 0; i < 3; i++) {
          let sum = 0, n = 0;
          if (inC) { sum += y[o - 3 + i] + y[o + 3 + i]; n += 2; }
          if (inR && (inC || c === 0 || c === COLS - 1)) { sum += y[o - COLS * 3 + i] + y[o + COLS * 3 + i]; n += 2; }
          x[o + i] += (sum / n - y[o + i]) * k;
        }
      }
    }
    return x;
  }

  _buildMesh(uv, index) {
    const F = FINE_C * FINE_R;
    const geo = new THREE.BufferGeometry();
    const uvs = new Float32Array(F * 4), idx = [];
    for (let r = 0; r < FINE_R; r++) for (let c = 0; c < FINE_C; c++) {
      const i = r * FINE_C + c, r0 = r >> 1, c0 = c >> 1, r1 = Math.min(ROWS - 1, r0 + (r & 1)), c1 = Math.min(COLS - 1, c0 + (c & 1));
      const a = index[r0 * COLS + c0], b = index[r1 * COLS + c1];
      const u = (uv.getX(a) + uv.getX(b)) / 2, v = (uv.getY(a) + uv.getY(b)) / 2;
      uvs.set([u, v], i * 2); uvs.set([u, v], (F + i) * 2);
      if (r + 1 < FINE_R && c + 1 < FINE_C) {
        const q = i + 1, d = i + FINE_C, e = d + 1;
        const f = this.flip > 0 ? [i, q, d, q, e, d] : [i, d, q, q, d, e];
        idx.push(...f, ...f.map((k) => k + F).reverse());
      }
    }
    this.pos = new THREE.BufferAttribute(new Float32Array(F * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.nor = new THREE.BufferAttribute(new Float32Array(F * 6), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.pos);
    geo.setAttribute('normal', this.nor);
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    this.fine = new Float64Array(F * 3);
    this.fineN = new Float64Array(F * 3);
    const mat = this.skinned.material.clone();
    mat.name = 'TallitCloth_mat';
    mat.side = THREE.FrontSide; // two layers, each facing its own way (one-sided passes such as AO see both)
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = 'TallitCloth';
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  _buildTassels(tassel, bones, names, pos, index) {
    // The skinned mesh keeps only its tassels.
    const g = this.skinned.geometry, src = g.index.array, keep = [];
    for (let i = 0; i < src.length; i += 3) if (tassel[src[i]] && tassel[src[i + 1]] && tassel[src[i + 2]]) keep.push(src[i], src[i + 1], src[i + 2]);
    g.setIndex(keep);
    const J = g.getAttribute('skinIndex');
    this.tassels = [];
    names.forEach((name, b) => {
      if (!/_Tz_/.test(name)) return;
      const bone = bones[b], c = new THREE.Vector3();
      let count = 0;
      for (let i = 0; i < pos.count; i++) if (tassel[i] && J.getX(i) === b) { c.add(_v.fromBufferAttribute(pos, i).applyMatrix4(this.skinned.skeleton.boneInverses[b])); count++; }
      c.divideScalar(count); // centre of the tassel in the bone's own space: the way it hangs
      let near = 0, best = Infinity;
      for (let p = 0; p < COLS * ROWS; p++) {
        const d = _v.fromArray(this.skinnedNow, p * 3).distanceTo(bone.p);
        if (d < best) { best = d; near = p; }
      }
      this.tassels.push({ bone, axis: c.clone().normalize(), length: c.length() * 1.6, at: near, tip: new THREE.Vector3(), v: new THREE.Vector3(), pin: new THREE.Vector3() });
    });
  }

  /**
   * @param {THREE.Matrix4} toWorld   model space -> frame that travels with the character (rotation only + offset)
   * @param {object} s  { velocity, yaw, glide 0..1, moving 0..1, air 0..1, handL, handR (model space), ground }
   */
  update(dt, toWorld, s) {
    const S = this.solver, goal = S.goal, src = this._relax(this._skin(), 2), e = toWorld.elements, n = COLS * ROWS;
    const jump = !this.last || Math.hypot(s.position.x - this.last.x, s.position.y - this.last.y, s.position.z - this.last.z) > 3 + 60 * dt;
    for (let i = 0; i < n * 3; i += 3) {
      let x = src[i], y = src[i + 1], z = src[i + 2];
      if (s.glide > 0) { // the baked glide stands the cloth up like a tent; open it into wings over the back instead
        const p = i / 3, row = Math.floor(p / COLS), u = ((p % COLS) / (COLS - 1)) * 2 - 1, a = Math.abs(u);
        const w = Math.max(smoothstep(0, 5, row), smoothstep(0.35, 0.7, a)), k = w * s.glide;
        x = lerp(x, u * lerp(0.4, WIDE / 2, w), k);
        y = lerp(y, 1.17 - 0.2 * a ** 1.5, k);
        z = lerp(z, 0.36 - 0.95 * (row / (ROWS - 1)) * (1 - 0.25 * a) - 0.14 * a * a, k);
      }
      goal[i] = e[0] * x + e[4] * y + e[8] * z + e[12];
      goal[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      goal[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    // In a glide the hands hold the cloth open a little inside its side edges; the rest flies past them as wing tips.
    // Running, the air fills the back: it opens, rises and beats, more the faster he goes. A walk keeps it calm.
    const stream = smoothstep(2.2, 5, Math.hypot(s.velocity.x, s.velocity.z)) * (1 - s.glide) * (1 - 0.5 * s.air);
    S.setSpread(Math.round(Math.max(s.glide, 0.45 * stream) * 200) / 200);
    const pull = S.pull, f = S.freedom;
    const loose = lerp(lerp(lerp(5.5, 1.8, s.moving), 0.7, stream), lerp(4, 11, s.glide), s.air);
    for (let p = 0; p < n; p++) pull[p] = 34 * (1 - f[p]) ** 3 + loose * (1 - 0.35 * f[p]);
    if (s.glide > 0.01) for (const [col, hand] of [[COLS - 1, s.handL], [0, s.handR]]) {
      _v.copy(hand).applyMatrix4(toWorld);
      const row = 3, grip = 4, k0 = (row * COLS + (col ? col - grip : grip)) * 3;
      const dx = _v.x - goal[k0], dy = _v.y - goal[k0 + 1], dz = _v.z - goal[k0 + 2];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < 12; c++) {
        const p = r * COLS + (col ? col - c : c), in2 = Math.max(0, c - grip) ** 2, w = Math.exp(-((r - row) ** 2) / 40 - in2 / 22) * s.glide;
        goal[p * 3] += dx * w; goal[p * 3 + 1] += dy * w; goal[p * 3 + 2] += dz * w;
        pull[p] = Math.max(pull[p], 30 * Math.exp(-((r - row) ** 2) / 2 - ((c - grip) ** 2) / 1.5) * s.glide);
      }
    }
    this.shapes.forEach((c, i) => {
      const q = S.shapes[i];
      Object.assign(q.from, { ax: q.ax, ay: q.ay, az: q.az, bx: q.bx, by: q.by, bz: q.bz });
      _v.copy(c.a.p).applyMatrix4(toWorld); q.ax = _v.x; q.ay = _v.y; q.az = _v.z;
      _v.copy(c.b.p).applyMatrix4(toWorld); q.bx = _v.x; q.by = _v.y; q.bz = _v.z;
    });
    // Air: the character's own speed (compressed, a 38 m/s dive must not tear the cloth) plus a breeze.
    const V = s.velocity, sp = Math.hypot(V.x, V.y, V.z), k = sp > 0.01 ? (11 * Math.tanh(sp / 11)) / sp : 0;
    const vy = 5.5 * Math.tanh((V.y * k) / 5.5); // straight up or down it would turn inside out over his head
    const t = S.time, breeze = 0.5 + 0.35 * Math.sin(t * 0.7) + 0.25 * Math.sin(t * 1.9 + 1);
    S.wind.x = -V.x * k + breeze * 0.9; S.wind.y = -vy + stream * (1.6 + 1.1 * Math.sin(t * 8.5)); S.wind.z = -V.z * k - breeze * 0.45;
    S.flutter = (0.6 + 0.85 * Math.min(13, sp)) * (1 + 0.9 * stream);
    S.lift = stream * (1 - 0.45 * smoothstep(5, 8, sp)) * (7 + 3.5 * Math.sin(t * 8.5 - 0.6) + 1.5 * Math.sin(t * 3.1));
    const lv = this.lastV ?? V, kk = dt > 0 ? -0.45 / dt : 0;
    S.push.x = clamp((V.x - lv.x) * kk, -14, 14); S.push.y = clamp((V.y - lv.y) * kk, -14, 14); S.push.z = clamp((V.z - lv.z) * kk, -14, 14);
    this.lastV = { x: V.x, y: V.y, z: V.z };
    S.ground = s.ground;
    if (jump) { S.reset(); for (const q of S.shapes) Object.assign(q.from, { ax: q.ax, ay: q.ay, az: q.az, bx: q.bx, by: q.by, bz: q.bz }); }
    else S.update(dt);
    this.last = { x: s.position.x, y: s.position.y, z: s.position.z };
    this._draw(s.yaw);
    this._swingTassels(dt, toWorld, jump);
  }

  /** Writes the smooth two-sided mesh, in the space of the character's group (turned by `yaw`). */
  _draw(yaw) {
    const x = this.solver.x, F = this.fine, cs = Math.cos(yaw), sn = Math.sin(yaw);
    // Midpoints of a cubic through the neighbours (straight at the borders).
    const mid = (o, a, b, c, d) => { for (let k = 0; k < 3; k++) F[o + k] = (9 * (F[b + k] + F[c + k]) - F[a + k] - F[d + k]) / 16; };
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const o = (r * 2 * FINE_C + c * 2) * 3, q = (r * COLS + c) * 3;
      F[o] = x[q] * cs - x[q + 2] * sn; F[o + 1] = x[q + 1]; F[o + 2] = x[q] * sn + x[q + 2] * cs;
    }
    const at = (r, c) => (r * FINE_C + c) * 3;
    for (let r = 0; r < FINE_R; r += 2) for (let c = 1; c < FINE_C; c += 2) mid(at(r, c), at(r, c > 1 ? c - 3 : c + 1), at(r, c - 1), at(r, c + 1), at(r, c + 3 < FINE_C ? c + 3 : c - 1));
    for (let r = 1; r < FINE_R; r += 2) for (let c = 0; c < FINE_C; c++) mid(at(r, c), at(r > 1 ? r - 3 : r + 1, c), at(r - 1, c), at(r + 1, c), at(r + 3 < FINE_R ? r + 3 : r - 1, c));
    const N = this.solver.normals(F, FINE_C, FINE_R, this.fineN), P = this.pos.array, Q = this.nor.array, n = FINE_C * FINE_R * 3, s = this.flip;
    for (let r = 0; r < FINE_R; r++) for (let c = 0; c < FINE_C; c++) {
      const o = at(r, c), edge = r === 0 || c === 0 || r === FINE_R - 1 || c === FINE_C - 1 ? 0 : THICKNESS;
      for (let k = o; k < o + 3; k++) {
        const nn = N[k] * s;
        P[k] = F[k]; P[k + n] = F[k] - nn * edge;
        Q[k] = nn; Q[k + n] = -nn;
      }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }

  _swingTassels(dt, toWorld, reset) {
    const S = this.solver, inv = _m.copy(toWorld).invert();
    const steps = Math.max(1, Math.min(8, Math.ceil(dt / MAX_STEP))), h = dt / steps;
    for (const t of this.tassels) {
      const pin = _v.fromArray(S.x, t.at * 3);
      if (reset || !t.live) { t.tip.copy(pin); t.tip.y -= t.length; t.v.set(0, 0, 0); t.pin.copy(pin); t.live = true; }
      const from = _d.copy(t.pin); t.pin.copy(pin);
      for (let i = 1; i <= steps && dt > 0; i++) {
        const w = S.wind, px = lerp(from.x, t.pin.x, i / steps), py = lerp(from.y, t.pin.y, i / steps), pz = lerp(from.z, t.pin.z, i / steps);
        const ox = t.tip.x, oy = t.tip.y, oz = t.tip.z, drag = 0.32;
        t.v.x += ((w.x - t.v.x) * drag + S.push.x * 0.6 - t.v.x * 6) * h; t.v.y += ((w.y - t.v.y) * drag - GRAVITY * 3 - t.v.y * 6) * h; t.v.z += ((w.z - t.v.z) * drag + S.push.z * 0.6 - t.v.z * 6) * h;
        t.tip.addScaledVector(t.v, h);
        const dx = t.tip.x - px, dy = t.tip.y - py, dz = t.tip.z - pz, k = t.length / (Math.hypot(dx, dy, dz) || 1);
        t.tip.set(px + dx * k, py + dy * k, pz + dz * k);
        t.v.set((t.tip.x - ox) / h, (t.tip.y - oy) / h, (t.tip.z - oz) / h);
      }
      // Bone at the cloth point, hanging toward the tip.
      const p = _v.copy(t.pin).applyMatrix4(inv), dir = _d.copy(t.tip).applyMatrix4(inv).sub(p).normalize();
      _q.setFromUnitVectors(t.axis, dir);
      const par = t.bone.parent, b = t.bone.o;
      b.quaternion.copy(par.q).invert().multiply(_q);
      b.position.copy(p).applyMatrix4(_im.copy(par.m).invert());
      this.rig.fk(t.bone);
    }
  }

  dispose() {
    this.mesh.geometry.dispose();
  }
}
const _im = new THREE.Matrix4();
