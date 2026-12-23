import { balconyFarGeometry, isJaffa, isMarketLane, nearLine } from './Boulevard.js';
// Jerusalem street furniture and trees, placed per map chunk:
//   - black iron street lanterns along streets (both sides, staggered) and pedestrian ways;
//   - stone benches along pedestrian streets and in parks / plazas;
//   - bollards across the ends of pedestrian streets;
//   - Mediterranean trees: cypress and olive, from OSM natural=tree points plus a few in parks
//     and along wide pedestrian streets.
//
// Placement is pure data (runs in the cell worker) and every item gets a collision box.
// Rendering uses one merged, vertex-coloured geometry per prop type, drawn as InstancedMesh.

import * as THREE from 'three';
import { propKit, V } from './FoliageKit.js';
import { treeModels } from './FoliageTrees.js';
import { createFoliageMaterial } from './Foliage.js';
import { pointInRings, distanceToEdges, ringsBounds } from './footprint.js';

const LAMP_SPACING = 28; // m along a street, per side (the other side is staggered)
const BENCH_SPACING = 36;
const MIN_PROP_GAP = 6; // no two props of a kind closer than this (hash grid)

/**
 * @param {object} p
 * @param {Array} p.roads      chunk roads (points or rings)
 * @param {Array} p.parks      chunk parks (rings)
 * @param {Array} p.osmTrees   chunk trees from OSM ({x, z, y, ...})
 * @param {{heightAt:(x:number,z:number)=>number}} p.terrain
 * @param {ReturnType<import('./random.js').createRng>} p.rng
 * @param {import('./CityCollision.js').CityCollisionWorld} p.collision  the chunk's boxes so far (buildings); props are added to it
 */
