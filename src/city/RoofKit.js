// Jerusalem's roofscape: stair heads, water tanks, satellite dishes, aerials, washing lines,
// pergolas, and the condenser units that hang on walls. Each is one merged geometry with vertex
// colours, drawn as instances with the shared 'trim' material.

import * as THREE from 'three';
import { assembly } from './Boulevard.js';
import { discInside, pointInRings } from './footprint.js';
import { hashString } from './random.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const STEEL = 0x8d9092, DARK = 0x3a3b3c, STONE = 0xd9c8ab;

function stairHead() {
  const { box, bake } = assembly();
  box(0, 1.2, 0, 2.6, 2.4, 3.2, STONE);
  box(0, 2.46, 0, 2.9, 0.14, 3.5, 0xc7b697);
  box(0, 0.98, 1.61, 0.95, 1.96, 0.05, 0x5d6b70);
  box(0, 2.05, 1.66, 1.3, 0.08, 0.35, 0xb9a98c);
  box(1.31, 1.55, -0.4, 0.04, 0.55, 0.9, 0x2c3236);
  return bake();
}

function waterTank() {
  const { add, beam, bake } = assembly();
  add(new THREE.CylinderGeometry(0.56, 0.56, 1.15, 14).translate(0, 0.95, 0), 0xe9e6de);
  add(new THREE.CylinderGeometry(0.16, 0.56, 0.2, 14).translate(0, 1.62, 0), 0xdedad1);
  for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [0.4, 0.4], [-0.4, 0.4]]) beam(V(x, 0, z), V(x, 0.4, z), 0.03, STEEL);
  beam(V(0.56, 0.5, 0), V(0.7, 0, 0.1), 0.025, DARK);
  return bake();
}

function dish() {
  const { add, beam, bake } = assembly();
  beam(V(0, 0, 0), V(0, 0.95, 0), 0.028, STEEL);
  const bowl = new THREE.SphereGeometry(0.75, 14, 4, 0, Math.PI * 2, 0, 0.6).rotateX(Math.PI / 2 - 0.62 + Math.PI).translate(0, 1.42, 0.5);
  add(bowl, 0xd8d7d2);
  add(bowl.clone().scale(1, 1, 1).translate(0, -0.005, -0.012), 0xb9b8b3);
  beam(V(0, 1.0, 0.02), V(0, 1.18, 0.52), 0.014, DARK);
  return bake();
}

function aerial() {
  const { beam, bake } = assembly();
  beam(V(0, 0, 0), V(0, 3.1, 0), 0.022, STEEL);
  for (const [y, n] of [[2.95, 7], [2.3, 4]]) {
    beam(V(-0.75, y, 0), V(0.75, y, 0), 0.012, STEEL);
    for (let i = 0; i < n; i++) { const x = -0.7 + (1.4 * i) / (n - 1), l = 0.42 - 0.03 * i; beam(V(x, y, -l), V(x, y, l), 0.007, STEEL); }
  }
  return bake();
}

function laundry() {
  const { beam, add, bake } = assembly();
  const cloth = [0xe9e6df, 0x7e93a8, 0xe3ddd0, 0xa8655a, 0xd8d4c9, 0x52606b, 0xcdb98f];
  for (const x of [-1.9, 1.9]) { beam(V(x, 0, 0), V(x, 1.75, 0), 0.026, STEEL); beam(V(x, 1.7, -0.4), V(x, 1.7, 0.4), 0.018, STEEL); }
  for (const z of [-0.36, 0.36]) beam(V(-1.9, 1.71, z), V(1.9, 1.71, z), 0.006, 0xd8d8d8);
  for (let i = 0; i < 7; i++) {
    const w = 0.34 + 0.16 * ((i * 37) % 5) / 4, h = 0.5 + 0.13 * ((i * 53) % 7), z = i % 2 ? 0.36 : -0.36;
    const g = new THREE.PlaneGeometry(w, h, 2, 3), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 9 + i) * 0.035 * (1 - (p.getY(k) + h / 2) / h) + 0.05 * (1 - (p.getY(k) + h / 2) / h));
    g.translate(-1.55 + i * 0.52, 1.7 - h / 2, z);
    const back = g.clone(); back.setIndex([...g.index.array].reverse()); // seen from both sides
    g.computeVertexNormals(); back.computeVertexNormals();
    add(g, cloth[i]); add(back, cloth[i]);
  }
  return bake();
}

