// Sculpts the residents of Jerusalem: geometry only, no scene, no randomness.
//
// Everybody is built from the same few tools so the crowd looks like one cast:
//   loft    horizontal rings joined into a smooth tube (torso, legs, sleeves, skirts);
//   patch   a strip that lies on a lofted surface (lapels, plackets, aprons, straps);
//   shell   the head shape pushed outwards by a function (hair, beards, hats, headscarves). Where
//           the function is negative the shell sinks into the head, which gives clean hairlines.
//
// Metres, facing +Z, feet on y = 0. An adult is 1.74 m and a little over seven heads tall; a child
// has its own skeleton (about five and a half heads), not a shrunken adult.
//
// Vertex layout (see ResidentMotion.js for the pose):
//   aBend   how much of the hip (or shoulder), knee (or elbow) and ankle turn a vertex follows, so
//           knees and elbows bend smoothly; w = 1 pins a prop to the ground (trolley, cane)
//   aMat    zone (what it is made of), ambient occlusion, blush, joint * 20 + option (see `maskOf`)
// Joints: 0 torso, 1 head, 2 / 3 thigh / shin at x < 0, 4 / 5 at x > 0, 6 / 7 arm / forearm at x < 0, 8 / 9 at x > 0.

import * as THREE from 'three';

export const ZONE = Object.freeze({
  skin: 1, hair: 2, top: 3, bottom: 4, accent: 5, linen: 6, leather: 7, eye: 8, iris: 9, glint: 10,
  lip: 11, felt: 12, metal: 13, tan: 14, sole: 15, brow: 16, glass: 17,
});

/** Joint heights. The shader holds the same numbers. */
export const SKELETON = Object.freeze({
  adult: { hip: 0.9, knee: 0.485, ankle: 0.085, waist: 1.0, shoulder: 1.395, elbow: 1.125, neck: 1.49, head: 1.612, shoulderX: 0.164 },
  child: { hip: 0.585, knee: 0.315, ankle: 0.065, waist: 0.66, shoulder: 0.93, elbow: 0.745, neck: 0.985, head: 1.095, shoulderX: 0.11 },
});

/** aMat.w = joint * JOINT + option. */
export const JOINT = 20;

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const bump = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
const lerp = (a, b, t) => a + (b - a) * t;

/** Rings [y, rx, rz, cz = 0, cx = 0] (rising y) as a smooth function (y, angle) -> point. Angle 0 is the front. */
function surface(rings, { square = 2.3, wave = null } = {}) {
  const at = (y, k) => {
    let i = 0;
    while (i < rings.length - 2 && y > rings[i + 1][0]) i++;
    const a = rings[i], b = rings[i + 1];
    const t = clamp((y - a[0]) / (b[0] - a[0] || 1));
    const p = rings[Math.max(0, i - 1)], q = rings[Math.min(rings.length - 1, i + 2)];
    const v = (r) => r[k] ?? 0;
    // Monotone-ish Hermite: soft curves without overshoot.
    const h = b[0] - a[0] || 1;
    const m0 = i > 0 ? (v(b) - v(p)) / (b[0] - p[0]) * h : v(b) - v(a);
    const m1 = i < rings.length - 2 ? (v(q) - v(a)) / (q[0] - a[0]) * h : v(b) - v(a);
    const lim = (m) => { const d = v(b) - v(a); return d === 0 ? 0 : clamp(m / d, 0, 2.4) * d; };
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * v(a) + (t3 - 2 * t2 + t) * lim(m0) + (-2 * t3 + 3 * t2) * v(b) + (t3 - t2) * lim(m1);
  };
  const e = 2 / square;
  return (y, a, off = 0) => {
    const s = Math.sin(a), c = Math.cos(a);
    const w = wave ? wave(y, a) : 0;
    const rx = at(y, 1) + off + w, rz = at(y, 2) + off + w;
    return [at(y, 4) + rx * Math.sign(s) * Math.abs(s) ** e, y, at(y, 3) + rz * Math.sign(c) * Math.abs(c) ** e];
  };
}

/** The mesh a loft makes of `surf` (flat between its rows and columns), so patches can lie on what is really drawn. */
function faceted(surf, ys, n) {
  return (y, a, off = 0) => {
    let i = 0;
    while (i < ys.length - 2 && y > ys[i + 1]) i++;
    const v = clamp((y - ys[i]) / (ys[i + 1] - ys[i])), t = (((a / TAU) % 1) + 1) % 1 * n, c = Math.floor(t), u = t - c;
    const P = (yy, k) => surf(yy, (k / n) * TAU);
    const p00 = P(ys[i], c), p10 = P(ys[i], c + 1), p01 = P(ys[i + 1], c), p11 = P(ys[i + 1], c + 1);
    // Same diagonal as loft(): p00 - p11.
    const q = u >= v ? p00.map((_, k) => p00[k] + (p10[k] - p00[k]) * u + (p11[k] - p10[k]) * v) : p00.map((_, k) => p00[k] + (p11[k] - p01[k]) * u + (p01[k] - p00[k]) * v);
    if (!off) return [q[0], y, q[2]];
    const e = 0.12, l = surf(y, a - e), h = surf(y, a + e);
    let nx = -(h[2] - l[2]), nz = h[0] - l[0];
    const d = Math.hypot(nx, nz) || 1;
    return [q[0] + (nx / d) * off, y + (y > ys[ys.length - 1] ? 0 : 0), q[2] + (nz / d) * off];
  };
}

class Sculpt {
  constructor(skeleton, detail) {
    this.k = skeleton;
    this.fine = detail === 0;
    this.pos = []; this.nor = []; this.bend = []; this.mat = []; this.idx = [];
    this.opt = 0;
  }

  n(full, light) { return this.fine ? full : light; }

  _weights(j, x, y) {
    const k = this.k;
    if (j >= 2 && j <= 5) return [smooth(k.hip + 0.05, k.hip - 0.07, y), smooth(k.knee + 0.055, k.knee - 0.055, y), smooth(k.ankle + 0.03, k.ankle - 0.015, y), 0];
    if (j >= 6) return [1, smooth(k.elbow + 0.055, k.elbow - 0.055, y), 0, 0];
    // Cloth hanging below the hips follows the legs.
    if (j === 0 && y < k.hip) return [smooth(k.hip + 0.02, k.hip - 0.2, y), smooth(k.knee + 0.1, k.knee - 0.16, y) * 0.55, 0, 0];
    return [0, 0, 0, 0];
  }

  /** Adds a part. ao / blush: number or (x, y, z) -> 0..1. */
  add(points, faces, { joint = 0, zone, ao = 1, blush = 0, opt = this.opt, ground = false, normals = null }) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    g.setIndex(faces);
    if (normals) g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    else g.computeVertexNormals();
    const N = g.getAttribute('normal').array, base = this.pos.length / 3;
    points.forEach(([x, y, z], i) => {
      this.pos.push(x, y, z);
      const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
      if (l > 1e-6) this.nor.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
      else this.nor.push(0, 1, 0);
      const w = ground ? [0, 0, 0, 1] : this._weights(joint, x, y);
      for (const v of w) this.bend.push(Math.round(v * 255));
      const val = (f) => Math.round(clamp(typeof f === 'function' ? f(x, y, z) : f) * 255);
      this.mat.push(zone, val(ao), val(blush), joint * JOINT + opt);
    });
    for (const i of faces) this.idx.push(base + i);
    g.dispose();
  }

  /** A closed tube over `surf` through heights ys (rising). */
  loft(surf, ys, n, o) {
    const pts = [], idx = [], rows = ys.length;
    for (const y of ys) for (let i = 0; i < n; i++) pts.push(surf(y, (i / n) * TAU));
    for (let r = 0; r < rows - 1; r++) for (let i = 0; i < n; i++) {
      const a = r * n + i, b = r * n + (i + 1) % n;
      idx.push(a, b, b + n, a, b + n, a + n);
    }
    const cap = (row, up) => {
      const c = pts.length, y = ys[row];
      let x = 0, z = 0;
      for (let i = 0; i < n; i++) { x += pts[row * n + i][0] / n; z += pts[row * n + i][2] / n; }
      pts.push([x, y + (up ? o.dome ?? 0 : o.rise ?? 0), z]);
      for (let i = 0; i < n; i++) {
        const a = row * n + i, b = row * n + (i + 1) % n;
        up ? idx.push(a, b, c) : idx.push(b, a, c);
      }
    };
    if (o.bottom !== false) cap(0, false);
    if (o.top !== false) cap(rows - 1, true);
    this.add(pts, idx, o);
  }

  /** A strip lying `lift` above a surface: rows [y, a0, a1, lift]. Its rim tucks in, so it reads as cloth with an edge. */
  patch(surf, rows, cols, o) {
    {
      const step = this.fine ? 0.03 : 0.055;
      if (!this.fine) rows = rows.map((q) => [q[0], q[1], q[2], q[3] + 0.005]);
      const out = [rows[0]];
      for (let i = 1; i < rows.length; i++) {
        const m = Math.max(1, Math.ceil(Math.abs(rows[i][0] - rows[i - 1][0]) / step));
        for (let q = 1; q <= m; q++) out.push(rows[i].map((v, j) => lerp(rows[i - 1][j], v, q / m)));
      }
      rows = out;
    }
    cols = Math.max(cols, ...rows.map((q) => Math.ceil(Math.abs(q[2] - q[1]) / (this.fine ? 0.2 : 0.42))));
    const pts = [], idx = [], C = cols + 3;
    const R = [rows[0], ...rows, rows[rows.length - 1]];
    R.forEach(([y, a0, a1, lift], r) => {
      const rim = r === 0 || r === R.length - 1;
      for (let c = 0; c < C; c++) {
        const t = clamp((c - 1) / cols);
        pts.push(surf(y, lerp(a0, a1, t), rim || c === 0 || c === C - 1 ? -0.004 : lift));
      }
    });
    for (let r = 0; r < R.length - 1; r++) for (let c = 0; c < C - 1; c++) {
      const a = r * C + c;
      idx.push(a, a + 1, a + C + 1, a, a + C + 1, a + C);
    }
    // Rows may run downwards or right to left; keep the outside out.
    const up = rows[rows.length - 1][0] > rows[0][0], right = rows[0][2] + rows[rows.length - 1][2] > rows[0][1] + rows[rows.length - 1][1];
    if (up !== right) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    this.add(pts, idx, o);
  }

  ball(x, y, z, rx, ry, rz, n, o, turn = null) {
    const g = new THREE.SphereGeometry(1, n, Math.max(4, Math.round(n * 0.65))).scale(rx, ry, rz);
    if (turn) g.rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]);
    this.geo(g.translate(x, y, z), o);
  }

  box(x, y, z, w, h, d, o, turn = null) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (turn) g.rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]);
    this.geo(g.translate(x, y, z), o);
  }

  /** A round bar through points. */
  wire(points, r, o, sides = 5) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    this.geo(new THREE.TubeGeometry(curve, (points.length - 1) * this.n(3, 1), r, this.n(sides, 3), false), o);
  }

  geo(g, o) {
    const p = g.getAttribute('position'), pts = [];
    for (let i = 0; i < p.count; i++) pts.push([p.getX(i), p.getY(i), p.getZ(i)]);
    this.add(pts, [...g.index.array], { ...o, normals: g.getAttribute('normal').array });
    g.dispose();
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aBend', new THREE.BufferAttribute(new Uint8Array(this.bend), 4, true));
    g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(this.mat), 4));
    g.setIndex(this.idx);
    return g;
  }
}