export function generateStreetProps({ roads, parks, osmTrees = [], terrain, rng, collision }) {
  const cafes = [];
  const lamps = [], benches = [], bollards = [], trees = [];
  const taken = new Map(); // "kind:ix,iz" -> true, keeps props of a kind apart
  // The rail right of way also crosses the ends of side streets.
  const tracks=roads.filter(r=>r.points && isJaffa(r)).map(r=>r.points);
  const onTrack=(x,z,radius)=>tracks.some(p=>nearLine(p,x,z,1.65+radius));
  const streets=roads.filter(r=>r.surface==='asphalt' && r.points);
  const free = (kind, x, z, r) => {
    if(onTrack(x,z,r)) return false;
    const key = `${kind}:${Math.floor(x / MIN_PROP_GAP)},${Math.floor(z / MIN_PROP_GAP)}`;
    if (taken.has(key)) return false;
    const y = terrain.heightAt(x, z);
    if (collision.queryAABB(x - r, y + 0.2, z - r, x + r, y + 2.5, z + r).length) return false; // wall, tree, other prop
    taken.set(key, true);
    return true;
  };
  const addBox = (x, z, hx, hz, h, kind) => {
    const y = terrain.heightAt(x, z);
    collision.add({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, minY: y, maxY: y + h, kind, ref: null });
    return y;
  };

  // Walks a polyline, calling fn(x, z, ux, uz) every `spacing` meters starting at `start`.
  const along = (pts, spacing, start, fn) => {
    let next = start;
    let walked = 0;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const ax = pts[i], az = pts[i + 1], dx = pts[i + 2] - ax, dz = pts[i + 3] - az;
      const len = Math.hypot(dx, dz);
      if (len < 1e-6) continue;
      while (next <= walked + len) {
        const t = (next - walked) / len;
        fn(ax + dx * t, az + dz * t, dx / len, dz / len);
        next += spacing;
      }
      walked += len;
    }
  };

  for (const r of roads) {
    if (!r.points) continue;
    // The dedicated market layer supplies the stalls and roof pendants.
    if (isMarketLane(r)) continue;
    const hw = r.width / 2;
    if(isJaffa(r) && r.highway==='pedestrian'){
      along(r.points,19,6,(x,z,ux,uz)=>{
        for(const side of [-1,1]){
          const px=x-uz*6.35*side,pz=z+ux*6.35*side;
          if (streets.some(r=>nearLine(r.points,px,pz,r.width*.5+1.5))) continue;
          if(!free('cafe',px,pz,1.4)) continue;
          const y=addBox(px,pz,1,1,.88,'prop');
          cafes.push({x:px,y,z:pz,ry:Math.atan2(-uz,ux),s:1});
          break;
        }
      });
    }
    const vehicular = r.surface === 'asphalt' && r.highway !== 'service' && r.highway !== 'track' && r.width >= 6;
    const pedestrian = r.highway === 'pedestrian' || r.highway === 'living_street';
    if (vehicular || (pedestrian && r.width >= 4)) {
      // Lanterns: just outside the curb (vehicular) or inside the edge (pedestrian), staggered.
      const off = vehicular ? hw + 0.55 : Math.max(0.8, hw - 0.7);
      for (const side of [1, -1]) {
        along(r.points, LAMP_SPACING, side > 0 ? rng.range(2, 8) : LAMP_SPACING / 2 + rng.range(2, 8), (x, z, ux, uz) => {
          const px = x - uz * off * side, pz = z + ux * off * side;
          if (!free('lamp', px, pz, 0.35)) return;
          const y = addBox(px, pz, 0.15, 0.15, 4.2, 'prop');
          lamps.push({ x: px, y, z: pz, ry: Math.atan2(-uz * side, ux * side) + Math.PI / 2, s: rng.range(0.95, 1.05) });
        });
      }
    }
    if (pedestrian && r.width >= 5) {
      // Benches facing the street, and a few olive trees.
      const off = Math.max(1, hw - 1.4);
      along(r.points, BENCH_SPACING, rng.range(5, 15), (x, z, ux, uz) => {
        const side = rng.chance(0.5) ? 1 : -1;
        const px = x - uz * off * side, pz = z + ux * off * side;
        if (!free('bench', px, pz, 1.1)) return;
        const ry = Math.atan2(ux, uz) + (side > 0 ? 0 : Math.PI); // seat faces the street centre
        const y = addBox(px, pz, 0.9, 0.9, 0.5, 'prop');
        benches.push({ x: px, y, z: pz, ry, s: 1 });
      });
      along(r.points, 22, rng.range(8, 18), (x, z, ux, uz) => {
        if (!rng.chance(0.55)) return;
        const side = rng.chance(0.5) ? 1 : -1, off2 = Math.max(1.2, hw - 1);
        const px = x - uz * off2 * side, pz = z + ux * off2 * side;
        if (!free('tree', px, pz, 1.2)) return;
        const y = addBox(px, pz, 0.25, 0.25, 3, 'tree');
        trees.push({ x: px, y, z: pz, species: 'olive', s: rng.range(0.8, 1.15), ry: rng.range(0, Math.PI * 2) });
      });
      if(isJaffa(r)) continue;
      // Bollards across both ends of the street.
      const p = r.points, n = p.length;
      for (const [k, j] of [[0, 2], [n - 2, n - 4]]) {
        const ux0 = p[j] - p[k], uz0 = p[j + 1] - p[k + 1], l = Math.hypot(ux0, uz0) || 1;
        const ux = ux0 / l, uz = uz0 / l;
        const cx = p[k] + ux * 1.5, cz = p[k + 1] + uz * 1.5;
        const count = Math.max(2, Math.floor((r.width - 1) / 1.6));
        for (let b = 0; b < count; b++) {
          const o = (b - (count - 1) / 2) * 1.6;
          const bx = cx - uz * o, bz = cz + ux * o;
          if(onTrack(bx,bz,.2)) continue;
          const y = terrain.heightAt(bx, bz);
          if (collision.queryAABB(bx - 0.2, y + 0.2, bz - 0.2, bx + 0.2, y + 1, bz + 0.2).length) continue;
          addBox(bx, bz, 0.13, 0.13, 0.9, 'prop');
          bollards.push({ x: bx, y, z: bz, ry: 0, s: 1 });
        }
      }
    }
  }

  // Parks: cypress rows along the edges feel very Jerusalem; olives inside; a couple of benches.
  for (const pk of parks) {
    const b = ringsBounds(pk.rings);
    const area = (b.maxX - b.minX) * (b.maxZ - b.minZ);
    const n = Math.min(40, Math.floor(area / 180));
    for (let k = 0; k < n; k++) {
      const x = rng.range(b.minX, b.maxX), z = rng.range(b.minZ, b.maxZ);
      if (!pointInRings(pk.rings, x, z)) continue;
      const edge = distanceToEdges(pk.rings, x, z);
      if (edge < 1.5) continue;
      if (k % 9 === 0 && free('bench', x, z, 1.1)) {
        const y = addBox(x, z, 0.9, 0.9, 0.5, 'prop');
        benches.push({ x, y, z, ry: rng.range(0, Math.PI * 2), s: 1 });
        continue;
      }
      if (!free('tree', x, z, 1.5)) continue;
      const species = edge < 5 && rng.chance(0.7) ? 'cypress' : 'olive';
      const y = addBox(x, z, 0.25, 0.25, 3, 'tree');
      trees.push({ x, y, z, species, s: rng.range(0.8, 1.2), ry: rng.range(0, Math.PI * 2) });
    }
  }

  // OSM street trees: olive or cypress (their collision boxes already exist).
  for (const t of osmTrees) {
    trees.push({ x: t.x, y: t.y, z: t.z, species: rng.chance(0.35) ? 'cypress' : 'olive', s: t.crownRadius / 2.5, ry: rng.range(0, Math.PI * 2) });
  }

  // Kinds of tree beyond the two species: Aleppo pines in the parks, broad shade trees along the
  // streets. Chosen from the position, so the random stream (and every other prop) is unchanged.
  // A renderer that ignores `variety` still gets a tree of `species`.
  const firstOsm = trees.length - osmTrees.length;
  trees.forEach((t, i) => {
    if (t.species !== 'olive') return;
    const k = hash1(t.x * 0.37 + t.z * 0.73), street = i >= firstOsm;
    if (street ? k < 0.45 : k < 0.14) t.variety = 'canopy';
    else if (k > (street ? 0.8 : 0.6)) t.variety = 'pine';
    // Full-grown pines and shade trees are twice an olive's size: keep crowns off the walls.
    if (t.variety) t.s *= t.variety === 'pine' ? 0.85 : 0.72;
  });

  return { lamps, benches, bollards, trees, cafes };
}

