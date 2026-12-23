// Foliage: the leaf atlas, and the material shared by every plant and street prop.
//
// The atlas is painted in plain JavaScript (no canvas, so it also works in tests and needs no
// download): each cell holds a spray of leaves drawn back to front, dark to light. Its mip
// levels are built here too, with the alpha of every cell rescaled so the leaf coverage stays
// constant: ordinary mipmaps average thin leaves away and trees go bald in the distance.
//
// Solid parts (iron, stone, bark) use the same material. Texel (0,0) is opaque white, so
// geometry without UVs, or with all UVs at zero, is simply untextured.

import * as THREE from 'three';

const GRID = 4; // cells per side
/** Atlas cells: column, row. Sprays grow from the bottom centre (v = 0) of their cell. */
export const CELLS = Object.freeze({
  solid: [0, 0], olive: [1, 0], olive2: [2, 0], broad: [3, 0],
  broad2: [0, 1], pine: [1, 1], cypress: [2, 1], cypress2: [3, 1],
  bougainvillea: [0, 2], geranium: [1, 2], rosemary: [2, 2], grass: [3, 2],
  rose: [0, 3], bark: [1, 3], hedge: [2, 3], dryGrass: [3, 3],
});

/** [u0, v0, u1, v1] of a cell, inset so filtering doesn't reach the neighbours. */
export function cellUV(name) {
  const [c, r] = CELLS[name];
  const pad = 0.012;
  return [(c + pad) / GRID, (r + pad) / GRID, (c + 1 - pad) / GRID, (r + 1 - pad) / GRID];
}

// --- painting -----------------------------------------------------------------------------------

function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x9e3779b9) | 0;
    let t = s ^ (s >>> 16);
    t = Math.imul(t, 0x21f0aaad);
    t ^= t >>> 15;
    t = Math.imul(t, 0x735a2d97);
    return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
  };
}

const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];

/** A square painting surface with coordinates in 0..1 (y up), stored as RGBA floats. */
function painter(n, ground) {
  const px = new Float32Array(n * n * 4);
  const g = rgb(ground);
  for (let i = 0; i < n * n; i++) px.set(g, i * 4); // colour under the transparent texels: no fringes
  const put = (i, c, k, a) => {
    if (a <= 0) return;
    const o = i * 4;
    px[o] += (Math.min(255, c[0] * k) - px[o]) * a;
    px[o + 1] += (Math.min(255, c[1] * k) - px[o + 1]) * a;
    px[o + 2] += (Math.min(255, c[2] * k) - px[o + 2]) * a;
    px[o + 3] += (1 - px[o + 3]) * a;
  };
  /**
   * One leaf from (x, y) along `angle` (0 = up). `belly` is where it is widest (0..1). Its two
   * halves catch the light differently and a paler rib runs between them.
   */
  function leaf(x, y, angle, len, width, color, k = 1, { belly = 0.42, rib = 1.25, split = 0.16 } = {}) {
    const dx = Math.sin(angle), dy = Math.cos(angle);
    const L = len * n, W = width * n * 0.5, X = x * n, Y = y * n;
    const ex = X + dx * L, ey = Y + dy * L, m = W + 1;
    const x0 = Math.max(1, Math.floor(Math.min(X, ex) - m)), x1 = Math.min(n - 2, Math.ceil(Math.max(X, ex) + m));
    const y0 = Math.max(1, Math.floor(Math.min(Y, ey) - m)), y1 = Math.min(n - 2, Math.ceil(Math.max(Y, ey) + m));
    const p = belly * 1.5, q = (1 - belly) * 1.5;
    const peak = (p / (p + q)) ** p * (q / (p + q)) ** q;
    for (let j = y0; j <= y1; j++) {
      const v = j + 0.5 - Y;
      // Only the part of the row inside the leaf's (slanted) strip.
      let i0 = x0, i1 = x1;
      if (Math.abs(dy) > 0.05) {
        const mid = X + (v * dx) / dy, half = m / Math.abs(dy) + 1;
        i0 = Math.max(x0, Math.floor(mid - half));
        i1 = Math.min(x1, Math.ceil(mid + half));
      }
      for (let i = i0; i <= i1; i++) {
        const u = i + 0.5 - X;
        const t = (u * dx + v * dy) / L;
        if (t <= 0 || t >= 1) continue;
        const s = u * dy - v * dx;
        const w = (W * t ** p * (1 - t) ** q) / peak;
        const a = Math.min(1, w - Math.abs(s) + 0.5);
        if (a <= 0) continue;
        const onRib = Math.max(0, 1 - Math.abs(s) / Math.max(0.7, W * 0.13));
        put(j * n + i, color, k * (1 + (s > 0 ? split : -split) + (rib - 1) * onRib + 0.12 * (t - 0.5)), a);
      }
    }
  }
  function twig(x0, y0, x1, y1, r, color, k = 1) {
    const L = Math.hypot(x1 - x0, y1 - y0);
    leaf(x0, y0, Math.atan2(x1 - x0, y1 - y0), L, r * 2, color, k, { belly: 0.3, rib: 1, split: 0.1 });
  }
  function disc(x, y, r, color, k = 1) {
    const R = r * n, X = x * n, Y = y * n;
    for (let j = Math.max(1, Math.floor(Y - R)); j <= Math.min(n - 2, Math.ceil(Y + R)); j++)
      for (let i = Math.max(1, Math.floor(X - R)); i <= Math.min(n - 2, Math.ceil(X + R)); i++) {
        const d = Math.hypot(i + 0.5 - X, j + 0.5 - Y);
        put(j * n + i, color, k * (1 + (0.18 * (j - Y)) / R), Math.min(1, R - d + 0.5));
      }
  }
  return { n, px, leaf, twig, disc };
}

