import * as THREE from 'three';

// A row pairs the merchant's fascia with its fitted shelves. All booths and
// the overhead wayfinding banners share one texture and one geometry.
const trades = {
  produce: ['פירות וירקות', 'FRESH PRODUCE', '#145044'],
  nuts: ['בית הקלייה', 'ROASTED NUTS', '#7f3625'],
  spice: ['תבליני השוק', 'SPICE MERCHANT', '#94361e'],
  bakery: ['מאפיית השוק', 'FRESH BREAD', '#432b23'],
  halva: ['חלבה וטחינה', 'HALVA', '#775323'],
  butcher: ['קצבייה', 'BUTCHER', '#742835'],
  food: ['המעדנייה', 'DELICATESSEN', '#234456'],
  fabric: ['בדים ואריגים', 'TEXTILES', '#422d51'],
};
const rows = Object.keys(trades);

function atlas() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d');
  const rect = (x, y, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  function oval(x, y, w, h, c) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const cream = '#fff0c8',
    gold = '#e3ad60';
  const palette = ['#9a3622', '#d48724', '#7a9039', '#eac36d', '#b74928', '#753948', '#53673c'];
  for (let i = 0; i < 8; i++) {
    const [he, en, paint] = trades[rows[i]];
    ctx.save();
    ctx.translate(0, i * 224);
    ctx.scale(1, 0.875);
    rect(0, 0, 1024, 256, paint);
    for (const y of [14, 232]) rect(15, y, 994, 5, gold);
    ctx.textAlign = 'center';
    ctx.fillStyle = cream;
    ctx.font = 'bold 116px Arial';
    ctx.fillText(he, 512, 137, 780);
    ctx.font = 'bold 44px Georgia';
    ctx.fillText(en, 512, 199);
    for (const x of [89, 935]) {
      oval(x, 124, 48, 47, gold);
      oval(x, 124, 43, 42, paint);
      for (let j = -1; j <= 1; j++) oval(x + 17 * j, 125 + Math.abs(j) * 9, 7, 21, cream);
    }
    // The right half of the atlas is two columns of square window displays.
    ctx.restore();
    ctx.save();
    ctx.translate(1024 + (i % 2) * 512, Math.floor(i / 2) * 512);
    rect(0, 0, 512, 512, '#271916');
    for (let row = 0; row < 4; row++) {
      const y = 120 + 122 * row;
      const glow = ctx.createLinearGradient(0, y - 109, 0, y);
      glow.addColorStop(0, '#d79350');
      glow.addColorStop(1, '#392721');
      rect(9, y - 110, 494, 110, glow);
      rect(16, y - 110, 480, 5, '#fff4bc');
      for (let j = 0; j < 12; j++) {
        const x = 31 + j * 41;
        const tint = palette[(j + row * 3 + i) % 7];
        const h = 44 + ((j * 13 + row * 7) % 33);
        if (i === 0 || i === 3) {
          for (let k = 0; k < 3; k++) {
            const cx = x + (k - 1) * 11,
              cy = y - 14 - (k === 1 ? 23 : 0);
            oval(cx, cy, 13, 14, i === 3 ? '#d59449' : tint);
            oval(cx - 3, cy - 7, 4, 3, '#ffebbc88');
          }
        } else {
          rect(x - 16, y - h, 32, h, tint);
          rect(x - 14, y - h - 6, 28, 7, gold);
          rect(x - 14, y - h + 3, 4, h - 8, '#ffffff44');
          rect(x - 15, y - h * 0.75, 30, h * 0.42, cream);
          rect(x - 9, y - h * 0.59, 18, 4, paint);
        }
      }
      rect(4, y, 504, 11, '#865133');
      rect(4, y, 504, 3, gold);
    }
    for (const x of [4, 252, 501]) rect(x, 0, 8, 512, '#352619');
    ctx.restore();
  }
  // A separate square in the bottom corner for the vaulted aisle.
  rect(0, 1792, 1024, 256, '#123936');
  ctx.textAlign = 'center';
  ctx.fillStyle = cream;
  ctx.font = 'bold 112px Arial';
  ctx.fillText('שוק מחנה יהודה', 512, 1926);
  ctx.fillStyle = gold;
  ctx.font = 'bold 52px Georgia';
  ctx.fillText('MAHANE  YEHUDA', 512, 1998);
  for (const y of [1804, 2031]) rect(10, y, 1004, 6, gold);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function marketArt() {
  const positions = [],
    uv = [];
  function panel(x, y, z, ry, width, h, offset, rect) {
    const s = Math.sin(ry),
      c = Math.cos(ry);
    const [u, v, w, d] = rect;
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ]) {
      const dx = (a - 0.5) * width;
      positions.push(x + dx * c + s * offset, y + b * h, z - dx * s + c * offset);
      uv.push((u + 4 + a * (w - 8)) / 2048, 1 - (v + 4 + (1 - b) * (d - 8)) / 2048);
    }
  }
  return {
    booth(x, y, z, ry, w, kind, full = true) {
      const i = rows.indexOf(kind);
      if (i < 0) return;
      panel(x, y + (full ? 3.24 : 1.97), z, ry, w, full ? 0.66 : 0.43, 0.33, [0, i * 224, 1024, 224]);
      panel(x, y + 0.85, z, ry, w, full ? 2.04 : 1.1, 0.054, [1024 + (i % 2) * 512, Math.floor(i / 2) * 512, 512, 512]);
    },
    banner(x, y, z, ry) {
      for (const turn of [0, Math.PI]) panel(x, y, z, ry + turn, 3.15, 0.84, 0.048, [0, 1792, 1024, 256]);
    },
    build(uniforms) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      const mat = new THREE.MeshBasicMaterial({ map: atlas(), color: 0xf3dfc6 });
      // Lit from inside: strong at night, but by day a shop is far darker than the street.
      mat.customProgramCacheKey = () => 'market-art';
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uNight = uniforms?.uNight ?? { value: 0 };
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uNight;')
          .replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb *= mix(0.5, 1.0, uNight);');
      };
      const mesh = new THREE.Mesh(g, mat);
      mesh.name = 'Market shop signs and displays';
      return mesh;
    },
  };
}
