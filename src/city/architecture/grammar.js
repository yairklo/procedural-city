// Facade grammar: turns a building footprint into a plan of its walls. Pure data in, pure data
// out: no three.js, no global state, the same input always gives the same plan. Style numbers are
// in styles.js; what is sourced and what is invented is in phase-2/ARCHITECTURE.md.
//
//   const edges = edgesFromRing(building.rings[0]);          // optionally set street / party / g0 / g1
//   const plan  = planBuilding({ seed: building.id, edges, height: building.height - building.groundY,
//                                kind: 'building', tags, area: areaAt(lat, lon)?.id, retail, tileRoof });
//
// COORDINATES. Each wall ("edge") has its own 2D system, in metres:
//   u  along the edge from its first point (0) to its second (len),
//   v  up from the building's datum: the lowest ground point under it (building.groundY),
//   +  outward along the edge normal (projections, depths of balconies).
// With the game's rings (outline has positive area in x/z, normal = (dz, -dx)), somebody standing in
// the street sees u run from RIGHT to LEFT. Mirror anything with a reading direction.
//
// INPUT  planBuilding(b)
//   seed       string | number. Use the OSM id, so a building looks the same in every session.
//   edges      [{ len, nx, nz, street = true, party = false, g0 = 0, g1 = 0 }] in ring order, closed.
//              street  faces a street (shops, entrance, best stone); false = side or back wall
//              party   touches a neighbour: stays blank
//              g0, g1  ground level at the two ends, metres above the datum
//   height     roof surface above the datum (= collision height, WITHOUT parapet)
//   kind       'building' (default) | 'religious' | 'monument' | 'canopy' (the last two: no openings)
//   tags       OSM tags (building, amenity, shop, tourism, building:levels, roof:shape, name ...)
//   area       id from AREAS, or give lat + lon; missing = the general city mix
//   retail     true: shops on the street fronts · false: never · undefined: decided by style and tags
//   footprint  ground area in m2, optional: keeps very large buildings from becoming villas
//   tileRoof   true when the building gets a pitched roof (no parapet; eaves at `height`)
//   style      force 'commercial' or 'commercial/arcade' instead of choosing
//   maxDrop    metres (default 0) a unit's roof may lie below `height`, for builders that can cut the roof
//
// OUTPUT { seed, style, area, height, units: [Unit], fronts: [Front] }
//   Unit   one "house" as seen from the street. A long block is cut into several, and a unit continues
//          round corners so storey lines and cornices meet there.
//     { id, style, variant, key: 'style/variant', tint, stone, joinery, roofline, level, drop,
//       storeys: [{ i, kind, v0, v1, floor }] , roof: {kind, v0, v1, thick, coping, stone} , address }
//       storeys  kind: 'shop' | 'ground' | 'floor' | 'top' | 'added' (built later: own stone, see .stone).
//                v0..v1 tile the wall without gaps; floor = finished floor (>= v0 only at the ground storey)
//       roofline eave line, height - 0.9 <= roofline <= height; the main cornice hangs below it
//       roof     parapet from roofline (v0) to v1, height + 0.2 <= v1 <= height + 0.8. kind 'parapet' |
//                'claypipe' | 'balustrade' | 'eaves' (tile roof: v1 = v0 = height); stone set over added storeys
//   Front  the part of a unit on one edge: { id, unit, edge, u0, u1, role: 'street'|'side'|'party',
//          corner0, corner1 (true = real convex corner of the building, else a cut or a straight joint),
//          g0, g1 (ground at u0, u1), dressing, openings, groups, balconies, planes, bands, quoins, pilasters, extras, wear }
//     openings  [{ id, kind, shape, u0, u1, v0, v1, rise, storey, col, reveal, surround, sill, shutters, grille,
//                glazing, group, order }]
//                kind   'window' | 'door' (onto a balcony) | 'entrance' | 'shop' | 'vent'
//                shape  'flat' | 'segmental' | 'round' | 'pointed' | 'circle'; the arch occupies the top `rise`
//                       metres of v0..v1 (rise = 0 for flat)
//                surround { kind, w, proj, key, voussoirs } | null, outside the opening on all sides but the bottom
//                       kind: smooth | toothed | rustic | hood (over the arch only) | voussoir (head only) | precast | visor
//                sill   { h, proj, over } | null, directly below v0
//                shutters { kind: louvre | panel | roller | slider, color, open: 0..1, w } | null. Hinged leaves
//                       (louvre, panel) are `w` wide and lie on the wall beside the opening when open = 1
//                order  { steps, rise } at entrances above the ground; { sign: {v0, v1} | null, awning: colour | null,
//                       shut: true when the metal shutter is down } at shops
//     groups    twin and triple windows: { id, kind, u0, u1, v0, v1, relief: {spring, rise, w, proj} | null }
//                The lights are ordinary openings with that group id. The round vent of a twin sits in the
//                notch between the two arches: outlines stay apart, bounding boxes overlap.
//     balconies { u0, u1, v (top of slab), depth, slab, shape: 'rect'|'curved', rail: {kind, h}, brackets: {kind,
//                at: [u...], w, h} | null, enclosed: null|'glazed'|'shutters'|'boards', storey, door (opening id) }
//     bands     { kind: 'plinth'|'string'|'cornice', v0, v1, proj, dentils } across u0..u1. A plinth stops at
//                openings that reach into it; on sloping ground its lower edge is the ground.
//     quoins    { end: 0|1, long, short, course, proj, v0, v1 }   pilasters { u0, u1, v0, v1, proj }
//     planes    { u0, u1, v0, v1, proj }: part of the wall standing `proj` forward (modern fronts, oriels). Openings
//                and extras inside it move with it, bands step out round it; its edges never cut an opening, balcony or AC unit
//     extras    { kind: 'ac'|'pipe'|'canopy'|'vent'|'cables', u0, u1, v0, v1, proj }
//     wear      { soil, streaks, repair, seed } 0..1, for the stone shader
//
// GUARANTEES (test/architecture.test.js): openings lie inside their storey and front, never overlap each
// other's surrounds, keep MIN_EDGE from corners, cuts and party walls, stay above the ground and below the
// cornice. Nothing rises above height + 0.8 (eaves: height). No front is longer than MAX_FRONT.
import { createRng } from '../random.js';
import { AREAS, AWNINGS, DEFAULT_AREA, JOINERY, STONE_TINTS, STYLES, VARIANTS, variantsOf } from './styles.js';

export const MAX_FRONT = 34;
export const MIN_EDGE = 0.35;
export const MAX_ABOVE = 0.8;
const EPS = 1e-6;

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const pickW = (rng, list, w) => {
  let sum = 0;
  for (const x of list) sum += w(x);
  if (!(sum > 0)) return list[0];
  let r = rng.next() * sum;
  for (const x of list) if ((r -= w(x)) < 0) return x;
  return list[list.length - 1];
};
const kindOf = (rng, list) => pickW(rng, list, (k) => k.p);
const inRange = (rng, r) => (Array.isArray(r) ? rng.range(r[0], r[1]) : r);

// Where and what ------------------------------------------------------------------------------

