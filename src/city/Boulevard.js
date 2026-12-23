import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { propKit, V } from './FoliageKit.js';

export const isJaffa = (road) =>
  /^(jaffa( road| street)?|יפו)$/i.test(road.nameEn ?? road.name ?? '') || road.nameLocal === 'יפו';

export const isMarketLane = (road) =>
  /^(Etz Haim|Mahane Yehuda|עץ חיים|מחנה יהודה)$/i.test(road.name ?? '') ||
  /^(עץ חיים|מחנה יהודה)$/.test(road.nameLocal ?? '');

// Street segments can have a different owning cell from their buildings.
// Use the entire source tile when identifying the retail frontage.
export function retailCorridor(roads, projection) {
  const lines = roads.filter((r) => r.points && isJaffa(r)).map((r) => projection.projectFlat(r.points));
  return (x, z, radius = 15) => lines.some((line) => nearLine(line, x, z, radius));
}

export function nearLine(a, x, z, radius) {
  for (let i = 2; i < a.length; i += 2) {
    const dx = a[i] - a[i - 2],
      dz = a[i + 1] - a[i - 1];
    const u = x - a[i - 2],
      v = z - a[i - 1];
    const t = Math.min(1, Math.max(0, (u * dx + v * dz) / (dx * dx + dz * dz || 1)));
    if ((u - dx * t) ** 2 + (v - dz * t) ** 2 < radius * radius) return true;
  }
  return false;
}

