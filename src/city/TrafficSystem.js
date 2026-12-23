import { tramLine } from './Boulevard.js';
// Street traffic and the Jerusalem Light Rail.
//
// Vehicles (cars, delivery vans) drive on the right-hand lane of the loaded asphalt roads,
// respect one-way streets, keep their distance from the vehicle ahead, slow down at junctions
// and stop for the player. Instanced: one draw call per vehicle type (cars further than
// `detail` metres share one light stand-in), plus one for all
// headlight cones and one for their pools of light on the road (night only).
//
// The light rail (Rakevet Kala) runs on Jaffa Road: its path is chained from the loaded road
// pieces named Jaffa, rails are laid along it, and an articulated five-module tram cruises
// back and forth with smooth acceleration, slowing through junctions and dwelling at stops.
// The tram is solid: its modules are collision boxes, updated every frame.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from './random.js';
import { busGeometry, farCarGeometry, hatchGeometry, sedanGeometry, tramCabGeometry, tramMidGeometry, vanGeometry } from './VehicleKit.js';

export const DEFAULT_TRAFFIC_OPTIONS = Object.freeze({
  maxVehicles: 40,
  radius: 260, // vehicles exist within this distance of the camera
  density: 1 / 70, // vehicles per meter of drivable lane nearby
  vanShare: 0.2,
  taxiShare: 0.14, // of the cars: white sedans with a roof sign
  busShare: 0.16, // on the larger streets
  detail: 55, // m: full models up to here
  spacing: 7, // m bumper to bumper when stopped
  headway: 1.4, // s
  accel: 2.2,
  brake: 5,
  junctionSpeed: 5, // m/s through junctions
  seed: 'traffic',
});

