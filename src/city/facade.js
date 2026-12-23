// Facade layout shared by the wall shader and the geometry that sits on walls (awnings, arches,
// balconies, AC units). Bays are fitted to each wall, so windows and shops never run into a
// corner. The shader repeats these formulas (GLSL_LAYOUT), so keep the two in step.

export const FLOOR = 3.2;
const SHOP_BAYS = [4.2, 3.2, 4.2, 4.8]; // by style: modern, Old City, historic, downtown
const WINDOW_BAYS = [3.3, 4.6, 3.3, 3.4];

const split = (len, wanted, min) => (len < min ? { count: 0, bay: len } : { count: Math.max(1, Math.floor(len / wanted + 0.02)), get bay() { return len / this.count; } });

export const shopBays = (len, style) => split(len, SHOP_BAYS[style] ?? 4.2, style === 1 ? 2.8 : 3.4);
/** Sparser walls (density < 1) get wider bays. */
export const windowBays = (len, style, density = 1) => split(len, (WINDOW_BAYS[style] ?? 3.3) * (1 + 0.3 * (1 - density)), 1.9);

export const GLSL_LAYOUT = /* glsl */ `
float cityBays(float len, float wanted, float minLen) { return len < minLen ? 0.0 : max(1.0, floor(len / wanted + 0.02)); }
float cityShopBay(float style) { return style < 0.5 ? 4.2 : style < 1.5 ? 3.2 : style < 2.5 ? 4.2 : 4.8; }
// Balconies stand in regular columns: every second or third bay of buildings that have them.
bool cityBalcony(float style, float seed, float k, float u, float len, float bay) {
  float share = style < 0.5 ? 0.66 : style < 1.5 ? 0.0 : style < 2.5 ? 0.45 : 0.75;
  if (fract(seed * 7.31) >= share || bay <= 3.0 || u <= 1.6 || u >= len - 1.6) return false;
  return mod(k + floor(fract(seed * 13.7) * 3.0), fract(seed * 3.77) > 0.5 ? 3.0 : 2.0) < 0.5;
}
float cityWindowBay(float style, float density) { return (style < 0.5 ? 3.3 : style < 1.5 ? 4.6 : style < 2.5 ? 3.3 : 3.4) * (1.0 + 0.3 * (1.0 - density)); }`;

const fract = (x) => x - Math.floor(x);
/** Same rule as cityBalcony: does window column k (centre u metres along the wall) have balconies? */
export function balconyColumn(style, seed, k, u, len, bay) {
  const share = [0.66, 0, 0.45, 0.75][style] ?? 0;
  if (fract(seed * 7.31) >= share || bay <= 3 || u <= 1.6 || u >= len - 1.6) return false;
  return (k + Math.floor(fract(seed * 13.7) * 3)) % (fract(seed * 3.77) > 0.5 ? 3 : 2) === 0;
}

/** Outer walls of a building: start point, outward normal, direction, length. */
export function* walls(b, minLen = 0) {
  const r = b.rings[0];
  for (let i = 0; i < r.length; i += 2) {
    const j = (i + 2) % r.length, dx = r[j] - r[i], dz = r[j + 1] - r[i + 1], len = Math.hypot(dx, dz);
    if (len < Math.max(minLen, 1e-3)) continue;
    yield { x: r[i], z: r[i + 1], tx: dx / len, tz: dz / len, nx: dz / len, nz: -dx / len, len };
  }
}

const hash = (...v) => { let h = 2166136261; for (const x of v) { h ^= Math.round(x * 64) | 0; h = Math.imul(h, 16777619); h ^= h >>> 13; } return ((h >>> 0) % 65536) / 65536; };

/**
 * What hangs on the walls, placed on the window grid:
 *   balconies  iron railings (historic, commercial centre) or stone fronts (newer flats), in columns
 *   acs        condenser units beside upper windows (everywhere but the Old City)
 *   pipes      rain pipes at wall ends
 */