const pick = (list, r) => list[Math.floor(r() * list.length)];

/**
 * A rounded mass of leafy twigs. Twigs start near the lower middle and fan out; `leafAt`
 * paints the leaves of one twig. Layers go from the shaded inside to the lit outside.
 */
function mass(p, r, { twigs, reach, wood, leafAt, spread = 2.3 }) {
  for (let i = 0; i < twigs; i++) {
    const depth = i / twigs; // 0 back, 1 front
    const a = (r() - 0.5) * 2 * spread;
    const ox = 0.5 + (r() - 0.5) * 0.3, oy = 0.36 + (r() - 0.5) * 0.24;
    const len = reach * (0.55 + 0.45 * r());
    let x = Math.min(0.94, Math.max(0.06, ox + Math.sin(a) * len));
    let y = Math.min(0.95, Math.max(0.05, oy + Math.cos(a) * len));
    p.twig(ox, oy, x, y, 0.006, wood, 0.55 + 0.4 * depth);
    leafAt(ox, oy, x, y, a, 0.5 + 0.55 * depth, depth);
  }
}

const PAINT = {
  solid: (p) => { for (let i = 0; i < p.px.length; i++) p.px[i] = i % 4 === 3 ? 1 : 255; },

  // Olive: narrow leaves in opposite pairs, grey-green above and silver below.
  olive: (p, r) => olive(p, r, 46),
  olive2: (p, r) => olive(p, r, 34),

  // Ficus / plane-like street tree: glossy ovate leaves.
  broad: (p, r) => broad(p, r, 64, [0x6b7650, 0x606c49, 0x7a8259, 0x737a54]),
  broad2: (p, r) => broad(p, r, 48, [0x747d55, 0x65704a, 0x848961, 0x6d7650]),
  hedge: (p, r) => {
    for (let i = 0; i < 700; i++) {
      const d = i / 700, a = r() * 6.28, q = Math.sqrt(r()) * 0.45;
      const x = 0.5 + Math.cos(a) * q, y = 0.46 + Math.sin(a) * q * 0.95;
      p.leaf(x, y, (r() - 0.5) * 4, 0.066, 0.035, rgb(pick([0x65704a, 0x727b54, 0x5b6643, 0x80865d], r)), 0.45 + 0.6 * d);
    }
  },

  // Aleppo pine: tufts of fine needles at the twig ends.
  pine: (p, r) => {
    for (let i = 0; i < 40; i++) {
      const d = i / 40, a = r() * 6.28, q = Math.sqrt(r()) * 0.34;
      const x = 0.5 + Math.cos(a) * q, y = 0.48 + Math.sin(a) * q;
      p.twig(0.5 + (x - 0.5) * 0.4, 0.2 + (y - 0.2) * 0.5, x, y, 0.007, rgb(0x5d4c3a), 0.6 + 0.3 * d);
      const c = rgb(pick([0x6a7552, 0x778059, 0x5f6b4a, 0x838a62], r));
      for (let k = 0; k < 40; k++)
        p.leaf(x, y, (r() - 0.5) * 5.4 + (x - 0.5), 0.1 + 0.055 * r(), 0.0085, c, (0.48 + 0.6 * d) * (0.85 + 0.3 * r()), { belly: 0.3, rib: 1 });
    }
  },

  // Italian cypress: upright, scaly, feathery sprays.
  cypress: (p, r) => cypress(p, r, 95),
  cypress2: (p, r) => cypress(p, r, 72),

  // Bougainvillea: papery magenta bracts in threes over sparse leaves.
  bougainvillea: (p, r) => {
    mass(p, r, {
      twigs: 26, reach: 0.44, wood: rgb(0x5f4a38),
      leafAt: (x0, y0, x1, y1, a, k) => {
        for (let i = 0; i < 9; i++) {
          const t = 0.2 + 0.8 * r();
          p.leaf(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, a + (r() - 0.5) * 3, 0.085, 0.045, rgb(pick([0x5f7040, 0x6d7b48], r)), k * 0.95);
        }
      },
    });
    for (let i = 0; i < 95; i++) {
      const a = r() * 6.28, q = Math.sqrt(r()) * 0.4, t = r() * 6.28, d = i / 95;
      const x = 0.5 + Math.cos(a) * q, y = 0.5 + Math.sin(a) * q;
      const c = rgb(pick([0xa65580, 0x964c74, 0xb46e90, 0x9e5a86], r));
      for (let k = 0; k < 3; k++) p.leaf(x, y, t + k * 2.09, 0.052, 0.046, c, 0.6 + 0.5 * d, { belly: 0.55, rib: 1.12, split: 0.12 });
      p.disc(x, y, 0.005, rgb(0xf0e2bd));
    }
  },

  // Geranium: round leaves low down, flower heads on stalks above.
  geranium: (p, r) => {
    for (let i = 0; i < 90; i++) {
      const d = i / 90, x = 0.5 + (r() - 0.5) * 0.8, y = 0.05 + r() * 0.48 * (1 - Math.abs(x - 0.5) * 0.9);
      const c = rgb(pick([0x6b784d, 0x5f6f45, 0x7a8456], r));
      for (let k = -2; k <= 2; k++) p.leaf(x, y, k * 0.62 + (x - 0.5), 0.072, 0.052, c, 0.5 + 0.55 * d, { belly: 0.7, rib: 1.1 });
    }
    for (let i = 0; i < 13; i++) {
      const x = 0.13 + 0.74 * (i / 12) + (r() - 0.5) * 0.05, y = 0.6 + 0.26 * r();
      p.twig(0.5 + (x - 0.5) * 0.7, 0.25, x, y, 0.006, rgb(0x6c7a48), 0.9);
      const c = rgb(pick([0xac4a40, 0xb8574a, 0xc2787a, 0x9e4142], r));
      for (let k = 0; k < 26; k++) {
        const a = r() * 6.28, q = Math.sqrt(r()) * 0.05;
        p.disc(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.8, 0.013, c, 0.7 + 0.4 * (k / 26));
      }
    }
  },

  // Rosemary / lavender: upright spikes with small blue-violet flowers.
  rosemary: (p, r) => {
    for (let i = 0; i < 54; i++) {
      const d = i / 54, x = 0.5 + (r() - 0.5) * 0.44, a = (x - 0.5) * 1.5 + (r() - 0.5) * 0.35, len = 0.55 + 0.36 * r();
      const x1 = Math.min(0.95, Math.max(0.05, x + Math.sin(a) * len)), y1 = Math.min(0.95, 0.02 + Math.cos(a) * len);
      p.twig(x, 0.02, x1, y1, 0.006, rgb(0x6a6048), 0.6 + 0.3 * d);
      const c = rgb(pick([0x71805f, 0x7e8a6a, 0x64734f], r));
      for (let k = 0; k < 30; k++) {
        const t = 0.12 + 0.88 * (k / 30), s = k % 2 ? 1 : -1;
        p.leaf(x + (x1 - x) * t, 0.02 + (y1 - 0.02) * t, a + s * (0.75 - 0.4 * t), 0.05, 0.011, c, (0.5 + 0.55 * d) * (0.8 + 0.3 * t), { rib: 1.1 });
        if (t > 0.6 && r() < 0.28) p.disc(x + (x1 - x) * t + s * 0.012, 0.02 + (y1 - 0.02) * t, 0.011, rgb(0x8583ad), 0.75 + 0.3 * d);
      }
    }
  },

  grass: (p, r) => grass(p, r, [0x7d8452, 0x8e8f5c, 0x6d774a, 0xa39c68], 0.12),
  dryGrass: (p, r) => grass(p, r, [0xb7a570, 0xa69562, 0xc6b684, 0x958a5a], 0.55),

  rose: (p, r) => {
    for (let i = 0; i < 150; i++) {
      const d = i / 150, a = r() * 6.28, q = Math.sqrt(r());
      p.leaf(0.5 + Math.cos(a) * q * 0.36, 0.36 + Math.sin(a) * q * 0.32, (r() - 0.5) * 4, 0.1, 0.058, rgb(pick([0x616d4a, 0x6e7854, 0x566343], r)), 0.45 + 0.6 * d);
    }
    for (let i = 0; i < 11; i++) {
      const x = 0.16 + 0.68 * ((i * 0.618) % 1), y = 0.42 + 0.44 * ((i * 0.37 + 0.2) % 1);
      p.twig(0.5 + (x - 0.5) * 0.5, 0.2, x, y, 0.006, rgb(0x5f6e42), 0.8);
      const c = rgb([0xa9545a, 0xd3a39c, 0xe0d0b5, 0x9e4550][i % 4]);
      for (let ring = 0; ring < 3; ring++)
        for (let k = 0; k < 6; k++) p.leaf(x, y, k * 1.05 + ring * 0.5, 0.058 - ring * 0.015, 0.05 - ring * 0.012, c, 0.72 + 0.16 * ring, { belly: 0.7, rib: 1, split: 0.08 });
    }
  },

  // Bark: opaque, vertical plates and cracks. Trunks map u around and v along.
  bark: (p, r) => {
    const { n, px } = p;
    // Value noise, periodic around the trunk and stretched along it: plates between dark furrows.
    const layer = (nu, nv) => {
      const grid = Float32Array.from({ length: nu * (nv + 2) }, r);
      const ease = (t) => t * t * (3 - 2 * t);
      return (u, v) => {
        const x = u * nu, y = v * nv, i = Math.floor(x), j = Math.floor(y), fx = ease(x - i), fy = ease(y - j);
        const g = (a, b) => grid[b * nu + (a % nu)];
        return (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy;
      };
    };
    const broadPlates = layer(9, 5), furrows = layer(22, 7), grain = layer(64, 26);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const u = i / n, v = j / n;
        const crack = Math.max(0, 1 - Math.abs(furrows(u, v) - 0.5) * 9) * 0.26;
        const k = 0.78 + 0.2 * broadPlates(u, v) + 0.2 * grain(u, v) - crack;
        const o = (j * n + i) * 4;
        px[o] = 215 * k; px[o + 1] = 207 * k; px[o + 2] = 196 * k; px[o + 3] = 1;
      }
  },
};

