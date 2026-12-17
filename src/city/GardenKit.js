import * as THREE from 'three';
import { assembly } from './Boulevard.js';

const V = (...p) => new THREE.Vector3(...p);
const cedar = 0xc2864d,
  teak = 0x784629,
  iron = 0x24433d,
  stone = 0xd5c29e;
function foliage(add, x, y, z, w, h, d, color, detail = 0) {
  const g = new THREE.IcosahedronGeometry(1, detail).scale(w, h, d).translate(x, y, z);
  const pos = g.attributes.position;
  g.setIndex(Array.from({ length: pos.count }, (_, i) => i));
  add(g, color);
}

function canopy() {
  const { beam, add, bake } = assembly();
  beam(V(0, -0.38, 0), V(0.09, 3.54, 0.11), 0.195, 0x604633);
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4,
      x = Math.cos(a),
      z = Math.sin(a),
      h = 3.7 + i * 0.27;
    const tip = V(x * 1.85, h, z * 1.85);
    beam(V(0.07, 1.95 + i * 0.22, 0.04), tip, 0.092, 0x5a4131);
    for (let j = 0; j < 3; j++) {
      const k = a + (j - 1) * 0.48,
        r = 1.65 + 0.42 * j;
      foliage(
        add,
        Math.cos(k) * r,
        h + 0.38 + 0.29 * Math.sin(k * 9),
        Math.sin(k) * r,
        1.55,
        1.16,
        1.47,
        [0x406334, 0x577438, 0x718745, 0x365e35, 0x849347][(i + j) % 5],
        0,
      );
    }
  }
  foliage(add, 0, 6, 0, 2.28, 1.47, 2.25, 0x718543, 1);
  return bake();
}

function gardenWall() {
  const { box, add, bake } = assembly();
  box(0, 0.185, 0, 2.05, 0.85, 0.37, 0xb09b7c);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 2; j++)
      box(-0.68 + i * 0.68, 0.14 + j * 0.28, 0.015, 0.659, 0.266, 0.39, i === j ? 0xc6b294 : stone);
  box(0, 0.615, 0, 2.13, 0.107, 0.46, 0xe2d3bc);
  for (let i = -4; i <= 4; i++) box(i * 0.242, 0.884, 0, 0.022, 0.48, 0.022, iron);
  box(0, 1.09, 0, 2.06, 0.042, 0.042, iron);
  for (let i = 0; i < 6; i++) {
    const x = i * 0.34 - 0.84;
    foliage(add, x, 0.91 + 0.12 * Math.sin(i), -0.24, 0.35, 0.41, 0.35, i % 2 ? 0x547132 : 0x344e25, 0);
    if (i < 4) foliage(add, x, 1.22 + 0.09 * Math.cos(i), 0.01, 0.17, 0.135, 0.17, i % 2 ? 0xba3061 : 0xdb6494);
  }
  return bake();
}

function roseBed() {
  const { beam, add, bake } = assembly();
  add(new THREE.CylinderGeometry(1.26, 1.33, 0.6, 16).translate(0, -0.095, 0), stone);
  add(new THREE.CylinderGeometry(1.15, 1.16, 0.13, 16).translate(0, 0.153, 0), 0x573d2b);
  for (let i = 0; i < 15; i++) {
    const a = 2.4 * i,
      r = Math.sqrt(i / 16);
    const x = r * Math.sin(a),
      z = r * Math.cos(a),
      h = 0.74 + 0.17 * Math.cos(3.92 * i);
    beam(V(x, 0.19, z), V(x, h, z), 0.019, 0x314323);
    foliage(add, x, h - 0.16, z, 0.37, 0.28, 0.35, i % 2 ? 0x466028 : 0x345829);
    for (let j = 0; j < 4; j++)
      foliage(
        add,
        x + Math.cos(j * 1.57) * 0.167,
        h + 0.094 * Math.sin(i + j),
        z + Math.sin(j * 1.57) * 0.17,
        0.101,
        0.088,
        0.096,
        [0xc01938, 0xe94855, 0xf49890, 0xece4be][(i + j) % 4],
      );
  }
  return bake();
}