export function wallDetails(buildings, terrain = null) {
  const balconies = [], stone = [], acs = [], pipes = [];
  for (const b of buildings) {
    if (b.kind !== 'building' || b.facade[1] < 0.5 || b.heightAboveGround < 6) continue;
    const style = Math.floor(b.facade[2] / 2 + 0.01), seed = Math.fround(b.facade[0]);
    if (style === 1) continue;
    const solid = style === 0 && fract(seed * 5.3) < 0.7;
    const shops = b.facade[2] % 2 === 1;
    for (const w of walls(b, 1.9)) {
      const { count, bay } = windowBays(w.len, style, b.facade[1]);
      const ry = Math.atan2(w.nx, w.nz);
      for (let k = 0; k < count; k++) {
        const u = (k + 0.5) * bay, column = balconyColumn(style, seed, k, u, w.len, bay);
        const street = Math.max(b.facade[3], terrain?.heightAt(w.x + w.tx * u + w.nx, w.z + w.tz * u + w.nz) ?? -Infinity);
        for (let f = 0; ; f++) { // storeys count down from the roof, as in the shader
          const y = b.height - 0.35 - (f + 1) * FLOOR;
          if (y - street < (shops ? 3.0 : 2.4)) break;
          if (column) (solid ? stone : balconies).push({ x: w.x + w.tx * u, y: y + 0.02, z: w.z + w.tz * u, ry, sx: 1, sy: 1, sz: 1, color: solid ? b.color : 0xffffff });
          else if (hash(seed, w.x, k, f, 3) < 0.13) {
            const a = u + (hash(seed, k, f) < 0.5 ? -1 : 1) * Math.min(1.35, bay / 2 - 0.45);
            acs.push({ x: w.x + w.tx * a + w.nx * 0.24, y: y + 0.5, z: w.z + w.tz * a + w.nz * 0.24, ry, sx: 1, sy: 1, sz: 1, color: 0xffffff });
          }
        }
      }
      if (w.len > 7 && hash(seed, w.x, 9) < 0.55) {
        const u = hash(seed, w.z, 1) < 0.5 ? 0.35 : w.len - 0.35;
        pipes.push({ x: w.x + w.tx * u + w.nx * 0.07, y: b.base, z: w.z + w.tz * u + w.nz * 0.07, sx: 0.1, sy: b.height - b.base, sz: 0.1, ry, color: hash(seed, 2) < 0.5 ? 0xb8ab97 : 0x7c7267 });
      }
    }
  }
  return { balconies, stone, acs, pipes };
}

/**
 * Parapet of a flat roof: the coping (slightly proud of the wall) and the inner face. The outer
 * face is the wall itself, which extrudeBuilding continues above the roof.
 * tri(a, b, c, normal) receives the triangles; inset / outset corners are mitred.
 */
export function parapet(rings, y, height, tri, { thick = 0.26, proud = 0.07, lip = 0.13 } = {}) {
  const top = y + height;
  for (const r of rings) {
    const n = r.length / 2;
    const at = (i, off) => {
      const p = ((i - 1 + n) % n) * 2, c = (i % n) * 2, q = ((i + 1) % n) * 2;
      let ax = r[c] - r[p], az = r[c + 1] - r[p + 1], bx = r[q] - r[c], bz = r[q + 1] - r[c + 1];
      const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1;
      const n1x = az / la, n1z = -ax / la, n2x = bz / lb, n2z = -bx / lb;
      const mx = n1x + n2x, mz = n1z + n2z, k = Math.min(2.5, 2 / Math.max(0.2, mx * mx + mz * mz));
      return [r[c] + mx * k * off, r[c + 1] + mz * k * off];
    };
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, dx = r[j * 2] - r[i * 2], dz = r[j * 2 + 1] - r[i * 2 + 1], len = Math.hypot(dx, dz);
      if (len < 0.05) continue;
      const N = [dz / len, 0, -dx / len], I = [-N[0], 0, -N[2]];
      const o0 = at(i, proud), o1 = at(j, proud), i0 = at(i, -thick), i1 = at(j, -thick);
      const quad = (a, b, c, d, nn, coping) => { tri(a, b, c, nn, coping); tri(a, c, d, nn, coping); };
      quad([o0[0], top, o0[1]], [o1[0], top, o1[1]], [i1[0], top, i1[1]], [i0[0], top, i0[1]], [0, 1, 0], true);
      quad([o0[0], top - lip, o0[1]], [o1[0], top - lip, o1[1]], [o1[0], top, o1[1]], [o0[0], top, o0[1]], N, true);
      quad([i0[0], y, i0[1]], [i1[0], y, i1[1]], [i1[0], top, i1[1]], [i0[0], top, i0[1]], I, false);
    }
  }
}