function olive(p, r, twigs) {
  mass(p, r, {
    twigs, reach: 0.46, wood: rgb(0x6d6250),
    leafAt: (x0, y0, x1, y1, a, k) => {
      for (let i = 0; i < 11; i++) {
        const t = 0.15 + 0.85 * (i / 10), x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
        for (const s of [-1, 1]) {
          const silver = r() < 0.3;
          p.leaf(x, y, a + s * (0.55 + 0.5 * r()) * (1.15 - 0.5 * t), 0.072 + 0.024 * r(), 0.017,
            rgb(silver ? pick([0xa3a68e, 0x979b84], r) : pick([0x747a56, 0x686f4c, 0x7f8460], r)), k * (0.9 + 0.2 * r()), { belly: 0.45 });
        }
      }
    },
  });
}

function broad(p, r, twigs, greens) {
  mass(p, r, {
    twigs, reach: 0.44, wood: rgb(0x5e5140),
    leafAt: (x0, y0, x1, y1, a, k) => {
      for (let i = 0; i < 10; i++) {
        const t = 0.2 + 0.8 * (i / 9), s = i % 2 ? 1 : -1;
        p.leaf(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, a + s * (0.5 + 0.7 * r()), 0.068 + 0.026 * r(), 0.036, rgb(pick(greens, r)), k * (0.86 + 0.28 * r()), { belly: 0.4 });
      }
    },
  });
}

