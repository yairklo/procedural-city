import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ResidentCrowd, CROWD_LOD } from '../src/city/ResidentMotion.js';
import { CAST_NAMES, JOINT, SKELETON, isChild, residentGeometry } from '../src/city/CrowdKit.js';
import { footAt, pose, strideLength } from '../src/city/Gait.js';
import { dress } from '../src/city/Wardrobe.js';

test('resident joints, shopkeepers, movement phase and distance handoff', () => {
  const person = {
    x: 0,
    y: 0,
    z: 4,
    yaw: 0,
    scale: 1,
    girth: 1,
    color: 0xffaa00,
    lower: 0x123456,
    hair: 0.3,
    skin: 0.6,
    phase: 0,
    moving: 1.3,
  };
  const crowd = new ResidentCrowd([{ ...person }]);
  const camera = new THREE.PerspectiveCamera();
  for (const mesh of crowd.parts) {
    const a = mesh.geometry.attributes;
    assert.equal(a.aMat.count, a.position.count);
    const joints = new Set();
    for (let i = 0; i < a.aMat.count; i++) joints.add(Math.floor(a.aMat.getW(i) / JOINT));
    assert.equal(joints.size, 10);
    assert.ok(a.normal.array.every(Number.isFinite));
  }
  for (const t of [0, 0.1]) {
    person.z += t * person.moving; // the stride follows the ground really covered
    crowd.begin(camera, t);
    assert.ok(crowd.add(person));
    crowd.end();
    assert.equal(
      crowd.parts.reduce((n, m) => n + m.count, 0),
      2,
    );
  }
  assert.ok(person.cycle > 0);
  camera.position.x = 100;
  crowd.begin(camera, 0.2);
  assert.equal(crowd.add(person), false);
  crowd.end();
  assert.ok(crowd.parts.every((m) => !m.visible));
  crowd.dispose();
});

test('cast: budgets, heights and WebGL attribute limit', () => {
  for (const name of CAST_NAMES) {
    for (const [detail, most] of [[0, 10800], [1, 2600]]) {
      const g = residentGeometry(name, detail);
      assert.ok(g.index.count / 3 < most, `${name} ${detail}: ${g.index.count / 3} triangles`);
      g.computeBoundingBox();
      const h = g.boundingBox.max.y;
      assert.ok(isChild(name) ? h > 1.15 && h < 1.35 : h > 1.68 && h < 1.86, `${name} is ${h.toFixed(2)} m`);
      assert.ok(Math.abs(g.boundingBox.min.y) < 0.02, `${name} stands on the ground`);
    }
  }
  const crowd = new ResidentCrowd();
  // Instance matrices take four slots; some drivers allow only 15 besides gl_InstanceID.
  for (const m of crowd.parts) assert.ok(Object.keys(m.geometry.attributes).length + 4 <= 15);
  crowd.dispose();
});

test('gait: the planted foot stays where it is on the ground, whatever the speed', () => {
  for (const [k, scale] of [[SKELETON.adult, 1], [SKELETON.child, 0.64]]) {
    for (const speed of [0.6, 1.3, 2.4]) {
      const leg = k.hip - k.ankle, L = strideLength(speed * scale, leg), sole = 0.11 * scale;
      // During flat contact the ankle moves back exactly as fast as the body moves on.
      const at = (u) => footAt(u, L, k)[0] + u * L;
      assert.ok(Math.abs(at(0.12) - at(0.32)) < 1e-6, 'no skating while the sole is down');
      // Rolling off, the ball of the foot stays put.
      const ball = (u) => { const [z, y, p] = footAt(u, L, k); return [z + u * L + sole * Math.cos(p) + k.ankle * Math.sin(p), y + sole * Math.sin(p) - k.ankle * Math.cos(p)]; };
      const a = ball(0.36), b = ball(0.6);
      assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.012, `ball planted (${Math.hypot(a[0] - b[0], a[1] - b[1]).toFixed(3)})`);
      // The cycle closes without a jump.
      for (const u of [0, 0.62]) { const p = footAt(u - 1e-5, L, k), q = footAt(u + 1e-5, L, k); assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-3); }
    }
  }
});

test('gait: stride follows the distance really covered; poses stay finite', () => {
  const a = { phase: 1, size: 1, stride: 1 }, out = new Float32Array(16);
  for (let t = 0; t < 4; t += 1 / 60) pose(a, t, 1 / 60, 1.3 / 60, out, 0);
  const c0 = a.cycle;
  pose(a, 5, 1 / 60, 0, out, 0);
  assert.equal(a.cycle, c0, 'standing still does not step');
  for (const mode of [undefined, 'chat', 'vendor', 'sit']) { pose(a, 9, 1 / 60, 0, out, 0, mode); assert.ok(out.every(Number.isFinite), `${mode}`); }
});

test('crowd: full models near, light ones further out; clothes do not change between them', () => {
  const crowd = new ResidentCrowd(), camera = new THREE.PerspectiveCamera(), n = CAST_NAMES.length;
  const a = { x: 0, y: 0, z: 5, yaw: 0, scale: 1, girth: 1, skin: 0.2, hair: 0.3, phase: 2, moving: 1.2 };
  const drawn = (z, t) => { a.z = z; crowd.begin(camera, t); crowd.add(a); crowd.end(); return crowd.parts.findIndex((m) => m.count); };
  const close = drawn(5, 0), outfit = a.outfit, mid = drawn(CROWD_LOD.near + 6, 0.1);
  assert.equal(mid, close + n);
  assert.equal(a.outfit, outfit);
  assert.deepEqual(dress(a), dress(a), 'the same person always dresses the same');
  crowd.dispose();
});
