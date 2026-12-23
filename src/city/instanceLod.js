// Per-instance level of detail for the small things on walls, roofs and pavements.
//
// A city cell is ~500 m wide and holds thousands of balconies or condensers, so switching whole
// batches by distance either draws far too much or empties the skyline. Here each batch keeps its
// instances and, as the camera moves, repacks the ones that matter into two InstancedMeshes: the
// full model close by and (where there is one) a light stand-in further out.

import * as THREE from 'three';

/**
 * Metres: full model up to `near`, stand-in up to `far`. Without a stand-in the model ends at `far`.
 * `shadowCascades` caps how many near CSM cascades receive shadows (1 = closest only, 2 = near two).
 * `standInShadow` keeps shadows on the stand-in (only trees need distant shadows; small props skip them).
 */
export const LOD = {
  balcony: { near: 56, far: 280, standIn: 'balconyFar', shadowCascades: 2 },
  balconyStone: { near: 65, far: 320, standIn: 'balconyStoneFar', shadowCascades: 2 },
  condenser: { near: 45, far: 150, standIn: 'condenserFar', shadowCascades: 1 },
  dish: { near: 45, far: 190, standIn: 'dishFar', shadowCascades: 1 },
  waterTank: { near: 55, far: 340, standIn: 'waterTankFar', shadowCascades: 2 },
  aerial: { near: 0, far: 80, shadowCascades: 1 },
  laundry: { near: 0, far: 170, shadowCascades: 1 },
  pergola: { near: 0, far: 240, shadowCascades: 2 },
  stairHead: { near: 0, far: 800 },
  solar: { near: 85, far: 380, standIn: 'solarFar', shadowCascades: 2 },
  AcUnits: { near: 0, far: 240, shadowCascades: 1 },
  RainPipes: { near: 0, far: 100, shadowCascades: 1 },
  Brackets: { near: 0, far: 85, shadowCascades: 1 },
  arch: { near: 0, far: 150, shadowCascades: 2 },
  cafe: { near: 0, far: 150, shadowCascades: 1 },
  lamp: { near: 48, far: 300, standIn: 'lampFar', shadowCascades: 2 },
  bench: { near: 0, far: 130, shadowCascades: 1 },
  manhole: { near: 0, far: 45, shadowCascades: 1 },
  gully: { near: 0, far: 40, shadowCascades: 1 },
  wheelieBin: { near: 0, far: 120, shadowCascades: 1 },
  shelter: { near: 0, far: 220, shadowCascades: 2 },
  noParking: { near: 0, far: 85, shadowCascades: 1 },
  crossingSign: { near: 0, far: 95, shadowCascades: 1 },
  cabinet: { near: 0, far: 95, shadowCascades: 1 },
  litterBin: { near: 0, far: 80, shadowCascades: 1 },
  bollard: { near: 0, far: 90, shadowCascades: 1 },
  // Trees never vanish inside a detailed cell; medium cells draw the stand-ins directly.
  olive: { near: 55, far: 4000, standIn: 'oliveFar', shadowCascades: 2, standInShadow: true },
  cypress: { near: 60, far: 4000, standIn: 'cypressFar', shadowCascades: 2, standInShadow: true },
  pine: { near: 70, far: 4000, standIn: 'pineFar', shadowCascades: 2, standInShadow: true },
  canopy: { near: 65, far: 4000, standIn: 'canopyFar', shadowCascades: 2, standInShadow: true },
  grasses: { near: 0, far: 65, shadowCascades: 1 },
  roseBed: { near: 0, far: 160, shadowCascades: 1 },
  gardenWall: { near: 0, far: 170, shadowCascades: 2 },
  entrance: { near: 0, far: 170, shadowCascades: 2 },
  gardenPergola: { near: 0, far: 260, shadowCascades: 2 },
  picnic: { near: 0, far: 140, shadowCascades: 1 },
  windowBox: { near: 0, far: 120, shadowCascades: 1 },
  wallLantern: { near: 0, far: 130, shadowCascades: 1 },
};

const MOVE = 8; // repack after the camera moved this far

export class LodBatch {
  constructor(part, geometries, material, lod) {
    this.part = part;
    this.lod = lod;
    this.full = this._mesh(part, geometries[part.geometry], material, false);
    this.standIn = lod.standIn ? this._mesh(part, geometries[lod.standIn], material, true) : null;
    this.last = null;
    const box = new THREE.Box3(), p = new THREE.Vector3();
    for (let i = 0; i < part.count; i++) box.expandByPoint(p.fromArray(part.matrices, i * 16 + 12));
    this.box = box.expandByScalar(4);
    const sphere = this.box.getBoundingSphere(new THREE.Sphere());
    for (const m of this.meshes) { m.boundingBox = this.box; m.boundingSphere = sphere; }
  }

  get meshes() { return this.standIn ? [this.full, this.standIn] : [this.full]; }

  _mesh(part, geometry, material, isStandIn) {
    const m = new THREE.InstancedMesh(geometry, material, part.count);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(part.count * 3), 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.name = part.name;
    m.castShadow = isStandIn ? Boolean(this.lod.standInShadow && part.cast) : part.cast;
    if (material.userData.depthMaterial) m.customDepthMaterial = material.userData.depthMaterial; // leaf shapes that sway
    m.receiveShadow = part.receive;
    m.userData.detail = part.detail;
    if (this.lod.shadowCascades) m.userData.shadowCascades = this.lod.shadowCascades;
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
    const fullM = this.full.instanceMatrix.array, fullC = this.full.instanceColor.array;
    const farM = this.standIn?.instanceMatrix.array, farC = this.standIn?.instanceColor.array;
    let a = 0, b = 0;
    for (let i = 0, o = 12; i < count; i++, o += 16) {
      const x = matrices[o] - camera.x, y = matrices[o + 1] - camera.y, z = matrices[o + 2] - camera.z, d = x * x + y * y + z * z;
      if (d > far2) continue;
      const base = o - 12, cBase = i * 3;
      if (d < near2) {
        const k16 = a * 16, k3 = a * 3; a++;
        fullM.set(matrices.subarray(base, base + 16), k16);
        fullC[k3] = colors[cBase]; fullC[k3 + 1] = colors[cBase + 1]; fullC[k3 + 2] = colors[cBase + 2];
      } else {
        const k16 = b * 16, k3 = b * 3; b++;
        farM.set(matrices.subarray(base, base + 16), k16);
        farC[k3] = colors[cBase]; farC[k3 + 1] = colors[cBase + 1]; farC[k3 + 2] = colors[cBase + 2];
      }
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