function cypress(p, r, sprays) {
  for (let i = 0; i < sprays; i++) {
    const d = i / sprays, x = 0.5 + (r() - 0.5) * 0.62, y = 0.02 + r() * 0.5 * (1 - Math.abs(x - 0.5));
    const a = (x - 0.5) * 0.7 + (r() - 0.5) * 0.3, len = 0.32 + 0.16 * r();
    const c = rgb(pick([0x535f47, 0x5d684f, 0x4a563f, 0x687256], r));
    for (let k = 0; k < 17; k++) {
      const t = k / 17, s = k % 2 ? 1 : -1;
      const X = Math.min(0.93, Math.max(0.07, x + Math.sin(a) * len * t)), Y = Math.min(0.9, y + Math.cos(a) * len * t);
      p.leaf(X, Y, a + s * (0.6 - 0.35 * t), 0.062 * (1.15 - 0.5 * t), 0.015, c, (0.42 + 0.62 * d) * (0.8 + 0.35 * t), { rib: 1.12 });
    }
  }
}

function grass(p, r, colors, heads) {
  for (let i = 0; i < 120; i++) {
    const d = i / 120, x = 0.5 + (r() - 0.5) * 0.5, lean = (x - 0.5) * 1.5 + (r() - 0.5) * 0.6, len = 0.4 + 0.52 * r();
    const c = rgb(pick(colors, r)), k = 0.55 + 0.5 * d;
    let px = x, py = 0.0;
    // Blades bend over: three pieces, each leaning further.
    for (let s = 0; s < 3; s++) {
      const a = lean * (0.5 + s * 0.45), l = len / 3;
      const nx = Math.min(0.96, Math.max(0.04, px + Math.sin(a) * l)), ny = Math.min(0.96, py + Math.cos(a) * l);
      p.leaf(px - (nx - px) * 0.25, py - (ny - py) * 0.25, Math.atan2(nx - px, ny - py), Math.hypot(nx - px, ny - py) * 1.5, 0.017 - s * 0.004, c, k * (0.8 + 0.12 * s), { rib: 1.1 });
      px = nx; py = ny;
    }
    if (r() < heads) p.leaf(px, py - 0.02, lean, 0.09, 0.02, rgb(0xcdbb8a), k);
  }
}

