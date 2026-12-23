// Walking, standing, talking, working and sitting as joint angles, worked out per person on the CPU.
//
// The walk is built from the feet up: during stance the foot is fixed to the ground and slides back
// under the body at exactly the walking speed (no skating), rolls over the ball and pushes off; the
// legs are then solved with two-bone inverse kinematics and the pelvis rides as high as they allow.
//
// Units are those of the model (metres at scale 1). Angles: rotation about X, positive swings a
// hanging limb backwards; knee flexion is positive, elbow flexion negative.

import { SKELETON } from './CrowdKit.js';

const TAU = Math.PI * 2;
const STANCE = 0.62; // share of the cycle a foot is on the ground
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mod1 = (x) => x - Math.floor(x);

/** Distance covered in one full cycle (two steps) at speed v, for legs of length `leg`. */
export function strideLength(v, leg = 0.815, factor = 1) {
  const s = leg / 0.815;
  return Math.min(1.72 * leg, s * factor * (0.6 + 0.49 * (v / s))); // in a hurry, quicker steps rather than splits
}

/** Ankle position and foot pitch (toe up > 0) at phase u of its cycle, relative to the point below the hip. */
export function footAt(u, L, k) {
  const s = (k.hip - k.ankle) / 0.815, A = k.ankle, ball = 0.11 * s, heel = 0.055 * s;
  const front = STANCE * L * 0.5 - 0.035 * s; // ankle at heel strike
  const stance = (t) => {
    const z = front - t * L;
    const up = 0.34 * (1 - smooth(0, 0.1, t)), roll = clamp((t - 0.33) / (STANCE - 0.33)), down = 0.95 * roll * roll;
    if (down > 0) { const c = Math.cos(down), n = Math.sin(down); return [z + ball - ball * c + A * n, A * c + ball * n, -down]; }
    const c = Math.cos(up), n = Math.sin(up);
    return [z - heel + heel * c - A * n, A * c + heel * n, up];
  };
  u = mod1(u);
  if (u < STANCE) return stance(u);
  // Swing: leaves and lands with the ground speed, clears it in between.
  const a = stance(STANCE), b = stance(0), t = (u - STANCE) / (1 - STANCE), t2 = t * t, t3 = t2 * t, m = -L * (1 - STANCE);
  const z = (2 * t3 - 3 * t2 + 1) * a[0] + (t3 - 2 * t2 + t) * m + (-2 * t3 + 3 * t2) * b[0] + (t3 - t2) * m;
  const e = smooth(0, 1, t);
  return [z, a[1] + (b[1] - a[1]) * smooth(0, 0.8, t) + 0.035 * s * Math.sin(Math.PI * t) ** 2, a[2] + (b[2] - a[2]) * (0.35 * t + 0.65 * e)];
}

/** Hip, knee and ankle angles that put the ankle at (z, y) with the hip at height h. */
export function solveLeg(z, y, pitch, h, k) {
  const a = k.hip - k.knee, b = k.knee - k.ankle;
  const dy = h - y, r = clamp(Math.hypot(z, dy), Math.abs(a - b) + 1e-3, (a + b) * 0.9995);
  const knee = Math.PI - Math.acos(clamp((a * a + b * b - r * r) / (2 * a * b), -1, 1));
  const hip = -(Math.atan2(z, dy) + Math.acos(clamp((a * a + r * r - b * b) / (2 * a * r), -1, 1)));
  return [hip, knee, -pitch - hip - knee];
}

/**
 * Advances a person by dt and writes their pose into out[o .. o + 15]:
 *   hip, knee, foot (A), hip | knee, foot (B), shoulder, elbow (A) | shoulder, elbow (B), twist, bob |
 *   lean, sway, head yaw, head pitch.   A is the x < 0 side.
 * `travel` is how far they really moved this frame, so the feet match the ground whatever steers them.
 */
