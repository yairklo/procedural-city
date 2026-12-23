// The player character: the rigged model (public/models/character.glb) driven by the
// controller's snapshot and events. Same interface as PlayerProxy (`object3D`,
// `update(snapshot, dt)`), so it drops in for the capsule stand-in once loaded.
//
// Asset facts: metres, Y-up, faces +Z, feet at y = 0. Five clips: idle, run (in place, 4.4 m/s),
// jump (crouch, peak at 0.8 s, land at 1.05 s; it lifts the hips itself), glide and fall (prone,
// hips ~1 m up). Meshopt-compressed.
//
// Each frame:
//   1. the clips are mixed with weights and times set by hand (the run by gait phase, the jump by
//      vertical speed), so nothing drifts out of step with the physics;
//   2. body layers on top: walk, breathing, glances, leaning, landing, banking (this file);
//   3. on the ground both legs are solved to foot targets whose stride matches the ground speed,
//      and a planted foot stays where it landed, on slopes and curbs too;
//   4. the tallit is simulated as cloth (TallitCloth.js).

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { CharacterRig } from './CharacterRig.js';
import { TallitCloth } from './TallitCloth.js';
import { dressCharacter } from './CharacterMaterials.js';
import { clamp, damp, gaitAt, jumpClipTime, landingKick, lerp, RUN_CLIP_STRIDE, smoothstep, Spring, walkFoot, wrapAngle } from './CharacterGait.js';

const HIP_HEIGHT = 1.0; // glide / fall bodies pivot around the hips
const RUN_CLIP_LENGTH = 0.7, RUN_CLIP_LEFT_DOWN = 0.262; // s; when the left ball touches down in the run clip
const STAND_TIME = 2.6; // calm moment of the idle clip: the base for standing and walking
const SOLE = 0.013; // height of the toe joint when the shoe is flat
const TAU = Math.PI * 2;

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler();

/** Picks the clip for a controller state. Pure, so it can be tested without a model. */
export function chooseClip(s, { sinceJump = Infinity, mantle = false } = {}) {
  if (s.state === 'glide') return 'glide';
  if (s.state === 'mantle' || mantle) return 'jump';
  if (s.state === 'air') {
    // Right after a jump: the jump clip until it runs out or we drop fast; else free fall.
    if (s.velocity.y > 0 || (sinceJump < 1.0 && s.velocity.y > -8)) return 'jump';
    return s.velocity.y < -5 ? 'fall' : sinceJump < 1.4 ? 'jump' : 'fall';
  }
  return s.horizontalSpeed > 0.6 ? 'run' : 'idle';
}

/** Smooth, never-repeating wander in -1..1. */
const wander = (t, seed) => (Math.sin(t * 0.37 + seed) + Math.sin(t * 0.61 + seed * 2.3) + Math.sin(t * 0.23 + seed * 4.1)) / 3;

export class CharacterModel {
  constructor() {
    this.object3D = new THREE.Group();
    this.object3D.name = 'Character';
    // Lean / bank pivot at hip height (the glide pose tilts with the flight path).
    this.pivot = new THREE.Group();
    this.pivot.position.y = HIP_HEIGHT;
    this.object3D.add(this.pivot);
    this.loaded = false;
    this.mixer = null;
    this.actions = {};
    this.weights = {};
    this.clip = null;
    this.lean = 0;
    this.bank = 0;
    this.phase = 0;
    this._time = 0;
    this._jumpAt = -Infinity;
    this._mantle = false;
    this._player = null;
    this._landing = new Spring(13, 0.62);
    this._footing = 1; // 1 = legs solved to the ground
    this._speed = 0;
    this._yawRate = 0;
    this._accF = 0;
    this._drop = 0;
    this._terrain = 0;
    this._frame = new THREE.Matrix4();
  }