// --- texture ------------------------------------------------------------------------------------

const CUT = 0.5;

/** RGBA8 mip chain of the atlas. */
export function paintFoliageAtlas(size = 1024) {
  const n = size / GRID;
  const base = new Float32Array(size * size * 4);
  for (const [name, [c, r]] of Object.entries(CELLS)) {
    const p = painter(n, { olive: 0x73785a, olive2: 0x73785a, cypress: 0x4c5b3e, cypress2: 0x4c5b3e, pine: 0x65744a, bougainvillea: 0x8a4a66, dryGrass: 0xae9f6c, grass: 0x82865a, rosemary: 0x728062 }[name] ?? 0x637141);
    PAINT[name](p, random(c * 31 + r * 977 + 5));
    for (let j = 0; j < n; j++) base.set(p.px.subarray(j * n * 4, (j + 1) * n * 4), ((r * n + j) * size + c * n) * 4);
  }
  const levels = [{ s: size, d: base }];
  for (let s = size >> 1; s >= 1; s >>= 1) {
    const src = levels.at(-1).d, w = s * 2, d = new Float32Array(s * s * 4);
    for (let j = 0; j < s; j++)
      for (let i = 0; i < s; i++) {
        const o = (j * s + i) * 4;
        let W = 0, A = 0, x = 0, y = 0, z = 0;
        for (let q = 0; q < 4; q++) {
          const k = ((j * 2 + (q >> 1)) * w + i * 2 + (q & 1)) * 4, a = src[k + 3], g = a + 0.004; // weigh colours by alpha
          W += g;
          A += a;
          x += src[k] * src[k] * g;
          y += src[k + 1] * src[k + 1] * g;
          z += src[k + 2] * src[k + 2] * g;
        }
        d[o] = Math.sqrt(x / W);
        d[o + 1] = Math.sqrt(y / W);
        d[o + 2] = Math.sqrt(z / W);
        d[o + 3] = A / 4;
      }
    levels.push({ s, d });
  }
  // Per cell and level, the alpha gain that keeps the share of texels above the cut constant.
  const alphas = (d, s, c, r) => {
    const m = s / GRID, out = new Float32Array(m * m);
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) out[j * m + i] = d[((r * m + j) * s + c * m + i) * 4 + 3];
    return out.sort();
  };
  const scale = levels.map(() => ({}));
  for (const [name, [c, r]] of Object.entries(CELLS)) {
    if (name === 'solid' || name === 'bark') continue;
    const full = alphas(base, size, c, r);
    const want = full.reduce((n, a) => n + (a > CUT), 0) / full.length;
    let last = 1;
    levels.forEach(({ s, d }, l) => {
      if (l && s >= GRID * 4) {
        const a = alphas(d, s, c, r);
        const at = a[Math.min(a.length - 1, Math.floor(a.length * (1 - want)))];
        last = Math.min(5, Math.max(0.4, (CUT * 1.02) / Math.max(0.05, at)));
      }
      scale[l][name] = last;
    });
  }
  return levels.map(({ s, d }, l) => {
    const data = new Uint8Array(s * s * 4), m = s / GRID;
    for (let i = 0; i < d.length; i += 4) {
      data[i] = d[i] + 0.5;
      data[i + 1] = d[i + 1] + 0.5;
      data[i + 2] = d[i + 2] + 0.5;
      data[i + 3] = d[i + 3] * 255 + 0.5;
    }
    if (l && m >= 1)
      for (const [name, k] of Object.entries(scale[l])) {
        const [c, r] = CELLS[name];
        for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
          const o = ((r * m + j) * s + c * m + i) * 4 + 3;
          data[o] = Math.min(255, d[o] * k * 255);
        }
      }
    return { width: s, height: s, data };
  });
}

