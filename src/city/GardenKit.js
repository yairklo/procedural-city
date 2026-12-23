// Garden, park and doorstep models. Origin at ground level; footprints match the collision
// boxes placed by Gardens.js. All use the attributes of the foliage material (see Foliage.js).

import * as THREE from 'three';
import { propKit, stream, V } from './FoliageKit.js';
import { shadeTree } from './FoliageTrees.js';

const cedar = 0xa08262,
  teak = 0x6b5342,
  iron = 0x3d4441,
  stone = 0xd2c1a0,
  stoneLight = 0xe0d1b4,
  soil = 0x65533f;

/** Low planted limestone wall with an iron rail, rosemary behind and bougainvillea over it. */
function gardenWall() {
  const k = propKit();
  k.use('stone');
  k.box(0, 0.185, 0, 2.05, 0.85, 0.36, 0xa8967a, { bottom: false });
  // Three courses of dressed stone, joints staggered.
  const tones = [stone, 0xc4b08e, 0xdac9a8, 0xcbb795, 0xd6c4a6];
  [[-0.69, 0.02, 0.69], [-0.86, -0.34, 0.36, 0.87]].forEach((row, j) =>
    row.forEach((x, i) => {
      const w = j ? [0.33, 0.68, 0.7, 0.31][i] : [0.67, 0.72, 0.65][i];
      k.box(x, 0.13 + j * 0.29, 0, w, 0.272, 0.39 + 0.012 * ((i + j) % 2), tones[(i * 2 + j) % 5], { bottom: false });
    }),
  );
  k.slab(0, 0.615, 0, 2.13, 0.1, 0.46, stoneLight, { bevel: 0.024, top: true });
  k.use('iron');
  for (let i = -4; i <= 4; i++) k.beam(V(i * 0.242, 0.65, 0), V(i * 0.242, 1.12 + (i % 2 ? 0 : 0.03), 0), 0.011, iron, 3);
  for (const y of [0.76, 1.075]) k.box(0, y, 0, 2.06, 0.022, 0.03, iron);
  for (let i = 0; i < 6; i++) k.tuft(i * 0.36 - 0.9, 0.42 + 0.05 * Math.sin(i * 3), -0.27, 0.72, 0.8 + 0.12 * Math.sin(i * 2), 3, i % 3 === 1 ? ['hedge'] : ['rosemary'], { seed: i + 1, lean: 0.22 });
  k.cluster(V(0.42, 1.02, -0.06), 0.4, 8, ['bougainvillea'], { squash: 0.62, size: 1.35, seed: 4, flex: 0.4, heart: V(0.42, 0.7, -0.1), radius: 0.7 });
  k.cluster(V(-0.55, 0.92, 0.0), 0.3, 6, ['bougainvillea', 'hedge'], { squash: 0.7, size: 1.35, seed: 9, flex: 0.4, heart: V(-0.55, 0.65, -0.1), radius: 0.55 });
  return k.bake();
}

/** Round stone bed of roses edged with herbs. */
function roseBed() {
  const k = propKit(), rnd = stream(12);
  k.use('stone');
  k.lathe(0, 0, 0, [[1.3, -0.4], [1.3, 0.12], [1.33, 0.14], [1.33, 0.2], [1.3, 0.225], [1.13, 0.225], [1.11, 0.12]], 16, stone);
  k.use('soil');
  k.lathe(0, 0, 0, [[1.13, 0.15], [0.5, 0.21], [0, 0.22]], 10, soil);
  for (let i = 0; i < 15; i++) {
    const a = 2.4 * i, r = Math.sqrt((i + 0.4) / 16) * 0.95, inner = i < 8;
    k.tuft(r * Math.sin(a), 0.14, r * Math.cos(a), inner ? 0.68 : 0.52, inner ? 0.86 + 0.12 * rnd() : 0.42, inner ? 4 : 3, inner ? ['rose'] : i % 3 ? ['rosemary'] : ['geranium'], { seed: i + 2, lean: inner ? 0.2 : 0.42 });
  }
  return k.bake();
}

