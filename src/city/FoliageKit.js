// A small modelling kit for plants and street props: rounded slabs, turned profiles, tapered
// tubes and leaf cards, written straight into one indexed geometry with the attributes the
// foliage material reads (position, normal, uv, color, aGlow, aSurf).

import * as THREE from 'three';
import { cellUV } from './Foliage.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

/** Deterministic 0..1 stream. */
export function stream(seed) {
  let i = 0;
  return () => {
    const s = Math.sin((seed + ++i) * 12.9898) * 43758.5453;
    return s - Math.floor(s);
  };
}

/** Finishes: [roughness, metalness]. */
export const FINISH = { iron: [0.5, 0.15], brass: [0.35, 0.7], stone: [0.9, 0], wood: [0.78, 0], clay: [0.88, 0], cloth: [0.95, 0], paint: [0.6, 0.05], bark: [0.95, 0], soil: [1, 0], glaze: [0.3, 0] };

export function propKit() {
  const pos = [], nor = [], uvs = [], col = [], glo = [], srf = [], idx = [];
  const c = new THREE.Color();
  let finish = FINISH.stone, glow = 0;

  /** Sets the finish (and glow) of the parts that follow. */
  function use(name, g = 0) {
    finish = FINISH[name];
    glow = g;
  }
  function vert(x, y, z, nx, ny, nz, shade = 1, u = 0, v = 0, leaf = 0) {
    pos.push(x, y, z);
    nor.push(nx, ny, nz);
    uvs.push(u, v);
    col.push(c.r * shade, c.g * shade, c.b * shade);
    glo.push(glow);
    srf.push(leaf ? 0.9 : finish[0], leaf ? 0 : finish[1], leaf);
    return pos.length / 3 - 1;
  }

  /** Plain box (12 triangles; 10 without its underside). */
  function box(x, y, z, w, h, d, color, { bottom = true } = {}) {
    slab(x, y, z, w, h, d, color, { bevel: 0, bottom });
  }

  /**
   * Box with chamfered edges whose normals blend from face to face, so they shade as rounded
   * and catch a highlight. All edges: 44 triangles. `top: true` rounds only the top edges and
   * leaves out the underside (18). `m` (Matrix4) places a tilted one.
   */
  function slab(x, y, z, w, h, d, color, { bevel = 0.015, top = false, bottom = true, m = null } = {}) {
    c.set(color);
    const hw = w / 2, hh = h / 2, hd = d / 2, b = Math.min(bevel, hw * 0.9, hh * 0.9, hd * 0.9);
    const p = V(0, 0, 0), n = V(0, 0, 0);
    const at = (px, py, pz, nx, ny, nz) => {
      p.set(px, py, pz); n.set(nx, ny, nz);
      if (m) { p.applyMatrix4(m); n.transformDirection(m); }
      return vert(p.x + x, p.y + y, p.z + z, n.x, n.y, n.z);
    };
    const s = [hw, hh, hd];
    // corner(axis, sign, a, b): the vertex of face `axis` next to corner (signs).
    const ids = {};
    const faces = [];
    for (let ax = 0; ax < 3; ax++)
      for (const sg of [-1, 1]) {
        if (ax === 1 && sg < 0 && (top || !bottom)) continue;
        const A = (ax + 1) % 3, B = (ax + 2) % 3, q = [];
        for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const e = [0, 0, 0], nn = [0, 0, 0];
          e[ax] = sg * s[ax]; nn[ax] = sg;
          e[A] = u * s[A]; e[B] = v * s[B];
          if (b > 0) {
            // Pull in from the edges that are chamfered.
            const topEdge = (axis, sign) => axis === 1 && sign > 0;
            if (!top || ax === 1 || topEdge(A, u)) e[A] -= u * b;
            if (!top || ax === 1 || topEdge(B, v)) e[B] -= v * b;
          }
          const key = [0, 0, 0]; key[ax] = sg; key[A] = u; key[B] = v;
          const id = at(e[0], e[1], e[2], nn[0], nn[1], nn[2]);
          ids[`${ax}:${key}`] = id;
          q.push(id);
        }
        faces.push([q, sg]);
      }
    const tri = (i, j, k) => idx.push(i, j, k);
    for (const [q, sg] of faces) {
      if (sg > 0) { tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]); } else { tri(q[0], q[2], q[1]); tri(q[0], q[3], q[2]); }
    }
    if (!b) return;
    const P = (i) => V(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    const N = (i) => V(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]);
    const facing = (i, j, k) => {
      if (i === undefined || j === undefined || k === undefined) return;
      const f = P(j).sub(P(i)).cross(P(k).sub(P(i)));
      if (f.lengthSq() < 1e-14) return;
      if (f.dot(N(i).add(N(j)).add(N(k))) > 0) tri(i, j, k); else tri(i, k, j);
    };
    for (let ax = 0; ax < 3; ax++) {
      const A = (ax + 1) % 3, B = (ax + 2) % 3; // edges along ax, between faces A and B
      for (const u of [-1, 1]) for (const v of [-1, 1]) {
        const k0 = [0, 0, 0], k1 = [0, 0, 0];
        k0[A] = k1[A] = u; k0[B] = k1[B] = v; k0[ax] = -1; k1[ax] = 1;
        const a0 = ids[`${A}:${k0}`], a1 = ids[`${A}:${k1}`], b0 = ids[`${B}:${k0}`], b1 = ids[`${B}:${k1}`];
        facing(a0, a1, b1); facing(a0, b1, b0);
      }
    }
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) facing(ids[`0:${[i, j, k]}`], ids[`1:${[i, j, k]}`], ids[`2:${[i, j, k]}`]);
  }

  /**
   * Turned profile: [[radius, y], ...] from bottom to top around (x, z). Joints flatter than
   * ~40 degrees are smoothed, sharper ones stay crisp. `turn` rotates it, `sides` <= 6 is faceted.
   */
  function lathe(x, y, z, profile, sides, color, { turn = 0, faceted = sides <= 4, squash = 1 } = {}) {
    c.set(color);
    const seg = [];
    for (let i = 1; i < profile.length; i++) {
      const [r0, y0] = profile[i - 1], [r1, y1] = profile[i], l = Math.hypot(r1 - r0, y1 - y0) || 1;
      seg.push([(y1 - y0) / l, (r0 - r1) / l]); // outward normal (radial, up)
    }
    const joint = (i, side) => {
      const a = seg[i + side], b = seg[i];
      if (!a || a[0] * b[0] + a[1] * b[1] < 0.77) return b;
      const l = Math.hypot(a[0] + b[0], a[1] + b[1]);
      return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
    };
    for (let i = 0; i < seg.length; i++) {
      const [r0, y0] = profile[i], [r1, y1] = profile[i + 1], n0 = joint(i, -1), n1 = joint(i, 1);
      const ring = (r, yy, n, a, na) => vert(x + Math.sin(a) * r, y + yy, z + Math.cos(a) * r * squash, Math.sin(na) * n[0], n[1], Math.cos(na) * n[0]);
      let p0, p1;
      for (let k = 0; k <= sides; k++) {
        const a = turn + (k / sides) * Math.PI * 2;
        if (faceted) {
          if (k === sides) break;
          const a2 = turn + ((k + 1) / sides) * Math.PI * 2, mid = (a + a2) / 2;
          const A = ring(r0, y0, n0, a, mid), B = ring(r0, y0, n0, a2, mid), C = ring(r1, y1, n1, a2, mid), D = ring(r1, y1, n1, a, mid);
          if (r0 > 1e-5) idx.push(A, B, C);
          if (r1 > 1e-5) idx.push(A, C, D);
          continue;
        }
        const q0 = ring(r0, y0, n0, a, a), q1 = ring(r1, y1, n1, a, a);
        if (k) {
          if (r0 > 1e-5) idx.push(p0, q0, q1);
          if (r1 > 1e-5) idx.push(p0, q1, p1);
        }
        p0 = q0; p1 = q1;
      }
    }
  }

  /** Tapered tube along points. `bark: true` maps the bark texture onto it. */
  function tube(points, radii, sides, color, { bark = false, lumps = 0, seed = 1, shade = null } = {}) {
    c.set(color);
    const rnd = stream(seed);
    const [u0, v0, u1, v1] = cellUV('bark');
    let side = null, prev = null, run = 0;
    points.forEach((p, i) => {
      const t = (points[i + 1] ?? p).clone().sub(points[i - 1] ?? p).normalize();
      if (!side) side = Math.abs(t.y) > 0.9 ? V(1, 0, 0) : UP.clone().cross(t);
      side.addScaledVector(t, -side.dot(t)).normalize();
      const other = t.clone().cross(side), r = Array.isArray(radii) ? radii[i] : radii;
      if (i) run += p.distanceTo(points[i - 1]);
      const ids = [];
      let first = 1;
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        let q = 1 + lumps * (rnd() - 0.5) * 2;
        if (k === 0) first = q;
        if (k === sides) q = first;
        const n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a));
        const zig = Math.abs(((run * 0.9) % 2) - 1);
        ids.push(vert(p.x + n.x * r * q, p.y + n.y * r * q, p.z + n.z * r * q, n.x, n.y, n.z, shade ? shade(i / (points.length - 1)) : 1,
          bark ? u0 + (u1 - u0) * (k / sides) : 0, bark ? v0 + (v1 - v0) * zig : 0));
      }
      if (prev) for (let k = 0; k < sides; k++) idx.push(prev[k], prev[k + 1], ids[k + 1], prev[k], ids[k + 1], ids[k]);
      prev = ids;
    });
  }
  const beam = (a, b, r, color, sides = 6) => tube([a, b], r, sides, color);

  /** Free triangles [a, b, c] with flat normals turned upward (cloth). */
  function sheet(tris, color, shade = 1) {
    c.set(color);
    for (const t of tris) {
      const n = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).normalize();
      idx.push(...t.map((p) => vert(p.x, p.y, p.z, n.x, n.y, n.z, shade)));
    }
  }

  /**
   * Leaf card: a quad from `base` along `up` (height h), width w along `side`. Normals point
   * away from `heart` (the centre of the crown) so many cards shade as one soft volume.
   * `inner`..1 darkens what lies deep in the crown (within `radius` of the heart).
   */
  function card(base, up, side, w, h, cell, { heart = null, radius = 1, inner = 0.55, tint = 0xffffff, flex = 1, normal = null, shade = 1, flip = false } = {}) {
    c.set(tint);
    const [u0, v0, u1, v1] = cellUV(cell), out = [];
    for (const [s, t] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
      const p = base.clone().addScaledVector(side, s * w).addScaledVector(up, t * h);
      let n = normal ?? UP, k = shade;
      if (heart) {
        n = p.clone().sub(heart);
        const d = n.length();
        k *= inner + (1 - inner) * Math.min(1, d / radius);
        n.divideScalar(d || 1);
        n.y += 0.18;
        n.normalize();
      }
      const f = flip ? -s : s;
      out.push(vert(p.x, p.y, p.z, n.x, n.y, n.z, k, u0 + (u1 - u0) * (f + 0.5), v0 + (v1 - v0) * t, flex * (0.35 + 0.65 * t)));
    }
    idx.push(out[0], out[1], out[2], out[0], out[2], out[3]);
  }

  /** Opaque, shaded, leaf-textured lump behind the cards of a cluster: stops see-through gaps. 8 triangles. */
  function core(p, rx, ry, rz, color, heart, seed = 1, cell = 'hedge') {
    const [u0, v0, u1, v1] = cellUV(cell), rnd = stream(seed);
    c.set(color);
    const tips = [V(rx, 0, 0), V(0, 0, rz), V(-rx, 0, 0), V(0, 0, -rz)].map((q) => q.multiplyScalar(0.88 + 0.24 * rnd()));
    const uv = [[0.12, 0.2], [0.88, 0.2], [0.5, 0.86]]; // each face its own patch of leaves
    for (const top of [1, -1])
      for (let i = 0; i < 4; i++) {
        const face = [tips[i], tips[(i + 1) % 4], V(0, ry * top, 0)], ids = [];
        face.forEach((q, j) => {
          const w = q.clone().add(p), n = w.clone().sub(heart ?? p).normalize();
          ids.push(vert(w.x, w.y, w.z, n.x, n.y, n.z, 0.95 + (0.12 * q.y) / ry, u0 + (u1 - u0) * uv[j][0], v0 + (v1 - v0) * uv[j][1], -0.3));
        });
        if (top > 0) idx.push(...ids); else idx.push(ids[0], ids[2], ids[1]);
      }
  }

  /** `count` cards over a squashed ball: the leaf clusters crowns are made of. */
  function cluster(p, r, count, cells, { squash = 0.8, size = 1.25, heart = p, radius = r * 1.3, seed = 1, tints = [0xffffff], coreColor = null, lift = 0.35, low = -0.75, ...rest } = {}) {
    const rnd = stream(seed * 17.3);
    if (coreColor !== null) core(p, r * 0.78, r * 0.78 * squash, r * 0.78, coreColor, heart, seed, cells[0]);
    for (let i = 0; i < count; i++) {
      const y = 1 - ((i + 0.5) / count) * (1 - low), q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + seed;
      const dir = V(Math.cos(a) * q, y, Math.sin(a) * q);
      // The card faces outward, turned aside at random: from anywhere some face the viewer.
      const face = dir.clone().addScaledVector(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5), 1.5).normalize();
      const up = dir.clone().multiplyScalar(0.55).add(V((rnd() - 0.5) * 0.9, lift, (rnd() - 0.5) * 0.9));
      up.addScaledVector(face, -up.dot(face)).normalize();
      const side = up.clone().cross(face), h = r * size * (0.85 + 0.3 * rnd());
      const base = p.clone().add(V(dir.x * r * 0.62, dir.y * r * 0.62 * squash, dir.z * r * 0.62)).addScaledVector(up, -h * 0.5);
      card(base, up, side, h, h, cells[i % cells.length], { heart, radius, tint: tints[i % tints.length], flip: rnd() < 0.5, ...rest });
    }
  }

  /** Upright cards crossed around a vertical axis, leaning out: tufts, herbs, flower clumps. */
  function tuft(x, y, z, w, h, count, cells, { lean = 0.25, seed = 1, spread = 0.12, tint = 0xffffff, flex = 0.4, shade = 1 } = {}) {
    const rnd = stream(seed * 7.7 + 3), heart = V(x, y - h * 0.25, z);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rnd() * 0.8, k = 0.85 + 0.3 * rnd();
      const out = V(Math.sin(a), 0, Math.cos(a)), side = V(Math.cos(a), 0, -Math.sin(a));
      const up = UP.clone().addScaledVector(out, lean * (0.6 + 0.8 * rnd())).normalize();
      card(V(x, y, z).addScaledVector(out, spread * w), up, side, w * k, h * k, cells[i % cells.length], { heart, radius: h * 0.95, inner: 0.5, tint, flex, shade, flip: rnd() < 0.5 });
    }
  }

  function bake() {
    const g = new THREE.BufferGeometry();
    for (const [name, data, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uvs, 2], ['color', col, 3], ['aGlow', glo, 1], ['aSurf', srf, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(data, n));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }
  return { use, box, slab, lathe, tube, beam, sheet, card, core, cluster, tuft, bake };
}
