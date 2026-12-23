"""Simple clothed figures for the middle distance: overlapping limbs fused by a voxel remesh, one mesh per garment."""
import bpy, math
import numpy as np
from jlib import Build, unit, fbm


def ellipses(B, rows, n=20):
    """rows: (x, y, z, rx, ry); a closed lofted body."""
    r = np.asarray(rows, float)
    a = np.arange(n) / n * 2 * np.pi
    V = np.stack([r[:, None, 0] + r[:, None, 3] * np.cos(a), r[:, None, 1] + r[:, None, 4] * np.sin(a), np.repeat(r[:, 2:3], n, 1)], -1).reshape(-1, 3)
    from jlib import grid_faces
    B.add(V, grid_faces(len(r), n, True)[:, ::-1])
    k = B.n
    B.add(np.array([r[0, :3], r[-1, :3]]), np.array([[0, 0, 0]])[:0].reshape(0, 3))
    j = np.arange(n)
    b0 = k - n * len(r)
    B.f3.append(np.stack([np.full(n, k), b0 + (j + 1) % n, b0 + j], 1)[:, ::-1]); B.m3.append(np.zeros(n, int))
    b1 = k - n
    B.f3.append(np.stack([np.full(n, k + 1), b1 + j, b1 + (j + 1) % n], 1)[:, ::-1]); B.m3.append(np.zeros(n, int))


def fuse(name, B, mat, voxel=.014, smooth=6, folds=0., seed=0):
    v, f, _ = B.arrays()
    me = bpy.data.meshes.new(name)
    me.from_pydata(v.tolist(), [], [t for q in f for t in q.tolist()])
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new('r', 'REMESH'); m.mode, m.voxel_size, m.use_smooth_shade = 'VOXEL', voxel, True
    s = o.modifiers.new('s', 'SMOOTH'); s.iterations, s.factor = smooth, .5
    out = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    if folds and len(out.vertices):
        p = np.empty(len(out.vertices) * 3, np.float32); out.vertices.foreach_get('co', p); p = p.reshape(-1, 3)
        n = np.empty(len(p) * 3, np.float32); out.vertices.foreach_get('normal', n); n = n.reshape(-1, 3)
        h = fbm(np.arctan2(p[:, 1], p[:, 0]) * 2.6 + seed, p[:, 2] * 2.2, seed, 4)
        p += n * (h * folds)[:, None]
        out.vertices.foreach_set('co', p.ravel()); out.update()
    out.materials.clear(); out.materials.append(mat)
    return out


def limb(B, pts, r):
    B.tube(np.array(pts, float), r, 12, 0, cap=True)


