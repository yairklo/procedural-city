// The trees of Jerusalem: branching trunks carrying clusters of leaf cards.
// Each has a cheap `...Far` twin with the same outline, for distant cells.

import { propKit, stream, V } from './FoliageKit.js';

const OLIVE_TINTS = [0xffffff, 0xf0f2e4, 0xe2e6d2, 0xfdf6e2];

/** Point on a limb from `a` to `b` that sags or rises by `arc` in the middle. */
const bow = (a, b, t, arc) => a.clone().lerp(b, t).add(V(0, arc * Math.sin(t * Math.PI), 0));

/** Olive: a short, thick, twisting trunk that splits low, and a loose silvery crown. ~4.4 m. */
export function oliveTree() {
  const k = propKit();
  k.use('bark');
  const bark = { bark: true, lumps: 0.16 };
  const fork = V(-0.02, 1.5, 0.1);
  k.tube([V(0.02, -0.12, 0), V(-0.06, 0.22, 0.02), V(-0.2, 0.8, 0.06), fork, V(0, 1.8, 0.1)], [0.42, 0.28, 0.22, 0.2, 0.06], 6, 0x8c8172, bark);
  const heart = V(-0.15, 2.65, 0.05);
  const heads = [
    [V(1.0, 2.75, 0.3), 0.92], [V(-0.62, 2.65, 0.92), 0.88], [V(-0.98, 2.95, -0.45), 0.9],
    [V(0.3, 2.62, -0.88), 0.85], [V(-0.1, 3.5, 0.1), 0.88],
  ];
  heads.forEach(([p, r], i) => {
    k.tube([fork.clone().add(V(0, -0.12, 0)), bow(fork, p, 0.5, -0.16), p], [0.13, 0.085, 0.03], 3, 0x877c6c, { ...bark, seed: i + 5 });
    k.cluster(p, r, 11, ['olive', 'olive2'], { squash: 0.78, size: 1.36, heart, radius: 1.9, seed: i + 1, tints: OLIVE_TINTS, coreColor: 0xd4d4c4, inner: 0.56 });
  });
  return k.bake();
}

export function oliveFar() {
  const k = propKit();
  k.use('bark');
  k.tube([V(0, -0.1, 0), V(-0.1, 2.3, 0.05)], [0.3, 0.16], 3, 0x80766a);
  const heart = V(-0.15, 2.65, 0.05);
  k.core(V(-0.1, 2.85, 0.05), 1.6, 0.95, 1.58, 0xb8b8a8, heart, 3, 'olive');
  k.cluster(V(-0.1, 2.85, 0.05), 1.65, 13, ['olive', 'olive2'], { squash: 0.62, size: 1.35, heart, radius: 1.8, seed: 2, tints: OLIVE_TINTS, inner: 0.5 });
  return k.bake();
}

/** Italian cypress: a dense dark flame of upright sprays hugging a solid core. ~9.4 m. */
function cypress(rows, around, coreSides) {
  const k = propKit(), rnd = stream(91);
  k.use('bark');
  k.tube([V(0, -0.1, 0), V(0, 1.0, 0)], [0.17, 0.13], 5, 0x7c7060, { bark: true });
  const radius = (t) => 0.74 * Math.min(1, (t + 0.09) * 5) ** 0.5 * (1 - t ** 1.9) ** 0.85; // t: 0 foot .. 1 tip
  // Core: a dark lumpy spindle.
  k.use('soil');
  const profile = [];
  for (let i = 0; i <= 5; i++) profile.push([Math.max(0, radius(i / 5) * 0.8 - (i === 5 ? 1 : 0.02)), 0.5 + (i / 5) * 8.1]);
  k.lathe(0, 0, 0, profile, coreSides, 0x3d4735, { faceted: false });
  for (let i = 0; i < rows; i++) {
    const t = (i / (rows - 0.4)) ** 0.92, y = 0.42 + t * 7.6, r = radius(t) * 0.92;
    const n = Math.max(3, Math.round(around * (0.45 + 0.55 * (r / 0.7))));
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2 + i * 1.3 + rnd() * 0.5;
      const out = V(Math.sin(a), 0, Math.cos(a));
      const yaw = a + (rnd() - 0.5) * 1.1;
      const side = V(Math.cos(yaw), 0, -Math.sin(yaw));
      const up = V(0, 1, 0).addScaledVector(out, 0.02 - 0.16 * t + rnd() * 0.08).normalize();
      const h = (rows < 7 ? 2.3 : 1.55) + rnd() * 0.4, w = (0.62 + 0.55 * (r / 0.7)) * (rows < 7 ? 1.35 : 1);
      const base = out.clone().multiplyScalar(r * 0.82 + rnd() * 0.05).setY(y - 0.2 + rnd() * 0.3);
      const normal = out.clone().setY(0.25).normalize();
      k.card(base, up, side, w, Math.min(h, 9.35 - base.y), rnd() < 0.5 ? 'cypress' : 'cypress2', { normal, shade: 0.78 + 0.32 * rnd(), flex: 0.35 + 0.5 * t, flip: rnd() < 0.5 });
    }
  }
  return k.bake();
}
export const cypressTree = () => cypress(11, 8, 6);
export const cypressFar = () => cypress(6, 4, 4);