function pavilion() {
  const { beam, box, add, bake } = assembly();
  const at = (a, r, y) => V(Math.sin(a) * r, y, Math.cos(a) * r);
  add(new THREE.CylinderGeometry(2.8, 2.92, 0.64, 8).translate(0, -0.15, 0), stone);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      b = a + Math.PI / 4;
    const foot = at(a, 2.48, 0);
    beam(foot, at(a, 2.48, 3.22), 0.084, iron);
    beam(foot, at(a, 2.48, 0.61), 0.135, 0x31564d);
    beam(at(a, 2.48, 3.09), at(b, 2.48, 3.09), 0.13, iron);
    if (i % 2) {
      for (let k = 0; k < 10; k++) {
        const d = a + k * 0.0785;
        beam(at(d, 2.44, 0.2), at(d, 2.44, 1.1), 0.022, iron);
      }
      beam(at(a, 2.48, 1.12), at(b, 2.48, 1.12), 0.053, teak);
    }
    for (const s of [-1, 1]) beam(at(a, 2.48, 2.37), at(a + 0.28 * s, 2.48, 3.09), 0.047, iron);
    beam(at(a, 3.16, 3.19), V(0, 4.77, 0), 0.061, 0x5f8570);
  }
  add(new THREE.ConeGeometry(3.17, 1.55, 8).translate(0, 3.945, 0), 0x305c50);
  add(new THREE.CylinderGeometry(0.38, 0.38, 0.53, 8).translate(0, 4.79, 0), 0xb4975c);
  add(new THREE.ConeGeometry(0.67, 0.68, 8).translate(0, 5.36, 0), iron);
  add(new THREE.SphereGeometry(0.11, 10, 6).translate(0, 5.74, 0), 0xf1c37d);
  box(0, 2.91, 0, 0.32, 0.45, 0.32, 0xffe4a7);
  return bake();
}

function picnic() {
  const { beam, box, bake } = assembly();
  for (const x of [-0.72, 0.72]) {
    for (const s of [-1, 1]) beam(V(x, -0.16, s * 0.68), V(x, 0.81, -s * 0.32), 0.061, iron);
    box(x, 0.398, 0, 0.112, 0.112, 1.79, teak);
  }
  for (let i = -2; i <= 2; i++) box(0, 0.802, i * 0.168, 2.25, 0.092, 0.162, cedar);
  for (const s of [-1, 1])
    for (let i = 0; i < 2; i++) box(0, 0.477, s * (0.681 + i * 0.172), 2.24, 0.077, 0.162, cedar);
  return bake();
}

