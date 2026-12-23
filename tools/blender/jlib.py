"""Mesh, instancing and shader-node helpers copied from Logan View (src/lib.py, leaf_mat from src/plants.py).

MIT License

Copyright (c) 2026 Yuval Avidani

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
"""
import bpy, math, numpy as np
from mathutils import Matrix, Vector


# ---------------------------------------------------------------- maths
def ss(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def unit(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def _hash(ix, iy, seed):
    n = (ix.astype(np.int64) * 374761393 + iy.astype(np.int64) * 668265263 + seed * 1274126177) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFF) / float(0xFFFFFF)


def vnoise(x, y, seed=0):
    """Value noise, -1..1, any arrays of world coordinates."""
    x, y = np.asarray(x, float), np.asarray(y, float)
    ix, iy = np.floor(x), np.floor(y)
    fx, fy = x - ix, y - iy
    u, v = fx * fx * fx * (fx * (fx * 6 - 15) + 10), fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    a, b = _hash(ix, iy, seed), _hash(ix + 1, iy, seed)
    c, d = _hash(ix, iy + 1, seed), _hash(ix + 1, iy + 1, seed)
    return ((a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v) * 2 - 1


def fbm(x, y, seed=0, octaves=5, ridged=False):
    s, amp, norm = 0., 1., 0.
    for o in range(octaves):
        n = vnoise(x * 2 ** o + 17.3 * o, y * 2 ** o - 9.1 * o, seed + o)
        s = s + amp * ((1 - 2 * np.abs(n)) if ridged else n)
        norm += amp
        amp *= .5
    return s / norm


# ---------------------------------------------------------------- meshes
def mesh(name, v, faces, mats=(), attrs=None, uv=None, mat_index=None, smooth=False):
    """faces: (n,k) array or a list of such arrays (mixed polygon sizes)."""
    faces = [np.asarray(f, np.int32) for f in (faces if isinstance(faces, list) and np.ndim(faces[0]) == 2 else [faces]) if len(f)]
    me = bpy.data.meshes.new(name)
    v = np.asarray(v, np.float32)
    me.vertices.add(len(v))
    me.vertices.foreach_set('co', v.ravel())
    loops = np.concatenate([f.ravel() for f in faces])
    sizes = np.concatenate([np.full(len(f), f.shape[1], np.int32) for f in faces])
    me.loops.add(len(loops))
    me.loops.foreach_set('vertex_index', loops)
    me.polygons.add(len(sizes))
    me.polygons.foreach_set('loop_start', np.concatenate([[0], np.cumsum(sizes)[:-1]]).astype(np.int32))
    me.polygons.foreach_set('use_smooth', np.full(len(sizes), smooth, bool))
    if mat_index is not None:
        me.polygons.foreach_set('material_index', np.asarray(mat_index, np.int32))
    if uv is not None:
        me.uv_layers.new(name='UVMap').uv.foreach_set('vector', np.asarray(uv, np.float32)[loops].ravel())
    for k, a in (attrs or {}).items():
        a = np.asarray(a, np.float32)
        at = me.attributes.new(k, 'FLOAT' if a.ndim == 1 else 'FLOAT_VECTOR', 'POINT')
        at.data.foreach_set('value' if a.ndim == 1 else 'vector', a.ravel())
    for m in mats:
        me.materials.append(m)
    me.update()
    return me


def obj(me, name=None, M=None, blur=False):
    o = bpy.data.objects.new(name or me.name, me)
    bpy.context.scene.collection.objects.link(o)
    if M is not None:
        o.matrix_world = Matrix(M)
    o.cycles.use_motion_blur = blur
    return o


def grid_faces(n, m, wrap=False):
    """Quads of an n x m vertex grid; wrap closes the second axis."""
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m if wrap else m - 1), indexing='ij')
    k = (j + 1) % m
    return np.stack([i * m + j, (i + 1) * m + j, (i + 1) * m + k, i * m + k], -1).reshape(-1, 4)


