// Where the triangles come from, per mesh name, at one shot: node tools/capture/tris.mjs --only 09 [--query quality=high]
import { chromium } from 'playwright-core';
import { SHOTS } from './shots.mjs';
const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const [k, ...v] = s.trim().split(' '); return [k, v.join(' ')]; }));
const s = SHOTS.find((x) => x.id.startsWith(args.only ?? '09'));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`${args.url ?? 'http://127.0.0.1:5199'}/?capture&${args.query ?? 'quality=high'}`);
await page.waitForFunction(() => window.debug?.player && window.debug?.world, null, { timeout: 90000 });
await page.evaluate((s) => { const d = window.debug, p = d.world.projection.project(s.lat, s.lon); d.player.reset({ x: p.x, y: d.world.terrain.heightAt(p.x, p.z) + 0.3, z: p.z, heading: 0 }); }, s);
await page.waitForTimeout(3000);
await page.waitForFunction(() => { const w = window.debug.world; if (w.stats().loading || w._builds?.size) window.__i = performance.now(); window.__i ??= performance.now(); return performance.now() - window.__i > 1500; }, null, { timeout: 60000, polling: 200 }).catch(() => console.log('streaming did not settle'));
const rows = await page.evaluate(() => {
  const sum = {};
  window.debug.scene.traverseVisible((o) => {
    if (!o.isMesh) return;
    const g = o.geometry, t = ((g.index ?? g.attributes.position)?.count ?? 0) / 3, n = o.isInstancedMesh ? o.count : 1;
    const r = (sum[o.name || o.parent?.name || '?'] ??= { each: 0, instances: 0, meshes: 0, total: 0, shadow: false });
    r.each = Math.round(t); r.instances += n; r.meshes++; r.total += t * n; r.shadow ||= o.castShadow;
  });
  return Object.entries(sum).map(([name, r]) => ({ name, ...r, total: Math.round(r.total) })).sort((a, b) => b.total - a.total).slice(0, 26);
});
console.table(rows);
await browser.close();
