import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ABOVE, MAX_FRONT, MIN_EDGE, areaAt, chooseStyle, edgesFromRing, planBuilding, styleWeights } from '../src/city/architecture/grammar.js';
import { AREAS, DEFAULT_AREA, JOINERY, STONE_TINTS, STYLES, VARIANTS } from '../src/city/architecture/styles.js';
import { createRng } from '../src/city/random.js';

const KEYS = Object.keys(VARIANTS), E = 1e-6;

/** A mixed bag of buildings: rectangles, L shapes, slivers, slopes, party walls, all styles and areas. */
function sample(i) {
  const r = createRng(`sample${i}`), w = r.range(3, i % 5 ? 28 : 95), d = r.range(4, 24), k = r.next();
  const ring = i % 3 ? [0, 0, w, 0, w, d, 0, d] : [0, 0, w, 0, w, d, w * 0.5, d, w * 0.5, d * 1.7, 0, d * 1.7];
  const slope = i % 4 ? 0 : r.range(-0.12, 0.12), g = [];
  for (let j = 0; j < ring.length; j += 2) g.push(ring[j] * slope);
  const low = Math.min(...g), n = g.length;
  const edges = edgesFromRing(ring, (j) => ({ g0: g[j] - low, g1: g[(j + 1) % n] - low, street: j === 0 || k < 0.3, party: j === 1 && k > 0.7 }));
  const area = [...AREAS, DEFAULT_AREA][i % (AREAS.length + 1)];
  return {
    seed: `w${i * 7919}`, edges, height: Math.max(...g) - low + r.pick([2.6, 3.9, 7, 10.2, 13.4, 16.6, 22, 33]), area: area.id,
    kind: i % 41 === 0 ? 'monument' : i % 17 === 0 ? 'religious' : 'building', tags: i % 7 ? {} : { 'building:levels': String(r.int(1, 8)) },
    retail: r.pick([undefined, true, false]), tileRoof: r.chance(0.15), maxDrop: r.chance(0.1) ? 2 : 0, style: i % 2 ? KEYS[(i >> 1) % KEYS.length] : undefined,
  };
}
const N = 1500, inputs = Array.from({ length: N }, (_, i) => sample(i)), plans = inputs.map(planBuilding);
const each = (fn) => plans.forEach((p, i) => p.fronts.forEach((f) => fn(f, p.units[f.unit], p, inputs[i], `${p.seed} ${p.units[f.unit].key} edge ${f.edge}`)));

test('the same building always gives the same plan, and a seed changes it', () => {
  for (let i = 0; i < 200; i++) assert.deepEqual(planBuilding(sample(i)), plans[i]);
  assert.notDeepEqual(planBuilding({ ...inputs[8], seed: 'other' }).units, plans[8].units);
  assert.deepEqual(JSON.parse(JSON.stringify(plans[4])), plans[4]); // plain data, fit for a worker message
});

test('every number is finite', () => {
  const walk = (x, at) => {
    if (typeof x === 'number') assert.ok(Number.isFinite(x), at);
    else assert.notEqual(x, undefined, at);
    if (x && typeof x === 'object') for (const k in x) walk(x[k], `${at}.${k}`);
  };
  plans.forEach((p) => walk(p, p.seed));
});

test('fronts cover each edge exactly and are never too long', () => {
  plans.forEach((p, i) => inputs[i].edges.forEach((e, j) => {
    const fs = p.fronts.filter((f) => f.edge === j);
    let u = 0;
    for (const f of fs) { assert.ok(Math.abs(f.u0 - u) < E); u = f.u1; assert.ok(f.u1 - f.u0 <= MAX_FRONT + E); }
    assert.ok(Math.abs(u - e.len) < E);
  }));
  const styled = planBuilding({ seed: 1, style: 'commercial', height: 14, edges: edgesFromRing([0, 0, 120, 0, 120, 14, 0, 14]) });
  assert.ok(styled.units.length >= 12, 'a 120 m block becomes many houses');
  for (const f of styled.fronts) assert.ok(f.u1 - f.u0 <= 20.01);
});

