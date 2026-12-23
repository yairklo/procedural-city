import { isJaffa, isMarketLane } from './Boulevard.js';
// Pedestrians on Jerusalem's sidewalks.
//
// - People near the camera are drawn by ResidentCrowd (modelled, dressed and animated in full);
//   beyond that one InstancedMesh of small mannequins in the same clothes (one draw call).
// - Agents live only within `radius` (80 m) of the camera: groups spawn on sidewalk
//   waypoints of the loaded road network and are recycled when left behind.
// - About 60% walk in groups:
//     pairs (friends, yeshiva students) side by side; the companion compresses to single file
//       ("accordion") when the leader turns faster than 30°/s, the walkway is narrow, or a
//       wall is in the way;
//     clusters (a family: leader + 1-2 trailing children / companions).
//   Followers never pathfind: they replay the leader's recorded positions from 0.5 s earlier
//   ("breadcrumbs"), so they only ever stand where the leader already stood.
// - Flee: when the player lands or glides fast within 4 m, people scatter away from the
//   impact at double speed (with a random spread), then calm down after 3 s and walk back.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from './random.js';
import { dress, pickCommunity } from './Wardrobe.js';
import { strideLength } from './Gait.js';

export const DEFAULT_PEDESTRIAN_OPTIONS = Object.freeze({
  maxAgents: 220,
  radius: 80, // agents exist / are drawn only within this distance of the camera
  density: 1 / 14, // target agents per meter of walkable edge near the camera (capped by maxAgents)
  walkSpeed: [1.05, 1.5],
  groupShare: 0.6, // share of spawns that are groups
  pairShare: 0.55, // of groups: pairs (the rest are clusters)
  breadcrumbDelay: 0.5, // s
  sideSpacing: 0.75, // m between side-by-side companions
  compressTurnRate: (30 * Math.PI) / 180, // rad/s
  narrowWidth: 3, // m: narrower walkways force single file
  fleeRadius: 4,
  fleeTime: 3,
  fleeSpeedFactor: 2,
  busyCap: 340, // most agents in a busy zone (a market) instead of maxAgents
  cameraSpace: 2.4, // m kept clear in front of the lens
  personalSpace: 1.4, // m kept from the player (as far as walls allow)
  elbowRoom: 0.62, // m between strangers passing each other near the camera
  chatShare: 0.3, // share of the groups in malls and markets that start out standing in conversation
  seed: 'pedestrians',
});

// Where people walk: pedestrian ways on their full width, sidewalks beside other streets.
const NO_WALK = new Set(['motorway', 'trunk', 'motorway_link', 'trunk_link']);
const PAVED = new Set(['pedestrian', 'footway', 'path', 'steps', 'living_street', 'corridor', 'sidewalk', 'cycleway']);
export const isWalkable = (edge) => !NO_WALK.has(edge.road.highway);

// Street surfaces sit this far above the terrain (see _groundY).
const SURFACE_LIFT = 0.05;

