"""Bakes a tileable set for the real-time stone from the same shader as version C (jstone.osl).
Tile: 2.90 x 2.88 m = 5 stones x 8 courses of 0.36 m. blender -b --factory-startup --python-exit-code 1 -P bake_stone.py -- [--size 1024]
then: python pack_stone.py"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
A = args()
N = int(A.get('size', 1024))
W, H = 2.90, 2.88
sc = reset(N, N, 24, bounces=0)
sc.cycles.use_denoising = sc.cycles.use_adaptive_sampling = False
sc.cycles.shading_system = True
me = bpy.data.meshes.new('p')
me.from_pydata([(-1, -1, 0), (W + 1, -1, 0), (W + 1, H + 1, 0), (-1, H + 1, 0)], [], [(0, 1, 2, 3)])   # larger than the tile, so the pixel filter wraps
m = bpy.data.materials.new('b'); m.use_nodes = True
t = m.node_tree; t.nodes.clear()
s = t.nodes.new('ShaderNodeScript'); s.mode, s.filepath = 'EXTERNAL', os.path.join(HERE, 'jstone.osl'); s.update()
g = t.nodes.new('ShaderNodeNewGeometry'); add = t.nodes.new('ShaderNodeVectorMath'); add.inputs[1].default_value = (2 * W, 2 * H, 0)
t.links.new(g.outputs['Position'], add.inputs[0]); t.links.new(add.outputs[0], s.inputs['UV'])
for k, v in dict(Style=int(A.get('style', 1)), Period=(W, H, 0), Course=.36, Len=.58, Joint=.005, Vary=.8, Wear=1.2).items():
    s.inputs[k].default_value = v
e = t.nodes.new('ShaderNodeEmission'); o = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(e.outputs[0], o.inputs[0])
me.materials.append(m)
sc.collection.objects.link(bpy.data.objects.new('p', me))
c = bpy.data.cameras.new('c'); c.type, c.ortho_scale, c.sensor_fit = 'ORTHO', W, 'HORIZONTAL'
co = bpy.data.objects.new('c', c); co.location = (W / 2, H / 2, 5); sc.collection.objects.link(co); sc.camera = co
sc.render.pixel_aspect_x, sc.render.pixel_aspect_y = 1., 1.
# N x N pixels cover W x H: pixels are not quite square, so stretch v slightly in object space instead of using pixel aspect
bpy.data.objects['p'].scale = (1, W / H, 1); co.location.y = W / 2
sp = t.nodes.new('ShaderNodeVectorMath'); sp.operation = 'MULTIPLY'; sp.inputs[1].default_value = (1, H / W, 1)
t.links.new(g.outputs['Position'], sp.inputs[0]); t.links.new(sp.outputs[0], add.inputs[0])
w = bpy.data.worlds.new('w'); sc.world = w
out = {}
c.angle_y  # noqa (perspective helper is unused here)
import common
common.ray_length = lambda sc, z: z
passes(sc)
for k in ('Col', 'Height', 'Rough'):
    for l in list(e.inputs[0].links):
        t.links.remove(l)
    t.links.new(s.outputs[k], e.inputs[0])
    if k == 'Height':                                    # keep small signed heights well inside half-float precision
        a = t.nodes.new('ShaderNodeMath'); a.operation = 'MULTIPLY_ADD'; a.inputs[1].default_value, a.inputs[2].default_value = 10., .5
        t.links.new(s.outputs[k], a.inputs[0]); t.links.new(a.outputs[0], e.inputs[0])
    render(sc, os.path.join(BUILD, 'bake'))
    out[k] = np.load(os.path.join(BUILD, 'bake.npz'))['col']
np.savez(os.path.join(BUILD, 'bake_stone.npz'), col=out['Col'], height=(out['Height'][..., 0] - .5) / 10, rough=out['Rough'][..., 0])