function pergola() {
  const { box, bake } = assembly();
  const wood = 0x8a6a4a;
  for (const x of [-1.7, 1.7]) for (const z of [-1.3, 1.3]) box(x, 1.15, z, 0.1, 2.3, 0.1, wood);
  for (const z of [-1.3, 1.3]) box(0, 2.34, z, 3.8, 0.13, 0.08, wood);
  for (let i = 0; i < 11; i++) box(-1.8 + i * 0.36, 2.45, 0, 0.06, 0.09, 3.1, 0x9c7b57);
  box(0, 0.38, 0, 1.3, 0.05, 0.8, 0xb9a27e);
  for (const x of [-0.5, 0.5]) box(x, 0.18, 0, 0.06, 0.36, 0.6, DARK);
  return bake();
}

function condenser() {
  const { box, add, beam, bake } = assembly();
  box(0, 0.3, 0, 0.84, 0.58, 0.3, 0xdedbd2);
  add(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 14).rotateX(Math.PI / 2).translate(-0.12, 0.3, 0.155), 0x4c4f50);
  add(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 8).rotateX(Math.PI / 2).translate(-0.12, 0.3, 0.165), 0xc9c6bd);
  for (let i = -2; i <= 2; i++) box(-0.12, 0.3 + i * 0.08, 0.17, 0.43, 0.008, 0.008, 0xbdbab1);
  for (const x of [-0.32, 0.32]) box(x, -0.01, -0.02, 0.04, 0.04, 0.42, STEEL);
  beam(V(0.36, 0.05, -0.1), V(0.4, -0.75, -0.2), 0.014, 0xd2cdc1);
  return bake();
}

// Stand-ins for the distance (instanceLod.js).
function condenserFar() { const { box, bake } = assembly(); box(0, 0.3, 0, 0.84, 0.58, 0.32, 0xc4c2ba); return bake(); }
function waterTankFar() {
  const { add, bake } = assembly();
  add(new THREE.CylinderGeometry(0.42, 0.56, 1.35, 7, 1).translate(0, 1.0, 0), 0xe4e1d8);
  return bake();
}
function dishFar() {
  const { add, bake } = assembly();
  add(new THREE.CylinderGeometry(0.43, 0.3, 0.1, 7, 1).rotateX(Math.PI / 2 - 0.62).translate(0, 1.42, 0.05), 0xcfcec9);
  return bake();
}