/** Aleppo ("Jerusalem") pine: leaning trunk, bare below, open layered pads of needles. ~9 m. */
export function pineTree() {
  const k = propKit();
  k.use('bark');
  const trunk = [V(0, -0.15, 0), V(0.12, 1.9, 0.05), V(0.42, 4.0, 0.16), V(0.4, 6.1, 0.05), V(0.62, 7.7, -0.05)];
  k.tube(trunk, [0.3, 0.215, 0.17, 0.12, 0.05], 5, 0x94806e, { bark: true, lumps: 0.08 });
  const heart = V(0.4, 5.9, 0);
  const pads = [ // centre, radius, height of the branch on the trunk
    [V(2.0, 5.35, 0.45), 1.25, 3.9], [V(-1.35, 5.15, 0.95), 1.3, 3.7], [V(-0.75, 5.7, -1.4), 1.25, 4.4],
    [V(1.35, 6.3, -1.0), 1.25, 5.2], [V(1.05, 6.75, 1.0), 1.25, 5.4], [V(-0.5, 6.95, 0.2), 1.25, 5.8], [V(0.7, 7.75, -0.1), 1.2, 7.0],
  ];
  const at = (y) => { for (let i = 1; i < trunk.length; i++) if (y <= trunk[i].y) return trunk[i - 1].clone().lerp(trunk[i], (y - trunk[i - 1].y) / (trunk[i].y - trunk[i - 1].y)); return trunk.at(-1).clone(); };
  pads.forEach(([p, r, from], i) => {
    const a = at(from);
    k.tube([a, bow(a, p, 0.55, -0.12), p], [0.085, 0.055, 0.02], 3, 0x86735f, { bark: true, seed: i });
    k.cluster(p, r, 11, ['pine'], { squash: 0.42, size: 1.28, heart, radius: 2.5, seed: i + 11, tints: [0xffffff, 0xf4f2dc, 0xe6ecd6], coreColor: 0xd4d4c4, inner: 0.58, lift: 0.5 });
  });
  return k.bake();
}

export function pineFar() {
  const k = propKit();
  k.use('bark');
  k.tube([V(0, -0.1, 0), V(0.42, 4.0, 0.16), V(0.5, 6.8, 0)], [0.27, 0.17, 0.07], 3, 0x8a7766);
  const heart = V(0.4, 5.9, 0);
  for (const [p, r, s] of [[V(1.2, 5.7, -0.2), 1.45, 3], [V(-0.85, 5.7, 0.1), 1.4, 5], [V(0.45, 7.2, 0.1), 1.45, 8]])
    k.cluster(p, r, 8, ['pine'], { squash: 0.55, size: 1.25, heart, radius: 2.4, seed: s, coreColor: 0xb0b0a0, inner: 0.5, lift: 0.5 });
  return k.bake();
}

/** Street and park shade tree (ficus / plane): straight trunk, wide rounded crown. ~7.4 m. */
export function shadeTree() {
  const k = propKit();
  k.use('bark');
  const fork = V(0.07, 2.35, 0.05);
  k.tube([V(0, -0.38, 0), V(0.0, 0.25, 0), V(0.09, 1.4, 0.05), fork, V(0.06, 2.75, 0.05)], [0.31, 0.2, 0.165, 0.165, 0.05], 6, 0x9a8d7c, { bark: true, lumps: 0.07 });
  const heart = V(0.05, 4.6, 0);
  const heads = [];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + 0.3 * Math.sin(i * 5);
    heads.push([V(Math.cos(a) * 1.98, 4.3 + 0.32 * Math.sin(i * 2.6), Math.sin(a) * 1.98), 1.38]);
  }
  for (let i = 0; i < 3; i++) heads.push([V(Math.cos(i * 2.09 + 0.5) * 1.05, 5.62 + 0.12 * i, Math.sin(i * 2.09 + 0.5) * 1.05), 1.35]);
  heads.forEach(([p, r], i) => {
    if (i < 6 || i === 7) k.tube([fork.clone().add(V(0, -0.15 + 0.04 * i, 0)), bow(fork, p, 0.5, -0.22), p], [0.115, 0.075, 0.025], 3, 0x8d806f, { bark: true, seed: i + 2 });
    k.cluster(p, r, 13, ['broad', 'broad2'], { squash: 0.82, size: 1.34, heart, radius: 2.9, seed: i + 21, tints: [0xffffff, 0xf2f0dc, 0xe4e8d2, 0xfff4dc], coreColor: 0xd4d4c4, inner: 0.54 });
  });
  return k.bake();
}

export function shadeFar() {
  const k = propKit();
  k.use('bark');
  k.tube([V(0, -0.38, 0), V(0.07, 3.6, 0.05)], [0.24, 0.14], 3, 0x8d806f);
  const heart = V(0.05, 4.6, 0);
  k.core(V(0.05, 4.85, 0), 2.85, 1.75, 2.85, 0xb0b0a0, heart, 5, 'broad');
  k.cluster(V(0.05, 4.85, 0), 3.0, 20, ['broad', 'broad2'], { squash: 0.68, size: 1.2, heart, radius: 2.9, seed: 4, inner: 0.5, low: -0.6 });
  return k.bake();
}

export const treeModels = { olive: oliveTree, oliveFar, cypress: cypressTree, cypressFar, pine: pineTree, pineFar, canopyFar: shadeFar };
