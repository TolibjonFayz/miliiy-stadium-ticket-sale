# Milliy Stadium: Blender/Cycles bake -> Draco GLB.
#   Color  (COLOR_0): ambient occlusion
#   Light  (COLOR_1): floodlights + plaza lamps + moon, direct AND bounced light, with real shadows
# Usage:
#   blender -b --factory-startup --python blender/bake_ao.py -- build/shell.obj build/lights.json public/models/stadium_shell.glb [samples]
import bpy, sys, time, json
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
obj_path, lights_path, out_path = argv[0], argv[1], argv[2]
samples = int(argv[3]) if len(argv) > 3 else 128
t0 = time.time()

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.obj_import(filepath=obj_path, forward_axis='NEGATIVE_Z', up_axis='Y')

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = samples
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 4
scene.cycles.diffuse_bounces = 3
world = bpy.data.worlds.new('World')
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get('Background')
bg.inputs['Color'].default_value = (0.02, 0.03, 0.06, 1)  # night sky fill
bg.inputs['Strength'].default_value = 0.5
world.light_settings.distance = 9.0  # AO distance (m)

def three_to_blender(p):  # three.js (x, y-up, z) -> Blender (x, -z, z-up)
    return Vector((p[0], -p[2], p[1]))

def diffuse_mat(name, rgb):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = 0.9
    return m

ALBEDO = {
    'bowl': (0.42, 0.43, 0.44), 'pitch_bake': (0.06, 0.16, 0.05), 'plaza': (0.35, 0.33, 0.30),
    'facade': (0.8, 0.8, 0.78), 'roofTop': (0.8, 0.8, 0.78), 'roofUnder': (0.75, 0.76, 0.76),
    'columns': (0.8, 0.8, 0.78), 'closure': (0.25, 0.25, 0.26), 'trusses': (0.5, 0.52, 0.54),
    'roofEdge': (0.08, 0.08, 0.09), 'glass': (0.05, 0.06, 0.07), 'fascia': (0.03, 0.03, 0.03), 'concourse': (0.05, 0.06, 0.07),
}
meshes = [o for o in scene.objects if o.type == 'MESH']
for o in meshes:
    key = o.name.split('.')[0]
    o.data.materials.clear()
    o.data.materials.append(diffuse_mat('m_' + key, ALBEDO.get(key, (0.5, 0.5, 0.5))))
print(f'[bake] imported {len(meshes)} objects in {time.time() - t0:.1f}s', flush=True)

# ---- light rig ------------------------------------------------------------------
rig = json.load(open(lights_path))
for i, f in enumerate(rig['floods']):
    ld = bpy.data.lights.new(f'flood{i}', 'SPOT')
    ld.energy = 26000; ld.color = (1.0, 0.95, 0.88)
    ld.spot_size = 1.9; ld.spot_blend = 0.6; ld.shadow_soft_size = 1.2
    ob = bpy.data.objects.new(f'flood{i}', ld); scene.collection.objects.link(ob)
    p, a = three_to_blender(f['pos']), three_to_blender(f['aim'])
    ob.location = p
    ob.rotation_euler = (a - p).to_track_quat('-Z', 'Y').to_euler()
for i, l in enumerate(rig['lamps']):
    ld = bpy.data.lights.new(f'lamp{i}', 'POINT')
    ld.energy = 900; ld.color = (1.0, 0.78, 0.52); ld.shadow_soft_size = 0.4
    ob = bpy.data.objects.new(f'lamp{i}', ld); scene.collection.objects.link(ob)
    ob.location = three_to_blender(l)
moon = bpy.data.lights.new('moon', 'SUN'); moon.energy = 0.05; moon.color = (0.6, 0.7, 1.0); moon.angle = 0.02
mo = bpy.data.objects.new('moon', moon); scene.collection.objects.link(mo)
mo.rotation_euler = (Vector((300, -450, -260)) * -1).to_track_quat('-Z', 'Y').to_euler()
print(f"[bake] lights: {len(rig['floods'])} floodlights, {len(rig['lamps'])} plaza lamps, moon", flush=True)

# ---- colour attributes ------------------------------------------------------------
SKIP = {'fascia', 'glass', 'concourse', 'pitch_bake'}  # emissive/glass: no bake, but they still occlude
targets = [o for o in meshes if o.name.split('.')[0] not in SKIP]
for o in meshes:
    me = o.data
    ao = me.color_attributes.new(name='Color', type='BYTE_COLOR', domain='POINT')
    li = me.color_attributes.new(name='Light', type='FLOAT_COLOR', domain='POINT')
    for v in ao.data: v.color = (1, 1, 1, 1)
    for v in li.data: v.color = (0, 0, 0, 1)

def bake(o, attr, **kw):
    me = o.data
    me.color_attributes.active_color = me.color_attributes[attr]
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(target='VERTEX_COLORS', **kw)

for o in targets:
    t = time.time()
    bake(o, 'Color', type='AO')
    bake(o, 'Light', type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'})
    print(f'[bake] {o.name}: {len(o.data.vertices)} verts in {time.time() - t:.1f}s', flush=True)

# ---- normalise the light bake into 0..1 so it survives 8-10 bit quantisation --------
import array
lums = []
for o in targets:
    a = array.array('f', [0.0]) * (len(o.data.vertices) * 4)
    o.data.color_attributes['Light'].data.foreach_get('color', a)
    lums += [max(a[i], a[i + 1], a[i + 2]) for i in range(0, len(a), 4)]
lums.sort()
ref = lums[int(len(lums) * 0.995)] or 1.0
scale = 0.9 / ref
for o in targets:
    attr = o.data.color_attributes['Light']
    a = array.array('f', [0.0]) * (len(o.data.vertices) * 4)
    attr.data.foreach_get('color', a)
    for i in range(0, len(a), 4):
        for k in range(3): a[i + k] = min(1.0, a[i + k] * scale)
        a[i + 3] = 1.0
    attr.data.foreach_set('color', a)
json.dump({'lightScale': 1 / scale, 'samples': samples}, open(out_path.replace('.glb', '.json'), 'w'))
print(f'[bake] light normalised: 99.5th percentile {ref:.4f} -> 0.9', flush=True)

# ---- export --------------------------------------------------------------------------
for o in list(scene.objects):
    if o.type != 'MESH' or o.name.split('.')[0] == 'pitch_bake':
        o.select_set(False)
    else:
        o.select_set(True)
        o.data.color_attributes.active_color = o.data.color_attributes['Color']
bpy.ops.export_scene.gltf(
    filepath=out_path, export_format='GLB', use_selection=True,
    export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_materials='NONE',
    export_normals=True, export_texcoords=True, export_yup=True,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
    export_draco_position_quantization=14, export_draco_normal_quantization=10,
    export_draco_texcoord_quantization=12, export_draco_color_quantization=10,
)
print(f'[bake] exported {out_path} in {time.time() - t0:.1f}s total', flush=True)