def person(seed, kind, M):
    """Walks along +y. kind: haredi | man | woman | youth. M(name, colour, rough) returns a material. Returns [mesh]."""
    g = np.random.default_rng(seed)
    s = g.uniform(.24, .36) * (1 if g.random() < .5 else -1)     # half a step
    lean = .03
    H = {'haredi': 1.0, 'man': 1.0, 'woman': .94, 'youth': .97}[kind]
    out = []
    # legs
    L, S = Build(), Build()
    for k, d in ((-1, s), (1, -s)):
        x = k * .095
        knee = (x, d * .55 + .05, .50)
        ank = (x, d * 1.05 - (.10 if d < 0 else 0), .10 + (.06 if d < 0 else 0))
        limb(L, [(x * .9, 0, .95), (x, d * .28 + .02, .72), knee, (x, (knee[1] + ank[1]) / 2 - .01, .30), ank], [.095, .088, .066, .060, .050])
        limb(S, [(x, ank[1] - .06, ank[2] - .055), (x, ank[1] + .05, ank[2] - .06), (x * 1.08, ank[1] + .17, ank[2] - .07)], [.040, .045, .034])
    dark = (.012, .012, .014)
    trousers = dark if kind == 'haredi' else [(.045, .06, .10), (.10, .085, .06), (.03, .03, .035), (.16, .15, .13)][g.integers(4)]
    out += [fuse('shoes', S, M('shoe', (.03, .022, .018), .5), .012, 3)]
    top = {'haredi': dark, 'woman': [(.10, .025, .035), (.05, .075, .10), (.22, .17, .11), (.03, .06, .05)][g.integers(4)], 'man': [(.30, .29, .27), (.08, .12, .18), (.16, .05, .035), (.10, .11, .07)][g.integers(4)], 'youth': [(.05, .05, .055), (.35, .34, .31), (.22, .11, .035)][g.integers(3)]}[kind]
    T = Build()
    w = .185 if kind != 'woman' else .165
    ellipses(T, [(0, 0, .90, .15, .105), (0, .0, 1.0, w * .90, .115), (0, .01, 1.12, w * .88, .112), (0, .02, 1.28, w * 1.02, .125), (0, .02, 1.41, w, .108), (0, .012, 1.47, .125, .088), (0, .008, 1.515, .072, .070), (0, .008, 1.545, .064, .064)])
    if kind == 'haredi':                                         # long frock coat, open at the front below the waist
        ellipses(T, [(0, -.04, .50, .185, .16), (0, -.03, .62, .185, .150), (0, -.01, .80, .178, .135), (0, 0, 1.0, .170, .120)])
    if kind == 'woman':
        K = Build()
        ellipses(K, [(0, 0, .24, .24, .26), (0, 0, .45, .215, .215), (0, 0, .70, .185, .150), (0, 0, .96, .150, .110)])
        out.append(fuse('skirt', K, M(f'skirt{seed}', [(.03, .035, .06), (.09, .07, .05), (.05, .02, .03)][g.integers(3)], .9), .015, 4, .012, seed))
    else:
        out.append(fuse('trousers', L, M(f'tr{trousers}', trousers, .85), .014, 5, .006, seed))
    hand = Build()
    for k, d in ((-1, -s), (1, s)):
        sh = (k * w * .98, .015, 1.40)
        el = (k * (w + .055), .02 + d * .30 - .03, 1.13)
        wr = (k * (w + .035), .06 + d * .62 + .06, .93 + abs(d) * .22)
        limb(T, [sh, ((sh[0] + el[0]) / 2, (sh[1] + el[1]) / 2, 1.27), el, wr], [.062, .054, .045, .037])
        limb(hand, [wr, (wr[0], wr[1] + .05, wr[2] - .06), (wr[0], wr[1] + .07, wr[2] - .11)], [.026, .030, .018])
    out.append(fuse('top', T, M(f'top{top}', top, .9), .013, 5, .008, seed))
    skin = [(.42, .24, .16), (.33, .18, .11), (.50, .31, .22)][g.integers(3)]
    ellipses(hand, [(0, .01, 1.46, .05, .052), (0, .02, 1.54, .052, .058), (0, .035, 1.575, .070, .088), (0, .030, 1.64, .082, .102), (0, .022, 1.72, .080, .100), (0, .02, 1.775, .045, .058), (0, .02, 1.79, .01, .012)])
    limb(hand, [(0, .125, 1.665), (0, .142, 1.635)], [.010, .015])
    out.append(fuse('skin', hand, M(f'skin{skin}', skin, .5), .010, 2))
    Hh = Build()
    if kind == 'haredi':                                         # black hat, beard
        Hh.lathe([(.001, 1.735), (.150, 1.733), (.155, 1.742), (.098, 1.752), (.094, 1.84), (.080, 1.862), (.001, 1.855)], 24, 0, (0, .02))
        ellipses(Hh, [(0, .075, 1.44, .02, .02), (0, .085, 1.50, .055, .045), (0, .075, 1.57, .066, .058), (0, .06, 1.61, .070, .055)])
        ellipses(Hh, [(0, -.045, 1.575, .062, .045), (0, -.030, 1.64, .086, .072), (0, -.020, 1.70, .088, .080), (0, -.01, 1.745, .080, .080)])
        out.append(fuse('hat', Hh, M('felt', (.013, .012, .012), .75), .009, 1))
        W = Build(); ellipses(W, [(0, .118, 1.20, .012, .03), (0, .122, 1.32, .040, .03), (0, .085, 1.44, .052, .03)])
        out.append(fuse('shirt', W, M('shirt', (.62, .61, .58), .85), .008, 1))
    elif kind == 'woman':                                        # wrapped headscarf
        ellipses(Hh, [(0, -.02, 1.56, .066, .060), (0, .005, 1.64, .083, .090), (0, .0, 1.72, .086, .100), (0, -.01, 1.79, .070, .085), (0, -.02, 1.83, .03, .04)])
        c = [(.30, .08, .10), (.10, .15, .26), (.45, .40, .32)][g.integers(3)]
        out.append(fuse('scarf', Hh, M(f'scarf{c}', c, .9), .010, 2, .006, seed))
        limb(Hh2 := Build(), [(w * .8, -.02, 1.36), (.21, .02, 1.10), (.23, .02, .98)], [.014, .012, .012])
        Hh2.box((.17, -.11, .74), (.29, .15, .98))
        out.append(fuse('bag', Hh2, M('bag', (.13, .065, .03), .55), .012, 2))
    else:
        ellipses(Hh, [(0, -.02, 1.60, .066, .062), (0, .005, 1.68, .083, .098), (0, .015, 1.74, .080, .100), (0, .012, 1.79, .060, .075), (0, .01, 1.812, .02, .03)])
        c = [(.02, .014, .010), (.07, .04, .02), (.18, .16, .14)][g.integers(3)]
        out.append(fuse('hair', Hh, M(f'hair{c}', c, .7), .010, 1, .006, seed))
        if g.random() < .7:
            P = Build(); ellipses(P, [(0, -.17, 1.02, .13, .07), (0, -.19, 1.15, .15, .09), (0, -.18, 1.32, .14, .08), (0, -.15, 1.42, .08, .04)])
            c = [(.03, .035, .04), (.20, .05, .03), (.06, .09, .12)][g.integers(3)]
            out.append(fuse('pack', P, M(f'pack{c}', c, .8), .013, 3, .006, seed))
    return out, H
