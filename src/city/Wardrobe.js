// Who lives here and what they wear. Pure data and choices; the shapes are in CrowdKit.js.
//
// The palette is sun-washed: creams, sand, olive, denim and charcoal, with a few quiet accents
// (terracotta, teal, wine), so people belong in front of limestone.

import { CAST_NAMES, isChild, maskOf } from './CrowdKit.js';

const WHITE = [0xe9e4d8, 0xe4e2dc, 0xdcd8cc];
const PALE = [0xe2dccd, 0xc9d2d6, 0xd9cdb8, 0xb9c4c4, 0xd8c6b6, 0xc7cdb9];
const MID = [0x8d9aa0, 0xa8927a, 0x7f8a72, 0x9a7264, 0x6f8598, 0xb09c84, 0x8c6f78, 0x5f7d7c];
const DEEP = [0x3c4654, 0x4c4a48, 0x4d5344, 0x5a4038, 0x3d5255, 0x56434f];
const DENIM = [0x3f506a, 0x55677f, 0x2f3b4f, 0x6d7f92];
const TROUSER = [0x7b705f, 0x9c8d74, 0x4a4a4c, 0x5a5d50, 0x3a4048, 0x857966];
const BLACK = [0x1d1c20, 0x201e21, 0x1b1d22];
const ACCENT = [0xa3553c, 0x3f7073, 0x8a3f45, 0xc09a55, 0x4c6a8a, 0x6e7a4b];
const SCARF = [0x5f4550, 0x4f6d78, 0xb7a68c, 0x5d5670, 0x6c7560, 0xc4b29e, 0x3f4660, 0x77808a];

/** Extra bits of the option mask, read by the shader (options 1-8 use the low byte). */
export const FLAG = Object.freeze({ child: 256, checks: 512, stripes: 1024, knit: 2048, keffiyeh: 4096, noShine: 8192 });

const frac = (x) => x - Math.floor(x);
/** Repeatable 0..1 numbers for one person. */
export function personal(a) {
  const s = (a.phase ?? 0) * 12.9898 + (a.skin ?? 0) * 78.233 + (a.hair ?? 0) * 37.719;
  let i = 0;
  return () => frac(Math.sin(s + ++i * 19.19) * 43758.5453);
}

/** Households: what the members of a group have in common. */
const COMMUNITIES = [
  ['secular', 0.27], ['haredi', 0.25], ['dati', 0.19], ['arab', 0.16], ['tourist', 0.08], ['soldier', 0.05],
];

export function pickCommunity(u) {
  for (const [name, w] of COMMUNITIES) if ((u -= w) < 0) return name;
  return 'secular';
}

/** Cast member for an adult / child of a community. `role` 0 = first adult, 1 = companion, 2+ = others. */
function castFor(community, { child, same, role, u }) {
  if (child) return u < 0.52 ? 'boy' : 'girl';
  const woman = same ? same === 'women' : role % 2 === 1 ? true : u < 0.45;
  switch (community) {
    case 'haredi': return woman ? 'modest' : 'haredi';
    case 'dati': return woman ? 'modest' : 'dati';
    case 'arab': return woman ? 'hijabi' : u > 0.72 ? 'elder' : 'man';
    case 'tourist': return woman ? 'woman' : 'tourist';
    case 'soldier': return 'soldier';
    default: return woman ? 'woman' : u > 0.82 ? 'elder' : 'man';
  }
}

/**
 * Dresses one person: { cast, color, lower, accent, mask, age, carry } (colours sRGB hex).
 * `about` may name the community and family role; without it a stable choice is made from the person.
 */
