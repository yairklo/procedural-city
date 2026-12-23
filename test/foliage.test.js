import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CELLS, cellUV, createFoliageMaterial, paintFoliageAtlas } from '../src/city/Foliage.js';
import { gardenModels } from '../src/city/GardenKit.js';
import { createStreetPropGeometries } from '../src/city/StreetProps.js';
import { balconyGeometry, cafeGeometry } from '../src/city/Boulevard.js';

const models = () => ({
  ...Object.fromEntries(Object.entries(gardenModels).map(([k, f]) => [k, f()])),
  ...createStreetPropGeometries(), balcony: balconyGeometry(), cafe: cafeGeometry(),
});
const LIMIT = { lamp: 900, balcony: 900, cafe: 1056, entrance: 900, playTower: 2500, climber: 2500, pavilion: 2500, pergola: 2500, olive: 2500, cypress: 2500, pine: 2500, canopy: 2500 };

test('leaf atlas: complete mip chain, opaque white first texel, leaf coverage kept at a distance', () => {
  const mips = paintFoliageAtlas(512);
  assert.equal(mips.length, 10);
  assert.equal(mips.at(-1).data.length, 4);
  for (const m of mips.slice(0, 6)) assert.deepEqual([...m.data.slice(0, 4)], [255, 255, 255, 255]);
  const cover = ({ width, data }, [c, r]) => {
    const n = width / 4;
    let hit = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (data[((r * n + j) * width + c * n + i) * 4 + 3] > 127) hit++;
    return hit / (n * n);
  };
  for (const name of ['olive', 'pine', 'grass', 'cypress']) {
    const near = cover(mips[0], CELLS[name]), far = cover(mips[4], CELLS[name]);
    assert.ok(near > 0.2, `${name} covers ${near}`);
    assert.ok(Math.abs(far - near) < 0.08, `${name}: ${near.toFixed(2)} near, ${far.toFixed(2)} far`);
  }
});

test('plants and props: material attributes, sane normals, UVs inside the atlas, triangle budget', () => {
  for (const [name, g] of Object.entries(models())) {
    if (name === 'pool') continue;
    const n = g.getAttribute('position').count;
    for (const [a, size] of [['normal', 3], ['uv', 2], ['color', 3], ['aGlow', 1], ['aSurf', 3]]) {
      assert.equal(g.getAttribute(a)?.count, n, `${name}.${a}`);
      assert.equal(g.getAttribute(a).itemSize, size, `${name}.${a}`);
      assert.ok(g.getAttribute(a).array.every(Number.isFinite), `${name}.${a} finite`);
    }
    assert.ok(g.getAttribute('uv').array.every((v) => v >= 0 && v <= 1), name);
    const nrm = g.getAttribute('normal');
    for (let i = 0; i < n; i++) assert.ok(Math.abs(Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i)) - 1) < 0.02, `${name}: unit normals`);
    assert.ok(g.index.count / 3 <= (LIMIT[name] ?? 600), `${name}: ${g.index.count / 3} triangles`);
    // Untextured solid parts sit exactly on the white texel.
    const surf = g.getAttribute('aSurf'), uv = g.getAttribute('uv'), bark = cellUV('bark');
    for (let i = 0; i < n; i++) if (surf.getZ(i) === 0 && uv.getX(i) + uv.getY(i) > 0) assert.ok(uv.getX(i) >= bark[0] - 1e-6 && uv.getY(i) >= bark[1] - 1e-6, `${name}: solid part on a leaf cell`);
  }
});

test('far trees are much cheaper than the near ones and keep their height', () => {
  const g = createStreetPropGeometries();
  g.canopy = gardenModels.canopy();
  for (const kind of ['olive', 'cypress', 'pine', 'canopy']) {
    const near = g[kind], far = g[`${kind}Far`];
    assert.ok(far.index.count < near.index.count * 0.45, kind);
    near.computeBoundingBox();
    far.computeBoundingBox();
    assert.ok(Math.abs(near.boundingBox.max.y - far.boundingBox.max.y) < 0.8, kind);
  }
});

test('foliage shader edits all find their place in the three.js shaders', async () => {
  const { ShaderLib } = await import('three');
  const mat = createFoliageMaterial({ uNight: { value: 0 } });
  const shader = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
  mat.onBeforeCompile(shader);
  for (const s of ['foliageSway(transformed', 'vLeafTint = mix']) assert.ok(shader.vertexShader.includes(s), s);
  for (const s of ['leafEdge', 'RE_Direct_Foliage', 'uAoPass > 0.5', 'roughnessFactor = vSurf.x', 'metalnessFactor = vSurf.y', '*= vLeafTint', 'vGlow * (']) assert.ok(shader.fragmentShader.includes(s), s);
  const depth = { uniforms: {}, vertexShader: ShaderLib.depth.vertexShader, fragmentShader: ShaderLib.depth.fragmentShader };
  mat.userData.depthMaterial.onBeforeCompile(depth);
  assert.ok(depth.vertexShader.includes('foliageSway(transformed') && depth.fragmentShader.includes('vLeaf <= 0.0'));
  assert.equal(shader.uniforms.uWindTime, depth.uniforms.uWindTime, 'the shadow sways with the tree');
  mat.dispose();
});
