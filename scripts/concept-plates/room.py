"""The integration room around the hardware. Blender -b -P room.py -- OUT.exr [--width N] [--samples N] [--back: only the second picture]
A generic clean room at night, made for the film: no real facility, no maker's name. One full-sphere picture from the place
where the spacecraft stands (1.2 m above the floor), written as linear light. The film uses it twice: for what the metal
and the cell glass reflect, and, out of focus, as what is behind the hardware. x: right, y: into the room, z: up."""
import math, os, random, sys
import bpy, bmesh
from mathutils import Vector

A = sys.argv[sys.argv.index("--") + 1:]; opt = lambda k, d: type(d)(A[A.index(k) + 1]) if k in A else d
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; rnd = random.Random(7)


def mat(name, colour, rough=0.5, metal=0.0, emit=0.0, bump=0.0, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]; i = b.inputs
    i["Base Color"].default_value = (*colour, 1); i["Roughness"].default_value = rough; i["Metallic"].default_value = metal; i["Coat Weight"].default_value = coat
    if emit: i["Emission Color"].default_value = (*colour, 1); i["Emission Strength"].default_value = emit
    if bump:
        t, l = m.node_tree.nodes, m.node_tree.links; n = t.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 6; n.inputs["Detail"].default_value = 6; r = t.new("ShaderNodeMapRange"); r.inputs["To Min"].default_value = rough * (1 - bump); r.inputs["To Max"].default_value = rough * (1 + bump); l.new(n.outputs["Fac"], r.inputs["Value"]); l.new(r.outputs["Result"], i["Roughness"])
    return m


WALL, SEAM, FLOOR, STEEL, DARK = mat("wall", (0.62, 0.66, 0.70), 0.42), mat("seam", (0.16, 0.18, 0.20), 0.6), mat("floor", (0.20, 0.235, 0.27), 0.16, bump=0.5, coat=0.3), mat("steel", (0.62, 0.63, 0.65), 0.27, 1.0, bump=0.4), mat("dark", (0.022, 0.026, 0.032), 0.42)
GREY, PAINT, MATBLUE, GLASS, RUBBER = mat("grey", (0.30, 0.33, 0.37), 0.4), mat("paint", (0.70, 0.72, 0.74), 0.35), mat("esd", (0.03, 0.10, 0.20), 0.7), mat("glass", (0.02, 0.03, 0.04), 0.04, 0.0), mat("rubber", (0.012, 0.012, 0.014), 0.8)
lamp = lambda n, c, e: mat(n, c, 0.5, emit=e)
PANEL, DIM, STRIP, SCREEN, LED_G, LED_A, NEXT, FOIL = lamp("panel", (0.90, 0.96, 1.0), 11), lamp("dim", (0.75, 0.85, 1.0), 0.35), lamp("strip", (0.86, 0.94, 1.0), 16), lamp("screen", (0.10, 0.22, 0.38), 1.1), lamp("green", (0.15, 0.9, 0.35), 5), lamp("amber", (1.0, 0.55, 0.15), 6), lamp("next", (1.0, 0.86, 0.68), 1.5), mat("foil", (0.83, 0.60, 0.26), 0.24, 1.0)


LAMPS = []                                      # seen by the metal, not by the camera of the second picture


def box(x, y, z, w, d, h, m, bevel=0.006, turn=0.0):
    """Middle of the footprint and the lower face; width, depth, height."""
    me = bpy.data.meshes.new("b"); b = bmesh.new(); bmesh.ops.create_cube(b, size=1); bmesh.ops.scale(b, vec=(w, d, h), verts=b.verts)
    if bevel: bmesh.ops.bevel(b, geom=b.edges, offset=min(bevel, 0.3 * min(w, d, h)), segments=2, affect="EDGES")
    b.to_mesh(me); b.free(); me.materials.append(m); o = bpy.data.objects.new("b", me); o.location = (x, y, z + h / 2); o.rotation_euler[2] = turn; sc.collection.objects.link(o); return o


def tube(a, b_, r, m, n=20, smooth=True):
    a, b_ = Vector(a), Vector(b_); me = bpy.data.meshes.new("t"); b = bmesh.new(); bmesh.ops.create_cone(b, cap_ends=True, segments=n, radius1=r, radius2=r, depth=(b_ - a).length)
    b.to_mesh(me); b.free(); me.materials.append(m)
    if smooth: me.polygons.foreach_set("use_smooth", [len(p.vertices) == 4 for p in me.polygons])
    o = bpy.data.objects.new("t", me); o.location = (a + b_) / 2; o.rotation_euler = (b_ - a).to_track_quat("Z", "Y").to_euler(); sc.collection.objects.link(o); return o


