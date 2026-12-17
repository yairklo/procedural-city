import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ResidentCrowd } from '../src/city/ResidentMotion.js';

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
    assert.equal(a.aJoint.count, a.position.count);
    assert.equal(new Set(a.aJoint.array).size, 10);
    assert.ok(a.normal.array.every(Number.isFinite));
  }
  for (const t of [0, 0.1]) {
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
