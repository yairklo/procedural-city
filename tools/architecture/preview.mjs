// Draws facade plans as elevations, one sheet per style, to judge proportions by eye.
//   node tools/architecture/preview.mjs [--style ottoman] [--out DIR] [--svg] [--scale 26]
// PNG sheets need Chrome (playwright-core, like tools/capture); --svg writes the drawings only.
// Seen from the street, so u runs from right to left (see grammar.js).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { planBuilding } from '../../src/city/architecture/grammar.js';
import { JOINERY, STYLES, variantsOf } from '../../src/city/architecture/styles.js';

const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(`--${k}`); return i < 0 ? d : argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined ? true : argv[i + 1]; };
const OUT = arg('out', 'Docs/graphics-overhaul/phase-2/architecture'), S = +arg('scale', 26);
const hex = (c) => `#${c.toString(16).padStart(6, '0')}`;
const shade = (c, k) => { const f = (x) => Math.max(0, Math.min(255, Math.round(x * k))); return `rgb(${f(c >> 16)},${f((c >> 8) & 255)},${f(c & 255)})`; };
const n = (x) => +x.toFixed(2);

/** Outline of an opening in drawing units: x to the right, y down; grow = metres added all round but the bottom. */
function path(o, X, Y, grow = 0) {
  const a = X(o.u1 + grow), b = X(o.u0 - grow), y0 = Y(o.v0), ys = Y(o.v1 - o.rise), top = Y(o.v1 + grow), w = b - a;
  if (o.shape === 'circle') return `M${n(a)} ${n((y0 + top) / 2)}a${n(w / 2)} ${n(w / 2)} 0 1 1 ${n(w)} 0a${n(w / 2)} ${n(w / 2)} 0 1 1 ${n(-w)} 0z`;
  if (o.shape === 'flat') return `M${n(a)} ${n(y0)}V${n(top)}H${n(b)}V${n(y0)}z`;
  const h = ys - top;
  if (o.shape === 'pointed') return `M${n(a)} ${n(y0)}V${n(ys)}Q${n(a)} ${n(ys - h * 0.62)} ${n((a + b) / 2)} ${n(top)}Q${n(b)} ${n(ys - h * 0.62)} ${n(b)} ${n(ys)}V${n(y0)}z`;
  const r = (w * w / 4 + h * h) / (2 * h);
  return `M${n(a)} ${n(y0)}V${n(ys)}A${n(r)} ${n(r)} 0 0 1 ${n(b)} ${n(ys)}V${n(y0)}z`;
}