X, Y, Z = 6.2, 5.4, 3.5                         # half width, half depth, height of the room
box(0, 0, -0.2, 2 * X + 1, 2 * Y + 1, 0.2, FLOOR, 0)
for s in (-1, 1): box(s * (X + 0.1), 0, 0, 0.2, 2 * Y, Z, WALL, 0); box(0, s * (Y + 0.1), 0, 2 * X, 0.2, Z, WALL, 0)
box(0, 0, Z, 2 * X, 2 * Y, 0.1, GREY, 0)
for k in range(-5, 6):                          # wall panels and their joints, the rail that carts run against
    for s in (-1, 1): box(k * 1.2, s * (Y - 0.004), 0, 0.012, 0.012, Z, SEAM, 0)
for k in range(-4, 5):
    for s in (-1, 1): box(s * (X - 0.004), k * 1.2, 0, 0.012, 0.012, Z, SEAM, 0)
for s in (-1, 1): box(0, s * (Y - 0.02), 0.95, 2 * X, 0.04, 0.12, STEEL); box(s * (X - 0.02), 0, 0.95, 0.04, 2 * Y, 0.12, STEEL); box(0, s * (Y - 0.02), 0, 2 * X, 0.03, 0.10, DARK)
# The ceiling: a grid of filter units, with light panels between them. At night most are turned down.
for i in range(-5, 6): box(i * 1.1, 0, Z - 0.03, 0.05, 2 * Y, 0.04, PAINT, 0)
for j in range(-4, 5): box(0, j * 1.1, Z - 0.03, 2 * X, 0.05, 0.04, PAINT, 0)
for i in range(-5, 5):
    for j in range(-4, 4):
        lit = (i, j) in {(-1, -1), (0, -1), (-4, 1), (3, 1), (-1, 3), (0, 3), (-4, -3), (3, -3)}; box(i * 1.1 + 0.55, j * 1.1 + 0.55, Z - 0.02, 0.98, 0.98 if not lit else 0.36, 0.02, PANEL if lit else (DIM if (i + j) % 2 else GREY), 0)
# Tall soft lamps on stands at both sides and behind: long, clean highlights on metal edges.
for x, y, w in ((-2.5, -0.5, 0.22), (2.6, -1.1, 0.34), (-1.5, 2.5, 0.10), (1.9, 2.7, 0.10)): t = math.atan2(-y, -x) + math.pi / 2; LAMPS += [box(x, y, 0.55, w, 0.05, 1.65, STRIP, 0.004, t), box(x * 1.02, y * 1.02, 0.5, w + 0.06, 0.05, 1.75, DARK, 0.004, t), tube((x * 1.04, y * 1.04, 0), (x * 1.04, y * 1.04, 0.55), 0.018, DARK)]


def rack(x, y, turn=0.0):
    box(x, y, 0, 0.62, 0.8, 2.0, DARK, 0.01, turn); c, s = math.cos(turn), math.sin(turn); at = lambda u, v: (x + c * u - s * v, y + s * u + c * v); z = 0.12
    while z < 1.85:
        h = rnd.choice((0.044, 0.088, 0.133, 0.178)); m = rnd.choice((GREY, DARK, PAINT, STEEL)); a = at(0, -0.405); box(a[0], a[1], z, 0.48, 0.02, h - 0.006, m, 0.002, turn)
        if h > 0.08 and rnd.random() < 0.45: a = at(-0.10, -0.418); box(a[0], a[1], z + 0.018, 0.16, 0.004, h - 0.045, SCREEN, 0, turn)
        for k in range(rnd.randint(0, 4)): a = at(0.06 + 0.03 * k, -0.418); box(a[0], a[1], z + h * 0.45, 0.006, 0.004, 0.006, LED_G if rnd.random() < 0.8 else LED_A, 0, turn)
        for k in range(rnd.randint(1, 3)): a = at(0.19 + 0.0 * k, -0.40); b_ = at(0.19, -0.43); tube((a[0], a[1], z + h * (0.25 + 0.25 * k)), (b_[0], b_[1], z + h * (0.25 + 0.25 * k)), 0.007, STEEL, 12)
        z += h