/** The neighbourhood of a point: { id, name, weights, prefer?, force? }. Never null. */
export function areaAt(lat, lon) {
  for (const a of AREAS) {
    if (a.box) { if (lat >= a.box[0] && lat < a.box[2] && lon >= a.box[1] && lon < a.box[3]) return a; continue; }
    let inside = false;
    const r = a.ring;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      if (r[i] > lat !== r[j] > lat && lon < ((r[j + 1] - r[i + 1]) * (lat - r[i])) / (r[j] - r[i]) + r[i + 1]) inside = !inside;
    }
    if (inside) return a;
  }
  return DEFAULT_AREA;
}
const areaById = new Map([...AREAS, DEFAULT_AREA].map((a) => [a.id, a]));
const areaOf = (b) => (b.area && areaById.get(b.area)) || (b.lat != null ? areaAt(b.lat, b.lon) : DEFAULT_AREA);

/** Edges for planBuilding from a flat ring [x, z, ...]; tiny edges are kept (they stay blank). */
export function edgesFromRing(r, extra) {
  const out = [];
  for (let i = 0; i < r.length; i += 2) {
    const j = (i + 2) % r.length, dx = r[j] - r[i], dz = r[j + 1] - r[i + 1], len = Math.hypot(dx, dz);
    if (len < 1e-3) continue;
    out.push({ len, nx: dz / len, nz: -dx / len, ...extra?.(i / 2) });
  }
  return out;
}

const levelsOf = (b) => { const n = parseFloat(b.tags?.['building:levels']); return n > 0 ? Math.round(n) : 0; };
const OFFICE = new Set(['office', 'commercial', 'government', 'public', 'university', 'college', 'hospital', 'retail', 'hotel', 'civic', 'train_station']);

/** Style weights for a building: the area's mix, corrected by height, size and tags. */
export function styleWeights(b, area = areaOf(b)) {
  const t = b.tags ?? {}, floors = levelsOf(b) || Math.max(1, Math.round(b.height / 3.4));
  const w = {};
  for (const id in STYLES) w[id] = area.weights[id] ?? 0;
  const mul = (id, k) => { w[id] *= k; };
  if (floors >= 5) { mul('ottoman', 0.1); mul('villa', 0); mul('oldcity', 0.1); mul('commercial', 0.6); }
  if (floors >= 7) { mul('ottoman', 0); mul('mandate', 0.1); mul('commercial', 0.05); mul('oldcity', 0); w.modern += 2; }
  if (floors >= 10) { mul('blocks', 0.2); mul('mandate', 0); mul('commercial', 0); }
  if (floors <= 2) { mul('modern', 0.3); mul('blocks', 0.3); }
  if (floors <= 1) { mul('commercial', 0.4); }
  if ((b.footprint ?? 0) > 900) { mul('villa', 0.05); mul('ottoman', 0.5); }
  if (b.tileRoof) { mul('villa', 3); mul('ottoman', 2); mul('modern', 0.02); mul('blocks', 0.15); mul('commercial', 0.7); }
  if (b.retail) w.commercial = Math.max(w.commercial, 1) * 3;
  if (b.retail === false) mul('commercial', 0.1);
  if (t.building === 'apartments') { mul('blocks', 1.6); mul('modern', 1.6); mul('villa', 0.3); }
  if (t.building === 'house' || t.building === 'detached') { mul('villa', 2.5); mul('blocks', 0.2); mul('commercial', 0.1); }
  if (OFFICE.has(t.building) || t.tourism === 'hotel') { mul('modern', 2.2); mul('villa', 0.3); mul('blocks', 0.1); }
  return w;
}

function pickVariant(b, style, rng, area, avoid) {
  const names = variantsOf(style), t = b.tags ?? {};
  if (b.kind === 'religious') return style === 'oldcity' ? 'mamluk' : 'hall';
  if (area.force?.[style]) return area.force[style];
  if (style === 'modern' && (OFFICE.has(t.building) || t.tourism === 'hotel')) return 'office';
  if (style === 'oldcity' && b.retail) return 'suq';
  return pickW(rng, names, (n) => {
    const v = VARIANTS[`${style}/${n}`];
    if (v.retail && style === 'oldcity' && b.retail === false) return 0;
    return v.weight * (area.prefer?.[style] === n ? 4 : 1) * (n === avoid ? 0.35 : 1) + 1e-9 * (n === 'hall' ? 0 : 1);
  });
}

/** Chooses 'style/variant' for a building. Same rules as planBuilding. */
export function chooseStyle(b, rng = createRng(`${b.seed}/style`), avoid = null) {
  const area = areaOf(b);
  if (b.style) return b.style.includes('/') ? b.style : `${b.style}/${pickVariant(b, b.style, rng, area, avoid)}`;
  if (b.kind === 'religious') return area.id === 'old_city' && rng.chance(0.4) ? 'oldcity/mamluk' : 'ottoman/hall';
  const w = styleWeights(b, area), style = pickW(rng, Object.keys(w), (k) => w[k]);
  return `${style}/${pickVariant(b, style, rng, area, avoid)}`;
}

// The building --------------------------------------------------------------------------------

export function planBuilding(b) {
  const rng = createRng(b.seed), area = areaOf(b), tags = b.tags ?? {};
  const solid = b.kind === 'monument' || b.kind === 'canopy';
  const mainKey = chooseStyle(b, rng), main = VARIANTS[mainKey];
  // One known institution, hotel or tower is one design; an anonymous long block is many houses.
  const single = !!b.style || solid || b.kind === 'religious' || !!(tags.name || tags['name:en'] || tags.tourism || (tags.amenity && tags.amenity !== 'cafe')) || b.height > 24 || main.style === 'modern' || main.style === 'blocks';
  const pieces = cutEdges(b.edges, main, rng);
  const units = [], fronts = [];
  let prev = null;
  for (let i = 0; i < pieces.units; i++) {
    const r = createRng(`${b.seed}/u${i}`);
    let key = mainKey;
    if (i > 0 && !solid && !(single && !b.style)) {
      if (b.style) { if (!b.style.includes('/')) key = chooseStyle(b, r, prev.variant); }
      else key = r.chance(0.35) ? chooseStyle(b, r, prev.variant) : `${main.style}/${pickVariant(b, main.style, r, area, prev.variant)}`;
      const P = VARIANTS[key];
      if (P.front[1] > main.front[1] * 1.7 || b.kind === 'religious') key = mainKey; // keep the scale of the street
    }
    const mine = pieces.list.filter((p) => p.unit === i);
    const unit = planUnit(b, i, key, mine, r, prev, i > 0 && i === pieces.units - 1 ? units[0] : null, solid);
    units.push(unit);
    for (const p of mine) fronts.push(planFront(b, unit, p, createRng(`${b.seed}/f${p.edge}.${p.k}`), solid, mine));
    ensureEntrance(b, unit, fronts, mine.length, solid);
    prev = unit;
  }
  fronts.sort((p, q) => p.edge - q.edge || p.u0 - q.u0);
  fronts.forEach((f, i) => { f.id = i; delete f.P; delete f.cols; delete f.taken; });
  for (const u of units) { delete u.P; delete u.shops; }
  return { seed: b.seed, style: mainKey, area: area.id, height: b.height, units, fronts };
}

/**
 * Cuts long edges into fronts and gathers fronts into units. Cuts lie inside edges, so a unit runs
 * from one cut to the next, round any corners between them.
 */
