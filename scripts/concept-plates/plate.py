"""Renders one plate. Blender -b -P plate.py -- SHOT OUT [--width N] [--samples N] [--low]
A plate is the picture from one camera, cut into slices by distance, so that the film can move its camera a little: each
slice is drawn with the light of the whole scene. Written as EXR (linear light, alpha, distance along the view axis)."""
import math, os, sys, time
import bpy, numpy as np
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import land

A = sys.argv[sys.argv.index("--") + 1:]; shot, out = A[0], A[1]; opt = lambda k, d: type(d)(A[A.index(k) + 1]) if k in A else d
def sun_in(path):
    """Where the Sun stands in a sky image: azimuth and elevation (rad) in the image's own frame."""
    import numpy as np
    im = land.image(path, False); w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); g = a.reshape(h, w, 4)[..., :3].sum(-1); g = g * (g > 0.5 * g.max()); s = g.sum(); ys, xs = np.mgrid[0:h, 0:w]
    u, v = float((g * xs).sum() / s + 0.5) / w, float((g * ys).sum() / s + 0.5) / h; return math.pi - 2 * math.pi * (u - 0.5), (v - 0.5) * math.pi


SKY = {"dawn": "qwantani_sunrise_puresky", "storm": "overcast_soil_puresky", "day": "kloofendal_48d_partly_cloudy_puresky"}
# eye (x, y, height above the ground), look (x, y, z), half-field (tangents: horizontal, vertical), slices (m), sky, turn and strength of the sky, sun
SHOTS = {
    "morning": dict(eye=(88, -207, 1.75), look=(-38, 130, 8), tan=(0.66, 0.47), cut=[20, 45, 110, 320], frame=[(13.5, 17, "tree", 2.3), (19, 25, "palm", 1.0), (-19, 27, "tree", 1.9), (9, 13, "bush", 1.1), (15.5, 21, "bush", 1.5), (-13, 20, "bush", 1.2)], sky="dawn", turn=None, power=1.0, sun=(13.0, 7.0, 9.0, (1.0, 0.60, 0.30))),
    "flood": dict(eye=(26, -52, 3.3), look=(44, 60, 4.6), tan=(0.74, 0.52), cut=[13, 30, 75, 260], sky="storm", turn=1.0, power=0.9, sun=None),
    "aerial": dict(eye=(96, -150, 88), look=(18, 120, 0), tan=(0.84, 0.60), cut=[], sky="storm", turn=1.0, power=0.9, sun=None),
    "after": dict(eye=(190, -70, 52), look=(-40, 190, 0), tan=(0.70, 0.50), cut=[], sky="day", turn=None, power=0.8, sun=(62.0, None, 3.4, (1.0, 0.90, 0.76))),
    # Twilight, the Sun just below the horizon, 24 degrees to the left of the view. `stand`: metres ahead of the camera.
    "station": dict(eye=(88, -207, 1.5), look=(-38, 130, 92), tan=(0.74, 0.52), cut=[24, 110, 320], sky="dusk", turn=24.0, power=1.0, sun=None, stand=7.5),
}
S = SHOTS[shot]; W = opt("--width", 2688); low = "--low" in A
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; t0 = time.time()
lib = land.build(low); eye = list(S["eye"]); eye[2] += float(land.height(eye[0], eye[1])); near = S["cut"][0] if S["cut"] else 0
if S["eye"][2] < 20: land.meadow(lib, eye, S["look"], reach=62, count=60000 if low else 300000, fov=0.95)
land.verges(lib, eye, S["look"], count=150000 if low else 700000, reach=420 if S["eye"][2] < 20 else 600)
if "frame" in S: land.frame_trees(lib, eye, S["look"], S["frame"])
print("BUILT", round(time.time() - t0), "s", flush=True)

cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam; e, l = Vector(eye), Vector(S["look"])
f = (l - e).normalized(); r = f.cross(Vector((0, 0, 1))).normalized(); u = r.cross(f); cam.matrix_world = Matrix((( r.x, u.x, -f.x, e.x), (r.y, u.y, -f.y, e.y), (r.z, u.z, -f.z, e.z), (0, 0, 0, 1)))
tx, ty = S["tan"]; c = cam.data; c.sensor_fit = "HORIZONTAL"; c.sensor_width = 36; c.lens = 18 / tx; c.clip_end = 60000
sc.render.resolution_x = W; sc.render.resolution_y = round(W * ty / tx / 8) * 8; sc.render.resolution_percentage = 100

