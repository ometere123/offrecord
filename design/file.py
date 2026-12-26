# Hero 1, "The file". Renders one record under a desk lamp with Blender. Usage: python file.py <wide|tall> <plain|bar> <width> <samples> <out.png> <sheet folder>
import bpy, math, sys
from mathutils import Vector, noise
shape, kind, W, spp, out, sheets = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5], sys.argv[6]
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; D = bpy.data
def mat(name, color=(.5, .5, .5), rough=.5, metal=0.0, spec=.5):
    m = D.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*color, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal; p.inputs['Specular IOR Level'].default_value = spec
    return m, m.node_tree, p
def add(o, m, smooth=True):
    o.data.materials.append(m)
    if smooth and hasattr(o.data, 'polygons'):
        for f in o.data.polygons: f.use_smooth = True
    return o
def sheet(name, w, h, z, bend, seed, m, at=(0, 0), turn=0.0, n=90):
    v, f, uv = [], [], []
    for j in range(n + 1):
        for i in range(n + 1):
            x, y = (i / n - .5) * w, (j / n - .5) * h; u, t = i / n, j / n
            lift = bend * (max(0, u - .55) ** 2 * max(0, .45 - t) * 2.4 + max(0, .3 - u) ** 2 * max(0, t - .6) * 1.6) + .004 * bend * noise.noise(Vector((x * 2.2 + seed, y * 2.2, seed)))
            v.append((x, y, lift)); uv.append((u, t))
    for j in range(n):
        for i in range(n): a = j * (n + 1) + i; f.append((a, a + 1, a + n + 2, a + n + 1))
    me = D.meshes.new(name); me.from_pydata(v, [], f); l = me.uv_layers.new()
    for p in me.polygons:
        for k in p.loop_indices: l.data[k].uv = uv[me.loops[k].vertex_index]
    o = D.objects.new(name, me); S.collection.objects.link(o); o.location = (*at, z); o.rotation_euler.z = turn; return add(o, m)

# Paper, with fibres you can feel.
def paper(name, image=None, tint=(.80, .75, .63)):
    m, t, p = mat(name, tint, .82, spec=.18); N, L = t.nodes, t.links
    if image:
        i = N.new('ShaderNodeTexImage'); i.image = D.images.load(image); i.interpolation = 'Cubic'; L.new(i.outputs[0], p.inputs['Base Color'])
    a = N.new('ShaderNodeTexNoise'); a.inputs['Scale'].default_value = 420; a.inputs['Detail'].default_value = 8; b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .22; b.inputs['Distance'].default_value = .002
    L.new(a.outputs[0], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal']); return m
card = sheet('record', 1.0, 1.24, .034, .62, 3, paper('record', f'{sheets}/{kind}.png'), turn=math.radians(-5))
sheet('under', 1.0, 1.24, .022, .5, 8, paper('under', tint=(.62, .57, .46)), at=(.05, -.02), turn=math.radians(1.5))
# The folder it came out of.
fm, ft, fp = mat('folder', (.20, .135, .075), .8, spec=.25); n1 = ft.nodes.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 260; n1.inputs['Detail'].default_value = 4; b1 = ft.nodes.new('ShaderNodeBump'); b1.inputs['Strength'].default_value = .12
ft.links.new(n1.outputs[0], b1.inputs['Height']); ft.links.new(b1.outputs[0], fp.inputs['Normal'])
sheet('folder', 1.30, 1.52, .006, .25, 5, fm, at=(.05, .02), turn=math.radians(4)); sheet('folder2', 1.30, 1.60, .001, .12, 6, fm, at=(.02, .05), turn=math.radians(7))
# Dark oiled wood.
dm, dt, dp = mat('desk', (.02, .013, .01), .34, spec=.5); N, L = dt.nodes, dt.links; tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.1, 15, 1); no = N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 2.2; no.inputs['Detail'].default_value = 9; no.inputs['Distortion'].default_value = .5
r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .34; r.color_ramp.elements[0].color = (.007, .0045, .0035, 1); r.color_ramp.elements[1].position = .72; r.color_ramp.elements[1].color = (.052, .029, .018, 1); b2 = N.new('ShaderNodeBump'); b2.inputs['Strength'].default_value = .10
L.new(tc.outputs['Object'], mp.inputs[0]); L.new(mp.outputs[0], no.inputs[0]); L.new(no.outputs[0], r.inputs[0]); L.new(r.outputs[0], dp.inputs['Base Color']); L.new(no.outputs[0], b2.inputs['Height']); L.new(b2.outputs[0], dp.inputs['Normal'])
bpy.ops.mesh.primitive_plane_add(size=14, location=(0, 0, 0)); add(bpy.context.object, dm)
# The marker that struck the name out, cap off.
ink = mat('marker', (.008, .008, .009), .26, spec=.6)[0]; steel = mat('steel', (.62, .56, .46), .28, 1.0)[0]; felt = mat('felt', (.004, .004, .004), .9)[0]
def rod(r0, r1, length, at, m, turn, bevel=.008):
    bpy.ops.mesh.primitive_cone_add(vertices=72, radius1=r0, radius2=r1, depth=length, location=at, rotation=(0, math.pi / 2, turn)); o = add(bpy.context.object, m, False); q = o.modifiers.new('b', 'BEVEL'); q.width = bevel; q.segments = 4
    for f in o.data.polygons: f.use_smooth = len(f.vertices) == 4
