import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { balconyColumn, shopBays, windowBays, wallDetails } from '../src/city/facade.js';
import { LodBatch } from '../src/city/instanceLod.js';
import { QUALITY, chooseQuality, createAdaptiveResolution } from '../src/render/quality.js';

test('bays fill the wall exactly and vanish on slivers', () => {
  for (const len of [3.5, 7.9, 21.3, 80]) for (const style of [0, 1, 2, 3]) {
    const w = windowBays(len, style), s = shopBays(len, style);
    assert.ok(Math.abs(w.count * w.bay - len) < 1e-6);
    if (s.count) assert.ok(Math.abs(s.count * s.bay - len) < 1e-6);
  }
  assert.equal(windowBays(1.2, 0).count, 0);
});

test('wall details stay on the window grid, off the corners and off the Old City', () => {
  const b = (style, seed) => ({ kind: 'building', facade: [seed, 1, style * 2, 0], height: 16, base: 0, heightAboveGround: 16, color: 0xffffff, rings: [[0, 0, 30, 0, 30, 14, 0, 14]] });
  assert.equal(wallDetails([b(1, 0.05)]).balconies.length, 0);
  let some = 0;
  for (let i = 0; i < 20; i++) {
    const d = wallDetails([b(3, i / 20 + 0.013)]);
    some += d.balconies.length;
    for (const p of d.balconies) assert.ok(p.y > 2.4 && p.y < 16);
  }
  assert.ok(some > 0);
  assert.equal(balconyColumn(0, 0.01, 0, 1.0, 30, 3.3), false);
});

test('instances split into full models, stand-ins and nothing by distance', () => {
  const n = 30, matrices = new Float32Array(n * 16), colors = new Float32Array(n * 3).fill(1), m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) m.makeTranslation(i * 10, 0, 0).toArray(matrices, i * 16);
  const g = { a: new THREE.BoxGeometry(), b: new THREE.BoxGeometry() };
  const batch = new LodBatch({ geometry: 'a', name: 'x', count: n, matrices, colors, cast: true, receive: true }, g, new THREE.MeshBasicMaterial(), { near: 45, far: 155, standIn: 'b' });
  assert.equal(batch.update(new THREE.Vector3()), true);
  assert.equal(batch.full.count, 5);
  assert.equal(batch.standIn.count, 11);
  assert.equal(batch.update(new THREE.Vector3(1, 0, 0)), false, 'no repack for a small move');
  batch.update(new THREE.Vector3(5000, 0, 0));
  assert.equal(batch.full.visible || batch.standIn.visible, false);
});

test('quality: explicit choice, remembered choice, then the GPU', () => {
  assert.equal(chooseQuality({ requested: 'ultra', saved: 'high' }), QUALITY.ultra);
  assert.equal(chooseQuality({ saved: 'high', gpu: 'Intel UHD' }), QUALITY.high);
  assert.equal(chooseQuality({ gpu: 'ANGLE (AMD, AMD Radeon(TM) Graphics)' }), QUALITY.performance);
  assert.equal(chooseQuality({ gpu: 'NVIDIA GeForce RTX 4070' }), QUALITY.high);
});

test('adaptive resolution goes down under load, back up, and stays in range', () => {
  const seen = [], a = createAdaptiveResolution(QUALITY.high, (s) => seen.push(s));
  for (let i = 0; i < 900; i++) a.update(0.05);
  assert.equal(a.scale, QUALITY.high.minScale);
  for (let i = 0; i < 6000; i++) a.update(0.008);
  assert.equal(a.scale, 1);
});

test('LodBatch carries detail & shadow-cascade metadata and skips shadows on small stand-ins', () => {
  const matrices = new Float32Array(16), colors = new Float32Array(3).fill(1);
  new THREE.Matrix4().toArray(matrices, 0);
  const g = { a: new THREE.BoxGeometry(), b: new THREE.BoxGeometry() };
  const small = new LodBatch({ geometry: 'a', name: 'prop', count: 1, matrices, colors, cast: true, receive: true, detail: true }, g, new THREE.MeshBasicMaterial(), { near: 40, far: 200, standIn: 'b', shadowCascades: 1 });
  assert.equal(small.full.userData.detail, true);
  assert.equal(small.full.userData.shadowCascades, 1);
  assert.equal(small.full.castShadow, true);
  assert.equal(small.standIn.castShadow, false);
  const tree = new LodBatch({ geometry: 'a', name: 'tree', count: 1, matrices, colors, cast: true, receive: true, detail: true }, g, new THREE.MeshBasicMaterial(), { near: 55, far: 4000, standIn: 'b', shadowCascades: 2, standInShadow: true });
  assert.equal(tree.standIn.castShadow, true);
  assert.equal(tree.standIn.userData.shadowCascades, 2);
});
