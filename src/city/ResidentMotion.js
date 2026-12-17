import * as THREE from 'three';
import { profiles, residentGeometry } from './Residents.js';

const declarations = /* glsl */ `
attribute float aJoint, aDye;
attribute vec4 aPose, aOutfit, aLower;
uniform float crowdTime;
vec3 pitchAt(vec3 p, vec3 center, float a){
  p-=center;
  p.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.yz;
  return p+center;
}
vec3 turnAt(vec3 p, vec3 center, float a){
  p-=center;
  p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xz;
  return p+center;
}
vec3 poseResident(vec3 p){
  float phase=aPose.x;
  float pace=aPose.y;
  float tm=crowdTime+aPose.z;
  float breathing=sin(2.18*tm);
  float vendor=max(0.,aPose.w);
  float sitting=step(aPose.w,-.5);
  if(sitting>.5){
    if(aJoint==3.||aJoint==5.) p=pitchAt(p,vec3(0.,.46,0.),1.48);
    if(aJoint>=2.&&aJoint<=5.) p=pitchAt(p,vec3(0.,.87,0.),-1.48);
    if(aJoint==7.||aJoint==9.) p=pitchAt(p,vec3(0.,1.17,0.),-.73);
  }
  float serve=smoothstep(.06,.96,sin(tm*1.35));
  float glance=sin(tm*.83)*sin(tm*.53);
  float side=aJoint==2. || aJoint==3. || aJoint==6. || aJoint==7. ? -1. : 1.;
  float swing=side*sin(phase);
  if(aJoint>=2. && aJoint<=5.){
    // The knee folds during recovery, then extends before heel contact.
    float bend=pace*(.09+.62*pow(max(0.,side*cos(phase)),2.));
    if(aJoint==3. || aJoint==5.) p=pitchAt(p,vec3(0.,.46,0.),bend);
    p=pitchAt(p,vec3(0.,.87,0.),-pace*(.39*swing+.12));
    p=turnAt(p,vec3(0.,.87,0.),.066*pace*sin(phase));
  } else {
    if(aJoint==1.){
      p=turnAt(p,vec3(0.,1.52,0.),glance*(.29+.24*vendor));
      p=pitchAt(p,vec3(0.,1.51,0.),.034*breathing+.15*serve*vendor);
    }
    if(aJoint>=6.){
      float reach=vendor*(side>0.?serve:1.-serve);
      float elbow=-.29-.19*pace*(1.-swing)-vendor*.77+.27*reach;
      if(aJoint==7.||aJoint==9.) p=pitchAt(p,vec3(0.,1.17,0.),elbow);
      float upper=.09+.32*swing*pace-.08*vendor-.65*reach+.035*breathing;
      p=pitchAt(p,vec3(0.,1.427,0.),upper);
    }
    p=turnAt(p,vec3(0.,1.,0.),-.099*pace*sin(phase)+vendor*.23*glance);
    p=pitchAt(p,vec3(0.,.9,0.),.045*pace+.115*vendor*serve+.01*breathing);
    p.y+=.006*breathing;
  }
  p.x+=.028*pace*cos(phase)+.024*vendor*sin(tm);
  p.y+=.021*pace*cos(phase*2.);
  p.y-=.25*sitting;
  return p;
}
`;

function materials() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.79 });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const clock = { value: 0 };
  for (const m of [mat, depth]) {
    m.customProgramCacheKey = () => 'residents-1';
    m.onBeforeCompile = (shader) => {
      shader.uniforms.crowdTime = clock;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\n' + declarations)
        .replace('#include <begin_vertex>', 'vec3 transformed=poseResident(position);')
        .replace(
          '#include <beginnormal_vertex>',
          'vec3 objectNormal=normalize(poseResident(position+normal)-poseResident(position));',
        )
        .replace(
          m === mat ? '#include <color_vertex>' : '// no dye in depth',
          `#include <color_vertex>
          if(aDye==1.) vColor.rgb*=mix(vec3(.84,.5,.321),vec3(.157,.063,.032),aOutfit.w);
          if(aDye==2.) vColor.rgb*=aLower.w>.9 ? vec3(.34,.29,.25) : mix(vec3(.018,.012,.009),vec3(.21,.094,.034),aLower.w);
          if(aDye==3.) vColor.rgb*=aOutfit.rgb;
          if(aDye==4.) vColor.rgb*=aLower.rgb;
          if(aDye==5.) vColor.rgb*=mix(vec3(.021,.18,.17),vec3(.55,.128,.038),fract(aPose.z*5.));
        `,
        );
    };
  }
  return { mat, depth, clock };
}