class Build:
    """Collects boxes, prisms and tubes with a material index into one mesh."""
    BOX = np.array([[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]])

    def __init__(s):
        s.v, s.f4, s.f3, s.m4, s.m3, s.n = [], [], [], [], [], 0

    def add(s, v, f, m=0):
        v, f = np.asarray(v, float), np.asarray(f)
        (s.f4 if f.shape[1] == 4 else s.f3).append(f + s.n)
        (s.m4 if f.shape[1] == 4 else s.m3).append(np.full(len(f), m))
        s.v.append(v)
        s.n += len(v)

    def box(s, lo, hi, m=0):
        s.boxes(np.array([lo], float), np.array([hi], float), m)

    def boxes(s, lo, hi, m=0):
        """Many axis-aligned boxes at once: lo, hi are (n,3)."""
        lo, hi = np.asarray(lo, float), np.asarray(hi, float)
        q = np.array([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], float)
        v = lo[:, None] + (hi - lo)[:, None] * q[None]
        s.add(v.reshape(-1, 3), (s.BOX[None] + 8 * np.arange(len(lo))[:, None, None]).reshape(-1, 4), m)

    def lathe(s, prof, sides=16, m=0, c=(0, 0), square=False, start=0.):
        """prof: list of (radius, z). square=True gives a 4-sided prism whose half-width is the radius."""
        prof = np.asarray(prof, float)
        n = 4 if square else sides
        a = np.arange(n) / n * 2 * np.pi + (np.pi / 4 if square else start)
        r = prof[:, 0] * (2 ** .5 if square else 1)
        v = np.stack([c[0] + r[:, None] * np.cos(a), c[1] + r[:, None] * np.sin(a), np.repeat(prof[:, 1:2], n, 1)], -1)
        s.add(v.reshape(-1, 3), grid_faces(len(prof), n, True)[:, ::-1], m)

    def tube(s, P, r, sides=6, m=0, cap=False):
        P = np.asarray(P, float)
        r = np.broadcast_to(np.asarray(r, float), len(P))
        if cap:
            e0, e1 = unit(P[0] - P[1]), unit(P[-1] - P[-2])
            P = np.concatenate([[P[0] + e0 * r[0] * .6, P[0] + e0 * r[0] * .45], P, [P[-1] + e1 * r[-1] * .45, P[-1] + e1 * r[-1] * .6]])
            r = np.concatenate([[.01, r[0] * .7], r, [r[-1] * .7, .01]])
        t = unit(np.gradient(P, axis=0))
        ref = np.where(np.abs(t[:, 2:3]) > .9, [[1., 0, 0]], [[0, 0, 1.]])
        x = unit(np.cross(ref, t))
        y = np.cross(t, x)
        a = np.arange(sides) / sides * 2 * np.pi
        v = P[:, None] + r[:, None, None] * (x[:, None] * np.cos(a)[None, :, None] + y[:, None] * np.sin(a)[None, :, None])
        s.add(v.reshape(-1, 3), grid_faces(len(P), sides, True)[:, ::-1], m)

    def arrays(s):
        return np.concatenate(s.v), [np.concatenate(q) for q in (s.f4, s.f3) if q], np.concatenate(s.m4 + s.m3)

    def mesh(s, name, mats, smooth=False):
        v, f, m = s.arrays()
        return mesh(name, v, f, mats, mat_index=m, smooth=smooth)


# ---------------------------------------------------------------- instancing
_tree = None


def _scatter_tree():
    global _tree
    if _tree:
        return _tree
    g = bpy.data.node_groups.new('scatter', 'GeometryNodeTree')
    g.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    g.interface.new_socket('Set', in_out='INPUT', socket_type='NodeSocketCollection')
    g.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    n, l = g.nodes, g.links
    gi, go = n.new('NodeGroupInput'), n.new('NodeGroupOutput')
    ci = n.new('GeometryNodeCollectionInfo')
    ci.inputs['Separate Children'].default_value = True
    ci.inputs['Reset Children'].default_value = True
    ip = n.new('GeometryNodeInstanceOnPoints')
    ip.inputs['Pick Instance'].default_value = True
    er = n.new('FunctionNodeEulerToRotation')

    def attr(name, ty):
        a = n.new('GeometryNodeInputNamedAttribute')
        a.data_type = ty
        a.inputs['Name'].default_value = name
        return a.outputs[0]
    l.new(gi.outputs[0], ip.inputs['Points'])
    l.new(gi.outputs[1], ci.inputs['Collection'])
    l.new(ci.outputs[0], ip.inputs['Instance'])
    l.new(attr('idx', 'INT'), ip.inputs['Instance Index'])
    l.new(attr('rot', 'FLOAT_VECTOR'), er.inputs[0])
    l.new(er.outputs[0], ip.inputs['Rotation'])
    l.new(attr('scl', 'FLOAT_VECTOR'), ip.inputs['Scale'])
    l.new(ip.outputs[0], go.inputs[0])
    _tree = g
    return g


def scatter(name, meshes, pos, rotz=None, scale=1., idx=None, euler=None):
    """Instances of meshes[idx] at pos. Costs memory once per mesh, not per copy."""
    pos = np.asarray(pos, np.float32)
    n = len(pos)
    if not n:
        return None
    col = bpy.data.collections.new(name + '_set')
    for i, me in enumerate(meshes):
        col.objects.link(bpy.data.objects.new(f'{name}_{i:03d}', me))
    e = np.zeros((n, 3), np.float32) if euler is None else np.asarray(euler, np.float32)
    if rotz is not None:
        e[:, 2] = rotz
    s = np.broadcast_to(np.asarray(scale, np.float32).reshape(-1, 1) if np.ndim(scale) == 1 else np.asarray(scale, np.float32), (n, 3))
    me = bpy.data.meshes.new(name)
    me.vertices.add(n)
    me.vertices.foreach_set('co', pos.ravel())
    for k, a in (('rot', e), ('scl', s)):
        me.attributes.new(k, 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.ascontiguousarray(a, np.float32).ravel())
    me.attributes.new('idx', 'INT', 'POINT').data.foreach_set('value', np.asarray(np.zeros(n) if idx is None else idx, np.int32))
    o = obj(me, name)
    m = o.modifiers.new('s', 'NODES')
    m.node_group = _scatter_tree()
    m[[i for i in m.node_group.interface.items_tree if i.name == 'Set'][0].identifier] = col
    return o