function drawFront(plan, f, x0, yBase) {
  const unit = plan.units[f.unit], out = [], X = (u) => x0 + (f.u1 - u) * S, Y = (v) => yBase - v * S;
  const rect = (u0, u1, v0, v1, fill, extra = '') => out.push(`<rect x="${n(X(u1))}" y="${n(Y(v1))}" width="${n((u1 - u0) * S)}" height="${n((v1 - v0) * S)}" fill="${fill}" ${extra}/>`);
  const line = (u0, v0, u1, v1, c, w = 0.7, o = 1) => out.push(`<path d="M${n(X(u0))} ${n(Y(v0))}L${n(X(u1))} ${n(Y(v1))}" stroke="${c}" stroke-width="${w}" opacity="${o}" fill="none"/>`);
  const col = unit.color, gLow = Math.min(f.g0, f.g1), rnd = (i, j) => { const x = Math.sin(i * 127.1 + j * 311.7 + f.edge * 17 + unit.id * 7) * 43758.5; return x - Math.floor(x); };
  // Stones.
  for (const s of unit.storeys) {
    const c = s.stone?.tint ?? col, ch = s.stone?.course ?? unit.stone.course;
    rect(f.u0, f.u1, Math.max(s.v0, gLow), s.v1, shade(c, 0.97));
    if (s.v1 <= gLow) continue;
    let j = 0;
    for (let v = Math.max(s.v0, gLow); v < s.v1 - 0.05; v += ch, j++) {
      const h = Math.min(ch, s.v1 - v);
      let u = f.u0 - rnd(j, s.i) * 0.5, i = 0;
      while (u < f.u1) {
        const w = 0.32 + rnd(i, j + s.i * 90) * 0.42, a = Math.max(u, f.u0), b = Math.min(u + w, f.u1);
        const k = unit.stone.banded && s.i === 0 ? (j % 2 ? 0.8 : 1.05) : 0.93 + rnd(i + 5, j + s.i * 31) * 0.13;
        if (b - a > 0.02) rect(a + 0.008, b - 0.008, v + 0.008, v + h - 0.008, shade(c, k));
        u += w; i++;
      }
    }
  }
  for (const p of f.planes) { // the part in front is lighter and throws a shadow to the right
    rect(p.u0 - p.proj * 0.7, p.u0, p.v0, p.v1, '#2a1f12', 'opacity=".32"'); rect(p.u0, p.u1, p.v0 - p.proj * 0.7, p.v0, '#2a1f12', 'opacity=".32"');
    rect(p.u0, p.u1, p.v0, p.v1, '#fff', 'opacity=".22" stroke="#3a2c1c" stroke-width=".8"');
  }
  const trim = shade(col, 1.06), dark = shade(col, 0.62);
  // Parapet.
  const R = unit.roof, rc = R.stone?.tint ?? col;
  if (R.v1 > R.v0) {
    rect(f.u0, f.u1, R.v0, R.v1, shade(rc, R.kind === 'parapet' ? 0.99 : 0.9));
    if (R.kind === 'claypipe') for (let u = f.u0 + 0.12; u < f.u1; u += 0.17) for (let v = R.v0 + 0.12; v < R.v1 - 0.12; v += 0.15) out.push(`<circle cx="${n(X(u))}" cy="${n(Y(v))}" r="${n(0.055 * S)}" fill="#7d4a35"/>`);
    if (R.kind === 'balustrade') for (let u = f.u0 + 0.15; u < f.u1; u += 0.22) rect(u, u + 0.09, R.v0 + 0.08, R.v1 - 0.14, shade(col, 0.55));
    rect(f.u0, f.u1, R.v1 - R.coping.h, R.v1, shade(rc, 1.06), `stroke="${dark}" stroke-width=".5"`);
  } else out.push(`<path d="M${n(X(f.u1 + 0.35))} ${n(Y(R.v0))}L${n(X(f.u1 - 1.4))} ${n(Y(R.v0 + 1.5))}H${n(X(f.u0 + 1.4))}L${n(X(f.u0 - 0.35))} ${n(Y(R.v0))}z" fill="#a9623f" stroke="#6d3d27" stroke-width=".6"/>`);
  for (const q of f.quoins) { let j = 0; for (let v = q.v0; v < q.v1 - 0.1; v += q.course, j++) { const w = j % 2 ? q.long : q.short; const a = q.end ? f.u1 - w : f.u0; rect(a, a + w, v, Math.min(v + q.course, q.v1) - 0.01, trim, `stroke="${dark}" stroke-width=".4" stroke-opacity=".6"`); } }
  for (const p of f.pilasters) rect(p.u0, p.u1, p.v0, p.v1, trim, `stroke="${dark}" stroke-width=".5"`);
  for (const b of f.bands) {
    rect(f.u0, f.u1, b.v0, b.v1, b.kind === 'plinth' ? shade(col, 0.88) : trim, `stroke="${dark}" stroke-width=".4"`);
    if (b.dentils) for (let u = f.u0 + 0.1; u < f.u1 - 0.1; u += 0.28) rect(u, u + 0.14, b.v0 - 0.1, b.v0 + 0.03, shade(col, 0.8));
    if (b.kind !== 'plinth') rect(f.u0, f.u1, b.v0 - b.proj * 0.8, b.v0, '#3a2c1c', 'opacity=".28"');
  }
  for (const g of f.groups) if (g.relief) {
    const fake = { u0: g.u0, u1: g.u1, v0: g.relief.spring, v1: g.relief.spring + g.relief.rise, rise: g.relief.rise, shape: 'round' };
    out.push(`<path d="${path(fake, X, Y, g.relief.w)}" fill="${trim}" stroke="${dark}" stroke-width=".5"/><path d="${path(fake, X, Y)}" fill="${shade(col, 0.92)}" stroke="${dark}" stroke-width=".4"/>`);
  }
  for (const o of f.openings) {
    const s = o.surround;
    if (s && s.kind !== 'visor') {
      const only = s.kind === 'hood' || s.kind === 'voussoir';
      const box = only ? { ...o, v0: o.v1 - Math.max(o.rise, 0.01) } : o;
      out.push(`<path d="${path(box, X, Y, s.w)}" fill="${s.kind === 'rustic' ? shade(col, 0.84) : trim}" stroke="${dark}" stroke-width=".5"/>`);
      if (s.voussoirs) { // radial joints
        const cu = (o.u0 + o.u1) / 2, w = o.u1 - o.u0, sp = o.v1 - o.rise, rad = o.rise ? (w * w / 4 + o.rise * o.rise) / (2 * o.rise) : 3, cy = o.rise ? o.v1 - rad : o.v1 - 3, half = o.rise ? (o.rise >= w / 2 - 0.01 ? Math.PI / 2 : Math.asin(Math.min(1, w / 2 / rad))) : Math.asin(w / 2 / 3);
        for (let i = 0; i <= s.voussoirs; i++) { const t = lerp(-half, half, i / s.voussoirs); line(cu + Math.sin(t) * rad, Math.max(sp, cy + Math.cos(t) * rad), cu + Math.sin(t) * (rad + s.w), cy + Math.cos(t) * (rad + s.w), dark, 0.6, 0.8); }
        if (s.key) rect(cu - 0.09, cu + 0.09, o.v1 - 0.02, o.v1 + s.w + 0.05, shade(col, 1.1), `stroke="${dark}" stroke-width=".6"`);
      }
      if (s.kind === 'toothed') { let j = 0; for (let v = o.v0; v < o.v1 - o.rise; v += unit.stone.course, j++) if (j % 2) { const h = Math.min(unit.stone.course, o.v1 - o.rise - v); rect(o.u0 - s.w - 0.16, o.u0, v, v + h, trim, `stroke="${dark}" stroke-width=".4"`); rect(o.u1, o.u1 + s.w + 0.16, v, v + h, trim, `stroke="${dark}" stroke-width=".4"`); } }
    }
    if (s?.kind === 'visor') rect(o.u0 - 0.15, o.u1 + 0.15, o.v1 + 0.04, o.v1 + 0.14, shade(col, 0.85), `stroke="${dark}" stroke-width=".5"`);
    const fill = o.kind === 'entrance' ? hex(JOINERY[o.glazing.frame]) : o.kind === 'shop' ? (o.order.shut ? '#8f8f88' : '#5d5140') : '#38424a';
    out.push(`<path d="${path(o, X, Y)}" fill="${fill}" stroke="#241d15" stroke-width="1"/>`);
    // Shadow of the reveal: sun from the upper left.
    out.push(`<path d="M${n(X(o.u1))} ${n(Y(o.v0))}V${n(Y(o.v1 - o.rise))}h${n(o.reveal * 0.45 * S)}V${n(Y(o.v0))}z" fill="#000" opacity=".35"/>`);
    if (o.glazing) {
      const fr = o.kind === 'entrance' ? '#00000055' : hex(JOINERY[o.glazing.frame] ?? 0xffffff), w = o.u1 - o.u0;
      for (let i = 1; i <= o.glazing.mullions; i++) line(o.u0 + (w * i) / (o.glazing.mullions + 1), o.v0, o.u0 + (w * i) / (o.glazing.mullions + 1), o.v1 - o.rise, fr, 1.4);
      for (let i = 1; i <= o.glazing.transoms; i++) { const v = o.v0 + (o.v1 - o.rise - o.v0) * (o.glazing.transoms === 1 ? (o.rise ? 1 : 0.75) : i / 2); line(o.u0, v, o.u1, v, fr, 1.2); }
      if (o.kind === 'window') out.push(`<path d="${path(o, X, Y)}" fill="none" stroke="${fr}" stroke-width="1.3" opacity=".85"/>`);
    }
    if (o.grille) for (let u = o.u0 + 0.13; u < o.u1 - 0.05; u += 0.13) line(u, o.v0, u, o.v1 - o.rise * 0.6, '#1d1d1d', 0.8);
    if (o.sill) rect(o.u0 - o.sill.over, o.u1 + o.sill.over, o.v0 - o.sill.h, o.v0, trim, `stroke="${dark}" stroke-width=".5"`);
    if (o.shutters) {
      const c = hex(JOINERY[o.shutters.color]), t = o.shutters, leaf = (a, b) => { rect(a, b, o.v0, o.v1 - o.rise * 0.5, c, 'stroke="#222" stroke-width=".5"'); for (let v = o.v0 + 0.1; v < o.v1 - o.rise * 0.5; v += 0.1) line(a + 0.04, v, b - 0.04, v, '#000', 0.4, 0.4); };
      if (t.kind === 'roller' || t.kind === 'slider') { const d = (o.v1 - o.v0) * (1 - t.open); if (d > 0.05) { rect(o.u0, o.u1, o.v1 - d, o.v1, c, 'stroke="#555" stroke-width=".4"'); } }
      else if (t.open === 0) { leaf(o.u0, o.u0 + t.w); leaf(o.u1 - t.w, o.u1); }
      else { leaf(o.u0 - t.w * t.open, o.u0); leaf(o.u1, o.u1 + t.w * t.open); }
    }
    if (o.order?.sign) rect(o.u0, o.u1, o.order.sign.v0, o.order.sign.v1, hex(JOINERY[unit.joinery]), 'stroke="#222" stroke-width=".5"');
    if (o.order?.awning) out.push(`<path d="M${n(X(o.u1 + 0.1))} ${n(Y(o.v1 - o.rise + 0.05))}h${n((o.u1 - o.u0 + 0.2) * S)}l${n(0.15 * S)} ${n(0.6 * S)}h${n(-(o.u1 - o.u0 + 0.5) * S)}z" fill="${hex(o.order.awning)}" opacity=".93" stroke="#532" stroke-width=".5"/>`);
    if (o.order?.steps) for (let i = 0; i < o.order.steps; i++) rect(o.u0 - 0.2 - i * 0.1, o.u1 + 0.2 + i * 0.1, o.v0 - ((i + 1) * o.order.rise) / o.order.steps, o.v0 - (i * o.order.rise) / o.order.steps, trim, `stroke="${dark}" stroke-width=".5"`);
  }
  for (const b of f.balconies) {
    if (b.brackets) for (const u of b.brackets.at) { const h = b.brackets.h, w = b.brackets.w; rect(u - w / 2, u + w / 2, b.v - b.slab - h, b.v - b.slab, b.brackets.kind === 'stone' ? shade(col, 0.85) : '#222', `stroke="${dark}" stroke-width=".5"`); }
    rect(b.u0, b.u1, b.v - b.slab, b.v, shade(col, 0.95), `stroke="${dark}" stroke-width=".7"`);
    rect(b.u0, b.u1, b.v - b.slab - b.depth * 0.3, b.v - b.slab, '#2a1f12', 'opacity=".25"');
    const top = b.v + b.rail.h;
    if (b.rail.kind === 'solid') rect(b.u0, b.u1, b.v, top, shade(col, 1.0), `stroke="${dark}" stroke-width=".7"`);
    else { const c = b.rail.kind === 'balusters' ? shade(col, 0.95) : '#26261f'; line(b.u0, top, b.u1, top, c, 2); if (b.rail.kind === 'pipeRail') for (const k of [0.25, 0.5, 0.75]) line(b.u0, b.v + k * b.rail.h, b.u1, b.v + k * b.rail.h, c, 1.2); else for (let u = b.u0; u <= b.u1 + 0.01; u += b.rail.kind === 'balusters' ? 0.2 : 0.12) line(u, b.v, u, top, c, b.rail.kind === 'balusters' ? 3 : 0.9); if (b.rail.kind === 'ironOrnate') for (let u = b.u0 + 0.2; u < b.u1 - 0.1; u += 0.36) out.push(`<circle cx="${n(X(u))}" cy="${n(Y(b.v + 0.55))}" r="${n(0.13 * S)}" fill="none" stroke="${c}" stroke-width="1"/>`); }
    if (b.shape === 'curved') { line(b.u0, b.v - b.slab, b.u0, top, dark, 3); line(b.u1, b.v - b.slab, b.u1, top, dark, 3); }
    if (b.enclosed) rect(b.u0, b.u1, top, unit.storeys[b.storey].v1 - 0.25, b.enclosed === 'glazed' ? '#7e97a3' : b.enclosed === 'shutters' ? '#d9d2c0' : '#a59b88', 'stroke="#444" stroke-width=".7" opacity=".9"');
  }
  for (const x of f.extras) {
    if (x.kind === 'ac') { rect(x.u0, x.u1, x.v0, x.v1, '#dcdad2', 'stroke="#444" stroke-width=".7"'); out.push(`<circle cx="${n(X(x.u0 * 0.6 + x.u1 * 0.4))}" cy="${n(Y((x.v0 + x.v1) / 2))}" r="${n(0.2 * S)}" fill="#777"/>`); }
    else rect(x.u0, x.u1, x.v0, x.v1, x.kind === 'pipe' ? '#8c8578' : x.kind === 'cables' ? '#332c' : shade(col, 0.8), 'stroke="#555" stroke-width=".3"');
  }
  // Ground.
  out.push(`<path d="M${n(X(f.u1))} ${n(Y(f.g1))}L${n(X(f.u0))} ${n(Y(f.g0))}V${n(yBase + 14)}H${n(X(f.u1))}z" fill="#8a8172"/>`);
  return out.join('');
}
const lerp = (a, b, t) => a + (b - a) * t;

