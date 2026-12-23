"""Jaffa Road building kit for version C: everything is generated in facade coordinates (u along, v up, w out)."""
import math
import numpy as np
from jlib import ss, unit, vnoise

GREEN, TEAL, BLUE, BROWN, CREAM, WHITE, GREY = (.045, .10, .06), (.05, .15, .15), (.07, .15, .23), (.13, .065, .032), (.55, .50, .40), (.62, .61, .57), (.22, .23, .24)
IRON = (.022, .023, .025)


def arch_pts(u0, u1, spring, rise, n=14):
    a = np.linspace(math.pi, 0, n + 1)
    c, r = (u0 + u1) / 2, (u1 - u0) / 2
    return np.stack([c + r * np.cos(a), spring + rise * np.sin(a)], 1)


class Op:
    """An opening: outline, depth and what fills it."""
    def __init__(s, u0, u1, v0, v1, rise=0., kind='window', **k):
        s.u0, s.u1, s.v0, s.v1, s.rise, s.kind = u0, u1, v0, v1, rise, kind
        s.__dict__.update(k)

    @property
    def spring(s):
        return s.v1 - s.rise


def band(G, mat, u0, u1, v0, v1, ops, D, foot=None, cell=.5):
    """One storey of wall with real holes and reveals."""
    ops = sorted(ops, key=lambda o: o.u0)
    x = u0
    for o in ops:
        G.wall(mat, x, o.u0, v0, v1, foot=foot, cell=cell)
        G.wall(mat, o.u0, o.u1, v0, o.v0, foot=foot, cell=cell)
        if o.rise:
            P = arch_pts(o.u0, o.u1, o.spring, o.rise)
            G.wall(mat, o.u0, o.u1, o.v1, v1, top=(P[:, 0], P[:, 1]), cell=cell)
        else:
            P = np.array([[o.u0, o.v1], [o.u1, o.v1]])
            G.wall(mat, o.u0, o.u1, o.v1, v1, cell=cell)
        d = getattr(o, 'D', D)
        q = [[(o.u0, o.v0, 0), (o.u0, o.v0, -d), (o.u0, o.spring, -d), (o.u0, o.spring, 0)][::-1],
             [(o.u1, o.v0, -d), (o.u1, o.v0, 0), (o.u1, o.spring, 0), (o.u1, o.spring, -d)][::-1],
             [(o.u0, o.v0, 0), (o.u1, o.v0, 0), (o.u1, o.v0, -d), (o.u0, o.v0, -d)]]
        for a, b in zip(P[:-1], P[1:]):
            q.append([(a[0], a[1], -d), (b[0], b[1], -d), (b[0], b[1], 0), (a[0], a[1], 0)])
        G.quads('trim', q, c=.37, drip=.15)
        x = o.u1
    G.wall(mat, x, u1, v0, v1, foot=foot, cell=cell)


