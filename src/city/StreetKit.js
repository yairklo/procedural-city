// The small things a street is made of: manholes, gully grates, green wheeled bins, bus shelters,
// traffic signs, electricity cabinets, bicycle racks and zebra crossings.
// Placement is pure data and runs in the cell worker; each kind is one instanced geometry.

import * as THREE from 'three';
import { assembly, isJaffa, isMarketLane, nearLine } from './Boulevard.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const STEEL = 0x8b9092, DARK = 0x34383a;

function manhole() {
  const { add, box, bake } = assembly();
  add(new THREE.CylinderGeometry(0.36, 0.38, 0.03, 20).translate(0, 0, 0), 0x8f897c);
  add(new THREE.CylinderGeometry(0.31, 0.31, 0.012, 20).translate(0, 0.016, 0), 0x5f5b53);
  for (let i = -2; i <= 2; i++) box(i * 0.1, 0.024, 0, 0.035, 0.008, 0.5 - Math.abs(i) * 0.09, 0x79746a);
  return bake();
}
function gully() {
  const { box, bake } = assembly();
  box(0, 0, 0, 0.42, 0.03, 0.72, 0x6d6a64);
  box(0, 0.012, 0, 0.34, 0.015, 0.64, 0x1b1b1b);
  for (let i = 0; i < 8; i++) box(0, 0.024, -0.28 + i * 0.08, 0.34, 0.014, 0.034, 0x504e4a);
  return bake();
}
function wheelieBin() {
  const { add, box, bake } = assembly();
  const green = 0x2f5b40;
  const body = new THREE.CylinderGeometry(0.78, 0.6, 0.98, 4, 1).rotateY(Math.PI / 4).scale(1.1, 1, 0.78).translate(0, 0.68, 0);
  add(body, green);
  add(new THREE.CylinderGeometry(0.42, 0.42, 1.22, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.55, 1).translate(0, 1.17, 0), 0x284e37);
  for (const x of [-0.62, 0.62]) box(x, 1.05, 0, 0.08, 0.09, 0.62, DARK);
  for (const x of [-0.45, 0.45]) for (const z of [-0.3, 0.3]) add(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 10).rotateZ(Math.PI / 2).translate(x, 0.1, z), 0x1d1d1d);
  return bake();
}
function shelter() {
  const { box, beam, bake } = assembly();
  const g = 0x4a5558;
  for (const x of [-1.9, 1.9]) { box(x, 1.25, -0.6, 0.09, 2.5, 0.09, g); box(x, 1.25, 0.45, 0.07, 2.5, 0.07, g); }
  box(0, 2.54, -0.05, 4.3, 0.1, 1.6, 0x5b666a);
  box(0, 2.62, -0.05, 4.1, 0.06, 1.4, 0xd9d6cc);
  box(0, 0.36, -0.6, 3.7, 0.05, 0.05, g); box(0, 2.1, -0.6, 3.7, 0.05, 0.05, g);
  for (let i = -3; i <= 3; i++) box(i * 0.6, 1.24, -0.62, 0.03, 1.7, 0.02, 0x9fb3b8);
  box(-0.3, 0.5, -0.32, 2.4, 0.06, 0.4, 0x9a7650);
  for (const x of [-1.3, 0.7]) box(x, 0.25, -0.32, 0.06, 0.5, 0.32, g);
  // The lit poster case at the end, and the yellow stop flag.
  box(1.9, 1.3, -0.08, 0.14, 1.75, 1.0, g);
  box(1.98, 1.32, -0.08, 0.02, 1.55, 0.84, 0xd2b98d); box(1.82, 1.32, -0.08, 0.02, 1.55, 0.84, 0x6f9fae);
  box(1.992, 1.62, -0.08, 0.01, 0.5, 0.6, 0x9d3e2c); box(1.992, 0.95, -0.08, 0.01, 0.12, 0.6, 0x3c3a36);
  beam(V(2.6, 0, 0.45), V(2.6, 2.9, 0.45), 0.035, STEEL);
  box(2.6, 2.62, 0.45, 0.04, 0.5, 0.42, 0xe8b72c); box(2.6, 2.66, 0.45, 0.05, 0.16, 0.3, 0x20303a);
  return bake();
}
const post = (h) => { const a = assembly(); a.beam(V(0, 0, 0), V(0, h, 0), 0.032, STEEL); return a; };
const disc = (a, r, y, z, color, sides = 24) => a.add(new THREE.CylinderGeometry(r, r, 0.015, sides).rotateX(Math.PI / 2).translate(0, y, z), color);
function noParking() {
  const a = post(2.7);
  disc(a, 0.3, 2.42, 0.04, 0xb3271f); disc(a, 0.235, 2.42, 0.05, 0x1f4e8c);
  a.add(new THREE.BoxGeometry(0.06, 0.5, 0.01).rotateZ(Math.PI / 4).translate(0, 2.42, 0.062), 0xb3271f);
  a.box(0, 1.98, 0.04, 0.4, 0.2, 0.015, 0xe9e7e0); a.box(0, 2.0, 0.05, 0.3, 0.03, 0.006, 0x444444);
  return a.bake();
}
function crossingSign() {
  const a = post(2.8);
  a.box(0, 2.45, 0.04, 0.6, 0.6, 0.015, 0x1f57a0);
  a.add(new THREE.CylinderGeometry(0.25, 0.25, 0.012, 3).rotateX(Math.PI / 2).translate(0, 2.4, 0.052), 0xf4f4f0);
  a.box(0, 2.42, 0.062, 0.05, 0.17, 0.006, 0x1c1c1c); a.box(0.03, 2.33, 0.062, 0.12, 0.04, 0.006, 0x1c1c1c);
  return a.bake();
}
function cabinet() {
  const { box, bake } = assembly();
  box(0, 0.06, 0, 1.06, 0.12, 0.42, 0x8d877b);
  box(0, 0.72, 0, 1.0, 1.2, 0.36, 0xb3ad9c);
  box(0, 1.34, 0, 1.06, 0.05, 0.42, 0x9d9788);
  box(0, 0.72, 0.182, 0.012, 1.1, 0.01, 0x6d685d);
  for (const x of [-0.25, 0.25]) for (let i = 0; i < 4; i++) box(x, 1.1 + i * 0.045, 0.184, 0.3, 0.016, 0.01, 0x7b7568);
  box(0.09, 0.75, 0.19, 0.03, 0.14, 0.02, DARK);
  box(-0.26, 0.66, 0.184, 0.24, 0.3, 0.006, 0xd8c79a); box(-0.2, 0.42, 0.184, 0.3, 0.16, 0.006, 0xc9c6bd);
  return bake();
}
function litterBin() {
  const { add, bake } = assembly();
  add(new THREE.CylinderGeometry(0.24, 0.2, 0.78, 14).translate(0, 0.45, 0), 0x3b4a44);
  add(new THREE.CylinderGeometry(0.255, 0.255, 0.05, 14).translate(0, 0.84, 0), 0x2b3632);
  add(new THREE.CylinderGeometry(0.19, 0.19, 0.012, 14).translate(0, 0.868, 0), 0x121413);
  add(new THREE.CylinderGeometry(0.246, 0.243, 0.05, 14).translate(0, 0.66, 0), 0xb79a55);
  return bake();
}

