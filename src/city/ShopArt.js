// Shopfronts of the new city (Jaffa Street, the centre, neighbourhood corners): sixteen trades
// painted into one mipmapped atlas, 4 x 4 tiles of 512 px, each with a 64 px sign on top and the
// glazed front below. The Old City keeps its own atlas (Bazaar.js). All names are invented.

import * as THREE from 'three';

const TRADES = [
  // Hebrew name, small line, sign ground, lettering, style, goods
  ['קפה הפינה', 'COFFEE · قهوة', '#1f3b34', '#f3e6c8', 'panel', 'cafe'],
  ['ספרי העיר', 'BOOKS · NEW & USED', '#22324a', '#f4efe2', 'letters', 'books'],
  ['מאפיית הבוקר', 'BAKERY', '#e9dfca', '#6b3a1e', 'panel', 'bakery'],
  ['אופטיקה מבט', 'OPTICIAN', '#f1f1ee', '#1d5b8a', 'box', 'glasses'],
  ['בית מרקחת', 'PHARMACY · صيدلية', '#f3f5f2', '#1d7a4b', 'box', 'pharmacy'],
  ['כסף וחן', 'SILVER · JUDAICA', '#2a2230', '#e2c98d', 'letters', 'silver'],
  ['סטודיו נעמה', 'FASHION', '#d8d2c6', '#2b2a2a', 'letters', 'fashion'],
  ['נעלי הצעד', 'SHOES', '#7c2b26', '#fbf3e4', 'panel', 'shoes'],
  ['פלאפל המלך', 'FALAFEL · فلافل', '#c23a22', '#ffe9b0', 'box', 'food'],
  ['גלידה שמש', 'GELATO', '#f0b64a', '#5a2a22', 'box', 'gelato'],
  ['מכולת השכונה', 'GROCERY · بقالة', '#2f6b3b', '#fff7dd', 'box', 'grocery'],
  ['פרחי ירושלים', 'FLOWERS', '#e6e2d4', '#3f6a3d', 'letters', 'flowers'],
  ['כובעי העיר', 'HATS', '#20201f', '#e6d6ad', 'panel', 'hats'],
  ['מתנות ומזכרות', 'GIFTS · هدايا', '#1e5a78', '#fff4d6', 'box', 'gifts'],
  ['בית התה', 'TEA HOUSE', '#4b3626', '#eedcb4', 'panel', 'cafe'],
  ['מוזיקה וכלים', 'MUSIC', '#33393d', '#f0d9a0', 'letters', 'music'],
];