function playTower() {
  const { beam, box, add, bake } = assembly();
  const blue = 0x176b73,
    coral = 0xdb5631;
  for (const x of [-0.85, 0.85]) for (const z of [-0.85, 0.85]) beam(V(x, -0.42, z), V(x, 3.27, z), 0.105, teak);
  for (let i = -5; i <= 5; i++) box(i * 0.164, 1.38, 0, 0.158, 0.16, 1.82, cedar);
  for (const s of [-1, 1]) {
    box(0, 2.29, 0.86 * s, 1.77, 0.095, 0.11, blue);
    for (let i = -4; i <= 4; i++) box(i * 0.18, 1.864, 0.86 * s, 0.115, 0.807, 0.09, i % 2 ? cedar : 0xf1b964);
    box(0, 3.16, s * 0.85, 1.94, 0.14, 0.15, teak);
  }
  add(new THREE.ConeGeometry(1.7, 1.18, 4).rotateY(Math.PI / 4).translate(0, 3.86, 0), coral);
  beam(V(0, 4.35, 0), V(0, 5, 0), 0.023, teak);
  box(0.237, 4.83, 0, 0.472, 0.264, 0.03, 0xf4c531);
  const ramp = [
    [0.82, 1.47],
    [1.17, 1.43],
    [1.56, 1.24],
    [2.61, 0.46],
    [3.02, 0.28],
    [3.54, 0.26],
  ];
  for (let i = 1; i < ramp.length; i++) {
    const [x, y] = ramp[i - 1],
      [u, v] = ramp[i];
    add(
      new THREE.BoxGeometry(Math.hypot(u - x, v - y) + 0.015, 0.074, 0.81)
        .rotateZ(Math.atan2(v - y, u - x))
        .translate((x + u) * 0.5, (y + v) * 0.5, 0),
      0xf1ab2a,
    );
    for (const s of [-1, 1]) beam(V(x, y + 0.076, s * 0.39), V(u, v + 0.076, s * 0.39), 0.096, blue);
  }
  for (const s of [-1, 1]) beam(V(-2.55, -0.35, s * 0.57), V(-0.78, 1.45, s * 0.57), 0.072, teak);
  for (let i = 0; i < 6; i++) box(-2.17 + i * 0.242, 0.14 + i * 0.234, 0, 0.226, 0.105, 1.21, cedar);
  for (const z of [-0.93, 0.93]) beam(V(-3.42, -0.37, 2.9 + z), V(-3.42, 2.66, 2.9), 0.086, teak);
  beam(V(-3.6, 2.64, 2.9), V(0.4, 2.64, 2.9), 0.098, blue);
  for (const z of [1.97, 3.83]) beam(V(0.21, -0.38, z), V(0.21, 2.64, 2.9), 0.086, teak);
  for (const x of [-2.37, -0.86]) {
    for (const s of [-1, 1]) beam(V(x + s * 0.33, 2.64, 2.9), V(x + s * 0.25, 0.55, 2.9), 0.019, iron);
    box(x, 0.547, 2.9, 0.64, 0.092, 0.35, coral);
  }
  return bake();
}

function entrance() {
  const { box, beam, add, bake } = assembly();
  box(0, 1.22, 0.065, 1.62, 2.65, 0.17, 0x584735);
  for (const side of [-1, 1]) {
    box(side * 0.398, 1.13, 0.164, 0.768, 2.36, 0.072, 0x254039);
    for (const y of [0.42, 1.12, 1.85]) {
      box(side * 0.398, y, 0.208, 0.623, 0.592, 0.032, 0x557061);
      box(side * 0.398, y, 0.235, 0.548, 0.517, 0.029, y > 1.7 ? 0x162c32 : 0x30463e);
    }
    box(side * 0.098, 1.1, 0.277, 0.049, 0.285, 0.048, 0xeac383);
    box(side * 0.94, 1.24, 0.145, 0.25, 2.79, 0.315, stone);
    box(side * 0.94, 2.58, 0.161, 0.367, 0.184, 0.415, 0xf3e0be);
    for (let i = 0; i < 6; i++)
      box(side * 0.94, i * 0.41 + 0.206, 0.164, 0.269, 0.389, 0.309, i % 2 ? stone : 0xc6b394);
    beam(V(side * 0.91, 2.23, 0.25), V(side * 0.91, 2.71, 0.79), 0.031, iron);
    box(side * 1.29, 2.1, 0.188, 0.163, 0.32, 0.175, 0xffcf80);
    for (const y of [1.924, 2.267]) box(side * 1.29, y, 0.188, 0.224, 0.07, 0.21, iron);
  }
  box(0, 2.45, 0.17, 1.537, 0.23, 0.079, 0x192a2b);
  for (let i = -4; i <= 4; i++) box(i * 0.161, 2.45, 0.229, 0.028, 0.23, 0.023, 0xb09968);
  box(0, 2.738, 0.427, 2.43, 0.136, 0.972, stone);
  box(0, 2.83, 0.427, 2.54, 0.067, 1.01, 0xf1dabc);
  box(0, 0.057, 0.381, 2.08, 0.141, 0.812, 0xb4a485);
  box(0, 0.12, 0.38, 1.17, 0.039, 0.38, 0x674831);
  return bake();
}

