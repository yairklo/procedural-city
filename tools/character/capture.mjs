// Close-ups, motion contact sheets and foot-slide numbers of the main character, taken in the
// real game (real lighting, real controller) with the game loop stopped and stepped by hand, so
// every run gives the same frames whatever the GPU speed is.
//
//   npx vite build --outDir <dir> && npx vite preview --outDir <dir> --port 5217 --strictPort --host 127.0.0.1
//   node tools/character/capture.mjs --out <folder> [--only closeups,walk,run] [--url http://127.0.0.1:5217] [--night 1]
//
// Scenes: closeups, idle, walk, walkback, run, runback, sprint, start, turn, jump, hardland, glide, glideback, bank,
// dive, slide (numbers only). --view "face,hat back": one large picture each. --legs 1: standing leg numbers.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const args = {};
for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[i + 1]?.startsWith('--') ? '1' : process.argv[++i] ?? '1';
const out = args.out ?? 'character-shots';
mkdirSync(out, { recursive: true });
const only = args.only?.split(',');
const want = (id) => !only || only.includes(id);

// Jaffa Street: long, straight, lit by the low sun. `heading` in degrees clockwise from north.
const PLACE = { lat: +(args.lat ?? 31.7832247), lon: +(args.lon ?? 35.2177684), heading: +(args.heading ?? 124) };
const DT = 1 / 60;

// Close-up cameras: which bone to look at, offset of the target, where the camera is
// (degrees around the character, 0 = in front of the face), distance, height, fov.
const CLOSEUPS = [
  { name: 'front', bone: 'Spine1', orbit: 20, dist: 4.2, up: 0.25, fov: 32 },
  { name: 'sun side', bone: 'Spine1', orbit: 90, dist: 4.2, up: 0.25, fov: 32 },
  { name: 'back', bone: 'Spine1', orbit: 180, dist: 4.2, up: 0.5, fov: 32 },
  { name: 'other side', bone: 'Spine1', orbit: -90, dist: 4.2, up: 0.25, fov: 32 },
  { name: 'face', bone: 'Head', y: 0.03, orbit: 25, dist: 1.5, up: 0.05, fov: 24 },
  { name: 'face side', bone: 'Head', y: 0.03, orbit: 80, dist: 1.5, up: 0.05, fov: 24 },
  { name: 'hat back', bone: 'Head', y: 0.12, orbit: 165, dist: 1.6, up: 0.3, fov: 26 },
  { name: 'beard', bone: 'Neck', y: -0.02, orbit: 5, dist: 1.4, up: 0, fov: 24 },
  { name: 'hand', bone: 'RightHand', orbit: -40, dist: 1.3, up: 0.1, fov: 22 },
  { name: 'tallit back', bone: 'Spine1', orbit: 200, dist: 2.2, up: 0.4, fov: 28 },
  { name: 'tallit front', bone: 'Spine1', orbit: 40, dist: 2.2, up: 0.1, fov: 28 },
  { name: 'shoes', bone: 'LeftFoot', orbit: 50, dist: 1.6, up: 0.35, fov: 26 },
];