function cutEdges(edges, P, rng) {
  const list = [], n = edges.length, max = Math.min(P.front[1], MAX_FRONT);
  let cuts = 0;
  for (let e = 0; e < n; e++) {
    const L = edges[e].len;
    let k = 1;
    if (L > max) k = Math.max(Math.ceil(L / max), Math.round(L / rng.range(lerp(P.front[0], P.front[1], 0.25), P.front[1])));
    const w = Array.from({ length: k }, () => (k > 1 ? rng.range(0.78, 1.22) : 1));
    let sum = w.reduce((a, x) => a + x, 0);
    if (Math.max(...w) / sum * L > max) { w.fill(1); sum = k; }
    let u = 0;
    for (let i = 0; i < k; i++) {
      const u1 = i === k - 1 ? L : u + (w[i] / sum) * L;
      list.push({ edge: e, k: i, u0: u, u1, cut0: i > 0, cut1: i < k - 1, unit: 0 });
      u = u1;
      if (i) cuts++;
    }
  }
  if (!cuts) return { list, units: 1 };
  const first = list.findIndex((p) => p.cut0);
  let unit = -1;
  for (let i = 0; i < list.length; i++) {
    const p = list[(first + i) % list.length];
    if (p.cut0) unit++;
    p.unit = unit;
  }
  return { list, units: unit + 1 };
}

const groundAt = (e, u) => lerp(e.g0 ?? 0, e.g1 ?? 0, e.len > 0 ? u / e.len : 0);

function planUnit(b, id, key, pieces, rng, prev, first, solid) {
  const P = VARIANTS[key], tags = b.tags ?? {};
  let gMin = Infinity, gMax = -Infinity;
  for (const p of pieces) for (const u of [p.u0, p.u1]) { const g = groundAt(b.edges[p.edge], u); gMin = Math.min(gMin, g); gMax = Math.max(gMax, g); }
  // Neighbours differ in stone, joinery and heights.
  const not = (list, ...bad) => { const l = list.filter((x) => !bad.includes(x)); return rng.pick(l.length ? l : list); };
  const tint = not(P.stone.tints, prev?.tint, first?.tint);
  const joinery = not(P.shutters.colors, prev?.joinery);
  const dressing = kindOf(rng, P.stone.dressing).kind;
  const tile = !!b.tileRoof, drop = !tile && b.maxDrop > 0.3 && rng.chance(0.5) ? rng.range(0.3, b.maxDrop) : 0;
  const roofY = b.height - drop;
  let roofline = tile || b.height < 4 ? roofY : roofY - rng.next() ** 1.5 * 0.9;
  if (prev && !tile && b.height >= 4 && Math.abs(prev.roofline - roofline) < 0.18) roofline = clamp(prev.roofline > roofY - 0.45 ? roofline - 0.35 : roofline + 0.35, roofY - 0.9, roofY);

  const B = P.bands, cornice = !solid && rng.chance(B.cornice.p) ? { h: inRange(rng, B.cornice.h), proj: inRange(rng, B.cornice.proj), dentils: rng.chance(B.cornice.dentils) } : null;
  const string = !solid && rng.chance(B.string.p) ? { h: B.string.h, proj: B.string.proj, at: B.string.at } : null;
  const plinth = rng.chance(B.plinth.p) ? { h: inRange(rng, B.plinth.h), proj: B.plinth.proj } : null;

  // Shops?
  const retail = b.retail ?? (P.retail ? true : !!tags.shop || (['commercial', 'mandate', 'ottoman', 'modern'].includes(P.style) && rng.chance(0.12)));
  const shops = !solid && b.kind !== 'religious' && retail && pieces.some((p) => b.edges[p.edge].street !== false && !b.edges[p.edge].party && p.u1 - p.u0 > 3) && roofline - gMax > 3;

  // Storeys: start at the highest ground of the unit; on steep streets lower storeys show downhill.
  const U = inRange(rng, P.storey.u), G = inRange(rng, shops ? P.storey.s : P.storey.g);
  const below = gMax - gMin > 2.2 ? Math.max(1, Math.floor((gMax - gMin) / U)) : 0;
  const level = gMax, above = roofline - level, extraTop = cornice ? cornice.h * 0.5 : 0;
  let n = Math.max(1, Math.round((above - extraTop - G) / U) + 1);
  const levels = levelsOf(b);
  if (levels && levels !== n) { const h = (above - extraTop) / (levels + G / U - 1); if (h > 2.65 && h < 5.4) n = levels; }
  while (n > 1 && (above - extraTop) / (n - 1 + G / U) < 2.55) n--;
  const scale = (above - extraTop) / (G + (n - 1) * U);
  // The ground storey takes at most a fifth of the correction, the rest goes to the flats above.
  let g = n === 1 ? above : clamp(G * scale, G * 0.86, G * 1.14);
  const uH = n === 1 ? 0 : (above - g) / (n - 1);
  if (n > 1 && uH < 2.5) g = above - (n - 1) * 2.5;
  const storeys = [];
  for (let i = below; i > 0; i--) storeys.push({ kind: 'ground', v0: level - i * U, v1: level - (i - 1) * U, floor: level - i * U });
  let v = level;
  for (let i = 0; i < n; i++) {
    const v1 = i === n - 1 ? roofline : v + (i ? (above - g) / (n - 1) : g);
    storeys.push({ kind: i === 0 ? (shops ? 'shop' : 'ground') : i === n - 1 ? 'top' : 'floor', v0: v, v1, floor: v });
    v = v1;
  }
  if (storeys[0].v0 > gMin) storeys[0].v0 = gMin; // the wall below the floor line, down to the lowest ground
  // Storeys added later (the old cornice stays where the old roof was).
  const added = !solid && !tile && n >= 3 && b.kind !== 'religious' && rng.chance(P.later.added) ? (n >= 4 && rng.chance(0.5) ? 2 : 1) : 0;
  const extra = added ? { dressing: rng.pick(['musamsam', 'mutabeh', 'tubzeh'].filter((d) => d !== dressing)), course: 0.25, tint: STONE_TINTS[not(['pale', 'cream', 'grey', 'white'], tint)] } : null;
  for (let i = storeys.length - added; i < storeys.length; i++) { storeys[i].kind = 'added'; storeys[i].stone = extra; }
  storeys.forEach((s, i) => { s.i = i; });

  const pk = kindOf(rng, P.parapet.kinds).kind, ph = inRange(rng, P.parapet.h);
  const roof = tile
    ? { kind: 'eaves', v0: roofline, v1: roofline, thick: 0, coping: null, stone: null }
    : { kind: pk, v0: roofline, v1: clamp(roofline + ph, roofY + 0.2, roofY + MAX_ABOVE), thick: pk === 'claypipe' ? 0.16 : 0.24, coping: { ...P.parapet.coping }, stone: null };
  if (added) roof.stone = extra;
  const surround = { ...kindOf(rng, P.surround) };
  return {
    id, key, style: P.style, variant: P.variant, tint: STONE_TINTS[tint] === undefined ? tint : tint, color: STONE_TINTS[tint], joinery, joineryColor: JOINERY[joinery],
    stone: { dressing, side: P.stone.side, trim: P.stone.trim, course: inRange(rng, P.stone.course), joint: P.stone.joint, pointing: P.stone.pointing, banded: !!P.stone.banded /* light and dark courses on the lowest street storey */ },
    level, drop, roofline, storeys, roof, address: null,
    P, shops, cornice, string, plinth,
    // One choice per house, so its windows agree with each other.
    look: {
      win: kindOf(rng, P.win), size: rng.next(), reveal: inRange(rng, P.reveal), surround, key: rng.chance(P.key),
      shutters: rng.chance(P.shutters.p) ? kindOf(rng, P.shutters.kinds).kind : null, frame: rng.pick(P.glazing.frame), grille: kindOf(rng, P.grille.kinds).kind,
      rail: kindOf(rng, P.balcony.rail).kind, curved: rng.chance(P.balcony.curved), depth: inRange(rng, P.balcony.depth), over: inRange(rng, P.balcony.over), skipFirst: rng.chance(P.balcony.skipFirst),
      quoins: rng.chance(P.quoins.p), pilasters: rng.chance(P.pilasters), planes: rng.chance(P.planes.p), planeProj: inRange(rng, P.planes.proj), phase: rng.int(0, 3), age: rng.next(),
      shop: [].concat(P.shop.shape).length > 1 ? rng.pick(P.shop.shape) : [].concat(P.shop.shape)[0], entrance: [].concat(P.entrance.shape).length > 1 ? rng.pick(P.entrance.shape) : [].concat(P.entrance.shape)[0],
    },
  };
}

