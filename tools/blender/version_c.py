"""Version C: the same stretch of Jaffa Road, same camera and sun direction, rebuilt as a cinematic art target.
blender -b --factory-startup --python-exit-code 1 -P version_c.py -- --w 640 --h 360 --spp 32 --out build/C"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from jlib import NT, unit, vnoise, fbm, ss
from geo import Geo
import kit
from mathutils import Matrix

A = args()
sc = reset(int(A.get('w', 640)), int(A.get('h', 360)), int(A.get('spp', 32)), threads=int(A.get('threads', 6)), noise=float(A.get('noise', .03)))
sc.cycles.shading_system = True
link = sc.collection.objects.link
ex = Export()
T0 = time.time()

# ------------------------------------------------------------------ materials
MAT = {}


def mat(name):
    m = MAT[name] = bpy.data.materials.new(name)
    m.use_nodes = True
    return NT(m.node_tree)


def stone(name, bevel=0., **p):
    t = mat(name)
    n = t.t.nodes.new('ShaderNodeScript')
    n.mode, n.filepath = 'EXTERNAL', os.path.join(HERE, 'jstone.osl')
    n.update()
    for k, v in dict(UV=t.attr('uvw', True), Tint=t.attr('tint', True), Drip=t.attr('drip'), Foot=t.attr('foot')).items():
        t.t.links.new(v, n.inputs[k])
    if name != 'trim':
        t.t.links.new(t.attr('c'), n.inputs['Seed'])
    for k, v in p.items():
        n.inputs[k].default_value = v
    if name == 'trim':                                   # every dressed stone is one block: its own id, no joints
        t.t.links.new(t.attr('c'), n.inputs['Seed'])
        t.put(n.inputs['UV'], t.vm('ADD', t.attr('uvw', True), t.vm('MULTIPLY', t.vec(t.attr('c'), t.attr('c')), (31., 17., 0))))
    b = t.n('ShaderNodeBump', {'Height': n.outputs['Height'], 'Distance': 1., 'Strength': 1.})
    if bevel:
        t.put(b.inputs['Normal'], t.n('ShaderNodeBevel', {'Radius': bevel}, samples=4).outputs[0])
    t.out(t.principled(n.outputs['Col'], n.outputs['Rough'], b.outputs[0], Specular_IOR_Level=.35))


stone('wallT', Style=1, Course=.30, Len=.52, Joint=.005)
stone('wallS', Style=0, Course=.30, Len=.62, Joint=.0035, Vary=.7, Wear=.5)
stone('trim', .012, Style=0, Course=400., Len=400., Joint=.001, Vary=.55, Wear=.0)
stone('pave', Style=2, Course=.42, Len=.72, Joint=.005, Vary=.75, Wear=1.)
stone('setts', Style=2, Course=.20, Len=.26, Joint=.006, Vary=.9, Wear=1.6)


def simple(name, rough=.6, spec=.5, metal=0., noise_amt=.18, scale=5., bump=0., dirt=True, sheen=0.):
    t = mat(name)
    P = t.n('ShaderNodeNewGeometry').outputs['Position']
    n = t.noise(P, scale, 4, .6)
    c = t.mix(1., t.attr('tint', True), t.vec(*[t.m('MULTIPLY_ADD', n, noise_amt * 2, 1 - noise_amt)] * 3), 'MULTIPLY')
    if dirt:
        st = t.noise(t.vm('MULTIPLY', P, (9, 9, .7)), 1.3, 3, .6)
        k = t.m('MULTIPLY', t.m('ADD', t.attr('drip'), t.m('MULTIPLY', t.attr('foot'), .6)), t.rng(st, .35, .7))
        c = t.mix(t.m('MULTIPLY', k, .75, clamp=True), c, t.mix(1., c, (.42, .36, .29), 'MULTIPLY'))
    t.out(t.principled(c, t.m('MULTIPLY_ADD', n, .2, rough - .1), t.bump(n, bump) if bump else None, Specular_IOR_Level=spec, Metallic=metal, Sheen_Weight=sheen))


simple('paint', .5, .45, noise_amt=.22, scale=9.)
simple('iron', .48, .5, noise_amt=.3, scale=12.)
simple('steel', .40, .5, 1., .15, 4.)
simple('plastic', .5, .4)
simple('roller', .42, .5, .55, .2, 3.)
simple('room', .85, .2, dirt=False)
simple('goods', .35, .5, dirt=False, noise_amt=.35, scale=30.)
simple('cloth', .9, .2, dirt=False, sheen=.3)
simple('wood', .6, .35, noise_amt=.35, scale=14.)
simple('ink', .4, .5, .3, dirt=False)

t = mat('glass')                                         # one sheet: mirror by Fresnel, the rest passes to the room behind
fr = t.n('ShaderNodeFresnel', {'IOR': 1.75}).outputs[0]
P = t.n('ShaderNodeNewGeometry').outputs['Position']
nb = t.bump(t.noise(P, 1.1, 2), .010, .5)
dirt = t.rng(t.noise(P, 2.3, 5, .65), .42, .8, .02, .16)
g_ = t.n('ShaderNodeMixShader', {0: fr, 1: t.n('ShaderNodeBsdfTransparent', {0: (.80, .84, .83, 1)}).outputs[0], 2: t.n('ShaderNodeBsdfGlossy', {'Roughness': .02, 'Normal': nb}).outputs[0]}).outputs[0]
t.out(t.n('ShaderNodeMixShader', {0: dirt, 1: g_, 2: t.n('ShaderNodeBsdfDiffuse', {0: (.42, .39, .34, 1)}).outputs[0]}))

t = mat('curtain')
c = t.attr('tint', True)
t.out(t.n('ShaderNodeMixShader', {0: .4, 1: t.n('ShaderNodeBsdfDiffuse', {0: c}).outputs[0], 2: t.n('ShaderNodeBsdfTranslucent', {0: c}).outputs[0]}))

t = mat('emit')
t.out(t.n('ShaderNodeEmission', {0: t.attr('tint', True), 1: t.attr('c')}))

t = mat('awning')
u, v, _ = t.xyz(t.attr('uvw', True))
st = t.m('MULTIPLY', t.m('GREATER_THAN', t.m('FRACT', t.m('DIVIDE', u, .46)), .5), t.attr('c'))
P = t.n('ShaderNodeNewGeometry').outputs['Position']
n = t.noise(P, 2.4, 5, .62)
c = t.mix(st, t.attr('tint', True), (.56, .53, .46))
c = t.mix(1., c, t.vec(*[t.m('MULTIPLY_ADD', n, .7, .62)] * 3), 'MULTIPLY')
c = t.mix(t.rng(t.noise(P, 5.5, 4), .58, .8, 0, .4), c, (.30, .25, .19))
t.out(t.n('ShaderNodeMixShader', {0: .32, 1: t.principled(c, .85, t.bump(t.noise(P, 6, 3), .012), Specular_IOR_Level=.2), 2: t.n('ShaderNodeBsdfTranslucent', {0: c}).outputs[0]}))

t = mat('leaf')
c = t.mix(t.attr('c'), (.055, .075, .022), (.165, .185, .065))
t.out(t.n('ShaderNodeMixShader', {0: .42, 1: t.principled(c, .48, Specular_IOR_Level=.35), 2: t.n('ShaderNodeBsdfTranslucent', {0: t.mix(1., c, (1.5, 1.45, .8), 'MULTIPLY')}).outputs[0]}))

t = mat('bark')
P = t.n('ShaderNodeTexCoord').outputs['Object']
n = t.noise(t.vm('MULTIPLY', P, (7, 7, 1.6)), 2.2, 6, .65)
t.out(t.principled(t.mix(n, (.05, .042, .034), (.24, .205, .165)), .9, t.bump(n, .03, .8)))

# ------------------------------------------------------------------ ground heights, from the game's own ground
tri = np.concatenate([to_frame(ex.arr(r['position'], 3)).reshape(-1, 3, 3) for r in ex.m['list'] if not r['instances'] and (r['label'].startswith('Ground/') or r['label'].endswith(('/Paving', '/Roads')))])
tri = tri[(np.abs(tri[:, :, 0]).min(1) < 50) & (tri[:, :, 1].max(1) > -12) & (tri[:, :, 1].min(1) < 230)]
X0, Y0, ST, NX, NY = -40, -10, 1., 81, 241
H = np.full((NY, NX), -1e9)
for q in tri:
    a, b, c = q
    i0, i1 = max(0, math.ceil((q[:, 0].min() - X0) / ST)), min(NX - 1, math.floor((q[:, 0].max() - X0) / ST))
    j0, j1 = max(0, math.ceil((q[:, 1].min() - Y0) / ST)), min(NY - 1, math.floor((q[:, 1].max() - Y0) / ST))
    if i1 < i0 or j1 < j0:
        continue
    x, y = np.meshgrid(X0 + np.arange(i0, i1 + 1) * ST, Y0 + np.arange(j0, j1 + 1) * ST)
    d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(d) < 1e-9:
        continue
    l1 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d
    l2 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d
    z = l1 * a[2] + l2 * b[2] + (1 - l1 - l2) * c[2]
    ok = (l1 >= -1e-6) & (l2 >= -1e-6) & (l1 + l2 <= 1 + 1e-6)
    H[j0:j1 + 1, i0:i1 + 1] = np.maximum(H[j0:j1 + 1, i0:i1 + 1], np.where(ok, z, -1e9))
for _ in range(60):                                     # fill holes, then smooth away the small steps between layers
    bad = H < -1e8
    if not bad.any():
        break
    p = np.pad(H, 1, mode='edge')
    nb_ = np.stack([p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]])
    w = nb_ > -1e8
    H = np.where(bad & w.any(0), (nb_ * w).sum(0) / np.maximum(w.sum(0), 1), H)
for _ in range(6):
    p = np.pad(H, 1, mode='edge')
    H = (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:] + 2 * H) / 6


def gz(x, y):
    fx, fy = np.clip((np.asarray(x, float) - X0) / ST, 0, NX - 1.001), np.clip((np.asarray(y, float) - Y0) / ST, 0, NY - 1.001)
    i, j = fx.astype(int), fy.astype(int)
    a, b = fx - i, fy - j
    return (H[j, i] * (1 - a) + H[j, i + 1] * a) * (1 - b) + (H[j + 1, i] * (1 - a) + H[j + 1, i + 1] * a) * b


# tram centre line from the exported rails
rail = [r for r in ex.m['list'] if 'LightRail(rails)' in r['label']][0]
rp = to_frame(ex.arr(rail['position'], 3))
low = rp[(rp[:, 2] - gz(rp[:, 0], rp[:, 1]) < .3) & (np.abs(rp[:, 0]) < 12)]
ys = np.arange(-8, 231, 4.)
cs = np.array([low[np.abs(low[:, 1] - y) < 5][:, 0].mean() if (np.abs(low[:, 1] - y) < 5).any() else np.nan for y in ys])
ok = ~np.isnan(cs)
fit = np.polyfit(ys[ok], cs[ok], 3)
ctr = lambda y: np.polyval(fit, y)
print('GROUND', round(float(gz(0, 0)), 2), round(float(gz(0, 100)), 2), 'rail centre', np.round(ctr(np.array([2, 50, 120.])), 2))

G = Geo()
texts = []
g = np.random.default_rng(11)

# ------------------------------------------------------------------ buildings
Zx = np.array([0, 0, 1.])
QUICK = A.get('only') == 'street'


def front(p0, p1, top, style, seed, lod=0, tint=(1, 1, 1), **k):
    """Facade from p0 to p1 (frame x, y), left to right as seen from the street."""
    p0, p1 = np.array([*p0, 0.]), np.array([*p1, 0.])
    L = np.linalg.norm(p1 - p0)
    U = (p1 - p0) / L
    N = np.cross(U, Zx)
    kit.facade(G, p0, U, N, L, lambda u: float(gz(*(p0 + U * u)[:2])), top, style, seed, texts, lod, tint, **k)


front((-20.7, 10.9), (-11.6, 11.0), 14.7, 'ottoman', 3, 0, bays=3)
front((-11.6, 11.0), (-9.1, 13.0), 14.7, 'ottoman', 3, 0, bays=1, shift=5)
front((-9.1, 13.0), (-9.03, 23.4), 14.7, 'ottoman', 3, 0, bays=4, shift=7)
lx = lambda s: -8.95 + (s - 23.4) * (4.25 / 92)
s = 23.4
for L_, top, st, sd, lod in ((14.6, 11.6, 'mandate', 7, 0), (12.5, 13.6, 'ottoman', 21, 0), (16.0, 10.6, 'modern', 9, 1), (11.0, 12.4, 'ottoman', 15, 1), (14.5, 9.4, 'mandate', 31, 1), (12.4, 11.6, 'ottoman', 27, 2), (11.0, 8.6, 'modern', 8, 2)):
    front((lx(s), s), (lx(s + L_), s + L_), top, st, sd, lod)
    s += L_
for y0, y1, top, st, sd in ((117, 130, 6.6, 'ottoman', 41), (130, 141, 8.6, 'mandate', 42), (141, 152, 6.4, 'ottoman', 43)):
    front((-4.6 + (y0 - 117) * .05, y0), (-4.6 + (y1 - 117) * .05, y1), top, st, sd, 2)
rx = lambda y: 14.7 - (y - 13.7) * (.8 / 58.5)
for y0, y1, top, st, sd, lod in ((13.7, 26.5, 9.6, 'ottoman', 5, 0), (26.5, 42.5, 11.4, 'mandate', 13, 0), (42.5, 54.5, 8.8, 'ottoman', 18, 1), (54.5, 72.2, 10.6, 'modern', 23, 1)):
    front((rx(y1), y1), (rx(y0), y0), top, st, sd, lod)
front((16., 79.4), (34., 79.0), 15.2, 'mandate', 33, 2)
for y0, y1, top, st, sd in ((79.4, 94, 15.2, 'mandate', 33), (94, 108, 12.6, 'ottoman', 35), (108, 122, 16.5, 'modern', 37), (122, 147, 20.5, 'mandate', 38)):
    front((16., y1), (16., y0), top, st, sd, 2)

# everything else around stays the game's own massing with a plain stone (off camera, or beyond 150 m in the haze)
mine = {.5443, .2066, .7047, .094, .0234, .0832}
t = mat('far')
P = t.n('ShaderNodeNewGeometry').outputs['Position']
nx = t.vm('ABSOLUTE', t.n('ShaderNodeNewGeometry').outputs['Normal'])
hor = t.m('GREATER_THAN', t.xyz(nx)[2], .6)
x_, y_, z_ = t.xyz(P)
uu = t.m('ADD', x_, y_)
cell_ = t.vec(t.m('FLOOR', t.m('DIVIDE', uu, 3.1)), t.m('FLOOR', t.m('DIVIDE', z_, 3.3)))
win = t.m('MULTIPLY', t.m('LESS_THAN', t.m('ABSOLUTE', t.m('SUBTRACT', t.m('FRACT', t.m('DIVIDE', uu, 3.1)), .5)), .19), t.m('LESS_THAN', t.m('ABSOLUTE', t.m('SUBTRACT', t.m('FRACT', t.m('DIVIDE', z_, 3.3)), .5)), .26))
win = t.m('MULTIPLY', t.m('MULTIPLY', win, t.m('GREATER_THAN', t.white(cell_), .18)), t.m('SUBTRACT', 1., hor))
c = t.mix(t.noise(P, .12, 5, .6), (.52, .45, .36), (.68, .61, .50))
c = t.mix(win, t.mix(hor, c, (.40, .38, .34)), t.mix(t.white(t.vm('ADD', cell_, (3, 1, 2))), (.03, .035, .04), (.20, .17, .13)))
t.out(t.principled(c, .8))
for r in ex.m['list']:
    if not r['label'].endswith('/Buildings'):
        continue
    P_, F_ = to_frame(ex.arr(r['position'], 3)).reshape(-1, 3, 3), ex.arr(r['attrs']['aFacade'], 4)[::3, 0]
    keep = ~np.isin(np.round(F_, 4), list(mine))
    P_ = P_[keep]
    me = bpy.data.meshes.new('far')
    me.from_pydata(P_.reshape(-1, 3).tolist(), [], np.arange(len(P_) * 3).reshape(-1, 3).tolist())
    me.materials.append(MAT['far'])
    link(bpy.data.objects.new('far', me))

# ------------------------------------------------------------------ street surface
G.frame((0, 0, 0), (1, 0, 0), (0, -1, 0))                # here u = x, v = z, w = -y


def ground(matname, t0, t1, s0, s1, dz=0., du=.5, dv=1., rel=True, rot=False, tint=(1, 1, 1)):
    """Strip of paving between t0 and t1 from the tram centre line (or absolute x)."""
    nu, nv = max(1, round((t1 - t0) / du)), max(1, round((s1 - s0) / dv))
    T, S = np.meshgrid(np.linspace(t0, t1, nu + 1), np.linspace(s0, s1, nv + 1))
    X = T + (ctr(S) if rel else 0)
    Z = gz(X, S) + dz
    V = np.stack([X, Z, -S], -1)
    q = np.stack([V[:-1, :-1], V[:-1, 1:], V[1:, 1:], V[1:, :-1]], 2).reshape(-1, 4, 3)
    uv = np.stack([S, T], -1) if rot else np.stack([T, S], -1)
    uv = np.stack([uv[:-1, :-1], uv[:-1, 1:], uv[1:, 1:], uv[1:, :-1]], 2).reshape(-1, 4, 2) + 100
    G.quads(matname, q, uv=uv, tint=tint, c=.31)


GREYS = (.80, .80, .80)
ground('setts', -.66, .66, -8, 60, tint=(.46, .475, .50))
ground('setts', -.66, .66, 60, 228, tint=(.46, .475, .50), dv=2.)
for sd in (-1, 1):
    a, b = sorted((sd * .82, sd * 1.75))
    ground('setts', a, b, -8, 228, tint=(.50, .515, .535), dv=1.)
    a, b = sorted((sd * 1.75, sd * 2.15))                 # long kerb stones flush with the paving
    ground('pave', a, b, -8, 228, rot=True, tint=(.74, .745, .75))
ground('pave', -32, -2.15, -8, 60, tint=(.63, .645, .66), du=1.)
ground('pave', 2.15, 34, -8, 60, tint=(.63, .645, .66), du=1.)
ground('pave', -32, -2.15, 60, 228, tint=(.63, .645, .66), du=1., dv=2.)
ground('pave', 2.15, 34, 60, 228, tint=(.63, .645, .66), du=1., dv=2.)
yy = np.arange(-8, 229, 1.)
for sd in (-1, 1):
    a, b = sorted((sd * .64, sd * .84))
    ground('iron', a, b, -8, 228, dz=-.045, tint=(.02, .018, .016))
for sd in (-1, 1):                                       # rail: polished head, dark groove, steel flange
    for m_, a, b, dz, tn in (('steel', .66, .725, .004, (.42, .39, .35)), ('iron', .725, .770, -.03, (.02, .018, .016)), ('steel', .770, .795, .001, (.30, .27, .24)), ('iron', .795, .82, -.006, (.07, .06, .05))):
        x0, x1 = sorted((sd * a, sd * b))
        L_, R_ = np.stack([ctr(yy) + x0, gz(ctr(yy) + x0, yy) + dz, -yy], 1), np.stack([ctr(yy) + x1, gz(ctr(yy) + x1, yy) + dz, -yy], 1)
        G.quads(m_, np.stack([L_[:-1], R_[:-1], R_[1:], L_[1:]], 1), tint=tn)
for sd, off in ((-1, 5.2), (1, 6.6)):                    # slotted drains
    for y in np.arange(-6, 90, 1.):
        x = float(ctr(y)) + sd * off
        G.quads('iron', [[(x - .06, gz(x, y) + .006, -y), (x + .06, gz(x, y) + .006, -y), (x + .06, gz(x, y + .96) + .006, -y - .96), (x - .06, gz(x, y + .96) + .006, -y - .96)]], tint=(.10, .095, .09))

# ------------------------------------------------------------------ street furniture. Local frame: u = x, v = z, w = -y
def at(x, y, rot=0.):
    c_, s_ = math.cos(rot), math.sin(rot)
    G.frame((x, y, float(gz(x, y))), (c_, s_, 0), (s_, -c_, 0), uvo=(g.uniform(0, 50), 0), wseed=round(g.random(), 2))


STEEL = (.15, .16, .165)


def tram_pole(x, y, reach):
    at(x, y)
    G.lathe('iron', [(.17, 0), (.17, .05), (.12, .10), (.115, .9), (.085, 1.0), (.075, 6.4), (.03, 6.5), (.001, 6.52)], (0, 0), 14, tint=STEEL, foot=.3)
    s_ = -1 if reach < 0 else 1
    G.tube('iron', [(0, 5.9, 0), (reach, 6.05, 0)], .032, 8, tint=STEEL)
    G.tube('iron', [(0, 5.0, 0), (reach * .55, 5.95, 0)], .020, 6, tint=STEEL)
    G.tube('plastic', [(reach * .97, 6.04, 0), (reach * .97, 5.72, 0)], .022, 6, tint=(.30, .12, .06))


def lamp(x, y, h=4.6, sd=1):
    at(x, y)
    G.lathe('iron', [(.16, 0), (.16, .06), (.12, .10), (.11, .62), (.075, .72), (.06, .80), (.046, 1.4), (.042, h - .5), (.06, h - .47), (.06, h - .42), (.035, h - .38), (.035, h - .1)], (0, 0), 14, tint=IRONC, foot=.25)
    for sg in (-1, 1):
        a = np.linspace(0, 1, 10)
        G.tube('iron', np.stack([sg * (.03 + .55 * a), h - .35 + .42 * np.sin(a * math.pi * .62), a * 0], 1), .015, 6, tint=IRONC)
        c_ = (sg * .58, 0)
        z = h - .06
        G.lathe('iron', [(.015, z + .1), (.05, z + .06), (.17, z - .04), (.175, z - .06), (.16, z - .06), (.10, z)], c_, 14, tint=IRONC)
        G.lathe('lampglass', [(.14, z - .06), (.13, z - .20), (.07, z - .30), (.001, z - .31)], c_, 14, tint=(.62, .58, .48))


simple('lampglass', .25, .5, dirt=False, noise_amt=.05)
IRONC = (.026, .030, .028)
for y in (24.5, 49.0, 73.6, 98., 123.):
    tram_pole(float(ctr(y)) + 3.0, y, -3.0)
for y, sd in ((21, -1), (31, 1), (48, -1), (58, 1), (76, -1), (86, 1), (103, -1)):
    lamp(float(ctr(y)) + sd * 3.6, y)
G.frame((0, 0, 0), (1, 0, 0), (0, -1, 0))
wy = np.array([-10, 24.5, 49., 73.6, 98., 123., 160.])
for a, b in zip(wy[:-1], wy[1:]):
    p = lambda y: (float(ctr(y)), float(gz(ctr(y), y)) + 5.72, -y)
    kit.cable(G, g, p(a), p(b), .10, .009, (.05, .045, .04))
    q = lambda y: (float(ctr(y)), float(gz(ctr(y), y)) + 6.5, -y)
    kit.cable(G, g, q(a), q(b), .45, .007, (.05, .045, .04))
kit.cable(G, g, (-8.9, 7.2, -30), (14.4, 6.6, -34), 1.1, .008)   # wires across the street
kit.cable(G, g, (-7.6, 6.4, -58), (14.1, 6.9, -55), 1.3, .008)

for sd, off in ((-1, 2.75), (1, 2.75)):                 # stone and iron bollards along the tramway
    for y in np.arange(6.5, 75, 3.2):
        x = float(ctr(y)) + sd * off
        if min(abs(y - k) for k in (24.5, 49., 73.6, 21, 31, 48, 58)) < .9:
            continue
        at(x, y)
        G.lathe('iron', [(.075, 0), (.075, .05), (.055, .08), (.05, .78), (.065, .80), (.065, .84), (.05, .86), (.045, .92), (.001, .95)], (0, 0), 12, tint=(.05, .052, .052), foot=.3)


def bench(x, y, rot):
    at(x, y, rot)
    for u in (-.75, .75):
        G.box('iron', (u - .03, 0, -.22), (u + .03, .42, .22), tint=IRONC)
        G.tube('iron', [(u, .42, -.2), (u, .85, -.30)], .02, 6, tint=IRONC)
    for k in range(5):
        G.box('wood', (-.95, .43, -.21 + k * .088), (.95, .465, -.21 + k * .088 + .07), tint=(.22, .115, .05), c=g.random())
    for k in range(3):
        G.box('wood', (-.95, .54 + k * .11, -.25 - k * .025), (.95, .63 + k * .11, -.225 - k * .025), tint=(.22, .115, .05), c=g.random())


def bin_(x, y):
    at(x, y)
    G.lathe('iron', [(.22, 0), (.24, .05), (.24, .78), (.26, .80), (.26, .85), (.20, .86), (.19, .7)], (0, 0), 18, tint=(.04, .055, .05), foot=.4)


def planter(x, y, L=1.5, rot=0.):
    at(x, y, rot)
    G.box('wallS', (-L / 2, 0, -.35), (L / 2, .52, .35), tint=(.95, .95, .95))
    G.boxes('trim', [(-L / 2 - .03, .52, -.38), (-L / 2 - .03, .52, .26), (-L / 2 - .03, .52, -.26), (L / 2 - .09, .52, -.26)], [(L / 2 + .03, .59, -.26), (L / 2 + .03, .59, .38), (-L / 2 + .09, .59, .26), (L / 2 + .03, .59, .26)], c=g.random(4))
    G.box('room', (-L / 2, .3, -.3), (L / 2, .53, .3), tint=(.06, .04, .025))
    n = 1500
    p = np.stack([g.uniform(-L / 2 + .05, L / 2 - .05, n), .5 + np.abs(g.normal(0, .22, n)), g.normal(0, .17, n)], 1)
    kit.leaves(G, g, p, .06, bloom=True)


def cafe(x, y, rot=0., para=(.55, .50, .40)):
    at(x, y, rot)
    G.lathe('iron', [(.24, 0), (.24, .02), (.03, .04), (.028, .70), (.10, .715)], (0, 0), 14, tint=IRONC)
    G.lathe('wood', [(.001, .745), (.36, .745), (.37, .735), (.36, .715), (.001, .715)], (0, 0), 24, tint=(.24, .13, .06))
    for u, w_ in ((.10, .12), (-.13, -.05)):
        G.lathe('plastic', [(.001, .75), (.065, .752), (.07, .762), (.03, .757), (.028, .80), (.036, .82), (.032, .82), (.02, .765), (.001, .762)], (u, w_), 12, tint=(.7, .69, .66))
    for a in (.4, 2.4, 4.4):
        a += g.uniform(-.25, .25)
        c_ = np.array([math.cos(a) * .72, math.sin(a) * .72])
        R = np.array([[math.cos(a), 0, -math.sin(a)], [0, 1, 0], [math.sin(a), 0, math.cos(a)]])
        G.loc = (R, np.array([c_[0], 0, c_[1]]))
        for u in (-.17, .17):
            for w_ in (-.17, .17):
                G.tube('iron', [(u * 1.12, 0, w_ * 1.12), (u, .44, w_)], .011, 5, tint=IRONC)
        G.boxes('wood', [(-.19 + .078 * k, .44, -.19) for k in range(5)], [(-.19 + .078 * k + .066, .458, .19) for k in range(5)], tint=(.28, .15, .065), c=g.random(5))
        for w_ in (-.17, .17):
            G.tube('iron', [(.17, .44, w_), (.21, .66, w_), (.25, .88, w_)], .011, 5, tint=IRONC)
        G.boxes('wood', [(.20, .62, -.18), (.23, .77, -.18)], [(.215, .70, .18), (.245, .85, .18)], tint=(.28, .15, .065), c=g.random(2))
        G.loc = None
    # canvas parasol: eight panels that sag between the ribs, with a valance
    pu, pw, z = -.75, -.55, 2.95
    G.lathe('iron', [(.30, 0), (.30, .06), (.05, .09)], (pu, pw), 16, tint=(.10, .10, .10))
    G.tube('wood', [(pu, .05, pw), (pu, z, pw)], .024, 8, tint=(.30, .17, .08))
    n, R_ = 8, 1.55
    a = np.linspace(0, 2 * math.pi, n * 8 + 1)
    rib = np.abs(np.sin(a * n / 2))
    rows = []
    for k in np.linspace(.02, 1, 9):
        r = R_ * k * (1 - .055 * rib * k)
        rows.append(np.stack([pu + r * np.cos(a), z - .52 * k ** 1.15 - .07 * rib * math.sin(k * math.pi * .8), pw + r * np.sin(a)], 1))
    e = rows[-1].copy(); e[:, 1] -= .15 + .02 * rib
    G.sheet('awning', np.stack(rows + [e]), tint=para, c=0.)
    for k in range(n):
        b = k * 2 * math.pi / n
        G.tube('iron', [(pu + .02 * math.cos(b), z - .03, pw + .02 * math.sin(b)), (pu + R_ * .98 * math.cos(b), z - .53, pw + R_ * .98 * math.sin(b))], .007, 4, tint=(.3, .3, .3))


cafe(-5.6, 6.9, .4)
cafe(-6.6, 10.2, 1.7, (.55, .50, .40))
cafe(-5.6, 27., .9, (.24, .035, .045))
cafe(-5.2, 30.2, 2.1, (.24, .035, .045))
cafe(-4.2, 46., .3, (.045, .10, .07))
bench(6.9, 12.5, -math.pi / 2)
bench(7.2, 27, -math.pi / 2)
bench(-2.6, 38, math.pi / 2)
bin_(6.7, 15.3)
bin_(-3.6, 23.3)
planter(6.8, 18.5, 1.8, math.pi / 2)
planter(-2.9, 33.5, 1.8, math.pi / 2)


# ------------------------------------------------------------------ trees
def tree(seed, height, nleaf, size=.095):
    T, r = Geo(), np.random.default_rng(seed)
    T.frame((0, 0, 0), (1, 0, 0), (0, -1, 0))
    tips = []

    def grow(p, d, L, rad, k):
        P = [p]
        for _ in range(6):
            d = unit(d + r.normal(0, .12, 3) + [0, .05, 0])
            P.append(P[-1] + d * L / 6)
        T.tube('bark', P, np.linspace(rad, rad * .66, 7), 10 if k == 0 else 6 if k < 3 else 4)
        if k >= 2:
            tips.extend(P[3:])
        if k >= 4:
            return
        for i in range(r.integers(2, 4) + (k == 0)):
            q = unit(d + r.normal(0, .60, 3) + [0, .10, 0])
            grow(P[-1 - (i % 3 if k else 0)], q, L * r.uniform(.60, .80), rad * .60, k + 1)
    grow(np.zeros(3), np.array([0, 1., 0]), height * .36, height * .020, 0)
    t_ = np.array(tips)
    p = t_[r.integers(0, len(t_), nleaf)] + r.normal(0, 1, (nleaf, 3)) * np.array([.26, .20, .26])
    p = p[p[:, 1] > height * .33]
    kit.leaves(T, r, p, size, down=.4)
    return [o.data for o in T.build(MAT, lambda o: None)]


TR = [tree(5, 6.6, 34000), tree(8, 7.4, 38000)]
for i, (x, y, k) in enumerate(((-5.0, 19.0, .92), (-4.7, 36.5, 1.), (-3.4, 52.5, .95), (-2.2, 68, 1.05), (-1.4, 84, 1.), (8.2, 21.5, 1.0), (8.4, 37., 1.08), (9.0, 53., 1.), (9.6, 68., 1.05), (10.6, 86, 1.1), (11, 104, 1.1))):
    R = Matrix.Translation((x, y, float(gz(x, y)) - .03)) @ Matrix.Rotation(i * 2.4, 4, 'Z') @ Matrix.Scale(k, 4)
    for me in TR[i % 2]:
        o = bpy.data.objects.new('tree', me)
        o.matrix_world = R
        link(o)
    at(x, y)                                             # iron tree grate
    a = np.linspace(0, 2 * math.pi, 33)
    for r_ in (.30, .42, .54, .66):
        G.tube('iron', np.stack([r_ * np.cos(a), a * 0 + .008, r_ * np.sin(a)], 1), .014, 4, tint=(.06, .05, .045))
    G.lathe('room', [(.001, .004), (.64, .004)], (0, 0), 24, tint=(.07, .05, .035))


# ------------------------------------------------------------------ tram coming up the street
def tram(y):
    x = float(ctr(y))
    dy = float(ctr(y + 10) - ctr(y)) / 10
    F = unit(np.array([-dy, -1., 0]))                         # it faces the camera
    G.frame((x, y, float(gz(x, y)) + .05), (-F[1], F[0], 0), F, wseed=.4)
    slope = float(gz(ctr(y + 20), y + 20) - gz(x, y)) / 20    # follows the hill
    G.loc = (np.array([[1, 0, 0], [0, 1, -slope], [0, 0, 1]]), np.zeros(3))
    n = 28
    def ring(w, sx, z0, z1, k=5.):
        a = np.linspace(0, 2 * math.pi, n + 1) + math.pi / 4
        c_, s_ = np.cos(a), np.sin(a)
        r = (np.abs(c_) ** k + np.abs(s_) ** k) ** (-1 / k)
        return np.stack([sx * r * c_, (z0 + z1) / 2 + (z1 - z0) / 2 * r * s_, np.full(n + 1, w)], 1)
    white, dark = (.52, .53, .54), (.012, .014, .017)
    body = [ring(-26, 1.32, .30, 3.35), ring(-1.9, 1.32, .30, 3.35), ring(-1.2, 1.31, .30, 3.32), ring(-.6, 1.26, .30, 3.18), ring(-.15, 1.17, .32, 2.75), ring(.05, 1.08, .34, 1.7), ring(.08, .9, .40, 1.2), ring(.08, .01, .7, .72)]
    G.sheet('trambody', np.stack(body)[:, ::-1], tint=white)
    ws = [(1.22, 1.28), (1.24, 1.9), (1.24, 2.45), (1.20, 2.9), (1.1, 3.05)]
    P = []
    for hw, z in ws:                                         # wraparound windscreen just proud of the nose
        w_ = np.interp(z, [1.2, 1.7, 2.75, 3.18, 3.32], [.10, .07, -.13, -.58, -1.18])
        u = np.linspace(-1, 1, 13)
        P.append(np.stack([u * hw * .93, np.full(13, z), w_ + .03 - .34 * np.abs(u) ** 5], 1))
    G.sheet('tramglass', np.stack(P), tint=dark)
    for sd in (-1, 1):
        for k in range(4):
            a, b = -1.7 - k * 6.2, -1.7 - k * 6.2 - 5.6
            q = [(sd * 1.327, 1.25, a), (sd * 1.327, 1.25, b), (sd * 1.327, 2.65, b), (sd * 1.327, 2.65, a)]
            G.quads('tramglass', [q if sd > 0 else q[::-1]], tint=dark)
        G.box('emit', (sd * .78 - .13, .86, .06), (sd * .78 + .13, .97, .10), tint=(1., .93, .80), c=26.)
    G.box('iron', (-1.0, .08, -.6), (1.0, .42, -.05), tint=(.03, .03, .03))
    G.box('emit', (-.62, 2.80, -.10), (.62, 2.98, -.06), tint=(1., .50, .10), c=1.6)
    G.box('plastic', (-.7, 3.3, -9), (.7, 3.65, -5), tint=(.45, .45, .45))
    G.tube('iron', [(0, 3.6, -7), (0, 4.6, -8.2), (0, 5.62, -7)], .025, 5, tint=(.1, .1, .1))
    G.loc = None


simple('trambody', .28, .5, .25, .05, 2.)
simple('tramglass', .05, .6, dirt=False, noise_amt=.05)
tram(58.)

# ------------------------------------------------------------------ small things: leaves, posters, a street sign, goods outside, a parked bicycle
G.frame((0, 0, 0), (1, 0, 0), (0, -1, 0))
n = 2600
y = np.abs(g.normal(0, 26, n)) + 1.5
x = np.where(g.random(n) < .5, g.normal(-5.2, 2.0, n), g.normal(7.6, 2.4, n))
z = gz(x, y) + .008
a = g.uniform(0, 6.28, n); r_ = g.uniform(.022, .045, n)
q = np.stack([np.stack([x + r_ * k * np.cos(a + b), z + .010 * (k > .9) * g.random(n), -y + r_ * k * np.sin(a + b)], 1) for b, k in ((0, 1), (1.57, .5), (3.14, 1), (4.71, .5))], 1)
G.quads('goods', q[:, ::-1], tint=np.array([(.22, .13, .045), (.30, .20, .06), (.12, .075, .03)])[g.integers(0, 3, n)], c=g.random(n))
G.frame((-10.35, 12.0, 0), unit(np.array([2.5, 2., 0])), unit(np.array([2., -2.5, 0])))     # name plate on the splayed corner
z0 = float(gz(-9, 12)) + 3.02
G.box('paint', (-1.55, z0, .02), (-.62, z0 + .50, .05), tint=(.62, .61, .57), c=.2, drip=.1)
G.box('paint', (-1.53, z0 + .02, .05), (-.64, z0 + .48, .055), tint=(.03, .075, .20), c=.2)
texts += [('רחוב יפו', G.o, G.B, (-1.085, z0 + .365, .056), .185, (.70, .69, .65), True), ('\uFEB7\uFE8E\uFEAD\uFEC9 \uFEF3\uFE8E\uFED3\uFE8E', G.o, G.B, (-1.085, z0 + .235, .056), .15, (.70, .69, .65), True), ('Jaffa Road', G.o, G.B, (-1.085, z0 + .095, .056), .115, (.70, .69, .65), False)]


def crates(x, y, rot, pal):
    at(x, y, rot)
    for k in range(3):
        for j in range(2):
            u, w_, h = -.95 + k * .64, -.25 + j * .42, .45 + (1 - j) * .22
            G.box('wood', (u, h - .16, w_), (u + .60, h, w_ + .40), tint=(.34, .20, .09), c=g.random())
            G.box('wood', (u + .05, 0, w_ + .05), (u + .55, h - .16, w_ + .35), tint=(.12, .07, .04), c=g.random())
            m = 46
            p = np.stack([g.uniform(u + .05, u + .55, m), h + g.uniform(0, .05, m), g.uniform(w_ + .05, w_ + .35, m)], 1)
            c_ = np.array(pal[(k + j * 3) % len(pal)])
            for q_ in p:
                G.lathe('goods', [(.001, q_[1] - .035), (.030, q_[1] - .02), (.037, q_[1]), (.026, q_[1] + .026), (.001, q_[1] + .034)], (q_[0], q_[2]), 7, tint=c_ * g.uniform(.75, 1.15), c=g.random())


def pigeon(x, y, rot, peck):
    at(x, y, rot)
    c_, s_ = math.cos(peck), math.sin(peck)
    grey = np.array((.15, .16, .18)) * g.uniform(.6, 1.3)
    G.loc = (np.array([[c_, s_, 0], [-s_, c_, 0], [0, 0, 1.]]), np.array([0, .125, 0]))
    t_ = np.linspace(0, 1, 12)
    X = -.17 + .30 * t_
    R_ = .062 * np.sin(np.pi * np.clip(t_ * .93 + .05, 0, 1)) ** .8 * (1 - .25 * (1 - t_))
    G.tube('goods', np.stack([X, .012 * np.sin(t_ * 3), 0 * t_], 1), R_, 12, tint=grey, c=.3)
    G.tube('goods', [(.075, .02, 0), (.115, .065, 0), (.128, .105, 0), (.133, .128, 0), (.145, .142, 0)], [.040, .030, .024, .026, .006], 10, tint=(.05, .08, .075), c=.4)
    G.tube('goods', [(.145, .128, 0), (.178, .120, 0)], [.008, .002], 5, tint=(.12, .11, .10))
    G.quads('goods', [[(-.12, .015, -.03), (-.12, .015, .03), (-.27, -.005, .035), (-.27, -.005, -.035)]], tint=grey * .7)
    G.loc = None
    for w_ in (-.022, .022):
        G.tube('goods', [(.0, .08, w_), (.005, .004, w_), (.04, .004, w_)], .0045, 5, tint=(.35, .07, .05))


for x, y in ((-2.5, 5.4), (-2.1, 5.9), (-2.9, 6.3), (-1.75, 5.2), (-2.35, 6.7), (-3.4, 5.8), (2.6, 7.4), (3.0, 7.9), (-1.6, 6.5)):
    pigeon(x, y, g.uniform(0, 6.28), g.choice([0., .15, .75]))
lamp(3.75, 4.35, 4.7)
at(3.75, 4.35)
for sg in (-1, 1):                                       # hanging baskets
    c_ = (sg * .36, 0)
    G.tube('iron', [(0, 3.05, 0), (sg * .38, 3.05, 0)], .009, 5, tint=IRONC)
    G.tube('iron', [(sg * .36, 3.05, 0), (sg * .36, 2.72, 0)], .004, 4, tint=IRONC)
    G.lathe('wood', [(.001, 2.50), (.12, 2.55), (.17, 2.72), (.15, 2.72), (.001, 2.70)], c_, 14, tint=(.12, .07, .035))
    n = 620
    p = np.stack([c_[0] + g.normal(0, .13, n), 2.76 + g.normal(0, .10, n), g.normal(0, .13, n)], 1)
    p[:, 1] -= 1.6 * np.maximum(np.hypot(p[:, 0] - c_[0], p[:, 2]) - .14, 0)
    kit.leaves(G, g, p, .05, bloom=True)
for x, y in ((-3.9, 9.4), (3.4, 11.5), (1.9, 25.)):      # manhole covers
    at(x, y)
    G.lathe('iron', [(.001, .006), (.28, .006), (.29, .010), (.33, .010)], (0, 0), 32, tint=(.085, .08, .075))
    for k in range(-3, 4):
        h_ = math.sqrt(max(.27 ** 2 - (k * .075) ** 2, 0))
        G.box('iron', (-h_, .006, k * .075 - .012), (h_, .011, k * .075 + .012), tint=(.13, .12, .11))

crates(-7.6, 24.8, math.pi / 2, [(.55, .20, .02), (.45, .04, .02), (.50, .38, .04), (.16, .24, .04), (.30, .05, .06), (.42, .28, .10)])
crates(-7.5, 27.4, math.pi / 2, [(.16, .24, .04), (.55, .20, .02), (.40, .30, .16), (.45, .04, .02)])
crates(13.2, 17.5, -math.pi / 2, [(.45, .04, .02), (.55, .20, .02), (.16, .24, .04), (.50, .38, .04)])


def bike(x, y, rot, col):
    at(x, y, rot)
    G.loc = (np.array([[1, 0, 0], [0, .995, 0], [0, .14, 1]]), np.zeros(3))
    a = np.linspace(0, 2 * math.pi, 29)
    for u in (-.52, .52):
        G.tube('iron', np.stack([u + .33 * np.cos(a), .35 + .33 * np.sin(a), a * 0], 1), .017, 6, tint=(.02, .02, .02))
        for k in range(14):
            b = k * math.pi / 7
            G.tube('steel', [(u, .35, 0), (u + .32 * math.cos(b), .35 + .32 * math.sin(b), 0)], .0016, 3, tint=(.4, .4, .4))
    for p, r_ in (([(-.52, .35, 0), (-.10, .32, 0), (.36, .78, 0), (-.20, .80, 0), (-.52, .35, 0)], .014), ([(-.10, .32, 0), (-.24, .92, 0)], .014), ([(.52, .35, 0), (.36, .78, 0), (.32, .98, 0)], .014), ([(.38, 1.02, -.27), (.32, .98, -.1), (.32, .98, .1), (.38, 1.02, .27)], .011)):
        for q0, q1 in zip(p[:-1], p[1:]):
            G.tube('paint', [q0, q1], r_, 6, tint=col)
    G.box('iron', (-.36, .92, -.06), (-.12, .97, .06), tint=(.03, .03, .03))
    G.loc = None


bike(8.1, 14.6, 1.35, (.05, .12, .16))
bike(8.3, 15.3, 1.35, (.30, .05, .03))

G.build(MAT, link)

# ------------------------------------------------------------------ people
from people import person
_pm = {}


def pmat(name, col, rough):
    if name not in _pm:
        t = mat('p_' + name)
        P = t.n('ShaderNodeTexCoord').outputs['Object']
        n = t.noise(P, 9, 5, .6)
        t.out(t.principled(t.mix(n, [q * .75 for q in col], [min(1, q * 1.2) for q in col]), rough, t.bump(n, .006, .8), Specular_IOR_Level=.3, Sheen_Weight=.0 if 'skin' in name else .15))
        _pm[name] = MAT['p_' + name]
    return _pm[name]


WHO = [(-3.9, 12.8, 175, 'woman'), (-3.2, 13.0, 178, 'man'), (4.3, 16.5, 10, 'haredi'), (5.1, 16.9, 8, 'haredi'), (-4.4, 21.5, 5, 'youth'), (6.0, 23.5, 185, 'woman'), (3.9, 29., 172, 'man'), (-1.9, 27.5, 184, 'haredi'), (-6.7, 25.9, 80, 'woman'),
       (-4.0, 33., 0, 'man'), (6.3, 36., 4, 'youth'), (6.9, 36.4, 2, 'woman'), (-3.0, 41., 180, 'youth'), (5.2, 44., 178, 'haredi'), (-1.6, 47., 3, 'woman'), (8.0, 49., 184, 'man'), (-2.4, 56., 180, 'haredi'), (6.5, 57., 0, 'youth'), (-1.0, 63, 2, 'man'), (7.4, 66, 180, 'woman'), (8.6, 74, 0, 'haredi'), (.3, 78, 182, 'man'), (12.0, 20.4, 95, 'man'), (10.9, 31., 178, 'haredi')]
for i, (x, y, head, kind) in enumerate(WHO):
    parts, k = person(100 + i, kind, pmat)
    R = Matrix.Translation((x, y, float(gz(x, y)) + .01)) @ Matrix.Rotation(-math.radians(head + g.uniform(-8, 8)), 4, 'Z') @ Matrix.Scale(k * g.uniform(.96, 1.04), 4)
    for me in parts:
        o = bpy.data.objects.new('person', me)
        o.matrix_world = R
        link(o)

# ------------------------------------------------------------------ lettering
F1 = bpy.data.fonts.load('C:/Windows/Fonts/davidbd.ttf')
F2 = bpy.data.fonts.load('C:/Windows/Fonts/arialbd.ttf')
inks = {}
for i, (s_, o, B, uvw, size, col, heb) in enumerate(texts):
    cu = bpy.data.curves.new(f'sign{i}', 'FONT')
    cu.body, cu.font, cu.size = (s_[::-1] if heb else s_), (F1 if heb else F2), size      # Blender lays letters left to right
    cu.align_x, cu.align_y, cu.extrude, cu.resolution_u = 'CENTER', 'CENTER', .012, 4
    if col not in inks:
        inks[col] = mat(f'ink{len(inks)}')
        inks[col].out(inks[col].principled(col, .38))
        inks[col] = MAT[f'ink{len(inks) - 1}']
    cu.materials.append(inks[col])
    ob = bpy.data.objects.new(f'sign{i}', cu)
    p = np.asarray(o) + np.asarray(uvw) @ B
    M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = B[0], B[1], B[2], p
    ob.matrix_world = Matrix(M.tolist())
    link(ob)

cam = camera(ex)
w_, sky_, bg_ = daylight(el=math.radians(float(A.get('sun', 28))))
t = NT(w_.node_tree, clear=False)
d_ = t.n('ShaderNodeTexCoord').outputs['Generated']
x_, y_, z_ = t.xyz(d_)
zz = t.m('MAXIMUM', t.m('ADD', z_, .06), .03)
q_ = t.vec(t.m('DIVIDE', x_, zz), t.m('MULTIPLY', t.m('DIVIDE', y_, zz), .45), 4.2)
n1, n2 = t.noise(q_, .55, 9, .62, 1.1), t.noise(q_, .16, 3, .5)
cl = t.m('MULTIPLY', t.m('MULTIPLY', t.rng(n1, .46, .82), t.rng(n2, .40, .62)), t.rng(z_, .0, .10, 0, .75))
t.t.links.new(t.mix(cl, sky_.outputs[0], (22., 19.5, 17.5)), bg_.inputs[0])
passes(sc)
print('TRIS total / unique', tri_count(), 'build %.1fs' % (time.time() - T0), flush=True)
if 'x' in A:                                             # detail views while working
    cam.location = (float(A['x']), float(A['y']), float(gz(float(A['x']), float(A['y']))) + float(A.get('z', 1.7)))
    cam.rotation_euler = (math.radians(90 + float(A.get('pitch', 4))), 0, -math.radians(float(A.get('yaw', 0))))
    cam.data.angle_y = math.radians(float(A.get('fov', 40)))
render(sc, os.path.abspath(A.get('out', os.path.join(BUILD, 'C'))))