const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class PedestrianSystem {
  /**
   * @param {object} p
   * @param {import('./CityCollision.js').CityCollisionWorld} p.collision
   * @param {Partial<typeof DEFAULT_PEDESTRIAN_OPTIONS>} [p.options]
   */
  constructor({ collision, options = {} }) {
    this.o = { ...DEFAULT_PEDESTRIAN_OPTIONS, ...options };
    this.collision = collision;
    this.rng = createRng(this.o.seed);
    // Appearance has its own stream, so looks never change how anyone moves.
    this.lookRng = createRng(`${this.o.seed}/look`);
    this.network = null;
    /** @type {import('./RiggedPedestrians.js').RiggedPedestrians | null} */
    this.rigged = null;
    this.walkEdges = [];
    this.agents = [];
    this.groups = [];
    this.time = 0;
    this.visible = 0;
    this.mesh = createPedestrianMesh(Math.max(this.o.maxAgents, this.o.busyCap));
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._v = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this._c = new THREE.Color();
    this._up = new THREE.Vector3(0, 1, 0);
  }

  /**
   * Swaps in a new road network (after cells stream in / out). Groups carry on along the same
   * road in the new network; groups on roads that were unloaded are removed (and respawn).
   */
  setNetwork(network) {
    this.network = network;
    this.walkEdges = network ? network.edges.filter(isWalkable) : [];
    this.shoppingEdges = this.walkEdges.filter(e => isJaffa(e.road) || isMarketLane(e.road));
    this.groups = this.groups.filter((g) => {
      const e = network?.match(g.leader.edge);
      if (e) g.leader.edge = e;
      else this._removeGroup(g);
      return !!e;
    });
  }

  get count() {
    return this.agents.length;
  }

  // ------------------------------------------------------------------------------------------
  // Simulation
  // ------------------------------------------------------------------------------------------

  /**
   * @param {number} dt
   * @param {{x:number,y:number,z:number}} center  the camera (population follows it)
   * @param {{x:number,z:number, active:boolean}|null} threat  player impact / fast glide
   */
  update(dt, center, threat = null) {
    this.time += dt;
    const o = this.o;
    // Recycle groups left behind, then top up the population around the camera.
    this.groups = this.groups.filter((g) => {
      const far = Math.hypot(g.leader.x - center.x, g.leader.z - center.z) > o.radius * 1.15;
      if (far) this._removeGroup(g);
      return !far;
    });
    if (this.network) {
      const busy = this._busyAt(center.x, center.z);
      const cap = busy ? Math.max(o.maxAgents, o.busyCap) : o.maxAgents;
      const want = Math.min(cap, Math.round(this._walkableLengthNear(center) * o.density * (busy ? busy.factor : 1)));
      for (let tries = 0; tries < 8 && this.agents.length < want; tries++) {
        // In a busy zone most groups start inside it (anywhere, not just at the fringe).
        if (busy && this.rng.chance(0.75)) this._spawnGroup(center, 0, Math.min(busy.r, o.radius), cap);
        else this._spawnGroup(center, this.agents.length === 0 ? 0 : o.radius * 0.35, o.radius, cap);
      }
    }
    for (const g of this.groups) this._updateGroup(g, dt, threat);
    this._makeRoom(dt, center);
  }

  /**
   * Busy zones (markets, souks, downtown): [{ x, z, r, factor }]. With the camera inside one,
   * the target density is `factor` times higher (up to busyCap) and most new groups start
   * inside the zone.
   */
  setBusyZones(zones) {
    this.busy = zones ?? [];
  }

  _busyAt(x, z) {
    let best = null;
    for (const b of this.busy ?? []) if (Math.hypot(x - b.x, z - b.z) < b.r && (!best || b.factor > best.factor)) best = b;
    return best;
  }

  _walkableLengthNear(center) {
    // Cheap estimate, refreshed now and then: walkable length within the radius.
    if (this._lenCache && this.time - this._lenCache.t < 1 && Math.hypot(center.x - this._lenCache.x, center.z - this._lenCache.z) < 20) return this._lenCache.len;
    let len = 0;
    const r = this.o.radius;
    for (const e of this.walkEdges) {
      const mx = (e.a.x + e.b.x) / 2, mz = (e.a.z + e.b.z) / 2;
      if (Math.abs(mx - center.x) < r && Math.abs(mz - center.z) < r && Math.hypot(mx - center.x, mz - center.z) < r) len += e.len;
    }
    this._lenCache = { t: this.time, x: center.x, z: center.z, len };
    return len;
  }

  _spawnGroup(center, rMin, rMax = this.o.radius, cap = this.o.maxAgents) {
    const o = this.o, rng = this.rng;
    // A long market aisle may have only one edge among hundreds of short
    // residential segments. Give nearby shoppers a chance to use it.
    let edge;
    if (rMin===0 && this.shoppingEdges?.length && rng.chance(.27)){
      const near=this.shoppingEdges.filter(e=>Math.hypot((e.a.x+e.b.x)*.5-center.x,(e.a.z+e.b.z)*.5-center.z)<rMax);
      if (near.length) edge=rng.pick(near);
    }
    edge ??= this.network.randomEdge(rng, { filter: null, x: center.x, z: center.z, rMin, rMax, tries: 30 });
    if (!edge || !isWalkable(edge)) return;
    const r = rng.next();
    const kind = r > o.groupShare ? 'solo' : rng.chance(o.pairShare) ? 'pair' : 'cluster';
    const size = kind === 'solo' ? 1 : kind === 'pair' ? 2 : 2 + (rng.chance(0.5) ? 1 : 0);
    if (this.agents.length + size > cap) return;

    const paved = PAVED.has(edge.road.highway);
    const hw = edge.road.width / 2;
    const side = rng.chance(0.5) ? 1 : -1;
    // Sidewalk beside a street, or anywhere across a pedestrian way.
    const offset = isJaffa(edge.road) && paved ? side*rng.range(2.5,4.2) : paved ? (hw > 1.5 ? rng.range(-hw + 1, hw - 1) : 0) : side * (hw + 1.9);
    const speed = rng.range(o.walkSpeed[0], o.walkSpeed[1]) * (kind === 'cluster' ? 0.85 : 1);
    const forward = rng.chance(0.5);
    const s = rng.range(0, edge.len);
    const theme = rng.next();
    const group = { kind, members: [], history: [], compress: 0, lastYaw: null, turnRate: 0 };
    // People who walk together belong together: a family, two friends, a couple.
    const community = pickCommunity(this.lookRng.next());
    const same = kind === 'pair' && theme < 0.6 ? (theme < 0.33 ? 'men' : 'women') : null;
    const make = (role, index) => {
      const look = this.lookRng;
      rng.next(); // keeps the behaviour stream as it was
      const a = {
        role, index, group,
        edge, forward, s, offset, offsetScale: 1,
        speed, x: 0, y: 0, z: 0, yaw: 0,
        state: 'walk', fleeT: 0, fleeX: 0, fleeZ: 0,
        phase: rng.range(0, Math.PI * 2),
        stride: rng.range(0.9, 1.1),
        scale: (role === 'trail' && kind === 'cluster' && index === 1 ? 0.7 : 1) * (1 + (rng.range(0.88, 1.12) - 1) * 0.55),
        girth: rng.range(0.9, 1.12),
        skin: Math.min(0.99, look.next() ** 1.5), // 0 = light .. 1 = dark
        hair: look.next(),
        moving: speed,
        ox: 0, oz: 0, // drawn this far from the simulated spot (see _makeRoom)
      };
      Object.assign(a, dress(a, { community, same, role: index }));
      a.rigged = a.cast === 'haredi'; // could be drawn by RiggedPedestrians, if one is attached
      this.agents.push(a);
      group.members.push(a);
      return a;
    };
    group.leader = make('leader', 0);
    for (let k = 1; k < size; k++) make(kind === 'pair' ? 'side' : 'trail', k);
    this._placeLeader(group.leader, 0);
    for (const m of group.members) {
      if (m === group.leader) continue;
      m.x = group.leader.x; m.y = group.leader.y; m.z = group.leader.z; m.yaw = group.leader.yaw;
    }
    if (kind !== 'solo' && (isJaffa(edge.road) || isMarketLane(edge.road)) && this.lookRng.chance(o.chatShare)) {
      group.chat = this.lookRng.range(20, 90);
      group.facing = this.lookRng.range(0, Math.PI * 2);
    }
    this.groups.push(group);
  }

  /** A group standing in conversation: the leader stays put, everybody faces the middle of a small circle. */
  _chat(g, dt) {
    g.chat -= dt;
    const n = g.members.length, r = n > 2 ? 0.62 : 0.5;
    g.members.forEach((a, i) => {
      const on = g.chat > 0, t = g.facing + (i / n) * Math.PI * 2;
      a.mode = on ? 'chat' : undefined;
      a.turn = (i / n) * Math.PI * 2;
      a.moving = on ? 0 : a.speed;
      if (!on) { a.drawYaw = undefined; a.roomX = a.roomZ = 0; return; }
      a.roomX = g.leader.x + Math.sin(t) * r - a.x;
      a.roomZ = g.leader.z + Math.cos(t) * r - a.z;
      a.drawYaw = t; // yaw looks along -Z, so this faces the middle
    });
  }

  /**
   * Personal space, near the camera only: people lean their path around the camera, the player
   * and each other. This shifts where they are drawn (ox, oz), never the simulated path, so
   * groups, breadcrumbs and road progress are untouched and everyone eases back afterwards.
   */
  _makeRoom(dt, camera) {
    const o = this.o, near = [];
    for (const a of this.agents) {
      if ((a.x - camera.x) ** 2 + (a.z - camera.z) ** 2 < 30 * 30) near.push(a);
      else { a.ox = a.roomX ?? 0; a.oz = a.roomZ ?? 0; }
    }
    const spots = [[camera, 2.4, o.cameraSpace]];
    if (this.avoid) spots.push([this.avoid, 1.6, o.personalSpace]);
    for (const a of near) {
      let tx = a.roomX ?? 0, tz = a.roomZ ?? 0;
      const push = (px, pz, reach, w) => {
        const dx = a.x + tx - px, dz = a.z + tz - pz, d = Math.hypot(dx, dz);
        if (d >= reach) return;
        // Step aside rather than back: prefer the direction across the walk.
        const rx = Math.cos(a.yaw), rz = -Math.sin(a.yaw), side = dx * rx + dz * rz >= 0 ? 1 : -1;
        const k = (reach - d) * w, ux = d > 0.01 ? dx / d : rx, uz = d > 0.01 ? dz / d : rz;
        const across = a.mode === 'chat' ? 0 : 0.7;
        tx += (rx * side * across + ux * (1 - across)) * k;
        tz += (rz * side * across + uz * (1 - across)) * k;
      };
      for (const [p, height, space] of spots) if (Math.abs(p.y - 1 - a.y) < height) push(p.x, p.z, space, 1.25);
      for (const b of near) {
        if (b === a || b.group === a.group) continue;
        push(b.x + b.ox, b.z + b.oz, o.elbowRoom, 0.6);
      }
      const l = Math.hypot(tx, tz), max = 2.2;
      if (l > max) { tx *= max / l; tz *= max / l; }
      if (l > 0.05 && this._blocked(a.x + tx, a.z + tz, 0.22)) { tx = 0; tz = 0; }
      a.ox = damp(a.ox, tx, 3.5, dt);
      a.oz = damp(a.oz, tz, 3.5, dt);
    }
  }

  _removeGroup(g) {
    const gone = new Set(g.members);
    this.agents = this.agents.filter((a) => !gone.has(a));
  }

  /**
   * Target point for a leader on its edge: `offset` meters to the left (> 0) or right of the
   * walking direction, scaled down when a wall stands on the sidewalk line.
   */
  _pathPoint(a) {
    const p = this.network.pointOn(a.edge, a.forward, a.s);
    const off = a.offset * a.offsetScale;
    return { x: p.x - p.uz * off, z: p.z + p.ux * off, ux: p.ux, uz: p.uz };
  }

  /**
   * Feet height: the walking surface, not the bare terrain. Street surfaces are draped
   * SURFACE_LIFT above the terrain (paving +0.04 m, asphalt +0.06 m in buildChunkParts), so
   * standing on the terrain sank feet into the pavement.
   */
  _groundY(x, z) {
    return this.collision.terrainHeight(x, z) + SURFACE_LIFT;
  }

  _blocked(x, z, r = 0.3) {
    const y = this.collision.terrainHeight(x, z);
    return this.collision.queryAABB(x - r, y + 0.3, z - r, x + r, y + 1.6, z + r).some((b) => b.kind !== 'roof-prop');
  }

  _placeLeader(a, dt) {
    let t = this._pathPoint(a);
    // Walls on the sidewalk line (buildings right at the street): step toward the road centre.
    for (let k = 0; k < 4 && this._blocked(t.x, t.z); k++) {
      a.offsetScale *= 0.6;
      t = this._pathPoint(a);
    }
    if (dt === 0) {
      a.x = t.x; a.z = t.z;
    } else {
      a.x = damp(a.x, t.x, 6, dt);
      a.z = damp(a.z, t.z, 6, dt);
    }
    a.offsetScale = Math.min(1, a.offsetScale + dt * 0.1);
    a.y = this._groundY(a.x, a.z);
    const yaw = Math.atan2(-t.ux, -t.uz);
    a.yaw = dt === 0 ? yaw : a.yaw + wrap(yaw - a.yaw) * Math.min(1, dt * 6);
  }

  _updateGroup(g, dt, threat) {
    const o = this.o, L = g.leader;
    // Flee check for everyone in the group.
    for (const a of g.members) {
      if (threat?.active && a.state !== 'flee' && Math.hypot(a.x - threat.x, a.z - threat.z) < o.fleeRadius) {
        g.chat = Math.min(g.chat ?? 0, 0);
        const away = Math.atan2(a.x - threat.x, a.z - threat.z) + this.rng.range(-0.45, 0.45);
        a.state = 'flee';
        a.fleeT = o.fleeTime;
        a.fleeX = Math.sin(away);
        a.fleeZ = Math.cos(away);
      }
    }

    // Leader: walk the network, or flee / return.
    const talking = g.chat > 0;
    if (L.state === 'flee') this._flee(L, dt);
    else {
      if (L.state !== 'return' && !talking) L.s += L.speed * dt; // path progress pauses while walking back
      while (L.s > L.edge.len) {
        L.s -= L.edge.len;
        const n = this.network.next(L.edge, L.forward, this.rng, isWalkable);
        L.edge = n.edge;
        L.forward = n.forward;
      }
      if (L.state === 'return') {
        const t = this._pathPoint(L);
        if (this._walkTo(L, t.x, t.z, dt) < 0.3) L.state = 'walk';
      } else this._placeLeader(L, dt);
      L.moving = L.speed;
    }

    // Breadcrumbs: the leader's recent positions.
    g.history.push({ t: this.time, x: L.x, z: L.z, yaw: L.yaw });
    while (g.history.length > 2 && this.time - g.history[1].t > o.breadcrumbDelay * 3 + 0.5) g.history.shift();
    if (g.lastYaw != null && dt > 0) g.turnRate = damp(g.turnRate, Math.abs(wrap(L.yaw - g.lastYaw)) / dt, 8, dt);
    g.lastYaw = L.yaw;

    for (const a of g.members) {
      if (a === L) continue;
      if (a.state === 'flee') { this._flee(a, dt); continue; }
      const crumb = this._crumb(g, o.breadcrumbDelay * (a.role === 'trail' ? a.index : 1));
      let tx = crumb.x, tz = crumb.z, tyaw = crumb.yaw;
      if (a.role === 'side') {
        // Side by side, unless turning hard, narrow, or a wall is where the companion would be.
        const rx = Math.cos(L.yaw), rz = -Math.sin(L.yaw); // leader's right
        const sx = L.x + rx * o.sideSpacing, sz = L.z + rz * o.sideSpacing;
        const narrow = PAVED.has(L.edge.road.highway) && L.edge.road.width < o.narrowWidth;
        const squeeze = g.turnRate > o.compressTurnRate || narrow || this._blocked(sx, sz, 0.25);
        g.compress = damp(g.compress, squeeze ? 1 : 0, squeeze ? 6 : 1.5, dt);
        tx = sx + (crumb.x - sx) * g.compress;
        tz = sz + (crumb.z - sz) * g.compress;
        tyaw = L.yaw;
      }
      if (a.state === 'return') {
        if (this._walkTo(a, tx, tz, dt) < 0.3) a.state = 'walk';
      } else {
        a.x = tx;
        a.z = tz;
      }
      a.y = this._groundY(a.x, a.z);
      a.yaw = a.yaw + wrap(tyaw - a.yaw) * Math.min(1, dt * 8);
      a.moving = L.moving;
    }
    if (talking || g.members[0].mode) this._chat(g, dt);
  }

  /** Walks straight toward (tx, tz) a bit faster than normal; returns the remaining distance. */
  _walkTo(a, tx, tz, dt) {
    const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
    const step = Math.min(d, a.speed * 1.6 * dt);
    if (d > 1e-6) {
      a.x += (dx / d) * step;
      a.z += (dz / d) * step;
      a.yaw = a.yaw + wrap(Math.atan2(-dx, -dz) - a.yaw) * Math.min(1, dt * 8);
    }
    a.y = this._groundY(a.x, a.z);
    a.moving = a.speed;
    return d - step;
  }

  /** Breadcrumb `delay` seconds back in the leader's history (interpolated). */
  _crumb(g, delay) {
    const h = g.history, t = this.time - delay;
    if (!h.length) return g.leader;
    if (t <= h[0].t) return h[0];
    for (let i = h.length - 1; i > 0; i--) {
      if (h[i - 1].t <= t) {
        const a = h[i - 1], b = h[i], k = (t - a.t) / Math.max(1e-6, b.t - a.t);
        return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, yaw: a.yaw + wrap(b.yaw - a.yaw) * k };
      }
    }
    return h[h.length - 1];
  }

  _flee(a, dt) {
    const o = this.o;
    a.fleeT -= dt;
    // Double speed at first, easing back toward walking pace as the scare wears off.
    const k = Math.max(0, a.fleeT / o.fleeTime);
    const speed = a.speed * (1 + (o.fleeSpeedFactor - 1) * Math.min(1, k * 1.5));
    const nx = a.x + a.fleeX * speed * dt, nz = a.z + a.fleeZ * speed * dt;
    if (!this._blocked(nx, nz)) {
      a.x = nx;
      a.z = nz;
    } else {
      // Slide along the wall: try the two perpendicular directions.
      const alt = [[a.fleeZ, -a.fleeX], [-a.fleeZ, a.fleeX]].find(([dx, dz]) => !this._blocked(a.x + dx * speed * dt, a.z + dz * speed * dt));
      if (alt) { a.fleeX = alt[0]; a.fleeZ = alt[1]; }
    }
    a.y = this._groundY(a.x, a.z);
    a.yaw = a.yaw + wrap(Math.atan2(-a.fleeX, -a.fleeZ) - a.yaw) * Math.min(1, dt * 10);
    a.moving = speed;
    if (a.fleeT <= 0) a.state = 'return';
  }

  // ------------------------------------------------------------------------------------------
  // Rendering
  // ------------------------------------------------------------------------------------------

  /** Writes the instances within `radius` of the camera. Call once per frame. */
  render(camera, time) {
    const dt = this._drawn === undefined ? 0 : Math.min(0.1, Math.max(0, time - this._drawn));
    this._drawn = time;
    const mesh = this.mesh, walk = mesh.geometry.getAttribute('aWalk'), look = mesh.geometry.getAttribute('aLook');
    const r2 = this.o.radius * this.o.radius;
    const p = camera.position;
    let n = 0;
    this.residents?.begin(camera,time);
    let close=0;
    const riggedAgents = this.rigged ? this.rigged.assign(this.agents, camera) : null;
    for (const a of this.agents) {
      const dx = a.x - p.x, dz = a.z - p.z;
      if (dx * dx + dz * dz > r2) continue;
      if (riggedAgents?.has(a)) continue; // drawn as a rigged model
      if(this.residents?.add(a)){close++; continue;}
      // Agent yaw points the model's -Z along the walk (see _placeLeader); the mannequin and the
      // rigged model face +Z, so turn them half a circle.
      this._q.setFromAxisAngle(this._up, (a.drawYaw ?? a.yaw) + Math.PI);
      this._s.set(a.scale * a.girth, a.scale, a.scale * a.girth);
      this._m.compose(this._v.set(a.x + a.ox, a.y, a.z + a.oz), this._q, this._s);
      mesh.setMatrixAt(n, this._m);
      mesh.setColorAt(n, this._c.setHex(a.color)); // top (instance colour)
      this._c.setHex(a.lower); // bottoms, linear like the instance colour
      look.setXYZW(n, this._c.r, this._c.g, this._c.b, a.skin + Math.floor(a.hair * 4) * 2); // skin 0..1 + hair shade 0/2/4/6
      // Same stride as the close-up models, so nobody breaks step when they change over.
      const v = a.moving / a.scale;
      a.cycle = ((a.cycle ?? a.phase / (Math.PI * 2)) + (dt * v) / strideLength(v, a.scale < 0.8 ? 0.52 : 0.815, a.step ?? a.stride)) % 1;
      walk.setXYZ(n, a.cycle * Math.PI * 2, FIGURE[a.cast] ?? 0, Math.min(0.62, 0.36 * a.moving));
      n++;
    }
    mesh.count = n;
    this.residents?.end();
    this.visible = n + close + (riggedAgents ? riggedAgents.size : 0);
    this.rigged?.update(time);
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    walk.needsUpdate = true;
    look.needsUpdate = true;
  }

  /** Hands the nearest eligible agents to rigged, animated models (see RiggedPedestrians). */
  attachRigged(rigged) {
    this.rigged = rigged;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.customDepthMaterial?.dispose();
    this.residents?.dispose();
    this.rigged?.dispose();
    this.mesh.dispose();
  }
}

