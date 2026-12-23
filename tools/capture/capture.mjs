// Takes the fixed shots of shots.mjs in a real browser on the machine's GPU.
//   node tools/capture/capture.mjs --out Docs/graphics-overhaul/shots/before [--only 01,05] [--url http://127.0.0.1:5199] [--query quality=ultra] [--size 1600x900]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { SHOTS } from './shots.mjs';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const [k, ...v] = s.trim().split(' '); return [k, v.join(' ')]; }));
const out = args.out ?? 'shots';
const [width, height] = (args.size ?? '1600x900').split('x').map(Number);
const only = args.only?.split(',');
const shots = SHOTS.filter((s) => !only || only.some((o) => s.id.startsWith(o)));
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error' || /shader|GL_|WebGL/i.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 1500)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(`${args.url ?? 'http://127.0.0.1:5199'}/?capture&${args.query ?? ''}`);
await page.waitForFunction(() => window.debug?.player && window.debug?.world, null, { timeout: 90000 });
await page.addStyleTag({ content: '#hud, body > div:not(#app) { display: none !important }' });
const gpu = await page.evaluate(() => { const g = window.debug.renderer.getContext(); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; });
console.log('GPU:', gpu);
const report = { gpu, width, height, shots: [] };

for (const s of shots) {
  const t0 = Date.now();
  await page.evaluate((s) => {
    const d = window.debug, { world, player, playerCamera, camera, freeCam, THREE } = d;
    const p = world.projection.project(s.lat, s.lon);
    d.setNight(s.night ?? 0);
    const h = (s.heading * Math.PI) / 180;
    if (freeCam.enabled) freeCam.disable();
    playerCamera.enabled = true;
    const y = world.terrain.heightAt(p.x, p.z);
    window.__shot = null;
    if (s.player) {
      player.reset({ x: p.x, y: y + 0.3, z: p.z, heading: Math.PI - h });
      playerCamera.snapTo(player.snapshot());
      if (s.zoom) { playerCamera.zoom = s.zoom; playerCamera.yaw += ((s.orbit ?? 0) * Math.PI) / 180; playerCamera.pitch = s.pitchRad ?? 0.2; }
      return;
    }
    // Park the player below the camera so the right cells stream in at full detail.
    player.reset({ x: p.x + 40 * Math.sin(h + 2.6), y: y + 0.3, z: p.z - 40 * Math.cos(h + 2.6), heading: 0 });
    playerCamera.enabled = false;
    freeCam.enable();
    const pitch = (s.pitch * Math.PI) / 180;
    const place = () => {
      camera.position.set(p.x, y + s.h, p.z);
      camera.fov = s.fov; camera.updateProjectionMatrix();
      camera.lookAt(p.x + Math.sin(h) * Math.cos(pitch), y + s.h + Math.sin(pitch), p.z - Math.cos(h) * Math.cos(pitch));
      camera.updateMatrixWorld();
    };
    freeCam.update = place; // hold still (restored by reload)
    place();
  }, s);
  // Wait until streaming is idle, then let shaders, shadows and people settle.
  await page.waitForFunction(() => { const w = window.debug.world.stats(); const n = performance.now(); if (w.loading || window.debug.world._builds?.size) window.__idle = n; window.__idle ??= n; return n - window.__idle > 1500; }, null, { timeout: 90000, polling: 200 }).catch(() => console.log('  streaming did not settle'));
  await page.evaluate(() => { window.__idle = null; });
  const stats = await page.evaluate(() => new Promise((res) => {
    let n = 0, t = performance.now();
    const f = () => { if (++n < 12) return requestAnimationFrame(f); const i = window.debug.renderer.info; res({ ms: +((performance.now() - t) / 12).toFixed(1), calls: i.render.calls, tris: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures }); };
    requestAnimationFrame(f);
  }));
  await page.screenshot({ path: join(out, `${s.id}.jpg`), type: 'jpeg', quality: 88, timeout: 60000 });
  report.shots.push({ id: s.id, ...stats });
  console.log(s.id, JSON.stringify(stats), `${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 1));
await browser.close();
