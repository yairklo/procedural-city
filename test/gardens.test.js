import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gardenModels } from '../src/city/GardenKit.js';
import { gardenPlan } from '../src/city/Gardens.js';
import { createRng } from '../src/city/random.js';
import { createProjection } from '../src/city/geo.js';
import { createTerrain } from '../src/city/terrain.js';
import { pointInRings } from '../src/city/footprint.js';
import { generateCityChunk, findRoadsAt } from '../src/city/CityGenerator.js';

const tile = (name) =>
  JSON.parse(readFileSync(new URL('../public/data/tiles/' + name + '.json', import.meta.url), 'utf8'));

test('garden assets bake indexed geometry with normals and tint for each vertex', () => {
  for (const make of Object.values(gardenModels)) {
    const g = make();
    assert.ok(g.index.count > 0);
    assert.ok(g.attributes.position.array.every(Number.isFinite));
    assert.equal(g.attributes.normal.count, g.attributes.position.count);
    assert.equal(g.attributes.color.count, g.attributes.position.count);
    g.dispose();
  }
});

test('existing parks have landmarks on free ground and neighbourhood assets share their tile', () => {
  const projection = createProjection(tile('manifest').worldBBox);
  const terrain = createTerrain(tile('dem_points'), projection);
  for (const [id, type] of [
    ['0_0', 'playTower'],
    ['1_1', 'climber'],
    ['2_0', 'pavilion'],
    ['2_2', 'pavilion'],
  ]) {
    const chunk = generateCityChunk(tile('osm_' + id), { projection, terrain, id, seed: 'jerusalem/' + id });
    const place = chunk.landscape.sights.find((s) => s.type === type);
    assert.ok(place, id);
    assert.ok(chunk.parks.some((p) => p.name === place.name && pointInRings(p.rings, place.x, place.z)));
    assert.equal(findRoadsAt(chunk, place.x, place.z).length, 0);
    assert.ok(chunk.boxes.some((b) => b.ref === 'garden'));
    if (id === '0_0') assert.ok(chunk.landscape.items.entrance.length && chunk.landscape.items.gardenWall.length);
  }
});

test('a park narrower than the tower cannot fit a playground', () => {
  const data = gardenPlan({
    rng: createRng('test'),
    buildings: [],
    parks: [{ id: 'a', name: 'גן נילי', rings: [[0, 0, 1, 0, 1, 1, 0, 1]] }],
    terrain: { heightAt: () => 0 },
    roadsAt: () => [],
    collision: { queryAABB: () => [] },
  });
  assert.equal(data.sights.length, 0);
});