# ---------------------------------------------------------------- shader nodes
class NT:
    def __init__(s, tree, clear=True):
        s.t = tree
        if clear:
            tree.nodes.clear()

    def put(s, sock, v):
        if isinstance(v, bpy.types.Node):
            v = v.outputs[0]
        if isinstance(v, bpy.types.NodeSocket):
            s.t.links.new(v, sock)
        elif sock.type == 'RGBA' and len(v) == 3:
            sock.default_value = (*v, 1)
        else:
            sock.default_value = v

    def n(s, kind, ins=None, **props):
        d = s.t.nodes.new(kind)
        for k, v in props.items():
            setattr(d, k, v)
        for k, v in (ins or {}).items():
            s.put(d.inputs[k], v)
        return d

    def m(s, op, a, b=0., c=0., clamp=False):
        return s.n('ShaderNodeMath', {0: a, 1: b, 2: c}, operation=op, use_clamp=clamp).outputs[0]

    def vm(s, op, a, b=(0, 0, 0)):
        d = s.n('ShaderNodeVectorMath', {0: a, 1: b}, operation=op)
        return d.outputs['Value' if op in ('DOT_PRODUCT', 'LENGTH', 'DISTANCE') else 'Vector']

    def mix(s, f, a, b, blend='MIX'):
        d = s.t.nodes.new('ShaderNodeMix')
        d.data_type, d.blend_type = 'RGBA', blend
        s.put(d.inputs[0], f)
        s.put(d.inputs[6], a)
        s.put(d.inputs[7], b)
        return d.outputs[2]

    def rng(s, v, a, b, c=0., d=1., smooth=True):
        return s.n('ShaderNodeMapRange', {0: v, 1: a, 2: b, 3: c, 4: d}, interpolation_type='SMOOTHSTEP' if smooth else 'LINEAR').outputs[0]

    def attr(s, k, vec=False):  # noqa
        return s.n('ShaderNodeAttribute', attribute_name=k).outputs['Vector' if vec else 'Fac']

    def noise(s, v, scale, detail=3., rough=.55, dist=0.):
        return s.n('ShaderNodeTexNoise', {'Vector': v, 'Scale': scale, 'Detail': detail, 'Roughness': rough, 'Distortion': dist}).outputs[0]

    def white(s, v):
        return s.n('ShaderNodeTexWhiteNoise', {0: v}, noise_dimensions='3D').outputs[0]

    def xyz(s, v):
        return s.n('ShaderNodeSeparateXYZ', {0: v}).outputs

    def vec(s, x, y, z=0.):
        return s.n('ShaderNodeCombineXYZ', {0: x, 1: y, 2: z}).outputs[0]

    def bump(s, h, dist, strength=1., normal=None):
        i = {'Height': h, 'Distance': dist, 'Strength': strength}
        if normal is not None:
            i['Normal'] = normal
        return s.n('ShaderNodeBump', i).outputs[0]

    def principled(s, color, rough=.8, normal=None, **kw):
        i = {'Base Color': color, 'Roughness': rough}
        if normal is not None:
            i['Normal'] = normal
        i.update({k.replace('_', ' '): v for k, v in kw.items()})
        return s.n('ShaderNodeBsdfPrincipled', i).outputs[0]

    def out(s, shader, **kw):
        return s.n('ShaderNodeOutputMaterial', {0: shader, **kw})

    @property
    def pos(s):
        return s.n('ShaderNodeNewGeometry').outputs['Position']

    @property
    def local(s):
        return s.n('ShaderNodeTexCoord').outputs['Object']

    @property
    def rand(s):
        return s.n('ShaderNodeObjectInfo').outputs['Random']


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m, None
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m, NT(m.node_tree)


def plain(name, color, rough=.7, var=.12, scale=3., bump=0., **kw):
    """A matt surface with a little uneven colour, the workhorse for props."""
    m, t = material(name)
    if t:
        n = t.noise(t.local, scale, 5, .6)
        c = t.mix(n, [q * (1 - var * 2) for q in color], [min(1, q * (1 + var * 2)) for q in color])
        t.out(t.principled(c, rough, t.bump(n, bump) if bump else None, **kw))
    return m



def leaf_mat(name, a, b, trans=.45, rough=.45):
    m, t = material(name)
    if t:
        r = t.rand
        c = t.mix(t.attr('c'), a, b)
        c = t.mix(t.m('MULTIPLY', r, .35), c, [q * .6 for q in a])
        p = t.principled(c, rough, Specular_IOR_Level=.3)
        q = t.n('ShaderNodeBsdfTranslucent', {0: t.mix(.5, c, [min(1, k * 1.9) for k in b])})
        t.out(t.n('ShaderNodeMixShader', {0: trans, 1: p, 2: q}))
    return m