/** Octagonal iron bandstand on a stepped stone base under a ribbed copper roof. */
function pavilion() {
  const k = propKit();
  const at = (a, r, y) => V(Math.sin(a) * r, y, Math.cos(a) * r);
  const T = Math.PI / 4;
  k.use('stone');
  k.lathe(0, 0, 0, [[2.96, -0.47], [2.96, -0.02], [2.92, 0.02], [2.82, 0.02], [2.82, 0.14], [2.79, 0.17], [0, 0.17]], 8, stone, { faceted: true });
  k.use('iron');
  for (let i = 0; i < 8; i++) {
    const a = i * T, b = a + T, p = at(a, 2.48, 0);
    // Cast column: plinth, ring, slim shaft, capital.
    k.lathe(p.x, 0.15, p.z, [[0.13, 0], [0.13, 0.16], [0.075, 0.22], [0.065, 0.62], [0.085, 0.66], [0.05, 0.72], [0.042, 2.62], [0.075, 2.68], [0.05, 2.74], [0.1, 2.92]], 6, iron, { faceted: false });
    k.beam(at(a, 2.48, 3.1), at(b, 2.48, 3.1), 0.075, iron, 4);
    if (i % 2) {
      for (let j = 1; j < 9; j++) {
        const q = at(a, 2.46, 0).lerp(at(b, 2.46, 0), j / 9);
        k.beam(V(q.x, 0.24, q.z), V(q.x, 1.08, q.z), 0.011, iron, 3);
      }
      k.beam(at(a, 2.46, 0.27), at(b, 2.46, 0.27), 0.018, iron, 4);
      k.use('wood');
      k.beam(at(a, 2.46, 1.1), at(b, 2.46, 1.1), 0.036, teak, 5);
      k.use('iron');
    }
    // Curved brackets under the eaves.
    for (const s of [-1, 1]) k.tube([at(a, 2.48, 2.45), at(a + 0.05 * s, 2.47, 2.8), at(a + 0.2 * s, 2.44, 3.04)], 0.02, 3, iron);
    k.use('paint');
    k.tube([at(a, 3.16, 3.17), at(a, 1.75, 3.98), at(a, 0.34, 4.86)], [0.045, 0.035, 0.03], 4, 0x7f9486);
    k.use('iron');
  }
  k.use('paint');
  k.lathe(0, 0, 0, [[3.12, 3.08], [3.17, 3.17], [1.76, 3.93], [0.36, 4.78], [0.36, 5.02], [0.6, 5.05], [0.3, 5.38], [0.07, 5.62]], 8, 0x71877a, { faceted: true });
  k.use('wood');
  k.lathe(0, 0, 0, [[0.36, 4.7], [3.1, 3.09]], 8, 0x93714f, { faceted: true }); // boarded ceiling
  k.use('brass');
  k.lathe(0, 5.6, 0, [[0.03, 0], [0.09, 0.08], [0.07, 0.16], [0.015, 0.24], [0, 0.26]], 6, 0xb99a62, { faceted: false });
  k.use('iron');
  k.beam(V(0, 3.05, 0), V(0, 4.4, 0), 0.012, iron, 3);
  k.lathe(0, 2.62, 0, [[0.05, 0], [0.19, 0.03], [0.19, 0.06]], 6, iron, { faceted: true });
  k.lathe(0, 2.62, 0, [[0.21, 0.36], [0.03, 0.5]], 6, iron, { faceted: true });
  k.use('glaze', 1);
  k.lathe(0, 2.68, 0, [[0.13, 0], [0.18, 0.3]], 6, 0xffe2a8, { faceted: true });
  return k.bake();
}

/** Placement matrix: tilted by `a` in the XY plane. */
const place = (x, y, z, a) => new THREE.Matrix4().makeRotationZ(a).setPosition(x, y, z);

function plank(k, x, y, z, w, h, d, color) {
  k.slab(x, y, z, w, h, d, color, { bevel: 0.012, top: true, bottom: true });
}

/** Timber picnic table with A-frame legs. */
function picnic() {
  const k = propKit();
  k.use('wood');
  const tones = [cedar, 0xab8d6c, 0x957756, 0xa58665, 0x9b7d5d];
  for (const x of [-0.74, 0.74]) {
    for (const s of [-1, 1]) k.beam(V(x, -0.16, s * 0.68), V(x, 0.77, -s * 0.26), 0.05, teak, 4);
    k.box(x, 0.4, 0, 0.07, 0.11, 1.72, teak);
    k.box(x, 0.73, 0, 0.07, 0.08, 0.8, teak);
  }
  for (let i = -2; i <= 2; i++) plank(k, 0.012 * (i % 2), 0.795, i * 0.168, 2.22, 0.045, 0.155, tones[i + 2]);
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) plank(k, 0.01 * i, 0.476, s * (0.681 + i * 0.165), 2.2, 0.045, 0.15, tones[i + 1 + (s > 0 ? 2 : 0)]);
  return k.bake();
}

