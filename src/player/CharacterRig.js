// Posing helpers for the character's skeleton, in the model's own space (metres, +Y up, facing
// +Z, feet at y = 0): forward kinematics, turning a bone around a model axis, and two-bone IK.

import * as THREE from 'three';

const _v = Array.from({ length: 8 }, () => new THREE.Vector3());
const _q = Array.from({ length: 4 }, () => new THREE.Quaternion());
const _m = new THREE.Matrix4();

export class CharacterRig {
  constructor(model) {
    this.root = model.getObjectByName('mixamorigHips') ?? model.getObjectByName('mixamorig:Hips');
    this.list = [];
    this.bones = {};
    const add = (o, parent) => {
      const b = { o, parent, m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), children: [] };
      this.list.push(b);
      this.bones[o.name.replace(/^mixamorig:?/, '')] = b;
      for (const c of o.children) if (c.isBone || c.type === 'Object3D') b.children.push(add(c, b));
      return b;
    };
    add(this.root, null);
    this.fk();
  }

  /** Recomputes model-space transforms of a bone and everything below it. */
  fk(b = this.list[0]) {
    _m.compose(b.o.position, b.o.quaternion, b.o.scale);
    if (b.parent) {
      b.m.multiplyMatrices(b.parent.m, _m);
      b.q.multiplyQuaternions(b.parent.q, b.o.quaternion);
    } else {
      b.m.copy(_m);
      b.q.copy(b.o.quaternion);
    }
    b.p.setFromMatrixPosition(b.m);
    for (const c of b.children) this.fk(c);
  }

  /** Turns a bone (and what hangs on it) by a model-space rotation around its own joint. */
  turn(b, q) {
    this.setModelQuat(b, _q[0].multiplyQuaternions(q, b.q));
  }

  turnAxis(b, axis, angle) {
    if (Math.abs(angle) > 1e-5) this.turn(b, _q[1].setFromAxisAngle(axis, angle));
  }

  setModelQuat(b, q) {
    if (b.parent) b.o.quaternion.copy(_q[2].copy(b.parent.q).invert()).multiply(q).normalize();
    else b.o.quaternion.copy(q).normalize();
    this.fk(b);
  }

  /** Bends upper + lower so the end joint reaches `target`; the middle joint bends toward `pole`. */
  reach(upper, lower, end, target, pole) {
    const [dir, side, knee, cur, want] = _v;
    const a = upper.p.distanceTo(lower.p), b = lower.p.distanceTo(end.p);
    dir.subVectors(target, upper.p);
    const d = Math.min(Math.max(dir.length(), Math.abs(a - b) + 0.02), (a + b) * 0.9985);
    dir.normalize();
    const cosA = (a * a + d * d - b * b) / (2 * a * d);
    side.copy(pole).addScaledVector(dir, -pole.dot(dir));
    if (side.lengthSq() < 1e-8) side.set(0, 0, 1);
    side.normalize();
    knee.copy(upper.p).addScaledVector(dir, a * cosA).addScaledVector(side, a * Math.sqrt(Math.max(0, 1 - cosA * cosA)));
    const reached = _v[5].copy(upper.p).addScaledVector(dir, d);
    this.turn(upper, _q[3].setFromUnitVectors(cur.subVectors(lower.p, upper.p).normalize(), want.subVectors(knee, upper.p).normalize()));
    this.turn(lower, _q[3].setFromUnitVectors(cur.subVectors(end.p, lower.p).normalize(), want.subVectors(reached, lower.p).normalize()));
  }
}