export function dress(a, about = {}) {
  const r = personal(a), pick = (list) => list[Math.floor(r() * list.length) % list.length];
  const child = a.scale < 0.8;
  const community = about.community ?? pickCommunity(r());
  const cast = about.cast ?? castFor(community, { child, same: about.same, role: about.role ?? 0, u: r() });
  const o = [];
  let flags = isChild(cast) ? FLAG.child : 0;
  let color = pick(MID), lower = pick(TROUSER), accent = pick(ACCENT), carry = null, hair = child || r() > 0.1 ? Math.min((a.hair ?? 0.4) * 0.78, (a.skin ?? 0) > 0.45 ? 0.5 : 1) : 0.85;
  // Mostly olive to tan skin, with the full range present.
  const maybe = (p, ...names) => { if (r() < p) { o.push(...names); return true; } return false; };
  switch (cast) {
    case 'haredi':
      color = pick(BLACK); lower = pick(BLACK); accent = pick([0x5b4636, 0x2f3640, 0xd8d2c4]);
      maybe(0.42, 'glasses'); maybe(0.35, 'extra'); maybe(0.12, 'cover'); if (maybe(0.22, 'bag')) carry = 'bag';
      break;
    case 'dati':
      color = r() < 0.35 ? pick(WHITE) : r() < 0.6 ? pick(PALE) : pick([0x7f97ab, 0x8d9a86, 0xa58f78]); lower = r() < 0.5 ? pick(TROUSER) : pick(DENIM);
      accent = pick([0x3f6076, 0x6b4a3c, 0x55663f, 0x8c8371, 0x7a3b40]);
      if (r() < 0.35) flags |= FLAG.checks;
      maybe(0.6, 'beard'); maybe(0.35, 'glasses'); if (!maybe(0.35, 'pack') && maybe(0.25, 'bag')) carry = 'bag';
      break;
    case 'man':
      color = r() < 0.3 ? pick(WHITE) : r() < 0.6 ? pick(MID) : pick(DEEP); lower = r() < 0.65 ? pick(DENIM) : pick(TROUSER);
      if (r() < 0.2) flags |= FLAG.stripes;
      maybe(0.45, 'beard'); maybe(0.22, 'glasses'); maybe(0.2, 'cover'); if (!maybe(0.28, 'pack') && maybe(0.25, 'bag')) carry = 'bag';
      break;
    case 'elder':
      color = pick([0x6f675a, 0x55585a, 0x7b7468, 0x4d5344, 0x5d5148]); lower = pick([0x57534c, 0x44464a, 0x6d6554]); hair = 0.97;
      maybe(0.6, 'glasses'); maybe(0.6, 'beard'); if (community === 'arab') { o.push('cover'); if (!o.includes('beard')) o.push('beard'); flags |= FLAG.keffiyeh; }
      if (maybe(0.3, 'trolley')) carry = 'trolley';
      break;
    case 'soldier':
      color = 0x6c6d4c; lower = 0x62644a; accent = pick([0x5f2f2c, 0x35502f, 0x6d5238, 0x2e2f33]);
      maybe(0.75, 'pack'); maybe(0.25, 'glasses');
      break;
    case 'tourist':
      color = r() < 0.5 ? pick(PALE) : pick([0x8fa7b0, 0xb98f74, 0x9aa588]); lower = pick([0xa89a80, 0x8d8672, 0x6f7a80]);
      if (r() < 0.3) flags |= FLAG.checks;
      maybe(0.75, 'cover'); maybe(0.6, 'glasses'); maybe(0.7, 'pack'); maybe(0.65, 'extra');
      break;
    case 'woman':
      color = r() < 0.2 ? pick(WHITE) : r() < 0.35 ? pick(PALE) : pick([0xa3614c, 0x54797b, 0x9b7480, 0xb8935a, 0x5e6f88]); lower = r() < 0.6 ? pick(DENIM) : pick(TROUSER);
      if (r() < 0.18) flags |= FLAG.stripes;
      maybe(0.4, 'hair'); maybe(0.28, 'glasses'); maybe(0.5, 'bag');
      break;
    case 'modest':
      color = community === 'haredi' ? pick([0x2a2c36, 0x3a3338, 0x37424a, 0x4a3b40]) : pick([...MID, ...DEEP]);
      lower = community === 'haredi' ? pick([0x24252b, 0x2b2f3a, 0x37333a]) : pick([0x4a5568, 0x6b5a50, 0x5d6350, 0x3e4450, 0x7a6a5c]);
      accent = pick(SCARF); if (r() < 0.5) flags |= FLAG.knit;
      maybe(community === 'haredi' ? 0.5 : 0.2, 'hair'); maybe(0.18, 'glasses');
      if (maybe(0.2, 'trolley')) carry = 'trolley'; else if (maybe(0.3, 'pack')) carry = 'bag'; else maybe(0.6, 'bag');
      break;
    case 'hijabi':
      color = pick([0x4a4a52, 0x6a5b50, 0x3d4a4f, 0x7a6d60, 0x57484f, 0x8b7f70, 0x2f3038]); lower = color; accent = pick([0xcfc3b0, 0xb9a48c, 0x8b6f6c, 0x5d727a, 0xd8d2c6, 0x3e3f48, 0x9a8790]);
      maybe(0.55, 'bag'); if (maybe(0.3, 'pack')) carry = 'bag';
      break;
    case 'boy':
      color = community === 'haredi' ? pick(WHITE) : pick([...PALE, 0x7d9bab, 0xb8765a, 0x86946a]); lower = community === 'haredi' ? pick(BLACK) : r() < 0.6 ? pick(DENIM) : pick(TROUSER);
      accent = pick(ACCENT); if (community === 'haredi' || community === 'dati') o.push('cover');
      if (r() < 0.3) flags |= FLAG.stripes; maybe(0.15, 'glasses'); maybe(0.35, 'pack');
      break;
    case 'girl':
      color = pick([0xb57f78, 0x7f97a8, 0xc2a26c, 0x8d9a7c, 0x9c7f98, 0x4d6078]); lower = color; accent = pick(ACCENT);
      maybe(0.45, 'hair'); maybe(0.3, 'pack');
      break;
    case 'vendor':
      color = r() < 0.6 ? pick(PALE) : pick(MID); lower = pick([...DENIM, ...TROUSER]); accent = pick([0x40574a, 0x39475a, 0x8f4a38, 0xcdbfa2, 0x54433a]);
      if (r() < 0.35) flags |= FLAG.checks; if (!maybe(0.4, 'cover')) maybe(0.45, 'extra'); maybe(0.55, 'beard'); maybe(0.3, 'glasses');
      break;
  }
  return { cast, color, lower, accent, carry, hair, mask: maskOf(...new Set(o)) | flags };
}

export { CAST_NAMES };