// -------------------------------------------------------------------------------------------------
// Head
// -------------------------------------------------------------------------------------------------

/** Head surface point for azimuth `a` (0 = face) and elevation `e`; `s` scales the head. */
function skull({ s, cy, jaw, female, child }) {
  return (a, e) => {
    const ce = Math.max(0, Math.cos(e)), se = Math.sin(e), f = Math.cos(a), sx = Math.sin(a);
    const front = clamp(f * 1.4), low = clamp(-se);
    // The face stays nearly upright down to the chin, the back of the head curves in to the neck.
    const r = low > 0 ? lerp(ce ** 1.05, ce ** (child ? 0.56 : 0.46), front) : ce ** 0.94;
    let x = sx * r * 0.0765, y = se > 0 ? se * 0.121 : se * 0.12, z = f * r * (f > 0 ? 0.09 : 0.103);
    const t = low * low;
    x *= 1 - jaw * smooth(0.25, 1, low) * (0.4 + 0.6 * front);
    if (f > 0) z -= 0.007 * smooth(0.02, 0.09, y) * front; // forehead slopes back a little
    // Soft modelling: brow, sockets, cheeks, muzzle, chin.
    const ax = Math.abs(x);
    if (f > 0) {
      z += 0.0035 * bump(y, 0.027, 0.012) * bump(ax, 0.026, 0.026) * (female || child ? 0.5 : 1);
      z -= 0.0075 * bump(y, 0.004, 0.013) * bump(ax, 0.031, 0.017);
      const cheek = bump(y, -0.032, 0.022) * bump(ax, 0.041, 0.02) * (child ? 1.7 : 1);
      z += 0.005 * cheek; x += Math.sign(x) * 0.0025 * cheek;
      z += 0.005 * bump(y, -0.066, 0.017) * bump(ax, 0, 0.024);
      z += (child ? 0.002 : 0.0055) * bump(y, -0.105, 0.014) * bump(ax, 0, 0.02);
      z -= 0.002 * bump(y, -0.087, 0.006) * bump(ax, 0, 0.018);
    }
    return [x * s, cy + y * s, z * s + 0.012 * s + t * 0.002];
  };
}

function head(b, o = {}) {
  const k = b.k, child = !!o.child, s = child ? 0.98 : 1.045, cy = k.head;
  const P = skull({ s, cy, jaw: o.jaw ?? (o.female ? 0.27 : child ? 0.16 : 0.17), female: o.female, child });
  const nu = b.n(26, 12), nv = b.n(17, 8);
  // Columns are packed more densely on the face than at the back.
  const az = (i, n) => { const t = (i / n) * 2 - 1; return Math.PI * (0.62 * t + 0.38 * t * t * t); };
  const el = (j, n) => { const t = (j / n) * 2 - 1; return (Math.PI / 2) * (0.82 * t + 0.18 * t ** 3); };
  const shell = (fn, opts, NU = nu, NV = nv) => {
    const pts = [], keep = [], idx = [];
    for (let j = 0; j <= NV; j++) for (let i = 0; i < NU; i++) {
      const a = az(i, NU), e = el(j, NV), p = P(a, e);
      const off = fn ? fn({ a, e, x: p[0] / s, y: (p[1] - cy) / s, z: p[2] / s }) : 0;
      const dx = Math.sin(a) * Math.cos(e), dy = Math.sin(e), dz = Math.cos(a) * Math.cos(e);
      const v = typeof off === 'number' ? [off * dx, off * dy, off * dz] : off;
      const d = typeof off === 'number' ? off : 1;
      pts.push([p[0] + v[0] * s, p[1] + v[1] * s, p[2] + v[2] * s]);
      keep.push(d);
    }
    const tri = (p, q, r) => { if (!fn || Math.max(keep[p], keep[q], keep[r]) > -0.0015) idx.push(p, q, r); };
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
      const p = j * NU + i, q = j * NU + (i + 1) % NU;
      tri(p, q, q + NU); tri(p, q + NU, p + NU);
    }
    b.add(pts, idx, { joint: 1, ...opts });
  };
  /** Front face depth at (x, y) relative to the head centre. */
  const face = [];
  for (let j = 0; j <= 60; j++) for (let i = 0; i <= 20; i++) face.push(P((i / 20) * 1.2, (j / 60 - 0.5) * Math.PI));
  const front = (x, y) => {
    let best = 0, d = 1e9;
    const px = Math.abs(x) * s, py = cy + y * s;
    for (const p of face) { const q = (p[0] - px) ** 2 + (p[1] - py) ** 2; if (q < d) { d = q; best = p[2]; } }
    return best;
  };

  // Neck and skin.
  const nr = child ? 0.036 : o.female ? 0.043 : 0.052, base = k.shoulder + (child ? 0.0 : 0.005);
  const neck = surface([[base, nr * 1.28, nr * 1.15, -0.012], [lerp(base, cy, 0.38), nr, nr * 1.02, -0.008], [cy - 0.055 * s, nr * 0.98, nr * 1.08, -0.004]], { square: 2 });
  b.loft(neck, [base, lerp(base, cy, 0.38), cy - 0.055 * s], b.n(12, 7), { joint: 0, zone: ZONE.skin, top: false, bottom: false, ao: (x, y) => lerp(1, 0.55, smooth(base + 0.03, cy - 0.06 * s, y)) });
  shell(null, {
    zone: ZONE.skin,
    ao: (x, y, z) => 1 - 0.45 * smooth(-0.095, -0.125, (y - cy) / s) - (z > 0 ? 0.16 * bump((y - cy) / s, 0.008, 0.012) * bump(Math.abs(x) / s, 0.03, 0.015) : 0),
    blush: (x, y, z) => (z > 0 ? 0.8 * bump((y - cy) / s, -0.034, 0.02) * bump(Math.abs(x) / s, 0.044, 0.018) : 0.1),
  });

  // Nose: a short soft wedge from the bridge to the tip.
  const nz = front(0, -0.004), tip = o.nose ?? (child ? 0.0115 : o.female ? 0.0165 : 0.021);
  const nl = child ? 0.026 : 0.037;
  const noseRings = [[-nl - 0.003, 0.0055, 0.004, 0], [-nl + 0.002, 0.0125, tip * 0.72, 0], [-nl + 0.008, 0.0115, tip, 0], [-nl * 0.45, 0.0078, tip * 0.6, 0], [0.006, 0.006, 0.0035, 0]];
  const nose = surface(noseRings.map(([y, rx, rz]) => [cy + y * s, rx * s * (child || o.female ? 0.86 : 1), rz * s, nz - 0.001]), { square: 2 });
  if (b.fine) b.loft(nose, noseRings.map((r) => cy + r[0] * s), 8, { joint: 1, zone: ZONE.skin, blush: 0.42, ao: (x, y) => 0.72 + 0.28 * smooth(cy - nl * s - 0.004, cy - nl * s + 0.008, y) });
  else b.ball(0, cy - nl * 0.75 * s, nz + 0.002, 0.009 * s, 0.014 * s, tip * 0.8, 5, { joint: 1, zone: ZONE.skin, blush: 0.35 });

  // Eyes: a white almond, iris with a soft glint, a dark upper lid line. Brows follow the ridge.
  for (const sd of [-1, 1]) {
    const ex = sd * 0.0305 * s, ey = cy + 0.003 * s, big = child ? 1.42 : o.female ? 1.32 : 1.2;
    const ez = front(0.0305, 0.003) - 0.0015;
    if (b.fine) {
      const almond = (w, h, lift, zone, cx = 0, cyy = 0, seg = 10, round = 1) => {
        const pts = [[ex + cx, ey + cyy, ez + lift + 0.0014]], idx = [];
        for (let i = 0; i < seg; i++) {
          const a = (i / seg) * TAU, u = Math.cos(a), v = Math.sin(a);
          pts.push([ex + cx + u * w, ey + cyy + Math.sign(v) * Math.abs(v) ** round * h, ez + lift - Math.abs(u * w + cx) * 0.24 * Math.sign(1)]);
          idx.push(0, i + 1, ((i + 1) % seg) + 1);
        }
        b.add(pts, idx, { joint: 1, zone });
      };
      almond(0.0126 * big, 0.0072 * big, 0.0024, ZONE.eye, 0, 0, 12, 1.15);
      almond(0.0066 * big, 0.0068 * big, 0.0035, ZONE.iris, -sd * 0.0006, 0.0003);
      almond(0.0017, 0.0017, 0.0052, ZONE.glint, 0.0021, 0.0024, 5);
      // Upper lid and lashes.
      const lid = [];
      for (let i = 0; i <= 4; i++) { const t = i / 4 * 2 - 1; lid.push([ex + t * 0.0142 * big, ey + (0.0082 * (1 - t * t) - 0.0008 + (t * sd > 0 ? 0.0012 : 0)) * big, ez + 0.0036 - Math.abs(t) * 0.0034]); }
      b.wire(lid, o.female ? 0.0016 : 0.0012, { joint: 1, zone: ZONE.brow }, 4);
      b.wire(lid.map(([x, y, z]) => [x, y + 0.0032, z + 0.0006]), 0.0021, { joint: 1, zone: ZONE.skin, ao: 0.74 }, 4);
      const brow = [];
      for (let i = 0; i <= 3; i++) { const t = i / 3, bx = 0.013 + t * 0.033, by = 0.0258 + 0.0052 * Math.sin(t * 2.2 + 0.25) - 0.001 * (o.elder ? 2 : 0); brow.push([sd * bx * s, cy + by * s, front(bx, by) + 0.0012]); }
      b.wire(brow, o.female || child ? 0.0021 : 0.0033, { joint: 1, zone: ZONE.brow }, 4);
    } else {
      b.box(ex, ey, ez + 0.001, 0.016, 0.009, 0.006, { joint: 1, zone: ZONE.iris });
      b.box(sd * 0.03 * s, cy + 0.025 * s, front(0.03, 0.025), 0.03, 0.006, 0.006, { joint: 1, zone: ZONE.brow });
    }
    // Ears.
    if (!o.covered) {
      const er = P(sd * Math.PI * 0.53, -0.08);
      b.ball(er[0] + sd * 0.003, er[1] - 0.004, er[2], 0.0075 * s, 0.0285 * s, 0.0165 * s, b.n(8, 5), { joint: 1, zone: ZONE.skin, blush: 0.5, ao: 0.92 }, [-0.16, sd * 0.35, 0]);
      if (b.fine) b.ball(er[0] + sd * 0.0085, er[1] - 0.001, er[2] + 0.004, 0.003 * s, 0.016 * s, 0.0085 * s, 6, { joint: 1, zone: ZONE.skin, blush: 0.7, ao: 0.6 }, [-0.16, sd * 0.35, 0]);
    }
  }
  // Mouth: two soft lips with a quiet smile.
  if (b.fine) {
    const mw = (child ? 0.0155 : o.female ? 0.0195 : 0.0215) * s;
    for (const [dy, r] of [[0.0016, 0.0022], [-0.0028, o.female ? 0.0032 : 0.0027]]) {
      const lip = [];
      for (let i = 0; i <= 6; i++) { const t = i / 3 - 1; lip.push([t * mw, cy + (-0.0655 + dy * (1 - t * t) + 0.003 * t * t) * s, front(t * mw, -0.0655) - 0.0002 - r * 0.45 * t * t]); }
      b.wire(lip, r, { joint: 1, zone: ZONE.lip, ao: dy > 0 ? 0.8 : 1, blush: o.female ? 0.6 : 0.1 }, 5);
    }
  }
  const strands = (a, e, amp = 0.0022) => amp * Math.cos(e) * Math.sin(a * 23 + 3 * Math.sin(e * 5)) * Math.sin(a * 9 + 1.3);
  return { P, shell, front, s, cy, strands, nu, nv, more: b.n(8, 2) };
}