function playTower() {
  const k = propKit();
  const blue = 0x547a7c, coral = 0xa9674f, sun = 0xcaa566;
  k.use('wood');
  for (const x of [-0.85, 0.85]) for (const z of [-0.85, 0.85]) k.beam(V(x, -0.42, z), V(x, 3.27, z), 0.085, teak, 7);
  for (let i = -5; i <= 5; i++) k.box(i * 0.164, 1.4, 0, 0.152, 0.07, 1.82, i % 2 ? cedar : 0xab8d6c);
  for (const s of [-1, 1]) k.box(0, 1.31, s * 0.8, 1.7, 0.12, 0.06, teak);
  for (const s of [-1, 1]) {
    k.use('paint');
    k.slab(0, 2.29, 0.86 * s, 1.77, 0.08, 0.1, blue, { top: true });
    for (let i = -4; i <= 4; i++) k.box(i * 0.18, 1.864, 0.86 * s, 0.11, 0.8, 0.035, i % 2 ? cedar : sun, { bottom: false });
    k.use('wood');
    k.box(0, 3.16, s * 0.85, 1.94, 0.12, 0.1, teak);
  }
  k.use('cloth');
  k.lathe(0, 0, 0, [[1.62, 3.2], [1.7, 3.27], [0.86, 3.78], [0, 4.45]], 4, coral, { turn: Math.PI / 4 });
  k.use('wood');
  k.beam(V(0, 4.35, 0), V(0, 5, 0), 0.02, teak, 5);
  k.use('cloth');
  k.box(0.237, 4.83, 0, 0.45, 0.25, 0.012, sun);
  k.use('paint');
  // The slide: a smooth trough with rolled edges.
  const ramp = [[0.82, 1.47], [1.17, 1.43], [1.56, 1.24], [2.09, 0.83], [2.61, 0.46], [3.02, 0.28], [3.54, 0.26]];
  for (let i = 1; i < ramp.length; i++) {
    const [x, y] = ramp[i - 1], [u, v] = ramp[i];
    const a = Math.atan2(v - y, u - x), l = Math.hypot(u - x, v - y) / 2 + 0.01;
    const up = V(-Math.sin(a), Math.cos(a), 0);
    k.slab(0, 0, 0, l * 2, 0.05, 0.8, sun, { bevel: 0, m: place((x + u) / 2, (y + v) / 2, 0, a) });
    for (const s of [-1, 1]) k.beam(V(x, y + 0.07, s * 0.4).addScaledVector(up, 0.02), V(u, v + 0.07, s * 0.4).addScaledVector(up, 0.02), 0.055, blue, 6);
  }
  k.use('wood');
  for (const s of [-1, 1]) k.beam(V(-2.55, -0.35, s * 0.57), V(-0.78, 1.45, s * 0.57), 0.06, teak, 5);
  for (let i = 0; i < 6; i++) k.box(-2.17 + i * 0.242, 0.14 + i * 0.234, 0, 0.226, 0.06, 1.18, cedar);
  for (const z of [-0.93, 0.93]) k.beam(V(-3.42, -0.37, 2.9 + z), V(-3.42, 2.66, 2.9), 0.07, teak, 6);
  for (const z of [1.97, 3.83]) k.beam(V(0.21, -0.38, z), V(0.21, 2.64, 2.9), 0.07, teak, 6);
  k.use('paint');
  k.beam(V(-3.6, 2.64, 2.9), V(0.4, 2.64, 2.9), 0.06, blue, 7);
  for (const x of [-2.37, -0.86]) {
    k.use('iron');
    for (const s of [-1, 1]) k.beam(V(x + s * 0.27, 2.64, 2.9), V(x + s * 0.27, 0.55, 2.9), 0.009, iron, 3);
    k.use('cloth');
    k.slab(x, 0.547, 2.9, 0.6, 0.05, 0.3, coral, { bevel: 0.018 });
  }
  return k.bake();
}