  /** Loads the model; resolves once it can be shown. */
  async load(url) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    return this.setup(await loader.loadAsync(url));
  }

  /** Builds the character from a parsed GLB. */
  setup(gltf) {
    const model = gltf.scene;
    model.position.y = -HIP_HEIGHT; // origin (feet) back at the group's origin
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false; // skinned: bind-pose bounds don't follow the animation
    });
    this.pivot.add(model);
    this.model = model;
    this.rig = new CharacterRig(model);
    const tallit = model.getObjectByName('Tallit');
    if (tallit?.isSkinnedMesh) {
      this.cloth = new TallitCloth(tallit, this.rig);
      this.object3D.add(this.cloth.mesh);
    }
    this.dress = dressCharacter(model, this.rig, this.cloth);
    this.mixer = new THREE.AnimationMixer(model);
    const add = (name, clip) => {
      const a = (this.actions[name] = this.mixer.clipAction(clip));
      a.timeScale = 0; // times are set by hand
      a.setEffectiveWeight(0).play();
      this.weights[name] = 0;
    };
    for (const clip of gltf.animations) add(clip.name, clip);
    const stand = gltf.animations.find((c) => c.name === 'idle').clone();
    stand.name = 'stand';
    add('stand', stand);
    this.actions.stand.time = STAND_TIME;
    this._sampleFeet();
    this._weigh({ stand: 1 }, Infinity);
    this.clip = 'idle';
    this.loaded = true;
    return this;
  }

  /** Listens to the controller's events (jump / land / mantle). */
  bind(player) {
    this._player = player;
    player.on('jump', () => {
      this._jumpAt = this._time;
      this._landing.reset();
    });
    player.on('land', (e) => {
      this._jumpAt = -Infinity;
      this._landing.kick(landingKick(e?.impact ?? 0));
    });
    player.on('mantleStart', () => (this._mantle = true));
    player.on('mantleEnd', () => (this._mantle = false));
  }

  /** Every mesh material, for the lighting / shadow setup. */
  materials() {
    const out = new Set();
    this.object3D.traverse((o) => o.isMesh && [].concat(o.material).forEach((m) => out.add(m)));
    return [...out];
  }

  update(s, dt) {
    this._time += dt;
    const o = this.object3D;
    o.position.set(s.position.x, s.position.y, s.position.z);
    o.rotation.y = s.yaw + Math.PI; // controller yaw 0 faces -Z, the model faces +Z
    if (!this.loaded) return;

    this._sense(s, dt);
    this._mix(s, dt);
    this._pivot(s, dt);
    this._body(s, dt);
    this._legs(s, dt);
    this._glideLimbs(s);
    if (this.cloth) this._tallit(s, dt);
  }

  // ------------------------------------------------------------------------------------------
  // What the body feels: speed, acceleration, turning, time to the ground
  // ------------------------------------------------------------------------------------------

  _sense(s, dt) {
    const v = s.velocity, first = this._lastYaw === undefined;
    const jumped = first || Math.hypot(s.position.x - this._at.x, s.position.y - this._at.y, s.position.z - this._at.z) > 3 + 60 * dt;
    this._at = { ...s.position };
    if (jumped) { // teleport: forget the past
      this._lastYaw = s.yaw; this._lastV = { ...v }; this._feet?.forEach((f) => f.reset()); this._landing.reset();
      this._accF = this._yawRate = 0; this._drop = this._terrain = 0; this._speed = s.grounded ? s.horizontalSpeed : 0;
    }
    if (dt > 0) {
      const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
      const acc = s.grounded ? ((v.x - this._lastV.x) * fx + (v.z - this._lastV.z) * fz) / dt : 0;
      this._accF = damp(this._accF, clamp(acc, -40, 40), 9, dt);
      this._yawRate = damp(this._yawRate, clamp(wrapAngle(s.yaw - this._lastYaw) / dt, -10, 10), 9, dt);
      this._lastYaw = s.yaw; this._lastV = { ...v };
    }
    this._speed = damp(this._speed, s.grounded ? s.horizontalSpeed : 0, s.grounded ? 16 : 4, dt);
    // Seconds until touch-down (falling or gliding): legs come forward in time.
    this._toGround = Infinity;
    const c = this._player?.collision;
    if (c && !s.grounded && v.y < -0.5 && s.state !== 'mantle') this._toGround = (s.position.y - c.groundHeight(s.position.x, s.position.z, s.position.y + 0.4)) / -v.y;
  }

  // ------------------------------------------------------------------------------------------
  // Clips
  // ------------------------------------------------------------------------------------------

  _mix(s, dt) {
    const g = (this.gait = gaitAt(this._speed));
    this.phase = (this.phase + (s.grounded ? (s.horizontalSpeed / g.stride) * dt : 0)) % 1;
    const name = (this.clip = chooseClip(s, { sinceJump: this._time - this._jumpAt, mantle: this._mantle }));
    const a = this.actions;
    const target = {};
    let fade = 0.14;
    if (name === 'idle' || name === 'run') {
      const run = g.run * g.move;
      target.run = run;
      target.idle = (1 - run) * 0.42 * (1 - g.move);
      target.stand = 1 - target.run - target.idle;
      fade = 0.12;
    } else if (this._toGround < 0.32) target.jump = 1; // reach for the ground
    else if (name === 'fall' && s.velocity.y > -7) target.jump = 1; // a small drop is not a skydive
    else { target[name] = 1; fade = name === 'jump' ? 0.1 : 0.24; }
    this._weigh(target, dt / fade);
    a.run.time = ((this.phase + RUN_CLIP_LEFT_DOWN / RUN_CLIP_LENGTH) % 1) * RUN_CLIP_LENGTH;
    const turn = (n, k) => (a[n].time = (a[n].time + dt * k) % a[n].getClip().duration);
    turn('idle', 0.7);
    turn('glide', 1);
    turn('fall', 1);
    const jt = s.state === 'mantle' ? 0.86 + 0.3 * s.mantleProgress : s.grounded ? a.jump.time : jumpClipTime(s.velocity.y);
    a.jump.time = damp(a.jump.time || 0.53, jt, this.weights.jump < 0.3 ? 200 : 14, dt);
    this._evaluate();
  }

  /**
   * Poses the skeleton from the clips. The mixer only writes values that changed since its last
   * write, so the layers added on top must be taken off first or they pile up on still clips.
   */
  _evaluate() {
    const list = this.rig.list;
    for (const b of list) if (b.base) { b.o.position.copy(b.base.p); b.o.quaternion.copy(b.base.q); }
    this.mixer.update(0);
    for (const b of list) {
      b.base ??= { p: new THREE.Vector3(), q: new THREE.Quaternion() };
      b.base.p.copy(b.o.position); b.base.q.copy(b.o.quaternion);
    }
    this.rig.fk();
  }

  _weigh(target, step) {
    let sum = 0;
    for (const n of Object.keys(this.actions)) {
      const t = target[n] ?? 0, w = this.weights[n];
      sum += this.weights[n] = Math.abs(t - w) <= step ? t : w + Math.sign(t - w) * step;
    }
    for (const n of Object.keys(this.actions)) this.actions[n].setEffectiveWeight((this.weights[n] /= sum || 1));
  }

  /** The glide pose is already prone: tilt it with the flight path and roll into turns. */
  _pivot(s, dt) {
    const gliding = s.state === 'glide', flare = gliding ? smoothstep(0.1, 0.45, this._toGround) : 0;
    this.lean = damp(this.lean, gliding ? -s.glidePitch * 0.75 * flare : 0, gliding ? 6 : 12, dt);
    this.bank = damp(this.bank, gliding ? -s.glideBank * 1.15 * flare : 0, gliding ? 5 : 12, dt);
    this.pivot.rotation.set(this.lean, 0, this.bank, 'YXZ');
    // Model space -> a frame that travels with the character without turning.
    this._frame.makeRotationY(s.yaw + Math.PI).multiply(_m.compose(this.pivot.position, this.pivot.quaternion, _w.set(1, 1, 1))).multiply(_m.makeTranslation(0, -HIP_HEIGHT, 0));
  }

  // ------------------------------------------------------------------------------------------
  // Body layers
  // ------------------------------------------------------------------------------------------

  _body(s, dt) {
    const r = this.rig, b = r.bones, w = this.weights, t = this._time, g = this.gait, hips = b.Hips.o;
    const ground = (this._footing = damp(this._footing, s.grounded ? 1 : 0, s.grounded ? 26 : 18, dt));
    const walk = g.move * (1 - g.run) * ground, still = (1 - g.move) * ground, run = g.run * ground;

    // The jump clip lifts the body; so does the physics. Keep the lower foot at the origin instead.
    if (w.jump > 0.001) {
      const low = Math.min(b.LeftToeBase.p.y, b.RightToeBase.p.y) - 0.03;
      hips.position.y -= Math.max(0, low) * w.jump;
    }
    const ph = this.phase * TAU;
    const dip = this._landing.step(dt);
    hips.position.y += still * 0.006 + walk * (-0.008 - 0.012 * Math.cos(2 * (ph - 0.35))) + Math.max(-0.34, dip) * ground;
    hips.position.x += walk * 0.02 * Math.cos(ph - TAU * 0.3) + still * 0.016 * wander(t * 1.3, 2);
    hips.position.z += Math.max(-0.34, dip) * -0.12 * ground;
    r.fk();

    // Lean: into speed changes, into turns, and a little forward at a sprint.
    const lean = ground * (clamp(this._accF * 0.011, -0.2, 0.24) + 0.1 * smoothstep(5, 8, this._speed) + 0.045 * walk);
    const roll = ground * clamp(this._speed * this._yawRate * -0.011, -0.24, 0.24);
    r.turn(b.Hips, _q.setFromEuler(_e.set(lean * 0.4, walk * -0.1 * Math.cos(ph), roll * 0.6 + walk * -0.03 * Math.cos(ph - TAU * 0.3) + still * 0.014 * wander(t * 1.3, 2))));
    r.turn(b.Spine, _q.setFromEuler(_e.set(lean * 0.35 - dip * 0.9 * ground, walk * 0.09 * Math.cos(ph), roll * 0.3)));
    // Breathing: chest and shoulders, slower at rest.
    const breath = Math.sin(t * lerp(1.5, 3.4, g.run)) * ground;
    r.turnAxis(b.Spine1, X, -0.014 * breath + lean * 0.25 + 0.05 * Math.max(0, w.jump * clamp(s.velocity.y * -0.04, -1, 1)));
    r.turn(b.Spine2, _q.setFromEuler(_e.set(-0.012 * breath, walk * 0.1 * Math.cos(ph), 0)));
    r.turnAxis(b.LeftShoulder, Z, 0.03 * breath);
    r.turnAxis(b.RightShoulder, Z, -0.03 * breath);

    // Walking arms swing against the legs; landing throws them slightly out.
    const swing = 0.36 * walk * smoothstep(0.2, 1.6, this._speed), out = clamp(-dip * 1.6, 0, 0.5) * ground;
    for (const [side, k] of [['Left', 1], ['Right', -1]]) {
      const a = -k * Math.cos(ph) * swing;
      r.turn(b[`${side}Arm`], _q.setFromEuler(_e.set(-a - 0.03 * walk, 0, k * out)));
      r.turnAxis(b[`${side}ForeArm`], X, -0.16 * walk - Math.max(0, a) * 0.7 - out * 0.6);
    }

    // Head: glances around at rest, looks where it is going in turns, stays level when the body leans.
    const glance = Math.sign(wander(t * 0.9, 7)) * smoothstep(0.18, 0.42, Math.abs(wander(t * 0.9, 7)));
    this._look = damp(this._look ?? 0, still * glance * 0.5 + (walk + run) * clamp(this._yawRate * 0.13, -0.5, 0.5), 3.5, dt);
    r.turnAxis(b.Neck, Y, this._look * 0.4);
    r.turn(b.Head, _q.setFromEuler(_e.set(0.13 * ground - lean * 0.75 + dip * 0.5 * ground + still * 0.03 * wander(t, 11), this._look * 0.6, -roll * 0.6)));
  }

  // ------------------------------------------------------------------------------------------
  // Legs
  // ------------------------------------------------------------------------------------------

  /** Foot curves of the run clip and the standing feet, in model space. */
  _sampleFeet() {
    const N = 48, r = this.rig;
    const side = (name, k) => ({
      k, thigh: r.bones[`${name}UpLeg`], shin: r.bones[`${name}Leg`], foot: r.bones[`${name}Foot`], toe: r.bones[`${name}ToeBase`],
      run: [], ball: new THREE.Vector3(), q: new THREE.Quaternion(), err: new THREE.Vector3(), lock: new THREE.Vector3(), locked: false, h: 0, tilt: 0,
      reset() { this.locked = false; this.err.set(0, 0, 0); this.h = this.tilt = 0; },
    });
    this._feet = [side('Left', 1), side('Right', -1)];
    const pose = (name, time) => {
      for (const n of Object.keys(this.actions)) this.actions[n].setEffectiveWeight(n === name ? 1 : 0);
      this.actions[name].time = time;
      this._evaluate();
    };
    for (let i = 0; i < N; i++) {
      pose('run', ((i / N + RUN_CLIP_LEFT_DOWN / RUN_CLIP_LENGTH) % 1) * RUN_CLIP_LENGTH);
      for (const f of this._feet) f.run.push({ p: f.toe.p.clone(), q: f.foot.q.clone() });
    }
    pose('stand', STAND_TIME);
    for (const f of this._feet) {
      f.stand = { p: f.toe.p.clone(), q: f.foot.q.clone() };
      f.stand.p.x *= 0.62; f.stand.p.z *= 0.6; // the clip stands astride: on a slope that bends a knee deep into the coat
      f.legLength = f.thigh.p.distanceTo(f.shin.p) + f.shin.p.distanceTo(f.foot.p);
      // Walking feet point almost straight ahead.
      const d = _v.subVectors(f.toe.p, f.foot.p), yaw = Math.atan2(d.x, d.z);
      f.walkQ = new THREE.Quaternion().setFromAxisAngle(Y, f.k * 0.14 - yaw).multiply(f.stand.q);
    }
  }

  _legs(s, dt) {
    const on = this._footing;
    if (on < 0.02) { for (const f of this._feet) f.reset(); return; }
    const r = this.rig, g = this.gait, F = this._frame, inv = _m.copy(F).invert(), c = this._player?.collision;
    const pos = s.position, hipZ = r.bones.Hips.p.z;
    let need = 0, low = Infinity;
    for (const f of this._feet) {
      const ph = (this.phase + (f.k > 0 ? 0 : 0.5)) % 1;
      const wk = walkFoot(ph, g.stride);
      // Walk target.
      const ball = f.ball.set(f.k * 0.085, SOLE + wk.y, hipZ * 0.5 + 0.05 + wk.z);
      f.q.setFromAxisAngle(X, -wk.pitch).multiply(f.walkQ);
      // Run target: the clip's own foot path with its length stretched to the wanted stride.
      const x = this.phase * f.run.length, i = Math.floor(x) % f.run.length, a = f.run[i], b = f.run[(i + 1) % f.run.length], k = x - Math.floor(x);
      _v.lerpVectors(a.p, b.p, k);
      _v.z *= g.stride / RUN_CLIP_STRIDE;
      const runDown = _v.y < 0.03;
      ball.lerp(_v, g.run);
      f.q.slerp(_q.slerpQuaternions(a.q, b.q, k), g.run);
      const planted = s.grounded && g.move > 0.5 && (g.run > 0.5 ? runDown : wk.planted);
      // Standing.
      ball.lerp(f.stand.p, 1 - g.move);
      f.q.slerp(f.stand.q, 1 - g.move);

      // A planted foot stays put in the world; when it lifts, the difference fades out in the air.
      const want = _w.copy(ball).applyMatrix4(F);
      if (planted) {
        if (!f.locked) { f.locked = true; f.lock.set(want.x + f.err.x + pos.x, 0, want.z + f.err.z + pos.z); }
        f.err.set(f.lock.x - pos.x - want.x, 0, f.lock.z - pos.z - want.z);
        const len = f.err.length();
        if (len > 0.3) { f.err.multiplyScalar(0.3 / len); f.lock.set(want.x + f.err.x + pos.x, 0, want.z + f.err.z + pos.z); }
      } else {
        f.locked = false;
        f.err.multiplyScalar(Math.exp(-(g.move > 0.5 ? 13 : 9) * dt));
      }
      want.add(f.err);
      const step = planted || g.move > 0.5 ? 0 : Math.min(0.05, f.err.length() * 0.45); // stepping into the standing pose

      // Uneven ground: height under the ball and under the heel.
      let h = 0, tilt = 0;
      if (c) {
        const top = pos.y + 0.45, hx = Math.sin(s.yaw) * 0.19, hz = Math.cos(s.yaw) * 0.19;
        h = clamp(c.groundHeight(want.x + pos.x, want.z + pos.z, top) - pos.y, -0.4, 0.45);
        const heel = clamp(c.groundHeight(want.x + pos.x + hx, want.z + pos.z + hz, top) - pos.y, -0.4, 0.45);
        tilt = Math.abs(h - heel) < 0.13 ? Math.atan2(h - heel, 0.19) : 0; // not across a curb
      }
      f.h = damp(f.h, h, 30, dt);
      f.tilt = damp(f.tilt, tilt, 18, dt);
      low = Math.min(low, f.h);
      want.y += f.h + step;
      ball.copy(want.applyMatrix4(inv));
      f.q.premultiply(_q.setFromAxisAngle(X, -f.tilt * (1 - smoothstep(0.05, 0.2, ball.y - f.h))));
      f.ankle = (f.ankle ?? new THREE.Vector3()).copy(f.toe.o.position).applyQuaternion(f.q).negate().add(ball);
      f.planted = planted || g.move < 0.5;
    }
    // Lower the hips to the lower foot, and as far as the planted leg needs to reach.
    this._terrain = damp(this._terrain, Math.min(0, low), 14, dt);
    for (const f of this._feet) if (f.planted) {
      const dx = f.ankle.x - f.thigh.p.x, dz = f.ankle.z - f.thigh.p.z, R = f.legLength * 0.992;
      need = Math.max(need, f.thigh.p.y + this._terrain - f.ankle.y - Math.sqrt(Math.max(0.05, R * R - dx * dx - dz * dz)));
    }
    this._drop = damp(this._drop, clamp(need, 0, 0.14), 22, dt);
    r.bones.Hips.o.position.y += (this._terrain - this._drop) * on;
    r.fk();
    for (const f of this._feet) {
      if (on < 0.999) { f.ankle.lerp(f.foot.p, 1 - on); f.q.slerp(f.foot.q, 1 - on); }
      // Knees bend the way the pose bends them, never backward.
      const pole = _w.copy(f.shin.p).sub(_v.addVectors(f.thigh.p, f.foot.p).multiplyScalar(0.5));
      pole.z = Math.max(pole.z, 0) + 0.12; pole.x = pole.x * 0.6 + f.k * (0.02 + 0.05 * (1 - g.move));
      const toe = _p.copy(f.toe.o.quaternion);
      r.reach(f.thigh, f.shin, f.foot, f.ankle, pole);
      r.setModelQuat(f.foot, f.q);
      f.toe.o.quaternion.copy(toe);
      // Toes stay flat while the heel comes up.
      const pitch = walkFoot((this.phase + (f.k > 0 ? 0 : 0.5)) % 1, g.stride);
      if (pitch.pitch < 0) r.turnAxis(f.toe, X, pitch.pitch * 0.8 * g.move * (1 - g.run) * on * (pitch.planted ? 1 : 0.4));
    }
  }

  // ------------------------------------------------------------------------------------------
  // Gliding: arms hold the tallit open, the body curves into the turn
  // ------------------------------------------------------------------------------------------

  _glideLimbs(s) {
    const w = this.weights.glide, r = this.rig, b = r.bones, t = this._time;
    this._hands ??= [new THREE.Vector3(), new THREE.Vector3()];
    if (w > 0.01) {
      const turn = -this.bank * w, shake = clamp(s.speed / 30, 0, 1) * w, dive = clamp(-s.glidePitch, 0, 0.9) * w;
      r.turnAxis(b.Spine, Y, turn * 0.16);
      r.turnAxis(b.Spine2, Y, turn * 0.2);
      r.turnAxis(b.Neck, Y, turn * 0.25);
      r.turnAxis(b.Head, Y, turn * 0.35);
      r.turnAxis(b.Head, X, -dive * 0.35 - 0.06 * w); // eyes on the way ahead
      for (const [side, k] of [['Left', 1], ['Right', -1]]) {
        const kick = 0.05 * Math.sin(t * 5.1 + k * 1.3) + 0.035 * shake * Math.sin(t * 17 + k);
        r.turn(b[`${side}UpLeg`], _q.setFromEuler(_e.set((0.1 * dive + kick) * w, -turn * 0.28 + k * dive * 0.16, 0)));
        r.turnAxis(b[`${side}Leg`], X, kick * -0.8 * w);
        const shoulder = b[`${side}Arm`], hand = b[`${side}Hand`];
        const inner = clamp(turn * -k, 0, 1); // the arm inside the turn folds a little
        _v.set(shoulder.p.x + k * (0.43 - 0.1 * dive - 0.07 * inner), shoulder.p.y - 0.05 + 0.05 * inner + 0.012 * shake * Math.sin(t * 21 + k * 2), shoulder.p.z - 0.1 - 0.2 * dive - 0.1 * inner);
        _v.lerp(hand.p, 1 - w);
        r.reach(shoulder, b[`${side}ForeArm`], hand, _v, _w.set(0, 0.25, -1));
      }
    }
    this._hands[0].copy(b.LeftHand.p);
    this._hands[1].copy(b.RightHand.p);
  }

  _tallit(s, dt) {
    this.cloth.update(dt, this._frame, {
      position: s.position, velocity: s.velocity, yaw: s.yaw + Math.PI, moving: this.gait.move, air: 1 - this._footing,
      glide: this.weights.glide, handL: this._hands[0], handR: this._hands[1], ground: s.grounded ? 0.03 : null,
    });
  }

  dispose() {
    this.mixer?.stopAllAction();
    this.cloth?.dispose();
    this.object3D.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      for (const m of [].concat(o.material)) {
        for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
        m.dispose();
      }
    });
  }
}
