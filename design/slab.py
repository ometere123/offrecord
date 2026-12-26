# Hero 3, "The bar". A creased public page, and the edge of a black slab. Usage: python slab.py <page|slab> <wide|tall> <width> <samples> <out.png>
import bpy, math, sys
from mathutils import Vector, noise
what, shape, W, spp, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; D = bpy.data
def light(at, to, energy, color, size, sy=None):
    q = D.lights.new('a', 'AREA'); q.energy = energy; q.color = color; q.size = size
    if sy: q.shape = 'RECTANGLE'; q.size_y = sy
    o = D.objects.new('a', q); S.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
def mat(name, color, rough, spec):
    m = D.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*color, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Specular IOR Level'].default_value = spec; return m, m.node_tree, p
w, h = (1.6, 1.0) if shape == 'wide' else (.62, 1.0)
if what == 'page':
    m, t, p = mat('page', (.90, .84, .70), .85, .15); N, L = t.nodes, t.links
    no = N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 620; no.inputs['Detail'].default_value = 6; b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .35; b.inputs['Distance'].default_value = .0012; L.new(no.outputs[0], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal'])
    # Folded in half one way and in thirds the other, then opened out again.
    fx = [-.27, .27] if shape == 'wide' else [0.0]; fy = [0.02] if shape == 'wide' else [-.19, .17]; nx, ny = (720, 450) if shape == 'wide' else (300, 484); v, f = [], []
    def height(x, y):
        z = 0
        for k, c in enumerate(fx): d = abs(x - c - .004 * noise.noise(Vector((y * 3, k, 1)))); z += (1 if k % 2 else -1) * (.020 * math.exp(-d / .11) + .0035 * math.exp(-d / .006))
        for k, c in enumerate(fy): d = abs(y - c - .004 * noise.noise(Vector((x * 3, k, 7)))); z += (-1 if k % 2 else 1) * (.017 * math.exp(-d / .10) + .0032 * math.exp(-d / .006))
        n = lambda k, q: noise.noise(Vector((x * k, y * k, q)))
        return z + .010 * n(1.7, 2) + .0022 * n(7, 3) + .0007 * n(21, 5)
    for j in range(ny + 1):
        for i in range(nx + 1): x, y = (i / nx - .5) * w * 1.06, (j / ny - .5) * h * 1.06; v.append((x, y, height(x, y)))
    for j in range(ny):
        for i in range(nx): a = j * (nx + 1) + i; f.append((a, a + 1, a + nx + 2, a + nx + 1))
    me = D.meshes.new('page'); me.from_pydata(v, [], f); o = D.objects.new('page', me); S.collection.objects.link(o); me.materials.append(m)
    for q in me.polygons: q.use_smooth = True
    light((-1.7, 1.0, .62), (.1, -.05, 0), 84, (1, .92, .78), .30); light((.6, .4, 2.6), (0, 0, 0), 26, (.95, .96, 1), 2.4)
else:
    m, t, p = mat('slab', (.0035, .0035, .004), .20, .55); N, L = t.nodes, t.links
    no = N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 3; no.inputs['Detail'].default_value = 12; r = N.new('ShaderNodeMapRange'); r.inputs[3].default_value = .30; r.inputs[4].default_value = .46; L.new(no.outputs[0], r.inputs[0]); L.new(r.outputs[0], p.inputs['Roughness'])
    fine = N.new('ShaderNodeTexNoise'); fine.inputs['Scale'].default_value = 900; b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .05; b.inputs['Distance'].default_value = .001; L.new(fine.outputs[0], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal'])
    # Its left edge (wide) or top edge (tall) sits exactly on the picture's edge.
    bpy.ops.mesh.primitive_cube_add(size=1, location=(1.0, 0, .05) if shape == 'wide' else (0, -1.0, .05)); o = bpy.context.object; o.scale = (2, 3, .1) if shape == 'wide' else (3, 2, .1); bpy.ops.object.transform_apply(scale=True); q = o.modifiers.new('b', 'BEVEL'); q.width = .010; q.segments = 6; o.data.materials.append(m)
    for q in o.data.polygons: q.use_smooth = True
    at = (.30, .34) if shape == 'wide' else (.12, -.14)
    light((-1.0, .9, 1.0), (.1, 0, 0), 26, (1, .90, .76), .4); light((at[0], at[1], 1.5), (at[0], at[1], 0), 1.5, (.90, .92, 1), .16)
    w, h = (.80, 1.0) if shape == 'wide' else (.62, .70)
wd = D.worlds.new('w'); S.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (.6, .65, .75, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = .12 if what == 'page' else .01
cam = D.cameras.new('c'); co = D.objects.new('c', cam); S.collection.objects.link(co); S.camera = co; cam.type = 'ORTHO'; cam.ortho_scale = max(w, h); co.location = (0, 0, 5) if what == 'page' else ((w / 2, 0, 5) if shape == 'wide' else (0, -h / 2, 5))
S.render.engine = 'CYCLES'; S.cycles.samples = spp; S.cycles.use_denoising = True; S.cycles.denoiser = 'OPENIMAGEDENOISE'; S.render.resolution_x = W; S.render.resolution_y = round(W * h / w); S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'
S.render.image_settings.file_format = 'PNG'; S.render.filepath = out; bpy.ops.render.render(write_still=True)
