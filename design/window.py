# Hero 2, "The window". Renders an office block at night with Blender. Usage: python window.py <wide|tall> <a|b> <width> <samples> <out.png>
# "b" lights different rooms, so the page can switch single windows on and off.
import bpy, math, random, sys
from mathutils import Vector
shape, kind, W, spp, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; D = bpy.data; R = random.Random(11)
def mat(name, color, rough=.6, metal=0.0, spec=.4, emit=0.0):
    m = D.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*color, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal; p.inputs['Specular IOR Level'].default_value = spec
    if emit: p.inputs['Emission Color'].default_value = (*color, 1); p.inputs['Emission Strength'].default_value = emit
    return m
def box(x0, x1, y0, y1, z0, z1, m, bevel=0.0):
    v = [(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]; me = D.meshes.new('b'); me.from_pydata(v, [], [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]); o = D.objects.new('b', me); S.collection.objects.link(o); me.materials.append(m)
    if bevel: q = o.modifiers.new('b', 'BEVEL'); q.width = bevel; q.segments = 2
    return o
stone = mat('stone', (.052, .055, .062), .72, spec=.35); t = stone.node_tree; n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 7; n.inputs['Detail'].default_value = 10; b = t.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .25; b.inputs['Distance'].default_value = .03; t.links.new(n.outputs[0], b.inputs['Height']); t.links.new(b.outputs[0], t.nodes['Principled BSDF'].inputs['Normal'])
frame = mat('frame', (.016, .017, .019), .35, .6); wall = mat('wall', (.42, .40, .37), .9); floor = mat('floor', (.09, .08, .08), .8); dark = mat('dark', (.02, .02, .022), .6); wood = mat('wood', (.16, .09, .05), .5); leaf = mat('leaf', (.02, .06, .025), .6); blind = mat('blind', (.50, .48, .44), .85)
warm = mat('warm', (1, .64, .33), emit=9); cool = mat('cool', (.72, .86, 1), emit=4.2); screen = mat('screen', (.45, .70, 1), emit=2.4)
glass = D.materials.new('glass'); glass.use_nodes = True; g = glass.node_tree; g.nodes.clear(); go = g.nodes.new('ShaderNodeOutputMaterial'); mx = g.nodes.new('ShaderNodeMixShader'); tr = g.nodes.new('ShaderNodeBsdfTransparent'); gl = g.nodes.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = .045; fr = g.nodes.new('ShaderNodeFresnel'); fr.inputs[0].default_value = 1.7
g.links.new(fr.outputs[0], mx.inputs[0]); g.links.new(tr.outputs[0], mx.inputs[1]); g.links.new(gl.outputs[0], mx.inputs[2]); g.links.new(mx.outputs[0], go.inputs[0])
cloth = D.materials.new('curtain'); cloth.use_nodes = True; c = cloth.node_tree; c.nodes.clear(); co = c.nodes.new('ShaderNodeOutputMaterial'); m1 = c.nodes.new('ShaderNodeMixShader'); m1.inputs[0].default_value = .30; tl = c.nodes.new('ShaderNodeBsdfTranslucent'); tl.inputs[0].default_value = (.95, .90, .80, 1); tp = c.nodes.new('ShaderNodeBsdfTransparent')
c.links.new(tl.outputs[0], m1.inputs[1]); c.links.new(tp.outputs[0], m1.inputs[2]); c.links.new(m1.outputs[0], co.inputs[0])
PX, PZ, WW, WH = 3.0, 3.3, 2.44, 2.36   # window spacing and size
cols, rows = range(-5, 6), range(-4, 5)
FOCUS = (1, 0) if shape == 'wide' else (0, 0)
lit = {FOCUS: warm, (0, -1): cool} if shape == 'wide' else {FOCUS: warm, (1, 1): cool, (-1, -1): cool}
if kind == 'b': lit = {FOCUS: warm, (0, 1): cool, (2, -1): warm} if shape == 'wide' else {FOCUS: warm, (-1, 1): warm, (1, -1): cool}
for i in cols:
    for j in rows:
        x, z = i * PX, j * PZ; l, r_, d, u = x - WW / 2, x + WW / 2, z - WH / 2, z + WH / 2
        # Stone around the window, set forward of the glass.
        box(x - PX / 2, l, 0, .5, z - PZ / 2, z + PZ / 2, stone, .012); box(r_, x + PX / 2, 0, .5, z - PZ / 2, z + PZ / 2, stone, .012); box(l, r_, .04, .5, z - PZ / 2, d, stone, .012); box(l, r_, .04, .5, u, z + PZ / 2, stone, .012); box(l - .03, r_ + .03, -.09, .3, d - .07, d, stone, .015)
        for a, b_ in ((l, l + .05), (r_ - .05, r_), (x - .62, x - .58)): box(a, b_, .30, .37, d, u, frame)
        for a, b_ in ((d, d + .05), (u - .05, u)): box(l, r_, .30, .37, a, b_, frame)
        pane = box(l, r_, .335, .337, d, u, glass)
        rr = random.Random(i * 97 + j * 31 + 5); D0 = 4.2
        box(l - .2, r_ + .2, D0, D0 + .05, d - .1, u + .35, wall); box(l - .25, l - .2, .5, D0, d - .1, u + .35, wall); box(r_ + .2, r_ + .25, .5, D0, d - .1, u + .35, wall); box(l - .2, r_ + .2, .5, D0, d - .14, d - .1, floor); box(l - .2, r_ + .2, .5, D0, u + .35, u + .4, wall)
        if (i, j) == FOCUS: continue
        if rr.random() < .62:
            h = rr.uniform(.15, .8) * WH
            for k in range(int(h / .075)): s = box(l + .06, r_ - .06, .42, .465, u - .08 - k * .075, u - .075 - k * .075, blind); s.rotation_euler = (0, 0, 0)
        dx = rr.uniform(-.4, .4); box(x + dx - .7, x + dx + .7, 1.2, 1.9, d + .55, d + .60, wood); box(x + dx - .62, x + dx - .56, 1.25, 1.85, d - .1, d + .55, dark); box(x + dx + .56, x + dx + .62, 1.25, 1.85, d - .1, d + .55, dark); box(x + dx - .3, x + dx + .3, 1.5, 1.53, d + .68, d + 1.06, dark); box(x + dx - .25, x + dx + .25, 2.1, 2.2, d + .25, d + 1.0, dark, .04)
        if rr.random() < .5: q = rr.choice((-1, 1)); [box(x + q * 1.0 - .28, x + q * 1.0 + .28, 3.7, 4.15, d - .1 + k * .42, d - .07 + k * .42, wood) for k in range(5)]
        if (i, j) in lit: box(x - .8, x + .8, 1.4, 2.6, u + .31, u + .34, lit[(i, j)])
# The lit room: a curtain, and someone standing behind it.
x, z = FOCUS[0] * PX, FOCUS[1] * PZ; l, r_, d, u = x - WW / 2, x + WW / 2, z - WH / 2, z + WH / 2
v, f = [], []; n = 260
for k in range(n + 1):
    a = k / n; X = l + a * WW; Y = .60 + .035 * math.sin(a * 58 + 1.3 * math.sin(a * 9)) + .015 * math.sin(a * 131)
    v += [(X, Y, d - .05), (X, Y, u + .05)]
for k in range(n): f.append((2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1))
me = D.meshes.new('curtain'); me.from_pydata(v, [], f); o = D.objects.new('curtain', me); S.collection.objects.link(o); me.materials.append(cloth)
for p in me.polygons: p.use_smooth = True
import bmesh
from mathutils import Matrix
bm = bmesh.new()
def blob(at, size): bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1, matrix=Matrix.Translation(at) @ Matrix.Diagonal((*size, 1)))
def limb(p, q, r0, r1):
    p, q = Vector(p), Vector(q)
    for k in range(13): blob(p.lerp(q, k / 12), (r0 + (r1 - r0) * k / 12,) * 3)
