// node tools/crowd/shoot.mjs --out <dir> --url <dev server> --script <file.mjs>
// The script exports default async (shot, page): shot(name) saves a picture of the line-up page.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const [k, ...v] = s.trim().split(' '); return [k, v.join(' ')]; }));
mkdirSync(args.out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('console', (m) => { if (/error|warn/.test(m.type())) console.log(m.text().slice(0, 1200)); });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(`${args.url}/tools/crowd/lineup.html`);
  await page.waitForFunction(() => window.lineup, null, { timeout: 40000 });
  const { default: run } = await import(pathToFileURL(resolve(args.script)).href);
  await run((name) => page.screenshot({ path: join(args.out, `${name}.jpg`), type: 'jpeg', quality: 90 }), page);
} finally { await browser.close(); }
