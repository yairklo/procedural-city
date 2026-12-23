"""Version B: the game's exported geometry with its own procedural materials (OSL ports), lit by Cycles. Design unchanged.
blender -b --factory-startup --python-exit-code 1 -P version_b.py -- --w 640 --h 360 --spp 32 --out build/B"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

A = args()
sc = reset(int(A.get('w', 640)), int(A.get('h', 360)), int(A.get('spp', 32)), threads=int(A.get('threads', 6)))
sc.cycles.shading_system = True
ex = Export()
O = ex.origin
ORIGIN = (O['x'], O['y'], O['z'])


def principled(m, rough=.8, metal=0.):
    t = m.node_tree
    t.nodes.clear()
    b, o = t.nodes.new('ShaderNodeBsdfPrincipled'), t.nodes.new('ShaderNodeOutputMaterial')
    b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = rough, metal
    t.links.new(b.outputs[0], o.inputs[0])
    return t, b


def attr(t, n, vec=False):
    a = t.nodes.new('ShaderNodeAttribute')
    a.attribute_name = n
    return a.outputs['Vector' if vec else 'Fac']


def osl(t, f, **kw):
    n = t.nodes.new('ShaderNodeScript')
    n.mode, n.filepath = 'EXTERNAL', os.path.join(HERE, f)
    n.update()
    for k, v in kw.items():
        if isinstance(v, bpy.types.NodeSocket):
            t.links.new(v, n.inputs[k])
        else:
            n.inputs[k].default_value = v
    return n


GROUND = {'paving': 0, 'asphalt': 1, 'curb': 2, 'grass': 3, 'marking': 4}
_m = {}


def material(rec, stripe=False):
    key, mt = rec['key'], rec['mat']
    name = key or '%s_%.2f_%.2f_%s' % ('std', mt['roughness'] or 1, mt['metalness'] or 0, mt['vertexColors'])
    name += str([round(c, 3) for c in mt['color']]) if mt['color'] else ''
    if name in _m:
        return _m[name]
    m = _m[name] = bpy.data.materials.new(name)
    m.use_nodes = True
    if key.startswith('jerusalem-stone'):
        t, b = principled(m)
        n = osl(t, 'game_stone.osl', Tint=attr(t, 'tint', True), Facade=attr(t, 'facade', True), FacadeW=attr(t, 'facadeW'), Origin=ORIGIN, FloorH=ex.m['floorHeight'], Atlas=os.path.join(BUILD, 'bazaar.png'))
        for a, c in (('Col', 'Base Color'), ('Rough', 'Roughness'), ('Nrm', 'Normal'), ('Emit', 'Emission Color')):
            t.links.new(n.outputs[a], b.inputs[c])
        b.inputs['Emission Strength'].default_value = 1.
    elif key.startswith('city-surface') or key.startswith('world-ground'):
        t, b = principled(m)
        k = 5 if 'world' in key else GROUND[key.split('-')[-1]]
        col = (.4851, .4233, .3325, 1) if k == 5 else (*mt['color'], 1)       # COLORS.ground = 0xb9ae9c
        n = osl(t, 'game_ground.osl', Kind=k, Base=col, BaseRough=mt['roughness'], Origin=ORIGIN)
        for a, c in (('Col', 'Base Color'), ('Rough', 'Roughness'), ('Nrm', 'Normal')):
            t.links.new(n.outputs[a], b.inputs[c])
    else:
        t, b = principled(m, mt['roughness'] if mt['roughness'] is not None else 1., mt['metalness'] or 0.)
        c = attr(t, 'tint', True)
        if key == 'awning-striped':       # 25 cm stripes of the instance colour and off-white
            f = t.nodes.new('ShaderNodeMath'); f.operation = 'FRACT'
            s = t.nodes.new('ShaderNodeMath'); s.operation = 'DIVIDE'; s.inputs[1].default_value = .5
            g = t.nodes.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .5
            t.links.new(attr(t, 'aw'), s.inputs[0]); t.links.new(s.outputs[0], f.inputs[0]); t.links.new(f.outputs[0], g.inputs[0])
            x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'
            t.links.new(g.outputs[0], x.inputs[0]); t.links.new(c, x.inputs[6]); x.inputs[7].default_value = (.9, .88, .82, 1)
            c = x.outputs[2]
        t.links.new(c, b.inputs['Base Color'])
        if 'aGlow' in rec['attrs']:
            b.inputs['Emission Color'].default_value = (1, .78, .45, 1)
            q = t.nodes.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; q.inputs[1].default_value = .15
            t.links.new(attr(t, 'glow'), q.inputs[0]); t.links.new(q.outputs[0], b.inputs['Emission Strength'])
            t.links.new(attr(t, 'rough'), b.inputs['Roughness']); t.links.new(attr(t, 'metal'), b.inputs['Metallic'])
    return m


# The game separates its ground layers with polygonOffset; a path tracer needs real gaps.
LIFT = {'grass': .0, 'paving': .012, 'curb': .018, 'asphalt': .024, 'marking': .03}
for rec in ex.m['list']:
    P = ex.arr(rec['position'], 3)
    At = {k: ex.arr(a, a['size']) for k, a in rec['attrs'].items()}
    n = len(P)
    if rec['instances']:                                  # bake every copy: counts are small
        M = ex.arr(rec['matrices'], 16).reshape(-1, 4, 4)  # column major, so rows are the columns
        C = ex.arr(rec['colors'], 3)
        idx = ex.arr(rec['index']).reshape(-1, 3)
        k = len(M)
        V = (np.einsum('ni,mij->mnj', P, M[:, :3, :3]) + M[:, None, 3, :3]).reshape(-1, 3)
        F = (idx[None] + n * np.arange(k)[:, None, None]).reshape(-1, 3)
        flip = np.repeat(np.linalg.det(M[:, :3, :3]) < 0, len(idx))
        F[flip] = F[flip][:, ::-1]
        base = At['color'] if 'color' in At and rec['mat']['vertexColors'] else np.ones((n, 3), np.float32)
        col = (C[:, None] * base[None] * np.array(rec['mat']['color'])[None, None]).reshape(-1, 3)
        extra = {}
        if 'aGlow' in At:
            extra['glow'] = np.tile(At['aGlow'].ravel(), k)
            extra['rough'], extra['metal'] = np.tile(At['aSurf'][:, 0], k), np.tile(At['aSurf'][:, 1], k)
        if 'aAw' in At:
            extra['aw'] = (At['aAw'][None, :, 0] * np.linalg.norm(M[:, 0, :3], axis=1)[:, None]).ravel()
    else:
        V, F = P, np.arange(n).reshape(-1, 3)
        col = At['color'] if 'color' in At else np.tile(np.array(rec['mat']['color'] or (1, 1, 1), np.float32), (n, 1))
        extra = {}
    V = to_frame(V)
    for k, z in LIFT.items():
        if rec['key'].endswith(k):
            V[:, 2] += z
    if 'Terrain' in rec['label']:
        V[:, 2] -= .02
    me = bpy.data.meshes.new(rec['label'])
    me.from_pydata([], [], [])
    me.vertices.add(len(V)); me.loops.add(F.size); me.polygons.add(len(F))
    me.vertices.foreach_set('co', V.astype(np.float32).ravel())
    me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel())
    me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype=np.int32))
    if 'aFacade' in At:
        extra.update(facade=At['aFacade'][:, :3], facadeW=At['aFacade'][:, 3] - O['y'] + O['y'])
    extra['tint'] = col
    for k, a in extra.items():
        a = np.ascontiguousarray(a, np.float32)
        me.attributes.new(k, 'FLOAT' if a.ndim == 1 else 'FLOAT_VECTOR', 'POINT').data.foreach_set('value' if a.ndim == 1 else 'vector', a.ravel())
    me.materials.append(material(rec))
    me.update(calc_edges=True)
    if 'Terrain' in rec['label']:
        me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    o = bpy.data.objects.new(rec['label'], me)
    # Paving and roads are open sheets 4-6 cm above the terrain; a path tracer would show a black gap under their edges.
    o.visible_shadow = not rec['key'].endswith(('paving', 'asphalt', 'grass', 'marking'))
    sc.collection.objects.link(o)

camera(ex)
daylight()
passes(sc)
print('TRIS', tri_count())
render(sc, os.path.abspath(A.get('out', os.path.join(BUILD, 'B'))))
