import { test } from 'node:test';
import assert from 'node:assert/strict';
import { archGeometry, wallFittings } from '../src/city/Bazaar.js';
import { extrudeBuilding } from '../src/city/CityGenerator.js';

const shop = {
  facade: [0.5, 1, 3, 0], rings: [[0,0, 12.8,0, 12.8,6.4, 0,6.4]],
  base: -1, height: 7, groundY: 0, heightAboveGround: 7, color: 0xe4d8c8,
};
const slope = { heightAt: x => x * 0.13 };

test('arched shops step with the street and their stone surrounds align', () => {
  const { arches, panes } = wallFittings([shop], slope);
  assert.equal(arches.length, 12);
  assert.ok(panes.length > 0);
  const wall = extrudeBuilding(shop, slope);
  const facade = wall.getAttribute('aFacade');
  for (const a of arches.filter(a => a.z === 0)) {
    const first = Math.floor(a.x / 3.2) * 6 + 12;
    for (let v = first; v < first + 6; v++) assert.ok(Math.abs(facade.getW(v) - a.y) < 1e-5);
  }
  assert.equal(shop.facade[3], 0);
  assert.equal(wallFittings([{...shop, facade:[.5,1,2,0]}],slope).arches.length,0);
});

test('limestone trim has finite unit normals and colour for every vertex', () => {
  const {normal,position,color} = archGeometry().attributes;
  assert.equal(position.count,color.count);
  for(let i=0;i<normal.count;i++)
    assert.ok(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<1e-5);
});