let atlas = null;
/** The shared leaf atlas texture (painted on first use, main thread only). */
export function foliageAtlas() {
  if (atlas) return atlas;
  const mips = paintFoliageAtlas();
  atlas = new THREE.DataTexture(mips[0].data, mips[0].width, mips[0].height);
  atlas.mipmaps = mips;
  atlas.generateMipmaps = false;
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.magFilter = THREE.LinearFilter;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.anisotropy = 4;
  atlas.name = 'foliage-atlas';
  atlas.needsUpdate = true;
  return atlas;
}

// --- material -----------------------------------------------------------------------------------

const time = { value: 0 }; // shared by the visible and the shadow pass

const WIND = /* glsl */ `
uniform float uWindTime;
vec3 foliageSway(vec3 p, float flex, vec3 root) {
  float phase = dot(root.xz, vec2(0.13, 0.17));
  float gust = 0.6 + 0.4 * sin(uWindTime * 0.37 + phase * 0.5);
  float a = sin(uWindTime * 1.15 + phase + p.y * 0.35);
  float b = sin(uWindTime * 3.1 + phase * 3.0 + dot(p, vec3(2.3, 1.7, 2.9)));
  float reach = min(1.0, max(0.0, p.y) * 0.22);
  return vec3(a + 0.35 * b, 0.25 * b, 0.6 * a - 0.4 * b) * flex * gust * (0.012 + 0.05 * reach);
}`;
const ROOT = /* glsl */ `
#ifdef USE_INSTANCING
  vec3 fRoot = (modelMatrix * instanceMatrix[3]).xyz;
#else
  vec3 fRoot = modelMatrix[3].xyz;
#endif`;

/**
 * Vertex-coloured props and plants. Per-vertex: aGlow (lantern glass at night) and
 * aSurf = (roughness, metalness, leaf). leaf > 0 is a
 * cut-out leaf card (the value is how far it sways), < 0 an opaque leafy core. Both get the atlas, crown-shaped normals on
 * both sides, light through the leaf, a colour of their own per tree, and wind.
 */