// A low timber rope pyramid for the second playground layout.
function climber() {
  const { add, beam, box, bake } = assembly();
  beam(V(0, -0.45, 0), V(0, 4.3, 0), 0.132, teak);
  const node = (i, t) =>
    V(3.8 * Math.cos((i * Math.PI) / 3) * (1 - t), 0.1 + 4 * t, 3.8 * Math.sin((i * Math.PI) / 3) * (1 - t));
  for (let i = 0; i < 6; i++) {
    beam(node(i, 0), node(i, 1), 0.044, iron);
    for (let k = 0; k < 7; k++) {
      const p = node(i, k / 8),
        q = node(i + 1, k / 8);
      beam(p, q, 0.028, k % 2 ? 0xe28b1e : 0xb44432);
      beam(p, node(i + 1, (k + 1) / 8), 0.024, 0x1c707c);
      add(new THREE.SphereGeometry(0.081, 7, 5).translate(p.x, p.y, p.z), 0xefb142);
    }
  }
  add(new THREE.SphereGeometry(0.218, 12, 8).translate(0, 4.26, 0), 0xd94122);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) box(side * (2.9 + 0.7 * i), 0.25, 0.3, 0.49, 0.55, 0.52, cedar);
  }
  return bake();
}

function pergola() {
  const { beam, box, add, bake } = assembly();
  for (const x of [-2.6, 2.6])
    for (const z of [-1.5, 1.5]) {
      box(x, 1.29, z, 0.21, 3.3, 0.21, teak);
      box(x, 0.24, z, 0.38, 0.96, 0.38, stone);
      beam(V(x, 2.01, z), V(x * 0.63, 2.94, z), 0.088, cedar);
      for (let i = 0; i < 7; i++) {
        foliage(add, x + 0.17 * Math.sin(i), i * 0.35 + 0.7, z + 0.19 * Math.cos(i), 0.28, 0.36, 0.26, 0x48652d);
        foliage(add, x + 0.32 * Math.sin(i), i * 0.35 + 0.79, z + 0.31 * Math.cos(i), 0.116, 0.121, 0.125, 0xbe2c64);
      }
    }
  for (let i = -8; i <= 8; i++) box(i * 0.38, 3.094, 0, 0.129, 0.165, 4.09, cedar);
  for (const z of [-1.53, 1.53]) {
    box(0, 2.93, z, 6.52, 0.24, 0.122, teak);
    for (let i = 0; i < 21; i++) {
      foliage(add, i * 0.293 - 3, 3.27 + 0.14 * Math.sin(i), z, 0.62, 0.351, 0.62, i % 2 ? 0x56722d : 0x65853c);
      if (i % 3) foliage(add, i * 0.293 - 3, 3.05, z + 0.31, 0.33, 0.234, 0.22, i % 2 ? 0xc93479 : 0xce6792);
    }
  }
  for (let i = 0; i < 5; i++) box(0, 0.504, -0.89 + i * 0.111, 3.79, 0.08, 0.095, cedar);
  for (let i = 0; i < 4; i++) box(0, 0.69 + i * 0.124, -0.94, 3.79, 0.1, 0.068, cedar);
  for (const x of [-1.5, 0, 1.5]) box(x, 0.206, -0.67, 0.21, 0.56, 0.49, iron);
  return bake();
}

function grasses() {
  const { add, bake } = assembly();
  for (let i = 0; i < 18; i++) {
    const a = 2.4 * i,
      r = 0.47 * Math.sqrt(i / 18);
    const g = new THREE.ConeGeometry(0.044, 0.39 + 0.19 * Math.sin(a), 4).rotateZ(0.38 + 0.45 * r).rotateY(a);
    add(g.translate(-Math.cos(a) * r, 0.116, Math.sin(a) * r), [0x587134, 0x859344, 0x657929, 0xb1a855][i % 4]);
  }
  return bake();
}

export const gardenModels = {
  climber,
  pergola,
  grasses,
  entrance,
  canopy,
  gardenWall,
  roseBed,
  pavilion,
  picnic,
  playTower,
};
