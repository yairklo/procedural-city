import { discInside, distanceToEdges, pointInRings, ringsBounds } from './footprint.js';

export function neighbourhood(lat, lon) {
  if (lat >= 31.765 && lat < 31.769 && lon >= 35.205 && lon < 35.212) return 'katamon';
  if (lat >= 31.765 && lat < 31.772 && lon >= 35.212 && lon < 35.221) return 'talbiya';
  if (lat >= 31.769 && lat < 31.776 && lon >= 35.205 && lon < 35.217) return 'rehavia';
  return null;
}

const playgrounds = new Set(['גן נילי', 'גן ד"ר אברהם טיכו', 'גן פעמון הדרור', 'גן סאקר']);
const gardens = new Set(['גן השושנים', 'גן העצמאות']);
const squares = new Set(['גן חביבה', 'בוסתן ברודי', 'כיכר מולכו', 'גן בלומפילד', 'בוסתן ליאור', "גן מעלה צ'רלס קלור"]);

// Reserve usable ground before the ordinary park tree scatter. Use the
// collision index and the same map polygons the roads and lawns render.
export function gardenPlan({ buildings, parks, terrain, collision, roadsAt, rng }) {
  const lawns = [];
  const items = {},
    paths = [],
    sights = [];
  const ground = terrain.heightAt;
  const put = (key, x, z, ry = 0, scale = 1, y = ground(x, z)) => {
    (items[key] ??= []).push({ x, y, z, ry, sx: scale, sy: scale, sz: scale, color: 0xffffff });
  };
  function obstacle(x, z, rx, rz, h, kind = 'prop', y = ground(x, z)) {
    collision.add({
      minX: x - rx,
      maxX: x + rx,
      minZ: z - rz,
      maxZ: z + rz,
      minY: y - 0.12,
      maxY: y + h,
      kind,
      ref: 'garden',
    });
  }
  function free(x, z, r) {
    const y = ground(x, z);
    if (collision.queryAABB(x - r, y - 0.16, z - r, x + r, y + 2.6, z + r).length) return false;
    if (roadsAt(x, z).length) return false;
    if (r > 0.55)
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        if (roadsAt(x + Math.cos(a) * r, z + Math.sin(a) * r).length) return false;
      }
    return true;
  }
  function tree(x, z, scale) {
    put('canopy', x, z, rng.next() * 6.28, scale);
    obstacle(x, z, 0.19, 0.19, 3 * scale, 'tree');
  }
  const baseRng = rng;
  for (const park of parks) {
    rng = baseRng.fork(park.id);
    const name = park.name;
    const play = playgrounds.has(name),
      formal = gardens.has(name);
    if (!play && !formal && !squares.has(name)) continue;
    const b = ringsBounds(park.rings);
    const cx = (b.minX + b.maxX) / 2,
      cz = (b.minZ + b.maxZ) / 2;
    const sample = () => [rng.range(b.minX, b.maxX), rng.range(b.minZ, b.maxZ)];
    let best = null,
      score = Infinity;
    const radius = play ? 5 : formal ? 3.5 : 1.65;
    for (let i = 0; i < 280; i++) {
      const [x, z] = sample();
      if (!discInside(park.rings, x, z, radius) || !free(x, z, radius)) continue;
      const slope = Math.abs(ground(x - 3, z) - ground(x + 3, z)) + Math.abs(ground(x, z - 3) - ground(x, z + 3));
      const cost = slope * 58 + Math.hypot(x - cx, z - cz) * 0.16;
      if (cost < score) {
        score = cost;
        best = { x, z };
      }
    }
    if (best) {
      const { x, z } = best,
        y = ground(x, z);
      const type =
        name.includes('טיכו') || name === 'גן סאקר' ? 'climber' : play ? 'playTower' : formal ? 'pavilion' : 'picnic';
      put(type, x, z, 0, 1, y);
      sights.push({ name, x, z, type });
      if (type === 'climber') {
        obstacle(x, z, 0.17, 0.17, 4.29);
        for (let k = 0; k < 6; k++)
          obstacle(x + Math.cos((k * Math.PI) / 3) * 3.8, z + Math.sin((k * Math.PI) / 3) * 3.8, 0.13, 0.13, 0.5);
      } else if (play) {
        obstacle(x, z, 0.93, 0.93, 1.46, 'prop', y);
        for (let k = 0; k < 6; k++) obstacle(x - 2.17 + k * 0.242, z, 0.125, 0.59, 0.193 + k * 0.234, 'prop', y);
        for (let k = 0; k < 7; k++)
          obstacle(x + 1.1 + k * 0.37, z, 0.19, 0.44, [1.48, 1.32, 1.05, 0.78, 0.53, 0.34, 0.29][k], 'prop', y);
        for (const u of [-3.42, 0.21]) for (const v of [1.97, 3.83]) obstacle(x + u, z + v, 0.11, 0.14, 2.5);
        for (const u of [-2.37, -0.86]) obstacle(x + u, z + 2.9, 0.33, 0.2, 0.59, 'prop', y);
      } else if (formal) {
        for (let k = 0; k < 8; k++)
          obstacle(x + 2.48 * Math.sin(k * 0.785398), z + 2.48 * Math.cos(k * 0.785398), 0.11, 0.11, 3);
        obstacle(x, z, 2.43, 2.43, 0.17, 'prop', y);
      } else obstacle(x, z, 1.1, 0.87, 0.84);
      // A walkable approach. Stop where the parcel ends or a mapped path begins.
      for (const sign of [-1, 1]) {
        const line = [x, z];
        for (let d = 1; d < 33; d++) {
          const px = x + Math.sin(d * 0.13) * Math.max(0, d - 5) * 0.075,
            pz = z + sign * d;
          if (!pointInRings(park.rings, px, pz)) break;
          line.push(px, pz);
          if (roadsAt(px, pz).length) break;
        }
        if (line.length >= 4) paths.push(line);
      }
      if (formal || play) {
        for (const sign of [-1, 1]) {
          const px = x + sign * (play ? 7.4 : 9.4),
            pz = z + (play ? -3.2 : 0);
          if (!discInside(park.rings, px, pz, 3.39) || !free(px, pz, 3)) continue;
          put('pergola', px, pz);
          for (const u of [-2.6, 2.6]) for (const v of [-1.5, 1.5]) obstacle(px + u, pz + v, 0.17, 0.17, 3);
          obstacle(px, pz - 0.69, 1.91, 0.31, 1.08);
        }
      }
      if (formal) {
        for (let u = -3; u <= 3; u++)
          if (u !== 0)
            for (let v = -3; v <= 3; v++) {
              const theta = ((v + 3) * Math.PI) / 7 + u;
              const px =
                name === 'גן העצמאות'
                  ? x + Math.cos(theta) * (13 + u * 1.82)
                  : x + Math.sign(u) * (2.2 + Math.abs(u) * 3.36);
              const pz = name === 'גן העצמאות' ? z + Math.sin(theta) * (13 + u * 1.82) : z + v * 3.6;
              if (discInside(park.rings, px, pz, 1.45) && free(px, pz, 1.35)) {
                put('roseBed', px, pz, rng.next() * 6.28);
                obstacle(px, pz, 1.02, 1.02, 0.68);
              }
            }
      }
    }
    const size = (b.maxX - b.minX) * (b.maxZ - b.minZ);
    const n = Math.min(560, Math.ceil(size / 34));
    for (let i = 0; i < n; i++) {
      const [x, z] = sample();
      if (!pointInRings(park.rings, x, z) || distanceToEdges(park.rings, x, z) < 1.45) continue;
      if (best && (Math.hypot(x - best.x, z - best.z) < 6.5 || Math.abs(x - best.x) < 2.3)) continue;
      if (i % 3 && !roadsAt(x, z).length) {
        put('grasses', x, z, rng.next() * 6.28);
        put('grasses', x + 0.7, z + 0.39, rng.next() * 6.28, 0.83);
      }
      if (!free(x, z, 2.7)) continue;
      if (i % 12 === 0) {
        put('picnic', x, z);
        obstacle(x, z, 1.11, 0.88, 0.85);
      } else if (i % 5 === 0) {
        put('roseBed', x, z, rng.next() * 6.28, 0.85);
        obstacle(x, z, 0.89, 0.89, 0.64);
      } else tree(x, z, rng.range(0.73, 1.29));
    }
  }

  // Place short sections of planted limestone wall in the setback. Keep a
  // gap in the middle and reject narrow spaces and traffic lanes.
  rng = baseRng.fork('walls');
  for (const b of buildings) {
    if (!b.district || b.kind !== 'building' || b.area < 65 || b.retail) continue;
    const ring = b.rings[0];
    let segments = 0;
    let doorstep = false;
    for (let i = 0; i < ring.length; i += 2) {
      const j = (i + 2) % ring.length;
      const dx = ring[j] - ring[i],
        dz = ring[j + 1] - ring[i + 1],
        l = Math.hypot(dx, dz);
      if (l < 7 || segments >= 2) continue;
      const nx = dz / l,
        nz = -dx / l;
      const mx = ring[i] + dx * 0.5,
        mz = ring[i + 1] + dz * 0.5;
      if (![5, 8, 12, 16].some((d) => roadsAt(mx + d * nx, mz + d * nz).length)) continue;
      segments++;
      if (!doorstep && l > 6 && free(mx + nx * 1.25, mz + nz * 1.25, 0.69)) {
        const floor = ground(mx + nx * 0.63, mz + nz * 0.63);
        if (floor + 3 < b.height) {
          put('entrance', mx, mz, Math.atan2(nx, nz), 1, floor);
          doorstep = true;
          // Stagger projecting balconies instead of repeating a fixed grid.
          for (let y = b.groundY + 3.42; y < b.height - 2.61; y += 3.2) {
            if (y < floor + 3 || !rng.chance(0.62)) continue;
            const offset = b.district === 'katamon' ? 0 : Math.min(2.4, l * 0.24);
            put('balcony', mx + (offset * dx) / l, mz + (offset * dz) / l, Math.atan2(nx, nz), 1, y);
          }
        }
      }
      for (let d = 1.48; d < Math.min(l - 1, 16); d += 2.22) {
        if (Math.abs(d - l * 0.5) < 1.86) continue;
        const x = ring[i] + (dx * d) / l + nx * 2.46,
          z = ring[i + 1] + (dz * d) / l + nz * 2.46;
        if (!free(x, z, 1.05)) continue;
        if (rng.next() < 0.21) tree(x, z, rng.range(0.57, 0.86));
        else {
          put('gardenWall', x, z, Math.atan2(nx, nz));
          // Follow the actual wall tangent, leaving a gap for the entry path.
          const lawn = [];
          for (const [u, v] of [
            [-1.1, -2.28],
            [1.1, -2.28],
            [1.1, 0.14],
            [-1.1, 0.14],
          ])
            lawn.push(x + (u * dx) / l + nx * v, z + (u * dz) / l + nz * v);
          lawns.push(lawn);
          for (const step of [-0.72, 0, 0.72]) obstacle(x + (dx * step) / l, z + (dz * step) / l, 0.32, 0.32, 1.1);
        }
      }
    }
  }
  // Seat coordinates are relative to the timber bench. A separate stream
  // keeps visitor changes from moving gardens or their collision boxes.
  const visitors = [];
  const looks = baseRng.fork('visitors');
  for (const seat of items.pergola ?? []) {
    for (const side of [-1, 1]) {
      visitors.push({
        x: seat.x + side * 0.73,
        y: seat.y,
        z: seat.z - 0.69,
        yaw: Math.PI - side * 0.46,
        phase: looks.next() * 6.28,
        scale: 1,
        girth: looks.range(0.9, 1.06),
        seated: true,
        skin: looks.next(),
        hair: looks.next(),
        moving: 0,
        lower: 0x303f54,
        color: looks.pick([0xdd9355, 0x7a3641, 0x2d605c, 0x4b698c]),
      });
    }
  }
  for (const p of sights) {
    const side = p.type === 'climber' ? -1 : 1;
    const px = p.x + side * 3.15,
      pz = p.z + 3.5;
    if (!free(px, pz, 0.74)) continue;
    for (const child of [false, true]) {
      const x = px + (child ? 0.7 : 0);
      visitors.push({
        x,
        y: ground(x, pz) + 0.04,
        z: pz,
        yaw: side * 0.57,
        phase: looks.next() * 6.28,
        scale: child ? 0.71 : 1.01,
        girth: 1,
        skin: looks.next(),
        hair: looks.next(),
        moving: 0,
        lower: 0x264262,
        color: child ? 0xe09825 : looks.pick([0x387378, 0x873d4e, 0x487591]),
      });
    }
  }
  return { items, paths, sights, visitors, lawns };
}