// One front -----------------------------------------------------------------------------------

const COL = { W: 1, B: 1.08, T: 1.75, L: 1.3, S: 0.8, K: 0.7, X: 0.6 };

/** Columns [{ type, u0, u1 }] for a usable width, or [] when nothing fits. */
function columns(P, list, u0, u1, rng) {
  const W = u1 - u0, [min, ideal, max] = P.bay;
  if (W < 0.75) return [];
  if (W < min) return [{ type: 'W', u0, u1 }];
  const fits = [];
  for (const [p, weight] of list) {
    let sum = 0;
    for (const c of p) sum += COL[c];
    for (let k = Math.max(1, Math.floor(W / (sum * ideal))); k <= Math.ceil(W / (sum * ideal)); k++) {
      const bay = W / (sum * k);
      if (bay < min || bay > max) continue;
      fits.push({ s: p.repeat(k), bay, w: (weight / (1 + 4 * Math.abs(Math.log(bay / ideal)))) * (k > 2 && p.length < 3 && p !== 'W' ? 0.5 : 1) });
    }
  }
  let c;
  if (fits.length) c = pickW(rng, fits, (f) => f.w);
  else { const n = Math.max(1, Math.round(W / ideal)); c = { s: 'W'.repeat(n), bay: W / n }; }
  const out = [];
  let u = u0;
  for (const t of c.s) { const w = COL[t] * c.bay; out.push({ type: t, u0: u, u1: u + w }); u += w; }
  return out;
}

const riseOf = (shape, w) => (shape === 'round' || shape === 'circle' ? w / 2 : shape === 'segmental' ? w * 0.18 : shape === 'pointed' ? w * 0.62 : 0);

function planFront(b, unit, piece, rng, solid) {
  const e = b.edges[piece.edge], n = b.edges.length, { u0, u1 } = piece, P = unit.P, look = unit.look;
  const turn = (a, c) => a.nx * c.nz - a.nz * c.nx; // > 0: convex corner
  const before = b.edges[(piece.edge + n - 1) % n], after = b.edges[(piece.edge + 1) % n];
  const bend0 = piece.cut0 ? 0 : turn(before, e), bend1 = piece.cut1 ? 0 : turn(e, after);
  const role = e.party ? 'party' : e.street === false ? 'side' : 'street';
  const f = {
    id: 0, unit: unit.id, edge: piece.edge, u0, u1, role, corner0: bend0 > 0.35, corner1: bend1 > 0.35, g0: groundAt(e, u0), g1: groundAt(e, u1),
    dressing: role === 'street' ? unit.stone.dressing : unit.stone.side, openings: [], groups: [], balconies: [], planes: [], bands: [], quoins: [], pilasters: [], extras: [],
    wear: { soil: clamp(0.15 + look.age * 0.55 + rng.range(-0.1, 0.1), 0, 1), streaks: clamp(look.age * rng.range(0.4, 1.1), 0, 1), repair: rng.chance(0.25) ? rng.range(0.2, 0.7) : 0, seed: rng.next() },
    P, cols: [], taken: [],
  };
  const len = u1 - u0;
  bandsOf(f, unit);
  if (role === 'party') return f;
  const oldRoof = unit.storeys.find((s) => s.kind === 'added')?.v0 ?? unit.roofline, wallTop = oldRoof - (unit.cornice?.h ?? 0);
  if (look.quoins && len > 1.6) {
    const q = { long: P.quoins.w[0], short: P.quoins.w[1], course: unit.stone.course, proj: P.quoins.proj, v0: Math.min(f.g0, f.g1), v1: wallTop };
    if (f.corner0) f.quoins.push({ end: 0, ...q });
    if (f.corner1) f.quoins.push({ end: 1, ...q });
  }
  if (solid) return f;

  // Usable width between the margins; a straight joint or a cut needs less room than a corner.
  const edgeRoom = (bend) => (Math.abs(bend) > 0.35 ? P.margin : MIN_EDGE + 0.15), narrow = len < 3 ? 0.45 : 1;
  const a = u0 + Math.max(MIN_EDGE, edgeRoom(bend0) * narrow), z = u1 - Math.max(MIN_EDGE, edgeRoom(bend1) * narrow);
  const list = role === 'street' ? P.patterns : P.sidePatterns;
  const cols = (f.cols = columns(P, list, a, z, rng));
  if (!cols.length) return pipes(f, unit, rng), f;
  // A lone balcony-width column on a short wall is a plain window; back walls lose some windows.
  for (const c of cols) {
    if (role === 'side' && rng.chance(P.blankSide * 0.6)) c.type = 'X';
    if ((c.type === 'T' && (!P.triple || c.u1 - c.u0 < 3.7)) || (c.type === 'L' && c.u1 - c.u0 < 2.6)) c.type = 'B';
    if (c.type === 'B' && c.u1 - c.u0 < 2.0) c.type = 'W';
  }
  const first = unit.storeys.find((s) => s.floor > unit.level + 1); // first floor, or none
  if (look.pilasters && role === 'street' && cols.length >= 3) {
    const v0 = (first ?? unit.storeys[0]).floor;
    for (let i = 1; i < cols.length; i++) if (cols[i].type !== 'T' && cols[i - 1].type !== 'T') f.pilasters.push({ u0: cols[i].u0 - 0.15, u1: cols[i].u0 + 0.15, v0, v1: wallTop, proj: P.style === 'modern' ? 0.14 : 0.05 });
  }
  planes(f, unit, first, rng);

  let main = 0; // storeys at or above street level
  for (const s of unit.storeys) {
    const lowest = s.v0 <= Math.max(f.g0, f.g1) + 0.3;
    if (s.kind === 'shop' && role === 'street') { shopFloor(f, unit, s, e, rng); main++; continue; }
    const ground = lowest || s.kind === 'shop' || s.kind === 'ground', before = f.openings.length;
    for (const c of cols) cell(f, unit, s, c, ground, main, e, rng, false);
    // Irregular houses may lose windows, but no street front has an entirely blind floor.
    if (role === 'street' && !ground && f.openings.length === before) { const w = cols.filter((c) => c.type !== 'X'); if (w.length) cell(f, unit, s, rng.pick(w), ground, main, e, rng, true); }
    if (s.v0 >= unit.level - EPS || s.floor >= unit.level - EPS) main++;
  }
  extras(f, unit, rng);
  return f;
}

/**
 * Wall planes: groups of window columns that stand forward of the wall from the first floor up, so
 * a long modern front is not one flat sheet. Their edges are column edges, clear of all openings.
 */