export class ResidentCrowd {
  constructor(vendors = []) {
    this.vendors = vendors;
    this.group = new THREE.Group();
    this.group.name = 'Neighbourhood residents';
    const { mat, depth, clock } = materials();
    this.material = mat;
    this.depth = depth;
    this.clock = clock;
    this.parts = profiles.map((name) => {
      const g = residentGeometry(name);
      for (const key of ['aPose', 'aOutfit', 'aLower'])
        g.setAttribute(
          key,
          new THREE.InstancedBufferAttribute(new Float32Array(4 * 96), 4).setUsage(THREE.DynamicDrawUsage),
        );
      const mesh = new THREE.InstancedMesh(g, mat, 96);
      mesh.name = name;
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.customDepthMaterial = depth;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(mesh);
      return mesh;
    });
    this.matrix = new THREE.Matrix4();
    this.color = new THREE.Color();
  }

  begin(camera, time) {
    this.clock.value = time;
    this.camera = camera.position;
    for (const m of this.parts) m.count = 0;
    for (const cell of this.cells?.values() ?? []) {
      if (cell.level === 'near') for (const a of cell.data?.visitors ?? []) this.add(a);
    }
    for (const a of this.vendors) this.add(a, true);
  }

  add(a, vendor = false) {
    const d = (this.camera.x - a.x) ** 2 + (this.camera.z - a.z) ** 2 + (this.camera.y - a.y) ** 2;
    if (d > (vendor ? 42 : 26) ** 2) return false;
    const style = vendor ? 5 + (a.hair > 0.55 ? 1 : 0) : a.scale < 0.8 ? 4 : Math.floor(a.phase * 13) % 5;
    const mesh = this.parts[style];
    if (mesh.count >= mesh.instanceMatrix.count) return false;
    const i = mesh.count++,
      attrs = mesh.geometry.attributes;
    const t = this.clock.value;
    const dt = Math.min(0.12, Math.max(0, t - (a.poseTime ?? t)));
    a.poseTime = t;
    const speed = vendor ? 0 : a.moving / a.scale;
    a.cycle = (a.cycle ?? a.phase) + dt * speed * 4.45;
    a.pace = THREE.MathUtils.damp(a.pace ?? 0, Math.min(1.28, speed * 0.74), 12, dt);
    attrs.aPose.setXYZW(i, a.cycle, a.pace, a.phase, vendor ? 1 : a.seated ? -1 : 0);
    const c = this.color.setHex(a.color);
    attrs.aOutfit.setXYZW(i, c.r, c.g, c.b, a.skin);
    c.setHex(a.lower);
    attrs.aLower.setXYZW(i, c.r, c.g, c.b, a.hair);
    const w = a.girth * a.scale;
    this.matrix.makeRotationY(vendor ? a.yaw : a.yaw + Math.PI);
    this.matrix.scale({ x: w, y: a.scale, z: w });
    this.matrix.setPosition(a.x, a.y, a.z);
    mesh.setMatrixAt(i, this.matrix);
    return true;
  }

  end() {
    for (const m of this.parts) {
      m.visible = m.count > 0;
      if (!m.visible) continue;
      m.instanceMatrix.needsUpdate = true;
      for (const key of ['aPose', 'aOutfit', 'aLower']) m.geometry.attributes[key].needsUpdate = true;
    }
  }

  dispose() {
    for (const m of this.parts) {
      m.geometry.dispose();
      m.dispose();
    }
    this.material.dispose();
    this.depth.dispose();
    this.group.removeFromParent();
  }
}
