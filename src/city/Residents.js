import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Metres, forward +Z. The same bind pose and joint numbers are used by the
// visible material and the depth pass. Accessories inherit their owner's joint.
const SKIN = 1,
  HAIR = 2,
  CLOTH = 3,
  PANTS = 4,
  ACCENT = 5;
export const profiles = ['commuter', 'bob', 'runner', 'coat', 'student', 'merchant', 'baker'];
export function residentGeometry(profile) {
  const parts = [];
  const round = profile === 'bob' || profile === 'student' || profile === 'baker';
  const shop = profile === 'merchant' || profile === 'baker';
  const sporty = profile === 'runner';
  const coat = profile === 'coat';
  const glasses = coat || profile === 'student' || profile === 'merchant';
  let joint = 0;
  function add(g, color, zone = 0) {
    const n = g.attributes.position.count;
    const tint = new THREE.Color(color),
      rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) tint.toArray(rgb, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    g.setAttribute('aJoint', new THREE.BufferAttribute(new Float32Array(n).fill(joint), 1));
    g.setAttribute('aDye', new THREE.BufferAttribute(new Float32Array(n).fill(zone), 1));
    g.deleteAttribute('uv');
    parts.push(g);
  }
  function oval(x, y, z, w, h, d, color, zone = 0, angle = 0, n = 9) {
    add(
      new THREE.SphereGeometry(1, n, Math.max(5, Math.floor(n * 0.7))).scale(w, h, d).rotateZ(angle).translate(x, y, z),
      color,
      zone,
    );
  }
  function box(x, y, z, w, h, d, color, zone = 0, angle = 0) {
    add(new THREE.BoxGeometry(w, h, d).rotateZ(angle).translate(x, y, z), color, zone);
  }
  // Horizontal elliptical cross-sections with independent front/back offsets.
  function form(x, levels, color, zone = 0) {
    const pos = [],
      idx = [],
      n = 12;
    for (const [y, w, d, z = 0] of levels) {
      const start = pos.length / 3;
      for (let i = 0; i < n; i++) {
        const a = (i * 2 * Math.PI) / n;
        pos.push(x + w * Math.sin(a), y, z + d * Math.cos(a));
        const j = start + i,
          k = start + ((i + 1) % n);
        if (start) idx.push(j - n, k - n, j, j, k - n, k);
      }
    }
    const last = pos.length / 3 - n;
    for (let j = 1; j < n - 1; j++) idx.push(0, j + 1, j, last, last + j, last + j + 1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    add(geo, color, zone);
  }
  const white = 0xfffaf1,
    dark = 0x242129;
  form(
    0,
    [
      [0.82, 0.175, 0.118],
      [0.91, 0.183, 0.124],
      [1.02, 0.155, 0.11],
    ],
    white,
    PANTS,
  );
  form(
    0,
    [
      [coat ? 0.71 : 0.938, coat ? 0.226 : 0.179, 0.136],
      [1, 0.175, 0.126],
      [1.11, round ? 0.147 : 0.17, 0.118],
      [1.31, 0.193, 0.14, 0.012],
      [1.405, round ? 0.198 : 0.218, 0.123],
      [1.458, 0.172, 0.092],
      [1.492, 0.074, 0.078],
    ],
    white,
    CLOTH,
  );
  form(
    0,
    [
      [1.434, 0.071, 0.071],
      [1.56, 0.061, 0.067, 0.006],
    ],
    0xe7c3b3,
    SKIN,
  );
  // Shirt, jacket edges, collar, buttons, pockets and waist ties.
  if (!sporty) {
    for (const s of [-1, 1]) {
      box(s * 0.058, 1.444, 0.097, 0.052, 0.122, 0.02, coat ? 0x423c34 : white, 0, -s * 0.59);
      if (coat) box(s * 0.025, 1.183, 0.145, 0.012, 0.47, 0.012, 0x373132);
    }
    for (let j = 0; j < 4; j++) oval(0, 1.36 - j * 0.094, 0.149 - 0.005 * j, 0.009, 0.009, 0.007, 0xd3b98c);
  } else {
    oval(0, 1.439, -0.098, 0.174, 0.101, 0.107, white, CLOTH);
    box(0, 1.204, 0.144, 0.012, 0.426, 0.011, 0xd4dadd);
  }
  if (shop) {
    form(
      0,
      [
        [0.69, 0.199, 0.154],
        [1.09, 0.168, 0.143],
      ],
      0xf7ebd1,
      ACCENT,
    );
    box(0, 1.207, 0.157, 0.257, 0.306, 0.015, 0xf7ebd1, ACCENT);
    for (const s of [-1, 1]) box(0.104 * s, 1.403, 0.117, 0.024, 0.159, 0.044, 0xf7ebd1, ACCENT, -s * 0.2);
    box(0, 0.973, 0.154, 0.239, 0.142, 0.013, 0x794535);
    box(0, 1.287, 0.167, 0.112, 0.048, 0.007, 0xffc77e);
  } else if (profile === 'student' || profile === 'commuter') {
    oval(0, 1.203, -0.164, 0.178, 0.254, 0.115, 0xf9ebe0, ACCENT);
    oval(0, 1.117, -0.247, 0.145, 0.118, 0.047, 0xe4c7b8, ACCENT);
    for (const s of [-1, 1]) box(0.138 * s, 1.286, 0.108, 0.036, 0.351, 0.025, 0x3a3330, 0, -s * 0.073);
    box(0, 1.21, -0.279, 0.193, 0.014, 0.012, 0xf8c482);
  } else if (profile === 'bob') {
    oval(0, 1.465, 0.025, 0.137, 0.054, 0.129, white, ACCENT);
    box(0.069, 1.318, 0.158, 0.071, 0.241, 0.024, white, ACCENT, 0.12);
  }
  joint = 1;
  form(
    0,
    [
      [1.513, 0.036, 0.05, 0.045],
      [1.544, 0.075, 0.084, 0.023],
      [1.611, 0.099, 0.11, 0.01],
      [1.693, 0.1, 0.109],
      [1.745, 0.081, 0.092],
      [1.778, 0.035, 0.054],
    ],
    white,
    SKIN,
  );
  oval(0, 1.609, 0.118, 0.017, 0.028, 0.022, 0xefcdba, SKIN);
  oval(0, 1.573, 0.111, 0.03, 0.005, 0.004, 0x964e46);
  for (const s of [-1, 1]) {
    oval(s * 0.099, 1.609, -0.005, 0.019, 0.031, 0.016, 0xf4cfbd, SKIN);
    oval(s * 0.041, 1.638, 0.11, 0.019, 0.009, 0.006, 0xfff1df);
    oval(s * 0.041, 1.638, 0.116, 0.008, 0.009, 0.005, dark);
    oval(s * 0.038, 1.641, 0.121, 0.002, 0.002, 0.002, white);
    oval(s * 0.042, 1.662, 0.107, 0.027, 0.006, 0.006, 0x503931, HAIR, -s * 0.104);
    if (glasses) {
      add(new THREE.TorusGeometry(0.031, 0.0038, 5, 14).scale(1.17, 0.88, 1).translate(0.045 * s, 1.637, 0.125), dark);
      box(s * 0.083, 1.642, 0.063, 0.006, 0.006, 0.129, dark);
    }
    if (round) oval(s * 0.104, 1.582, 0.004, 0.009, 0.016, 0.009, 0xffca61);
  }
  if (glasses) box(0, 1.643, 0.125, 0.023, 0.005, 0.005, dark);
  oval(0, 1.717, -0.012, 0.113, 0.092, 0.129, white, HAIR, 0, 14);
  oval(0, 1.65, -0.069, 0.105, 0.119, 0.077, white, HAIR);
  if (round) {
    for (const s of [-1, 1]) oval(s * 0.095, 1.62, -0.033, 0.036, 0.148, 0.097, white, HAIR, s * 0.079);
    oval(0, 1.554, -0.099, 0.131, 0.154, 0.082, white, HAIR);
    oval(-0.046, 1.716, 0.082, 0.077, 0.039, 0.044, white, HAIR, 0.37);
  } else if (coat || profile === 'merchant') {
    oval(0, 1.539, 0.06, 0.085, 0.055, 0.065, white, HAIR);
    for (const s of [-1, 1]) oval(s * 0.062, 1.563, 0.061, 0.029, 0.051, 0.043, white, HAIR, -s * 0.45);
  } else {
    for (let k = -2; k <= 2; k++) oval(k * 0.036, 1.76 - 0.009 * k * k, 0.062, 0.046, 0.053, 0.052, white, HAIR, 0.22);
  }
  if (sporty || shop) {
    oval(0, 1.75, 0, 0.122, 0.087, 0.139, white, shop ? ACCENT : CLOTH);
    oval(0, 1.722, 0.125, 0.11, 0.012, 0.085, white, shop ? ACCENT : CLOTH);
  }
  for (const s of [-1, 1]) {
    joint = s < 0 ? 2 : 4;
    const x = s * 0.096;
    form(
      x,
      [
        [0.425, 0.066, 0.067],
        [0.52, 0.073, 0.077],
        [0.79, 0.094, 0.104],
        [0.907, 0.09, 0.093],
      ],
      white,
      PANTS,
    );
    joint++;
    form(
      x,
      [
        [0.085, 0.056, 0.063],
        [0.277, 0.069, 0.079, -0.018],
        [0.443, 0.066, 0.064],
        [0.483, 0.066, 0.067],
      ],
      0xf1efec,
      PANTS,
    );
    oval(x, 0.087, 0.043, 0.069, 0.072, 0.14, sporty ? white : 0x3b3030);
    oval(x, 0.039, 0.04, 0.071, 0.031, 0.15, 0xe8ded0);
    for (let k = 0; k < 3; k++) box(x, 0.148 - k * 0.006, 0.048 + 0.025 * k, 0.075, 0.009, 0.009, 0xc5b8a3);
    joint = s < 0 ? 6 : 8;
    const arm = s * 0.226;
    oval(arm, 1.317, 0.003, 0.07, 0.171, 0.08, white, CLOTH, s * 0.087);
    joint++;
    form(
      arm,
      [
        [0.939, 0.043, 0.043],
        [1.099, 0.059, 0.058],
        [1.193, 0.055, 0.059],
      ],
      white,
      shop || sporty ? SKIN : CLOTH,
    );
    if (!sporty && !shop) box(arm, 0.955, 0, 0.086, 0.041, 0.088, 0xd8d2c4);
    oval(arm, 0.88, 0.007, 0.04, 0.077, 0.045, white, SKIN);
    oval(arm - s * 0.027, 0.901, 0.039, 0.018, 0.045, 0.019, white, SKIN);
    for (let f = 0; f < 4; f++) oval(arm, 0.829, -0.024 + f * 0.018, 0.017, 0.032, 0.01, 0xf1dcce, SKIN);
  }
  const geo = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  return geo;
}