dusk = S["sky"] == "dusk"; hdr = None if dusk else f"{land.SRC}/ph/hdri/{SKY[S['sky']]}.hdr"; own, high = (0, 0) if dusk else sun_in(hdr); turn = S["turn"]
if S["sun"]: b = math.atan2(f.y, f.x) + math.radians(S["sun"][0]); turn = own - b; print("SUN elevation", round(math.degrees(high), 1))
w = bpy.data.worlds.new("sky"); sc.world = w; w.use_nodes = True; n = land.Nodes(w.node_tree); w.node_tree.nodes.clear()
if dusk:
    # Colours of civil twilight by height above the horizon (degrees): towards the Sun, and away from it.
    near = [(-90, .012, .011, .012), (-1, .03, .022, .02), (0, .95, .40, .13), (2.5, .92, .47, .20), (6, .68, .46, .31), (12, .36, .37, .41), (24, .145, .215, .345), (45, .055, .105, .225), (90, .022, .050, .130)]
    off = [(-90, .012, .011, .012), (-1, .03, .022, .02), (0, .30, .22, .23), (4, .27, .23, .28), (9, .19, .21, .31), (20, .095, .145, .27), (45, .042, .080, .185), (90, .022, .050, .130)]
    H2, W2 = 512, 1024; el = (np.arange(H2) + 0.5) / H2 * 180 - 90; az = ((np.arange(W2) + 0.5) / W2 - 0.5) * 2 * math.pi  # longitude 0 in the middle of the image is +x
    def row(T):  # straight pieces between the values, then smoothed above the horizon: an edge in a sky is seen as a band
        r = np.stack([np.interp(el, [t[0] for t in T], [t[c] for t in T]) for c in (1, 2, 3)], -1); q = r.copy()
        for i in np.nonzero(el > 0)[0]: w = np.exp(-0.5 * ((el - el[i]) / (0.4 + 0.22 * el[i])) ** 2) * (el > 0); q[i] = (r * w[:, None]).sum(0) / w.sum()
        return q
    sunward = (0.5 + 0.5 * np.cos(az - (math.atan2(f.y, f.x) + math.radians(turn)))) ** 2.2
    sky = row(off)[:, None] * (1 - sunward[None, :, None]) + row(near)[:, None] * sunward[None, :, None]; px = np.ones((H2, W2, 4), np.float32); px[..., :3] = sky[:, ::-1]
    I = bpy.data.images.new("dusk", W2, H2, float_buffer=True, is_data=True); I.pixels.foreach_set(px.ravel()); I.update(); bg = n("ShaderNodeBackground", {"Color": n("ShaderNodeTexEnvironment", {"Vector": n("ShaderNodeTexCoord").outputs["Generated"]}, image=I), "Strength": S["power"]})
else:
    mp = n("ShaderNodeMapping", {"Vector": n("ShaderNodeTexCoord").outputs["Generated"], "Rotation": (0, 0, turn)}); bg = n("ShaderNodeBackground", {"Color": n("ShaderNodeTexEnvironment", {"Vector": mp}, image=land.image(hdr, False)), "Strength": S["power"]}); bg.inputs[0].links[0].from_node.image.colorspace_settings.name = "Linear Rec.709"
w.node_tree.links.new(bg.outputs[0], n("ShaderNodeOutputWorld").inputs[0])
if S["sun"]:
    az, el, p, colour = S["sun"]; el = math.degrees(high) if el is None else el; L = bpy.data.lights.new("sun", "SUN"); L.energy = p; L.color = colour; L.angle = math.radians(0.8); o = bpy.data.objects.new("sun", L); sc.collection.objects.link(o)
    # Azimuth from the view direction, to the left; elevation.
    b = math.atan2(f.y, f.x) + math.radians(az); d = Vector((math.cos(b) * math.cos(math.radians(el)), math.sin(b) * math.cos(math.radians(el)), math.sin(math.radians(el)))); o.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()