// -----------------------------------------------------------------------------------------------
// Geometry and materials
// -----------------------------------------------------------------------------------------------

/**
 * Shared geometries, origin at ground level, facing +Z:
 *   lamp     cast-iron Jerusalem lantern: turned base and shaft, ladder bar, four-sided glazed
 *            lantern with an ogee cap (glass glows at night), ~4.4 m
 *   lampFar  the lantern's outline in a few faces, for distant cells
 *   bench    Jerusalem-stone bench, 1.8 m
 *   bollard  turned iron post on a stone collar
 *   wallLantern, windowBox  wall fittings of the old streets (see their own origins)
 *   cypress, olive, pine                          trees (FoliageTrees.js)
 *   cypressFar, oliveFar, pineFar, canopyFar      the same outlines for distant cells
 */
export function createStreetPropGeometries() {
  return {
    lamp: lampGeometry(),
    lampFar: lampFarGeometry(),
    balconyFar: balconyFarGeometry(),
    bench: benchGeometry(),
    bollard: bollardGeometry(),
    wallLantern: wallLanternGeometry(),
    windowBox: windowBoxGeometry(),
    ...Object.fromEntries(Object.entries(treeModels).map(([name, build]) => [name, build()])),
    pool: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  };
}

const hash1 = (x) => {
  const s = Math.sin(x * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

const IRON = 0x373d3b, GLASS = 0xffe2a8, STONE = 0xd2c3a6, STONE_DARK = 0xbcab8c;

function lampGeometry() {
  const k = propKit(), Q = Math.PI / 4;
  k.use('iron');
  k.lathe(0, 0, 0, [[0.2, 0], [0.19, 0.1], [0.15, 0.42], [0.056, 0.68]], 6, IRON, { faceted: true });
  k.lathe(0, 0, 0, [[0.054, 0.66], [0.04, 3.18], [0.07, 3.25], [0.036, 3.33], [0.075, 3.6]], 5, IRON, { faceted: false });
  // Ladder bar, and two scrolls that carry the lantern.
  k.box(0, 3.42, 0, 0.5, 0.024, 0.024, IRON);
  for (const s of [-1, 1]) k.beam(V(0, 3.3, 0.03 * s), V(0, 3.62, 0.14 * s), 0.012, IRON, 3);
  // Lantern: tray, four leaning corner bars, glass, eaves and ogee cap.
  k.lathe(0, 3.6, 0, [[0.07, 0], [0.17, 0.04]], 4, IRON, { turn: Q });
  for (let i = 0; i < 4; i++) {
    const a = Q + i * 2 * Q, s = Math.sin(a), c = Math.cos(a);
    k.beam(V(s * 0.155, 3.64, c * 0.155), V(s * 0.235, 4.07, c * 0.235), 0.012, IRON, 3);
  }
  k.lathe(0, 4.05, 0, [[0.285, 0], [0.285, 0.03], [0.12, 0.19], [0.085, 0.25], [0.022, 0.31], [0, 0.42]], 4, IRON, { turn: Q });
  k.use('glaze', 1);
  k.lathe(0, 3.6, 0, [[0.135, 0.045], [0.222, 0.46]], 4, GLASS, { turn: Q });
  return k.bake();
}

/** Street lantern for a distance (over ~120 m): the same silhouette and glow in a few boxes. */
function lampFarGeometry() {
  const k = propKit(), Q = Math.PI / 4;
  k.use('iron');
  k.lathe(0, 0, 0, [[0.19, 0], [0.14, 0.5], [0.05, 0.68], [0.042, 3.6]], 3, IRON);
  k.lathe(0, 4.05, 0, [[0.285, 0], [0.1, 0.22], [0, 0.42]], 4, IRON, { turn: Q });
  k.use('glaze', 1);
  k.lathe(0, 3.6, 0, [[0.15, 0], [0.225, 0.46]], 4, GLASS, { turn: Q });
  return k.bake();
}

/** Wall lantern of the old streets. Origin: bottom centre of its glass; the wall is at z = -0.54. */
function wallLanternGeometry() {
  const k = propKit(), Q = Math.PI / 4;
  k.use('iron');
  k.box(0, 0.32, -0.515, 0.1, 0.46, 0.05, IRON);
  k.tube([V(0, 0.2, -0.5), V(0, 0.42, -0.36), V(0, 0.55, -0.16), V(0, 0.54, 0)], 0.018, 4, IRON);
  k.beam(V(0, 0.5, -0.5), V(0, 0.54, -0.1), 0.012, IRON, 3);
  k.lathe(0, 0, 0, [[0.02, -0.12], [0.05, -0.07], [0.13, -0.02], [0.13, 0.01]], 4, IRON, { turn: Q });
  for (let i = 0; i < 4; i++) {
    const a = Q + i * 2 * Q, s = Math.sin(a), c = Math.cos(a);
    k.beam(V(s * 0.12, 0, c * 0.12), V(s * 0.18, 0.33, c * 0.18), 0.011, IRON, 3);
  }
  k.lathe(0, 0, 0, [[0.18, 0.32], [0.225, 0.33], [0.225, 0.35], [0.08, 0.46], [0.02, 0.56]], 4, IRON, { turn: Q });
  k.use('glaze', 1);
  k.lathe(0, 0, 0, [[0.105, 0.01], [0.168, 0.33]], 4, GLASS, { turn: Q });
  return k.bake();
}

/** Terracotta trough of geraniums under a window. Origin: bottom centre of the trough; the wall is at z = -0.16. */
function windowBoxGeometry() {
  const k = propKit();
  k.use('clay');
  k.box(0, 0.09, 0, 0.84, 0.2, 0.26, 0xa4725a);
  k.slab(0, 0.205, 0, 0.92, 0.05, 0.32, 0xb08168, { bevel: 0.015, top: true });
  k.use('iron');
  for (const s of [-1, 1]) k.tube([V(0.3 * s, -0.16, -0.16), V(0.3 * s, -0.02, 0.1), V(0.3 * s, 0.06, 0.15)], 0.012, 3, IRON);
  for (let i = 0; i < 4; i++) k.tuft(-0.33 + i * 0.22, 0.19, 0, 0.46, 0.42 + 0.06 * Math.sin(i * 3), 3, ['geranium'], { seed: i + 3, lean: 0.35, flex: 0.2 });
  for (const s of [-1, 1]) k.card(V(0.2 * s, 0.3, 0.13), V(0.08 * s, -1, 0.1), V(1, 0, 0), 0.44, 0.36, 'hedge', { normal: V(0, 0.35, 0.93), flex: 0.2 });
  return k.bake();
}

function benchGeometry() {
  const k = propKit();
  k.use('stone');
  k.slab(0, 0.445, 0, 1.8, 0.11, 0.54, STONE, { bevel: 0.03 });
  for (const s of [-1, 1]) {
    k.box(s * 0.62, 0.365, 0, 0.34, 0.05, 0.46, STONE);
    k.box(s * 0.62, 0.2, 0, 0.27, 0.3, 0.4, STONE_DARK, { bottom: false });
    k.slab(s * 0.62, 0.035, 0, 0.36, 0.1, 0.48, STONE_DARK, { bevel: 0.025, top: true });
  }
  return k.bake();
}

function bollardGeometry() {
  const k = propKit();
  k.use('stone');
  k.lathe(0, 0, 0, [[0.155, -0.03], [0.155, 0.05], [0.1, 0.075]], 8, STONE);
  k.use('iron');
  k.lathe(0, 0, 0, [[0.105, 0.07], [0.072, 0.17], [0.066, 0.7], [0.088, 0.75], [0.05, 0.8], [0.086, 0.88], [0, 0.975]], 8, IRON);
  return k.bake();
}

/**
 * Material of all props and plants. `material.userData.depthMaterial` is its shadow twin (same
 * leaf cut-outs and wind): set it as `mesh.customDepthMaterial`. Without it shadows still have
 * leaf shapes, they just don't sway.
 */
export const createStreetPropMaterial = createFoliageMaterial;

/**
 * Soft light pools on the ground (street lamps, headlights): additive quads with a radial
 * falloff, visible at night only. Instance color = light color, instance scale = size.
 */
export function createLightPoolMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: { uNight: uniforms.uNight },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -30,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vTint;
      void main() {
        vUv = uv;
        vTint = instanceColor;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      varying vec2 vUv;
      varying vec3 vTint;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float a = pow(max(0.0, 1.0 - d), 2.2) * uNight;
        if (a < 0.003) discard;
        gl_FragColor = vec4(vTint * a * 0.55, 1.0);
      }`,
  });
}