function planes(f, unit, first, rng) {
  const Q = unit.P.planes, cols = f.cols;
  if (!first || f.pilasters.length || !unit.look.planes || f.role !== 'street' || cols.length < 3) return;
  let from = -1;
  const phase = unit.look.phase;
  for (let i = 0; i <= cols.length; i++) {
    const flat = i < cols.length && !'BLT'.includes(cols[i].type) && (cols.some((c) => 'BLT'.includes(c.type)) || (i + phase) % 4 < 2);
    if (flat && from < 0) from = i;
    if (!flat && from >= 0) { f.planes.push({ u0: Math.max(cols[from].u0, f.u0 + 0.3), u1: Math.min(cols[i - 1].u1, f.u1 - 0.3), v0: first.v0, v1: unit.roof.v1, proj: unit.look.planeProj }); from = -1; }
  }
}

function bandsOf(f, unit) {
  const old = unit.storeys.findIndex((s) => s.kind === 'added');
  const oldTop = old > 0 ? unit.storeys[old].v0 : null;
  if (unit.plinth) f.bands.push({ kind: 'plinth', v0: Math.min(f.g0, f.g1), v1: Math.min(Math.max(f.g0, f.g1) + unit.plinth.h, unit.roofline), proj: unit.plinth.proj, dentils: false });
  if (f.role === 'party') return;
  if (unit.string) {
    for (const s of unit.storeys) {
      if (s.floor < unit.level + 1 || s.kind === 'added') continue;
      if (unit.string.at === 'sill') { const y = s.floor + sillHeight(unit, unit.look.win); f.bands.push({ kind: 'string', v0: y - unit.string.h, v1: y, proj: unit.string.proj, dentils: false }); }
      else f.bands.push({ kind: 'string', v0: s.v0 - unit.string.h, v1: s.v0, proj: unit.string.proj, dentils: false });
    }
  }
  if (unit.cornice) {
    const c = unit.cornice, at = oldTop ?? unit.roofline;
    f.bands = f.bands.filter((x) => x.kind === 'plinth' || x.v1 <= at - c.h || x.v0 >= at);
    f.bands.push({ kind: 'cornice', v0: at - c.h, v1: at, proj: c.proj, dentils: c.dentils });
    if (oldTop) f.bands.push({ kind: 'string', v0: unit.roofline - 0.12, v1: unit.roofline, proj: 0.05, dentils: false });
  }
}

const sillHeight = (unit, spec) => lerp(spec.sill[0], spec.sill[1], unit.look.size);

/** Highest point an opening (with its surround) may reach in a storey. */
function headLimit(f, unit, s) {
  let top = s.v1 - 0.22;
  for (const x of f.bands) if (x.kind !== 'plinth' && x.v1 <= s.v1 + EPS && x.v1 > s.v0 + (s.v1 - s.v0) * 0.6) top = Math.min(top, x.v0 - 0.06);
  return top;
}

/** Puts one opening on the wall if it obeys the rules; returns it or null. */
function put(f, unit, s, o) {
  const pad = o.surround && o.surround.kind !== 'visor' ? o.surround.w : 0.02;
  if (o.u1 - o.u0 < 0.12 || o.v1 - o.v0 < 0.12) return null;
  if (o.u0 < f.u0 + MIN_EDGE - EPS || o.u1 > f.u1 - MIN_EDGE + EPS || o.v0 < s.v0 - EPS || o.v1 > s.v1 - 0.1) return null;
  const box = { u0: o.u0 - pad, u1: o.u1 + pad, v0: o.v0 - (o.sill?.h ?? 0), v1: o.v1 + pad, group: o.group };
  for (const t of f.taken) if (!(o.group != null && t.group === o.group) && box.u0 < t.u1 - EPS && box.u1 > t.u0 + EPS && box.v0 < t.v1 - EPS && box.v1 > t.v0 + EPS) return null;
  f.taken.push(box);
  o.id = f.openings.length;
  o.storey = s.i;
  f.openings.push(o);
  return o;
}
const groundOver = (e, u0, u1) => Math.max(groundAt(e, u0), groundAt(e, u1));

function surroundOf(unit, shape, w, plain) {
  let { kind, w: sw = 0.18, proj = 0.03 } = unit.look.surround;
  if (kind === 'none' || plain) return null;
  if (kind === 'hood' && shape === 'flat') kind = 'smooth';
  const arch = shape !== 'flat';
  return { kind, w: sw, proj, key: unit.look.key && (arch || kind === 'voussoir'), voussoirs: arch || kind === 'voussoir' || kind === 'rustic' || kind === 'toothed' ? Math.max(5, Math.round(((arch ? 1.35 : 1.1) * w) / 0.24) | 1) : 0 };
}

/** One window, door, twin or triple window: the cell where storey s meets column c. */
function cell(f, unit, s, c, ground, main, e, rng, sure) {
  const P = unit.P, look = unit.look, cu = (c.u0 + c.u1) / 2, cw = c.u1 - c.u0, side = f.role === 'side', added = s.kind === 'added';
  if (c.type === 'X') return;
  const irr = P.irregular && !added ? P.irregular : 0;
  if (irr && !sure && rng.chance(irr * 0.14)) return;
  const upperDoor = !ground && !side && main > 0 && (c.type === 'B' || c.type === 'L' || c.type === 'T') && !(look.skipFirst && main === 1) && s.v0 - Math.max(f.g0, f.g1) > 2.3;
  const limit = headLimit(f, unit, s);
  if (c.type === 'T' && P.triple && !added && triple(f, unit, s, cu, cw, limit, upperDoor, e, rng)) return;
  let spec = c.type === 'S' ? P.stair : c.type === 'K' ? P.small : added ? { shape: 'flat', w: [1.1, 1.4], r: [0.95, 1.2], sill: [0.95, 1.05] } : look.win;
  if (irr && c.type === 'W' && rng.chance(irr * 0.5)) spec = rng.chance(0.35) ? P.small : kindOf(rng, P.win);
  const t = irr ? clamp(look.size + rng.range(-0.6, 0.6) * irr, 0, 1) : look.size;
  if (upperDoor && c.type !== 'S' && c.type !== 'K') { balcony(f, unit, s, c, cu, cw, limit, added, rng); return; }
  if (spec.shape === 'twin') { if (twin(f, unit, s, cu, cw, limit, spec, t, ground, e, rng)) return; spec = P.win.find((w) => w.shape !== 'twin') ?? P.small; }

  const shape = spec.shape === 'strip' ? 'flat' : spec.shape;
  const sur = surroundOf(unit, shape, 1, added || c.type === 'K' || (side && ['rustic', 'hood'].includes(look.surround.kind) && rng.chance(0.5)));
  const pad = sur && sur.kind !== 'visor' ? sur.w : 0.02;
  let w = Math.min(lerp(spec.w[0], spec.w[1], t), cw - 2 * pad - 0.16), sill = lerp(spec.sill[0], spec.sill[1], t), h = lerp(spec.r[0], spec.r[1], t) * Math.min(w, lerp(spec.w[0], spec.w[1], t));
  if (w < Math.min(0.34, spec.w[0])) return;
  let u = cu + (irr ? rng.range(-1, 1) * irr * Math.max(0, (cw - w) / 2 - pad - 0.1) : 0);
  // Ground-floor windows sit higher and must clear sloping ground.
  const gr = groundOver(e, u - w / 2, u + w / 2);
  let v0 = s.floor + sill;
  if (ground) v0 = Math.max(v0 + (P.style === 'modern' ? 0 : 0.1), gr + Math.min(1.0, sill + 0.1));
  const top = limit - pad, storey = s.v1 - s.floor;
  const doors = !ground && !side && f.cols.some((x) => 'BLT'.includes(x.type));
  if (doors && !irr && c.type !== 'K' && !spec.thermometer) {
    // Windows and balcony doors of one floor share a head line.
    const wide = f.cols.some((x) => x.type === 'L'), D = P.door, head = Math.min(s.floor + 0.04 + (wide ? 2.2 : added ? 2.25 : lerp(D.h[0], D.h[1], look.size)), top);
    h = clamp(head - s.floor - 1.05, h, h * 1.2);
    v0 = Math.max(head - h, s.floor + 0.55);
  } else if (storey > 3.8 && !spec.thermometer) {
    // Tall storeys: bigger windows, a little higher.
    h *= Math.min(1.18, 1 + (storey - 3.8) * 0.2);
    v0 += Math.min(0.45, (storey - 3.8) * 0.4);
  }
  if (v0 + h > top) h = top - v0;
  if (h < w * 0.42 || h < 0.35) return;
  const shutter = c.type === 'S' || c.type === 'K' || h < 0.7 ? null : shutters(unit, w, cw - 2 * Math.abs(u - cu), pad, added, rng);
  put(f, unit, s, {
    kind: 'window', shape, u0: u - w / 2, u1: u + w / 2, v0, v1: v0 + h, rise: Math.min(riseOf(shape, w), h * 0.6), col: f.cols.indexOf(c), reveal: added ? 0.14 : look.reveal, surround: sur,
    sill: P.sill ? { ...P.sill } : null, shutters: shutter, grille: rng.chance(ground ? P.grille.ground : P.grille.upper) ? look.grille : null,
    glazing: { frame: look.frame, mullions: w > 1.7 ? 2 : w < 0.6 ? 0 : P.glazing.mullions, transoms: added ? 0 : P.glazing.transoms }, group: spec.thermometer ? `stair${f.cols.indexOf(c)}` : null, order: null,
  });
}