// Outline of the far mannequin: 1 bag, 2 long skirt, 4 brimmed hat, 8 long hair or headscarf,
// 16 long coat; 32 the headscarf is cloth, not hair.
const FIGURE = { haredi: 4 + 16, modest: 2 + 8, hijabi: 2 + 8 + 32, girl: 2 + 8, woman: 8, dati: 1, tourist: 1, elder: 1, soldier: 1 };

/**
 * Faceted low-poly mannequin (1.75 m), flat-shaded: head with hair, neck, torso widening to
 * the shoulders, pelvis, two-part legs with shoes, two-part arms with hands.
 *
 * aPart tags the limbs for the vertex-shader swing (1/2 legs pivot at the hips, 3/4 arms at
 * the shoulders). aZone picks the colour: 0 top (instance colour), 1 bottoms, 2 skin,
 * 3 shoes, 4 hair. Per instance, aLook = (bottoms rgb, skin tone 0..1 + 2 * hair shade 0..3).
 * aBag marks the pieces only some people wear (see FIGURE); on everyone else they collapse.
 * aWalk = (phase of the stride, figure bits, swing).
 * A matching depth material applies the same swing, so shadows move with the limbs.
 */
const ZONE = { top: 0, bottom: 1, skin: 2, shoe: 3, hair: 4 };

