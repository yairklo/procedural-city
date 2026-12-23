// Pure gait maths for the main character: how long a stride is at a given speed, and where a
// walking foot is at a given moment of the cycle. No three.js, so it is tested on its own.
//
// Phase 0 = this foot touches down in front; the other foot runs half a cycle later.
// Lengths in metres, angles in radians, z forward. All curves are in the body's own frame, so a
// planted foot must travel backward exactly as fast as the body travels forward: `stride` metres
// per cycle. Both the walk and the retimed run keep that property, which is what stops sliding.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (current, target, lambda, dt) => current + (target - current) * (1 - Math.exp(-lambda * dt));
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const RUN_CLIP_STRIDE = 3.08; // metres one cycle of the run clip covers (4.4 m/s x 0.7 s)
export const WALK_DUTY = 0.6; // share of the cycle a walking foot is on the ground
export const FOOT = Object.freeze({ heelToBall: 0.19 });

/** Blend weights and stride for a ground speed. */
export function gaitAt(speed) {
  const move = smoothstep(0.12, 0.7, speed); // 0 standing .. 1 stepping
  const run = smoothstep(2.1, 3.1, speed); // 0 walk .. 1 run
  const walkStride = 0.42 + 0.5 * speed;
  // Faster means both longer and quicker steps: from 0.74 s per cycle at a trot to 0.5 s in a sprint.
  const period = lerp(0.74, 0.5, clamp((speed - 3) / 5, 0, 1));
  const stride = lerp(walkStride, speed * period, run);
  return { move, run, stride, cadence: speed / stride };
}

/**
 * Ball of a walking foot at `phase`: z from the hip, height above the ground, foot pitch
 * (positive = toes up) and whether the ball is planted.
 */
export function walkFoot(phase, stride) {
  const D = WALK_DUTY, half = (stride * D) / 2;
  const STRIKE = 0.36, PUSH = -0.72;
  if (phase < D) {
    const u = phase / D;
    const strike = 1 - smoothstep(0, 0.2, u);
    const push = smoothstep(0.55, 1, u);
    const pitch = STRIKE * strike + PUSH * push;
    // Heel strike turns around the heel (the ball is still up), push-off around the ball.
    return {
      z: half - u * 2 * half - FOOT.heelToBall * (1 - Math.cos(STRIKE * strike)),
      y: FOOT.heelToBall * Math.sin(STRIKE * strike), pitch, planted: u > 0.2,
    };
  }
  const s = (phase - D) / (1 - D);
  // Hermite: leaves and arrives with the ground's speed, so there is no kick at either end.
  const v = -stride * (1 - D);
  const s2 = s * s, s3 = s2 * s;
  const z = (2 * s3 - 3 * s2 + 1) * -half + (s3 - 2 * s2 + s) * v + (-2 * s3 + 3 * s2) * half + (s3 - s2) * v;
  const up = smoothstep(0.1, 0.85, s);
  return {
    z: z - FOOT.heelToBall * (1 - Math.cos(STRIKE)) * smoothstep(0.7, 1, s),
    y: 0.06 * Math.sin(Math.PI * s ** 0.6) + FOOT.heelToBall * Math.sin(STRIKE) * smoothstep(0.35, 1, s),
    pitch: lerp(PUSH, STRIKE, up), planted: false,
  };
}

/** A damped spring for landings: `kick` it with a velocity, read `x`. Exact step, stable at any dt. */
export class Spring {
  constructor(omega, zeta) { this.w = omega; this.zeta = zeta; this.x = 0; this.v = 0; }
  kick(v) { this.v += v; }
  step(dt) {
    const wd = this.w * Math.sqrt(1 - this.zeta * this.zeta), k = this.zeta * this.w;
    const e = Math.exp(-k * dt), c = Math.cos(wd * dt), s = Math.sin(wd * dt);
    const b = (this.v + k * this.x) / wd, x = this.x;
    this.x = e * (x * c + b * s);
    this.v = e * ((b * wd - k * x) * c - (x * wd + k * b) * s);
    return this.x;
  }
  reset() { this.x = this.v = 0; }
}

/** Speed (m/s) the hips get pushed down with after a landing. */
export const landingKick = (impact) => -Math.min(4.2, Math.max(0, impact - 1.5) * 0.36);

/** Time in the jump clip for a vertical speed: stretched at take-off, tucked at the top, legs reaching down for the landing. */
export function jumpClipTime(vy, jumpSpeed = 7.2) {
  return vy > 0 ? lerp(0.53, 0.8, 1 - clamp(vy / jumpSpeed, 0, 1)) : lerp(0.8, 1.05, clamp(-vy / 6, 0, 1));
}