export function streetShopAtlas() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const c = canvas.getContext('2d');
  TRADES.forEach((t, k) => {
    c.save();
    c.translate((k % 4) * 512, Math.floor(k / 4) * 512);
    c.beginPath(); c.rect(0, 0, 512, 512); c.clip();
    drawShop(c, t, k);
    c.restore();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function drawShop(c, [name, sub, ground, ink, style, goods], k) {
  let seed = k * 7919 + 17;
  const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 8) / 16777216;
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const rect = (x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
  const oval = (x, y, w, h, f) => { c.beginPath(); c.ellipse(x, y, w, h, 0, 0, 7); c.fillStyle = f; c.fill(); };
  const grad = (y0, y1, ...stops) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; };

  // Sign -------------------------------------------------------------------------------------
  rect(0, 0, 512, 72, '#1b1a19');
  rect(3, 3, 506, 62, ground);
  rect(3, 3, 506, 62, grad(3, 65, '#ffffff1c', '#00000000', '#00000040'));
  if (style === 'panel') { c.strokeStyle = ink; c.lineWidth = 2; c.strokeRect(10, 10, 492, 48); }
  if (style === 'box') rect(3, 57, 506, 8, ink);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  if (style === 'letters') { c.shadowColor = '#000a'; c.shadowOffsetY = 3; c.shadowBlur = 3; }
  c.fillStyle = ink;
  c.font = `bold 42px ${k % 3 === 0 ? '"Frank Ruehl CLM", "Times New Roman", serif' : 'Arial, sans-serif'}`;
  c.fillText(name, 336, 34, 320);
  c.font = `600 ${style === 'letters' ? 17 : 18}px Arial, sans-serif`;
  c.fillText(sub, 98, 36, 168);
  c.shadowColor = 'transparent'; c.shadowOffsetY = 0; c.shadowBlur = 0;

  // The room behind the glass: ceiling with spots, back wall, floor, in one-point perspective --
  const warm = !['pharmacy', 'glasses'].includes(goods);
  rect(0, 76, 512, 436, grad(76, 512, warm ? '#4d3a28' : '#66757a', warm ? '#b98a58' : '#b9c6c6', warm ? '#5a3c26' : '#7e8b8c'));
  const back = [84, 128, 344, 232];
  c.fillStyle = warm ? '#3b2d22' : '#8b9797'; c.beginPath(); c.moveTo(0, 76); c.lineTo(back[0], back[1]); c.lineTo(back[0] + back[2], back[1]); c.lineTo(512, 76); c.fill();
  c.fillStyle = warm ? '#6d5038' : '#a5afae'; c.beginPath(); c.moveTo(0, 512); c.lineTo(back[0], back[1] + back[3]); c.lineTo(back[0] + back[2], back[1] + back[3]); c.lineTo(512, 512); c.fill();
  rect(...back, warm ? '#a37a50' : '#dbe3e0');
  const PALETTE = {
    books: ['#7a2e2a', '#24425c', '#c9b27c', '#3f5d45', '#d9cfb8', '#8a5a34', '#2e2b36'],
    fashion: ['#c9b8a2', '#5b6a74', '#8c4a3f', '#e8e1d6', '#2f3238'],
    grocery: ['#c8402e', '#e0b13c', '#3f7a46', '#e9e4d8', '#2f5f8f', '#d97a2b'],
    gifts: ['#1f6f8b', '#d9a441', '#b5442f', '#e8dfca', '#3d7a58', '#6e4c8a'],
    pharmacy: ['#e9efee', '#7fb7c9', '#4f9d73', '#f3d9cf', '#d6dde0'],
  };
  const colors = PALETTE[goods] ?? ['#b9793d', '#e3c896', '#7a3a26', '#8fa07a', '#d9d0bd'];
  // Back shelves.
  for (let row = 0; row < 4; row++) {
    const y = 176 + row * 46;
    for (let x = 92; x < 420;) {
      const w = goods === 'books' ? 5 + rnd() * 6 : 12 + rnd() * 14, h = goods === 'books' ? 26 + rnd() * 10 : 14 + rnd() * 18;
      const f = pick(colors);
      if (goods === 'silver') oval(x + w / 2, y - h / 2, w / 2.6, h / 2, pick(['#d8dadf', '#b9bcc4', '#f1efe8', '#c9a55a']));
      else if (goods === 'hats') { oval(x + 13, y - 5, 15, 4, '#1a1918'); rect(x + 5, y - 17, 16, 12, pick(['#1a1918', '#26231f', '#6b5a45'])); x += 14; } else if (rnd() < 0.5 || goods === 'books') rect(x, y - h, w, h, f);
      else oval(x + w / 2, y - h / 2, w / 2, h / 2, f);
      x += w + (goods === 'books' ? 0.5 : 5);
    }
    rect(88, y, 336, 5, warm ? '#59402b' : '#aeb9b8');
  }
  // Pendants or spots, each with a pool of light.
  for (const x of [112, 256, 400]) {
    const g = c.createRadialGradient(x, 128, 2, x, 128, 96);
    g.addColorStop(0, warm ? '#fff0c8cc' : '#ffffffcc'); g.addColorStop(1, '#fff0c800');
    rect(x - 96, 76, 192, 150, g);
    if (goods === 'cafe') { rect(x - 1, 76, 2, 34, '#1a1715'); c.beginPath(); c.moveTo(x - 17, 124); c.lineTo(x - 5, 108); c.lineTo(x + 5, 108); c.lineTo(x + 17, 124); c.fillStyle = '#26201c'; c.fill(); }
    oval(x, 124, 9, 4, '#fffbe6');
  }
  // The window display, close to the glass on both sides of the door.
  const side = (x0, x1) => {
    const y = 452;
    if (goods === 'fashion') {
      for (let x = x0 + 34; x < x1 - 10; x += 62) {
        const f = pick(colors), g = pick(colors);
        oval(x, 246, 9, 12, '#e6dccb'); rect(x - 3, 256, 6, 12, '#e6dccb');
        c.fillStyle = f; c.beginPath(); c.moveTo(x - 20, 270); c.lineTo(x + 20, 270); c.lineTo(x + 14, 334); c.lineTo(x - 14, 334); c.fill();
        c.fillStyle = g; c.beginPath(); c.moveTo(x - 14, 332); c.lineTo(x + 14, 332); c.lineTo(x + 25, 424); c.lineTo(x - 25, 424); c.fill();
        rect(x - 8, 424, 4, 28, '#cfc4b2'); rect(x + 4, 424, 4, 28, '#cfc4b2');
      }
    } else if (goods === 'cafe') {
      rect(x0, 398, x1 - x0, 60, '#4a3323'); rect(x0, 392, x1 - x0, 8, '#c9b28e');
      for (let x = x0 + 16; x < x1 - 8; x += 26) { oval(x, 386, 9, 6, '#f3eee2'); rect(x - 6, 376, 12, 9, '#f3eee2'); }
      oval((x0 + x1) / 2, 352, 20, 22, '#8f9696'); rect((x0 + x1) / 2 - 24, 352, 48, 34, '#777d7d');
    } else if (goods === 'flowers') {
      for (let i = 0; i < 26; i++) {
        const x = x0 + 12 + rnd() * (x1 - x0 - 24), yy = 330 + rnd() * 90;
        rect(x - 1, yy, 2, 452 - yy, '#3d5c33');
        for (let j = 0; j < 5; j++) oval(x + rnd() * 16 - 8, yy + rnd() * 14 - 7, 6, 6, pick(['#d9516a', '#f0c24b', '#f3ece6', '#b464a6', '#e5793f']));
      }
      for (let x = x0 + 20; x < x1; x += 40) rect(x - 15, 424, 30, 34, pick(['#8d9696', '#a65f3a', '#d8d2c4']));
    } else {
      for (let row = 0; row < 3; row++) {
        const yy = y - row * 58;
        rect(x0, yy, x1 - x0, 6, warm ? '#c7aa7d' : '#f1f4f3');
        for (let x = x0 + 8; x < x1 - 14;) {
          const w = 18 + rnd() * 14, h = 18 + rnd() * 24, f = pick(colors);
          if (goods === 'bakery') { oval(x + w / 2, yy - 9, w / 2 + 3, 9, pick(['#c98a45', '#e0ab62', '#a9672f'])); oval(x + w / 2 - 2, yy - 13, w / 3, 3, '#f0cb8c'); }
          else if (goods === 'shoes') { oval(x + 13, yy - 5, 15, 5, f); rect(x, yy - 15, 11, 12, f); x += 8; }
          else if (goods === 'glasses') { c.strokeStyle = pick(['#22262b', '#7a4a2c', '#99252a']); c.lineWidth = 3; for (const d of [0, 17]) { c.beginPath(); c.ellipse(x + 7 + d, yy - 14, 7, 6, 0, 0, 7); c.stroke(); } x += 16; }
          else if (goods === 'silver') { rect(x + w / 2 - 2, yy - h, 4, h, '#cfd1d6'); oval(x + w / 2, yy - h, w / 3, 7, '#eceef0'); oval(x + w / 2, yy - 4, w / 3, 4, '#b5b8bf'); }
          else if (goods === 'hats') { oval(x + 16, yy - 5, 20, 5, '#171615'); rect(x + 5, yy - 22, 22, 17, '#201e1c'); rect(x + 5, yy - 10, 22, 4, '#453b30'); x += 14; }
          else if (goods === 'books') { rect(x, yy - h - 6, w, h + 6, f); rect(x + 4, yy - h + 2, w - 8, 3, '#f0e6cf'); }
          else if (goods === 'gelato') { oval(x + w / 2, yy - 7, w / 2 + 4, 10, pick(['#f4d9df', '#8c5b3c', '#f3ecd2', '#a9cf9f', '#e8845f'])); }
          else if (goods === 'music') { oval(x + 14, yy - 14, 12, 14, pick(['#a65a2a', '#c98b45', '#5e2f1d'])); oval(x + 14, yy - 34, 8, 10, '#a65a2a'); rect(x + 12, yy - 54, 4, 40, '#2a1d15'); x += 10; }
          else if (rnd() < 0.55) rect(x, yy - h, w, h, f);
          else oval(x + w / 2, yy - h / 2, w / 2, h / 2, f);
          x += w + 7;
        }
      }
    }
    rect(x0, 458, x1 - x0, 54, grad(458, 512, '#6b6258', '#3a352f'));
  };
  side(14, 186); side(326, 498);
  // Joinery: mullions, transom, the glazed door with its push bar and small stickers.
  const metal = style === 'box' ? '#8f9596' : style === 'panel' ? ground : '#24272a';
  const bar = (x, y, w, h) => { rect(x, y, w, h, metal); rect(x, y, w, 2, '#ffffff30'); rect(x, y + h - 2, w, 2, '#00000055'); };
  bar(0, 76, 512, 9); bar(0, 150, 512, 6); bar(0, 503, 512, 9);
  for (const x of [0, 186, 316, 502]) rect(x, 76, 10, 436, metal);
  rect(196, 156, 120, 347, '#00000038');
  bar(196, 470, 120, 33); rect(196, 156, 7, 347, metal); rect(309, 156, 7, 347, metal);
  rect(211, 322, 8, 74, '#c9c6bd');
  rect(268, 230, 26, 18, '#f3efe4'); rect(271, 236, 20, 2, '#444'); rect(271, 241, 14, 2, '#444');
  oval(252, 282, 13, 13, '#e9b43b'); oval(252, 282, 9, 9, '#fff4d4');
  // The street in the glass: a soft diagonal sheen.
  c.globalCompositeOperation = 'screen';
  const s = c.createLinearGradient(0, 76, 512, 512);
  s.addColorStop(0, '#5c6b7a55'); s.addColorStop(0.35, '#5c6b7a10'); s.addColorStop(0.5, '#5c6b7a3a'); s.addColorStop(0.62, '#5c6b7a08'); s.addColorStop(1, '#5c6b7a22');
  rect(0, 76, 512, 436, s);
  c.globalCompositeOperation = 'source-over';
}