const SPEED = { motorway: 22, trunk: 18, primary: 14, secondary: 13, tertiary: 11, unclassified: 9, residential: 8, living_street: 4, service: 5, busway: 11, road: 8 };
const LINK = /_link$/;
const DRIVABLE = new Set([...Object.keys(SPEED), 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']);
export const isDrivable = (edge) => DRIVABLE.has(edge.road.highway) && edge.road.surface === 'asphalt';
const speedLimit = (road) => SPEED[road.highway] ?? (LINK.test(road.highway) ? 9 : 7);
/** Can this edge be driven in this direction (one-way streets)? */
const allowed = (edge, forward) => !edge.road.oneway || (edge.road.oneway > 0) === forward;

// What is parked and driven here: mostly white and silver, sun-faded, a few quiet colours.
const CAR_COLORS = [0xe4e2dc, 0xdcdad3, 0xe8e6e0, 0xb4b7b9, 0x9b9fa2, 0x6f7478, 0x2b2d30, 0x47566a, 0x7c3a34, 0xa99a7e, 0x59655a, 0x8aa0ad];
const VAN_COLORS = [0xe4e2dc, 0xdedbd2, 0x5b6b80, 0xb9bcbd];
const BUS_ROADS = /^(trunk|primary|secondary|tertiary|busway)/;
/** Length in metres and wheel radius by type. */
export const VEHICLE_SIZE = Object.freeze({ hatch: 3.95, sedan: 4.5, van: 5.3, bus: 11.1 });
/** Added to the instance colour of taxis; the shader reads it as "show the sign" and removes it. */
const TAXI = 2;
const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class TrafficSystem {
  /**
   * @param {object} p
   * @param {import('./CityCollision.js').CityCollisionWorld} p.collision
   * @param {{uNight:{value:number}}} p.uniforms
   * @param {Partial<typeof DEFAULT_TRAFFIC_OPTIONS>} [p.options]
   */
  /** @param {{ collision, uniforms, environment?: THREE.Texture | null, options? }} p  environment: reflection map for the steel rails */
  constructor({ collision, uniforms, environment = null, options = {} }) {
    this.environment = environment;
    this.o = { ...DEFAULT_TRAFFIC_OPTIONS, ...options };
    this.collision = collision;
    this.uniforms = uniforms;
    this.rng = createRng(this.o.seed);
    this.lookRng = createRng(`${this.o.seed}/look`); // looks never change how anyone drives
    this.network = null;
    this.driveEdges = [];
    this.vehicles = [];
    this.rail = null;
    this.group = new THREE.Group();
    this.group.name = 'Traffic';
    this._built = false;
    this._tmp = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'YXZ'), v: new THREE.Vector3(), s: new THREE.Vector3(), c: new THREE.Color() };
  }

  get count() {
    return this.vehicles.length;
  }

  setNetwork(network) {
    this.network = network;
    this.driveEdges = network ? network.edges.filter(isDrivable) : [];
    // Vehicles carry on along the same road in the new network; ones on unloaded roads go.
    this.vehicles = this.vehicles.filter((v) => {
      const e = network?.match(v.edge);
      if (e) v.edge = e;
      return !!e;
    });
    this._setRail(network);
  }

  // ------------------------------------------------------------------------------------------
  // Vehicles
  // ------------------------------------------------------------------------------------------

  update(dt, center, player = null) {
    const o = this.o;
    this.vehicles = this.vehicles.filter((v) => Math.hypot(v.x - center.x, v.z - center.z) < o.radius * 1.15);
    if (this.network && this.driveEdges.length) {
      const want = Math.min(o.maxVehicles, Math.round(this._lengthNear(center) * o.density));
      for (let t = 0; t < 4 && this.vehicles.length < want; t++) this._spawn(center);
    }
    // Leader lookup: vehicles per (edge, direction), ordered by progress.
    const lanes = new Map();
    for (const v of this.vehicles) {
      const k = `${v.edge.id}:${v.forward}`;
      if (!lanes.has(k)) lanes.set(k, []);
      lanes.get(k).push(v);
    }
    for (const list of lanes.values()) list.sort((a, b) => a.s - b.s);
    for (const v of this.vehicles) this._drive(v, dt, lanes, player);
    this.vehicles = this.vehicles.filter((v) => !v.dead);
    this.rail?.update(dt, this.collision, player);
  }

  _lengthNear(center) {
    if (this._len && Math.hypot(center.x - this._len.x, center.z - this._len.z) < 30) return this._len.len;
    let len = 0;
    const r = this.o.radius;
    for (const e of this.driveEdges) {
      const mx = (e.a.x + e.b.x) / 2, mz = (e.a.z + e.b.z) / 2;
      if (Math.hypot(mx - center.x, mz - center.z) < r) len += e.len * (e.road.oneway ? 1 : 2);
    }
    this._len = { x: center.x, z: center.z, len };
    return len;
  }

  _spawn(center) {
    const rng = this.rng;
    const edge = this.network.randomEdge(rng, { filter: null, x: center.x, z: center.z, rMin: this.vehicles.length ? 60 : 0, rMax: this.o.radius, tries: 30 });
    if (!edge || !isDrivable(edge)) return;
    let forward = rng.chance(0.5);
    if (!allowed(edge, forward)) forward = !forward;
    const s = rng.range(0, edge.len);
    // Keep a gap from anyone already on this lane.
    if (this.vehicles.some((v) => v.edge === edge && v.forward === forward && Math.abs(v.s - s) < 15)) return;
    const van = rng.chance(this.o.vanShare);
    const limit = speedLimit(edge.road);
    const look = this.lookRng;
    const bus = look.chance(this.o.busShare) && BUS_ROADS.test(edge.road.highway) && !this.vehicles.some((v) => v.type === 'bus' && Math.hypot(v.x - center.x, v.z - center.z) < 90);
    const taxi = !van && !bus && look.chance(this.o.taxiShare);
    const type = bus ? 'bus' : van ? 'van' : taxi || look.chance(0.42) ? 'sedan' : 'hatch';
    const v = {
      type, edge, forward, s, taxi,
      speed: limit * 0.7, cruise: limit * rng.range(0.85, 1.05),
      color: van ? rng.pick(VAN_COLORS) : rng.pick(CAR_COLORS),
      length: VEHICLE_SIZE[type], x: 0, y: 0, z: 0, yaw: 0, pitch: 0,
    };
    if (taxi) v.color = 0xe6e4de;
    this._place(v, 0);
    this.vehicles.push(v);
  }

  /** Right-hand lane position for a vehicle on its edge. */
  _place(v, dt) {
    const p = this.network.pointOn(v.edge, v.forward, v.s);
    const lane = v.edge.road.oneway ? 0 : Math.min(3.2, v.edge.road.width / 4);
    const x = p.x - p.uz * lane, z = p.z + p.ux * lane; // right of the travel direction
    if (dt === 0) { v.x = x; v.z = z; } else { v.x = damp(v.x, x, 10, dt); v.z = damp(v.z, z, 10, dt); }
    const yaw = Math.atan2(-p.ux, -p.uz);
    v.yaw = dt === 0 ? yaw : v.yaw + wrap(yaw - v.yaw) * Math.min(1, dt * 7);
    const h = (xx, zz) => this.collision.terrainHeight(xx, zz);
    const half = v.length / 2;
    const yf = h(v.x - Math.sin(v.yaw) * half, v.z - Math.cos(v.yaw) * half), yb = h(v.x + Math.sin(v.yaw) * half, v.z + Math.cos(v.yaw) * half);
    v.y = (yf + yb) / 2 + 0.06;
    v.pitch = Math.atan2(yf - yb, v.length);
  }

  _drive(v, dt, lanes, player) {
    const o = this.o;
    // Target speed: road limit, less near a junction, less behind a slower vehicle, zero for the player.
    let target = v.cruise;
    const toEnd = v.edge.len - v.s;
    const node = v.forward ? v.edge.b : v.edge.a;
    if (node.edges.length > 2 && toEnd < 25) target = Math.min(target, o.junctionSpeed + (toEnd / 25) * (v.cruise - o.junctionSpeed));
    const list = lanes.get(`${v.edge.id}:${v.forward}`);
    const i = list.indexOf(v);
    const ahead = list[i + 1];
    if (ahead) {
      const gap = ahead.s - v.s - ahead.length;
      target = Math.min(target, Math.max(0, (gap - o.spacing + 2) / o.headway));
    }
    if (player) {
      const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
      const dx = player.x - v.x, dz = player.z - v.z;
      const along = dx * fx + dz * fz, across = Math.abs(dx * fz - dz * fx);
      if (along > 0 && along < 14 && across < 2.2 && Math.abs(player.y - v.y) < 3) target = Math.min(target, Math.max(0, (along - 4) * 0.6));
    }
    v.speed = target > v.speed ? Math.min(target, v.speed + o.accel * dt) : Math.max(target, v.speed - o.brake * dt);
    v.s += v.speed * dt;
    while (v.s > v.edge.len) {
      v.s -= v.edge.len;
      // Only exits that are drivable in the direction we'd leave the junction by.
      const node = v.forward ? v.edge.b : v.edge.a;
      const n = this.network.next(v.edge, v.forward, this.rng, (e) => isDrivable(e) && allowed(e, e.a === node));
      if (!allowed(n.edge, n.forward)) {
        v.dead = true; // dead end of a one-way street: leave the simulation (another car spawns)
        return;
      }
      v.edge = n.edge;
      v.forward = n.forward;
      v.cruise = speedLimit(v.edge.road) * this.rng.range(0.85, 1.05);
    }
    this._place(v, dt);
  }

  // ------------------------------------------------------------------------------------------
  // Light rail
  // ------------------------------------------------------------------------------------------

  _setRail(network) {
    const path = network ? jaffaPath(network) : null;
    const key = path ? `${path.points.length}:${path.length.toFixed(1)}` : null;
    if (key === this._railKey) return;
    this._railKey = key;
    const old = this.rail;
    if (old) {
      old.dispose(this.collision);
      this.group.remove(old.group);
      this.rail = null;
    }
    if (path && path.length > 150) {
      this.rail = new LightRail(path, { terrain: (x, z) => this.collision.terrainHeight(x, z), uniforms: this.uniforms, environment: this.environment });
      if (old) this.rail.continueFrom(old);
      this.group.add(this.rail.group);
    }
  }

  // ------------------------------------------------------------------------------------------
  // Rendering
  // ------------------------------------------------------------------------------------------

  _buildMeshes() {
    this._built = true;
    const max = this.o.maxVehicles;
    const mat = vehicleMaterial(this.uniforms);
    this.meshes = {
      hatch: new THREE.InstancedMesh(hatchGeometry(), mat, max),
      sedan: new THREE.InstancedMesh(sedanGeometry(), mat, max),
      van: new THREE.InstancedMesh(vanGeometry(), mat, max),
      bus: new THREE.InstancedMesh(busGeometry(), mat, max),
      far: new THREE.InstancedMesh(farCarGeometry(), mat, max),
    };
    for (const [name, m] of Object.entries(this.meshes)) {
      m.name = `Vehicles(${name})`;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.setColorAt(0, new THREE.Color(0xffffff));
      m.count = 0;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.userData.detail = true;
      this.group.add(m);
    }
    const cones = headlightConeGeometry();
    this.cones = new THREE.InstancedMesh(cones, headlightMaterial(this.uniforms), max);
    this.cones.name = 'HeadlightCones';
    this.cones.frustumCulled = false;
    this.cones.count = 0;
    this.group.add(this.cones);
    this.pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), null, max);
    this.pools.name = 'HeadlightPools';
    this.pools.frustumCulled = false;
    this.pools.count = 0;
    this.pools.setColorAt(0, new THREE.Color(0xffffff));
    this.group.add(this.pools);
  }

  /** Sets the headlight pool material (shared light-pool shader from the city materials). */
  setPoolMaterial(material) {
    if (!this._built) this._buildMeshes();
    this.pools.material = material;
  }

  render(camera) {
    if (!this._built) this._buildMeshes();
    const t = this._tmp;
    const n = { hatch: 0, sedan: 0, van: 0, bus: 0, far: 0 };
    const near2 = this.o.detail ** 2, cam = camera?.position;
    let cones = 0;
    const night = this.uniforms.uNight.value;
    for (const v of this.vehicles) {
      const far = v.type !== 'bus' && cam && (v.x - cam.x) ** 2 + (v.y - cam.y) ** 2 + (v.z - cam.z) ** 2 > near2 * (v.far ? 0.85 : 1);
      v.far = far;
      const type = far ? 'far' : v.type, mesh = this.meshes[type];
      t.q.setFromEuler(t.e.set(v.pitch, v.yaw, 0));
      t.m.compose(t.v.set(v.x, v.y, v.z), t.q, far ? t.s.set(1, v.type === 'van' ? 1.38 : 1, v.length / 4.2) : t.s.set(1, 1, 1));
      mesh.setMatrixAt(n[type], t.m);
      t.c.setHex(v.color);
      if (v.taxi) t.c.addScalar(TAXI);
      mesh.setColorAt(n[type], t.c);
      n[type]++;
      if (night > 0.02 && this.pools.material) {
        t.m.compose(t.v.set(v.x - Math.sin(v.yaw) * (v.length / 2 - 2.15), v.y, v.z - Math.cos(v.yaw) * (v.length / 2 - 2.15)), t.q, t.s.set(1, 1, 1));
        this.cones.setMatrixAt(cones, t.m);
        // Light pool on the road ahead, stretched along the travel direction.
        const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
        t.m.compose(t.v.set(v.x + fx * (v.length / 2 + 6), v.y + 0.05, v.z + fz * (v.length / 2 + 6)), t.q.setFromEuler(t.e.set(0, v.yaw, 0)), t.s.set(6, 1, 11));
        this.pools.setMatrixAt(cones, t.m);
        this.pools.setColorAt(cones, t.c.setHex(0xfff2d8));
        cones++;
      }
    }
    for (const [type, mesh] of Object.entries(this.meshes)) {
      mesh.count = n[type];
      mesh.visible = n[type] > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
    this.cones.count = cones;
    this.cones.visible = this.pools.visible = cones > 0;
    this.cones.instanceMatrix.needsUpdate = true;
    this.pools.count = cones;
    this.pools.instanceMatrix.needsUpdate = true;
    if (this.pools.instanceColor) this.pools.instanceColor.needsUpdate = true;
    this.rail?.render();
  }

  dispose() {
    this.rail?.dispose(this.collision);
    this.group.traverse((o) => {
      if (o.isMesh) {
        o.geometry.dispose();
        if (o.material !== this.pools?.material) o.material?.dispose?.();
      }
    });
  }
}

