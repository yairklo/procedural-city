"""Shared by versions B and C: reads the export of export_scene.mjs, sets up Cycles, the sky and the camera of shot 01.

Working frame (metres): X = right of the camera, Y = along the street (heading 124 deg), Z = up, origin on the
terrain below the camera. The game's own frame is x = east, y = up, z = south; to_frame() converts.
Mesh and node helpers come from Logan View (src/lib.py, MIT, (c) 2026 Yuval Avidani), see jlib.py."""
import bpy, json, math, os, sys, time
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(HERE, 'build')
HEADING = math.radians(124)
SUN_EL, SUN_AZ = math.radians(32), math.radians(250)          # src/render/lighting.js
SUN_REL = SUN_AZ - HEADING                                    # clockwise from the view direction
SUN_IRRADIANCE = 3.8                                          # the game's directional light: same number, so same exposure
RIGHT = np.array([math.cos(HEADING), 0, math.sin(HEADING)])
FWD = np.array([math.sin(HEADING), 0, -math.cos(HEADING)])


def to_frame(p):
    p = np.asarray(p, np.float64)
    return np.stack([p @ RIGHT, p @ FWD, p[..., 1]], -1)


class Export:
    def __init__(s):
        s.m = json.load(open(os.path.join(BUILD, 'scene.json')))
        s.raw = np.memmap(os.path.join(BUILD, 'scene.bin'), np.uint8, 'r')
        s.origin = s.m['origin']

    def arr(s, r, k=1):
        t = {'Float32Array': np.float32, 'Uint32Array': np.uint32}[r['type']]
        a = np.array(s.raw[r['at']:r['at'] + r['n'] * 4]).view(t)
        return a.reshape(-1, k) if k > 1 else a


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    return {a[i][2:]: a[i + 1] for i in range(0, len(a), 2)}


def reset(w, h, spp, threads=6, bounces=8, noise=.02):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if 'cycles' not in bpy.context.preferences.addons:
        bpy.ops.preferences.addon_enable(module='cycles')
    sc = bpy.context.scene
    r, c = sc.render, sc.cycles
    r.engine, c.device = 'CYCLES', 'CPU'
    r.threads_mode, r.threads = 'FIXED', threads
    c.samples, c.use_adaptive_sampling, c.adaptive_threshold, c.adaptive_min_samples = spp, True, noise, min(16, spp)
    c.use_denoising, c.denoiser, c.denoising_input_passes, c.denoising_prefilter = True, 'OPENIMAGEDENOISE', 'RGB_ALBEDO_NORMAL', 'ACCURATE'
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = bounces, min(6, bounces), 4, 6, 24
    c.caustics_reflective = c.caustics_refractive = False
    c.sample_clamp_indirect, c.blur_glossy = 8, .5
    r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100
    sc.view_settings.view_transform = 'Raw'
    r.image_settings.file_format, r.image_settings.color_depth, r.image_settings.color_mode = 'OPEN_EXR', '16', 'RGB'
    r.use_persistent_data = False
    return sc


def camera(ex, h=1.7, pitch=4., fov=62.):
    c = bpy.data.cameras.new('shot01')
    c.sensor_fit, c.angle = 'VERTICAL', math.radians(fov)
    c.sensor_fit = 'VERTICAL'
    c.lens_unit = 'FOV'
    c.angle_y = math.radians(fov)
    c.clip_start, c.clip_end = .05, 20000
    o = bpy.data.objects.new('shot01', c)
    bpy.context.scene.collection.objects.link(o)
    o.location = (0, 0, h)
    o.rotation_euler = (math.radians(90 + pitch), 0, 0)
    bpy.context.scene.camera = o
    return o


def sun_dir(el=SUN_EL, rel=SUN_REL):
    return np.array([math.sin(rel) * math.cos(el), math.cos(rel) * math.cos(el), math.sin(el)])


# Measured by sky_test.py at strength 1 (dust 2.5): sun 118 on a surface facing it, sky 8.7 on flat ground, so diffuse / direct
# is 0.14 on the ground. Clear-sky measurements give about 0.2-0.25 at this elevation: NISHITA has single scattering only and
# is too dark. SKY_GAIN corrects that; the disc is lowered by the same factor so the sun itself stays at SUN_IRRADIANCE.
SKY_GAIN = 1.7


