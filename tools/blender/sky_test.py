"""Measures the sun and sky irradiance of the physical sky at strength 1, on a surface facing the sun and on flat ground."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
for dust in (1.0, 1.6, 2.5):
    for disc in (True, False):
        sc = reset(8, 8, 256); sc.cycles.use_denoising = False; sc.cycles.use_adaptive_sampling = False
        me = bpy.data.meshes.new('p'); me.from_pydata([(-500, -500, 0), (500, -500, 0), (500, 500, 0), (-500, 500, 0)], [], [(0, 1, 2, 3)])
        m = bpy.data.materials.new('w'); m.use_nodes = True; m.node_tree.nodes.clear()
        d = m.node_tree.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (1, 1, 1, 1)
        o = m.node_tree.nodes.new('ShaderNodeOutputMaterial'); m.node_tree.links.new(d.outputs[0], o.inputs[0]); me.materials.append(m)
        ob = bpy.data.objects.new('p', me); sc.collection.objects.link(ob)
        c = camera(None); c.location = (0, 0, 2); c.rotation_euler = (0, 0, 0)
        sky(1., dust=dust, disc=disc); passes(sc)
        render(sc, os.path.join(BUILD, 'skytest'))
        a = np.load(os.path.join(BUILD, 'skytest.npz'))['col'].mean((0, 1)) * math.pi
        print('SKY dust', dust, 'disc', disc, 'horizontal irradiance', a, flush=True)
