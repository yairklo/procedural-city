// Records the real game to video, frame by frame, on a virtual clock: smooth at any render speed.
//   node tools/capture/record.mjs --scene flight|street|rabbi --out docs.mp4 [--query quality=ultra]
//        [--size 1280x720] [--fps 30] [--seconds 20] [--url http://127.0.0.1:5199] [--live]
// The game pauses for tile streaming between frames unless --live is given, so without --live the
// video shows neither real frame rate nor pop-in: never use it as a performance claim.
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const [k, ...v] = s.trim().split(' '); return [k, v.join(' ')]; }));
const [width, height] = (args.size ?? '1280x720').split('x').map(Number);
const fps = Number(args.fps ?? 30), live = 'live' in args;

// Camera scenes: [seconds, lat, lon, height above ground, heading, pitch]; smooth between keys.
// Player scenes: where to stand, then keys held from..to (seconds) and camera orbit.
const SCENES = {
  flight: { seconds: 26, night: 0, fov: 60, keys: [
    [0, 31.7862, 35.2085, 95, 118, -14], [5, 31.7838, 35.2150, 62, 122, -13], [10, 31.7806, 35.2212, 70, 108, -14],
    [15, 31.7776, 35.2262, 48, 92, -10], [20, 31.7766, 35.2318, 58, 74, -12], [26, 31.7752, 35.2378, 105, 322, -17],
  ] },
  street: { seconds: 20, night: 0, fov: 62, keys: [
    [0, 31.7832247, 35.2177684, 1.75, 304, 4], [7, 31.78345, 35.21738, 1.75, 300, 4], [7.01, 31.7838, 35.21243, 1.75, 359, 2],
    [14, 31.78425, 35.21242, 1.75, 359, 2], [14.01, 31.7836, 35.21308, 1.75, 345, 3], [20, 31.78405, 35.21303, 1.75, 345, 3],
  ] },
  rabbi: { seconds: 26, night: 0, player: { lat: 31.7832247, lon: 35.2177684, heading: 304, zoom: 3.6, pitch: 0.12 }, input: [
    ['KeyW', 3, 25.5], ['ShiftLeft', 7, 12], ['Space', 12.5, 12.7], ['KeyE', 15, 15.1], ['Space', 16.2, 24], ['KeyA', 18, 19.5], ['KeyD', 20, 21.6],
  ], orbit: [[0, 150], [2.6, 60], [5, 0], [26, 0]] },
};
const scene = SCENES[args.scene ?? 'flight'];
const seconds = Number(args.seconds ?? scene.seconds), from = Number(args.from ?? 0);

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window), now = performance.now.bind(performance);
  const vt = (window.__vt = { on: false, t: 0, queue: [], start() { this.t = now(); this.on = true; }, step(ms) { this.t += ms; const q = this.queue; this.queue = []; for (const f of q) f(this.t); } });
  window.requestAnimationFrame = (f) => (vt.on ? vt.queue.push(f) : raf(f));
  performance.now = () => (vt.on ? vt.t : now());
});
await page.goto(`${args.url ?? 'http://127.0.0.1:5199'}/?capture&${args.query ?? 'quality=high'}`);
await page.waitForFunction(() => window.debug?.player && window.debug?.world, null, { timeout: 90000 });
await page.addStyleTag({ content: '#hud, body > div:not(#app) { display: none !important }' });