export function createFoliageMaterial(uniforms) {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.75, metalness: 0.1,
    map: foliageAtlas(), alphaTest: CUT, alphaToCoverage: true, side: THREE.DoubleSide,
  });
  // The ambient-occlusion pass redraws the scene with one override material that knows nothing
  // about leaf shapes: every card would occlude as a solid rectangle. This material draws
  // itself there instead and writes its normals.
  mat.allowOverride = false;
  const aoPass = { value: 0 };
  mat.onBeforeRender = (renderer, scene) => {
    time.value = (performance.now() / 1000) % 3600;
    aoPass.value = scene?.overrideMaterial ? 1 : 0;
  };
  mat.customProgramCacheKey = () => 'foliage-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = uniforms.uNight;
    shader.uniforms.uWindTime = time;
    shader.uniforms.uAoPass = aoPass;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aGlow;\nattribute vec3 aSurf;\nvarying float vGlow;\nvarying vec3 vSurf;\nvarying vec3 vLeafTint;\n${WIND}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vGlow = aGlow;
  vSurf = aSurf;
  vLeafTint = vec3(1.0);
  if (aSurf.z != 0.0) {
    ${ROOT}
    vec2 fHash = fract(sin(vec2(dot(fRoot.xz, vec2(12.99, 78.23)), dot(fRoot.xz, vec2(39.35, 11.14)))) * 4375.85);
    vLeafTint = mix(vec3(1.04, 1.0, 0.89), vec3(0.93, 1.0, 1.03), fHash.x) * mix(0.86, 1.12, fHash.y);
    transformed += foliageSway(transformed, abs(aSurf.z), fRoot);
  }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;\nuniform float uAoPass;\nvarying float vGlow;\nvarying vec3 vSurf;\nvarying vec3 vLeafTint;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vLeafTint;')
      // Alpha sharpened to one pixel, so 4x MSAA resolves the leaf edge.
      .replace('#include <alphatest_fragment>', /* glsl */ `
  float leafEdge = (diffuseColor.a - ${CUT.toFixed(2)}) / max(fwidth(diffuseColor.a), 0.001) + 0.5;
  diffuseColor.a = vSurf.z > 0.0 ? clamp(leafEdge, 0.0, 1.0) : 1.0;
  if (diffuseColor.a < mix(0.02, 0.5, uAoPass)) discard;`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
  if (abs(vSurf.z) > 0.001) { normal = normalize(vNormal); nonPerturbedNormal = normal; }
  // Leaves present themselves face-on to the occlusion pass: neighbouring cards would otherwise
  // block each other completely and turn the inside of every crown black.
  if (uAoPass > 0.5) { gl_FragColor = vec4((abs(vSurf.z) > 0.001 ? vec3(0.0, 0.0, 1.0) : normal) * 0.5 + 0.5, 1.0); return; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = vSurf.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = vSurf.y;')
      // Every light (already shadowed, whatever cascade it came from) also passes through leaves.
      .replace('#include <lights_physical_pars_fragment>', /* glsl */ `#include <lights_physical_pars_fragment>
void RE_Direct_Foliage(const in IncidentLight light, const in vec3 pos, const in vec3 n, const in vec3 v, const in vec3 ccn, const in PhysicalMaterial m, inout ReflectedLight o) {
  RE_Direct_Physical(light, pos, n, v, ccn, m, o);
  if (abs(vSurf.z) > 0.001) {
    float nl = dot(n, light.direction);
    float wrap = saturate((nl + 0.45) / 1.45) - saturate(nl);
    float through = 0.75 * pow(saturate(dot(-v, light.direction)), 4.0);
    o.directDiffuse += light.color * BRDF_Lambert(m.diffuseColor) * (wrap * 0.8 + through * vec3(1.12, 1.08, 0.58));
  }
}
#undef RE_Direct
#define RE_Direct RE_Direct_Foliage`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += vec3(1.0, 0.78, 0.45) * vGlow * (0.15 + 3.0 * uNight);
  // Light bounced around inside the crown: shaded leaves keep a little of their colour.
  totalEmissiveRadiance += diffuseColor.rgb * step(0.001, abs(vSurf.z)) * 0.17 * (1.0 - 0.9 * uNight);`);
  };
  mat.userData.depthMaterial = createFoliageDepthMaterial();
  mat.addEventListener('dispose', () => mat.userData.depthMaterial.dispose());
  return mat;
}

/** Shadow pass with the same leaf shapes and the same wind: set as mesh.customDepthMaterial. */
export function createFoliageDepthMaterial() {
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: foliageAtlas(), alphaTest: CUT });
  depth.customProgramCacheKey = () => 'foliage-depth-v1';
  depth.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = time;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLeaf;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n  if (vLeaf <= 0.0) diffuseColor.a = 1.0;');
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 aSurf;\nvarying float vLeaf;\n${WIND}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vLeaf = aSurf.z;
  if (aSurf.z != 0.0) {
    ${ROOT}
    transformed += foliageSway(transformed, abs(aSurf.z), fRoot);
  }`);
  };
  return depth;
}
