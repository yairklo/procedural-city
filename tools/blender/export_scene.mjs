// Exports the game's own geometry around shot 01 for Blender (versions B and C of the experiment).
//   npx vite --host 127.0.0.1 --port 5207 --strictPort        (in another terminal)
//   node tools/blender/export_scene.mjs [--url http://127.0.0.1:5207] [--out tools/blender/build]
// Writes scene.json (manifest), scene.bin (raw arrays), bazaar.png (shop texture atlas) and A-nopeople.jpg.
// Coordinates: recentred on the point on the terrain below the camera; still three.js axes (+X east, +Y up, +Z south).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { SHOTS } from '../capture/shots.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const out = arg('out', 'tools/blender/build');
const shot = SHOTS.find((s) => s.id === arg('shot', '01-jaffa-street'));
const FAR = { stone: 420, ground: 420, prop: 130 };
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(`${arg('url', 'http://127.0.0.1:5207')}/?capture`);
await page.waitForFunction(() => window.debug?.player && window.debug?.world, null, { timeout: 120000 });
await page.addStyleTag({ content: '#hud, body > div:not(#app) { display: none !important }' });
await page.evaluate((s) => {
  const d = window.debug, { world, player, playerCamera, camera, freeCam } = d;
  const p = world.projection.project(s.lat, s.lon), h = (s.heading * Math.PI) / 180, y = world.terrain.heightAt(p.x, p.z);
  d.setNight(0);
  player.reset({ x: p.x + 40 * Math.sin(h + 2.6), y: y + 0.3, z: p.z - 40 * Math.cos(h + 2.6), heading: 0 });
  playerCamera.enabled = false;
  freeCam.enable();
  const pitch = (s.pitch * Math.PI) / 180;
  freeCam.update = () => {
    camera.position.set(p.x, y + s.h, p.z);
    camera.fov = s.fov; camera.updateProjectionMatrix();
    camera.lookAt(p.x + Math.sin(h) * Math.cos(pitch), y + s.h + Math.sin(pitch), p.z - Math.cos(h) * Math.cos(pitch));
    camera.updateMatrixWorld();
  };
  freeCam.update();
  window.__o = { x: p.x, y, z: p.z };
}, shot);
await page.waitForFunction(() => { const w = window.debug.world.stats(), n = performance.now(); if (w.loading || window.debug.world._builds?.size) window.__idle = n; window.__idle ??= n; return n - window.__idle > 3000; }, null, { timeout: 180000, polling: 200 });

