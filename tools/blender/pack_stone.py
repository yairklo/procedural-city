"""build/bake_stone.npz -> public/textures/stone/*.webp and a 3x3 tiling check. python pack_stone.py"""
import os, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, '../../public/textures/stone'); os.makedirs(out, exist_ok=True)
a = np.load(os.path.join(here, 'build/bake_stone.npz')); c, h, r = (a[k].astype(np.float64) for k in ('col', 'height', 'rough'))
n = len(h); du, dv = 2.90 / n, 2.88 / n
enc = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
v = c / c.mean((0, 1)) * .8                                  # neutral: the average stone multiplies by a grey of 0.8 (linear)
for _ in range(6):
    v = np.minimum(v, 1.); v *= .8 / v.mean((0, 1))
albedo = enc(np.clip(v, 0, 1))
gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * du); gy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) / (2 * dv)   # row 0 is the top
N = np.stack([-gx, -gy, np.ones_like(h)], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True)
ao = np.ones_like(h)
for s, k in ((.006, 60), (.018, 34), (.05, 16)):
    ao *= np.exp(-k * np.maximum(gaussian_filter(h, s / du, mode='wrap') - h, 0))
lo, hi = np.percentile(h, .2), np.percentile(h, 99.8)
H = np.clip((h - lo) / (hi - lo), 0, 1)
u8 = lambda x: (np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)
S = dict(albedo=u8(albedo), normal=u8(N * .5 + .5), hrao=u8(np.stack([H, np.clip(r, 0, 1), ao], -1)))
for k, im in S.items():
    f = os.path.join(out, f'jerusalem_{k}.webp')
    Image.fromarray(im).save(f, quality=dict(albedo=88, normal=92, hrao=90)[k], method=6)
    print(f, os.path.getsize(f) // 1024, 'kB')
print('height range %.4f m (R = 0..1), albedo mean (linear) %.3f, roughness mean %.2f, AO mean %.2f' % (hi - lo, v.mean(), r.mean(), ao.mean()))
back = {k: np.asarray(Image.open(os.path.join(out, f'jerusalem_{k}.webp')).convert('RGB')).astype(float) for k in S}
for k, b in back.items():                                    # a seam would make the wrap-around step larger than the steps inside
    step = lambda ax: np.abs(np.diff(b, axis=ax)).mean()
    print(k, 'wrap step u %.2f (inside %.2f)  v %.2f (inside %.2f)' % (np.abs(b[:, 0] - b[:, -1]).mean(), step(1), np.abs(b[0] - b[-1]).mean(), step(0)))
L = np.array([.55, .45, .70]); L /= np.linalg.norm(L)
nn = back['normal'] / 127.5 - 1
lit = (back['albedo'] / 255) ** 2.2 * np.array([.92, .80, .64]) * ((np.clip(nn @ L, 0, 1) * 1.15 + .22 * back['hrao'][..., 2] / 255)[..., None])
t = np.tile(u8(enc(np.clip(lit, 0, 1))), (3, 3, 1))
Image.fromarray(t).resize((1536, 1536), Image.LANCZOS).save(os.path.join(here, '../../Docs/graphics-overhaul/experiment/stone-3x3.jpg'), quality=88)
Image.fromarray(t[n - 256:n + 256, n - 256:n + 256]).save(os.path.join(here, 'build/seam.png'))