def marker(x, y, a):
    c, s = math.cos(a), math.sin(a); p = lambda d: (x + c * d, y + s * d, .052)
    rod(.050, .050, .52, p(0), ink, a); rod(.051, .051, .02, p(-.17), steel, a, .003); rod(.030, .042, .06, p(-.29), ink, a, .004); rod(.014, .020, .035, p(-.335), felt, a, .003)
if shape == 'wide': marker(-.80, -.50, math.radians(63))
# A paper clip on the top edge.
cu = D.curves.new('clip', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .0052; cu.bevel_resolution = 6; sp = cu.splines.new('NURBS'); pts = [(.030, -.060), (.030, .105), (.030, .150), (-.030, .150), (-.030, .105), (-.030, -.085), (-.030, -.120), (.016, -.120), (.016, -.085), (.016, .075), (.016, .105), (-.016, .105), (-.016, .075), (-.016, -.040)]
sp.points.add(len(pts) - 1)
for k, (x, y) in enumerate(pts): sp.points[k].co = (x, y, .010 if k > 5 else -.004, 1)
sp.order_u = 3; sp.use_endpoint_u = True; co = D.objects.new('clip', cu); S.collection.objects.link(co); co.location = (.10, .585, .043); co.rotation_euler.z = math.radians(-8); cu.materials.append(steel)
# One warm lamp, a breath of cold light from a window.
def light(kind_, at, to, energy, color, size, angle=None, blend=.6):
    l = D.lights.new(kind_, kind_); l.energy = energy; l.color = color; o = D.objects.new(kind_, l); S.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    if kind_ == 'SPOT': l.spot_size = math.radians(angle); l.spot_blend = blend; l.shadow_soft_size = size
    else: l.size = size
light('SPOT', (.95, 1.35, 2.15), (.02, -.04, 0), 330, (1, .78, .53), .10, 58, .95); light('AREA', (-3.4, 1.6, 1.9), (-.2, 0, 0), 7, (.42, .60, 1), 2.4)
w = D.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.012, .014, .02, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .35
cam = D.cameras.new('c'); co = D.objects.new('c', cam); S.collection.objects.link(co); S.camera = co
if shape == 'wide': co.location, aim, cam.lens, ratio = (-.24, -1.42, 2.50), Vector((-.53, -.02, 0)), 40, 1600 / 1000
else: co.location, aim, cam.lens, ratio = (.02, -1.25, 2.95), Vector((.03, -.03, 0)), 61, 900 / 1080
co.rotation_euler = (aim - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.dof.use_dof = True; cam.dof.focus_distance = (Vector((.05, -.25, .03)) - co.location).length; cam.dof.aperture_fstop = 1.0
S.render.engine = 'CYCLES'; S.cycles.samples = spp; S.cycles.use_denoising = True; S.cycles.denoiser = 'OPENIMAGEDENOISE'; S.cycles.max_bounces = 6; S.render.resolution_x = W; S.render.resolution_y = round(W / ratio); S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'
R4 = [float(q) for q in sys.argv[7:11]]   # optional: left right top bottom, as fractions, to render one part only
if R4: S.render.use_border = True; S.render.use_crop_to_border = True; S.render.border_min_x, S.render.border_max_x, S.render.border_max_y, S.render.border_min_y = R4[0], R4[1], 1 - R4[2], 1 - R4[3]
S.render.image_settings.file_format = 'PNG'; S.render.filepath = out; bpy.ops.render.render(write_still=True)