blob((0, -.015, 1.645), (.080, .100, .118)); blob((0, .018, 1.672), (.091, .108, .108)); blob((0, .035, 1.60), (.076, .075, .080)); limb((0, .02, 1.56), (0, .02, 1.42), .046, .056)
for q in (-1, 1): limb((q * .03, .02, 1.452), (q * .175, .02, 1.385), .056, .072); limb((q * .195, .02, 1.37), (q * .235, .03, 1.07), .066, .052); limb((q * .235, .03, 1.07), (q * .245, .01, .80), .048, .038)
blob((0, .02, 1.22), (.185, .115, .24)); blob((0, .02, .98), (.160, .105, .24)); blob((0, .02, .72), (.185, .115, .26)); limb((-.09, .02, .6), (-.09, .02, .0), .09, .06); limb((.09, .02, .6), (.09, .02, .0), .09, .06)
pm = D.meshes.new('person'); bm.to_mesh(pm); po = D.objects.new('person', pm); S.collection.objects.link(po); po.location = (x + .24, .80, d - .72); po.scale = (1.28,) * 3; po.rotation_euler.z = math.radians(20); pm.materials.append(dark)
q = po.modifiers.new('r', 'REMESH'); q.mode = 'VOXEL'; q.voxel_size = .013; q = po.modifiers.new('s', 'SMOOTH'); q.iterations = 9; q.factor = .5
def light(kind_, at, to, energy, color, size):
    q = D.lights.new(kind_, kind_); q.energy = energy; q.color = color; o = D.objects.new(kind_, q); S.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    if kind_ == 'AREA': q.size = size
    else: q.shadow_soft_size = size
    return o