/** Panelled double door in a moulded stone surround with a canopy and wall lanterns. */
function entrance() {
  const k = propKit();
  const door = 0x53645c, panel = 0x60726a;
  k.use('wood');
  k.box(0, 1.22, 0.04, 1.62, 2.65, 0.12, 0x4b3c2e, { bottom: false });
  for (const side of [-1, 1]) {
    k.use('wood');
    k.box(side * 0.398, 1.13, 0.12, 0.768, 2.36, 0.07, door, { bottom: false });
    for (const [y, h] of [[0.42, 0.56], [1.12, 0.62]]) k.slab(side * 0.398, y, 0.16, 0.57, h, 0.03, panel, { bevel: 0.022, top: false, bottom: false });
    k.use('glaze');
    k.box(side * 0.398, 1.88, 0.158, 0.56, 0.62, 0.015, 0x26343a, { bottom: false });
    k.use('iron');
    for (let i = -1; i <= 1; i++) k.beam(V(side * 0.398 + i * 0.15, 1.57, 0.18), V(side * 0.398 + i * 0.15, 2.19, 0.18), 0.01, iron, 3);
    k.use('brass');
    k.beam(V(side * 0.08, 0.98, 0.215), V(side * 0.08, 1.26, 0.215), 0.015, 0xb99a62, 5);
    k.use('stone');
    for (let i = 0; i < 6; i++)
      k.box(side * (0.94 + (i % 2 ? 0 : 0.03)), i * 0.41 + 0.196, 0.15, i % 2 ? 0.25 : 0.31, 0.4, i % 2 ? 0.3 : 0.32, i % 2 ? stone : 0xc9b795, { bottom: false });
    k.slab(side * 0.94, 2.52, 0.161, 0.37, 0.14, 0.4, stoneLight, { bevel: 0.03 });
    k.use('iron');
    k.tube([V(side * 0.91, 2.13, 0.3), V(side * 0.91, 2.3, 0.62), V(side * 0.91, 2.64, 0.8)], 0.02, 4, iron);
    // Wall lantern on a bracket.
    k.tube([V(side * 1.29, 2.38, 0.0), V(side * 1.29, 2.42, 0.12), V(side * 1.29, 2.33, 0.19)], 0.012, 3, iron);
    k.lathe(side * 1.29, 1.93, 0.19, [[0.02, -0.06], [0.075, 0], [0.075, 0.02]], 4, iron, { turn: Math.PI / 4 });
    k.lathe(side * 1.29, 1.93, 0.19, [[0.13, 0.28], [0.05, 0.37], [0.01, 0.42]], 4, iron, { turn: Math.PI / 4 });
    k.use('glaze', 1);
    k.lathe(side * 1.29, 1.93, 0.19, [[0.07, 0.02], [0.1, 0.28]], 4, 0xffe2a8, { turn: Math.PI / 4 });
  }
  k.use('glaze');
  k.box(0, 2.45, 0.14, 1.537, 0.23, 0.03, 0x26343a);
  k.use('iron');
  for (let i = -4; i <= 4; i++) k.beam(V(i * 0.16, 2.34, 0.17), V(i * 0.16, 2.57, 0.17), 0.009, 0x8d7850, 3);
  k.use('stone');
  k.slab(0, 2.71, 0.41, 2.4, 0.1, 0.92, stone, { bevel: 0.03 });
  k.slab(0, 2.81, 0.42, 2.52, 0.08, 1.0, stoneLight, { bevel: 0.025 });
  k.slab(0, 0.057, 0.381, 2.08, 0.141, 0.812, 0xbcab8a, { bevel: 0.02, top: true });
  k.use('cloth');
  k.box(0, 0.135, 0.42, 1.0, 0.018, 0.38, 0x6d5b4a, { bottom: false });
  return k.bake();
}

// Rope pyramid for the second playground layout.
function climber() {
  const k = propKit();
  k.use('wood');
  k.beam(V(0, -0.45, 0), V(0, 4.3, 0), 0.115, teak, 8);
  const node = (i, t) =>
    V(3.8 * Math.cos((i * Math.PI) / 3) * (1 - t), 0.1 + 4 * t, 3.8 * Math.sin((i * Math.PI) / 3) * (1 - t));
  for (let i = 0; i < 6; i++) {
    k.use('iron');
    k.beam(node(i, 0), node(i, 1), 0.026, iron, 5);
    k.lathe(node(i, 0).x, -0.35, node(i, 0).z, [[0.12, 0], [0.12, 0.42], [0.06, 0.48], [0, 0.48]], 8, 0x9a968c);
    k.use('cloth');
    for (let j = 0; j < 7; j++) {
      const p = node(i, j / 8), q = node(i + 1, j / 8);
      const sag = p.clone().lerp(q, 0.5).add(V(0, -0.05 * (1 - j / 8), 0));
      k.tube([p, sag, q], 0.014, 3, j % 2 ? 0xc08a4a : 0x9c4c3c);
      k.beam(p, node(i + 1, (j + 1) / 8), 0.012, 0x4c6e72, 3);
      if (j) k.lathe(p.x, p.y - 0.05, p.z, [[0, 0], [0.05, 0.05], [0, 0.1]], 5, 0x3a3f40, { faceted: false });
    }
  }
  k.use('paint');
  k.lathe(0, 4.08, 0, [[0, -0.03], [0.14, 0.04], [0.19, 0.18], [0.14, 0.32], [0, 0.39]], 10, 0xb5503a);
  k.use('wood');
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++) k.lathe(side * (2.9 + 0.7 * i), -0.05, 0.3, [[0.24, 0], [0.24, 0.52], [0.21, 0.56], [0, 0.56]], 9, i % 2 ? cedar : 0x94775a);
  return k.bake();
}

