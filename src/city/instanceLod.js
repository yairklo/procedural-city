// Per-instance level of detail for the small things on walls, roofs and pavements.
//
// A city cell is ~500 m wide and holds thousands of balconies or condensers, so switching whole
// batches by distance either draws far too much or empties the skyline. Here each batch keeps its
// instances and, as the camera moves, repacks the ones that matter into two InstancedMeshes: the
// full model close by and (where there is one) a light stand-in further out.

import * as THREE from 'three';

/** Metres: full model up to `near`, stand-in up to `far`. Without a stand-in the model ends at `far`. */
export const LOD = {
  balcony: { near: 60, far: 420, standIn: 'balconyFar' },
  balconyStone: { near: 90, far: 450, standIn: 'balconyStoneFar' },
  condenser: { near: 38, far: 190, standIn: 'condenserFar' },
  dish: { near: 60, far: 260, standIn: 'dishFar' },
  waterTank: { near: 70, far: 420, standIn: 'waterTankFar' },
  aerial: { near: 0, far: 110 },
  laundry: { near: 0, far: 220 },
  pergola: { near: 0, far: 260 },
  stairHead: { near: 0, far: 900 },
  solar: { near: 0, far: 450 },
  arch: { near: 0, far: 190 },
  cafe: { near: 0, far: 190 },
  lamp: { near: 60, far: 420, standIn: 'lampFar' },
  bench: { near: 0, far: 170 },
  manhole: { near: 0, far: 70 },
  gully: { near: 0, far: 60 },
  wheelieBin: { near: 0, far: 160 },
  shelter: { near: 0, far: 260 },
  noParking: { near: 0, far: 120 },
  crossingSign: { near: 0, far: 140 },
  cabinet: { near: 0, far: 130 },
  litterBin: { near: 0, far: 110 },
  bollard: { near: 0, far: 130 },
  // Trees never vanish inside a detailed cell; medium cells draw the stand-ins directly.
  olive: { near: 70, far: 4000, standIn: 'oliveFar' },
  cypress: { near: 80, far: 4000, standIn: 'cypressFar' },
  pine: { near: 95, far: 4000, standIn: 'pineFar' },
  canopy: { near: 90, far: 4000, standIn: 'canopyFar' },
  grasses: { near: 0, far: 90 },
  roseBed: { near: 0, far: 220 },
  gardenWall: { near: 0, far: 220 },
  entrance: { near: 0, far: 220 },
  gardenPergola: { near: 0, far: 320 },
  picnic: { near: 0, far: 180 },
  windowBox: { near: 0, far: 170 },
  wallLantern: { near: 0, far: 190 },
};

const MOVE = 5; // repack after the camera moved this far

export class LodBatch {
  constructor(part, geometries, material, lod) {
    this.part = part;
    this.lod = lod;
    this.full = this._mesh(part, geometries[part.geometry], material);
    this.standIn = lod.standIn ? this._mesh(part, geometries[lod.standIn], material) : null;
    this.last = null;
    const box = new THREE.Box3(), p = new THREE.Vector3();
    for (let i = 0; i < part.count; i++) box.expandByPoint(p.fromArray(part.matrices, i * 16 + 12));
    this.box = box.expandByScalar(4);
    const sphere = this.box.getBoundingSphere(new THREE.Sphere());
    for (const m of this.meshes) { m.boundingBox = this.box; m.boundingSphere = sphere; }
  }

  get meshes() { return this.standIn ? [this.full, this.standIn] : [this.full]; }

  _mesh(part, geometry, material) {
    const m = new THREE.InstancedMesh(geometry, material, part.count);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(part.count * 3), 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.name = part.name;
    m.castShadow = part.cast;
    if (material.userData.depthMaterial) m.customDepthMaterial = material.userData.depthMaterial; // leaf shapes that sway
    m.receiveShadow = part.receive;
    m.count = 0;
    m.visible = false;
    return m;
  }

  /** scale stretches the distances (quality level). Returns true when it repacked. */
  update(camera, scale = 1) {
    if (this.last && this.last.distanceToSquared(camera) < MOVE * MOVE) return false;
    (this.last ??= new THREE.Vector3()).copy(camera);
    const far = this.lod.far * scale, near = this.standIn ? this.lod.near * scale : far;
    if (this.box.distanceToPoint(camera) > far) {
      for (const m of this.meshes) { m.count = 0; m.visible = false; }
      return false;
    }
    const { matrices, colors, count } = this.part, near2 = near * near, far2 = far * far;
    let a = 0, b = 0;
    for (let i = 0, o = 12; i < count; i++, o += 16) {
      const x = matrices[o] - camera.x, y = matrices[o + 1] - camera.y, z = matrices[o + 2] - camera.z, d = x * x + y * y + z * z;
      if (d > far2) continue;
      const m = d < near2 ? this.full : this.standIn, k = d < near2 ? a++ : b++;
      const M = m.instanceMatrix.array, C = m.instanceColor.array;
      for (let j = 0; j < 16; j++) M[k * 16 + j] = matrices[o - 12 + j];
      C[k * 3] = colors[i * 3]; C[k * 3 + 1] = colors[i * 3 + 1]; C[k * 3 + 2] = colors[i * 3 + 2];
    }
    for (const [m, n] of [[this.full, a], [this.standIn, b]]) {
      if (!m) continue;
      m.count = n;
      m.visible = n > 0;
      if (!n) continue;
      for (const [attr, size] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, n * size);
        attr.needsUpdate = true;
      }
    }
    return true;
  }
}
