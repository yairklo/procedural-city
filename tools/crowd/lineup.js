// Shows residents and vehicles large, under the game's own light. Drive it from the console or shoot.mjs:
//   lineup.people({ cast: ['haredi', 'woman'], yaw, mode, speed, light })   lineup.vehicles(['hatch'], yaw)
//   lineup.view(x, y, z, tx, ty, tz, fov)   lineup.at(seconds)
import * as THREE from 'three';
import { createLighting } from '../../src/render/lighting.js';
import { ResidentCrowd, CROWD_LOD } from '../../src/city/ResidentMotion.js';
import { CAST_NAMES } from '../../src/city/CrowdKit.js';
import * as Traffic from '../../src/city/TrafficSystem.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.AgXToneMapping;
document.body.append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.05, 400);
camera.position.set(0, 1.3, 6);
const lighting = createLighting({ renderer, scene, camera, quality: { cascades: 3, shadowFar: 120, shadowMap: 2048 } });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb9ab95, roughness: 0.9 }));
floor.receiveShadow = true;
const wall = new THREE.Mesh(new THREE.BoxGeometry(60, 8, 0.4).translate(0, 4, -7), new THREE.MeshStandardMaterial({ color: 0xe2cfae, roughness: 0.9 }));
scene.add(floor, wall);
const crowd = new ResidentCrowd();
for (const m of [floor.material, wall.material, crowd.material]) lighting.setupMaterial(m);
scene.add(crowd.group);
let folk = [], cars = null, clock = 0, far = false;
const uniforms = { uNight: { value: 0 } };

function draw() {
  camera.updateMatrixWorld();
  crowd.begin(far ? { position: new THREE.Vector3(0, 1, CROWD_LOD.near + 8) } : camera, clock);
  for (const a of folk) crowd.add(a);
  crowd.end();
  lighting.csm?.update();
  renderer.render(scene, camera);
}
window.lineup = {
  CAST_NAMES, crowd, renderer, THREE, scene, camera,
  people({ cast = CAST_NAMES, yaw = 0, mode, speed = 0, gap = 0.85, light = false, seed = 1, z = 0 } = {}) {
    if (cars) { scene.remove(cars); cars = null; }
    far = light;
    folk = cast.map((c, i) => {
      const kid = c === 'boy' || c === 'girl';
      return { x: (i - (cast.length - 1) / 2) * gap, y: 0, z, yaw: Math.PI + yaw, scale: kid ? 0.7 : 1, girth: 1, phase: (seed * 1.7 + i * 2.3) % 6.28, skin: (0.13 + i * 0.37 + seed * 0.11) % 1, hair: (0.21 + i * 0.29 + seed * 0.17) % 1, moving: speed, mode, want: c };
    });
    return import('../../src/city/Wardrobe.js').then(({ dress }) => { for (const a of folk) Object.assign(a, dress(a, { cast: a.want, community: { haredi: 'haredi', dati: 'dati', hijabi: 'arab' }[a.want] })); draw(); });
  },
  vehicles(names, yaw = 0.6, gap = 6, color = [0xd8d6d0, 0x6d7f92, 0x8f4a38, 0xb9bcc0, 0x3c4654], night = 0) {
    folk = [];
    uniforms.uNight.value = night;
    lighting.setNight(night);
    if (cars) scene.remove(cars);
    cars = new THREE.Group();
    const mat = Traffic.vehicleMaterial(uniforms);
    lighting.setupMaterial(mat);
    names.forEach((n, i) => {
      const m = new THREE.InstancedMesh(Traffic.VEHICLE_GEOMETRY[n](), mat, 1);
      m.setMatrixAt(0, new THREE.Matrix4().makeRotationY(yaw).setPosition((i - (names.length - 1) / 2) * gap, 0, 0));
      m.setColorAt(0, new THREE.Color(color[i % color.length]));
      m.castShadow = m.receiveShadow = true;
      cars.add(m);
    });
    scene.add(cars);
    draw();
  },
  view(x, y, z, tx, ty, tz, fov = 35) { camera.position.set(x, y, z); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(tx, ty, tz); camera.updateMatrixWorld(); lighting.csm?.updateFrustums(); draw(); draw(); },
  /** Advances time; walkers move along their own heading. */
  at(dt, steps = 1) { for (let i = 0; i < steps; i++) { clock += dt; for (const a of folk) { a.x -= Math.sin(a.yaw) * a.moving * dt; a.z -= Math.cos(a.yaw) * a.moving * dt; } if (i < steps - 1) { crowd.begin(camera, clock); for (const a of folk) crowd.add(a); crowd.end(); } } draw(); },
};