// -------------------------------------------------------------------------------------------------
// Light rail
// -------------------------------------------------------------------------------------------------

const JAFFA = /jaffa|yafo|יפו/i;

/**
 * The longest chain of loaded road pieces named Jaffa (Road / Street / יפו), as a polyline
 * with cumulative lengths and the distances of junctions along it.
 */
export function jaffaPath(network) {
  const edges = network.edges.filter((e) => JAFFA.test(`${e.road.name ?? ''} ${e.road.nameLocal ?? ''}`));
  if (!edges.length) return null;
  const inSet = new Set(edges);
  const deg = (node) => node.edges.filter((e) => inSet.has(e)).length;
  const walk = (start) => {
    const seen = new Set();
    const pts = [start];
    let node = start, prevDir = null;
    for (;;) {
      // Continue along the Jaffa edge that goes the most straight on.
      let best = null, bestDot = -Infinity;
      for (const e of node.edges) {
        if (!inSet.has(e) || seen.has(e)) continue;
        const other = e.a === node ? e.b : e.a;
        const dx = other.x - node.x, dz = other.z - node.z, l = Math.hypot(dx, dz) || 1;
        const dot = prevDir ? (dx * prevDir[0] + dz * prevDir[1]) / l : 0;
        if (dot > bestDot) { bestDot = dot; best = { e, other, dir: [dx / l, dz / l] }; }
      }
      if (!best || (prevDir && bestDot < -0.2)) break;
      seen.add(best.e);
      pts.push(best.other);
      prevDir = best.dir;
      node = best.other;
    }
    return pts;
  };
  const ends = [...new Set(edges.flatMap((e) => [e.a, e.b]))].filter((n) => deg(n) === 1);
  let best = null;
  for (const start of ends.length ? ends : [edges[0].a]) {
    const nodes = walk(start);
    const points = [], cum = [0], junctions = [];
    for (let i = 0; i < nodes.length; i++) {
      points.push(nodes[i].x, nodes[i].z);
      if (i) cum.push(cum[i - 1] + Math.hypot(nodes[i].x - nodes[i - 1].x, nodes[i].z - nodes[i - 1].z));
      if (i && i < nodes.length - 1 && nodes[i].edges.length > 2) junctions.push(cum[i]);
    }
    const length = cum[cum.length - 1];
    if (!best || length > best.length) best = { points, cum, length, junctions };
  }
  return best;
}