test('storeys tile the wall; nothing rises above the allowed height', () => {
  each((f, u, p, b, at) => {
    u.storeys.forEach((s, i) => { assert.ok(s.v1 > s.v0, at); if (i) assert.ok(Math.abs(s.v0 - u.storeys[i - 1].v1) < E, at); });
    assert.ok(Math.abs(u.storeys.at(-1).v1 - u.roofline) < E, at);
    assert.ok(u.roofline <= p.height + E && u.roofline >= p.height - u.drop - 0.9 - E, at);
    assert.ok(u.roof.v1 <= p.height + (u.roof.kind === 'eaves' ? 0 : MAX_ABOVE) + E, at);
    if (u.roof.kind !== 'eaves') assert.ok(u.roof.v1 >= p.height - u.drop + 0.2 - E, `${at}: the roof slab would show`);
    for (const x of f.bands) assert.ok(x.v1 <= u.roofline + E && x.v1 > x.v0, `${at} ${x.kind}`);
    for (const x of f.quoins) assert.ok(x.v1 <= u.roofline + E, at);
  });
});

test('openings stay clear of corners, storey lines, the ground, party walls and the roof', () => {
  let count = 0;
  each((f, u, p, b, at) => {
    if (f.role === 'party') assert.equal(f.openings.length + f.balconies.length, 0, at);
    const e = b.edges[f.edge], ground = (x) => (e.g0 ?? 0) + ((e.g1 ?? 0) - (e.g0 ?? 0)) * (x / e.len);
    for (const o of f.openings) {
      count++;
      const s = u.storeys[o.storey], id = `${at} ${o.kind} ${o.shape}`;
      assert.ok(o.u0 >= f.u0 + MIN_EDGE - E && o.u1 <= f.u1 - MIN_EDGE + E, `${id}: corner`);
      assert.ok(o.v0 >= s.v0 - E && o.v1 <= s.v1 - 0.1 + E, `${id}: storey line`);
      assert.ok(o.v0 >= Math.max(ground(o.u0), ground(o.u1)) - E, `${id}: below ground`);
      assert.ok(o.v1 < u.roofline && o.u1 > o.u0 && o.v1 > o.v0 && o.rise >= 0 && o.rise <= o.v1 - o.v0, id);
      for (const x of f.bands) if (x.kind === 'cornice') assert.ok(o.v1 <= x.v0 + E || o.v0 >= x.v1 - E, `${id}: cornice`);
    }
  });
  assert.ok(count > 10000);
});

test('openings, surrounds and shop signs never overlap; plane edges cut nothing', () => {
  each((f, u, p, b, at) => {
    const pad = (o) => (o.surround && o.surround.kind !== 'visor' ? o.surround.w : 0);
    for (let i = 0; i < f.openings.length; i++) for (let j = i + 1; j < f.openings.length; j++) {
      const a = f.openings[i], c = f.openings[j], pa = a.group && a.group === c.group ? 0 : pad(a), pc = a.group && a.group === c.group ? 0 : pad(c);
      if (c.kind === 'vent' && c.group === a.group) { // boxes touch, the round outlines must not
        const r = (a.u1 - a.u0) / 2, q = (c.u1 - c.u0) / 2;
        assert.ok(Math.hypot((a.u0 + a.u1 - c.u0 - c.u1) / 2, a.v1 - r - (c.v0 + c.v1) / 2) > r + q + 0.03, `${at}: vent`);
        continue;
      }
      const hit = a.u0 - pa < c.u1 + pc - E && a.u1 + pa > c.u0 - pc + E && a.v0 < c.v1 + pc - E && a.v1 + pa > c.v0 + E;
      assert.ok(!hit, `${at}: ${a.kind} ${c.kind}`);
    }
    for (const x of f.extras) if (x.kind === 'ac') for (const o of f.openings) assert.ok(x.u1 <= o.u0 + E || x.u0 >= o.u1 - E || x.v1 <= o.v0 + E || x.v0 >= o.v1 - E, `${at}: AC in a window`);
    for (const q of f.planes) for (const y of [q.u0, q.u1]) for (const o of [...f.openings, ...f.balconies, ...f.extras.filter((x) => x.kind === 'ac')]) if ((o.v1 ?? o.v + 1) > q.v0) assert.ok(o.u1 <= y + E || o.u0 >= y - E, `${at}: plane edge`);
  });
});

test('hinged shutters do not lie on a neighbouring window', () => {
  each((f, u, p, b, at) => {
    const box = (o) => { const t = o.shutters, x = t && (t.kind === 'louvre' || t.kind === 'panel') ? t.w * t.open : 0; return [o.u0 - x, o.u1 + x]; };
    for (const a of f.openings) for (const c of f.openings) if (a.id < c.id && a.storey === c.storey && a.group !== (c.group ?? '-') && a.v0 < c.v1 && a.v1 > c.v0) { const [a0, a1] = box(a), [c0, c1] = box(c); assert.ok(a1 <= c0 + E || a0 >= c1 - E, at); }
  });
});