export function createPedestrianMesh(max) {
  const part = (geo, partId, zone) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    g.deleteAttribute('uv');
    g.computeVertexNormals(); // non-indexed: one normal per face, i.e. faceted
    const n = g.getAttribute('position').count;
    g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(partId), 1));
    g.setAttribute('aZone', new THREE.BufferAttribute(new Float32Array(n).fill(zone), 1));
    return g;
  };
  // Tapered prism from y0 to y1, flattened front-to-back by `depth`.
  const prism = (rBottom, rTop, y0, y1, x, depth = 1, sides = 6) =>
    new THREE.CylinderGeometry(rTop, rBottom, y1 - y0, sides).scale(1, 1, depth).translate(x, (y0 + y1) / 2, 0);

  const limbs = [];
  for (const side of [-1, 1]) {
    const leg = side < 0 ? 1 : 2, arm = side < 0 ? 3 : 4;
    limbs.push(
      part(prism(0.058, 0.075, 0.07, 0.48, side * 0.095), leg, ZONE.bottom), // shin
      part(prism(0.075, 0.098, 0.46, 0.88, side * 0.1), leg, ZONE.bottom), // thigh
      part(new THREE.BoxGeometry(0.1, 0.075, 0.25).translate(side * 0.095, 0.037, 0.035), leg, ZONE.shoe),
      part(prism(0.047, 0.056, 1.14, 1.46, side * 0.235, 1, 5), arm, ZONE.top), // upper arm
      part(prism(0.037, 0.046, 0.88, 1.15, side * 0.24, 1, 5), arm, ZONE.top), // forearm (long sleeves)
      part(new THREE.IcosahedronGeometry(0.045, 0).scale(0.8, 1.1, 0.6).translate(side * 0.24, 0.84, 0), arm, ZONE.skin), // hand
    );
  }
  // Accessories follow the same joint in colour and shadow passes.
  const bags = [
    part(new THREE.BoxGeometry(.15,.29,.31).translate(.31,.56,.01),4,ZONE.top),
    part(new THREE.BoxGeometry(.018,.15,.019).translate(.26,.77,-.067),4,ZONE.top),
    part(new THREE.BoxGeometry(.018,.15,.019).translate(.26,.77,.067),4,ZONE.top),
    part(new THREE.BoxGeometry(.019,.019,.16).translate(.26,.84,0),4,ZONE.top),
  ];
  const extras = [
    [2, part(prism(0.205, 0.15, 0.17, 1.02, 0, 0.82, 6), 0, ZONE.bottom)],
    [3, part(prism(0.152, 0.15, 1.725, 1.737, 0, 1.12, 6), 0, ZONE.shoe)],
    [3, part(prism(0.103, 0.094, 1.73, 1.84, 0, 1.15, 5), 0, ZONE.shoe)],
    [4, part(prism(0.13, 0.105, 1.42, 1.72, 0, 0.8, 4).translate(0, 0, -0.045), 0, ZONE.hair)],
    [5, part(prism(0.2, 0.172, 0.52, 1.02, 0, 0.72, 5), 0, ZONE.top)],
  ];
  const geo = mergeGeometries([
    ...bags,
    ...extras.map((e) => e[1]),
    part(prism(0.15, 0.165, 0.84, 1.0, 0, 0.62), 0, ZONE.bottom), // pelvis
    part(prism(0.155, 0.2, 0.98, 1.4, 0, 0.58), 0, ZONE.top), // torso, widening to the chest
    part(prism(0.2, 0.12, 1.4, 1.5, 0, 0.58), 0, ZONE.top), // shoulders
    part(prism(0.045, 0.045, 1.49, 1.57, 0, 1, 5), 0, ZONE.skin), // neck
    part(new THREE.IcosahedronGeometry(0.108, 1).scale(0.92, 1.12, 1).translate(0, 1.67, 0.005), 0, ZONE.skin), // head
    part(new THREE.SphereGeometry(0.116, 7, 3, 0, Math.PI * 2, 0, Math.PI * 0.45).translate(0, 1.685, -0.008), 0, ZONE.hair),
    ...limbs,
  ], false);
  const bag=new Float32Array(geo.attributes.position.count);
  bag.fill(1,0,bags.reduce((n,g) => n + g.attributes.position.count, 0));
  let from = bags.reduce((n, g) => n + g.attributes.position.count, 0);
  for (const [kind, g] of extras) { const n = g.attributes.position.count; bag.fill(kind, from, from + n); from += n; }
  geo.setAttribute('aBag',new THREE.BufferAttribute(bag,1));
  geo.setAttribute('aWalk', new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aLook', new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage));

  // Shared by the colour and the shadow-depth shaders.
  const SWING_DECL = /* glsl */ `
attribute float aPart;
attribute float aBag;
attribute vec3 aWalk;
vec3 pedSwing(vec3 p, float pivotY, float angle) {
  float c = cos(angle), s = sin(angle);
  p.y -= pivotY;
  p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
  p.y += pivotY;
  return p;
}`;
  const SWING = /* glsl */ `
  {
    float swing = -cos(aWalk.x) * aWalk.z;
    if(aBag>.5){
      if(mod(floor(aWalk.y / exp2(aBag - 1.)), 2.) < .5) transformed=vec3(0.,1.2,0.);
      else if(aBag>1.5) {
        // Cloth below the hips opens with the stride.
        if(aBag<2.5 || aBag>4.5) transformed.z *= 1. + 1.1 * abs(swing) * smoothstep(.95,.3,transformed.y);
      } else {
        vec3 hand=vec3(.24,.84,0.);
        transformed = pedSwing(transformed,.84,swing*.22) + pedSwing(hand,1.46,swing*.8)-hand;
      }
    } else if (aPart > 0.5 && aPart < 2.5) transformed = pedSwing(transformed, 0.86, aPart < 1.5 ? swing : -swing);
    else if (aPart > 2.5) transformed = pedSwing(transformed, 1.46, (aPart < 3.5 ? -swing : swing) * 0.8);
    transformed.y -= abs(cos(aWalk.x)) * aWalk.z * 0.08;
  }`;

  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0, flatShading: true });
  mat.customProgramCacheKey = () => 'pedestrian-v3';
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
${SWING_DECL}
attribute float aZone;
attribute vec4 aLook;
varying float vZone;
varying vec4 vLook;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vZone = aBag>.5 && aBag<1.5 ? 5. : aBag>3.5 && aBag<4.5 && aWalk.y>31.5 ? 6. : aZone;
  vLook = aLook;