light('POINT', (x + .35, 3.9, d + 1.75), (x, 0, z), 420, (1, .60, .28), .07)
box(x - .5, x + .5, 1.8, 2.4, u + .31, u + .34, mat('dim', (1, .55, .25), emit=1.2))
# Street light from below, moon from above, and a city for the glass to reflect.
light('AREA', (-9, -16, -13), (0, 0, -1), 5200, (1, .55, .28), 6); light('AREA', (14, -22, 20), (0, 0, 0), 9000, (.40, .56, 1), 7)
for k in range(260):
    a = R.uniform(-60, 60); h = R.uniform(-26, 15); s = R.uniform(.10, .32); w_ = R.choice((warm, warm, cool)); box(a, a + s, -62, -61.9, h, h + s, w_)
w = D.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.010, .016, .032, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1
cam = D.cameras.new('c'); co = D.objects.new('c', cam); S.collection.objects.link(co); S.camera = co; co.rotation_euler = (math.pi / 2, 0, 0)
if shape == 'wide': co.location, cam.lens, ratio = (.075, -25, -.28), 80, 1600 / 1000
else: co.location, cam.lens, ratio = (0, -25, -.25), 122, 900 / 960
S.render.engine = 'CYCLES'; S.cycles.samples = spp; S.cycles.use_denoising = True; S.cycles.denoiser = 'OPENIMAGEDENOISE'; S.cycles.max_bounces = 7; S.cycles.transparent_max_bounces = 12; S.cycles.sample_clamp_indirect = 4; S.render.resolution_x = W; S.render.resolution_y = round(W / ratio); S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'
R4 = [float(q) for q in sys.argv[6:10]]   # optional: left right top bottom, as fractions, to render one part only
if R4: S.render.use_border = True; S.render.use_crop_to_border = True; S.render.border_min_x, S.render.border_max_x, S.render.border_max_y, S.render.border_min_y = R4[0], R4[1], 1 - R4[2], 1 - R4[3]
S.render.image_settings.file_format = 'PNG'; S.render.filepath = out; bpy.ops.render.render(write_still=True)