class LightRail {
  constructor(path, { terrain, uniforms, environment = null, modules = 5 }) {
    this.path = path;
    this.terrain = terrain;
    this.modules = modules;
    this.moduleLength = 6.6;
    this.gap = 0.5;
    this.trainLength = modules * this.moduleLength + (modules - 1) * this.gap;
    this.s = Math.min(path.length / 2, path.length - 1);
    this.dir = 1;
    this.speed = 0;
    this.dwell = 4;
    this.maxSpeed = 11; // 40 km/h in the city
    this.accel = 0.9;
    this.decel = 1.1;
    // Stops every ~350 m, plus both ends.
    this.stops = [];
    for (let d = 175; d < path.length - 20; d += 350) this.stops.push(d);
    this.group = new THREE.Group();
    this.group.name = 'LightRail';
    // Three instanced meshes share one material: the leading cab (white lamps), the trailing cab
    // (red lamps, turned round) and the passenger modules in between.
    const paint = vehicleMaterial(uniforms);
    this.head = new THREE.InstancedMesh(tramCabGeometry(false), paint, 1);
    this.tail = new THREE.InstancedMesh(tramCabGeometry(true), paint, 1);
    this.mid = new THREE.InstancedMesh(tramMidGeometry(), paint, Math.max(1, modules - 2));
    this.head.name = 'LightRail(head)';
    this.tail.name = 'LightRail(tail)';
    this.mid.name = 'LightRail(tram)';
    this.trams = [this.head, this.tail, this.mid];
    for (const m of this.trams) {
      m.frustumCulled = false;
      m.castShadow = true;
      m.receiveShadow = true;
    }
    this.head.count = 1;
    this.tail.count = modules > 1 ? 1 : 0;
    this.mid.count = Math.max(0, modules - 2);
    const rails=railGeometry(path,terrain);
    const tint=new THREE.Color(0xa4a8ad);
    const colors=new Float32Array(rails.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3) tint.toArray(colors,i);
    rails.setAttribute('color',new THREE.BufferAttribute(colors,3));
    const wire=tramLine(path.length,d=>this.at(d),terrain);
    const infrastructure=mergeGeometries([rails,wire],false);
    rails.dispose();
    wire.dispose();
    this.rails = new THREE.Mesh(infrastructure, new THREE.MeshStandardMaterial({
      vertexColors:true, metalness: 0.85, roughness: 0.25,
      // Polished steel shows what it reflects: its own env map at full strength (the scene-wide
      // environment is kept dim for the stone), so the rail heads catch the sky and sun glints.
      envMap: environment, envMapIntensity: 1,
    }));
    this.rails.name = 'LightRail(rails)';
    this.rails.receiveShadow = true;
    this.group.add(...this.trams, this.rails);
    this._tmp = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'YXZ'), v: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1) };
    this.boxes = [];
  }

  /** Point and direction at distance d along the path. */
  at(d) {
    const { points, cum } = this.path;
    d = Math.max(0, Math.min(this.path.length, d));
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= d) lo = mid; else hi = mid;
    }
    const seg = Math.max(1e-6, cum[hi] - cum[lo]), t = (d - cum[lo]) / seg;
    const ax = points[lo * 2], az = points[lo * 2 + 1], bx = points[hi * 2], bz = points[hi * 2 + 1];
    return { x: ax + (bx - ax) * t, z: az + (bz - az) * t };
  }

  /** Distance along the path of the point nearest (x, z), and how far off the track that point is. */
  project(x, z) {
    const { points, cum } = this.path;
    let best = { d: 0, off: Infinity };
    for (let i = 0; i + 1 < cum.length; i++) {
      const ax = points[i * 2], az = points[i * 2 + 1], bx = points[i * 2 + 2], bz = points[i * 2 + 3];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      const off = Math.hypot(ax + dx * t - x, az + dz * t - z);
      if (off < best.off) best = { d: cum[i] + t * (cum[i + 1] - cum[i]), off };
    }
    return best;
  }

  /** Takes over the position, direction and speed of the train on an older copy of the track. */
  continueFrom(old) {
    const head = old.at(old.s), tail = old.at(old.s - old.dir * old.trainLength);
    const h = this.project(head.x, head.z), t = this.project(tail.x, tail.z);
    if (h.off > 5 || t.off > 5) return; // the track changed under the train: keep the default
    this.dir = h.d >= t.d ? 1 : -1;
    this.s = h.d;
    this.speed = old.speed;
    this.dwell = old.dwell;
  }

  update(dt, collision, player = null) {
    const p = this.path;
    const front = this.s; // s is the leading end in the travel direction
    if (this.dwell > 0) {
      this.dwell -= dt;
      this.speed = 0;
    } else {
      // Speed limit from the next constraints ahead: stops (0), junctions (4 m/s), path end (0).
      const ahead = (d) => (this.dir > 0 ? d - front : front - d);
      let limit = this.maxSpeed;
      const brakeTo = (dist, v) => Math.sqrt(v * v + 2 * this.decel * Math.max(0, dist));
      for (const j of p.junctions) { const d = ahead(j); if (d > 0 && d < 120) limit = Math.min(limit, brakeTo(d - 5, 4)); }
      let nextStop = null;
      for (const st of [...this.stops, this.dir > 0 ? p.length - 2 : 2]) {
        const d = ahead(st);
        if (d > 0.3 && (nextStop === null || d < nextStop)) nextStop = d;
      }
      if (nextStop !== null) limit = Math.min(limit, brakeTo(nextStop - 0.3, 0));
      // Someone on the track ahead: stop short of them.
      if (player) {
        const pr = this.project(player.x, player.z);
        const d = ahead(pr.d);
        if (pr.off < 2.6 && d > -1 && d < 60 && Math.abs(player.y - this.terrain(player.x, player.z)) < 3) limit = Math.min(limit, brakeTo(d - 6, 0));
      }
      this.speed = limit > this.speed ? Math.min(limit, this.speed + this.accel * dt) : Math.max(limit, this.speed - this.decel * 1.6 * dt);
      this.s += this.dir * this.speed * dt;
      if (nextStop !== null && nextStop < 0.6 && this.speed < 0.4) {
        this.dwell = 10;
        this.speed = 0;
        if (this.dir > 0 ? this.s > p.length - 4 : this.s < 4) {
          // Terminus: the driver changes ends, so the leading end is now the other end of the train.
          this.s -= this.dir * this.trainLength;
          this.dir = -this.dir;
        }
        this.s += this.dir * 1.2; // move past the stop marker
      }
    }
    // The whole train stays on the track: leading end in [trainLength, length] going up the path,
    // [0, length - trainLength] going down.
    this.s = this.dir > 0 ? Math.max(this.trainLength, Math.min(p.length, this.s)) : Math.max(0, Math.min(p.length - this.trainLength, this.s));
    this._layout(collision);
  }

  _layout(collision) {
    // Module k spans [s - dir*(k*(L+gap)), ... - dir*L] along the path (articulated: each
    // module's ends sit on the track, so the train bends through curves).
    const t = this._tmp;
    collision.removeGroup('tram');
    this.poses = [];
    for (let k = 0; k < this.modules; k++) {
      const d0 = this.s - this.dir * k * (this.moduleLength + this.gap);
      const d1 = d0 - this.dir * this.moduleLength;
      const a = this.at(d0), b = this.at(d1);
      const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
      const ya = this.terrain(a.x, a.z), yb = this.terrain(b.x, b.z);
      const yaw = Math.atan2(-(a.x - b.x), -(a.z - b.z));
      const pitch = Math.atan2(ya - yb, this.moduleLength);
      this.poses.push({ x, y: (ya + yb) / 2 + 0.12, z, yaw, pitch });
      const hw = 1.3;
      collision.add({ minX: Math.min(a.x, b.x) - hw, maxX: Math.max(a.x, b.x) + hw, minZ: Math.min(a.z, b.z) - hw, maxZ: Math.max(a.z, b.z) + hw, minY: Math.min(ya, yb) + 0.3, maxY: Math.max(ya, yb) + 3.4, kind: 'tram', ref: 'light-rail' }, 'tram');
    }
  }

  render() {
    const t = this._tmp;
    const last = this.modules - 1;
    (this.poses ?? []).forEach((p, k) => {
      const rear = k === last && last > 0; // the trailing cab faces the other way
      t.q.setFromEuler(rear ? t.e.set(-p.pitch, p.yaw + Math.PI, 0) : t.e.set(p.pitch, p.yaw, 0));
      t.m.compose(t.v.set(p.x, p.y, p.z), t.q, t.s);
      (k === 0 ? this.head : rear ? this.tail : this.mid).setMatrixAt(rear || k === 0 ? 0 : k - 1, t.m);
    });
    for (const m of this.trams) m.instanceMatrix.needsUpdate = true;
  }

  dispose(collision) {
    collision.removeGroup('tram');
    for (const m of this.trams) m.geometry.dispose();
    this.head.material.dispose();
    this.rails.geometry.dispose();
    this.rails.material.dispose();
  }
}