/** Hair, beards and head coverings, all shells over the head. (y is relative to the head centre.) */
const HAIR = {
  /** Short hair with a side parting: volume on top, tight at the neck and temples. */
  short(h, o = {}) {
    const line = o.line ?? 0.067;
    h.shell(({ a, e, x, y, z }) => {
      const f = Math.cos(a), edge = lerp(-0.052, line + 0.009 * bump(Math.abs(x), 0.044, 0.014) - 0.004 * bump(x, -0.012, 0.02), smooth(-0.35, 0.5, f));
      const temple = bump(Math.abs(a), 1.32, 0.17) * 0.05; // sideburns
      const in_ = (y - edge + temple) / 0.02;
      const top = smooth(0.02, 0.12, y);
      const part = o.part === false ? 0 : 0.006 * bump(x, 0.03, 0.007) * top * smooth(-0.2, 0.5, f);
      const quiff = 0.011 * smooth(-0.2, 0.09, z) * (1 - smooth(0.075, 0.1, Math.abs(z))) * smooth(0.05, 0.09, y) * (o.quiff ?? 1);
      return clamp(in_ * 0.012, -0.006, 0.007 + 0.013 * top * (o.volume ?? 1)) + (in_ > 0 ? quiff + h.strands(a, e) * (0.4 + top) - part : 0);
    }, { zone: ZONE.hair, ao: (x, y) => 0.7 + 0.3 * smooth(-0.05, 0.06, y - h.cy), ...o.mat }, h.nu + h.more, h.nv + h.more);
  },
  /** Only the fringe round a bald or covered crown. */
  sides(h, o = {}) {
    h.shell(({ a, e, y }) => {
      const f = Math.cos(a), edge = lerp(-0.055, 0.075, smooth(-0.1, 0.45, f));
      const d = Math.min(y - edge + bump(Math.abs(a), 1.34, 0.17) * 0.06, (o.top ?? 0.075) - y);
      return clamp(d * 0.6, -0.006, 0.008) + h.strands(a, e, 0.001);
    }, { zone: ZONE.hair, ...o.mat });
  },
  /** Full beard: `length` metres below the chin. */
  beard(h, { length = 0.03, moustache = true, thick = 0.012, mat } = {}) {
    h.shell(({ a, e, x, y }) => {
      const aa = Math.abs(a), top = lerp(-0.052, -0.004, smooth(0.35, 1.25, aa)); // cheek line up to the sideburn
      let d = Math.min((top - y) / 0.016, (1.55 - aa) / 0.2);
      const mouth = Math.max(0, 1 - ((x / 0.019) ** 2 + ((y + 0.066) / 0.0065) ** 2));
      d = Math.min(d, 1) - mouth * 1.8;
      if (moustache) d = Math.max(d, 1 - Math.hypot((Math.abs(x) - 0.013) / 0.016, (y + 0.0545) / 0.0068) * 1.05);
      if (d <= 0) return Math.max(-0.006, d * thick);
      const down = smooth(-0.075, -0.12, y);
      const t = thick * Math.min(1, d) + h.strands(a, e, 0.0012);
      return [Math.sin(a) * t * (1 - 0.7 * down), -down * length, Math.cos(a) * t + down * length * 0.22];
    }, { zone: ZONE.hair, ao: (x, y) => 0.95 - 0.25 * smooth(h.cy - 0.1, h.cy - 0.16, y), ...mat }, h.nu + h.more, h.nv + h.more);
  },
  moustache(h, mat) {
    h.shell(({ x, y }) => { const d = 1 - Math.hypot((Math.abs(x) - 0.013) / 0.019, (y + 0.054 + Math.abs(x) * 0.12) / 0.0078); return d > 0 ? 0.0065 * Math.sqrt(d) : Math.max(-0.006, d * 0.01); }, { zone: ZONE.hair, ...mat });
  },
  /** Shoulder-length hair with a soft wave, falling behind the shoulders. */
  long(h, b, { length = 0.17, tail = false, bun = false, line = 0.072, mat } = {}) {
    h.shell(({ a, e, x, y, z }) => {
      const f = Math.cos(a), top = smooth(0.02, 0.12, y), frame = smooth(0.2, 0.62, f);
      const edge = lerp(-0.2, line + 0.016 * bump(x, 0.014, 0.018) - 0.02 * smooth(0.02, 0.06, Math.abs(x)), frame);
      const d = (y - edge) / 0.018;
      if (d < 0) return Math.max(-0.006, d * 0.011);
      const part = 0.006 * bump(x, 0.014, 0.006) * top;
      const v = Math.sqrt(clamp(d / 1.6)) * (0.011 + 0.011 * top) + h.strands(a, e, 0.0022) - part;
      const fall = tail || bun ? 0 : smooth(0.0, -0.1, y);
      return [Math.sin(a) * v * (1 + fall * 0.7), Math.sin(e) * v * (1 - fall) - fall * length * smooth(0.75, -0.2, f), f * v * (1 + fall * 0.3)];
    }, { zone: ZONE.hair, ao: (x, y, z) => 0.62 + 0.38 * smooth(-0.1, 0.05, y - h.cy), ...mat }, h.nu + h.more, h.nv + h.more);
    const c = h.cy, s = h.s;
    if (bun) b.ball(0, c + 0.03 * s, -0.115 * s, 0.04 * s, 0.038 * s, 0.034 * s, b.n(10, 6), { joint: 1, zone: ZONE.hair, ...mat });
    if (tail) {
      const pony = surface([[c - 0.2 * s, 0.006, 0.006, -0.112 * s], [c - 0.13 * s, 0.022, 0.018, -0.125 * s], [c - 0.03 * s, 0.026, 0.022, -0.13 * s], [c + 0.03 * s, 0.014, 0.014, -0.108 * s]], { square: 2 });
      b.loft(pony, [-0.2, -0.16, -0.1, -0.03, 0.03].map((y) => c + y * s), b.n(8, 5), { joint: 1, zone: ZONE.hair, ...mat });
    }
  },
  kippah(h, { zone = ZONE.accent, size = 0.052, mat } = {}) {
    h.shell(({ e, a, x, y, z }) => { const r = Math.hypot(x, z + 0.028); return y < 0.05 ? -0.01 : r < size ? 0.0235 : r < size * 1.3 ? 0.008 : -0.006; }, { zone, ...mat });
  },
  /** Headscarf wrapped over the hair, tied low at the nape. */
  tichel(h, b, mat) {
    h.shell(({ a, e, y }) => {
      const f = Math.cos(a), edge = lerp(-0.052, 0.068, smooth(-0.25, 0.55, f)), d = (y - edge) / 0.014;
      if (d < 0) return Math.max(-0.006, d * 0.011);
      const wrap = 0.0024 * Math.cos(e) * Math.sin(e * 17 + a * 1.7 + Math.sin(a * 2) * 2);
      return clamp(d) * (0.018 + 0.016 * smooth(0, 0.11, y) + 0.016 * smooth(0.2, -0.9, f)) + wrap;
    }, { zone: ZONE.accent, ao: (x, y) => 0.75 + 0.25 * smooth(-0.04, 0.05, y - h.cy), ...mat });
    b.ball(0, h.cy - 0.022, -0.118, 0.034, 0.03, 0.026, b.n(9, 5), { joint: 1, zone: ZONE.accent, ...mat });
  },
  /** Hijab: a smooth cap over the crown, framing the face, draped over neck and shoulders. */
  hijab(h, b, mat) {
    h.shell(({ a, e, x, y, z }) => {
      const f = Math.cos(a), sx = Math.abs(Math.sin(a));
      // The face opening is an oval.
      const face = Math.hypot(x / 0.058, (y + 0.022) / 0.088);
      if (f > 0.1 && face < 1) return Math.max(-0.006, (face - 1) * 0.05);
      const rim = f > 0.1 ? smooth(0.97, 1.16, face) : 1;
      return 0.0005 + rim * (0.013 + 0.007 * smooth(0.02, 0.12, y)) + 0.0016 * Math.cos(e) * Math.sin(e * 14 + sx * 7);
    }, { zone: ZONE.accent, ...mat }, h.nu + h.more, h.nv + h.more);
    const y = h.cy, k = b.k;
    const drape = surface([[k.shoulder - 0.115, 0.168, 0.143, 0.012], [k.shoulder - 0.03, 0.172, 0.12, 0.0], [k.shoulder + 0.035, 0.122, 0.095, 0.0], [y - 0.135, 0.082, 0.082, 0.008], [y - 0.075, 0.066, 0.08, 0.01]],
      { square: 2.1, wave: (yy, a) => 0.0045 * Math.sin(a * 7 + yy * 34) * smooth(y - 0.09, k.shoulder - 0.05, yy) });
    // Longer in front than at the sides.
    const fall = (yy, a, q) => { const p = drape(yy, a, q); p[1] -= 0.05 * smooth(k.shoulder + 0.02, k.shoulder - 0.115, yy) * Math.cos(a) ** 2 * (Math.cos(a) > 0 ? 1 : 0.6); return p; };
    b.loft(fall, [k.shoulder - 0.115, k.shoulder - 0.06, k.shoulder - 0.01, k.shoulder + 0.035, y - 0.13, y - 0.075], b.n(20, 10), { joint: 0, zone: ZONE.accent, bottom: false, top: false, ao: (x, yy) => 0.7 + 0.3 * smooth(y - 0.08, y - 0.17, yy), ...mat });
  },
  /** Keffiyeh: cloth over the head falling to the shoulders, held by a black cord. */
  keffiyeh(h, b, mat) {
    h.shell(({ a, e, x, y }) => {
      const f = Math.cos(a), open = smooth(0.15, 0.62, f);
      const edge = lerp(-0.3, 0.062, open), d = (y - edge) / 0.014;
      if (d < 0) return Math.max(-0.006, d * 0.011);
      const fall = smooth(0.0, -0.09, y), v = clamp(d) * (0.018 + 0.012 * smooth(0.02, 0.1, y)) + 0.002 * Math.cos(e) * Math.sin(a * 13);
      return [Math.sin(a) * v * (1 + fall * 1.9), Math.sin(e) * v * (1 - fall) - fall * 0.1, f * v * (1 + fall * 0.8)];
    }, { zone: ZONE.linen, ...mat });
    for (const dy of [0.066, 0.078]) ring(b, h, dy, 0.0245, 0.005, { joint: 1, zone: ZONE.felt, ...mat });
  },
  /** Baseball cap / flat cap. */
  cap(h, b, { zone = ZONE.accent, flat = false, mat } = {}) {
    h.shell(({ a, y, z }) => { const f = Math.cos(a), edge = lerp(0.022, 0.058, smooth(-0.6, 0.8, f)), d = (y - edge) / 0.008; return d < 0 ? -0.006 : clamp(d) * (0.017 + (flat ? 0.013 * smooth(0.0, 0.09, z) + 0.012 * smooth(0.11, 0.06, y) : 0.006 * smooth(0.05, 0.1, y))); }, { zone, ...mat });
    peak(b, h, flat ? 0.028 : 0.062, 0.057, { joint: 1, zone, ...mat });
  },
  /** Brimmed hat: crown + brim. Black felt for the Haredi men, straw or cotton for tourists. */
  hat(h, b, { zone = ZONE.felt, brim = 0.062, crown = 0.118, tilt = 0.05, band = ZONE.leather, soft = 0, y0 = 0.056, mat } = {}) {
    const c = h.cy, y = c + y0, lean = (p) => { const d = p[2] * Math.sin(-tilt); return [p[0], p[1] + d, p[2]]; };
    const wrap = (f) => (yy, a, off) => lean(f(yy, a, off));
    const R = [0.0915, 0.112], top = y + crown;
    const body = surface([[y - 0.004, R[0], R[1], 0.002], [y + crown * 0.55, R[0] * 0.95, R[1] * 0.94, 0.0], [top - 0.012, R[0] * (0.86 - soft), R[1] * (0.88 - soft), 0], [top, R[0] * 0.7, R[1] * 0.74, 0]], { square: 2 });
    const n = b.n(20, 10);
    b.loft(wrap(body), [y - 0.004, y + crown * 0.3, y + crown * 0.6, top - 0.012, top - 0.003, top], n, { joint: 1, zone, dome: soft ? 0.006 : -0.014, bottom: false, ...mat });
    b.loft(wrap((yy, a) => { const p = body(y + 0.008, a, 0.0018); return [p[0], yy, p[2]]; }), [y - 0.002, y + 0.021], n, { joint: 1, zone: band, top: false, bottom: false, ...mat });
    // Brim: a thin disc with a slight snap, solid so it has an edge.
    const pts = [], idx = [];
    const rows = [[0, 0.003], [0.5, 0.001], [1, 0.006], [1, 0.0005], [0.5, -0.0045], [0, -0.0025]];
    for (const [t, dy] of rows) for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, q = body(y, a, brim * t), curl = 0.012 * t * t * Math.sin(a) ** 2 - 0.008 * t * t * Math.max(0, Math.cos(a)) ** 2 - soft * 0.12 * t * t;
      pts.push(lean([q[0], y + dy + curl, q[2]]));
    }
    for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n; i++) { const p = r * n + i, q = r * n + (i + 1) % n; idx.push(p, q + n, q, p, p + n, q + n); }
    b.add(pts, idx, { joint: 1, zone, ...mat });
  },
};

