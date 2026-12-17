import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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

// A reusable local frame for compound street assets. Parts are baked once,
// with face normals and linear vertex colours, then repeated as instances.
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

export function balconyGeometry() {
  const { box, bake } = assembly();
  const iron = 0x293737;
  box(0, 0, 0.39, 2.88, 0.19, 0.88, 0xd4bea0);
  box(0, -0.11, 0.39, 2.72, 0.07, 0.78, 0xb29a78);
  for (const x of [-1.32, 1.32]) {
    box(x, -0.23, 0.18, 0.19, 0.32, 0.42, 0xbdac8e);
    for (let i = 0; i < 5; i++) box(x, 0.54, 0.15 * i + 0.09, 0.038, 0.96, 0.038, iron);
    box(x, 1.04, 0.38, 0.065, 0.065, 0.78, iron);
  }
  for (let i = -8; i <= 8; i++) box(i * 0.164, 0.56, 0.76, 0.034, 0.96, 0.034, iron);
  for (const y of [0.2, 0.87, 1.04]) box(0, y, 0.76, 2.71, 0.055, 0.055, iron);
  box(-0.53, 0.77, 0.86, 1.01, 0.24, 0.26, 0x98563d);
  box(-0.53, 0.9, 0.86, 1.06, 0.06, 0.3, 0xcd8053);
  for (let i = 0; i < 9; i++) {
    const x = -0.98 + 0.112 * i;
    box(x, 0.98, 0.92, 0.15, 0.13 + 0.11 * Math.cos(i * 4), 0.22, i % 2 ? 0x507537 : 0x38532b);
    box(x, 1.06 + 0.06 * Math.cos(i * 4), 1.01, 0.095, 0.087, 0.09, i % 2 ? 0xd34044 : 0xf19885);
  }
  return bake();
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

// Pavement café: two bentwood chairs, a pedestal table, porcelain and a
// scalloped canvas parasol. A single instance fits in a 2.4 m clear circle.
export function cafeGeometry() {
  const { add, box, beam, bake } = assembly();
  const metal = 0x273138,
    wood = 0xb07143;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  function round(x, y, z, r, h, color) {
    add(new THREE.CylinderGeometry(r, r, h, 14).translate(x, y, z), color);
  }
  round(0, 0.085, 0, 0.27, 0.09, metal);
  round(0, 0.4, 0, 0.054, 0.74, metal);
  round(0, 0.78, 0, 0.42, 0.058, wood);
  round(0, 1.69, 0, 0.03, 1.86, metal);
  for (const sign of [-1, 1]) {
    const x = sign * 0.79;
    round(x, 0.49, 0, 0.232, 0.06, wood);
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        beam(V(x + 0.19 * a, -0.09, 0.19 * b), V(x + 0.13 * a, 0.49, 0.13 * b), 0.021, metal);
      }
    for (const a of [-1, 1]) beam(V(x + 0.15 * sign, 0.49, 0.15 * a), V(x + 0.25 * sign, 0.99, 0.19 * a), 0.023, metal);
    for (const y of [0.81, 0.94]) box(x + 0.23 * sign, y, 0, 0.044, 0.085, 0.41, wood);
    round(sign * 0.23, 0.815, 0.03, 0.103, 0.017, 0xfff3d6);
    round(sign * 0.23, 0.872, 0.03, 0.059, 0.105, 0xf7e6ca);
    round(sign * 0.23, 0.926, 0.03, 0.048, 0.006, 0x482b17);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      color = i % 2 ? 0xe4bc77 : 0x913c26;
    // Explicit folded panels leave no gaps at the ribs.
    const p = (t) => [1.22 * Math.sin(t), 2.28, 1.22 * Math.cos(t)];
    const l = p(a),
      r = p(a + Math.PI / 6),
      tip = [0, 2.73, 0];
    const down = ([x, y, z]) => [x, y - 0.135, z];
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [...tip, ...l, ...r, ...tip, ...r, ...l, ...l, ...down(l), ...r, ...r, ...down(l), ...down(r)],
        3,
      ),
    );
    g.setIndex([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    g.computeVertexNormals();
    add(g, color);
    beam(V(...tip), V(...l), 0.014, metal);
  }
  return bake();
}