${SWING}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vZone;\nvarying vec4 vLook;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  {
    float skinTone = mod(vLook.w, 2.0);
    float hairShade = floor(vLook.w * 0.5) / 3.0;
    vec3 skin = mix(mix(vec3(0.68, 0.44, 0.33), vec3(0.50, 0.29, 0.185), smoothstep(0.0, 0.6, skinTone)), vec3(0.155, 0.076, 0.044), smoothstep(0.72, 1.0, skinTone));
    vec3 hair = mix(vec3(0.02, 0.017, 0.015), vec3(0.16, 0.09, 0.04), hairShade);
    if (vZone > 5.5) diffuseColor.rgb = mix(vec3(.58,.50,.40), vec3(.20,.20,.24), hairShade);
    else if (vZone > 4.5) diffuseColor.rgb = hairShade>.5 ? vec3(.25,.13,.065) : vec3(.05,.095,.12);
    else if (vZone > 3.5) diffuseColor.rgb = hair;
    else if (vZone > 2.5) diffuseColor.rgb = vec3(0.025, 0.022, 0.02); // shoes
    else if (vZone > 1.5) diffuseColor.rgb = skin;
    else if (vZone > 0.5) diffuseColor.rgb = vLook.rgb; // bottoms
  }`);
  };

  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.customProgramCacheKey = () => 'pedestrian-depth-v2';
  depth.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SWING_DECL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWING}`);
  };

  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.customDepthMaterial = depth;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, new THREE.Color(0xffffff)); // allocates instanceColor
  mesh.count = 0;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false; // bounds change every frame; the population is local anyway
  mesh.name = 'Pedestrians';
  mesh.userData.detail = true; // near shadow cascades only
  return mesh;
}