// -------------------------------------------------------------------------------------------------
// Geometry and materials
// -------------------------------------------------------------------------------------------------

// Rail profile: the head stands RAIL_HEIGHT above the asphalt (+0.06 m over the terrain) and
// its base sinks just below it, so there is no gap at the road surface.
const RAIL_GAUGE_HALF = 0.7175; // 1435 mm standard gauge
const RAIL_HEAD = 0.072; // head width, m
const RAIL_BASE_Y = 0.055, RAIL_HEIGHT = 0.045;

/**
 * Two steel rails (1435 mm gauge) along the path: solid bars with a top and two side faces,
 * draped on the terrain in steps of at most 4 m. Faces are wound outward with flat normals,
 * so the polished top catches sun glints.
 */
export function railGeometry(path, terrain) {
  const pos = [], nrm = [];
  const tri = (a, b, c, n) => {
    // Wind so that (b - a) x (c - a) points along n.
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    if ((uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0) [b, c] = [c, b];
    pos.push(...a, ...b, ...c);
    for (let k = 0; k < 3; k++) nrm.push(...n);
  };
  const quad = (a, b, c, d, n) => {
    tri(a, b, c, n);
    tri(a, c, d, n);
  };
  const p = path.points;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 1e-3) continue;
    const steps = Math.max(1, Math.ceil(len / 4));
    const nx = -(bz - az) / len, nz = (bx - ax) / len;
    for (const off of [-RAIL_GAUGE_HALF, RAIL_GAUGE_HALF]) {
      for (let k = 0; k < steps; k++) {
        const t0 = k / steps, t1 = (k + 1) / steps;
        // Corner of the bar: side -1 / +1 across it, top or bottom.
        const q = (t, side, top) => {
          const x = ax + (bx - ax) * t + nx * (off + side * RAIL_HEAD / 2), z = az + (bz - az) * t + nz * (off + side * RAIL_HEAD / 2);
          return [x, terrain(x, z) + RAIL_BASE_Y + (top ? RAIL_HEIGHT : 0), z];
        };
        quad(q(t0, -1, true), q(t1, -1, true), q(t1, 1, true), q(t0, 1, true), [0, 1, 0]);
        quad(q(t0, -1, false), q(t1, -1, false), q(t1, -1, true), q(t0, -1, true), [-nx, 0, -nz]);
        quad(q(t0, 1, false), q(t1, 1, false), q(t1, 1, true), q(t0, 1, true), [nx, 0, nz]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  return g;
}

/** Two long narrow cones ahead of the headlights (additive, night only). */
function headlightConeGeometry() {
  const cone = (x) => new THREE.ConeGeometry(1.6, 9, 12, 1, true).translate(0, -4.5, 0).rotateX(-Math.PI / 2).translate(x, 0.72, -2.2);
  const g = mergeGeometries([cone(-0.6), cone(0.6)], false);
  const pos = g.getAttribute('position');
  const fade = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) fade[i] = Math.min(1, Math.max(0, (pos.getZ(i) + 2.2) / -9)); // 0 at the lamp, 1 at the tip
  g.setAttribute('aFade', new THREE.BufferAttribute(fade, 1));
  return g;
}

function headlightMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: { uNight: uniforms.uNight },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aFade;
      varying float vFade;
      void main() {
        vFade = aFade;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      varying float vFade;
      void main() {
        float a = pow(1.0 - vFade, 2.0) * 0.12 * uNight;
        gl_FragColor = vec4(vec3(1.0, 0.93, 0.78) * a, 1.0);
      }`,
  });
}

/** Geometry builders by vehicle type. */
export const VEHICLE_GEOMETRY = { hatch: hatchGeometry, sedan: sedanGeometry, van: vanGeometry, bus: busGeometry, far: farCarGeometry, tramCab: () => tramCabGeometry(false), tramTail: () => tramCabGeometry(true), tramMid: tramMidGeometry };

/**
 * Vehicle paint: vertex colour x instance colour on body panels only (aMat.x = 0), roughness / metalness
 * from the vertex (aMat.zw); head / tail lights and lit windows glow at night (aMat.y). Road dust gathers
 * low on the doors and on flat tops, more on some cars than on others.
 */
export function vehicleMaterial(uniforms) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.45 });
  mat.customProgramCacheKey = () => 'vehicle-v3';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = uniforms.uNight;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aMat;\nvarying vec4 vMat;\nvarying vec4 vShell;')
      .replace('#include <color_vertex>', `#include <color_vertex>
  vShell = vec4(position, 0.4);
#ifdef USE_INSTANCING_COLOR
  {
    vec3 paint = instanceColor.xyz;
    if (paint.r > ${(TAXI - 0.5).toFixed(1)}) paint -= ${TAXI.toFixed(1)};
    vShell.w = fract(dot(paint, vec3(7.13, 3.7, 11.9)));
    vColor.xyz = aMat.x > 0.5 ? color.xyz : color.xyz * paint; // only the paint takes the instance colour
  }
#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vMat = vec4(aMat.y, aMat.z / 255.0, aMat.w / 255.0, aMat.x);
#ifdef USE_INSTANCING_COLOR
  if (aMat.x > 6.5 && instanceColor.r < ${(TAXI - 0.5).toFixed(1)}) transformed = vec3(0.0, 0.6, 0.0); // no sign on private cars
#endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;\nvarying vec4 vMat;\nvarying vec4 vShell;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = vMat.y;
  {
    vec3 upward = normalize(cross(dFdx(vShell.xyz), dFdy(vShell.xyz)));
    float patchy = 0.5 + 0.5 * sin(vShell.z * 3.1 + 2.0 * sin(vShell.x * 4.0)) * sin(vShell.y * 9.0 + vShell.z * 1.7);
    float dust = (0.62 * smoothstep(0.85, 0.2, vShell.y) + 0.20 * smoothstep(0.75, 1.0, abs(upward.y))) * (0.55 + 0.45 * patchy) * (0.35 + 0.65 * vShell.w);
    if (vMat.w > 2.5 && vMat.w < 3.5) dust = 0.0;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.44, 0.36, 0.265), dust * (vMat.w > 1.5 && vMat.w < 2.5 ? 0.10 : vMat.w > 0.5 && vMat.w < 5.5 ? 0.16 : 0.5));
    roughnessFactor = mix(roughnessFactor, 0.85, dust * 0.8);
  }`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = vMat.z;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (vMat.x > 0.5 && vMat.x < 1.5) totalEmissiveRadiance += vec3(1.0, 0.95, 0.85) * (0.06 + 4.0 * uNight);
else if (vMat.x > 1.5 && vMat.x < 2.5) totalEmissiveRadiance += vec3(1.0, 0.05, 0.03) * (0.10 + 2.4 * uNight);
else if (vMat.x > 2.5) totalEmissiveRadiance += vec3(1.0, 0.85, 0.6) * (vMat.w > 1.5 && vMat.w < 2.5 ? 0.34 : 0.9) * uNight;`);
  };
  return mat;
}