// Input scripts: [seconds, input]; `grab` = [first second, step, count]; cam as above.
const side = { bone: null, orbit: 90, dist: 5, up: 0.1, fov: 30 };
const RUNS = {
  idle: { script: [[7, {}]], grab: [0.5, 0.5, 12], cam: { ...side, orbit: 25 } },
  walk: { script: [[4, { moveY: 0.31 }]], grab: [2, 0.1, 12], cam: side },
  walkback: { script: [[4, { moveY: 0.31 }]], grab: [2, 0.1, 12], cam: { ...side, orbit: 180, up: 0.7 } },
  run: { script: [[4, { moveY: 1 }]], grab: [2, 0.06, 12], cam: side },
  runback: { script: [[4, { moveY: 1 }]], grab: [2, 0.06, 12], cam: { ...side, orbit: 180, up: 0.7 } },
  sprint: { script: [[4, { moveY: 1, sprint: true }]], grab: [2, 0.05, 12], cam: side },
  start: { script: [[1, {}], [1.2, { moveY: 1 }], [1.5, {}]], grab: [0.95, 0.15, 18], cam: side },
  turn: { script: [[1.5, { moveY: 1 }], [0.7, { moveX: 1 }], [0.7, { moveY: -1 }], [0.7, { moveX: -1 }]], grab: [1.4, 0.12, 18], cam: { world: true, orbit: 60, dist: 7, up: 1.2, fov: 30 } },
  jump: { script: [[0.5, {}], [0.3, { jump: true }], [1.6, {}]], grab: [0.45, 0.08, 18], cam: side },
  hardland: { script: [[0.3, {}], [0.05, { boost: true }], [6, {}]], grab: [1.7, 0.06, 18], cam: side },
  glide: { script: [[0.3, {}], [0.05, { boost: true }], [0.7, {}], [6, { jump: true }]], grab: [0.6, 0.12, 18], cam: { ...side, orbit: 130, up: 0.8, dist: 6 } },
  glideback: { script: [[0.3, {}], [0.05, { boost: true }], [0.7, {}], [6, { jump: true }]], grab: [1.6, 0.12, 12], cam: { ...side, orbit: 180, up: 1.4, dist: 6 } },
  bank: { script: [[0.3, {}], [0.05, { boost: true }], [0.7, {}], [0.5, { jump: true }], [1.2, { jump: true, moveX: 1 }], [1.6, { jump: true, moveX: -1 }]], grab: [1.4, 0.15, 18], cam: { ...side, orbit: 180, up: 1.2, dist: 6 } },
  dive: { script: [[0.3, {}], [0.05, { boost: true }], [0.7, {}], [4, { jump: true, moveY: 1 }]], grab: [1.2, 0.08, 12], cam: { ...side, orbit: 150, up: 0.6, dist: 6 } },
};

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: +(args.w ?? 960), height: +(args.h ?? 960) }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error' || /shader|GL_|WebGL/i.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 1500)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(`${args.url ?? 'http://127.0.0.1:5217'}/?capture&${args.query ?? ''}`);
await page.waitForFunction(() => window.debug?.player && window.debug?.world && window.debug.character.loaded, null, { timeout: 90000 });
await page.evaluate(({ PLACE, night }) => {
  const d = window.debug, p = d.world.projection.project(PLACE.lat, PLACE.lon);
  d.setNight(night);
  const h = (PLACE.heading * Math.PI) / 180;
  window.__place = { x: p.x, y: d.world.terrain.heightAt(p.x, p.z) + 0.05, z: p.z, heading: Math.PI - h };
  d.player.reset(window.__place);
  d.playerCamera.snapTo(d.player.snapshot());
}, { PLACE, night: +(args.night ?? 0) });
await page.waitForTimeout(1500);
await page.waitForFunction(() => { const w = window.debug.world.stats(); const n = performance.now(); if (w.loading || window.debug.world._builds?.size) window.__idle = n; window.__idle ??= n; return n - window.__idle > 1500; }, null, { timeout: 90000, polling: 200 }).catch(() => console.log('streaming did not settle'));