const manifest = await page.evaluate(async (FAR) => {
  const { scene, THREE } = window.debug, o = window.__o;
  const chunks = [], list = [];
  let offset = 0;
  const push = (arr) => { const at = offset; const u8 = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); chunks.push(u8); offset += u8.length; return { at, n: arr.length, type: arr.constructor.name }; };
  scene.updateMatrixWorld(true);
  const keyOf = (m) => { const f = m.customProgramCacheKey?.() ?? ''; return typeof f === 'string' && f.length < 60 ? f : ''; };
  const visible = (x) => { for (let q = x; q; q = q.parent) if (!q.visible) return false; return true; };
  const v = new THREE.Vector3(), nv = new THREE.Vector3(), M = new THREE.Matrix4(), I = new THREE.Matrix4(), N = new THREE.Matrix3();
  const skipped = {};
  scene.traverse((m) => {
    if (!m.isMesh || !visible(m) || Array.isArray(m.material)) return;
    const key = keyOf(m.material), label = `${m.parent?.name || ''}/${m.name}`;
    const isPerson = /pedestrian|resident/.test(key) || m.isSkinnedMesh;
    if (isPerson || m.material.type === 'ShaderMaterial' || m.material.isShaderMaterial || m.frustumCulled === false && /sky|dome/i.test(label)) { skipped[label + ':' + (key || m.material.type)] = (skipped[label + ':' + (key || m.material.type)] ?? 0) + (m.count ?? 1); return; }
    const g = m.geometry, P = g.attributes.position, idx = g.index;
    const reach = /stone/.test(key) ? FAR.stone : m.isInstancedMesh ? FAR.prop : FAR.ground;
    const nTri = (idx ? idx.count : P.count) / 3;
    const inst = m.isInstancedMesh ? m.count : 1;
    const extra = Object.keys(g.attributes).filter((k) => !['position', 'normal'].includes(k) && !/^skin/.test(k));
    if (m.isInstancedMesh) {
      // shared geometry + list of world matrices
      const mats = [], cols = [];
      for (let i = 0; i < inst; i++) {
        m.getMatrixAt(i, I); M.multiplyMatrices(m.matrixWorld, I);
        const e = M.elements;
        if (Math.hypot(e[12] - o.x, e[14] - o.z) > reach || e.slice(0, 11).every((q) => Math.abs(q) < 1e-6)) continue;
        const c = Array.from(e); c[12] -= o.x; c[13] -= o.y; c[14] -= o.z;
        mats.push(...c);
        const q = m.instanceColor; cols.push(...(q ? [q.getX(i), q.getY(i), q.getZ(i)] : [1, 1, 1]));
      }
      if (!mats.length) return;
      const rec = { label, key, instances: mats.length / 16, matrices: push(new Float32Array(mats)), colors: push(new Float32Array(cols)), attrs: {} };
      const pos = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) pos.set([P.getX(i), P.getY(i), P.getZ(i)], i * 3);
      rec.position = push(pos);
      rec.index = push(idx ? new Uint32Array(idx.array) : new Uint32Array(P.count).map((_, i) => i));
      for (const k of extra) { const a = g.attributes[k]; const d = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) d[i * a.itemSize + c] = a.getComponent(i, c); rec.attrs[k] = { ...push(d), size: a.itemSize }; }
      const mt = m.material; rec.mat = { color: mt.color?.toArray(), roughness: mt.roughness, metalness: mt.metalness, vertexColors: mt.vertexColors, flat: mt.flatShading, type: mt.type, emissive: mt.emissive?.toArray(), ei: mt.emissiveIntensity, opacity: mt.opacity, transparent: mt.transparent };
      list.push(rec);
      return;
    }
    // plain mesh: keep triangles that touch the area, bake the world matrix
    const pos = [], att = Object.fromEntries(extra.map((k) => [k, []]));
    M.copy(m.matrixWorld);
    const A = [0, 0, 0];
    for (let t = 0; t < nTri; t++) {
      let near = false; const w = [];
      for (let k = 0; k < 3; k++) {
        const i = idx ? idx.getX(t * 3 + k) : t * 3 + k; A[k] = i;
        v.fromBufferAttribute(P, i).applyMatrix4(M);
        w.push(v.x - o.x, v.y - o.y, v.z - o.z);
        if (Math.hypot(v.x - o.x, v.z - o.z) < reach) near = true;
      }
      if (!near) continue;
      for (const q of w) pos.push(q);
      for (const k of extra) { const a = g.attributes[k]; for (const i of A) for (let c = 0; c < a.itemSize; c++) att[k].push(a.getComponent(i, c)); }
    }
    if (!pos.length) return;
    const mt = m.material;
    const rec = { label, key, instances: 0, position: push(new Float32Array(pos)), attrs: {}, mat: { color: mt.color?.toArray(), roughness: mt.roughness, metalness: mt.metalness, vertexColors: mt.vertexColors, flat: mt.flatShading, type: mt.type, emissive: mt.emissive?.toArray(), ei: mt.emissiveIntensity, opacity: mt.opacity, transparent: mt.transparent } };
    for (const k of extra) rec.attrs[k] = { ...push(new Float32Array(att[k])), size: g.attributes[k].itemSize };
    list.push(rec);
  });
  const blob = new Uint8Array(offset); let at = 0; for (const c of chunks) { blob.set(c, at); at += c.length; }
  window.__blob = blob;
  const { SUN } = await import('/src/render/lighting.js');
  const { DEFAULT_CITY_OPTIONS } = await import('/src/city/CityGenerator.js');
  const { bazaarAtlas } = await import('/src/city/Bazaar.js');
  return { origin: o, sun: SUN, floorHeight: DEFAULT_CITY_OPTIONS?.floorHeight, bytes: offset, list, skipped, atlas: bazaarAtlas().image.toDataURL('image/png') };
}, FAR);

writeFileSync(join(out, 'bazaar.png'), Buffer.from(manifest.atlas.split(',')[1], 'base64'));
delete manifest.atlas;
const parts = [];
for (let at = 0; at < manifest.bytes; at += 6e6) parts.push(Buffer.from(await page.evaluate(([a, n]) => { const s = window.__blob.subarray(a, a + n); let r = ''; for (let i = 0; i < s.length; i += 32768) r += String.fromCharCode(...s.subarray(i, i + 32768)); return btoa(r); }, [at, 6e6]), 'base64'));
writeFileSync(join(out, 'scene.bin'), Buffer.concat(parts));
manifest.shot = shot;
writeFileSync(join(out, 'scene.json'), JSON.stringify(manifest));

// The game's own frame without people: the fair partner of version B, which has none.
await page.evaluate(() => { window.debug.scene.traverse((m) => { if (!m.isMesh) return; const k = m.material?.customProgramCacheKey?.(); if (m.isSkinnedMesh || (typeof k === 'string' && k.length < 60 && /pedestrian|resident/.test(k))) { Object.defineProperty(m, 'visible', { get: () => false, set() {} }); } }); });
await page.waitForTimeout(3000);
await page.screenshot({ path: join(out, 'A-nopeople.jpg'), type: 'jpeg', quality: 90, timeout: 60000 });
await browser.close();
for (const r of manifest.list) console.log(r.label.padEnd(40), r.key.padEnd(24), r.instances || '-', r.position.n / 3, Object.entries(r.attrs).map(([k, a]) => k + a.size).join(','));
console.log('skipped', manifest.skipped, 'MB', manifest.bytes / 1e6, 'floor', manifest.floorHeight);