function ring(b, h, y, lift, r, o) {
  const pts = [];
  const n = b.n(12, 7);
  for (let i = 0; i <= n; i++) { const p = h.P((i / n) * TAU, Math.asin(clamp(y / 0.121, -1, 1))), l = Math.hypot(p[0], p[2]) || 1; pts.push([p[0] * (1 + lift / l), p[1], p[2] * (1 + lift / l)]); }
  b.wire(pts, r, o, 5);
}

function peak(b, h, len, y, o) {
  const pts = [], idx = [], n = b.n(8, 4);
  for (const [t, dy] of [[0, 0], [1, 0], [1, -0.004], [0, -0.005]]) for (let i = 0; i <= n; i++) {
    const a = (i / n - 0.5) * 2, p = h.P(a * 0.95, Math.asin(y / 0.121));
    const out = t * len * Math.cos(a * 1.35);
    pts.push([p[0] * 1.17, h.cy + y * h.s - 0.004 + dy - t * 0.014 - 0.006 * a * a, p[2] + 0.016 + out]);
  }
  const C = n + 1;
  for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) { const p = r * C + i; idx.push(p, p + C + 1, p + 1, p, p + C, p + C + 1); }
  
  b.add(pts, idx, o);
}

function glasses(b, h, { dark = false, mat } = {}) {
  if (!b.fine) return;
  for (const sd of [-1, 1]) {
    const x = sd * 0.0315 * h.s, y = h.cy + 0.001, z = h.front(0.031, 0.002) + 0.012;
    const g = new THREE.TorusGeometry(0.0165, 0.0013, 4, 12).scale(1.08, 0.88, 1).rotateY(sd * 0.16);
    b.geo(g.translate(x, y, z), { joint: 1, zone: ZONE.felt, ...mat });
    if (dark) b.geo(new THREE.CircleGeometry(0.0165, 10).scale(1.08, 0.88, 1).rotateY(sd * 0.16).translate(x, y, z), { joint: 1, zone: ZONE.glass, ...mat });
    b.wire([[x + sd * 0.017, y + 0.003, z - 0.004], [sd * 0.08, y + 0.004, 0.03], [sd * 0.081, y - 0.002, 0.0]], 0.0012, { joint: 1, zone: ZONE.felt, ...mat }, 4);
  }
  const z = h.front(0, 0.002) + 0.0125;
  b.wire([[-0.0145, h.cy + 0.003, z], [0, h.cy + 0.006, z + 0.003], [0.0145, h.cy + 0.003, z]], 0.0013, { joint: 1, zone: ZONE.felt, ...mat }, 4);
}

// -------------------------------------------------------------------------------------------------
// Bodies
// -------------------------------------------------------------------------------------------------

/** Torso rings for a build. Hem / waist / chest / shoulders flow into the neck in one surface. */
function torsoRings(k, { female = false, child = false, belly = 0, loose = 0, hem }) {
  if (child) return [[hem ?? 0.56, 0.121 + loose, 0.097 + loose, 0], [0.66, 0.112 + loose, 0.093 + loose, 0.004], [0.78, 0.11 + loose * 0.6, 0.09 + loose, 0.004], [0.875, 0.123 + loose * 0.3, 0.081, 0], [0.92, 0.117, 0.069, -0.003], [0.948, 0.074, 0.056, -0.006], [0.968, 0.047, 0.046, -0.006], [0.98, 0.041, 0.043, -0.006]];
  if (female) return [[hem ?? 0.87, 0.167 + loose, 0.128 + loose, -0.006], [0.96, 0.158 + loose, 0.118 + loose, -0.004], [1.075, 0.124 + loose, 0.098 + loose + belly, 0.0], [1.19, 0.137 + loose * 0.7, 0.112 + loose * 0.5, 0.008], [1.265, 0.155 + loose * 0.4, 0.124, 0.014], [1.345, 0.166, 0.1, 0.004], [1.392, 0.156, 0.078, -0.006], [1.424, 0.112, 0.062, -0.01], [1.449, 0.064, 0.054, -0.01], [1.464, 0.05, 0.05, -0.01]];
  return [[hem ?? 0.86, 0.163 + loose, 0.119 + loose, -0.004], [0.96, 0.157 + loose, 0.118 + loose + belly * 0.7, belly * 0.4], [1.07, 0.147 + loose, 0.11 + loose + belly, belly * 0.6], [1.19, 0.157 + loose * 0.7, 0.117 + loose * 0.5 + belly * 0.4, 0.004], [1.29, 0.18 + loose * 0.3, 0.12, 0.005], [1.355, 0.19, 0.104, 0], [1.398, 0.179, 0.082, -0.008], [1.432, 0.13, 0.068, -0.012], [1.458, 0.078, 0.06, -0.012], [1.476, 0.06, 0.056, -0.012]];
}

const armShade = (k) => (x, y, z) => 0.78 + 0.22 * smooth(k.shoulderX - 0.05, k.shoulderX + 0.02, Math.abs(x));

/** Torso garment; returns its surface so details can be laid on it. */
function torso(b, o) {
  const k = b.k, rings = torsoRings(k, o), y0 = rings[0][0], y1 = o.top ?? rings[rings.length - 1][0];
  if (o.flare) { rings[0] = [y0, ...o.flare, -0.006]; rings.splice(1, 0, [k.hip, rings[1][1] * 1.03 + 0.004, rings[1][2] * 1.06 + 0.004, -0.005]); }
  const fold = o.fold ?? 0.0035;
  const wave = (y, a) => (o.flare ? 0.011 * (y1 / 1.46) * smooth(k.hip, y0, y) * Math.sin(a * 9 + 0.8 * Math.sin(a * 2)) : 0) + fold * smooth(k.waist + 0.12, y0, y) * Math.sin(a * 6 + 1.3 + 2 * Math.sin(a)) + fold * 0.6 * bump(y, k.waist + 0.03, 0.05) * Math.sin(a * 5 + y * 60);
  const s = surface(rings, { square: o.child ? 2.2 : 2.35, wave });
  const long = y0 < k.hip - 0.15, rows = long ? b.n(17, 8) : b.n(12, 6), ys = [];
  for (let i = 0; i <= rows; i++) ys.push(lerp(y0, y1, long ? (i / rows) ** 0.9 : i / rows));
  const n = o.flare ? b.n(36, 14) : b.n(24, 12);
  if (o.top) b.loft((y, a) => s(y, a, -0.0025), [o.top - 0.04, o.top, lerp(o.top, rings[rings.length - 1][0], 0.5), rings[rings.length - 1][0]], n, { joint: 0, zone: ZONE.skin, top: false, bottom: false });
  b.loft(s, ys, n, { joint: 0, zone: o.zone ?? ZONE.top, rise: 0.03, ao: (x, y, z) => (0.8 + 0.2 * smooth(y0 - 0.02, y0 + 0.16, y)) * (1 - 0.3 * smooth(k.shoulderX * 0.82, k.shoulderX, Math.abs(x)) * bump(y, k.shoulder - 0.1, 0.09)) });
  return faceted(s, ys, n);
}