await page.evaluate(() => {
  const d = window.debug, { THREE, renderer, player, playerCamera, character, camera, lighting, post, pedestrians, traffic } = d;
  renderer.setAnimationLoop(null);
  pedestrians.mesh.visible = false;
  d.scene.traverse((o) => { if (/ResidentCrowd|Residents|RiggedPedestrians/i.test(o.name)) o.visible = false; });
  if (pedestrians.residents) pedestrians.residents.group.visible = false;
  traffic.group.visible = false;
  const bone = (n) => character.object3D.getObjectByName(`mixamorig${n}`) ?? character.object3D.getObjectByName(`mixamorig:${n}`);
  const v = new THREE.Vector3();
  const cap = (window.__cap = {
    bone,
    reset() { player.reset(window.__place); player.update(1 / 60, {}); character.update(player.snapshot(), 1 / 60); playerCamera.snapTo(player.snapshot()); },
    step(dt, input = {}) {
      const yaw = cap.yaw ??= player.yaw;
      player.update(dt, { cameraYaw: yaw, ...input });
      const s = player.snapshot();
      character.update(s, dt);
      cap.snap = s;
      const bad = character.rig?.list.find((b) => !Number.isFinite(b.o.quaternion.x + b.p.x));
      if (bad && !cap.bad) { cap.bad = true; console.error('NaN pose', bad.o.name, JSON.stringify({ s, gait: character.gait, w: character.weights, phase: character.phase, feet: character._feet.map((f) => [f.ball, f.ankle, f.err, f.h, f.tilt]), look: character._look, drop: character._drop, terrain: character._terrain, yr: character._yawRate, acc: character._accF })); }
      return s;
    },
    view(c) {
      const s = cap.snap ?? player.snapshot();
      character.object3D.updateMatrixWorld(true);
      if (c.bone) bone(c.bone).getWorldPosition(v);
      else { v.set(s.position.x, s.position.y + 0.95, s.position.z); }
      v.y += c.y ?? 0;
      const face = c.world ? cap.yaw : s.yaw;
      const a = face + Math.PI + (c.orbit * Math.PI) / 180;
      camera.position.set(v.x + Math.sin(a) * c.dist, v.y + c.up, v.z + Math.cos(a) * c.dist);
      camera.fov = c.fov; camera.near = 0.1; camera.updateProjectionMatrix(); camera.lookAt(v); camera.updateMatrixWorld();
      lighting.csm.updateFrustums();
    },
    render(dt) { lighting.update(); post.render(dt); },
    sheet(cols, rows, w, h) {
      const c = document.createElement('canvas'); c.width = cols * w; c.height = rows * h;
      const g = c.getContext('2d'); let i = 0;
      return {
        add(label) {
          const src = renderer.domElement, x = (i % cols) * w, y = Math.floor(i / cols) * h; i++;
          const k = Math.min(src.width / w, src.height / h), sw = w * k, sh = h * k;
          g.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, x, y, w, h);
          g.font = '15px sans-serif'; g.fillStyle = '#000'; g.fillText(label, x + 7, y + 19); g.fillStyle = '#fff'; g.fillText(label, x + 6, y + 18);
        },
        data: () => c.toDataURL('image/jpeg', 0.9),
      };
    },
  });
});
// --debug noao,noshadow,normals,nopost: find out where an artefact comes from.
if (args.debug) await page.evaluate((flags) => {
  const d = window.debug;
  if (flags.includes('noao')) d.post.gtao.enabled = false;
  if (flags.includes('nopost')) d.post.enabled = false;
  if (flags.includes('noshadow')) d.character.object3D.traverse((o) => (o.receiveShadow = false));
  if (flags.includes('normals')) d.character.object3D.traverse((o) => { if (o.isMesh) o.material = new d.THREE.MeshNormalMaterial({ side: d.THREE.DoubleSide }); });
}, args.debug.split(','));
const save = (name, data) => { writeFileSync(join(out, `${name}.jpg`), Buffer.from(data.split(',')[1], 'base64')); console.log('saved', join(out, `${name}.jpg`)); };

