// Street vehicles as geometry: hatchback, sedan, van, city bus, and a light stand-in for the distance.
//
// Bodies are lofted: cross-sections from nose to tail with a rounded shoulder, sides that lean in
// towards the roof and real wheel arches, so light rolls over the panels. All face -Z with the
// wheels on y = 0. White body parts take the instance colour.
//
// Vertex layout, 40 bytes: position, normal, color and aMat (Uint8 x4) = part, light, roughness, metalness.
// part: 0 body paint, 1 tyre, 2 glass, 3 lens / lit glass, 4 alloy, 5 trim, 6 plate, 7 taxi sign (drawn on taxis only).
// light: 0 none, 1 headlight, 2 tail light, 3 lit window.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const VEHICLE_ATTRIBUTES = ['position', 'normal', 'color', 'aMat'];

const KIND = {
  body: [0, 0.3, 0.12], tyre: [1, 0.92, 0], glass: [2, 0.07, 0.35], lens: [3, 0.12, 0.2],
  alloy: [4, 0.3, 0.85], trim: [5, 0.72, 0], plate: [6, 0.5, 0], taxi: [7, 0.4, 0],
};
const BODY = 0xffffff, GLASS = 0x11161b, DARK = 0x17181a, TYRE = 0x161616, ALLOY = 0xb9bec3, PLATE = 0xe3b414;

export function tint(geo, hex, kind = 'body', light = 0) {
  if (geo.getAttribute('uv')) geo.deleteAttribute('uv');
  const c = new THREE.Color(hex), [part, rough, metal] = KIND[kind], n = geo.getAttribute('position').count;
  const col = new Float32Array(n * 3), mat = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    c.toArray(col, i * 3);
    mat.set([part, light, Math.round(rough * 255), Math.round(metal * 255)], i * 4);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aMat', new THREE.BufferAttribute(mat, 4));
  return geo;
}

export const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x) => Math.max(0, Math.min(1, x));
const mirror = (f) => [1, -1].flatMap((s) => f(s));

/** Smooth curve through [[z, value], ...] (rising z). */
function curve(pts) {
  return (z) => {
    let i = 0;
    while (i < pts.length - 2 && z > pts[i + 1][0]) i++;
    const [za, a] = pts[i], [zb, b] = pts[i + 1], h = zb - za, t = clamp((z - za) / h);
    const s = (k) => (pts[k + 1][1] - pts[k][1]) / (pts[k + 1][0] - pts[k][0]);
    // Monotone tangents: rounded, but never beyond the given points.
    const m = (k) => { if (k <= 0 || k >= pts.length - 1) return k <= 0 ? s(0) : s(pts.length - 2); const p = s(k - 1), q = s(k); return p * q <= 0 ? 0 : (2 * p * q) / (p + q); };
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * h * m(i) + (-2 * t3 + 3 * t2) * b + (t3 - t2) * h * m(i + 1);
  };
}