function sleeves(b, o = {}) {
  const k = b.k, c = !!o.child, f = c ? 0.68 : o.female ? 0.87 : 1, r = f * (o.loose ? 1.12 : 1), X = k.shoulderX * (o.female ? 0.92 : 1);
  const top = k.shoulder, el = k.elbow, L = top - el, wrist = el - L * 0.93;
  const cut = o.short ? el + L * 0.2 : wrist + (o.rolled ? L * 0.55 : 0);
  for (const sd of [-1, 1]) {
    const j = sd < 0 ? 6 : 8, X0 = sd * X;
    const rings = [
      [wrist - 0.01, 0.031 * r, 0.029 * r, 0.018, X0 + sd * 0.04 * f], [lerp(wrist, el, 0.5), 0.039 * r, 0.039 * r, 0.008, X0 + sd * 0.037 * f],
      [el, 0.0415 * r, 0.042 * r, 0, X0 + sd * 0.031 * f], [lerp(el, top, 0.5), 0.0455 * r, 0.049 * r, -0.001, X0 + sd * 0.023 * f],
      [top - 0.045 * f, 0.047 * r, 0.054 * r, -0.003, X0 + sd * 0.013 * f], [top - 0.012 * f, 0.041 * r, 0.05 * r, -0.005, X0 + sd * 0.002 * f],
      [top + 0.012 * f, 0.03 * r, 0.041 * r, -0.007, X0 - sd * 0.014 * f], [top + 0.026 * f, 0.012 * r, 0.02 * r, -0.009, X0 - sd * 0.03 * f],
    ];
    const wave = (y, a) => 0.0024 * r * (bump(y, el, 0.06) + bump(y, wrist + 0.03, 0.05)) * Math.sin(y * 170 + a * 2);
    const cloth = surface(rings, { square: 2, wave }), skin = surface(rings.map((q) => [q[0], q[1] * 0.83, q[2] * 0.83, q[3], q[4]]), { square: 2 });
    const n = b.n(11, 6);
    const span = (a, z, m) => Array.from({ length: m + 1 }, (_, i) => lerp(a, z, i / m));
    const zone = o.zone ?? ZONE.top;
    b.loft(cloth, span(cut, top + 0.026 * f, b.n(o.short ? 6 : 11, o.short ? 3 : 5)), n, { joint: j, zone, dome: 0.003, rise: 0.012, ao: armShade(k) });
    if (o.short || o.rolled) {
      b.loft(skin, span(wrist - 0.01, cut + 0.015, b.n(6, 3)), n, { joint: j + 1, zone: ZONE.skin });
      if (o.rolled) b.loft((y, a) => cloth(y, a, 0.0045), [cut - 0.004, cut + 0.014, cut + 0.028], n, { joint: j, zone });
    } else if (b.fine) {
      // A cuff, or a sliver of shirt showing below the jacket sleeve.
      b.loft((y, a) => cloth(Math.max(wrist - 0.01, y), a, o.cuff ? -0.003 : 0.0028), o.cuff ? [wrist - 0.022, wrist] : [cut, cut + 0.026], n, { joint: j + 1, zone: o.cuff ?? zone });
    }
    hand(b, X0 + sd * 0.04 * f, wrist, 0.02, sd, c ? 0.66 : o.female ? 0.86 : 0.97, j + 1);
  }
}

/** A relaxed hand hanging from the wrist: palm, four tapering fingers, thumb forward. */
function hand(b, x, y, z, sd, s, joint) {
  const o = { joint, zone: ZONE.skin, blush: 0.25 };
  const palm = surface([[y - 0.088 * s, 0.0125 * s, 0.034 * s, z + 0.006], [y - 0.055 * s, 0.0155 * s, 0.0375 * s, z + 0.004], [y - 0.02 * s, 0.0165 * s, 0.028 * s, z + 0.001], [y + 0.012, 0.02 * s, 0.0215 * s, z]].map((r) => [...r, x]), { square: 2.3 });
  if (!b.fine) {
    b.loft((yy, a) => { const p = palm(Math.max(yy, y - 0.088 * s), a); return [p[0] - sd * 0.02 * smooth(y - 0.07 * s, y - 0.16 * s, yy), yy, z + (p[2] - z) * (1 - 0.35 * smooth(y - 0.09 * s, y - 0.16 * s, yy))]; }, [y - 0.16 * s, y - 0.085 * s, y - 0.03 * s, y + 0.01], 6, o);
    return;
  }
  b.loft(palm, [y - 0.088 * s, y - 0.055 * s, y - 0.02 * s, y + 0.012], 9, o);
  for (let i = 0; i < 4; i++) {
    const fz = z + 0.004 + (1.5 - i) * 0.0152 * s, l = [0.058, 0.066, 0.062, 0.049][i] * s, r = 0.0092 * s, y0 = y - 0.08 * s, curl = 0.013 + i * 0.0035;
    const f = surface([[y0 - l, r * 0.62, r * 0.66, fz, x - sd * curl * 1.7], [y0 - l * 0.5, r * 0.92, r * 0.95, fz, x - sd * curl * 0.6], [y0, r * 1.05, r * 1.1, fz, x]], { square: 2 });
    b.loft(f, [y0 - l, y0 - l * 0.88, y0 - l * 0.45, y0], 6, { ...o, top: false, rise: -0.003, ao: 0.93 });
  }
  const t = surface([[y - 0.096 * s, 0.0065 * s, 0.007 * s, z + 0.049 * s, x - sd * 0.02 * s], [y - 0.06 * s, 0.0095 * s, 0.0105 * s, z + 0.041 * s, x - sd * 0.012 * s], [y - 0.018 * s, 0.011 * s, 0.013 * s, z + 0.018 * s, x - sd * 0.002]], { square: 2 });
  b.loft(t, [y - 0.096 * s, y - 0.085 * s, y - 0.055 * s, y - 0.018 * s], 6, { ...o, top: false, rise: -0.004 });
}

function legs(b, o = {}) {
  const k = b.k, c = !!o.child, f = c ? 0.68 : o.female ? 0.93 : 1, w = o.width ?? 1, X = c ? 0.056 : o.female ? 0.078 : 0.083;
  const zone = o.zone ?? ZONE.bottom, H = k.hip, K = k.knee, A = k.ankle;
  if (o.pelvis !== false) {
    const p = surface([[H - 0.12 * f, 0.055 * f, 0.055 * f, -0.006], [H - 0.06 * f, 0.13 * f, 0.09 * f, -0.008], [H + 0.03 * f, 0.15 * f, 0.104 * f, -0.006], [k.waist - 0.02, 0.12 * f, 0.085 * f, -0.002]], { square: 2.4 });
    b.loft(p, [H - 0.12 * f, H - 0.06 * f, H + 0.03 * f, k.waist - 0.02], b.n(18, 9), { joint: 0, zone, ao: 0.82 });
  }
  const span = (a, z, m) => Array.from({ length: m + 1 }, (_, i) => lerp(a, z, i / m));
  for (const sd of [-1, 1]) {
    const j = sd < 0 ? 2 : 4, x = sd * X;
    const hem = o.shorts ? K + 0.03 : A - 0.022 * f + (o.crop ?? 0);
    const rings = [
      [A - 0.03 * f, 0.056 * f * w, 0.066 * f * w, 0.008, x * 1.02], [A + 0.05 * f, 0.0515 * f * w, 0.058 * f * w, -0.001, x * 1.02], [lerp(A, K, 0.55), 0.057 * f * w, 0.064 * f * w, -0.011, x * 1.04],
      [K, 0.059 * f * w, 0.064 * f * w, 0.003, x * 1.03], [lerp(K, H, 0.55), 0.077 * f * lerp(1, w, 0.5), 0.082 * f * lerp(1, w, 0.5), 0.003, x], [H - 0.09 * f, 0.085 * f, 0.1 * f, -0.004, x], [H + 0.02 * f, 0.076 * f, 0.094 * f, -0.006, x * 0.95],
    ];
    const wave = (y, a) => 0.003 * f * (bump(y, K - 0.03, 0.05) * Math.sin(y * 120 + a) + 1.5 * bump(y, A + 0.02, 0.05) * Math.sin(y * 150 + a * 2)) * (Math.cos(a) > -0.3 ? 1 : 1.5);
    const cloth = surface(rings, { square: 2.05, wave });
    b.loft(cloth, span(hem, H + 0.02 * f, b.n(13, 6)), b.n(12, 7), { joint: j, zone, rise: 0.02, top: false, ao: (xx, y) => 1 - 0.22 * smooth(H - 0.35 * f, H - 0.1, y) * smooth(X + 0.02, X - 0.07, xx * sd) });
    if (hem > A + 0.02) {
      const sk = surface([[A - 0.03 * f, 0.037 * f, 0.043 * f, 0, x], [A + 0.05 * f, 0.036 * f, 0.041 * f, -0.004, x], [lerp(A, K, 0.62), 0.052 * f, 0.058 * f, -0.013, x], [K, 0.05 * f, 0.055 * f, 0, x], [K + 0.09, 0.057 * f, 0.062 * f, 0, x]], { square: 2 });
      b.loft(sk, span(A - 0.03 * f, Math.min(hem + 0.03, K + 0.09), b.n(8, 4)), b.n(10, 6), { joint: j, zone: o.stocking ?? ZONE.skin, top: false, bottom: false });
      if (o.socks) b.loft((y, a) => sk(y, a, 0.004), [A - 0.02, A + 0.045, A + 0.06], b.n(10, 6), { joint: j, zone: ZONE.linen, top: false, bottom: false });
    }
    shoe(b, x * 1.03, sd, f * (o.female ? 0.95 : 1), o.shoe ?? {}, j + 1);
  }
}