/** The stone-fronted balcony of newer flats; vertex colours multiply the building's own stone. */
function balconyStone() {
  const { box, bake } = assembly();
  const w = 1.42, d = 1.25;
  box(0, -0.02, d / 2, 2 * w + 0.12, 0.2, d + 0.06, 0xf4efe6);
  box(0, 0.5, d - 0.07, 2 * w, 0.86, 0.14, 0xf0ebe2);
  for (const x of [-w + 0.07, w - 0.07]) box(x, 0.5, d / 2 - 0.07, 0.14, 0.86, d - 0.14, 0xf0ebe2);
  box(0, 0.96, d - 0.07, 2 * w + 0.08, 0.07, 0.22, 0xffffff);
  for (const x of [-w + 0.07, w - 0.07]) box(x, 0.96, d / 2 - 0.09, 0.2, 0.07, d - 0.18, 0xffffff);
  for (const x of [-w + 0.1, 0, w - 0.1]) box(x, 1.09, d - 0.07, 0.035, 0.2, 0.035, 0x3a3f40);
  box(0, 1.2, d - 0.07, 2 * w, 0.045, 0.045, 0x3a3f40);
  // Someone lives here: a chair back, a plant.
  box(-0.7, 0.62, 0.55, 0.42, 1.0, 0.05, 0x8b8f90);
  box(0.95, 0.35, 0.85, 0.3, 0.5, 0.3, 0x8e5a40);
  box(0.95, 0.95, 0.85, 0.46, 0.75, 0.46, 0x4d6536);
  return bake();
}
function balconyStoneFar() {
  const { box, bake } = assembly();
  box(0, 0.42, 0.62, 2.9, 1.08, 1.26, 0xf0ebe2);
  return bake();
}
function balconyFar() {
  const { box, bake } = assembly();
  box(0, 0, 0.39, 2.88, 0.19, 0.88, 0xd4bea0);
  box(0, 0.56, 0.76, 2.71, 0.5, 0.03, 0x6c6a62); // the railing seen as an even tone
  box(-0.53, 0.86, 0.86, 1.01, 0.36, 0.26, 0x7b6240);
  return bake();
}

export const roofModels = { condenserFar, waterTankFar, dishFar, balconyStone, balconyStoneFar, balconyFar, stairHead, waterTank, dish, aerial, laundry, pergola, condenser };

/** Picks and places roof furniture; keeps clear of what is already up there. Seeded per building. */
export function roofFurniture(building, taken, out, collision) {
  let s = hashString(`roof/${building.osmId ?? building.id}`) >>> 0;
  const next = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const { rings, bounds, area, height: y } = building;
  const angle = longestAngle(rings[0]);
  const put = (kind, r, clear, turn = 0, h = 0) => {
    for (let t = 0; t < 14; t++) {
      const x = bounds.minX + next() * (bounds.maxX - bounds.minX), z = bounds.minZ + next() * (bounds.maxZ - bounds.minZ);
      if (!pointInRings(rings, x, z) || !discInside(rings, x, z, r + 0.35)) continue;
      const b = { minX: x - clear, maxX: x + clear, minZ: z - clear, maxZ: z + clear };
      if (taken.some((q) => b.minX < q.maxX && b.maxX > q.minX && b.minZ < q.maxZ && b.maxZ > q.minZ)) continue;
      taken.push(b);
      (out[kind] ??= []).push({ x, y, z, ry: turn === null ? next() * 6.283 : angle + turn * (Math.PI / 2), sx: 1, sy: 1, sz: 1, color: 0xffffff });
      if (h) collision.add({ ...b, minY: y, maxY: y + h, kind: 'roof-prop', ref: building.id });
      return true;
    }
    return false;
  };
  if (area > 110) for (let i = 0; i < Math.min(3, Math.ceil(area / 420)); i++) put('stairHead', 2.0, 1.5, Math.floor(next() * 4), 2.5);
  for (let i = 0; i < Math.min(5, area / 130); i++) if (next() < 0.7) put('waterTank', 0.7, 0.6, null, 1.7);
  for (let i = 0; i < Math.min(5, area / 150); i++) if (next() < 0.75) put('dish', 0.8, 0.7, 0.35 * (next() - 0.5));
  for (let i = 0; i < Math.min(3, area / 260); i++) if (next() < 0.7) put('aerial', 0.8, 0.5, null);
  if (area > 80 && next() < 0.42) put('laundry', 2.1, 1.9, Math.floor(next() * 2));
  if (area > 160 && next() < 0.22) put('pergola', 2.3, 2.0, Math.floor(next() * 2));
}

function longestAngle(r) {
  let best = 0, a = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const dx = r[i] - r[j], dz = r[i + 1] - r[j + 1], l = dx * dx + dz * dz;
    if (l > best) { best = l; a = Math.atan2(dx, dz); }
  }
  return a;
}