p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "METAL"; p.get_devices(); [setattr(x, "use", x.type == "METAL") for x in p.devices]
sc.render.engine = "CYCLES"; cy = sc.cycles; cy.device = "GPU"; cy.samples = opt("--samples", 96); cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.02; cy.use_denoising = True; cy.denoiser = "OPENIMAGEDENOISE"; cy.denoising_use_gpu = True; cy.max_bounces = 6; cy.diffuse_bounces = 3; cy.glossy_bounces = 2; cy.transmission_bounces = 4; cy.transparent_max_bounces = 16; cy.caustics_reflective = cy.caustics_refractive = False; cy.sample_clamp_indirect = 6
sc.render.use_persistent_data = True; sc.view_settings.view_transform = "Standard"; sc.view_layers[0].use_pass_z = sc.view_layers[0].use_pass_material_index = True
for m in bpy.data.materials: m.pass_index = int(any(k in m.name.lower() for k in ("leaves", "leaf", "shrub", "grass", "fern", "weed", "branches", "pachira")))
im = sc.render.image_settings; im.file_format = "OPEN_EXR_MULTILAYER"; im.color_depth = "32"; im.exr_codec = "ZIP"
# A cut goes between houses, not through one.
if S["cut"]:
    far = np.sort((lib["P"] - np.array([e.x, e.y])) @ np.array([f.x, f.y])); cuts = []
    for k in S["cut"]: t = np.linspace(0.78 * k, 1.28 * k, 60) if 18 < k < 300 else np.array([k]); gap = np.min(np.abs(t[:, None] - far), 1); cuts.append(float(t[np.argmax(np.minimum(gap, 8) - 0.02 * np.abs(t - k))]))
    S["cut"] = [round(k, 1) for k in cuts]; print("CUTS", S["cut"])
    W2, H2 = W // 2, sc.render.resolution_y // 2; px, py = np.meshgrid((np.arange(W2) + 0.5) / W2 * 2 - 1, 1 - (np.arange(H2) + 0.5) / H2 * 2); ty2 = tx * sc.render.resolution_y / W
    ray = np.array(f) + px[..., None] * tx * np.array(r) + py[..., None] * ty2 * np.array(u)
    for i, k in enumerate(S["cut"]): q = np.array(e) + ray * k * 0.96; np.save(f"{out}/{shot}-under-{i + 1}.npy", q[..., 2] < land.height(q[..., 0], q[..., 1]) - 0.02)
edges = [0.1, *S["cut"], 60000]
for i, (a, b) in enumerate(zip(edges, edges[1:])):
    c.clip_start, c.clip_end = a * (0.96 if i else 1), b; sc.render.film_transparent = True; sc.render.filepath = f"{out}/{shot}-{i}.exr"; t = time.time(); bpy.ops.render.render(write_still=True); print("SLICE", shot, i, round(time.time() - t), "s", flush=True)
# The sky on its own: the film lets it drift.
sc.render.film_transparent = False; c.clip_start, c.clip_end = 59990, 60000; cy.samples = 8; sc.render.filepath = f"{out}/{shot}-sky.exr"; bpy.ops.render.render(write_still=True)
import json, numpy as np
if dusk:
    from look import read
    E = read(f"{out}/{shot}-sky.exr")[0].mean((0, 1))[:3] * math.pi
else:
    im0 = land.image(hdr, False); iw, ih = im0.size; a = np.empty(iw * ih * 4, np.float32); im0.pixels.foreach_get(a); a = a.reshape(ih, iw, 4)[::16, ::16, :3]; th = (np.arange(a.shape[0]) + 0.5) / a.shape[0] * math.pi - math.pi / 2; wt = np.maximum(np.sin(th), 0) * np.cos(th) * (math.pi / a.shape[0]) * (2 * math.pi / a.shape[1])
    E = (np.minimum(a, 50) * wt[:, None, None]).sum((0, 1)) * S["power"] + (np.array(S["sun"][3]) * S["sun"][2] * max(0, d.z) if S["sun"] else 0)
more = {}
if "stand" in S: q = np.array(e) + np.array([f.x, f.y, 0]) / math.hypot(f.x, f.y) * S["stand"]; more["stand"] = [float(q[0]), float(q[1]), float(land.height(q[0], q[1]))]
json.dump({**more, "light": [float(q) for q in E], "eye": list(e), "right": list(r), "up": list(u), "forward": list(f), "tan": [tx, ty * sc.render.resolution_y / (W * ty / tx)], "cut": S["cut"], "sun": list(d) if S["sun"] else None, "size": [W, sc.render.resolution_y]}, open(f"{out}/{shot}.json", "w"))