def bench(x, y, w, turn=0.0, shelf=True):
    c, s = math.cos(turn), math.sin(turn); at = lambda u, v: (x + c * u - s * v, y + s * u + c * v)
    box(x, y, 0.88, w, 0.75, 0.035, STEEL, 0.004, turn); box(x, y, 0.916, w * 0.7, 0.55, 0.003, MATBLUE, 0, turn)
    for u in (-w / 2 + 0.06, w / 2 - 0.06):
        for v in (-0.32, 0.32): a = at(u, v); box(a[0], a[1], 0, 0.04, 0.04, 0.88, STEEL, 0.003, turn)
        a = at(u, 0.34); box(a[0], a[1], 0.9, 0.04, 0.04, 0.95, STEEL, 0.003, turn) if shelf else None
    if shelf:
        for z in (1.42, 1.80): a = at(0, 0.24); box(a[0], a[1], z, w, 0.32, 0.025, STEEL, 0.003, turn)
        for k in range(int(w * 4)):
            u = -w / 2 + 0.16 + 0.24 * k
            if u > w / 2 - 0.12: break
            h = rnd.choice((0.10, 0.16, 0.22)); a = at(u, 0.22); box(a[0], a[1], rnd.choice((1.445, 1.825)), 0.19, 0.24, h, rnd.choice((GREY, PAINT, MATBLUE, DARK)), 0.008, turn)
        a = at(0, 0.12); box(a[0], a[1], 1.40, w * 0.8, 0.05, 0.012, PANEL, 0, turn)
    for u, kind in ((-w * 0.3, "scope"), (w * 0.02, "psu"), (w * 0.3, "screen")):
        a = at(u, 0.10)
        if kind == "screen": box(a[0], a[1], 1.0, 0.54, 0.03, 0.32, DARK, 0.006, turn); a = at(u, 0.081); box(a[0], a[1], 1.012, 0.51, 0.004, 0.295, SCREEN, 0, turn); a = at(u, 0.12); tube((a[0], a[1], 0.915), (a[0], a[1], 1.02), 0.02, DARK)
        else: box(a[0], a[1], 0.92, 0.36, 0.22, 0.17, PAINT if kind == "scope" else DARK, 0.01, turn); a = at(u - 0.06, -0.012); box(a[0], a[1], 0.955, 0.17, 0.004, 0.10, SCREEN, 0, turn)


def chamber(x, y, r=0.95, length=2.2):
    """A thermal-vacuum chamber of the usual kind: a steel cylinder on a frame, its door towards the room."""
    z = 1.32; f = y - length / 2; tube((x, f, z), (x, y + length / 2, z), r, STEEL, 72); tube((x, f - 0.05, z), (x, f, z), r + 0.09, STEEL, 72); tube((x, f - 0.13, z), (x, f - 0.055, z), r + 0.09, STEEL, 72)
    tube((x, f - 0.16, z), (x, f - 0.12, z), 0.16, DARK, 40); tube((x, f - 0.165, z), (x, f - 0.15, z), 0.12, GLASS, 40)
    for k in range(20): a = 2 * math.pi * k / 20; p = (x + (r + 0.05) * math.cos(a), z + (r + 0.05) * math.sin(a)); tube((p[0], f - 0.16, p[1]), (p[0], f - 0.02, p[1]), 0.018, DARK, 8, False)
    for k in (-0.6, 0.2, 0.9): tube((x, y + k, z), (x, y + k + 0.05, z), r + 0.05, STEEL, 72)
    for s in (-1, 1): box(x + s * 0.75, y, 0, 0.10, length, 0.62, PAINT); tube((x + s * 0.5, y + 0.3, z + r * 0.8), (x + s * 0.5, y + 0.3, Z), 0.07, STEEL)
    tube((x - 0.1, f + 0.5, z + r * 0.9), (x - 0.1, f + 0.5, z + r + 0.35), 0.11, STEEL, 32); tube((x - 0.1, f + 0.5, z + r + 0.35), (x - 0.1, f + 0.5, z + r + 0.40), 0.16, STEEL, 32)