/** Shoe built as rings from heel to toe, on a separate sole. */
function shoe(b, x, sd, s, { zone = ZONE.leather, sole = ZONE.felt, high = 0, chunky = 0, sandal = false } = {}, joint) {
  const n = b.n(10, 6), rows = b.n(7, 4), ankle = b.k.ankle;
  const mk = (h0, prof, z, zone_, cap = {}) => {
    const pts = [], idx = [];
    for (let r = 0; r <= rows; r++) {
      const t = r / rows, [w, h] = prof(t), zz = z(t), out = sd * 0.012 * t * s;
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU, u = Math.sin(a), v = Math.cos(a); pts.push([x + out + Math.sign(u) * Math.abs(u) ** 0.8 * w * s, h0 + (v > 0 ? Math.abs(v) ** 0.85 * h * s : 0), zz * s]); }
    }
    for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) { const p = r * n + i, q = r * n + (i + 1) % n; idx.push(p, p + n, q + n, p, q + n, q); }
    for (const r of [0, rows]) { const c = pts.length; let m = [0, 0, 0]; for (let i = 0; i < n; i++) m = m.map((v, q) => v + pts[r * n + i][q] / n); pts.push(m); for (let i = 0; i < n; i++) { const p = r * n + i, q = r * n + (i + 1) % n; r ? idx.push(p, c, q) : idx.push(p, q, c); } }
    
    b.add(pts, idx, { joint, zone: zone_, ...cap });
  };
  const th = (0.017 + chunky * 0.01) * s;
  const len = (t) => lerp(-0.068, 0.166, 1 - (1 - t) ** 1.25), width = (t) => (0.031 + 0.0135 * bump(t, 0.66, 0.26) - 0.021 * smooth(0.86, 1, t) ** 2 - 0.006 * smooth(0.18, 0, t)) * (1 + chunky * 0.1);
  mk(0, (t) => [width(t) + 0.003, th / s], len, sole);
  if (sandal) {
    mk(th * 0.4, (t) => [width(t) * 0.84, 0.034 * smooth(1.05, 0.55, t) + 0.012], (t) => len(t) * 0.97, ZONE.skin);
    for (const t of [0.25, 0.72]) b.ball(x + sd * 0.012 * t * s, th + 0.018 * s, len(t) * s, 0.044 * s, 0.027 * s, 0.013 * s, b.n(8, 5), { joint, zone });
    return;
  }
  mk(th * 0.5, (t) => [width(t), lerp(0.08 + high, 0.044, smooth(0.22, 0.72, t)) * (1 - 0.45 * smooth(0.88, 1, t) ** 2) - 0.006 * smooth(0.12, 0, t)], len, zone);
  const collar = surface([[ankle - 0.03 * s, 0.036 * s, 0.05 * s, -0.012 * s, x], [ankle + (0.012 + high) * s, 0.037 * s, 0.045 * s, -0.012 * s, x]], { square: 2 });
  b.loft(collar, [ankle - 0.03 * s, ankle + (0.012 + high) * s], n, { joint, zone, bottom: false });
  if (b.fine) for (let i = 0; i < 3; i++) b.box(x + sd * 0.006, th + (0.066 - i * 0.0095) * s, (0.036 + i * 0.02) * s, 0.034 * s, 0.004, 0.006, { joint, zone: chunky ? ZONE.linen : zone }, [0.5, 0, 0]);
}

/** Long skirt / dress / coat skirt: folds deepen toward the hem and it swings with the legs. */
function skirt(b, { hem, from, width = 1, zone = ZONE.bottom, folds = 9, depth = 0.011, back = 0, opt }) {
  const k = b.k, c = k === SKELETON.child, f = c ? 0.68 : 1;
  const waist = from ?? k.waist + 0.03;
  const r = [[hem, 0.208 * f * width, 0.188 * f * width, -0.008 - back], [lerp(hem, k.hip, 0.5), 0.194 * f * lerp(1, width, 0.6), 0.162 * f * lerp(1, width, 0.6), -0.008], [k.hip - 0.02, 0.178 * f, 0.131 * f, -0.007], [waist, 0.141 * f, 0.105 * f, -0.002]];
  const s = surface(r, { square: 2.1, wave: (y, a) => depth * f * smooth(k.hip + 0.02, hem, y) * (Math.sin(a * folds + 0.8 * Math.sin(a * 2)) * 0.75 + 0.35 * Math.sin(a * folds * 1.7 + 2)) });
  const rows = b.n(9, 5), ys = Array.from({ length: rows + 1 }, (_, i) => lerp(hem, waist, i / rows));
  const o = opt == null ? {} : { opt };
  b.loft(s, ys, b.n(folds * 4, 14), { joint: 0, zone, bottom: false, top: false, ao: (x, y, z) => { const a = Math.atan2(x, z); return 0.88 + 0.12 * Math.sin(a * folds + 0.8 * Math.sin(a * 2)) * smooth(k.hip, hem, y); }, ...o });
  // The inside of the hem, dark, so nobody sees through the cloth.
  b.loft((y, a) => s(hem, a, -0.004 - (y - hem) * 0.3), [hem, hem + 0.05], b.n(folds * 2, 10), { joint: 0, zone, bottom: false, ao: 0.3, ...o });
  return s;
}

/** Shirt collar: two leaves folded over the neckline. */
function collar(b, surf, { zone = ZONE.top, open = 0.32, lift = 0.013, opt = 0, tall = 0.028 } = {}) {
  if (!b.fine) return;
  const k = b.k, y = k.shoulder + (k === SKELETON.child ? 0.026 : 0.046);
  if (open > 0.35 && !opt) b.patch(surf, [[y - tall * 2, -0.05, 0.05, 0.0022], [y - 0.004, -open * 1.05, open * 1.05, 0.0022]], 4, { joint: 0, zone: ZONE.skin, ao: 0.9 });
  for (const sd of [-1, 1]) b.patch(surf, [[y + 0.008, sd * open * 0.5, sd * Math.PI, 0.003], [y - tall * 0.45, sd * open * 0.9, sd * Math.PI, lift], [y - tall, sd * open * 1.05, sd * Math.PI, lift * 0.9]], 7, { joint: 0, zone, opt });
}

/** Jacket front: dark lapels either side of a shirt V, and the closing edge below it. */
function jacketFront(b, surf, { shirt = ZONE.linen, zone = ZONE.top, v = 0.26, open = 0.0, hem, tie = 0 }) {
  const k = b.k, top = k.shoulder + 0.05, bottom = k.shoulder - v;
  const w = (y) => lerp(0.05 + open, 0.62, smooth(bottom, top, y)); // half angle of the opening
  const ys = b.fine ? [bottom, lerp(bottom, top, 0.3), lerp(bottom, top, 0.6), lerp(bottom, top, 0.85), top] : [bottom, lerp(bottom, top, 0.6), top];
  b.patch(surf, ys.map((y) => [y, -w(y), w(y), 0.003]), b.n(4, 2), { joint: 0, zone: shirt, opt: 0 });
  if (open > 0) b.patch(surf, [[hem, -open - 0.05, open + 0.05, 0.003], [bottom, -open - 0.05, open + 0.05, 0.003]], 2, { joint: 0, zone: shirt });
  if (tie) b.patch(surf, [[bottom - (open ? 0.12 : -0.01), -0.09, 0.09, 0.008], [lerp(bottom, top, 0.55), -0.075, 0.075, 0.009], [top - 0.012, -0.1, 0.1, 0.009]], 1, { joint: 0, zone: ZONE.felt, opt: tie });
  if (!b.fine) return;
  for (const sd of [-1, 1]) {
    b.patch(surf, [[bottom - 0.012, sd * (0.02 + open), sd * (0.1 + open), 0.008], [lerp(bottom, top, 0.35), sd * w(lerp(bottom, top, 0.35)) * 0.92, sd * (w(lerp(bottom, top, 0.35)) + 0.26), 0.012], [lerp(bottom, top, 0.66), sd * w(lerp(bottom, top, 0.66)) * 0.92, sd * (w(lerp(bottom, top, 0.66)) + 0.36), 0.013], [top - 0.012, sd * w(top) * 0.95, sd * (w(top) + 0.5), 0.011]], 3, { joint: 0, zone, ao: 0.94 });
    b.patch(surf, [[top - 0.03, sd * 0.75, sd * Math.PI, 0.011], [top + 0.006, sd * 0.7, sd * Math.PI, 0.012]], 6, { joint: 0, zone });
    b.patch(surf, [[k.hip + 0.075, sd * 0.62, sd * 1.12, 0.006], [k.hip + 0.1, sd * 0.62, sd * 1.12, 0.006]], 2, { joint: 0, zone }); // pocket flap
  }
  if (!open) {
    b.patch(surf, [[hem, 0.0, 0.05, 0.006], [bottom, 0.0, 0.05, 0.006]], 1, { joint: 0, zone, ao: 0.8 });
    for (let i = 0; i < 3; i++) { const p = surf(bottom - 0.02 - i * 0.085, 0.09, 0.007); b.ball(...p, 0.0075, 0.0075, 0.004, 6, { joint: 0, zone: ZONE.leather }); }
  }
}

function buttons(b, surf, { zone = ZONE.linen, from, to, placket = ZONE.top }) {
  if (!b.fine) return;
  b.patch(surf, [[to, -0.085, 0.085, 0.0035], [from, -0.085, 0.085, 0.0035]], 1, { joint: 0, zone: placket });
  for (let i = 0; i < 5; i++) { const p = surf(lerp(from, to, i / 4.4) - 0.02, 0, 0.005); b.ball(...p, 0.0052, 0.0052, 0.0028, 6, { joint: 0, zone }); }
}

