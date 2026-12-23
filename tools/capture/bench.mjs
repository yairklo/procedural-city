// Runs the game's own ?bench flight (street / rooftops / aerial) on this machine's GPU and saves the numbers.
//   node tools/capture/bench.mjs --url http://127.0.0.1:5199 --out bench.json [--query quality=high] [--size 1600x900]
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const [k, ...v] = s.trim().split(' '); return [k, v.join(' ')]; }));
const [width, height] = (args.size ?? '1600x900').split('x').map(Number);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
await page.goto(`${args.url ?? 'http://127.0.0.1:5199'}/?bench&${args.query ?? ''}`);
await page.waitForFunction(() => window.benchResult, null, { timeout: 120000, polling: 500 });
const r = await page.evaluate(() => ({ ...window.benchResult, jsHeapMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576), memory: { ...window.debug.renderer.info.memory } }));
r.query = args.query ?? '';
console.log(r.gpu, r.resolution, r.query, 'heap', r.jsHeapMB, 'MB', JSON.stringify(r.memory));
console.table(r.phases);
if (args.out) writeFileSync(args.out, JSON.stringify(r, null, 1));
await browser.close();