if (want('closeups')) {
  save('closeups', await page.evaluate(async ({ CLOSEUPS, DT }) => {
    const c = window.__cap; c.yaw = null; c.reset();
    for (let i = 0; i < 90; i++) c.step(DT);
    const sheet = c.sheet(4, 3, 480, 480);
    for (const v of CLOSEUPS) { c.view(v); c.render(DT); c.render(DT); sheet.add(v.name); await new Promise((r) => setTimeout(r)); }
    return sheet.data();
  }, { CLOSEUPS, DT }));
}
if (args.legs) console.log(JSON.stringify(await page.evaluate((DT) => {
  const c = window.__cap, ch = window.debug.character; c.yaw = null; c.reset();
  for (let i = 0; i < 120; i++) c.step(DT);
  return { slope: c.snap.slopeDeg, drop: ch._drop, terrain: ch._terrain, legs: ch._feet.map((f) => ({ h: f.h, tilt: f.tilt, reach: f.thigh.p.distanceTo(f.foot.p) / f.legLength, err: f.err.length() })) };
}, DT)));
if (args.view) { // one large picture: --view "face side"
  for (const name of args.view.split(',')) save(`view-${name.replace(/ /g, '-')}`, await page.evaluate(async ({ v, DT }) => {
    const c = window.__cap; c.yaw = null; c.reset();
    for (let i = 0; i < 90; i++) c.step(DT);
    const W = window.debug.renderer.domElement.width, H = window.debug.renderer.domElement.height;
    const sheet = c.sheet(1, 1, W, H); c.view(v); c.render(DT); c.render(DT); sheet.add(v.name); return sheet.data();
  }, { v: CLOSEUPS.find((c) => c.name === name), DT }));
}
for (const [id, r] of Object.entries(RUNS)) {
  if (!only?.includes(id)) continue;
  save(id, await page.evaluate(async ({ r, DT }) => {
    const c = window.__cap; c.yaw = null; c.reset();
    const sheet = c.sheet(6, Math.ceil(r.grab[2] / 6), 320, 420);
    let t = 0, next = r.grab[0], n = 0;
    for (const [secs, input] of r.script) {
      for (let i = 0; i < Math.round(secs / DT); i++) {
        const s = c.step(DT, input); t += DT;
        if (n < r.grab[2] && t >= next - 1e-6) {
          c.view(r.cam); c.render(DT);
          sheet.add(`${t.toFixed(2)}s ${s.state} ${s.speed.toFixed(1)}m/s ${window.debug.character.clip ?? ''}`);
          n++; next += r.grab[1]; await new Promise((q) => setTimeout(q));
        }
      }
    }
    return sheet.data();
  }, { r, DT }));
}
if (want('slide')) {
  // Foot sliding: while the ball of a foot is down (within 3 cm of its lowest height in the run,
  // above the terrain under it) it should not move in the world. Mean path per stance and share of the body's travel.
  const speeds = [1.4, 2.2, 3.2, 4.5, 6, 8];
  const rows = await page.evaluate(({ speeds }) => {
    const c = window.__cap, d = window.debug, v = new d.THREE.Vector3(), out = [];
    for (const speed of speeds) {
      c.yaw = null; c.reset();
      const input = speed > 4.5 ? { moveY: speed / 8, sprint: true } : { moveY: speed / 4.5 };
      const tracks = { Left: [], Right: [] };
      let body = 0, sum = 0;
      for (let i = 0; i < 60 * 5; i++) {
        const s = c.step(1 / 60, input);
        if (i < 90) continue;
        body += s.horizontalSpeed / 60; sum += s.horizontalSpeed;
        d.character.object3D.updateMatrixWorld(true);
        for (const k of ['Left', 'Right']) { c.bone(`${k}ToeBase`).getWorldPosition(v); tracks[k].push([v.x, v.y - d.world.collision.terrainHeight(v.x, v.z), v.z]); }
      }
      const drifts = []; let frames = 0, slid = 0;
      for (const k of ['Left', 'Right']) {
        const tr = tracks[k], low = [...tr.map((q) => q[1])].sort((a, b) => a - b)[3];
        let path = 0, len = 0;
        const end = () => { if (len >= 3) { drifts.push(path); slid += path; frames += len; } path = 0; len = 0; };
        for (let i = 1; i < tr.length; i++) {
          if (tr[i][1] < low + 0.03 && tr[i - 1][1] < low + 0.03) { path += Math.hypot(tr[i][0] - tr[i - 1][0], tr[i][2] - tr[i - 1][2]); len++; } else end();
        }
        end();
      }
      out.push({ wanted: speed, speed: +(sum / 210).toFixed(2), stances: drifts.length, perStanceCm: +((100 * slid) / Math.max(1, drifts.length)).toFixed(1), slideSpeed: +(slid / Math.max(1 / 60, frames / 60)).toFixed(2) });
    }
    return out;
  }, { speeds });
  console.table(rows);
  writeFileSync(join(out, 'slide.json'), JSON.stringify(rows, null, 1));
}
await browser.close();
