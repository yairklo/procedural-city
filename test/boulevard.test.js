import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { retailCorridor, balconyGeometry, tramLine } from '../src/city/Boulevard.js';
import { fruitPool } from '../src/city/landmarks/stalls.js';
import { marketArt } from '../src/city/landmarks/MarketArt.js';

test('commercial frontage follows the real street, including bends and segment ends', () => {
  const near = retailCorridor([{ name: 'יפו', points: [0, 0, 0, 100, 80, 100] }], { projectFlat: (v) => v });
  assert.ok(near(8, 37) && near(46, 111));
  assert.ok(!near(20, 40) && !near(97, 100));
});

test('overhead equipment and balcony parts have finite positions and per-vertex colour', () => {
  for (const geometry of [
    balconyGeometry(),
    tramLine(
      210,
      (d) => ({ x: d, z: Math.sin(d / 20) }),
      (x) => 0.05 * x,
    ),
  ]) {
    const { position, normal, color } = geometry.attributes;
    assert.ok(position.array.every(Number.isFinite));
    assert.equal(position.count, normal.count);
    assert.equal(position.count, color.count);
    geometry.dispose();
  }
});

test('market signs share one atlas and all UVs stay inside it', () => {
  const art = marketArt();
  for (const kind of ['produce', 'food', 'fabric', 'nuts', 'spice', 'bakery', 'halva', 'butcher'])
    art.booth(4, 0, 3, 1, 2.8, kind);
  art.banner(2, 4, 3, 0);
  const mesh = art.build();
  assert.equal(mesh.geometry.attributes.position.count, 18 * 6);
  assert.ok(mesh.geometry.attributes.uv.array.every((v) => v > 0 && v < 1));
});

test('nearby fruit is capped and leaves the render list away from the market', () => {
  const heaps = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 180);
  for (let i = 0; i < 180; i++) {
    heaps.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i * 0.05, 0, 0));
    heaps.setColorAt(i, new THREE.Color(0xffbb00));
  }
  const pool = fruitPool(heaps);
  pool.update(new THREE.Vector3());
  assert.equal(pool.mesh.count, 120);
  pool.update(new THREE.Vector3(200, 0, 0));
  assert.equal(pool.mesh.visible, false);
});