export function pose(a, time, dt, travel, out, o, mode = a.mode) {
  const k = a.child ? SKELETON.child : SKELETON.adult, leg = k.hip - k.ankle, size = leg / 0.815;
  const size_ = a.size || 1, v = dt > 0 ? Math.min(4, travel / dt / size_) : a.v ?? 0;
  a.v = a.v === undefined ? v : a.v + (v - a.v) * (1 - Math.exp(-10 * dt));
  const L = strideLength(a.v, leg, a.step ?? a.stride ?? 1);
  a.cycle = mod1((a.cycle ?? (a.phase ?? 0) / TAU) + travel / size_ / L);
  const c = a.cycle, w = smooth(0.08, 0.42, a.v), seed = a.phase ?? 0, t = time + seed * 7;
  const pace = clamp(a.v / (1.3 * size), 0, 1.5);

  // Feet: from the gait, blended into a relaxed stand with the weight on one leg.
  const rest = Math.sin(seed * 5) > 0 ? 1 : -1, shift = rest * (0.72 + 0.28 * Math.sin(t * 0.23));
  const F = [footAt(c, L, k), footAt(c + 0.5, L, k)];
  const stand = [[0.012 * size - 0.02 * shift, k.ankle, 0], [0.012 * size + 0.02 * shift, k.ankle, 0]];
  let reach = 0;
  const feet = F.map((f, i) => f.map((x, j) => stand[i][j] + (x - stand[i][j]) * w));
  // The pelvis rides just below what the straighter leg allows (soft minimum keeps it fluid).
  const allow = feet.map(([z, y]) => y + Math.sqrt(Math.max(0.01, (leg * 0.998) ** 2 - z * z)));
  const soft = 0.007 * size;
  reach = -soft * Math.log(Math.exp(-allow[0] / soft) + Math.exp(-allow[1] / soft));
  let bob = Math.min(-0.004, reach - k.hip);
  let A = solveLeg(...feet[0], k.hip + bob, k), B = solveLeg(...feet[1], k.hip + bob, k);

  const beat = Math.cos(c * TAU), breath = Math.sin(t * 1.55);
  const character = Math.sin(seed * 3.1), loose = 0.8 + 0.35 * Math.abs(Math.sin(seed * 9));
  let swing = 0.36 * loose * Math.min(1.25, pace) * w, twist = 0.105 * w * Math.min(1.2, pace) * beat;
  let sway = -0.021 * size * w * Math.cos((c - 0.31) * TAU) - (1 - w) * 0.022 * size * shift;
  let lean = 0.03 * pace * w + 0.02 + 0.03 * character + 0.006 * breath * (1 - w) + (a.stoop ?? 0);
  let sA = 0.05 + swing * beat, sB = 0.05 - swing * beat;
  let eA = -0.2 - 0.24 * w * (1 - beat) * loose, eB = -0.2 - 0.24 * w * (1 + beat) * loose;
  // Eyes on the way ahead: the head undoes the twist of the chest and now and then looks around.
  const look = Math.sin(t * 0.37) * Math.sin(t * 0.61 + 1.7);
  let yaw = twist + 0.34 * Math.sign(look) * smooth(0.35, 0.85, Math.abs(look)), nod = 0.035 + 0.05 * character + 0.012 * w * Math.cos(2 * c * TAU);

  if (a.carry === 'bag') { sB = 0.03 + (sB - 0.05) * 0.28; eB = -0.08; }
  if (a.carry === 'trolley') { sB = 0.14; eB = -0.08; }
  if (mode === 'chat') {
    // Turns to talk go round the group; the speaker's hands move, the others nod.
    const talk = smooth(0.1, 0.55, Math.sin(time * 0.42 + (a.turn ?? 0)));
    const g = 0.5 + 0.5 * Math.sin(t * 2.3) * Math.sin(t * 1.13 + 1), h = 0.5 + 0.5 * Math.sin(t * 1.9 + 2);
    if (a.carry !== 'bag' && a.carry !== 'trolley') { sB += talk * (-0.18 - 0.42 * g); eB += talk * (-0.75 - 0.55 * h); }
    sA += talk * -0.2 * h; eA += talk * (-0.5 - 0.5 * g * h);
    // Listeners fold an arm now and then.
    const fold = (1 - talk) * smooth(0.2, 0.6, Math.sin(seed * 11));
    sA -= 0.22 * fold; eA -= 1.25 * fold;
    nod += (1 - talk) * 0.05 * smooth(0.5, 1, Math.sin(t * 0.9)) * Math.sin(t * 5.5) + talk * 0.03 * Math.sin(t * 3.1);
    yaw = 0.3 * Math.sin(t * 0.5) * (1 - talk) + 0.16 * Math.sin(t * 0.8) * talk;
    lean += 0.02 * talk * g;
    twist = 0.05 * Math.sin(t * 0.7) * talk;
  } else if (mode === 'vendor') {
    const serve = smooth(0.0, 0.8, Math.sin(t * 0.9)), other = smooth(0.0, 0.8, Math.sin(t * 0.9 + 2.4));
    sA = -0.28 - 0.42 * serve; eA = -0.95 + 0.35 * serve;
    sB = -0.28 - 0.42 * other; eB = -0.95 + 0.35 * other;
    twist = 0.16 * (other - serve); lean = 0.05 + 0.12 * Math.max(serve, other);
    yaw = 0.4 * Math.sin(t * 0.41); nod = 0.14 + 0.12 * Math.max(serve, other);
  } else if (mode === 'sit') {
    bob = -0.34 * size; A = [-1.4, 1.36, 0.04]; B = [-1.36, 1.44, -0.08];
    sA = -0.42; sB = -0.42; eA = -0.72; eB = -0.78; sway = 0; twist = 0.03 * Math.sin(t * 0.4);
    lean = -0.04 + 0.01 * breath; yaw = 0.45 * Math.sin(t * 0.31);
  } else if (w < 1 && a.carry == null) {
    sA -= (1 - w) * 0.05; eB -= (1 - w) * 0.12;
  }
  out[o] = A[0]; out[o + 1] = A[1]; out[o + 2] = A[2]; out[o + 3] = B[0];
  out[o + 4] = B[1]; out[o + 5] = B[2]; out[o + 6] = sA; out[o + 7] = eA;
  out[o + 8] = sB; out[o + 9] = eB; out[o + 10] = twist; out[o + 11] = bob;
  out[o + 12] = lean; out[o + 13] = sway; out[o + 14] = yaw; out[o + 15] = nod;
}