/** One building: its fronts on edge 0 (the street), as seen from outside. */
function drawBuilding(b, x, y) {
  const plan = planBuilding(b), fs = plan.fronts.filter((f) => f.edge === 0).sort((p, q) => q.u0 - p.u0), L = b.edges[0].len;
  return fs.map((f) => drawFront(plan, f, x + (L - f.u1) * S, y)).join('');
}
const box = (L, D = 12, slope = 0) => [{ len: L, nx: 0, nz: -1, g0: 0, g1: slope }, { len: D, nx: 1, nz: 0, street: false, g0: slope, g1: slope }, { len: L, nx: 0, nz: 1, street: false, g0: slope, g1: 0 }, { len: D, nx: -1, nz: 0, street: false }];
const man = (x, y) => `<g fill="#1f2a38"><circle cx="${x}" cy="${n(y - 1.62 * S)}" r="${n(0.12 * S)}"/><rect x="${n(x - 0.21 * S)}" y="${n(y - 1.48 * S)}" width="${n(0.42 * S)}" height="${n(1.48 * S)}" rx="4"/></g>`;

const SIZES = {
  ottoman: { h: [4.8, 8.4, 9, 12.2], l: [7.5, 10, 13] }, mandate: { h: [7.6, 10.8, 14.2], l: [11, 14, 18] }, commercial: { h: [8.6, 12.2, 15.6], l: [10, 13.5, 17] },
  modern: { h: [13.6, 17, 23.5], l: [17, 22, 27] }, blocks: { h: [10, 13.2, 16.4], l: [17, 21, 26] }, oldcity: { h: [4.4, 7.6, 10.4], l: [6, 8, 10.5] }, villa: { h: [4.8, 8.6, 12], l: [11, 14, 17] },
};
function sheet(style) {
  const parts = [], Z = SIZES[style], width = 1900, names = variantsOf(style);
  let y = 40, row = 0;
  for (const v of names) {
    const maxH = Math.max(...Z.h) + 1.8, items = [];
    let x = 20;
    y += maxH * S * (style === 'modern' ? 1 : 1);
    parts.push(`<text x="20" y="${n(y - maxH * S + 4)}" font-size="17" fill="#222">${STYLES[style].label}: ${v}</text>`);
    for (let i = 0; ; i++) {
      const L = Z.l[(i * 2 + row) % Z.l.length], h = v === 'hall' ? 11 : Z.h[(i + row) % Z.h.length], W = L * S;
      if (x + W > width - 20) break;
      const tile = (style === 'villa' && i % 2 === 1 && h < 11) || (style === 'ottoman' && i === 2 && v !== 'hall');
      items.push(drawBuilding({ seed: `${style}-${v}-${i}`, edges: box(L, 12, i === 3 ? 0.9 : 0), height: h, style: `${style}/${v}`, tileRoof: tile, kind: v === 'hall' ? 'religious' : 'building' }, x, y));
      x += W + (tile ? 30 : 16);
    }
    parts.push(...items, man(12, y));
    y += 34; row++;
  }
  // A long anonymous block, cut into houses, on a sloping street.
  const long = Math.floor((width - 40) / S);
  y += (Z.h[1] + 3.2) * S;
  parts.push(`<text x="20" y="${n(y - (Z.h[1] + 2.9) * S)}" font-size="17" fill="#222">One ${long} m footprint edge, cut into fronts, street climbs 1.8 m</text>`, drawBuilding({ seed: `${style}-long`, edges: box(long, 14, 1.8), height: Z.h[1] + 1.4, style, tags: {} }, 20, y));
  y += 24;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${n(y)}" viewBox="0 0 ${width} ${n(y)}" font-family="Arial"><rect width="100%" height="100%" fill="#c9d8e4"/>${parts.join('')}</svg>`;
}

mkdirSync(OUT, { recursive: true });
const only = arg('style', null), styles = only && only !== true ? [only] : Object.keys(STYLES), svgs = styles.map((s) => [s, sheet(s)]);
if (arg('svg', false)) for (const [s, svg] of svgs) writeFileSync(join(OUT, `${s}.svg`), svg);
else {
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1900, height: 1200 } });
  for (const [s, svg] of svgs) {
    await page.setContent(`<body style="margin:0">${svg}</body>`);
    await page.locator('svg').screenshot({ path: join(OUT, `${s}.jpg`), type: 'jpeg', quality: 82 });
    console.log(join(OUT, `${s}.jpg`));
  }
  await browser.close();
}