test('balconies hang on their own door, inside the front', () => {
  let n = 0;
  each((f, u, p, b, at) => {
    f.openings.forEach((o, i) => assert.equal(o.id, i));
    for (const x of f.balconies) {
      const d = f.openings[x.door]; n++;
      assert.equal(d.kind, 'door', at);
      assert.ok(x.u0 < d.u0 && x.u1 > d.u1 && Math.abs(x.v - d.v0) < 0.1 && x.u0 > f.u0 && x.u1 < f.u1, at);
    }
    f.balconies.forEach((x, i) => f.balconies.slice(i + 1).forEach((y) => assert.ok(x.storey !== y.storey || x.u1 <= y.u0 + E || x.u0 >= y.u1 - E, at)));
  });
  assert.ok(n > 300);
});

test('a normal building has a front door, shops only where they belong', () => {
  let doors = 0, all = 0;
  plans.forEach((p, i) => {
    const b = inputs[i];
    if (b.kind === 'monument') { assert.equal(p.fronts.reduce((n, f) => n + f.openings.length, 0), 0); return; }
    if (b.retail === false) assert.ok(!p.fronts.some((f) => f.openings.some((o) => o.kind === 'shop')));
    for (const f of p.fronts) if (f.role !== 'street') assert.ok(!f.openings.some((o) => o.kind === 'shop'));
    if (b.height < 3.8 || b.edges[0].len < 5) return;
    all++;
    if (p.fronts.some((f) => f.openings.some((o) => o.kind === 'entrance' || o.kind === 'shop'))) doors++;
  });
  assert.ok(doors / all > 0.97, `${doors} of ${all}`);
});

test('neighbouring houses of one block differ', () => {
  let pairs = 0, heights = 0;
  for (let i = 0; i < 40; i++) {
    const p = planBuilding({ seed: `block${i}`, area: 'jaffa_street', style: 'commercial', height: 13, retail: true, edges: edgesFromRing([0, 0, 90, 0, 90, 14, 0, 14]) });
    for (let k = 1; k < p.units.length; k++) {
      const a = p.units[k - 1], c = p.units[k];
      pairs++;
      assert.notEqual(a.tint, c.tint);
      if (Math.abs(a.roof.v1 - c.roof.v1) > 0.05 || Math.abs(a.roofline - c.roofline) > 0.05) heights++;
    }
  }
  assert.ok(pairs > 150 && heights / pairs > 0.9);
});

test('styles follow the area and the building', () => {
  const share = (b, style) => { let n = 0; for (let i = 0; i < 400; i++) if (chooseStyle({ ...b, seed: `s${i}` }).startsWith(style)) n++; return n / 400; };
  assert.ok(share({ area: 'old_city', height: 8 }, 'oldcity') > 0.7);
  assert.ok(share({ area: 'jaffa_street', height: 13, retail: true }, 'commercial') > 0.6);
  assert.ok(share({ area: 'talbiya', height: 8, tileRoof: true }, 'villa') > 0.6);
  assert.ok(share({ area: 'rehavia', height: 11 }, 'mandate') > 0.5);
  assert.equal(share({ area: 'jaffa_street', height: 60 }, 'commercial'), 0);
  assert.equal(areaAt(31.7785, 35.2315).id, 'old_city');
  assert.equal(areaAt(31.7823, 35.2185).id, 'jaffa_street');
  assert.equal(areaAt(31.7, 35.0).id, 'city');
  for (const a of [...AREAS, DEFAULT_AREA]) assert.ok(Object.values(styleWeights({ height: 30, tags: {} }, a)).some((w) => w > 0), a.id);
});

test('style data is complete', () => {
  assert.equal(Object.keys(STYLES).length, 7);
  for (const [k, v] of Object.entries(VARIANTS)) {
    assert.ok(v.front[0] < v.front[1] && v.front[1] <= MAX_FRONT, k);
    assert.ok(v.bay[0] < v.bay[1] && v.bay[1] < v.bay[2], k);
    for (const c of v.shutters.colors) assert.ok(c in JOINERY, c);
    for (const t of v.stone.tints) assert.ok(t in STONE_TINTS, t);
  }
});

test('fast enough for a worker that plans thousands of buildings', (t) => {
  const t0 = performance.now();
  let n = 0;
  while (performance.now() - t0 < 600) { for (let k = 0; k < 50; k++) planBuilding(inputs[(n + k) % N]); n += 50; }
  const rate = (n / (performance.now() - t0)) * 1000;
  t.diagnostic(`${Math.round(rate)} plans per second`);
  assert.ok(rate > 400, `${Math.round(rate)} plans per second`); // far below normal, so a busy machine passes
});
