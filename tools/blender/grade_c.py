"""Version C post: direction-dependent haze, a small lens glow, a neutral filmic curve (AgX, minimal fit by B. Wrensch, MIT), faint vignette and grain.
python grade_c.py build/C.npz out.jpg [exposure] [haze density per m]"""
import sys, math, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, minimum_filter
a = np.load(sys.argv[1]); c, dist = a['col'].astype(np.float64), a['dist']
EXP = float(sys.argv[3]) if len(sys.argv) > 3 else 2.7; B = float(sys.argv[4]) if len(sys.argv) > 4 else .0024
h, w = c.shape[:2]
sky = dist > 700
d = minimum_filter(dist, 3)
f = math.tan(math.radians(31)); y, x = np.mgrid[0:h, 0:w]
X, Y = (x + .5 - w / 2) / (h / 2) * f, -(y + .5 - h / 2) / (h / 2) * f
p = math.radians(4); R = np.stack([X, math.cos(p) - Y * math.sin(p), math.sin(p) + Y * math.cos(p)], -1); R /= np.linalg.norm(R, axis=-1, keepdims=True)
el, rel = math.radians(28), math.radians(126); S = np.array([math.sin(rel) * math.cos(el), math.cos(rel) * math.cos(el), math.sin(el)])
cs = (R @ S)[..., None]
warm = np.clip(.5 + .5 * cs, 0, 1) ** 2
air = np.array([.165, .180, .195]) * (1 - warm) + np.array([.55, .44, .31]) * warm
t = np.where(sky, .30 * np.exp(-np.maximum(R[..., 2], 0) * 9), 1 - np.exp(-B * np.minimum(d, 700)))[..., None]
c = c * (1 - t) + air * t
s = h / 900
c = c * .955 + .025 * np.stack([gaussian_filter(np.minimum(c[..., k], 6), 5 * s) for k in range(3)], -1) + .02 * np.stack([gaussian_filter(np.minimum(c[..., k], 6), 34 * s) for k in range(3)], -1)
c *= EXP * np.array([1.035, 1., .955])                       # a touch warm; the sky keeps the shadows neutral
M = np.array([[.842479062253094, .0784335999999992, .0792237451477643], [.0423282422610123, .878468636469772, .0791661274605434], [.0423756549057051, .0784336, .879142973793104]])
I = np.array([[1.19687900512017, -.0980208811401368, -.0990297440797205], [-.0528968517574562, 1.15190312990417, -.0989611768448433], [-.0529716355144438, -.0980434501171241, 1.15107367264116]])
v = np.clip((np.log2(np.maximum(c @ M.T, 1e-10)) + 12.47393) / (4.026069 + 12.47393), 0, 1)
v = 15.5 * v ** 6 - 40.14 * v ** 5 + 31.96 * v ** 4 - 6.868 * v ** 3 + .4298 * v ** 2 + .1191 * v - .00232
l = (v @ [.2126, .7152, .0722])[..., None]
v = np.maximum(v, 0) ** 1.2; l = (v @ [.2126, .7152, .0722])[..., None]; v = l + (v - l) * 1.30
v = np.clip(v @ I.T, 0, 1)                                   # already display-encoded
v = v + .6 * (v * v * (3 - 2 * v) - v)                      # a gentle S for contrast
u2 = ((x / w - .5) ** 2 + (y / h - .5) ** 2)[..., None]
v = v * (1 - .28 * u2 ** 1.2 * 2)
g = np.random.default_rng(3).normal(0, .006, (h, w, 1))
Image.fromarray((np.clip(v + g, 0, 1) * 255 + .5).astype(np.uint8)).save(sys.argv[2], quality=92)