await page.evaluate((s) => {
  const d = window.debug, { world, player, playerCamera, camera, freeCam } = d;
  d.setNight(s.night ?? 0);
  if (s.player) {
    const p = world.projection.project(s.player.lat, s.player.lon);
    player.reset({ x: p.x, y: world.terrain.heightAt(p.x, p.z) + 0.3, z: p.z, heading: Math.PI - (s.player.heading * Math.PI) / 180 });
    playerCamera.snapTo(player.snapshot());
    playerCamera.zoom = s.player.zoom; playerCamera.pitch = s.player.pitch;
    return;
  }
  playerCamera.enabled = false;
  freeCam.enable();
  const K = s.keys.map(([t, lat, lon, h, head, pitch]) => { const p = world.projection.project(lat, lon); return { t, v: [p.x, p.z, world.terrain.heightAt(p.x, p.z) + h, head, pitch], h }; });
  for (let i = 1; i < K.length; i++) while (K[i].v[3] - K[i - 1].v[3] > 180) K[i].v[3] -= 360;
  for (let i = 1; i < K.length; i++) while (K[i].v[3] - K[i - 1].v[3] < -180) K[i].v[3] += 360;
  window.__scene = 0;
  freeCam.update = () => {
    const t = window.__scene;
    let i = Math.max(0, K.findIndex((k) => k.t > t) - 1);
    if (t >= K[K.length - 1].t) i = K.length - 2;
    const a = K[i], b = K[i + 1], dt = b.t - a.t, u = Math.min(1, Math.max(0, (t - a.t) / dt));
    const cut = (k, l) => !k || !l || Math.abs(l.t - k.t) < 0.1; // two keys at one time: a cut
    const at = (n) => {
      const m0 = cut(K[i - 1], a) ? (b.v[n] - a.v[n]) : ((b.v[n] - K[i - 1].v[n]) / (b.t - K[i - 1].t)) * dt;
      const m1 = cut(b, K[i + 2]) ? (b.v[n] - a.v[n]) : ((K[i + 2].v[n] - a.v[n]) / (K[i + 2].t - a.t)) * dt;
      const u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * a.v[n] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b.v[n] + (u3 - u2) * m1;
    };
    const x = at(0), z = at(1), h = (at(3) * Math.PI) / 180, p = (at(4) * Math.PI) / 180;
    const y = a.h < 5 ? world.terrain.heightAt(x, z) + a.h : at(2); // walking: follow the ground
    camera.position.set(x, y, z);
    camera.fov = s.fov; camera.updateProjectionMatrix();
    camera.lookAt(x + Math.sin(h) * Math.cos(p), y + Math.sin(p), z - Math.cos(h) * Math.cos(p));
    camera.updateMatrixWorld();
  };
}, scene);

const idle = (quiet, timeout) => page.evaluate(([quiet, timeout]) => new Promise((res) => {
  const w = window.debug.world, t0 = Date.now(); let since = Date.now();
  const f = () => { if (w.stats().loading || w._builds?.size) since = Date.now(); if (Date.now() - since >= quiet) res(true); else if (Date.now() - t0 > timeout) res(false); else setTimeout(f, 15); };
  f();
}), [quiet, timeout]);
await page.evaluate((t) => { window.__scene = t; }, from);
await page.waitForTimeout(1500);
if (!(await idle(1200, 60000))) console.log('streaming did not settle before the start');

const out = args.out ?? 'video.mp4';
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
await page.evaluate(() => window.__vt.start());
await page.waitForTimeout(300); // the pending real frame hands over to the virtual clock
const yaw0 = scene.player ? await page.evaluate(() => window.debug.playerCamera.yaw) : 0;
const down = new Set(), n = Math.round(seconds * fps), started = Date.now();
let stalled = 0;
for (let i = 0; i < n; i++) {
  const t = from + i / fps;
  for (const [key, a, b] of scene.input ?? []) {
    const id = `${key}@${a}`;
    if (t >= a && t < b && !down.has(id)) { down.add(id); await page.keyboard.down(key); }
    if (t >= b && down.has(id)) { down.delete(id); await page.keyboard.up(key); }
  }
  if (!live && i % 3 === 0 && !(await idle(0, 4000))) stalled++;
  const orbit = scene.orbit && (() => { const o = scene.orbit, k = Math.max(1, o.findIndex(([q]) => q > t)), [t0, a] = o[k - 1], [t1, b] = o[k] ?? o[k - 1]; const u = Math.min(1, Math.max(0, (t - t0) / Math.max(1e-6, t1 - t0))); return t >= o[o.length - 2][0] ? null : ((a + (b - a) * u * u * (3 - 2 * u)) * Math.PI) / 180; })();
  const jpg = await page.evaluate(([t, ms, yaw]) => {
    window.__scene = t;
    if (yaw !== null && yaw !== undefined) window.debug.playerCamera.yaw = yaw;
    window.__vt.step(ms);
    return window.debug.renderer.domElement.toDataURL('image/jpeg', 0.93).slice(23); // same task as the render
  }, [t, 1000 / fps, orbit === null || orbit === undefined ? null : yaw0 + orbit]);
  if (!ff.stdin.write(Buffer.from(jpg, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
}
ff.stdin.end();
await new Promise((r) => ff.once('close', r));
await browser.close();
console.log(`${out}: ${n} frames in ${((Date.now() - started) / 1000).toFixed(0)} s${stalled ? `, streaming still busy at ${stalled} checks` : ''}`);