function shutters(unit, w, cw, pad, added, rng) {
  let kind = added ? 'roller' : unit.look.shutters;
  if (!kind) return null;
  if ((kind === 'louvre' || kind === 'panel') && w > 1.55) kind = 'roller';
  const leaf = w / 2;
  const hinged = kind === 'louvre' || kind === 'panel';
  // Hinged leaves need wall beside the window; otherwise they stay shut or half folded.
  const room = (cw - w) / 2 - pad * 0.2 >= leaf + 0.04;
  const open = hinged ? (rng.chance(0.2) ? 0 : room ? (rng.chance(0.85) ? 1 : 0.6) : 0) : rng.chance(0.55) ? 1 : rng.pick([0, 0.35, 0.5, 0.75]);
  return { kind, color: unit.joinery, open, w: hinged ? leaf : w };
}

/** A door onto a balcony. */
function balcony(f, unit, s, c, cu, cw, limit, added, rng) {
  const P = unit.P, look = unit.look, B = P.balcony, wide = c.type === 'L', D = P.door;
  const shape = wide || added ? 'flat' : D.shape, sur = wide || added ? null : surroundOf(unit, shape, 1);
  const pad = sur && sur.kind !== 'visor' ? sur.w : 0.02;
  const w = wide ? clamp(cw * 0.6, 1.6, 3.0) : Math.min(lerp(D.w[0], D.w[1], look.size), cw - 2 * pad - 0.3);
  const v0 = s.floor + 0.04, h = Math.min(wide ? 2.2 : added ? 2.25 : lerp(D.h[0], D.h[1], look.size), limit - pad - v0);
  if (h < 1.95) return;
  const shutter = shutters(unit, w, cw, pad, added || wide, rng);
  const o = put(f, unit, s, { kind: 'door', shape, u0: cu - w / 2, u1: cu + w / 2, v0, v1: v0 + h, rise: riseOf(shape, w), col: f.cols.indexOf(c), reveal: look.reveal, surround: sur, sill: null, shutters: shutter, grille: null, glazing: { frame: look.frame, mullions: wide ? 2 : 1, transoms: P.glazing.transoms }, group: null, order: null });
  if (o) addBalcony(f, unit, s, o, cu, cw, w, added, rng);
}

function addBalcony(f, unit, s, door, cu, cw, w, added, rng) {
  const P = unit.P, look = unit.look, B = P.balcony;
  const half = Math.min(w / 2 + look.over, (cw - 0.1) / 2, cu - f.u0 - 0.25, f.u1 - 0.25 - cu);
  if (half < w / 2 + 0.05) return;
  const u0 = cu - half, u1 = cu + half, rail = added ? 'iron' : look.rail;
  let brackets = null;
  if (B.bracket && !added) {
    const bw = B.bracket === 'stone' ? 0.2 : 0.05, n = half > 1.35 ? 3 : 2, at = n === 3 ? [u0 + 0.25, cu, u1 - 0.25] : [u0 + 0.22, u1 - 0.22];
    let h = B.bracket === 'stone' ? 0.5 : 0.6;
    // Brackets end above whatever opens below them.
    for (const t of f.taken) if (t.v1 <= s.v0 && t.v1 > s.v0 - B.slab - h - 0.05) for (const u of at) if (u + bw > t.u0 && u - bw < t.u1) h = Math.min(h, s.v0 - B.slab - t.v1 - 0.04);
    if (h > 0.12) brackets = { kind: B.bracket, at, w: bw, h };
  }
  const enclosed = rng.chance(P.later.enclosed * (rail === 'solid' ? 1 : 0.5)) ? rng.pick(rail === 'solid' ? ['glazed', 'shutters', 'shutters', 'boards'] : ['glazed', 'boards']) : null;
  f.balconies.push({ u0, u1, v: s.v0 + 0.02, depth: look.depth, slab: B.slab, shape: look.curved && !added && half > 0.9 ? 'curved' : 'rect', rail: { kind: rail, h: rail === 'solid' ? 0.95 : 1.05 }, brackets, enclosed, storey: s.i, door: door.id });
}

/** Two arched lights, a small opening above them and a relieving arch round all of it. */
function twin(f, unit, s, cu, cw, limit, spec, t, ground, e, rng) {
  const P = unit.P, look = unit.look, arch = 0.2, gap = 0.17, w = lerp(spec.w[0], spec.w[1], t);
  const W = 2 * w + gap;
  if (W + 2 * arch + 0.2 > cw) return false;
  const lift = clamp((s.v1 - s.floor - 3.8) * 0.45, 0, 0.5);
  const v0 = Math.max(s.floor + lift + lerp(spec.sill[0], spec.sill[1], t), ground ? groundOver(e, cu - W / 2, cu + W / 2) + 0.9 : -Infinity);
  // Relieving arch: starts near the heads of the lights, rises over the vent.
  let h = lerp(spec.r[0], spec.r[1], t) * w;
  const reliefRise = W * 0.42, over = 0.12 + reliefRise * 0.55;
  const top = limit - arch - 0.02;
  if (v0 + h + over > top) h = top - over - v0;
  if (h < w * 1.75) return false;
  const id = `g${s.i}.${f.groups.length}`, base = { kind: 'window', shape: 'round', v0, v1: v0 + h, rise: w / 2, col: f.cols.findIndex((c) => c.u0 <= cu && c.u1 >= cu), reveal: look.reveal, surround: null, sill: { ...P.sill }, shutters: null, grille: rng.chance(ground ? P.grille.ground : P.grille.upper) ? look.grille : null, glazing: { frame: look.frame, mullions: 1, transoms: 1 }, group: id, order: null };
  const l = put(f, unit, s, { ...base, u0: cu - W / 2, u1: cu - gap / 2 }), r = l && put(f, unit, s, { ...base, u0: cu + gap / 2, u1: cu + W / 2 });
  if (!l) return false;
  const top1 = v0 + h + over, spring = top1 - reliefRise;
  f.groups.push({ id, kind: 'twin', u0: cu - W / 2, u1: cu + W / 2, v0, v1: top1, relief: { spring, rise: reliefRise, w: arch, proj: 0.03 } });
  if (r) put(f, unit, s, { ...base, kind: 'vent', shape: 'circle', u0: cu - 0.11, u1: cu + 0.11, v0: v0 + h - w * 0.12 + 0.06, v1: v0 + h - w * 0.12 + 0.28, rise: 0.11, reveal: 0.15, sill: null, grille: null, glazing: null });
  f.taken.push({ u0: cu - W / 2 - arch, u1: cu + W / 2 + arch, v0: spring, v1: top1 + arch, group: id });
  return true;
}

