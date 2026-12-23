import * as THREE from 'three';

export const SUN = Object.freeze({ elevationDeg: 28, azimuthDeg: 250 }); // azimuth: clockwise from north

/** Unit vector toward the sun (+X east, -Z north). */
export function sunDirection({ elevationDeg, azimuthDeg } = SUN) {
  const el = THREE.MathUtils.degToRad(elevationDeg), az = THREE.MathUtils.degToRad(azimuthDeg);
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
}