/** Skins open cross-sections: rows of equal length, each running from the right sill over the top to the left. */
export function skin(rows, { caps = true } = {}) {
  const pos = [], idx = [], n = rows[0].length;
  for (const r of rows) for (const p of r) pos.push(...p);
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n - 1; i++) {
    const a = r * n + i, b = a + 1;
    idx.push(a, b, b + n, a, b + n, a + n);
  }
  if (caps) for (const r of [0, rows.length - 1]) {
    const base = pos.length / 3; // its own vertices, for a crisp edge
    let c = [0, 0, 0];
    for (const p of rows[r]) { pos.push(...p); c = c.map((v, k) => v + p[k] / n); }
    pos.push(...c);
    for (let i = 0; i < n; i++) { const a = base + i, b = base + (i + 1) % n; r ? idx.push(a, b, base + n) : idx.push(b, a, base + n); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const spread = (list, step) => list.flatMap((z, i) => {
  if (i === list.length - 1) return [z];
  const m = Math.max(1, Math.round((list[i + 1] - z) / step));
  return Array.from({ length: m }, (_, k) => lerp(z, list[i + 1], k / m));
});

/** Lower body. top(z), half(z), sill; `wheels` = axle positions, R = arch radius, cy = axle height. */
function shell({ z0, z1, top, half, sill, wheels, R, cy, step = 0.24, shoulder = 0.1, tuck = 0.05 }) {
  const arcs = wheels.flatMap((w) => [-1, -0.8, -0.42, 0, 0.42, 0.8, 1].map((k) => w + k * R));
  const zs = [...new Set(spread([z0, z0 + 0.05, z0 + 0.18, ...arcs, z1 - 0.16, z1 - 0.045, z1].sort((a, b) => a - b), step).map((z) => +z.toFixed(4)))];
  const low = (z) => { let y = sill; for (const w of wheels) { const d = Math.abs(z - w); if (d < R) y = Math.max(y, cy + Math.sqrt(R * R - d * d)); } return y; };
  const flare = (z) => Math.max(...wheels.map((w) => Math.exp(-(((z - w) / (R * 1.05)) ** 4)))) * 0.022;
  const rows = zs.map((z) => {
    const T = top(z), W = half(z), L = Math.min(low(z), T - 0.05), f = flare(z), mid = lerp(L, T, 0.42);
    // Right half, bottom to top: tucked sill, door skin, crease, rounded shoulder, crown.
    const side = [
      [W - tuck * (L > sill + 0.01 ? 0 : 1) + f, L], [W + f, Math.max(L + 0.015, lerp(L, mid, 0.45))], [W + 0.008 + f * 0.6, Math.max(L + 0.03, mid)],
      [W - 0.012, T - shoulder * 0.75], [W - shoulder * 0.42, T - shoulder * 0.2], [W - shoulder * 1.25, T], [W * 0.45, T + 0.018],
    ];
    return [...side.map(([x, y]) => [x, y, z]), ...side.reverse().map(([x, y]) => [-x, y, z])];
  });
  return skin(rows);
}

/** Glasshouse: stations [z, base y, roof y, half width at base, half width at roof]. Returns glass, roof and pillars. */
function cabin(st, { roofFrom, roofTo, pillars, frame = BODY, roofLift = 0.012 }) {
  const row = ([z, b, t, wb, wt]) => { const h = t - b, r = Math.min(0.08, h * 0.35); const half = [[wb, b], [lerp(wb, wt, 0.5) + 0.012, lerp(b, t, 0.5)], [wt + 0.01, t - r], [wt - r * 0.55, t - r * 0.22], [wt * 0.55, t + (h > 0.1 ? 0.012 : 0)]]; return [...half.map(([x, y]) => [x, y, z]), ...half.reverse().map(([x, y]) => [-x, y, z])]; };
  const at = (z) => { let i = 0; while (i < st.length - 2 && z > st[i + 1][0]) i++; const a = st[i], b = st[i + 1], t = clamp((z - a[0]) / (b[0] - a[0])); return a.map((v, k) => lerp(v, b[k], t)); };
  const out = [tint(skin(st.map(row), { caps: false }), GLASS, 'glass')];
  // Roof panel: the crown of the same sections, slightly proud, folding down over the side windows.
  const crown = (z) => { const r = row(at(z)); return [[r[2][0] + 0.006, r[2][1] - 0.005, z], ...r.slice(2, 8).map(([x, y]) => [x * 1.004, y + roofLift, z]), [r[7][0] - 0.006, r[7][1] - 0.005, z]]; };
  out.push(tint(skin(spread([roofFrom, ...st.map((q) => q[0]).filter((z) => z > roofFrom + 0.05 && z < roofTo - 0.05), roofTo], 0.4).map(crown), { caps: false }), frame));
  // Pillars and window line lie on the glass.
  const bar = (za, zb, w, hex, kind) => mirror((s) => {
    const pts = [];
    for (const k of [0, 0.5, 1]) { // from the belt to the roof
      const z = lerp(za, zb, k), a = at(z), b = at(z + w), y = (q) => lerp(q[1], q[2] - 0.07, k), x = (q) => lerp(q[3], q[4] + 0.01, k) + 0.012 + 0.012 * Math.sin(k * Math.PI);
      pts.push([[s * x(a), y(a), z], [s * x(b), y(b), z + w]]);
    }
    const rows = s > 0 ? pts.map((p) => p) : pts.map((p) => [p[1], p[0]]);
    return [tint(skin(rows.map((r) => r).reverse(), { caps: false }), hex, kind)];
  });
  for (const [za, zb, w, painted] of pillars) out.push(...bar(za, zb, w, painted ? frame : DARK, painted ? 'body' : 'trim'));
  return out;
}

/** A turned wheel: tyre, rim, ten-spoke face (alternate segments) and hub. s = +1 right, -1 left. */
function wheel(s, face, z, r, w, seg = 20, spokes = true) {
  const prof = [[r - 0.1, -w, TYRE, 'tyre'], [r - 0.02, -w + 0.01, TYRE, 'tyre'], [r, -w + 0.05, TYRE, 'tyre'], [r, -0.035, TYRE, 'tyre'], [r - 0.022, 0, TYRE, 'tyre'], [r * 0.7, -0.004, ALLOY, 'alloy'], [r * 0.655, -0.026, ALLOY, 'alloy'], [r * 0.2, -0.012, ALLOY, 'alloy'], [0.001, -0.002, ALLOY, 'alloy']];
  const pos = [], col = [], mat = [], idx = [], c = new THREE.Color();
  for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < seg; i++) {
    const dish = k === 6 && spokes, gap = dish && i % 4 >= 2;
    const [hex, kind] = gap ? [0x1b1c1e, 'trim'] : k < 4 ? [TYRE, 'tyre'] : [ALLOY, 'alloy'];
    const [part, rough, metal] = KIND[kind], base = pos.length / 3;
    c.setHex(hex);
    for (const [q, j] of [[k, i], [k, i + 1], [k + 1, i + 1], [k + 1, i]]) {
      const a = (j / seg) * Math.PI * 2, [rr, x] = prof[q];
      pos.push(s * (face + x - (gap ? 0.022 : 0)), r + rr * Math.cos(a), z + rr * Math.sin(a));
      col.push(c.r, c.g, c.b);
      mat.push(part, 0, Math.round(rough * 255), Math.round(metal * 255));
    }
    idx.push(...(s > 0 ? [base, base + 1, base + 2, base, base + 2, base + 3] : [base, base + 2, base + 1, base, base + 3, base + 2]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(mat), 4));
  return g;
}

const wheels = (face, zs, r, w, seg, spokes) => zs.flatMap((z) => mirror((s) => [wheel(s, face, z, r, w, seg, spokes)]));

/** Almond lamp swept round the corner of the body. */
function lamp(x, y, z, w, h, d, sweep) {
  return new THREE.SphereGeometry(0.5, 10, 6).scale(w, h, d).rotateY(sweep).translate(x, y, z);
}

function plate(y, z, out) {
  return [
    tint(box(0.52, 0.115, 0.02, 0, y, z), PLATE, 'plate'),
    tint(box(0.05, 0.1, 0.006, -0.225 * -out, y, z + out * 0.011), 0x1f4e9a, 'plate'),
    ...[-0.13, -0.075, 0, 0.055, 0.13, 0.185].map((x) => tint(box(0.032, 0.062, 0.006, x, y, z + out * 0.011), 0x15130c, 'plate')),
  ];
}

/** Everything a car has besides its outline: arches, bumpers, lamps, mirrors, handles, plates. */
function fittings({ z0, z1, W, axles, r, face, hood, tail, belt, mirrorZ, doors, R }) {
  return [
    // Dark inside the arches and under the floor.
    ...axles.map((z) => tint(box(W * 1.72, 0.5, R * 1.86, 0, r + 0.12, z), 0x0b0b0c, 'trim')),
    tint(box(W * 1.7, 0.12, z1 - z0 - 0.5, 0, 0.23, (z0 + z1) / 2), 0x0e0f10, 'trim'),
    ...wheels(face, axles, r, 0.2, 20),
    // Front: slim upper grille, wide intake, chin.
    tint(box(0.82, 0.05, 0.05, 0, hood - 0.14, z0 + 0.012), 0x0e0f11, 'trim'),
    tint(box(1.02, 0.14, 0.06, 0, 0.355, z0 + 0.012), 0x0d0e10, 'trim'),
    tint(box(1.0, 0.012, 0.064, 0, 0.355, z0 + 0.01), 0x34363a, 'trim'),
    tint(box(0.1, 0.05, 0.02, 0, hood - 0.14, z0 - 0.018), ALLOY, 'alloy'),
    ...mirror((s) => [
      tint(lamp(s * (W - 0.255), hood - 0.115, z0 + 0.145, 0.42, 0.12, 0.17, -s * 0.52), 0xf2f1ea, 'lens', 1),
      tint(lamp(s * (W - 0.25), 0.35, z0 + 0.09, 0.12, 0.07, 0.1, -s * 0.5), 0xc9c8c0, 'lens'),
      // Mirrors on short stalks.
      tint(new THREE.SphereGeometry(0.5, 8, 6).scale(0.15, 0.125, 0.12).translate(s * (W + 0.065), belt + 0.075, mirrorZ), BODY),
      tint(box(0.1, 0.03, 0.05, s * (W - 0.01), belt + 0.03, mirrorZ), DARK, 'trim'),
      // Tail lamps wrap the corner.
      tint(lamp(s * (W - 0.2), tail - 0.18, z1 - 0.1, 0.36, 0.17, 0.16, s * 0.5), 0x8e1512, 'lens', 2),
      ...doors.map((z) => tint(box(0.022, 0.022, 0.15, s * (W + 0.012), belt - 0.13, z), DARK, 'trim')),
      // Door gaps.
      ...doors.map((z) => tint(box(0.006, belt - 0.42, 0.012, s * (W + 0.008), 0.36 + (belt - 0.42) / 2, z + 0.12), 0x1c1d1f, 'trim')),
      tint(box(0.02, 0.05, 1.7, s * (W - 0.018), 0.3, 0), DARK, 'trim'),
    ]),
    tint(box(1.1, 0.12, 0.05, 0, 0.35, z1 - 0.0), 0x111214, 'trim'),
    ...plate(0.47, z0 - 0.035, -1), ...plate(tail - 0.31, z1 + 0.018, 1),
  ];
}

/** Rounded nose and tail in plan view. */
const plan = (z0, z1, W, nose = 0.17, rear = 0.12) => curve([[z0, W - nose * 1.9], [z0 + 0.05, W - nose * 1.15], [z0 + 0.18, W - nose * 0.5], [z0 + 0.55, W - 0.02], [(z0 + z1) / 2, W], [z1 - 0.5, W - 0.02], [z1 - 0.16, W - rear * 0.5], [z1 - 0.045, W - rear * 1.1], [z1, W - rear * 1.8]]);

const taxiSign = (y, z) => [
  tint(box(0.42, 0.11, 0.17, 0, y, z), 0xd9b23c, 'taxi', 3),
  tint(box(0.26, 0.05, 0.176, 0, y, z), 0x15130c, 'taxi'),
];

/** Small hatchback, 3.95 m. */
export function hatchGeometry() {
  const z0 = -1.95, z1 = 1.95, W = 0.86, axles = [-1.24, 1.26], r = 0.305, R = 0.375;
  return mergeGeometries([
    tint(shell({ z0, z1, sill: 0.22, wheels: axles, R, cy: r, top: curve([[z0, 0.6], [z0 + 0.1, 0.72], [z0 + 0.5, 0.82], [-0.85, 0.93], [0.3, 0.96], [1.5, 0.99], [z1 - 0.06, 0.96], [z1, 0.84]]), half: plan(z0, z1, W) }), BODY),
    ...cabin([[-1.12, 0.88, 0.9, 0.7, 0.66], [-0.72, 0.92, 1.18, 0.735, 0.63], [-0.36, 0.93, 1.4, 0.75, 0.6], [0.2, 0.94, 1.465, 0.76, 0.61], [0.95, 0.95, 1.445, 0.755, 0.6], [1.5, 0.96, 1.36, 0.72, 0.56], [1.84, 0.96, 0.98, 0.66, 0.6]],
      { roofFrom: -0.38, roofTo: 1.6, pillars: [[-1.0, -0.38, 0.075, true], [0.22, 0.26, 0.09, false], [1.12, 1.16, 0.34, true]] }),
    ...fittings({ z0, z1, W, axles, r, R, face: 0.85, hood: 0.8, tail: 0.98, belt: 0.95, mirrorZ: -0.62, doors: [0.05] }),
    ...taxiSign(1.53, 0.1),
  ], false);
}

/** Family sedan, 4.5 m; also the white taxi. */
export function sedanGeometry() {
  const z0 = -2.25, z1 = 2.25, W = 0.89, axles = [-1.4, 1.36], r = 0.32, R = 0.392;
  return mergeGeometries([
    tint(shell({ z0, z1, sill: 0.22, wheels: axles, R, cy: r, top: curve([[z0, 0.6], [z0 + 0.1, 0.7], [z0 + 0.55, 0.8], [-0.95, 0.91], [0.3, 0.94], [1.5, 0.97], [z1 - 0.12, 0.96], [z1, 0.82]]), half: plan(z0, z1, W) }), BODY),
    ...cabin([[-1.22, 0.87, 0.89, 0.72, 0.68], [-0.8, 0.9, 1.16, 0.755, 0.64], [-0.4, 0.92, 1.37, 0.775, 0.6], [0.2, 0.93, 1.435, 0.78, 0.61], [0.85, 0.94, 1.39, 0.77, 0.59], [1.35, 0.95, 1.18, 0.73, 0.6], [1.78, 0.95, 0.965, 0.68, 0.64]],
      { roofFrom: -0.42, roofTo: 0.98, pillars: [[-1.08, -0.42, 0.075, true], [0.2, 0.24, 0.09, false], [1.28, 0.92, 0.16, true]] }),
    ...fittings({ z0, z1, W, axles, r, R, face: 0.88, hood: 0.78, tail: 0.96, belt: 0.93, mirrorZ: -0.7, doors: [0.02, 0.92] }),
    ...taxiSign(1.5, 0.1),
  ], false);
}

/** Delivery van, 5.3 m, tall box with a short sloping nose. */
export function vanGeometry() {
  const z0 = -2.65, z1 = 2.65, W = 0.96, axles = [-1.72, 1.58], r = 0.34, R = 0.42, belt = 1.12;
  const roof = curve([[-1.4, 1.98], [-0.6, 2.05], [1.6, 2.05], [2.6, 2.0]]);
  const wall = (z) => { const T = roof(z), h = [[W - 0.01, 0.95], [W, 1.3], [W - 0.02, T - 0.3], [W - 0.07, T - 0.09], [W - 0.18, T - 0.01], [W * 0.4, T + 0.012]]; return [...h.map(([x, y]) => [x, y, z]), ...h.reverse().map(([x, y]) => [-x, y, z])]; };
  return mergeGeometries([
    tint(shell({ z0, z1, sill: 0.27, wheels: axles, R, cy: r, shoulder: 0.08, step: 0.34, top: curve([[z0, 0.72], [z0 + 0.12, 0.9], [z0 + 0.6, 1.04], [-1.55, 1.15], [0, 1.16], [z1, 1.16]]), half: plan(z0, z1, W, 0.15, 0.03) }), BODY),
    tint(skin(spread([-0.42, 2.62], 0.8).map(wall)), BODY),
    ...cabin([[-2.12, 1.02, 1.04, 0.79, 0.76], [-1.75, 1.08, 1.45, 0.86, 0.76], [-1.35, 1.1, 1.84, 0.9, 0.78], [-1.05, 1.1, 1.99, 0.92, 0.8], [-0.4, 1.1, 2.045, 0.935, 0.82]],
      { roofFrom: -1.32, roofTo: -0.4, pillars: [[-1.98, -1.34, 0.09, true], [-0.52, -0.52, 0.12, true]] }),
    ...fittings({ z0, z1, W, axles, r, R, face: 0.95, hood: 0.98, tail: 1.28, belt, mirrorZ: -1.52, doors: [-0.62] }),
    ...mirror((s) => [tint(box(0.012, 0.03, 1.9, s * (W + 0.004), 1.38, 1.15), 0x3a3c40, 'trim'), tint(box(0.05, 0.05, 2.6, s * (W + 0.002), 0.62, -0.05), DARK, 'trim')]),
    tint(box(0.014, 1.3, 0.012, 0, 1.28, 2.655), 0x232527, 'trim'),
    ...mirror((s) => [tint(box(0.52, 0.42, 0.012, s * 0.36, 1.62, 2.63), GLASS, 'glass')]),
  ], false);
}

/** City bus in the green and white of Jerusalem's lines, 11 m, low floor. */
export function busGeometry() {
  const z0 = -5.5, z1 = 5.5, W = 1.24, axles = [-2.85, 2.75], r = 0.47, R = 0.58, GREEN = 0x3c7a4c, WHITE = 0xe9e7df;
  const nose = (z) => 0.1 * clamp(1 - (z - z0) / 0.35) ** 2 + 0.07 * clamp(1 - (z1 - z) / 0.25) ** 2;
  const stations = spread([z0, z0 + 0.06, z0 + 0.18, z0 + 0.4, z1 - 0.25, z1 - 0.08, z1], 1.6);
  const upper = (z) => { const n = nose(z), h = [[W - n, 1.02], [W - n * 0.9, 1.5], [W - 0.012 - n, 2.45], [W - 0.05 - n, 2.72], [W - 0.17 - n, 2.86], [W * 0.5, 2.9]]; return [...h.map(([x, y]) => [x, y, z]), ...h.reverse().map(([x, y]) => [-x, y, z])]; };
  const windows = [[-4.05, -3.0], [-2.92, -1.72], [-0.42, 0.78], [0.86, 2.0], [3.32, 4.3], [4.38, 5.1]], doors = [[-5.05, -4.15], [2.08, 3.24], [-1.62, -0.5]];
  const side = (s, a, b, y0, y1, hex, kind, light, out = 0.006) => tint(box(0.012, y1 - y0, b - a, s * (W + out - 0.006), (y0 + y1) / 2, (a + b) / 2), hex, kind, light);
  return mergeGeometries([
    tint(shell({ z0, z1, sill: 0.32, wheels: axles, R, cy: r, step: 1.3, shoulder: 0.02, tuck: 0.03, top: () => 1.06, half: (z) => W - nose(z) }), GREEN, 'plate'),
    tint(skin(stations.map(upper)), WHITE, 'plate'),
    ...axles.map((z) => tint(box(W * 1.8, 0.7, R * 1.8, 0, 0.62, z), 0x0b0b0c, 'trim')),
    tint(box(W * 1.75, 0.14, 10.2, 0, 0.36, 0), 0x0e0f10, 'trim'),
    ...wheels(W - 0.005, axles, r, 0.28, 18, false),
    // Window band, doors on the kerb side (+X), windows opposite.
    ...mirror((s) => [side(s, -5.15, 5.2, 1.38, 2.42, 0x101417, 'glass', 0, 0.004), ...windows.map(([a, b]) => side(s, a, b, 1.42, 2.38, GLASS, 'glass', 3, 0.01))]),
    ...doors.flatMap(([a, b], i) => i < 2 ? [side(1, a, b, 0.42, 2.42, GLASS, 'glass', 3, 0.016), side(1, (a + b) / 2 - 0.02, (a + b) / 2 + 0.02, 0.42, 2.42, 0x2a2c2e, 'trim', 0, 0.022), side(1, a, a + 0.04, 0.42, 2.42, 0x2a2c2e, 'trim', 0, 0.022), side(1, b - 0.04, b, 0.42, 2.42, 0x2a2c2e, 'trim', 0, 0.022)] : [side(1, a, b, 1.42, 2.38, GLASS, 'glass', 3, 0.01)]),
    side(-1, -5.0, -4.15, 1.42, 2.38, GLASS, 'glass', 0, 0.012), side(-1, 2.1, 3.24, 1.42, 2.38, GLASS, 'glass', 3, 0.01), side(-1, -1.64, -0.5, 1.42, 2.38, GLASS, 'glass', 3, 0.01),
    ...mirror((s) => [side(s, -5.2, 5.3, 1.08, 1.13, 0x86b06e, 'plate', 0, 0.006)]),
    // Windscreen, destination sign, face.
    tint(box(2.16, 1.32, 0.03, 0, 1.76, z0 - 0.004), GLASS, 'glass'), tint(box(0.03, 1.3, 0.034, 0, 1.76, z0 - 0.006), DARK, 'trim'),
    tint(box(1.5, 0.2, 0.03, 0, 2.6, z0 + 0.0), 0x4a3408, 'lens', 3), tint(box(1.62, 0.28, 0.02, 0, 2.6, z0 + 0.004), 0x0e0f10, 'trim'),
    tint(box(2.0, 0.2, 0.05, 0, 0.45, z0 + 0.0), DARK, 'trim'), ...plate(0.62, z0 - 0.02, -1), ...plate(0.7, z1 + 0.02, 1),
    ...mirror((s) => [
      tint(lamp(s * 0.9, 0.84, z0 + 0.02, 0.4, 0.19, 0.2, -s * 0.25), 0xf2f1ea, 'lens', 1),
      tint(box(0.13, 0.5, 0.03, s * 1.04, 1.3, z1 + 0.004), 0x8e1512, 'lens', 2),
      tint(box(0.1, 0.36, 0.16, s * 1.36, 2.1, z0 - 0.12), DARK, 'trim'), tint(box(0.24, 0.04, 0.05, s * 1.24, 2.32, z0 - 0.06), DARK, 'trim'),
    ]),
    tint(box(1.7, 0.75, 0.02, 0, 2.05, z1 + 0.002), GLASS, 'glass'), tint(box(1.5, 0.5, 0.02, 0, 0.98, z1 + 0.004), 0x26302a, 'trim'),
    tint(box(1.6, 0.17, 2.4, 0, 2.97, -1.6), 0xd5d3cb, 'plate'), tint(box(1.4, 0.13, 1.5, 0, 2.95, 2.6), 0xc9c7bf, 'plate'),
  ], false);
}

/** Any car, seen from far away: same volume, a handful of faces. */
export function farCarGeometry() {
  const z0 = -2.1, z1 = 2.1, W = 0.88;
  const row = (z, y, w) => [[w, 0.24, z], [w + 0.01, y - 0.12, z], [w - 0.1, y, z], [-w + 0.1, y, z], [-w - 0.01, y - 0.12, z], [-w, 0.24, z]];
  const roof = ([z, b, t, wb, wt]) => [[wb, b, z], [wt, t, z], [-wt, t, z], [-wb, b, z]];
  const cab = [[-1.15, 0.88, 0.9, 0.72, 0.7], [-0.4, 0.92, 1.42, 0.76, 0.6], [1.0, 0.94, 1.43, 0.76, 0.6], [1.75, 0.95, 0.97, 0.7, 0.62]];
  return mergeGeometries([
    tint(skin([row(z0, 0.7, W - 0.14), row(z0 + 0.5, 0.82, W), row(-0.9, 0.92, W), row(1.6, 0.97, W), row(z1, 0.92, W - 0.1)]), BODY),
    tint(skin(cab.map(roof), { caps: false }), GLASS, 'glass'),
    tint(box(1.18, 0.04, 1.35, 0, 1.43, 0.28), BODY),
    ...[-1.3, 1.3].map((z) => tint(new THREE.CylinderGeometry(0.31, 0.31, W * 2 + 0.03, 9).rotateZ(Math.PI / 2).translate(0, 0.31, z), TYRE, 'tyre')),
    ...mirror((s) => [tint(box(0.34, 0.11, 0.05, s * 0.62, 0.68, z0), 0xf2f1ea, 'lens', 1), tint(box(0.3, 0.12, 0.05, s * 0.62, 0.79, z1), 0x8e1512, 'lens', 2)]),
    ...taxiSign(1.5, 0.1),
  ], false);
}

// -------------------------------------------------------------------------------------------------
// Light rail: articulated low-floor tram in silver with a dark glass ribbon
// -------------------------------------------------------------------------------------------------

const SILVER = 0xc6c9ca, TRAM_GLASS = 0x141a1f, WINE = 0x7d2a30, HW = 1.32;

const tramRow = (z, w = HW, y0 = 0.4, lift = 0) => { const h = [[w - 0.09, y0], [w - 0.012, 0.62], [w, 1.3], [w - 0.015, 2.32], [w - 0.07, 2.56], [w - 0.24, 2.72], [w * 0.5, 2.77 + lift]]; return [...h.map(([x, y]) => [x, y, z]), ...h.reverse().map(([x, y]) => [-x, y, z])]; };
const panel = (a, b, y0, y1, hex, kind, light = 0, out = 0) => mirror((s) => [tint(box(0.012, y1 - y0, b - a, s * (HW + out), (y0 + y1) / 2, (a + b) / 2), hex, kind, light)]);

/** Glass ribbon, doors, stripe, roof boxes and running gear between z0 and z1. */
function tramBody(z0, z1, doors, windows) {
  return [
    ...panel(z0, z1, 1.36, 2.36, TRAM_GLASS, 'glass', 0, 0.0),
    ...windows.flatMap(([a, b]) => panel(a, b, 1.42, 2.3, TRAM_GLASS, 'glass', 3, 0.006)),
    ...panel(z0, z1, 1.2, 1.29, WINE, 'plate', 0, -0.002),
    ...doors.flatMap((z) => [
      ...panel(z - 0.68, z + 0.68, 0.5, 2.42, 0x8a8f92, 'trim', 0, 0.006),
      ...panel(z - 0.63, z - 0.015, 0.56, 2.36, TRAM_GLASS, 'glass', 3, 0.013), ...panel(z + 0.015, z + 0.63, 0.56, 2.36, TRAM_GLASS, 'glass', 3, 0.013),
    ]),
    tint(box(2.3, 0.26, z1 - z0 - 0.3, 0, 0.34, (z0 + z1) / 2), 0x18191b, 'trim'),
    tint(box(1.75, 0.17, (z1 - z0) * 0.62, 0, 2.84, (z0 + z1) / 2), 0xb0b3b4, 'plate'),
  ];
}
const bellows = (za, zb) => tint(skin([za, lerp(za, zb, 0.34), lerp(za, zb, 0.67), zb].map((z, i) => tramRow(z, HW - (i % 2 ? 0.15 : 0.09), 0.5, -0.06)), { caps: false }), 0x1a1b1d, 'trim');

/** Middle passenger module, 6.6 m. */
export function tramMidGeometry() {
  return mergeGeometries([
    tint(skin([tramRow(-3.3), tramRow(0), tramRow(3.3)]), SILVER),
    ...tramBody(-3.26, 3.26, [-1.55, 1.55], [[-0.8, 0.8], [2.32, 3.18], [-3.18, -2.32]]),
    bellows(-3.55, -3.3), bellows(3.3, 3.55),
  ], false);
}

/** Cab module, 6.6 m, nose to -Z: rounded in plan, windscreen raked back into the roof. `tail` shows red lamps. */
export function tramCabGeometry(tail = false) {
  const w = curve([[-3.32, 0.84], [-3.2, 1.03], [-2.85, 1.2], [-2.2, 1.3], [-1.6, HW]]);
  const low = (z) => { const q = w(z), h = [[q - 0.1, 0.4], [q - 0.01, 0.62], [q, 0.95], [q - 0.004, 1.2]]; return [...h.map(([x, y]) => [x, y, z]), ...h.reverse().map(([x, y]) => [-x, y, z])]; };
  const zs = [-3.32, -3.24, -3.05, -2.7, -2.2, -1.6];
  const top = curve([[-3.3, 1.2], [-3.12, 1.62], [-2.86, 2.16], [-2.55, 2.52], [-2.1, 2.72], [-1.6, 2.77]]);
  const high = (z, k = 1, d = 0) => { const T = top(z) + d, q = w(z) * k, r = Math.min(0.24, (T - 1.18) * 0.5), h = [[q + 0.003, 1.18], [q - 0.01, lerp(1.18, T, 0.5)], [q - 0.06, T - r], [q - 0.06 - r * 0.75, T - r * 0.18], [q * 0.45, T + 0.02]]; return [...h.map(([x, y]) => [x, y, z]), ...h.reverse().map(([x, y]) => [-x, y, z])]; };
  const roof = (z) => high(z, 1.004, 0.012).slice(2, 8);
  return mergeGeometries([
    tint(skin(zs.map(low)), SILVER),
    tint(skin([-3.28, -3.2, -3.05, -2.86, -2.6, -2.2, -1.6].map((z) => high(z)), { caps: false }), TRAM_GLASS, 'glass'),
    tint(skin([-2.52, -2.3, -2.05, -1.58].map(roof), { caps: false }), SILVER),
    tint(skin([tramRow(-1.62), tramRow(0.6), tramRow(3.3)]), SILVER),
    ...tramBody(-1.6, 3.26, [1.55], [[-1.5, 0.78], [2.32, 3.18]]),
    bellows(3.3, 3.55),
    tint(box(1.5, 0.16, 0.16, 0, 0.52, -3.27), 0x18191b, 'trim'),
    tint(new THREE.BoxGeometry(1.15, 0.17, 0.03).rotateX(0.98).translate(0, 2.44, -2.665), 0x4a3408, 'lens', 3),
    ...mirror((s) => [
      tint(lamp(s * 0.74, 0.9, -3.29, 0.44, 0.14, 0.2, -s * 0.42), tail ? 0x8e1512 : 0xf2f1ea, 'lens', tail ? 2 : 1),
      tint(box(0.03, 0.34, 0.12, s * 1.345, 1.95, -2.35), 0x18191b, 'trim'),
    ]),
  ], false);
}
