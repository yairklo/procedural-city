"""Version B post: exactly the game's output chain (fog, grade, vignette, ACES as in three.js, exposure 0.78), so only the light transport differs.
python grade_b.py build/B.npz out.jpg [exposure 0.78] [warm tint 1]"""
import sys, numpy as np
from PIL import Image
a = np.load(sys.argv[1]); c, d = a['col'].astype(np.float64), a['dist'][..., None]
lin = lambda h: np.array([((v / 255 + .055) / 1.055) ** 2.4 if v > 10 else v / 255 / 12.92 for v in ((h >> 16) & 255, (h >> 8) & 255, h & 255)])
sky = d > 700            # nothing is modelled beyond 450 m; mixed edge pixels count as sky
from scipy.ndimage import minimum_filter
d = minimum_filter(d[..., 0], 3)[..., None]   # edge pixels mix in the sky distance
f = np.where(sky, 0, np.clip((d - 300) / 2700, 0, 1)); f = f * f * (3 - 2 * f)
c = c * (1 - f) + lin(0xdccfb8) * f
EXP = float(sys.argv[3]) if len(sys.argv) > 3 else .78; W = float(sys.argv[4]) if len(sys.argv) > 4 else 1.
c = c * (1 + W * (np.array([1.06, 1., .9]) - 1)); l = (c @ [.2126, .7152, .0722])[..., None]; c = np.maximum(l + (c - l) * 1.12, 0)
h, w = c.shape[:2]; u = ((np.arange(w) + .5) / w - .5)[None, :, None] * .95; v = ((np.arange(h) + .5) / h - .5)[:, None, None] * .95
c = c * (1 - (u * u + v * v)) + (1 - 1.1) * (u * u + v * v)               # three's VignetteShader
c = np.maximum(c, 0) * EXP / .6                                           # three's ACESFilmicToneMapping
I = np.array([[.59719, .35458, .04823], [.07600, .90834, .01566], [.02840, .13383, .83777]]); Q = np.array([[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]])
c = c @ I.T; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); c = np.clip(c @ Q.T, 0, 1)
c = np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
Image.fromarray((c * 255 + .5).astype(np.uint8)).save(sys.argv[2], quality=92)