export const streetModels = { manhole, gully, wheelieBin, shelter, noParking, crossingSign, cabinet, litterBin };

/**
 * @returns {{ items: Record<string, object[]>, crossings: number[][] }}  crossings: centre lines
 *   [x0, z0, x1, z1] of zebra stripes, drawn 0.5 m wide on the marking layer
 */
export function streetFurniture({ roads, terrain, rng, collision }) {
  const items = {}, crossings = [];
  const tracks = roads.filter((r) => r.points && isJaffa(r));
  const asphalt = roads.filter((r) => r.surface === 'asphalt' && r.points);
  const put = (kind, x, z, ry, y) => (items[kind] ??= []).push({ x, y: y ?? terrain.heightAt(x, z), z, ry, sx: 1, sy: 1, sz: 1, color: 0xffffff });
  /** Free ground off the carriageway? Then place it, with a collision box. */
  const stand = (kind, x, z, ry, hx, hz, h, self) => {
    if (tracks.some((r) => nearLine(r.points, x, z, 2.2 + hx))) return false;
    if (asphalt.some((r) => r !== self && nearLine(r.points, x, z, r.width / 2 + 0.2 + Math.min(hx, hz)))) return false;
    const y = terrain.heightAt(x, z), k = Math.max(hx, hz);
    if (Math.abs(terrain.heightAt(x + k, z) - y) > 0.25 || Math.abs(terrain.heightAt(x, z + k) - y) > 0.25) return false; // too steep
    if (collision.queryAABB(x - k, y + 0.2, z - k, x + k, y + h, z + k).length) return false;
    const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), ax = hx * c + hz * s, az = hx * s + hz * c;
    collision.add({ minX: x - ax, maxX: x + ax, minZ: z - az, maxZ: z + az, minY: y, maxY: y + h, kind: 'prop', ref: null });
    put(kind, x, z, ry, y);
    return true;
  };
  for (const r of roads) {
    if (!r.points || isMarketLane(r)) continue;
    const hw = r.width / 2, L = length(r.points);
    if (r.surface === 'asphalt') {
      if (r.highway === 'service' || r.highway === 'track' || L < 12) continue;
      each(r.points, 34, rng.range(4, 30), (x, z, ux, uz) => put('manhole', x - uz * hw * 0.3, z + ux * hw * 0.3, rng.next() * 3, terrain.heightAt(x - uz * hw * 0.3, z + ux * hw * 0.3) + 0.066));
      each(r.points, 46, rng.range(4, 40), (x, z, ux, uz) => { for (const s of [-1, 1]) { const o = (hw - 0.3) * s, px = x - uz * o, pz = z + ux * o; put('gully', px, pz, Math.atan2(ux, uz), terrain.heightAt(px, pz) + 0.064); } });
      if (r.width < 5.5) continue;
      const edge = (spacing, kind, off, hx, hz, h, chance, turn = 0) => each(r.points, spacing, rng.range(3, spacing), (x, z, ux, uz) => {
        if (!rng.chance(chance)) return;
        const s = rng.chance(0.5) ? 1 : -1, o = (hw + off) * s;
        stand(kind, x - uz * o, z + ux * o, Math.atan2(uz * s, -ux * s) + turn, hx, hz, h, r);
      });
      edge(48, 'wheelieBin', 0.85, 0.7, 0.45, 1.4, 0.6);
      edge(40, 'noParking', 0.45, 0.06, 0.06, 2.7, 0.55, Math.PI / 2);
      edge(75, 'cabinet', 1.3, 0.52, 0.2, 1.4, 0.6);
      if (r.width >= 8.5) edge(210, 'shelter', 1.35, 2.1, 0.75, 2.7, 0.9);
      // Zebra crossings near both ends of real streets, with their blue signs.
      if (L > 45 && r.width >= 6.5 && r.width < 17) {
        for (const at of [9, L - 9]) each(r.points, 1e9, at, (x, z, ux, uz) => {
          if (asphalt.some((q) => q !== r && nearLine(q.points, x, z, q.width / 2 + 2.4))) return;
          const n = Math.floor((r.width - 0.8) / 1.0);
          for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 1.0, cx = x - uz * o, cz = z + ux * o; crossings.push([cx - ux * 1.5, cz - uz * 1.5, cx + ux * 1.5, cz + uz * 1.5]); }
          for (const s of [-1, 1]) stand('crossingSign', x - uz * (hw + 0.5) * s - ux * 1.9 * s, z + ux * (hw + 0.5) * s - uz * 1.9 * s, Math.atan2(-ux * s, -uz * s), 0.06, 0.06, 2.8, r);
        });
      }
    } else if (r.width >= 3.5 && L > 14) {
      const mo = isJaffa(r) ? 2.3 : 0.8; // clear of the rails
      each(r.points, 38, rng.range(5, 30), (x, z, ux, uz) => put('manhole', x + uz * mo, z - ux * mo, rng.next() * 3, terrain.heightAt(x + uz * mo, z - ux * mo) + 0.05));
      each(r.points, 44, rng.range(5, 30), (x, z, ux, uz) => { const s = rng.chance(0.5) ? 1 : -1, o = Math.max(1, hw - 0.9) * s; stand('litterBin', x - uz * o, z + ux * o, 0, 0.26, 0.26, 0.95, r); });
    }
  }
  return { items, crossings };
}

function length(p) { let l = 0; for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return l; }
function each(pts, spacing, start, fn) {
  let next = start, walked = 0;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const dx = pts[i + 2] - pts[i], dz = pts[i + 3] - pts[i + 1], len = Math.hypot(dx, dz);
    if (len < 1e-6) continue;
    for (; next <= walked + len; next += spacing) { const t = (next - walked) / len; fn(pts[i] + dx * t, pts[i + 1] + dz * t, dx / len, dz / len); }
    walked += len;
  }
}