def daylight(el=SUN_EL, rel=SUN_REL, dust=2.5):
    return sky(SUN_IRRADIANCE / 118. * SKY_GAIN, dust=dust, el=el, rel=rel, disc_k=1 / SKY_GAIN)



def sky(strength, dust=1.6, air=1., altitude=780., el=SUN_EL, rel=SUN_REL, disc=True, disc_k=1.):
    w = bpy.data.worlds.new('sky')
    bpy.context.scene.world = w
    w.use_nodes = True
    t = w.node_tree
    t.nodes.clear()
    s = t.nodes.new('ShaderNodeTexSky')
    s.sky_type, s.sun_disc, s.sun_intensity, s.sun_size = 'NISHITA', disc, disc_k, math.radians(.545)
    s.sun_elevation, s.sun_rotation = el, rel            # rotation is clockwise from +Y
    s.altitude, s.air_density, s.dust_density, s.ozone_density = altitude, air, dust, 1.
    b = t.nodes.new('ShaderNodeBackground')
    b.inputs[1].default_value = strength
    o = t.nodes.new('ShaderNodeOutputWorld')
    t.links.new(s.outputs[0], b.inputs[0])
    t.links.new(b.outputs[0], o.inputs[0])
    w.cycles.sampling_method, w.cycles.sample_map_resolution = 'MANUAL', 1024
    return w, s, b


def passes(sc, *names):
    vl = sc.view_layers[0]
    vl.use_pass_z = True


def ray_length(sc, z):
    """Depth along the view axis -> distance from the eye."""
    h, w = z.shape
    f = math.tan(sc.camera.data.angle_y / 2)
    y, x = np.mgrid[0:h, 0:w]
    return z * np.sqrt(1 + ((x + .5 - w / 2) / (h / 2) * f) ** 2 + ((y + .5 - h / 2) / (h / 2) * f) ** 2)


def render(sc, path):
    """Multilayer EXR is awkward to read outside Blender, so colour and distance are saved as .npy through a viewer-less compositor."""
    sc.use_nodes = True
    t = sc.node_tree
    t.nodes.clear()
    rl = t.nodes.new('CompositorNodeRLayers')
    fo = t.nodes.new('CompositorNodeOutputFile')
    d = os.path.dirname(path)
    fo.base_path = d
    fo.format.file_format, fo.format.color_depth, fo.format.color_mode = 'OPEN_EXR', '32', 'RGB'
    base = os.path.basename(path)
    fo.file_slots.clear()
    for k, s in (('col', 'Image'), ('z', 'Depth')):
        fo.file_slots.new(f'{base}_{k}_')
        t.links.new(rl.outputs[s], fo.inputs[-1])
    c = t.nodes.new('CompositorNodeComposite')
    t.links.new(rl.outputs['Image'], c.inputs[0])
    sc.frame_set(1)
    t0 = time.time()
    bpy.ops.render.render(write_still=False)
    dt = time.time() - t0
    out = {}
    for k in ('col', 'z'):
        f = os.path.join(d, f'{base}_{k}_0001.exr')
        im = bpy.data.images.load(f)
        im.colorspace_settings.name = 'Non-Color'
        a = np.empty(im.size[0] * im.size[1] * im.channels, np.float32)
        im.pixels.foreach_get(a)
        out[k] = a.reshape(im.size[1], im.size[0], im.channels)[::-1, :, :3]
        os.remove(f)
    np.savez(path + '.npz', col=out['col'].astype(np.float32), dist=np.minimum(ray_length(sc, out['z'][..., 0]), 4000).astype(np.float32))
    print(f'RENDER {base} {sc.render.resolution_x}x{sc.render.resolution_y} spp<={sc.cycles.samples} {dt:.1f}s', flush=True)
    return dt


def tri_count():
    """Triangles as rendered (instances counted once per copy) and unique."""
    dg = bpy.context.evaluated_depsgraph_get()
    tot, seen = 0, {}
    for i in dg.object_instances:
        o = i.object
        if o.type != 'MESH':
            continue
        me = o.data
        n = seen.get(me.name)
        if n is None:
            k = np.empty(len(me.polygons), np.int32)
            me.polygons.foreach_get('loop_total', k)
            n = seen[me.name] = int((k - 2).sum())
        tot += n
    return tot, sum(seen.values())