chamber(-3.35, 4.05); rack(-5.25, 3.9, 0.35); rack(-1.72, 4.85); rack(-1.08, 4.85); rack(-0.44, 4.85)
# Window to the control room, where a lamp is on.
box(1.35, Y - 0.01, 1.05, 1.9, 0.05, 1.25, DARK, 0.01); box(1.35, Y - 0.045, 1.12, 1.76, 0.01, 1.11, NEXT, 0); box(1.35, Y - 0.055, 1.12, 0.03, 0.02, 1.11, DARK, 0)
for k, (w, h) in enumerate(((0.5, 0.34), (0.42, 0.45), (0.3, 0.28))): box(0.75 + 0.55 * k, Y - 0.056, 1.12, w, 0.006, h, GREY, 0)
bench(3.75, 4.75, 2.4); bench(5.6, 1.6, 2.6, -math.pi / 2); bench(-5.6, 0.4, 2.6, math.pi / 2); bench(0.2, -4.8, 3.0, math.pi); rack(3.0, -4.75, math.pi); rack(3.7, -4.75, math.pi); rack(5.5, 3.7, -0.6)
# A laminar-flow cabinet and a trolley with a covered part.
box(5.35, -1.7, 0, 0.85, 1.7, 0.85, PAINT); box(5.35, -1.7, 1.85, 0.85, 1.7, 0.55, PAINT); box(5.72, -1.7, 0.85, 0.08, 1.7, 1.0, PAINT); box(5.3, -1.7, 1.83, 0.5, 1.5, 0.02, PANEL, 0)
box(2.35, 3.2, 0.82, 0.7, 0.5, 0.03, STEEL); box(2.35, 3.2, 0.25, 0.7, 0.5, 0.03, STEEL); box(2.35, 3.2, 0.85, 0.30, 0.30, 0.42, FOIL, 0.03, 0.3)
for a in (-0.32, 0.32):
    for b_ in (-0.22, 0.22): tube((2.35 + a, 3.2 + b_, 0.08), (2.35 + a, 3.2 + b_, 0.84), 0.014, STEEL); tube((2.33 + a, 3.2 + b_, 0.05), (2.37 + a, 3.2 + b_, 0.05), 0.05, RUBBER)
for x, y in ((3.0, 3.75), (-4.6, 0.9), (0.6, -3.8)): tube((x, y, 0.52), (x, y, 0.60), 0.18, DARK, 32); tube((x, y, 0.08), (x, y, 0.52), 0.025, STEEL); [tube((x, y, 0.08), (x + 0.26 * math.cos(q), y + 0.26 * math.sin(q), 0.05), 0.015, STEEL) for q in (0.3, 1.55, 2.8, 4.1, 5.3)]
# A service duct and cable tray under the ceiling.
tube((-X, 3.0, 3.12), (X, 3.0, 3.12), 0.16, STEEL, 32); box(0, 1.9, 3.08, 2 * X, 0.3, 0.05, GREY)

w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[1].default_value = 0
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam; cam.location = (0, 0, 1.2); cam.rotation_euler = (math.pi / 2, 0, 0); cam.data.type = "PANO"
try: cam.data.panorama_type = "EQUIRECTANGULAR"
except AttributeError: cam.data.cycles.panorama_type = "EQUIRECTANGULAR"
p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "METAL"; p.get_devices(); [setattr(x, "use", x.type == "METAL") for x in p.devices]
sc.render.engine = "CYCLES"; cy = sc.cycles; cy.device = "GPU"; cy.samples = opt("--samples", 256); cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.015; cy.use_denoising = True; cy.denoiser = "OPENIMAGEDENOISE"; cy.denoising_use_gpu = True; cy.max_bounces = 8; cy.caustics_reflective = cy.caustics_refractive = False; cy.sample_clamp_indirect = 8
W = opt("--width", 4096); sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, W // 2, 100; sc.view_settings.view_transform = "Standard"
im = sc.render.image_settings; im.file_format = "OPEN_EXR"; im.color_depth = "16"; sc.render.filepath = A[0]
if "--back" not in A: bpy.ops.render.render(write_still=True)
# The same room without the lamps and with the ceiling turned down: the picture behind the hardware.
for o in LAMPS: o.hide_render = True
for m, k in ((PANEL, 5), (DIM, 0.14), (NEXT, 0.22), (SCREEN, 0.5)): m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = k
SCREEN.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (0.30, 0.40, 0.50, 1)
sc.render.filepath = A[0].replace(".exr", "-back.exr"); bpy.ops.render.render(write_still=True); print("ROOM done")
