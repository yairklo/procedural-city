import { test } from 'node:test';
import assert from 'node:assert/strict';

import { gaitAt, jumpClipTime, landingKick, Spring, walkFoot, WALK_DUTY } from '../src/player/CharacterGait.js';
import { ClothSolver } from '../src/player/TallitCloth.js';
import { CharacterModel } from '../src/player/CharacterModel.js';
import { PlayerController } from '../src/player/PlayerController.js';
import { CityCollisionWorld } from '../src/city/CityCollision.js';
import { loadRig } from '../tools/character/rig.mjs';

test('gait: stands, walks, runs; strides grow with speed', () => {
  assert.equal(gaitAt(0).move, 0);
  assert.deepEqual([gaitAt(1.4).move, gaitAt(1.4).run], [1, 0]);
  assert.equal(gaitAt(4.5).run, 1);
  let last = 0;
  for (let v = 0.8; v <= 9; v += 0.1) {
    const g = gaitAt(v);
    assert.ok(g.stride >= last, `stride at ${v.toFixed(1)}`);
    assert.ok(Math.abs(g.cadence * g.stride - v) < 1e-9);
    last = g.stride;
  }
});

test('gait: a planted walking foot moves back exactly as fast as the body moves on', () => {
  const stride = gaitAt(1.4).stride, d = 1e-4;
  for (let p = 0.25 * WALK_DUTY; p < WALK_DUTY - 0.01; p += 0.02) {
    assert.ok(walkFoot(p, stride).planted);
    assert.ok(Math.abs((walkFoot(p + d, stride).z - walkFoot(p, stride).z) / d + stride) < 1e-3);
  }
  // No jumps anywhere in the cycle, the wrap included.
  for (let i = 0; i < 1000; i++) {
    const a = walkFoot(i / 1000, stride), b = walkFoot(((i + 1) % 1000) / 1000, stride);
    assert.ok(Math.abs(a.z - b.z) < 0.01 && Math.abs(a.y - b.y) < 0.01 && Math.abs(a.pitch - b.pitch) < 0.03, `phase ${i / 1000}`);
  }
});

test('landing: deeper for a harder impact, same at any frame rate, comes back up', () => {
  const lowest = (impact, fps) => {
    const s = new Spring(13, 0.62);
    s.kick(landingKick(impact));
    let low = 0;
    for (let i = 0; i < fps * 2; i++) low = Math.min(low, s.step(1 / fps));
    assert.ok(Math.abs(s.x) < 1e-3);
    return low;
  };
  assert.equal(landingKick(1), -0);
  assert.ok(lowest(12, 60) < lowest(6, 60) - 0.03);
  assert.ok(Math.abs(lowest(10, 30) - lowest(10, 144)) < 0.01);
});

test('jump clip follows the vertical speed', () => {
  assert.ok(jumpClipTime(7.2) < jumpClipTime(3) && jumpClipTime(3) < jumpClipTime(0) && jumpClipTime(0) < jumpClipTime(-6));
});

const sheet = () => {
  const cols = 9, rows = 9, rest = [], freedom = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { rest.push((c - 4) * 0.08, 1.4 - r * 0.08, -0.25); freedom.push(r / (rows - 1)); }
  const s = new ClothSolver(rest, freedom, cols, rows);
  s.pull.fill(3);
  s.shapes = [{ ax: 0, ay: 0.7, az: 0, bx: 0, by: 1.5, bz: 0, r: 0.2 }];
  return s;
};

test('cloth: bounded, unstretched and outside the body from 20 to 144 fps in a storm', () => {
  for (const fps of [20, 30, 60, 144]) {
    const s = sheet();
    s.flutter = 14;
    for (let i = 0; i < fps * 5; i++) {
      s.wind.x = 12 * Math.sin(i / fps); s.wind.z = 10 * Math.cos((i / fps) * 1.7);
      s.update(1 / fps);
    }
    const { a, b, d, k } = s.links;
    for (let i = 0; i < a.length; i++) {
      if (k[i] !== 1) continue;
      const len = Math.hypot(...[0, 1, 2].map((q) => s.x[a[i] * 3 + q] - s.x[b[i] * 3 + q]));
      assert.ok(len < d[i] * 1.35, `${fps} fps: link ${(len / d[i]).toFixed(2)}x`);
    }
    for (let p = 0; p < s.n; p++) if (s.invMass[p] && !s.away[p] && s.x[p * 3 + 1] > 0.7 && s.x[p * 3 + 1] < 1.5) assert.ok(Math.hypot(s.x[p * 3], s.x[p * 3 + 2]) > 0.17, `${fps} fps: inside the body`);
  }
});

test('cloth: starts again from the pose when thrown off or broken', () => {
  const s = sheet();
  s.x[60] = NaN;
  s.update(1 / 60);
  assert.ok(s.x.every((v, i) => Number.isFinite(v) && Math.abs(v - s.goal[i]) < 1));
});

const world = (slope = 0) => new CityCollisionWorld({ groundHeightAt: (x, z) => -z * slope });
const stage = async (slope) => {
  const c = new CharacterModel().setup(await loadRig()), p = new PlayerController(world(slope), { x: 0, y: 0, z: 0 });
  c.bind(p);
  return { c, p, run(n, input, dt = 1 / 60) { for (let i = 0; i < n; i++) { p.update(dt, input); c.update(p.snapshot(), dt); } } };
};
const finite = (c) => c.rig.list.every((b) => Number.isFinite(b.p.x + b.p.y + b.p.z + b.o.quaternion.x)) && c.cloth.solver.x.every(Number.isFinite);

test('character: planted feet stay put, walking and running, flat and uphill', async () => {
  for (const slope of [0, 0.08]) for (const moveY of [0.31, 1]) {
    const { c, p, run } = await stage(slope);
    run(120, { moveY });
    let slid = 0, travelled = 0;
    const was = [null, null];
    for (let i = 0; i < 180; i++) {
      run(1, { moveY });
      c.object3D.updateMatrixWorld(true);
      travelled += p.snapshot().horizontalSpeed / 60;
      c._feet.forEach((f, k) => {
        const q = f.toe.o.getWorldPosition(f.ball.clone());
        if (f.locked && was[k]) slid += Math.hypot(q.x - was[k].x, q.z - was[k].z);
        was[k] = f.locked ? q : null;
      });
    }
    assert.ok(slid / travelled < 0.02, `slope ${slope}, input ${moveY}: feet slid ${(100 * slid / travelled).toFixed(1)}% of the way`);
  }
});

test('character: a teleport leaves neither pose nor tallit behind', async () => {
  const { c, p, run } = await stage(0);
  run(60, { moveY: 1, sprint: true });
  p.reset({ x: 5000, y: 0.05, z: -3000, heading: 2 });
  run(1, {});
  assert.ok(finite(c));
  c.cloth.solver.x.forEach((v, i) => assert.ok(Math.abs(v - c.cloth.solver.goal[i]) < 1));
});

test('character: sound poses through jump, boost, glide and landing at 20 and 144 fps', async () => {
  for (const fps of [20, 144]) {
    const { c, run } = await stage(0), dt = 1 / fps, s = (t, input) => { run(Math.round(t * fps), input, dt); assert.ok(finite(c)); };
    s(0.5, {}); s(0.3, { jump: true }); s(1.5, {}); s(0.05, { boost: true }); s(0.7, {}); s(2, { jump: true, moveX: 1 }); s(4, {});
  }
});