function backpack(b, surf, { zone = ZONE.accent, opt, s = 1 }) {
  const k = b.k, y = k.shoulder - 0.19 * s, z = surf(y, Math.PI)[2];
  const bag = surface([[y - 0.2 * s, 0.115 * s, 0.045 * s, z - 0.055 * s], [y - 0.16 * s, 0.142 * s, 0.075 * s, z - 0.062 * s], [y + 0.06 * s, 0.137 * s, 0.07 * s, z - 0.052 * s], [y + 0.16 * s, 0.105 * s, 0.05 * s, z - 0.036 * s], [y + 0.19 * s, 0.05 * s, 0.03 * s, z - 0.03 * s]], { square: 3.2 });
  b.loft(bag, b.fine ? [-0.2, -0.17, -0.1, 0.0, 0.08, 0.15, 0.19].map((q) => y + q * s) : [-0.2, -0.14, 0.09, 0.19].map((q) => y + q * s), b.n(16, 8), { joint: 0, zone, opt, dome: 0.004 });
  if (b.fine) {
    b.patch(bag, [[y - 0.15 * s, Math.PI - 0.75, Math.PI + 0.75, 0.017], [y - 0.03 * s, Math.PI - 0.72, Math.PI + 0.72, 0.017]], 4, { joint: 0, zone, opt, ao: 0.86 });
    b.wire([[-0.025, y + 0.18 * s, z - 0.02], [0, y + 0.215 * s, z - 0.024], [0.025, y + 0.18 * s, z - 0.02]], 0.0045, { joint: 0, zone: ZONE.leather, opt });
  }
  for (const sd of [-1, 1]) b.patch(surf, [[k.shoulder - 0.27 * s, sd * 0.98, sd * 1.24, 0.01], [k.shoulder - 0.12 * s, sd * 0.62, sd * 0.9, 0.012], [k.shoulder + 0.005, sd * 0.78, sd * 1.12, 0.012], [k.shoulder + 0.03 * s, sd * 1.4, sd * 1.9, 0.011]], 1, { joint: 0, zone: ZONE.leather, opt });
}

/** Cloth shoulder bag on the right hip with its strap across the chest. */
function shoulderBag(b, surf, { zone = ZONE.tan, opt }) {
  const k = b.k, p = surf(k.hip + 0.05, Math.PI * 0.55, 0.045);
  const g = surface([[p[1] - 0.12, 0.034, 0.105, p[2], p[0] + 0.006], [p[1] - 0.05, 0.045, 0.125, p[2], p[0] + 0.01], [p[1] + 0.07, 0.022, 0.108, p[2], p[0]]], { square: 3 });
  b.loft(g, [p[1] - 0.12, p[1] - 0.09, p[1] - 0.03, p[1] + 0.07], b.n(12, 7), { joint: 0, zone, opt, dome: -0.01 });
  if (b.fine) b.patch(g, [[p[1] - 0.05, 0.62, 2.5, 0.006], [p[1] + 0.068, 0.62, 2.5, 0.006]], 4, { joint: 0, zone, opt, ao: 0.88 });
  const strap = (a0, a1, y0, y1) => b.patch(surf, [0, 0.33, 0.66, 1].map((t) => { const a = lerp(a0, a1, t), y = lerp(y0, y1, t); return [y, a - 0.07, a + 0.07, 0.01]; }), 1, { joint: 0, zone, opt, ao: 0.9 });
  strap(1.35, -0.75, k.hip + 0.12, k.shoulder + 0.035);
  strap(1.9, 3.9, k.hip + 0.12, k.shoulder + 0.03);
}

/** Shopping bag in the right hand (moves with the forearm). */
function handBag(b, { zone = ZONE.accent, opt, female = false }) {
  const k = b.k, L = k.shoulder - k.elbow, y = k.elbow - L * 0.93 - 0.095, x = k.shoulderX * (female ? 0.92 : 1) + 0.045, z = 0.03;
  const bag = surface([[y - 0.34, 0.05, 0.12, z, x], [y - 0.28, 0.066, 0.14, z, x], [y - 0.1, 0.045, 0.13, z, x]], { square: 3, wave: (yy, a) => 0.004 * Math.sin(a * 5 + yy * 30) });
  b.loft(bag, [y - 0.34, y - 0.3, y - 0.2, y - 0.1], b.n(12, 7), { joint: 9, zone, opt, dome: -0.02 });
  for (const dx of [-0.02, 0.02]) b.wire([[x + dx * 1.6, y - 0.1, z - 0.07], [x + dx * 0.4, y - 0.012, z - 0.012], [x + dx * 0.4, y - 0.012, z + 0.012], [x + dx * 1.6, y - 0.1, z + 0.07]], 0.0035, { joint: 9, zone, opt }, 4);
}

/** Two-wheeled shopping trolley pulled behind the right hand; stays on the ground. */
function trolley(b, { zone = ZONE.accent, opt }) {
  const x = 0.27, z = -0.5, o = { joint: 0, opt, ground: true };
  const tilt = (f) => (y, a, q) => { const p = f(y, a, q); return [p[0], p[1], p[2] + (p[1] - 0.12) * 0.42]; };
  const bag = surface([[0.14, 0.145, 0.1, z, x], [0.2, 0.16, 0.115, z, x], [0.55, 0.165, 0.115, z, x], [0.64, 0.14, 0.095, z, x]], { square: 3.4 });
  b.loft(tilt(bag), [0.14, 0.18, 0.36, 0.55, 0.61, 0.64], b.n(14, 8), { ...o, zone, dome: 0.012 });
  b.patch(tilt(bag), [[0.5, -3.1, 3.1, 0.008], [0.625, -3.1, 3.1, 0.008]], b.n(12, 6), { ...o, zone, ao: 0.82 });
  for (const sd of [-1, 1]) {
    b.wire([[x + sd * 0.1, 0.1, z + 0.09], [x + sd * 0.1, 0.62, z + 0.31], [x + sd * 0.05, 0.9, z + 0.44]], 0.008, { ...o, zone: ZONE.metal }, 5);
    b.geo(new THREE.CylinderGeometry(0.075, 0.075, 0.025, b.n(12, 7)).rotateZ(Math.PI / 2).translate(x + sd * 0.17, 0.075, z), { ...o, zone: ZONE.felt });
    b.geo(new THREE.CylinderGeometry(0.03, 0.03, 0.03, b.n(8, 5)).rotateZ(Math.PI / 2).translate(x + sd * 0.17, 0.075, z), { ...o, zone: ZONE.metal });
  }
  b.wire([[x - 0.055, 0.9, z + 0.44], [x + 0.055, 0.9, z + 0.44]], 0.012, { ...o, zone: ZONE.leather }, 6);
}

// -------------------------------------------------------------------------------------------------
// The cast
// -------------------------------------------------------------------------------------------------

/** Option numbers. An agent's mask has bit (n - 1) set for each option it wears; HIDE + n shows a part only without it. */
export const OPT = Object.freeze({ glasses: 1, bag: 2, pack: 3, cover: 4, beard: 5, extra: 6, trolley: 7, hair: 8 });
const HIDE = 10;
export const maskOf = (...names) => names.reduce((m, n) => m | (1 << (OPT[n] - 1)), 0);

const opt = (n) => ({ opt: OPT[n] });
const without = (n) => ({ opt: HIDE + OPT[n] });