/** Timber pergola on stone piers, smothered in bougainvillea, with a slatted bench. */
function pergola() {
  const k = propKit();
  let seed = 1;
  for (const x of [-2.6, 2.6])
    for (const z of [-1.5, 1.5]) {
      k.use('stone');
      k.box(x, 0.16, z, 0.36, 1.0, 0.36, stone, { bottom: false });
      k.slab(x, 0.7, z, 0.44, 0.08, 0.44, stoneLight, { bevel: 0.02, top: true });
      k.use('wood');
      k.slab(x, 1.84, z, 0.17, 2.2, 0.17, teak, { bevel: 0.02, bottom: false });
      k.beam(V(x, 2.15, z), V(x * 0.8, 2.86, z), 0.05, cedar, 4);
      // A vine climbing the post.
      for (let i = 0; i < 3; i++)
        k.tuft(x + 0.08 * Math.sin(i * 4), 0.45 + i * 0.7, z, 0.8, 0.98, 3, i === 1 ? ['hedge', 'bougainvillea'] : ['hedge'], { seed: seed++, lean: 0.12, flex: 0.3 });
    }
  k.use('wood');
  for (let i = -8; i <= 8; i++) k.box(i * 0.38, 3.094, 0, 0.07, 0.15, 4.05, i % 2 ? cedar : 0x94775a);
  for (const z of [-1.53, 1.53]) {
    k.use('wood');
    k.box(0, 2.93, z, 6.52, 0.19, 0.1, teak);
    for (let i = 0; i < 8; i++) {
      const x = i * 0.86 - 3.0, p = V(x, 3.2 + 0.07 * Math.sin(i * 3), z * 0.94);
      k.cluster(p, 0.56, 7, i % 3 === 1 ? ['hedge'] : ['bougainvillea', 'hedge'], { squash: 0.5, size: 1.5, seed: seed++, heart: V(x, 2.85, z * 0.7), radius: 0.95, flex: 0.45, coreColor: 0xa8a898 });
    }
  }
  for (let i = 0; i < 5; i++) k.cluster(V(i * 1.3 - 2.6, 3.24, 0.1 * Math.sin(i * 2)), 0.6, 5, ['hedge'], { squash: 0.36, size: 1.7, seed: seed++, heart: V(i * 1.3 - 2.6, 2.7, 0), radius: 1, flex: 0.45, low: 0 });
  k.use('wood');
  for (let i = 0; i < 5; i++) plank(k, 0, 0.504, -0.89 + i * 0.111, 3.79, 0.045, 0.098, i % 2 ? cedar : 0xab8d6c);
  for (let i = 0; i < 3; i++) plank(k, 0, 0.72 + i * 0.15, -0.95, 3.79, 0.11, 0.035, i % 2 ? cedar : 0xab8d6c);
  k.use('iron');
  for (const x of [-1.5, 0, 1.5]) {
    k.tube([V(x, -0.1, -0.42), V(x, 0.46, -0.45), V(x, 0.47, -0.92), V(x, 1.1, -0.98)], 0.025, 4, iron);
    k.beam(V(x, -0.1, -0.95), V(x, 0.47, -0.88), 0.025, iron, 4);
  }
  return k.bake();
}

/** Dry-summer grass: a few crossed cards of green and straw blades. */
function grasses() {
  const k = propKit();
  k.tuft(0, -0.05, 0, 0.62, 0.46, 3, ['grass', 'dryGrass'], { seed: 3, lean: 0.25 });
  k.tuft(0.25, -0.05, 0.2, 0.5, 0.34, 2, ['dryGrass'], { seed: 8, lean: 0.3 });
  k.tuft(-0.24, -0.05, -0.18, 0.55, 0.38, 2, ['grass'], { seed: 5, lean: 0.3 });
  return k.bake();
}

export const gardenModels = {
  climber,
  pergola,
  grasses,
  entrance,
  canopy: shadeTree,
  gardenWall,
  roseBed,
  pavilion,
  picnic,
  playTower,
};
