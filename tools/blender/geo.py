"""Collects facade geometry in local coordinates (u along the wall, v up, w out of the wall) into one mesh per material."""
import bpy, math
import numpy as np
from jlib import unit

BOXF = np.array([[0, 4, 7, 3], [1, 2, 6, 5], [0, 1, 5, 4], [3, 7, 6, 2], [0, 3, 2, 1], [4, 5, 6, 7]])   # -u +u -v +v -w +w
Q8 = np.array([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], float)


class Geo:
    """Every face is a separate quad (flat shading, own UV and attributes): v (n,4,3)."""
    def __init__(s):
        s.d = {}
        s.o, s.B = np.zeros(3), np.eye(3)
        s.loc = None
        s.uvo = np.zeros(2)
        s.wseed = 0.
        s.dripf = None

    def frame(s, o, U, N, uvo=(0, 0), wseed=0.):
        s.o, s.B = np.asarray(o, float), np.stack([U, (0, 0, 1), N])
        s.uvo, s.wseed, s.loc, s.dripf = np.asarray(uvo, float), wseed, None, None

    def quads(s, mat, q, tint=(1, 1, 1), c=None, uv=None, drip=0., foot=0., smooth=False):
        q = np.asarray(q, float).reshape(-1, 4, 3)
        n = len(q)
        if uv is None:
            e = np.abs(np.cross(q[:, 2] - q[:, 0], q[:, 3] - q[:, 1]))
            k = e.argmax(1)
            uv = np.where((k == 0)[:, None, None], q[..., [2, 1]], np.where((k == 1)[:, None, None], q[..., [0, 2]], q[..., [0, 1]])) + s.uvo
        if s.loc is not None:
            q = q @ s.loc[0].T + s.loc[1]
        p = q @ s.B + s.o
        f = lambda a, k=0: np.broadcast_to(np.asarray(a, float), (n, 4) + ((k,) if k else ())).copy()
        c = s.wseed if c is None else c
        t = np.asarray(tint, float)
        t = t[:, None, :] if t.ndim == 2 else t
        c = np.asarray(c, float)
        c = c[:, None] if c.ndim == 1 else c
        s.d.setdefault((mat, smooth), []).append((p, uv, f(t, 3), f(c), f(drip), f(foot)))

    def boxes(s, mat, lo, hi, tint=(1, 1, 1), c=None, faces=None, **k):
        """Many boxes at once. tint: one colour or (n,3); c: one value or (n,)."""
        lo, hi = np.atleast_2d(np.asarray(lo, float)), np.atleast_2d(np.asarray(hi, float))
        lo, hi = np.broadcast_arrays(lo, hi)
        v = lo[:, None] + (hi - lo)[:, None] * Q8
        F = BOXF if faces is None else BOXF[list(faces)]
        t = np.asarray(tint, float)
        s.quads(mat, v[:, F].reshape(-1, 4, 3), np.repeat(t, len(F), 0) if t.ndim == 2 else t,
                None if c is None else (np.repeat(c, len(F)) if np.ndim(c) else c), **k)

    box = boxes

    def prism(s, mat, poly, w0, w1, axis='w', **k):
        """Extrude a convex polygon between w0 and w1 along an axis. Points are (u,v) for w, (w,v) for u, (u,w) for v."""
        P = np.asarray(poly, float)
        n = len(P)
        order = {'w': (0, 1, 2), 'u': (2, 1, 0), 'v': (0, 2, 1)}[axis]
        area = .5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])
        if area < 0:
            P = P[::-1]

        def put(a, h):
            r = np.empty((len(a), 3))
            r[:, order[0]], r[:, order[1]], r[:, order[2]] = a[:, 0], a[:, 1], h
            return r
        a, b = put(P, w0), put(P, w1)
        j = np.roll(np.arange(n), -1)
        q = [np.stack([a, a[j], b[j], b], 1)]
        c = P.mean(0)
        for h, rev in ((w0, True), (w1, False)):
            r, m = put(P, h), put(c[None], h)[0]
            t = np.stack([np.broadcast_to(m, r.shape), r, r[j], np.broadcast_to(m, r.shape)], 1)
            q.append(t[:, ::-1] if rev else t)
        q = np.concatenate(q)
        s.quads(mat, q if axis == 'w' else q[:, ::-1], **k)

    def tube(s, mat, P, r, sides=8, **k):
        P = np.asarray(P, float)
        r = np.broadcast_to(np.asarray(r, float), len(P))
        t = unit(np.gradient(P, axis=0))
        ref = np.where(np.abs(t[:, 1:2]) > .9, [[1., 0, 0]], [[0, 1., 0]])
        x = unit(np.cross(ref, t))
        y = np.cross(t, x)
        a = np.arange(sides + 1) / sides * 2 * np.pi
        V = P[:, None] + r[:, None, None] * (x[:, None] * np.cos(a)[None, :, None] + y[:, None] * np.sin(a)[None, :, None])
        s.quads(mat, np.stack([V[:-1, :-1], V[:-1, 1:], V[1:, 1:], V[1:, :-1]], 2).reshape(-1, 4, 3), smooth=True, **k)

    def lathe(s, mat, prof, at=(0, 0), sides=16, **k):
        """Surface of revolution round the vertical (v) axis at (u, w) = at; prof is a list of (radius, v)."""
        p = np.asarray(prof, float)
        a = np.arange(sides + 1) / sides * 2 * np.pi
        V = np.stack([at[0] + p[:, None, 0] * np.cos(a), np.repeat(p[:, 1:2], sides + 1, 1), at[1] + p[:, None, 0] * np.sin(a)], -1)
        s.quads(mat, np.stack([V[:-1, :-1], V[1:, :-1], V[1:, 1:], V[:-1, 1:]], 2).reshape(-1, 4, 3), smooth=True, **k)

    def sheet(s, mat, V, smooth=True, **k):
        """(n, m, 3) grid of points."""
        V = np.asarray(V, float)
        s.quads(mat, np.stack([V[:-1, :-1], V[:-1, 1:], V[1:, 1:], V[1:, :-1]], 2).reshape(-1, 4, 3), smooth=smooth, **k)

    def wall(s, mat, u0, u1, v0, v1, w=0., cell=.5, foot=None, tint=(1, 1, 1), top=None):
        """Subdivided wall piece; drip and foot come from functions of (u, v). top: (us, vs) of a curved lower edge, for arches."""
        if u1 - u0 < 1e-4 or v1 - v0 < 1e-4:
            return
        nu, nv = max(1, math.ceil((u1 - u0) / cell)), max(1, math.ceil((v1 - v0) / cell))
        if top is not None:
            nu = max(nu, 14)
        U, V = np.linspace(u0, u1, nu + 1), np.linspace(0, 1, nv + 1)
        uu, vv = np.meshgrid(U, V)
        lo = np.full(nu + 1, v0) if top is None else np.interp(U, *top)
        vv = lo + (v1 - lo) * vv
        g = np.stack([uu, vv, np.full_like(uu, w)], -1)
        q = np.stack([g[:-1, :-1], g[:-1, 1:], g[1:, 1:], g[1:, :-1]], 2).reshape(-1, 4, 3)
        s.quads(mat, q, tint=tint, drip=s.dripf(q[..., 0], q[..., 1]) if s.dripf else 0., foot=foot(q[..., 0], q[..., 1]) if foot else 0.)

    def build(s, mats, link):
        import bmesh
        obs = []
        for (mat, smooth), parts in s.d.items():
            p, uv, t, c, d, f = (np.concatenate(a) for a in zip(*parts))
            n = len(p)
            me = bpy.data.meshes.new(mat)
            me.vertices.add(4 * n)
            me.loops.add(4 * n)
            me.polygons.add(n)
            me.vertices.foreach_set('co', p.astype(np.float32).ravel())
            me.loops.foreach_set('vertex_index', np.arange(4 * n, dtype=np.int32))
            me.polygons.foreach_set('loop_start', np.arange(0, 4 * n, 4, dtype=np.int32))
            if smooth:
                me.polygons.foreach_set('use_smooth', np.ones(n, bool))
            for k, a in (('uvw', np.concatenate([uv, np.zeros((n, 4, 1))], -1)), ('tint', t), ('c', c), ('drip', d), ('foot', f)):
                a = np.ascontiguousarray(a, np.float32)
                me.attributes.new(k, 'FLOAT_VECTOR' if a.ndim == 3 else 'FLOAT', 'POINT').data.foreach_set('vector' if a.ndim == 3 else 'value', a.ravel())
            me.materials.append(mats[mat])
            me.update(calc_edges=True)
            if smooth:                              # weld so that smooth normals work
                b = bmesh.new()
                b.from_mesh(me)
                bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5)
                b.to_mesh(me)
                b.free()
            me.validate()
            o = bpy.data.objects.new(mat, me)
            link(o)
            obs.append(o)
        return obs