def surround(G, g, o, wd=.17, out=.035, base=True):
    """Dressed jambs in alternating blocks, voussoirs or a lintel, a keystone, a sill with a drip edge."""
    h, v, k = .30, o.v0, 0
    lo, hi = [], []
    while v < o.spring - .02:
        t = min(v + h, o.spring)
        e = wd + (.10 if k % 2 else 0)
        j = g.uniform(-.004, .004, 2)
        lo += [(o.u0 - e, v + .002, -.05), (o.u1, v + .002, -.05)]
        hi += [(o.u0, t - .002, out + j[0]), (o.u1 + e, t - .002, out + j[1])]
        v, k = t, k + 1
    G.boxes('trim', lo, hi, c=g.random(len(lo)), faces=(0, 1, 2, 3, 5), drip=.12)
    if o.rise:
        n = 9 if o.rise > .4 * (o.u1 - o.u0) else 7
        a = np.linspace(math.pi, 0, n + 1)
        c, r = (o.u0 + o.u1) / 2, (o.u1 - o.u0) / 2
        for i in range(n):
            e = .02 * (i == n // 2)
            b0, b1 = a[i] - .004, a[i + 1] + .004
            m = (b0 + b1) / 2
            W = wd + .05 + (.09 if i == n // 2 else 0)
            f = lambda t, R0: (c + (r + R0) * math.cos(t), o.spring + (o.rise + R0) * math.sin(t))
            G.prism('trim', [f(b0, 0), f(m, 0), f(b1, 0), f(b1, W), f(b0, W)], -.05, out + .008 + e, c=g.random())
    else:
        e = wd + .08
        n = 3 if o.u1 - o.u0 > .9 else 1
        x = np.linspace(o.u0 - e, o.u1 + e, n + 1)
        if n == 3:
            x[1], x[2] = (o.u0 + o.u1) / 2 - .11, (o.u0 + o.u1) / 2 + .11
        for i in range(n):
            G.box('trim', (x[i] + .002, o.v1, -.05), (x[i + 1] - .002, o.v1 + .27 + .03 * (i == 1), out + .015 * (i == 1)), c=g.random(), drip=.1)
    if base:
        G.prism('trim', [(-.24, o.v0 - .10), (.11, o.v0 - .10), (.12, o.v0 - .03), (.10, o.v0 - .01), (-.24, o.v0 + .015)], o.u0 - wd - .04, o.u1 + wd + .04, axis='u', c=g.random(), drip=.25)


def room(G, g, u0, u1, v0, v1, w, depth=2.8, lit=0.):
    """A real little room, so windows have parallax and take real daylight."""
    a, b, z0, z1 = u0 - .7, u1 + .7, v0 - .5, v1 + .35
    d = w - depth
    c = np.array([(.42, .38, .32), (.46, .44, .40), (.36, .39, .40), (.45, .35, .28)][g.integers(4)]) * g.uniform(.7, 1.1)
    G.quads('room', [[(a, z0, d), (b, z0, d), (b, z1, d), (a, z1, d)], [(a, z0, w), (a, z0, d), (a, z1, d), (a, z1, w)], [(b, z0, d), (b, z0, w), (b, z1, w), (b, z1, d)]], tint=c)
    G.quads('room', [[(a, z1, d), (b, z1, d), (b, z1, w), (a, z1, w)]], tint=(.6, .58, .55))
    G.quads('room', [[(a, z0, w), (b, z0, w), (b, z0, d), (a, z0, d)]], tint=(.16, .11, .07))
    q = g.uniform(a + .1, b - .9)
    G.box('room', (q, z0, d), (q + g.uniform(.5, 1.1), z0 + g.uniform(.8, 1.9), d + .4), tint=(.10, .06, .035))
    q = g.uniform(a + .3, b - .9)
    G.box('room', (q, z0 + 1.5, d + .01), (q + .6, z0 + 2.0, d + .04), tint=g.uniform(.05, .5, 3))
    if lit:
        G.box('emit', ((a + b) / 2 - .16, z1 - .35, d + 1.3), ((a + b) / 2 + .16, z1 - .2, d + 1.6), tint=(1., .66, .36), c=lit)


def window(G, g, o, D, paint, lod=0, lit=0., curtain=None, leaf_v=None):
    """Painted frame, two casements with glazing bars, glass panes that sit slightly out of true, curtains and a room."""
    u0, u1, v0, v1, w = o.u0, o.u1, o.v0, o.v1, -D
    f, m = .055, (o.u0 + o.u1) / 2
    lo = [(u0, v0, w), (u1 - f, v0, w), (u0, v0, w), (u0, v1 - f, w)]
    hi = [(u0 + f, v1, w + .07), (u1, v1, w + .07), (u1, v0 + f, w + .07), (u1, v1, w + .07)]
    tr = o.spring - .02 if o.rise else v0 + (v1 - v0) * .74
    lo += [(u0, tr - .03, w), (m - .045, v0, w + .01)]
    hi += [(u1, tr + .03, w + .075), (m + .045, tr, w + .08)]
    if lod < 2:
        for a, b in ((u0 + f, m - .045), (m + .045, u1 - f)):
            for q in ([.5] if tr - v0 < 1.3 else [.36, .70]):
                z = v0 + f + (tr - v0 - f) * q
                lo.append((a, z - .013, w + .015)); hi.append((b, z + .013, w + .05))
        lo.append((m - .018, tr, w + .015)); hi.append((m + .018, v1, w + .05))
    G.boxes('paint', lo, hi, tint=paint, faces=(0, 1, 2, 3, 5), c=g.random())
    if o.rise:                                      # frame follows the arch
        P = arch_pts(u0, u1, o.spring, o.rise)
        c = np.array([(u0 + u1) / 2, o.spring])
        I = c + (P - c) * (1 - 2 * f / (u1 - u0))
        G.quads('paint', [[(*I[i], w + .07), (*I[i + 1], w + .07), (*P[i + 1], w + .07), (*P[i], w + .07)] for i in range(len(P) - 1)], tint=paint)
    panes = [(u0, m, v0, tr), (m, u1, v0, tr), (u0, u1, tr, v1)]
    for a, b, z0, z1 in panes:
        t = g.normal(0, .004, 2)
        G.quads('glass', [[(a, z0, w + .03 - t[0]), (b, z0, w + .03 + t[0]), (b, z1, w + .03 + t[0] + t[1]), (a, z1, w + .03 - t[0] + t[1])]], c=g.random())
    room(G, g, u0, u1, v0, v1, w - .01, lit=lit)
    cur = g.random() if curtain is None else curtain
    if cur < .62:                                   # curtains drawn to different widths
        t = [(.70, .67, .60), (.62, .56, .46), (.50, .36, .28), (.66, .66, .64)][g.integers(4)]
        W = u1 - u0
        for a, b in ((u0 - .05, u0 + W * g.uniform(.14, .52)), (u1 - W * g.uniform(.14, .52), u1 + .05)):
            n = 24 if lod == 0 else 10
            x = np.linspace(a, b, n)
            z = w - .16 + .022 * np.sin(x * 62 + g.uniform(0, 6)) + .012 * np.sin(x * 23)
            G.sheet('curtain', np.stack([np.stack([x, np.full(n, q), z], 1) for q in (v0 - .05, v1 + .05)]), tint=t)


def trissim(G, g, o, D, drop, tint=(.55, .53, .48)):
    """Israeli roller shutter: a box over the window and slats let down by `drop` (0..1)."""
    w = -D + .10
    G.box('plastic', (o.u0, o.v1 - .20, w - .04), (o.u1, o.v1, w + .05), tint=tint)
    h = (o.v1 - .2 - o.v0) * drop
    n = max(2, int(h / .045))
    z = np.linspace(o.v1 - .2, o.v1 - .2 - h, n + 1)
    p = []
    for a, b in zip(z[:-1], z[1:]):
        p += [(a, w), (a * .7 + b * .3, w + .012), (a * .2 + b * .8, w + .012), (b, w)]
    p = np.array(p)
    G.sheet('plastic', np.stack([np.stack([np.full(len(p), u), p[:, 0], p[:, 1]], 1) for u in (o.u1 - .03, o.u0 + .03)]), smooth=False, tint=tint, c=g.random(), drip=.3)
    for u in (o.u0, o.u1 - .035):
        G.box('plastic', (u, o.v0, w - .02), (u + .035, o.v1 - .2, w + .03), tint=(.4, .4, .38))


def pot_plant(G, g, u, v, w, h=.45, kind=0):
    r = g.uniform(.10, .16)
    G.lathe('paint', [(.001, v), (r * .72, v), (r, v + r * 1.8), (r * 1.08, v + r * 1.8), (r * 1.08, v + r * 2.1), (r * .9, v + r * 2.1), (r * .85, v + r * 1.7), (.001, v + r * 1.7)], (u, w), 12, tint=(.36, .15, .075), c=g.random())
    n = 90
    p = np.stack([u + g.normal(0, h * .28, n), v + r * 1.9 + np.abs(g.normal(0, h * .5, n)), w + g.normal(0, h * .26, n)], 1)
    leaves(G, g, p, .075, bloom=g.random() < .4)


def leaves(G, g, p, size, bloom=False, mat='leaf', down=0.):
    n = len(p)
    a = unit(g.normal(0, 1, (n, 3)) - [0, down, 0])
    b = unit(np.cross(a, g.normal(0, 1, (n, 3)) + [0, 1.2, 0]))
    s = size * g.uniform(.6, 1.25, n)[:, None]
    q = np.stack([p - a * s * .5, p - b * s * .30, p + a * s * .5, p + b * s * .30], 1)
    G.quads(mat, q, c=np.clip(.5 + .3 * vnoise(p[:, 0] * 1.3, p[:, 1] * 1.3, 5) + g.normal(0, .18, n), 0, 1))
    if bloom:
        k = p[g.integers(0, n, n // 5)] + g.normal(0, .03, (n // 5, 3))
        k = k[: max(6, n // 22)]
        G.boxes('cloth', k - .016, k + .016, tint=[(.55, .03, .05), (.60, .10, .28), (.65, .55, .5)][g.integers(3)])


def balcony(G, g, u0, u1, v, out=1.05, lod=0, solid=False, stone=True):
    """Stone slab on carved brackets, with an iron railing (or a solid stone parapet)."""
    G.prism('trim', [(0, v - .16), (out - .05, v - .16), (out, v - .10), (out, v - .055), (out + .04, v - .04), (out + .04, v), (0, v)], u0, u1, axis='u', c=g.random(), drip=.35)
    n = max(2, round((u1 - u0) / 1.35) + 1)
    for u in np.linspace(u0 + .22, u1 - .22, n):
        t = np.linspace(0, 1, 9)
        P = [(0, v - .16), (0, v - .78)] + [(.06 + (out * .78 - .06) * k ** 1.4 + .05 * math.sin(k * math.pi * 2) * (1 - k), v - .74 + .52 * k ** .8) for k in t] + [(out * .82, v - .16)]
        G.prism('trim', P, u - .09, u + .09, axis='u', c=g.random(), drip=.3)
    if solid:
        for lo, hi in (((u0, v, out - .12), (u1, v + .95, out)), ((u0, v, 0), (u0 + .12, v + .95, out - .12)), ((u1 - .12, v, 0), (u1, v + .95, out - .12))):
            G.boxes('wallS', lo, hi, drip=.4)
        G.box('trim', (u0 - .03, v + .95, out - .16), (u1 + .03, v + 1.02, out + .04), c=g.random(), drip=.3)
        return
    h, r, W = 1.0, .008 if lod == 0 else .010, out - .05
    path = [((u0 + .04, 0), (u0 + .04, W)), ((u0 + .04, W), (u1 - .04, W)), ((u1 - .04, W), (u1 - .04, 0))]
    lo, hi = [], []
    for a, b in path:
        a, b = np.array(a), np.array(b)
        L = np.linalg.norm(b - a)
        for z, k in ((h, .020), (.10, .011), (.80, .010)):
            lo.append((min(a[0], b[0]) - k, v + z - k * .7, min(a[1], b[1]) - k)); hi.append((max(a[0], b[0]) + k, v + z + k * .7, max(a[1], b[1]) + k))
        m = int(L / (.105 if lod == 0 else .16))
        for i in range(m + 1):
            p = a + (b - a) * i / m
            e = 1.9 if i in (0, m) else 1
            lo.append((p[0] - r * e, v, p[1] - r * e)); hi.append((p[0] + r * e, v + h, p[1] + r * e))
            if lod == 0 and i < m:                  # small rings between the two upper rails
                q = a + (b - a) * (i + .5) / m
                s_ = np.array([(b - a)[0], (b - a)[1]]) / L
                A = np.linspace(0, 2 * math.pi, 9)
                P = np.stack([q[0] + .042 * np.cos(A) * s_[0], v + .90 + .085 * np.sin(A), q[1] + .042 * np.cos(A) * s_[1]], 1)
                G.tube('iron', P, .0055, 4, tint=IRON)
    G.boxes('iron', lo, hi, tint=IRON)
    if g.random() < .7:
        for _ in range(g.integers(1, 4)):
            pot_plant(G, g, g.uniform(u0 + .25, u1 - .25), v, W - .18, g.uniform(.3, .6))
    if g.random() < .3:                             # washing over the rail
        a = g.uniform(u0 + .2, u1 - .9)
        x = np.linspace(a, a + g.uniform(.5, .8), 9)
        t = [(.55, .54, .52), (.10, .16, .28), (.42, .12, .10), (.50, .44, .30)][g.integers(4)]
        zz = [(v + h - .02, W - .03), (v + h + .025, W), (v + h - .02, W + .035), (v + .45, W + .05)]
        G.sheet('cloth', np.stack([np.stack([x, np.full(9, a_), b_ + .012 * np.sin(x * 21)], 1) for a_, b_ in zz]), tint=t)


def ac_unit(G, g, u, v, w=.12, lod=0):
    t = np.array((.60, .59, .55)) * g.uniform(.8, 1.05)
    W, H, D = .82, .56, .30
    G.box('plastic', (u, v, w), (u + W, v + H, w + D), tint=t, c=g.random(), drip=.35)
    c, R, f = (u + .31, v + H / 2), .225, w + D
    a = np.linspace(0, 2 * math.pi, 25)
    ring = lambda r, z: np.stack([c[0] + r * np.cos(a), c[1] + r * np.sin(a), np.full(25, z)], 1)
    G.sheet('iron', np.stack([ring(R, f + .003), ring(.001, f + .003)]), tint=(.02, .02, .02))
    if lod == 0:
        for r in np.linspace(.05, R, 6):
            G.tube('iron', ring(r, f + .014), .004, 4, tint=(.32, .32, .31))
        for k in range(5):
            b = k * 1.2566
            G.quads('plastic', [[(c[0], c[1], f + .006), (c[0] + .2 * math.cos(b), c[1] + .2 * math.sin(b), f + .006), (c[0] + .2 * math.cos(b + .6), c[1] + .2 * math.sin(b + .6), f + .006), (c[0], c[1], f + .006)]], tint=(.12, .12, .12))
        z = np.linspace(v + .08, v + H - .08, 9)
        G.boxes('plastic', np.stack([np.full(9, u + W - .22), z, np.full(9, f)], 1), np.stack([np.full(9, u + W - .05), z + .018, np.full(9, f + .008)], 1), tint=t * .75)
    G.boxes('iron', [(u + .12, v - .04, 0), (u + W - .15, v - .04, 0), (u + .12, v - .34, 0), (u + W - .15, v - .34, 0)], [(u + .15, v, w + D), (u + W - .12, v, w + D), (u + .15, v, .03), (u + W - .12, v, .03)], tint=(.18, .17, .16))
    e = g.uniform(.3, .9)
    G.tube('plastic', [(u + W, v + .12, w + .1), (u + W + .10, v + .10, w), (u + W + .12, v - .1, .03), (u + W + .12, v - e, .03), (u + W + .12, v - e - .02, -.05)], .022, 6, tint=(.5, .48, .43))


def pipe(G, g, u, v0, v1, r=.045, tint=(.42, .40, .36), w=.075):
    G.tube('plastic', [(u, v1, -.02), (u, v1 - .03, w * .6), (u, v1 - .15, w), (u, (v0 + v1) / 2, w), (u, v0 + .2, w), (u, v0 + .05, w + .10)], r, 9, tint=tint, c=g.random(), drip=.4)
    z = np.arange(v0 + .8, v1 - .3, 1.7)
    G.boxes('iron', np.stack([z * 0 + u - r - .02, z, z * 0], 1), np.stack([z * 0 + u + r + .02, z + .035, z * 0 + w + r + .006], 1), tint=(.2, .19, .18))


def cable(G, g, a, b, sag=.15, r=.008, tint=(.03, .03, .03), n=14):
    a, b = np.array(a, float), np.array(b, float)
    t = np.linspace(0, 1, n)
    P = a + (b - a) * t[:, None]
    P[:, 1] -= sag * 4 * t * (1 - t)
    G.tube('iron', P, r, 5, tint=tint)


def cornice(G, g, u0, u1, v, size=1., mat='trim'):
    s = size
    P = [(-.05, v - .30 * s), (.03 * s, v - .30 * s), (.05 * s, v - .22 * s), (.12 * s, v - .16 * s), (.16 * s, v - .12 * s), (.27 * s, v - .09 * s), (.28 * s, v - .02 * s), (.25 * s, v), (-.05, v + .01)]
    x = np.arange(u0, u1, 1.15)
    for a in x:
        b = min(a + 1.15, u1)
        G.prism(mat, P, a + .0015, b - .0015, axis='u', c=g.random(), drip=.45)
    if s > .95:                                     # dentils
        x = np.arange(u0 + .1, u1 - .1, .30)
        G.boxes(mat, np.stack([x, x * 0 + v - .44 * s, x * 0 - .02], 1), np.stack([x + .15, x * 0 + v - .30 * s, x * 0 + .09], 1), c=g.random(len(x)), drip=.3)


SHOPS = [('מאפה נחמה', 'BAKERY'), ('קפה יפו', 'COFFEE'), ('ספרי ירושלים', 'BOOKS'), ('תכשיטים', 'JEWELRY'), ('פלאפל המלך', 'FALAFEL'), ('בית הבד', 'TEXTILES'),
         ('אופטיקה', 'OPTICS'), ('פרחי העיר', 'FLOWERS'), ('כלי בית', 'HOUSEWARES'), ('יודאיקה', 'JUDAICA'), ('נעלי ציון', 'SHOES'), ('תבלינים', 'SPICES')]


def goods(G, g, u0, u1, v0, v1, w0, w1, dens=1., palette=None):
    """Rows of boxes, jars and folded cloth on one shelf."""
    x = u0
    lo, hi, c = [], [], []
    pal = palette if palette is not None else np.array([(.45, .10, .06), (.55, .36, .08), (.10, .22, .30), (.55, .50, .42), (.12, .24, .12), (.35, .20, .10), (.60, .58, .54), (.30, .08, .16)])
    while x < u1 - .06:
        W = g.uniform(.07, .22)
        if g.random() < .9 * dens:
            h = (v1 - v0) * g.uniform(.45, .92)
            lo.append((x, v0, w0 + g.uniform(0, .05))); hi.append((min(x + W * .92, u1), v0 + h, w1 - g.uniform(0, .06)))
            c.append(pal[g.integers(len(pal))] * g.uniform(.6, 1.15))
        x += W
    if lo:
        G.boxes('goods', np.array(lo), np.array(hi), tint=np.array(c), c=g.random(len(lo)))


def shop(G, g, o, texts, lod=0, shut=False, idx=0, awn=None, lamp=1.):
    """A real shop: piers belong to the wall; here are the recess, glazing, door, interior with lit shelves, sign and awning."""
    u0, u1, v0, v1 = o.u0, o.u1, o.v0, o.v1
    paint = [(.05, .045, .04), (.11, .055, .03), (.045, .09, .07), (.06, .08, .13), (.30, .28, .25), (.16, .035, .04)][g.integers(6)]
    D = .42
    gv = v1 - (.62 if not o.rise else o.rise)          # sign band under the lintel
    if shut:                                           # corrugated steel roller, drawn on a little
        z = np.linspace(v0 + .02, gv + .06, int((gv - v0) / .038))
        w = -D * .5 + .012 * np.sin(np.arange(len(z)) * math.pi)
        w = -D * .5 + .012 * (np.arange(len(z)) % 2)
        G.sheet('roller', np.stack([np.stack([np.full(len(z), u), z, w], 1) for u in (u1 - .03, u0 + .03)]), smooth=False, tint=np.array((.36, .36, .35)) * g.uniform(.7, 1.1), c=g.random(), drip=.3, foot=.3)
        G.boxes('iron', [(u0, v0, -D * .6), (u1 - .05, v0, -D * .6)], [(u0 + .05, gv, -D * .3), (u1, gv, -D * .3)], tint=(.2, .2, .2))
    else:
        w = -D
        door = g.uniform(.05, .35) if g.random() < .5 else g.uniform(.45, .70)
        dW = .95
        a = u0 + door * (u1 - u0 - dW)
        L = [(u0, v0, w), (u1 - .06, v0, w), (u0, gv - .06, w), (a - .05, v0, w), (a + dW, v0, w), (a, v0 + 2.15, w)]
        H = [(u0 + .06, gv, w + .09), (u1, gv, w + .09), (u1, gv, w + .09), (a, gv, w + .09), (a + dW + .05, gv, w + .09), (a + dW, v0 + 2.21, w + .09)]
        for x0, x1 in ((u0 + .06, a - .05), (a + dW + .05, u1 - .06)):
            if x1 - x0 > .15:
                L += [(x0, v0, w), (x0, v0 + .40, w)]; H += [(x1, v0 + .40, w + .07), (x1, v0 + .46, w + .13)]
                n = max(1, round((x1 - x0) / 1.4))
                for q in np.linspace(x0, x1, n + 1)[1:-1]:
                    L.append((q - .02, v0 + .46, w)); H.append((q + .02, gv, w + .07))
        L += [(a, v0, w), (a + dW - .09, v0, w), (a, v0, w), (a, v0 + 2.06, w)]
        H += [(a + .09, v0 + 2.15, w + .06), (a + dW, v0 + 2.15, w + .06), (a + dW, v0 + .22, w + .06), (a + dW, v0 + 2.15, w + .06)]
        G.boxes('paint', L, H, tint=paint, c=g.random(), faces=(0, 1, 2, 3, 5))
        G.box('iron', (a + .12, v0 + .95, w + .09), (a + .14, v0 + 1.3, w + .11), tint=(.45, .35, .16))
        t = g.normal(0, .003, 2)
        G.quads('glass', [[(u0, v0 + .2, w + .04), (u1, v0 + .2, w + .04 + t[0]), (u1, gv, w + .04 + t[1]), (u0, gv, w + .04)]], c=g.random())
        dp, z1 = w - 4.5, v1 + .1
        wall_ = np.array([(.52, .46, .37), (.50, .48, .44), (.44, .33, .22), (.40, .42, .40)][g.integers(4)])
        G.quads('room', [[(u0 - .2, v0, dp), (u1 + .2, v0, dp), (u1 + .2, z1, dp), (u0 - .2, z1, dp)], [(u0 - .2, v0, w), (u0 - .2, v0, dp), (u0 - .2, z1, dp), (u0 - .2, z1, w)], [(u1 + .2, v0, dp), (u1 + .2, v0, w), (u1 + .2, z1, w), (u1 + .2, z1, dp)]], tint=wall_)
        G.quads('room', [[(u0 - .2, z1, dp), (u1 + .2, z1, dp), (u1 + .2, z1, w), (u0 - .2, z1, w)]], tint=(.6, .58, .54))
        G.quads('room', [[(u0 - .2, v0 + .01, w + .1), (u1 + .2, v0 + .01, w + .1), (u1 + .2, v0 + .01, dp), (u0 - .2, v0 + .01, dp)]], tint=(.30, .25, .19))
        warm = [(1., .70, .42), (1., .80, .58), (1., .62, .32)][g.integers(3)]
        for k in (.25, .75) if u1 - u0 > 2.2 else (.5,):
            for d in (.7, 2.6):
                G.box('emit', (u0 + (u1 - u0) * k - .30, z1 - .32, w - d - .10), (u0 + (u1 - u0) * k + .30, z1 - .28, w - d + .10), tint=warm, c=38. * lamp * g.uniform(.6, 1.2))
        if lod < 2:
            pal = None if g.random() < .5 else (np.array([(.42, .24, .10), (.52, .34, .16), (.30, .15, .06), (.55, .45, .30)]) if g.random() < .6 else np.array([(.10, .12, .18), (.45, .43, .40), (.30, .05, .07), (.05, .05, .06)]))
            for k in range(5):                       # shelves at the back and both sides
                z = v0 + .35 + k * .48
                G.box('room', (u0, z - .03, dp), (u1, z, dp + .40), tint=(.22, .13, .07))
                goods(G, g, u0 + .05, u1 - .05, z, z + .42, dp + .02, dp + .34, 1., pal)
                G.box('room', (u0 - .2, z - .03, dp), (u0 + .12, z, w - .8), tint=(.22, .13, .07))
            G.box('room', (u0 + .3, v0, dp + 1.5), (u0 + (u1 - u0) * .6, v0 + 1.0, dp + 2.1), tint=(.20, .11, .06))
            for x0, x1 in ((u0 + .10, a - .08), (a + dW + .08, u1 - .10)):     # the window display
                if x1 - x0 > .3:
                    G.box('room', (x0, v0, w - .75), (x1, v0 + .48, w - .06), tint=(.40, .33, .24))
                    goods(G, g, x0, x1, v0 + .48, v0 + .85, w - .35, w - .12, .75, pal)
                    goods(G, g, x0, x1, v0 + .48, v0 + 1.25, w - .70, w - .45, .8, pal)
        G.box('trim', (u0, v0 - .12, w), (u1, v0 + .02, .04), c=g.random())
    he, en = SHOPS[idx % len(SHOPS)]
    if not o.rise:
        style = g.integers(3)
        bg = [(.055, .10, .085), (.10, .035, .04), (.05, .065, .10), (.42, .38, .30), (.03, .03, .032), (.28, .16, .06)][g.integers(6)]
        ink = (.62, .52, .30) if sum(bg) < .6 else (.05, .04, .035)
        G.box('paint', (u0 - .04, gv + .02, -.16), (u1 + .04, v1 - .03, .085), tint=bg, c=g.random(), drip=.2)
        G.boxes('paint', [(u0 - .06, gv - .01, -.16), (u0 - .06, v1 - .05, -.16)], [(u1 + .06, gv + .03, .115), (u1 + .06, v1, .115)], tint=np.array(bg) * .8)
        if lod < 2:
            m = (u0 + u1) / 2
            texts.append((he, G.o, G.B, (m + (u1 - u0) * .16, (gv + v1) / 2 - .01, .09), .34, ink, True))
            texts.append((en, G.o, G.B, (m - (u1 - u0) * .27, (gv + v1) / 2 - .01, .09), .17, ink, False))
            for k in (.2, .5, .8):                   # goose-neck lamps
                x = u0 + (u1 - u0) * k
                G.tube('iron', [(x, v1 + .02, .02), (x, v1 + .16, .12), (x, v1 + .16, .30), (x, v1 + .06, .38)], .010, 5, tint=IRON)
                G.lathe('iron', [(.012, v1 + .07), (.03, v1 + .06), (.075, v1 - .01), (.070, v1 - .01), (.02, v1 + .05)], (x, .39), 10, tint=IRON)
    elif lod < 2:                                      # arched shop: lettered board across the springing line, fanlight above
        z = o.spring + .02
        bg = [(.05, .09, .075), (.09, .03, .03), (.045, .055, .09), (.13, .065, .03)][g.integers(4)]
        G.box('paint', (u0 + .02, z - .24, -D), (u1 - .02, z + .20, -D + .14), tint=bg, c=g.random())
        for k in (-1, -.5, 0, .5, 1):
            b = math.pi / 2 + k * .9
            c_, r_ = (u0 + u1) / 2, (u1 - u0) / 2
            G.tube('paint', [(c_, z + .2, -D + .05), (c_ + r_ * math.cos(b), o.spring + o.rise * math.sin(b), -D + .05)], .02, 5, tint=paint)
        m = (u0 + u1) / 2
        texts.append((he, G.o, G.B, (m + .12 * (u1 - u0), z - .02, -D + .145), .30, (.62, .52, .30), True))
        texts.append((en, G.o, G.B, (m - .29 * (u1 - u0), z - .02, -D + .145), .13, (.62, .52, .30), False))
    if lod < 2 and g.random() < .55:                    # blade sign on an iron arm
        x, z, s_ = u1 + .30, v1 - .15, g.uniform(.24, .32)
        c2 = [(.05, .09, .075), (.12, .03, .03), (.50, .45, .34), (.04, .05, .09)][g.integers(4)]
        G.tube('iron', [(x, z + .1, 0), (x, z + .1, .95)], .012, 6, tint=IRON)
        G.tube('iron', [(x, z - .25, 0), (x, z + .08, .5)], .008, 5, tint=IRON)
        a = np.linspace(0, 2 * math.pi, 25)
        P = np.stack([z - .24 + 0 * a, .60 + 0 * a], 1) + s_ * np.stack([np.cos(a), np.sin(a)], 1)
        G.prism('paint', np.stack([P[:-1, 1], P[:-1, 0]], 1), x - .025, x + .025, axis='u', tint=c2, c=g.random())
        G.sheet('paint', np.stack([np.stack([np.full(25, q), z - .24 + s_ * 1.04 * np.cos(a), .60 + s_ * 1.04 * np.sin(a)], 1) for q in (x + .035, x - .035)]), tint=(.45, .36, .18))
    if awn is not None:
        awning(G, g, u0 - .08, u1 + .08, (gv + .02) if not o.rise else o.spring + .25, awn, out=g.uniform(1.15, 1.6))


def awning(G, g, u0, u1, v, style, out=1.4, drop=.55):
    """Canvas on an iron frame: it sags between the arms, the valance is scalloped, the cloth has seams."""
    t, stripe = style
    n, m = int((u1 - u0) / .055), 10
    x, k = np.linspace(u0, u1, n + 1), np.linspace(0, 1, m)
    sag = lambda x_: .035 * np.sin((x_ - u0) / (u1 - u0) * math.pi * 3) ** 2
    rows = [np.stack([x, v - drop * q - .05 * np.sin(q * math.pi) - sag(x) * np.sin(q * math.pi), .05 + (out - .05) * np.full_like(x, q)], 1) for q in k]
    e = rows[-1]
    sc = .17 + .035 * np.abs(np.sin((x - u0) * math.pi / .22))
    for q in (.5, 1.):
        r = e.copy(); r[:, 1] -= sc * q; r[:, 2] += .012 * np.sin(x * 9) * q
        rows.append(r)
    G.sheet('awning', np.stack(rows), tint=t, c=1. if stripe else 0.)
    G.tube('iron', [(u0, v - drop, out - .02), (u1, v - drop, out - .02)], .014, 6, tint=(.25, .25, .24))
    for u in (u0 + .02, u1 - .02):
        G.tube('iron', [(u, v - drop - .25, .02), (u, v - drop, out - .02)], .011, 5, tint=(.25, .25, .24))
        s_ = np.stack([np.full(m, u), rows[0][0, 1] + (rows[m - 1][0, 1] - rows[0][0, 1]) * k, .05 + (out - .05) * k], 1)


AWN = [((.50, .46, .37), False), ((.24, .035, .045), False), ((.035, .10, .065), True), ((.045, .06, .11), False), ((.42, .20, .07), False), ((.36, .05, .05), True), ((.38, .36, .31), False)]


def facade(G, o, U, N, L, zg, top, style, seed, texts, lod=0, tint=(1, 1, 1), bays=None, shops=True, shift=0):
    """One building front. zg(u): ground height; top: roof height; style 'ottoman' | 'mandate' | 'modern'."""
    g = np.random.default_rng(seed)
    G.frame(o, U, N, uvo=(g.uniform(0, 90), 0), wseed=round(g.random(), 2))
    z0 = max(zg(0), zg(L)) + .02
    zlow = min(zg(0), zg(L)) - .6
    GH = {'ottoman': 4.5, 'mandate': 4.2, 'modern': 3.8}[style]
    n = max(1, round((top - z0 - GH) / 3.45))
    fh = (top - z0 - GH) / n
    bw = {'ottoman': 2.75, 'mandate': 3.1, 'modern': 3.5}[style]
    nb = bays or max(1, round((L - .8) / bw))
    bw = (L - .8) / nb
    mat = {'ottoman': 'wallT', 'mandate': 'wallT' if g.random() < .5 else 'wallS', 'modern': 'wallS'}[style]
    D = {'ottoman': .30, 'mandate': .24, 'modern': .20}[style]
    paint = [GREEN, TEAL, BLUE, BROWN, CREAM][g.integers(5)] if style == 'ottoman' else [WHITE, BROWN, GREY, CREAM][g.integers(4)]
    cu = [.4 + bw * (i + .5) for i in range(nb)]
    ops = []
    pattern = g.integers(3)
    for f in range(n):
        vb = z0 + GH + f * fh
        r = []
        for i, c in enumerate(cu):
            if style == 'ottoman':
                w, h, rise = 1.08, 2.15, .54 if (f == n - 1 or pattern == 0) else (.18 if pattern == 1 else 0)
            elif style == 'mandate':
                w, h, rise = (1.35, 1.7, 0) if (i + pattern) % 3 else (1.0, 1.7, 0)
            else:
                w, h, rise = (1.9, 1.45, 0) if (i + pattern) % 2 else (1.3, 1.45, 0)
            bal = (style == 'ottoman' and (i % 3 == pattern % 3) and f < n) or (style == 'mandate' and (i % 4 == 1)) or (style == 'modern' and i % 3 == 1)
            if bal:
                r.append(Op(c - max(w, 1.15) / 2, c + max(w, 1.15) / 2, vb + .10, vb + .10 + max(h + .45, 2.4), rise, bal=True))
            else:
                r.append(Op(c - w / 2, c + w / 2, vb + .95 - .15 * (style == 'ottoman'), vb + .95 - .15 * (style == 'ottoman') + h, rise, bal=False))
        ops.append(r)
    sills = [(q.u0 - .1, q.u1 + .1, q.v0) for r in ops for q in r]
    par = {'ottoman': .75, 'mandate': 1.0, 'modern': .9}[style]
    cor = [z0 + GH - .05, top]

    def drip(u, v):
        d = .10 + 0 * u
        for a, b, z in sills:
            k = np.clip((np.minimum(u - a, b - u) + .12) / .24, 0, 1) * (v < z + .01)
            d = np.maximum(d, k * .85 * np.exp(-(z - v) / 1.0))
        for z in cor:
            d = np.maximum(d, (v <= z + .01) * .80 * np.exp(-(z - v) / .55))
        return np.maximum(d, (v > top) * (.35 + .65 * (v - top) / par))
    G.dripf = drip
    foot = lambda u, v: np.clip(1 - (v - (zg(0) + (zg(L) - zg(0)) * u / L)) / 1.15, 0, 1)
    cell = [.3, .5, 1.][lod]
    # ground floor with shops on the local pavement level
    so = []
    if shops:
        for i, c in enumerate(cu):
            w = bw - (.75 if style != 'modern' else .45)
            lv = zg(c) + .05
            if style == 'ottoman':
                so.append(Op(c - w / 2, c + w / 2, lv, z0 + GH - .75, min(w / 2, 1.0) if pattern == 0 else 0, kind='shop', D=.42))
            else:
                so.append(Op(c - w / 2, c + w / 2, lv, z0 + GH - .55, 0, kind='shop', D=.42))
    band(G, mat, 0, L, zlow, z0 + GH, so, .42, foot, cell)
    for i, q in enumerate(so):
        surround(G, g, q, .15, .03, base=False)
        a = AWN[(seed + i // 2) % len(AWN)] if g.random() < (.55 if style != 'modern' else .4) else None
        shop(G, g, q, texts, lod, shut=g.random() < .16, idx=seed * 3 + i + shift, awn=a)
    for f in range(n):
        vb = z0 + GH + f * fh
        band(G, mat, 0, L, vb, vb + fh, ops[f], D, None, cell)
        for i, q in enumerate(ops[f]):
            surround(G, g, q, .17 if style == 'ottoman' else .13, .035 if style == 'ottoman' else .018, base=not q.bal)
            tl = style != 'ottoman' and g.random() < .6
            window(G, g, q, D, paint, lod, lit=30. if g.random() < .11 else 0.)
            if tl:
                trissim(G, g, q, D, g.choice([.08, .25, .5, .8, 1.]), [(.55, .53, .48), (.62, .61, .58), (.35, .27, .19)][seed % 3])
            elif style == 'ottoman' and g.random() < .8:
                w = (q.u1 - q.u0) / 2
                ang = math.pi - g.uniform(.04, .30) if g.random() < .72 else g.uniform(.03, .5)
                for sd, u in ((-1, q.u0), (1, q.u1)):
                    e = ang + g.uniform(-.04, .02)
                    # hinged at the jamb: angle 0 lies over the opening
                    G.loc = None
                    leaf(G, g, u, q.v0 + .03, q.spring - .02 if q.rise > .3 else q.v1 - .03, w - .01, sd, e, paint, lod)
            if q.bal:
                balcony(G, g, q.u0 - (.55 if style == 'ottoman' else .9), q.u1 + (.55 if style == 'ottoman' else .9), vb + .09, 1.0 if style == 'ottoman' else 1.15, lod, solid=style != 'ottoman' and pattern == 1)
            elif g.random() < {'ottoman': .10, 'mandate': .22, 'modern': .38}[style] and lod < 2:
                ac_unit(G, g, (q.u0 + q.u1) / 2 - .45 + g.uniform(-.2, .2), q.v0 - .82, lod=lod)
        if style == 'mandate' and f:
            G.box('trim', (0, vb - .10, -.05), (L, vb + .02, .06), c=g.random(), drip=.35)
    cornice(G, g, 0, L, z0 + GH + .02, .62 if style == 'modern' else .8)
    cornice(G, g, 0, L, top, 1.15 if style == 'ottoman' else .7)
    G.wall(mat, 0, L, top, top + par, cell=cell)
    x = np.arange(0, L, .9)
    G.boxes('trim', np.stack([x + .002, x * 0 + top + par, x * 0 - .34], 1), np.stack([np.minimum(x + .9, L) - .002, x * 0 + top + par + .09, x * 0 + .06], 1), c=g.random(len(x)), drip=.4)
    G.quads('wallS', [[(L, top, -.3), (0, top, -.3), (0, top + par, -.3), (L, top + par, -.3)]], drip=.5)
    # quoins at both ends
    z = np.arange(z0 + GH, top - .3, .31)
    e = np.where(np.arange(len(z)) % 2, .52, .34)
    for a in (0, 1):
        lo = np.stack([z * 0 if a == 0 else L - e, z + .002, z * 0 - .05], 1)
        G.boxes('trim', lo, lo + np.stack([e, z * 0 + .306, z * 0 + .05 + .03], 1), c=g.random(len(z)), drip=.2, faces=(0, 1, 2, 3, 5))
    # body: roof and sides
    B = 11.
    G.quads(mat, [[(L, zlow, 0), (L, zlow, -B), (L, top + par, -B), (L, top + par, 0)], [(0, zlow, -B), (0, zlow, 0), (0, top + par, 0), (0, top + par, -B)], [(L, zlow, -B), (0, zlow, -B), (0, top, -B), (L, top, -B)]], drip=.2)
    G.quads('plastic', [[(0, top, -.3), (L, top, -.3), (L, top, -B), (0, top, -B)]], tint=(.45, .43, .39))
    # services
    pipe(G, g, .22 if g.random() < .5 else L - .22, zg(L / 2) + .1, top - .1)
    if lod < 2:
        for _ in range(2 + (style == 'modern')):
            v = z0 + GH + g.uniform(.12, .35)
            x = np.sort(g.uniform(0, L, 5)); x[0], x[-1] = 0, L
            for a, b in zip(x[:-1], x[1:]):
                cable(G, g, (a, v, .07), (b, v + g.uniform(-.04, .04), .07), g.uniform(.01, .10), .009)
        u = g.uniform(.5, L - .5)
        cable(G, g, (u, z0 + GH + .2, .05), (u + g.uniform(-.1, .1), top - .3, .05), 0, .008)
        u = cu[g.integers(nb)] + bw / 2 - .12
        if u < L - .3:
            G.box('plastic', (u - .15, zg(u) + 1.3, .02), (u + .15, zg(u) + 1.8, .17), tint=(.34, .34, .32), c=g.random(), drip=.3)
    for _ in range(g.integers(1, 4)):                # roof: solar tanks, aerials
        u = g.uniform(1.2, max(1.3, L - 1.2))
        if g.random() < .6:
            a = np.linspace(0, 2 * math.pi, 15)
            for x0, x1 in ((u - .55, u + .55),):
                G.sheet('plastic', np.stack([np.stack([np.full(15, q), top + 1.35 + .27 * np.cos(a), -1.2 + .27 * np.sin(a)], 1) for q in (x1, x0)]), tint=(.62, .61, .58), drip=.2)
                G.quads('plastic', [[(q, top + 1.35, -1.2), (q, top + 1.35 + .27 * math.cos(b), -1.2 + .27 * math.sin(b)), (q, top + 1.35 + .27 * math.cos(b + .52), -1.2 + .27 * math.sin(b + .52)), (q, top + 1.35, -1.2)] for q in (x0, x1) for b in a[:-1]], tint=(.6, .59, .56))
                G.boxes('iron', [(x0 + .1, top, -1.3), (x1 - .14, top, -1.3)], [(x0 + .14, top + 1.1, -1.1), (x1 - .1, top + 1.1, -1.1)], tint=(.3, .3, .3))
        else:
            h = g.uniform(1.6, 3.)
            G.tube('iron', [(u, top, -.8), (u, top + h, -.8)], .015, 5, tint=(.3, .3, .3))
            for k in range(5):
                G.box('iron', (u - .35 + .03 * k, top + h - .12 * k, -.805), (u + .35 - .03 * k, top + h - .12 * k + .012, -.795), tint=(.35, .35, .35))
    return top + par


def leaf(G, g, u, v0, v1, width, side, angle, paint, lod):
    """Hinge at (u, w=.03). side -1: left jamb, +1: right jamb. angle 0 closed over the opening, pi folded back on the wall."""
    s = 1. if side < 0 else -1.
    x = np.array([s * math.cos(angle), 0, math.sin(angle)])       # along the leaf, away from the hinge
    z = np.array([-s * math.sin(angle), 0, math.cos(angle)]) * 1.  # outer face
    R = np.stack([x, (0, 1, 0), z], 1)
    if np.linalg.det(R) < 0:
        R[:, 2] *= 1
    G.loc = (R, np.array([u, 0, .06]))
    t, f = .035, .065
    lo = [(0, v0, -t / 2), (width - f, v0, -t / 2), (f, v0, -t / 2), (f, v1 - f, -t / 2), (f, (v0 + v1) / 2 - .04, -t / 2)]
    hi = [(f, v1, t / 2), (width, v1, t / 2), (width - f, v0 + f * 1.4, t / 2), (width - f, v1, t / 2), (width - f, (v0 + v1) / 2 + .04, t / 2)]
    c = g.random()
    G.boxes('paint', lo, hi, tint=paint, c=c, drip=.2)
    st, hg = (.055, .046) if lod == 0 else (.12, .10)
    k = np.arange(v0 + .10, v1 - .11, st)
    q = np.array([[(f, a, .014), (width - f, a, .014), (width - f, a + hg, -.012), (f, a + hg, -.012)] for a in k])
    G.quads('paint', q, tint=np.asarray(paint) * g.uniform(.85, 1.05), c=c, drip=.2)
    G.loc = None