/** Triple arch: a tall middle light (a door where there is a balcony) and two lower ones, one springing line. */
function triple(f, unit, s, cu, cw, limit, withBalcony, e, rng) {
  const P = unit.P, T = P.triple, look = unit.look, gap = 0.26, sw = 0.18;
  let c = lerp(T.centre[0], T.centre[1], look.size), sd = lerp(T.side[0], T.side[1], look.size);
  const k = Math.min(1, (cw - 0.5 - 2 * gap - 2 * sw) / (c + 2 * sd));
  if (k < 0.8) return false;
  c *= k; sd *= k;
  const W = c + 2 * sd + 2 * gap, g = groundOver(e, cu - W / 2, cu + W / 2), atGround = s.floor <= Math.max(f.g0, f.g1) + 0.3;
  const door = withBalcony, base = Math.max(s.floor, atGround ? g : -Infinity);
  const v0c = door ? s.floor + 0.04 : base + 0.85, spring = Math.min(base + 2.15, limit - sw - c / 2);
  const v0s = door ? s.floor + 0.75 : v0c;
  if (spring - v0c < 0.9 || spring - v0s < 0.8) return false;
  const id = `g${s.i}.${f.groups.length}`, col = f.cols.findIndex((x) => x.u0 <= cu && x.u1 >= cu);
  const sur = { kind: look.surround.kind === 'hood' ? 'hood' : 'smooth', w: sw, proj: 0.04, key: look.key, voussoirs: 0 };
  const make = (kind, u0, u1, v0) => put(f, unit, s, { kind, shape: 'round', u0, u1, v0, v1: spring + (u1 - u0) / 2, rise: (u1 - u0) / 2, col, reveal: look.reveal, surround: { ...sur, voussoirs: Math.max(5, Math.round((1.35 * (u1 - u0)) / 0.24) | 1) }, sill: kind === 'door' ? null : { ...P.sill }, shutters: null, grille: kind === 'window' && rng.chance(atGround ? P.grille.ground : P.grille.upper) ? look.grille : null, glazing: { frame: look.frame, mullions: kind === 'door' ? 1 : 1, transoms: 1 }, group: id, order: null });
  const m = make(door ? 'door' : 'window', cu - c / 2, cu + c / 2, v0c);
  if (!m) return false;
  make('window', cu - W / 2, cu - c / 2 - gap, v0s);
  make('window', cu + c / 2 + gap, cu + W / 2, v0s);
  f.groups.push({ id, kind: 'triple', u0: cu - W / 2, u1: cu + W / 2, v0: Math.min(v0c, v0s), v1: spring + c / 2, relief: null });
  if (door) addBalcony(f, unit, s, m, cu, cw, W, false, rng);
  return true;
}

/** Shops in line with the window columns above, one bay kept for the house door. */
function shopFloor(f, unit, s, e, rng) {
  const P = unit.P, S = P.shop, cols = f.cols, a = cols[0].u0, z = cols[cols.length - 1].u1;
  const avg = (z - a) / cols.length, k = clamp(Math.round(S.bay / avg), 1, 3), groups = [];
  let door = -1;
  if (!unit.address && z - a > 6.5) { door = cols.findIndex((c) => c.type === 'S'); if (door < 0) door = rng.chance(0.5) ? 0 : cols.length - 1; if (cols[door].u1 - cols[door].u0 > 4.4) door = -1; }
  for (let i = 0; i < cols.length;) {
    if (i === door) { groups.push({ u0: cols[i].u0, u1: cols[i].u1, door: true }); i++; continue; }
    let j = Math.min(i + k, cols.length);
    if (door >= i && door < j) j = door;
    groups.push({ u0: cols[i].u0, u1: cols[j - 1].u1 });
    i = j;
  }
  const limit = headLimit(f, unit, s);
  for (const g of groups) {
    const cu = (g.u0 + g.u1) / 2, cw = g.u1 - g.u0;
    if (g.door && entrance(f, unit, s, cu, cw, e, rng)) continue;
    const sk = S.surround, sw = sk === 'none' ? 0.03 : sk === 'rustic' ? 0.34 : 0.22;
    // A wide bay keeps the shop's own proportions; flat modern shopfronts fill it.
    let w = Math.min(cw - 2 * sw - 0.24, unit.look.shop === 'flat' ? Math.max(S.w[1], 0) : lerp(S.w[0], S.w[1], unit.look.size));
    if (w < 0.8) continue;
    const gr = groundOver(e, cu - w / 2, cu + w / 2);
    let shape = unit.look.shop, rise = riseOf(shape, w);
    const sign = shape === 'flat' && rng.chance(S.sign) ? 0.55 : 0;
    const v1 = Math.min(limit - sw - sign, gr + lerp(S.h[0], S.h[1], unit.look.size) + 0.02), v0 = Math.max(gr, s.v0);
    if (v1 - v0 < 2.05) continue;
    if (v1 - rise - v0 < 1.5) { shape = 'segmental'; rise = riseOf(shape, w); }
    if (w > 4.4) w = 4.4;
    put(f, unit, s, {
      kind: 'shop', shape, u0: cu - w / 2, u1: cu + w / 2, v0, v1, rise, col: -1, reveal: Math.min(0.35, unit.look.reveal + 0.05),
      surround: sk === 'none' ? null : { kind: sk, w: sw, proj: sk === 'rustic' ? 0.06 : 0.03, key: unit.look.key && shape !== 'flat', voussoirs: shape === 'flat' ? 0 : Math.max(7, Math.round((1.35 * w) / 0.3) | 1) },
      sill: null, shutters: null, grille: null, glazing: { frame: unit.joinery, mullions: w > 3 ? 3 : 2, transoms: 1 }, group: null,
      order: { sign: sign ? { v0: v1 + 0.04, v1: v1 + sign - 0.02 } : null, awning: rng.chance(S.awning) ? rng.pick(AWNINGS) : null, shut: rng.chance(0.14) },
    });
    if (sign) f.taken.push({ u0: cu - w / 2, u1: cu + w / 2, v0: v1, v1: v1 + sign });
  }
}