// A reusable local frame for compound street assets with the plain 'trim' material. Parts are
// baked once, with face normals and linear vertex colours, then repeated as instances.
// Models for the 'props' material (plants, lamps, balconies) use propKit, see FoliageKit.js.
export function assembly() {
  const parts = [];
  function add(g, hex) {
    g.deleteAttribute('uv');
    const color = new THREE.Color(hex),
      n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) color.toArray(colors, 3 * i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
  }
  function box(x, y, z, w, h, d, color) {
    add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
  }
  function beam(a, b, r, color) {
    const dir = b.clone().sub(a);
    const mid = a.clone().lerp(b, 0.5);
    const g = new THREE.CylinderGeometry(r, r, dir.length(), 6, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    add(g.translate(mid.x, mid.y, mid.z), color);
  }
  function bake() {
    const geometry = mergeGeometries(parts, false);
    for (const g of parts) g.dispose();
    return geometry;
  }
  return { add, box, beam, bake };
}

/** Stone balcony on scrolled corbels, with a slim iron rail and a terracotta trough of geraniums. */
export function balconyGeometry() {
  const k = propKit();
  const iron = 0x3c4341;
  k.use('stone');
  k.slab(0, 0.03, 0.39, 2.88, 0.13, 0.88, 0xd9c8a8, { bevel: 0.03 });
  k.box(0, -0.075, 0.37, 2.74, 0.08, 0.8, 0xc3af8d);
  for (const x of [-1.2, 1.2]) {
    k.box(x, -0.17, 0.27, 0.17, 0.12, 0.56, 0xcbb897);
    k.box(x, -0.3, 0.14, 0.15, 0.17, 0.3, 0xc3af8d);
  }
  k.use('iron');
  for (const x of [-1.36, 1.36]) {
    for (let i = 0; i < 4; i++) k.beam(V(x, 0.09, 0.18 * i + 0.09), V(x, 1.03, 0.18 * i + 0.09), 0.01, iron, 3);
    k.box(x, 1.04, 0.39, 0.045, 0.022, 0.78, iron);
    k.box(x, 0.19, 0.39, 0.02, 0.02, 0.76, iron);
    // Newel post with a small ball.
    k.lathe(x, 0.09, 0.77, [[0.022, 0], [0.016, 0.93], [0.034, 0.99], [0, 1.05]], 5, iron, { faceted: false });
  }
  for (let i = -8; i <= 8; i++) k.beam(V(i * 0.152, 0.19, 0.77), V(i * 0.152, 1.03, 0.77), 0.01, iron, 3);
  k.box(0, 1.04, 0.77, 2.72, 0.022, 0.045, iron);
  k.box(0, 0.19, 0.77, 2.7, 0.02, 0.02, iron);
  k.box(0, 0.88, 0.77, 2.7, 0.014, 0.014, iron);
  // Trough hooked over the rail.
  k.use('clay');
  k.box(-0.53, 0.75, 0.89, 0.98, 0.2, 0.2, 0xa4725a);
  k.slab(-0.53, 0.865, 0.89, 1.04, 0.045, 0.25, 0xb08168, { bevel: 0.015, top: true });
  k.use('soil');
  for (let i = 0; i < 5; i++) k.tuft(-0.93 + i * 0.2, 0.82, 0.89, 0.42, 0.4 + 0.05 * Math.sin(i * 3), 3, ['geranium'], { seed: i + 3, lean: 0.35, flex: 0.25 });
  for (let i = 0; i < 3; i++) k.card(V(-0.86 + i * 0.33, 0.93, 1.0), V(0.05, -1, 0.1), V(1, 0, 0), 0.4, 0.34, 'hedge', { normal: V(0, 0.35, 0.93), flex: 0.25 });
  // A potted herb on the floor.
  k.use('clay');
  k.lathe(0.95, 0.095, 0.5, [[0.1, 0], [0.14, 0.2], [0.16, 0.21], [0.16, 0.25], [0.12, 0.25]], 8, 0xa9765c);
  k.tuft(0.95, 0.3, 0.5, 0.42, 0.52, 3, ['rosemary'], { seed: 2, lean: 0.2, flex: 0.25 });
  return k.bake();
}

/** The same balcony from a distance: slab, the rail as an even tone, a hint of flowers. */
export function balconyFarGeometry() {
  const k = propKit();
  k.use('stone');
  k.box(0, 0, 0.39, 2.88, 0.19, 0.88, 0xd4bea0);
  k.use('iron');
  k.box(0, 0.56, 0.76, 2.71, 0.5, 0.03, 0x6c6a62);
  k.use('clay');
  k.box(-0.53, 0.8, 0.88, 1.0, 0.2, 0.22, 0xa4725a);
  k.card(V(-0.53, 0.84, 0.92), V(0, 1, 0.15), V(1, 0, 0), 1.1, 0.42, 'geranium', { normal: V(0, 0.5, 0.87), flex: 0.1 });
  return k.bake();
}

export function balconies(buildings) {
  const out = [];
  for (const b of buildings) {
    if (!b.retail || b.heightAboveGround < 7) continue;
    const r = b.rings[0];
    for (let i = 0; i < r.length; i += 2) {
      const j = (i + 2) % r.length,
        dx = r[j] - r[i],
        dz = r[j + 1] - r[i + 1],
        len = Math.hypot(dx, dz);
      if (len < 5) continue;
      const nx = dz / len,
        nz = -dx / len;
      const u = -r[i] * nz + r[i + 1] * nx;
      for (let k = Math.ceil((u + 1.55) / 3.5 - 0.5); (k + 0.5) * 3.5 < u + len - 1.55; k += 2) {
        const t = ((k + 0.5) * 3.5 - u) / len;
        const x = r[i] + dx * t,
          z = r[i + 1] + dz * t;
        for (let y = b.groundY + 3.55; y < Math.min(b.height - 2.7, b.groundY + 11); y += 3.2)
          out.push({ x, y, z, ry: Math.atan2(nx, nz), sx: 1, sy: 1, sz: 1, color: 0xffffff });
      }
    }
  }
  return out;
}

// A contact wire and suspended messenger span between tram supports.
// Both follow the actual path sampler, including its gradients and curves.
export function tramLine(length, at, terrain) {
  const { beam, bake } = assembly();
  const steel = 0x344048,
    cable = 0x343333;
  const count = Math.ceil(length / 26);
  let previous, upper;
  for (let i = 0; i <= count * 4; i++) {
    const d = (i * length) / (count * 4),
      p = at(d),
      a = at(d - 0.5),
      b = at(d + 0.5);
    const dir = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const point = new THREE.Vector3(p.x, terrain(p.x, p.z) + 5.35, p.z);
    const messenger = point.clone();
    messenger.y += 0.36 + 0.44 * Math.cos((i * Math.PI) / 4) ** 2;
    if (previous) {
      beam(previous, point, 0.021, cable);
      beam(upper, messenger, 0.018, cable);
    }
    beam(point, messenger, 0.014, steel);
    if (i % 4 === 0) {
      const top = messenger.clone().addScaledVector(side, 3.65);
      const foot = top.clone();
      foot.y = terrain(foot.x, foot.z) - 0.12;
      beam(foot, top, 0.088, steel);
      beam(foot, foot.clone().add(new THREE.Vector3(0, 0.88, 0)), 0.162, steel);
      beam(top, messenger.clone().addScaledVector(side, -0.32), 0.053, steel);
      beam(top.clone().sub(new THREE.Vector3(0, 1.1, 0)), messenger.clone().addScaledVector(side, 1.74), 0.039, steel);
      for (let j = 0; j < 3; j++) {
        const y = point.clone().add(new THREE.Vector3(0, 0.32 + j * 0.13, 0));
        beam(y, y.clone().add(new THREE.Vector3(0, 0.065, 0)), 0.088, 0xb9b2a3);
      }
    }
    previous = point;
    upper = messenger;
  }
  const geometry = bake();
  const flat = geometry.toNonIndexed();
  geometry.dispose();
  return flat;
}

// Pavement café: two bentwood chairs, a pedestal table, porcelain and a scalloped canvas
// parasol. A single instance fits in a 2.4 m clear circle.
export function cafeGeometry() {
  const k = propKit();
  const metal = 0x3a4041, wood = 0x967354, china = 0xf1e8d6;
  k.use('iron');
  k.lathe(0, 0.03, 0, [[0.28, 0], [0.28, 0.025], [0.1, 0.05], [0.035, 0.12], [0.028, 0.66], [0.06, 0.7], [0.16, 0.725]], 8, metal);
  k.use('wood');
  k.lathe(0, 0.755, 0, [[0.38, 0], [0.42, 0.012], [0.42, 0.03], [0.41, 0.042], [0, 0.042]], 16, wood);
  k.beam(V(0, 0.79, 0), V(0, 2.8, 0), 0.02, 0x86694f, 6);
  for (const sign of [-1, 1]) {
    const x = sign * 0.79;
    k.use('wood');
    k.lathe(x, 0.455, 0, [[0.19, -0.02], [0.215, 0], [0.215, 0.02], [0.2, 0.032], [0, 0.024]], 12, wood);
    k.use('iron');
    for (const b of [-1, 1]) {
      k.beam(V(x - 0.2 * sign, -0.09, 0.19 * b), V(x - 0.13 * sign, 0.45, 0.13 * b), 0.013, metal, 4);
      // Back leg and back upright are one bent piece.
      k.tube([V(x + 0.22 * sign, -0.09, 0.18 * b), V(x + 0.17 * sign, 0.45, 0.15 * b), V(x + 0.24 * sign, 0.86, 0.15 * b)], 0.013, 4, metal);
    }
    k.tube([V(x + 0.24 * sign, 0.86, -0.15), V(x + 0.26 * sign, 0.96, -0.08), V(x + 0.26 * sign, 0.96, 0.08), V(x + 0.24 * sign, 0.86, 0.15)], 0.013, 4, metal);
    k.tube([V(x + 0.21 * sign, 0.68, -0.15), V(x + 0.24 * sign, 0.7, 0), V(x + 0.21 * sign, 0.68, 0.15)], 0.012, 4, metal);
    k.use('glaze');
    k.lathe(sign * 0.22, 0.798, 0.05, [[0.05, 0], [0.075, 0.012], [0, 0.008]], 9, china);
    k.lathe(sign * 0.22, 0.806, 0.05, [[0.022, 0], [0.038, 0.03], [0.041, 0.055], [0.036, 0.055], [0.034, 0.044]], 8, china);
    k.lathe(sign * 0.22, 0.849, 0.05, [[0.035, 0], [0, 0.001]], 8, 0x4a2f1f);
  }
  // Small pot of rosemary on the table.
  k.use('clay');
  k.lathe(0.02, 0.797, -0.2, [[0.035, 0], [0.048, 0.075], [0.04, 0.075]], 7, 0xa9765c);
  k.tuft(0.02, 0.86, -0.2, 0.17, 0.2, 3, ['rosemary'], { flex: 0.1 });
  // Canopy: panels sag between the ribs and end in a scalloped valance.
  k.use('cloth');
  const ribs = 8, rim = (a, r, y) => V(r * Math.sin(a), y, r * Math.cos(a));
  for (let i = 0; i < ribs; i++) {
    const a = (i * 2 * Math.PI) / ribs, b = a + (2 * Math.PI) / ribs, m = (a + b) / 2, color = i % 2 ? 0xe3d3b0 : 0x96604c;
    const tip = V(0, 2.73, 0), l = rim(a, 1.22, 2.28), r = rim(b, 1.22, 2.28), c = rim(m, 1.13, 2.29);
    const ml = rim(a, 0.62, 2.53), mr = rim(b, 0.62, 2.53), mc = rim(m, 0.56, 2.5);
    k.sheet([[tip, ml, mc], [tip, mc, mr], [ml, l, c], [ml, c, mc], [mc, c, r], [mc, r, mr]], color);
    const dl = l.clone().setY(2.17), dr = r.clone().setY(2.17), dc = c.clone().setY(2.13);
    k.sheet([[l, dl, dc], [l, dc, c], [c, dc, dr], [c, dr, r]], color, 0.92);
    k.use('wood');
    k.beam(V(0, 2.69, 0), l.clone().add(V(0, -0.015, 0)), 0.009, 0x86694f, 3);
    k.use('cloth');
  }
  k.use('wood');
  k.lathe(0, 2.7, 0, [[0.03, 0], [0.035, 0.05], [0, 0.1]], 6, 0x86694f, { faceted: false });
  return k.bake();
}