const CAST = {
  /** Haredi man: long black frock coat over a white shirt, brimmed hat, beard and sidelocks. */
  haredi(b) {
    const h = head(b);
    HAIR.sides(h, { top: 0.07 });
    HAIR.beard(h, { length: 0.055, thick: 0.015 });
    if (b.fine) for (const sd of [-1, 1]) b.wire([[sd * 0.079, h.cy + 0.004, 0.022], [sd * 0.085, h.cy - 0.03, 0.028], [sd * 0.08, h.cy - 0.06, 0.03], [sd * 0.083, h.cy - 0.092, 0.03]], 0.0052, { joint: 1, zone: ZONE.hair }, 5);
    HAIR.hat(h, b, { mat: without('cover') });
    HAIR.kippah(h, { zone: ZONE.felt, size: 0.076, mat: opt('cover') });
    glasses(b, h, { mat: opt('glasses') });
    legs(b, { width: 1.02 });
    const s = torso(b, { hem: 0.52, loose: 0.007, fold: 0.006 });
    jacketFront(b, s, { hem: 0.53, v: 0.24, tie: OPT.extra });
    collar(b, s, { zone: ZONE.linen, open: 0.25, tall: 0.02, lift: 0.009 });
    sleeves(b, { cuff: ZONE.linen });
    handBag(b, { opt: OPT.bag });
  },
  /** Religious-Zionist man: knitted kippah, checked or plain shirt with rolled sleeves, tzitzit, sandals or shoes. */
  dati(b) {
    const h = head(b);
    HAIR.short(h, { quiff: 0.5 });
    HAIR.beard(h, { length: 0.008, thick: 0.007, mat: opt('beard') });
    HAIR.kippah(h, { size: 0.056 });
    glasses(b, h, { mat: opt('glasses') });
    legs(b, { shoe: { zone: ZONE.tan, sole: ZONE.felt } });
    const s = torso(b, { loose: 0.006, hem: 0.85 });
    collar(b, s, { open: 0.42 });
    buttons(b, s, { from: 1.4, to: 0.87 });
    if (b.fine) for (const a of [-0.7, 0.7, 2.5, -2.5]) for (const d of [-0.05, 0.05]) { const p = s(0.87, a + d); b.wire([[p[0], 0.88, p[2]], [p[0] * 1.03, 0.79, p[2] * 1.03], [p[0] * 1.02, 0.7, p[2] * 1.02]], 0.0022, { joint: 0, zone: ZONE.linen }, 3); }
    sleeves(b, { rolled: true });
    backpack(b, s, { opt: OPT.pack });
    handBag(b, { opt: OPT.bag });
  },
  /** Secular man: T-shirt under an open light jacket or on its own, jeans, trainers. */
  man(b) {
    const h = head(b);
    HAIR.short(h, { volume: 1.2, mat: without('cover') });
    HAIR.sides(h, { top: 0.05, mat: opt('cover') });
    HAIR.cap(h, b, { mat: opt('cover') });
    HAIR.beard(h, { length: 0.003, thick: 0.0055, mat: opt('beard') });
    glasses(b, h, { dark: true, mat: opt('glasses') });
    legs(b, { width: 0.98, shoe: { zone: ZONE.linen, sole: ZONE.linen, chunky: 1 } });
    const s = torso(b, { loose: 0.005, top: 1.449 });
    b.patch(s, [[1.434, -Math.PI, Math.PI, 0.004], [1.449, -Math.PI, Math.PI, 0.003]], b.n(16, 8), { joint: 0, zone: ZONE.top, ao: 0.85 });
    sleeves(b, { short: true, loose: true });
    backpack(b, s, { opt: OPT.pack });
    handBag(b, { opt: OPT.bag });
  },
  /** Man in a jacket over a shirt: office workers, older Jerusalemites; flat cap and cane when old. */
  elder(b) {
    const h = head(b, { elder: true, nose: 0.024 });
    HAIR.sides(h, { top: 0.052 });
    HAIR.cap(h, b, { flat: true, zone: ZONE.bottom, mat: without('cover') });
    HAIR.keffiyeh(h, b, opt('cover'));
    HAIR.moustache(h, opt('beard'));
    glasses(b, h, { mat: opt('glasses') });
    legs(b, { width: 1.06 });
    const s = torso(b, { loose: 0.008, belly: 0.022, hem: 0.81 });
    jacketFront(b, s, { hem: 0.82, v: 0.22, open: 0.05 });
    collar(b, s, { zone: ZONE.linen, open: 0.36, lift: 0.01 });
    sleeves(b, { cuff: ZONE.linen });
    trolley(b, { opt: OPT.trolley });
    // Walking stick in the left hand.
    b.wire([[-0.245, 0.0, 0.16], [-0.24, 0.45, 0.12], [-0.235, 0.8, 0.07]], 0.0095, { joint: 0, zone: ZONE.tan, opt: OPT.extra, ground: true }, 6);
    b.wire([[-0.235, 0.8, 0.07], [-0.235, 0.83, 0.05], [-0.235, 0.825, -0.01]], 0.0105, { joint: 0, zone: ZONE.tan, opt: OPT.extra, ground: true }, 6);
  },
  /** Off-duty soldier: olive uniform, boots, folded beret under the shoulder strap, big pack. */
  soldier(b) {
    const h = head(b);
    HAIR.short(h, { volume: 0.35, quiff: 0.2, line: 0.066 });
    glasses(b, h, { mat: opt('glasses') });
    legs(b, { width: 1.1, shoe: { zone: ZONE.tan, sole: ZONE.felt, high: 0.05, chunky: 1 }, crop: 0.045 });
    const s = torso(b, { loose: 0.009, hem: 0.88 });
    collar(b, s, { open: 0.45 });
    buttons(b, s, { from: 1.4, to: 0.9, zone: ZONE.top });
    b.loft((y, a) => s(y, a, 0.007), [0.965, 1.0], b.n(18, 9), { joint: 0, zone: ZONE.tan, top: false, bottom: false });
    if (b.fine) {
      for (const sd of [-1, 1]) b.patch(s, [[1.21, sd * 0.3, sd * 0.82, 0.007], [1.3, sd * 0.3, sd * 0.82, 0.008]], 3, { joint: 0, zone: ZONE.top, ao: 0.9 });
      b.ball(-0.142, 1.437, -0.004, 0.047, 0.012, 0.03, 8, { joint: 0, zone: ZONE.accent }, [0, 0, 0.42]);
    }
    sleeves(b, { rolled: true, loose: true });
    backpack(b, s, { opt: OPT.pack, zone: ZONE.bottom, s: 1.18 });
  },
  /** Tourist: sun hat, short sleeves, shorts, day pack, camera round the neck. */
  tourist(b) {
    const h = head(b);
    HAIR.short(h, { mat: without('cover') });
    HAIR.sides(h, { top: 0.05, mat: opt('cover') });
    HAIR.hat(h, b, { zone: ZONE.linen, brim: 0.058, crown: 0.085, soft: 0.1, band: ZONE.accent, mat: opt('cover') });
    glasses(b, h, { dark: true, mat: opt('glasses') });
    legs(b, { shorts: true, width: 1.1, socks: true, shoe: { zone: ZONE.linen, sole: ZONE.linen, chunky: 1 } });
    const s = torso(b, { loose: 0.008, belly: 0.012 });
    collar(b, s, { open: 0.5 });
    buttons(b, s, { from: 1.4, to: 0.88 });
    sleeves(b, { short: true, loose: true });
    backpack(b, s, { opt: OPT.pack });
    if (b.fine) {
      for (const sd of [-1, 1]) b.patch(s, [[1.17, sd * 0.02, sd * 0.09, 0.007], [1.3, sd * 0.28, sd * 0.36, 0.01], [1.43, sd * 0.85, sd * 1.0, 0.012]], 1, { joint: 0, zone: ZONE.leather, opt: OPT.extra });
      const p = s(1.15, 0, 0.022);
      b.box(...p, 0.09, 0.058, 0.036, { joint: 0, ...opt('extra'), zone: ZONE.felt });
      b.geo(new THREE.CylinderGeometry(0.021, 0.023, 0.036, 10).rotateX(Math.PI / 2).translate(p[0], p[1], p[2] + 0.034), { joint: 0, zone: ZONE.leather, opt: OPT.extra });
    }
  },
  /** Secular woman: blouse, trousers, loose hair or ponytail, shoulder bag. */
  woman(b) {
    const h = head(b, { female: true });
    HAIR.long(h, b, { mat: without('hair') });
    HAIR.long(h, b, { tail: true, mat: opt('hair') });
    glasses(b, h, { dark: true, mat: opt('glasses') });
    legs(b, { female: true, width: 0.9, crop: 0.03, shoe: { zone: ZONE.linen, sole: ZONE.linen } });
    const s = torso(b, { female: true, loose: 0.004, hem: 0.88, fold: 0.005, top: 1.426 });
    b.patch(s, [[1.362, -0.1, 0.1, 0.0022], [1.385, -0.42, 0.42, 0.0022], [1.426, -0.72, 0.72, 0.0022]], 6, { joint: 0, zone: ZONE.skin });
    sleeves(b, { female: true, rolled: true });
    shoulderBag(b, s, { opt: OPT.bag });
  },
  /** Religious woman: long skirt, fitted jacket or cardigan over a light blouse, headscarf, snood or wig. */
  modest(b) {
    const h = head(b, { female: true });
    HAIR.tichel(h, b, without('hair'));
    HAIR.long(h, b, { length: 0.1, mat: opt('hair') });
    glasses(b, h, { mat: opt('glasses') });
    legs(b, { female: true, pelvis: false, zone: ZONE.felt, width: 0.7, shoe: { zone: ZONE.leather } });
    skirt(b, { hem: 0.2 });
    const s = torso(b, { female: true, loose: 0.006, hem: 0.9 });
    jacketFront(b, s, { hem: 0.91, v: 0.24, open: 0.035, shirt: ZONE.linen });
    sleeves(b, { female: true });
    shoulderBag(b, s, { opt: OPT.bag });
    handBag(b, { opt: OPT.pack, female: true });
    trolley(b, { opt: OPT.trolley, zone: ZONE.accent });
  },
  /** Arab woman: hijab and a long plain coat-dress. */
  hijabi(b) {
    const h = head(b, { female: true, covered: true });
    HAIR.hijab(h, b);
    legs(b, { female: true, pelvis: false, zone: ZONE.felt, width: 0.7, shoe: { zone: ZONE.leather } });
    const s = torso(b, { female: true, loose: 0.013, hem: 0.085, flare: [0.215, 0.195] });
    buttons(b, s, { from: 1.28, to: 0.96, zone: ZONE.leather });
    sleeves(b, { female: true, loose: true });
    shoulderBag(b, s, { opt: OPT.bag });
    handBag(b, { opt: OPT.pack, female: true });
  },
  /** Boy: T-shirt or white shirt, kippah or cap, school bag. */
  boy(b) {
    const h = head(b, { child: true });
    HAIR.short(h, { quiff: 0.8 });
    HAIR.kippah(h, { size: 0.06, mat: opt('cover') });
    glasses(b, h, { mat: opt('glasses') });
    legs(b, { child: true, width: 1.05, shoe: { zone: ZONE.tan, sole: ZONE.linen, chunky: 1 } });
    const s = torso(b, { child: true, loose: 0.006, hem: 0.55 });
    collar(b, s, { open: 0.45, tall: 0.022, lift: 0.009 });
    buttons(b, s, { from: 0.93, to: 0.57 });
    sleeves(b, { child: true, short: true, loose: true });
    backpack(b, s, { opt: OPT.pack, s: 0.72 });
  },
  /** Girl: dress with a full skirt over leggings, long hair or ponytail. */
  girl(b) {
    const h = head(b, { child: true });
    HAIR.long(h, b, { length: 0.12, mat: without('hair') });
    HAIR.long(h, b, { tail: true, mat: opt('hair') });
    legs(b, { child: true, pelvis: false, zone: ZONE.linen, width: 0.8, shoe: { zone: ZONE.tan, sole: ZONE.linen } });
    const s = torso(b, { child: true, loose: 0.003, hem: 0.33, flare: [0.17, 0.155] });
    collar(b, s, { zone: ZONE.linen, open: 0.4, tall: 0.026, lift: 0.009 });
    sleeves(b, { child: true });
    backpack(b, s, { opt: OPT.pack, s: 0.72 });
  },
  /** Market vendor: rolled sleeves, apron with a pocket, cap or kippah. */
  vendor(b) {
    const h = head(b);
    HAIR.short(h, { volume: 0.7, mat: without('cover') });
    HAIR.sides(h, { top: 0.05, mat: opt('cover') });
    HAIR.cap(h, b, { mat: opt('cover') });
    HAIR.kippah(h, { zone: ZONE.felt, size: 0.062, mat: opt('extra') });
    HAIR.beard(h, { length: 0.012, thick: 0.009, mat: opt('beard') });
    HAIR.moustache(h, without('beard'));
    glasses(b, h, { mat: opt('glasses') });
    legs(b, { shoe: { zone: ZONE.leather, chunky: 1 } });
    const s = torso(b, { loose: 0.008, belly: 0.02 });
    collar(b, s, { open: 0.42 });
    sleeves(b, { rolled: true });
    b.patch(s, [[0.87, -1.25, 1.25, 0.012], [1.05, -1.25, 1.25, 0.011], [1.12, -0.95, 0.95, 0.011], [1.32, -0.55, 0.55, 0.011]], b.n(8, 4), { joint: 0, zone: ZONE.accent });
    const low = surface([[0.55, 0.186, 0.17, 0.012], [0.88, 0.186, 0.142, 0.004]], { square: 2.3, wave: (y, a) => 0.006 * Math.sin(a * 6) * smooth(0.88, 0.55, y) });
    b.patch(low, [[0.55, -1.2, 1.2, 0.006], [0.7, -1.23, 1.23, 0.006], [0.88, -1.25, 1.25, 0.006]], b.n(8, 4), { joint: 0, zone: ZONE.accent });
    b.patch(low, [[0.74, -0.42, 0.42, 0.012], [0.86, -0.42, 0.42, 0.012]], 3, { joint: 0, zone: ZONE.accent, ao: 0.8 });
    for (const sd of [-1, 1]) b.patch(s, [[1.31, sd * 0.42, sd * 0.54, 0.011], [1.4, sd * 0.72, sd * 0.9, 0.012], [1.445, sd * 1.5, sd * 1.8, 0.011]], 1, { joint: 0, zone: ZONE.accent });
  },
};

export const CAST_NAMES = Object.freeze(Object.keys(CAST));
export const isChild = (name) => name === 'boy' || name === 'girl';

/** Geometry of one member of the cast. detail 0 = close up, 1 = the light version for the middle distance. */
export function residentGeometry(name, detail = 0) {
  const b = new Sculpt(isChild(name) ? SKELETON.child : SKELETON.adult, detail);
  CAST[name](b);
  return b.build();
}