/** The front door of a unit. Returns the opening or null. */
function entrance(f, unit, s, cu, cw, e, rng) {
  const P = unit.P, E = P.entrance, sk = E.surround, sw = sk === 'none' ? 0.03 : 0.2;
  let w = Math.min(lerp(E.w[0], E.w[1], unit.look.size), cw - 2 * sw - 0.1), shape = unit.look.entrance;
  if (w < 0.8) return null;
  const gr = groundOver(e, cu - w / 2, cu + w / 2), up = s.floor - gr;
  const steps = up > 0.1 && up <= 1.2 ? Math.max(1, Math.round(up / 0.16)) : 0;
  const v0 = Math.max(steps ? s.floor : gr, s.v0), limit = headLimit(f, unit, s) - sw;
  const h = Math.min(lerp(E.h[0], E.h[1], unit.look.size), limit - v0);
  if (h < 2.0) return null;
  let rise = riseOf(shape, w);
  if (h - rise < 1.7) { shape = 'segmental'; rise = riseOf(shape, w); }
  const o = put(f, unit, s, {
    kind: 'entrance', shape, u0: cu - w / 2, u1: cu + w / 2, v0, v1: v0 + h, rise, col: -1, reveal: Math.min(0.45, unit.look.reveal + 0.1),
    surround: sk === 'none' ? null : { kind: sk, w: sw, proj: 0.04, key: P.key > 0 && shape !== 'flat', voussoirs: shape === 'flat' ? 0 : Math.max(7, Math.round((1.35 * w) / 0.22) | 1) },
    sill: null, shutters: null, grille: rng.chance(0.3) ? 'gate' : null, glazing: { frame: unit.joinery, mullions: w > 1.35 ? 1 : 0, transoms: h > 2.5 ? 1 : 0 }, group: null, order: { steps, rise: steps ? up : 0 },
  });
  if (!o) return null;
  unit.address = { edge: f.edge, u: cu };
  if (rng.chance(E.canopy)) f.extras.push({ kind: 'canopy', u0: cu - w / 2 - 0.3, u1: cu + w / 2 + 0.3, v0: o.v1 + sw + 0.02, v1: o.v1 + sw + 0.16, proj: 1.0 });
  return o;
}

/** Homes get their door after the windows are placed: it replaces the ground window that suits best. */
function ensureEntrance(b, unit, fronts, count, solid) {
  if (solid || unit.address) return;
  const mine = fronts.slice(-count).filter((f) => f.role !== 'party' && f.cols.length && f.u1 - f.u0 > 1.9);
  mine.sort((p, q) => (q.role === 'street') - (p.role === 'street') || (q.u1 - q.u0) - (p.u1 - p.u0));
  const rng = createRng(`${b.seed}/d${unit.id}`);
  for (const f of mine) {
    const e = b.edges[f.edge], order = f.cols.map((c, i) => ({ c, i, s: (c.type === 'S' ? 4 : c.type === 'T' ? 3 : 0) + (c.type === 'X' ? 1 : 0) - Math.abs(i - (f.cols.length - 1) / 2) * (unit.style === 'oldcity' ? 0 : 0.4) + rng.next() * 0.6 })).sort((p, q) => q.s - p.s);
    for (const { c } of order) {
      const cu = (c.u0 + c.u1) / 2, g = groundOver(e, cu - 0.6, cu + 0.6);
      const s = unit.storeys.find((x) => x.v1 - g > 2.4 && x.floor - g < 1.2 && x.v0 <= g + 1.2);
      if (!s) continue;
      const saved = [f.openings, f.taken, f.groups, f.balconies, f.extras];
      const inCell = (o) => o.v0 >= s.v0 - EPS && o.v1 <= s.v1 + 0.5 && o.u1 > c.u0 + EPS && o.u0 < c.u1 - EPS;
      const gone = f.openings.filter(inCell);
      if (gone.some((o) => o.kind === 'shop')) continue;
      const map = new Map();
      f.openings = f.openings.filter((o) => !inCell(o)).map((o, i) => { map.set(o.id, i); return { ...o, id: i }; });
      f.taken = f.taken.filter((t) => !inCell(t));
      f.groups = f.groups.filter((x) => !inCell(x));
      f.balconies = f.balconies.map((x) => ({ ...x, door: map.get(x.door) }));
      f.extras = f.extras.filter((x) => x.kind === 'pipe' || !inCell(x));
      if (entrance(f, unit, s, cu, c.u1 - c.u0, e, rng)) return;
      [f.openings, f.taken, f.groups, f.balconies, f.extras] = saved;
    }
  }
}

// What residents and time add -------------------------------------------------------------------

function pipes(f, unit, rng) {
  if (f.u1 - f.u0 > 2.5 && rng.chance(unit.P.later.pipe)) {
    const left = rng.chance(0.5), u = left ? f.u0 + 0.14 : f.u1 - 0.14;
    f.extras.push({ kind: 'pipe', u0: u - 0.05, u1: u + 0.05, v0: Math.max(f.g0, f.g1), v1: unit.roofline - 0.05, proj: 0.12 });
  }
}

function extras(f, unit, rng) {
  const P = unit.P;
  pipes(f, unit, rng);
  const ac = P.later.ac * (f.role === 'side' ? 1.7 : 1);
  for (const o of [...f.openings]) {
    if ((o.kind !== 'window' && o.kind !== 'door') || o.v0 - Math.max(f.g0, f.g1) < 2 || o.u1 - o.u0 < 0.8 || !rng.chance(ac)) continue;
    const pad = (o.surround?.w ?? 0) + (o.shutters?.open && o.shutters.kind !== 'roller' && o.shutters.kind !== 'slider' ? Math.max(0, o.shutters.w - (o.surround?.w ?? 0)) : 0) + 0.08;
    const s = unit.storeys[o.storey];
    const spots = [{ u: o.u0 - pad - 0.42, v: Math.max(s.v0 + 0.25, o.v0 - 0.2) }, { u: o.u1 + pad + 0.42, v: Math.max(s.v0 + 0.25, o.v0 - 0.2) }];
    if (o.kind === 'window' && o.v0 - s.v0 > 0.85) spots.push({ u: (o.u0 + o.u1) / 2, v: o.v0 - 0.75 });
    if (rng.chance(0.5)) [spots[0], spots[1]] = [spots[1], spots[0]];
    for (const p of spots) {
      const x = { u0: p.u - 0.42, u1: p.u + 0.42, v0: p.v, v1: p.v + 0.58 };
      if (x.u0 < f.u0 + 0.3 || x.u1 > f.u1 - 0.3 || x.v1 > s.v1 - 0.1) continue;
      const hit = (t) => x.u0 < t.u1 && x.u1 > t.u0 && x.v0 < t.v1 && x.v1 > t.v0;
      if (f.planes.some((q) => (x.u0 < q.u0) !== (x.u1 < q.u0) || (x.u0 < q.u1) !== (x.u1 < q.u1)) || f.taken.some(hit) || f.extras.some(hit) || f.balconies.some((y) => hit({ u0: y.u0, u1: y.u1, v0: y.v - 0.6, v1: y.v + 1.1 }))) continue;
      f.extras.push({ kind: 'ac', ...x, proj: 0.36 });
      break;
    }
  }
  if (f.role === 'street' && unit.style !== 'modern' && f.u1 - f.u0 > 5 && unit.storeys.length > 1 && rng.chance(0.3)) {
    const v = unit.storeys[1].v0 - rng.range(0.28, 0.5);
    if (v > unit.level + 2.2) f.extras.push({ kind: 'cables', u0: f.u0 + 0.1, u1: f.u1 - 0.1, v0: v - 0.05, v1: v, proj: 0.05 });
  }
}
