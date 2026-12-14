"""The river valley of scenes 3, 4, 5 and 47 as a Blender scene: rice fields, a road on its bank, a village, groves, the
river's bed and, far away, real hills (Copernicus DEM). A place made for the film, not a real one. The plates hold no water
and no haze: the film adds both live (packages/three/src/concept/scenes/plate.ts), so that the river can rise.
Units: metres, x east, y north, z up. z = 0 is the river's normal level."""
import math, os
import bpy, numpy as np
from mathutils import Matrix, Vector

SRC = os.environ.get("PLATE_SRC", "/private/tmp/claude-502/s/304621988750/scratchpad/src")
RNG = np.random.default_rng(11)


# ---------------------------------------------------------------- shape of the land
def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def _hash(ix, iy, seed=0):
    h = (ix.astype(np.int64) * 374761393) ^ (iy.astype(np.int64) * 668265263) ^ (seed * 1442695040888963407 & 0x7FFFFFFF)
    h = ((h ^ (h >> 13)) & 0xFFFFFFFF) * 1274126177 & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFFFFFF) / 4294967296.0


def noise(x, y, seed=0):
    i, j = np.floor(x), np.floor(y)
    u, v = x - i, y - j
    u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
    h = lambda a, b: _hash(a, b, seed)
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v


def fbm(x, y, n=4, seed=0):
    s = t = 0
    a = 0.5
    for k in range(n):
        s = s + a * noise(x, y, seed + k); t += a; a *= 0.5
        x, y = x * 2.03 + 17.1, y * 2.03 + 5.7
    return s / t


river_x = lambda y: -165 + 85 * np.sin(y / 430 + 0.4) + 0.00018 * np.clip(y, 0, 6000) ** 2 * 0.35 - 0.12 * np.clip(y - 300, 0, 4000)
road_x = lambda y: 34 + 22 * np.sin(y / 190 - 0.4) + 10 * np.sin(y / 83)
VILLAGE = (62.0, 95.0)


def river_d(x, y):
    s = (river_x(y + 5) - river_x(y - 5)) / 10
    return np.abs(x - river_x(y)) / np.sqrt(1 + s * s)


def road_d(x, y):
    s = (road_x(y + 2) - road_x(y - 2)) / 4
    return np.abs(x - road_x(y)) / np.sqrt(1 + s * s)


def village(x, y):
    """1 in the village, 0 in the fields."""
    return smooth(1.15, 0.8, np.hypot((x - VILLAGE[0]) / 78, (y - VILLAGE[1]) / 120) + 0.25 * (fbm(x / 30, y / 30, 3, 5) - 0.5))


def plots(x, y):
    """Fields: distance to the next earth bank (m), a random number of the plot, and its row direction."""
    wx, wy = x + 16 * (noise(x / 90, y / 90, 3) - 0.5), y + 16 * (noise(x / 85, y / 85, 4) - 0.5)
    a = 0.22
    u, v = wx * math.cos(a) + wy * math.sin(a), -wx * math.sin(a) + wy * math.cos(a)
    row = np.floor(v / 27)
    w = 34 + 26 * _hash(row, row * 0 + 3, 7)
    q = u / w + 0.61 * row
    col = np.floor(q)
    d = np.minimum(np.minimum(q - col, col + 1 - q) * w, np.minimum(v / 27 - row, row + 1 - v / 27) * 27)
    return d, _hash(col, row, 21), _hash(col, row, 22)


def knoll(x, y):
    """The low hill from which the morning is seen."""
    return 25 * smooth(112, 14, np.hypot((x - 104) / 1.2, y + 258)) + 8 * smooth(170, 80, np.hypot((x - 190) / 1.4, y + 280))


def height(x, y):
    x, y = np.asarray(x, float), np.asarray(y, float)
    d, r = river_d(x, y), road_d(x, y)
    bund, pid, _ = plots(x, y)
    vil, k = village(x, y), knoll(x, y)
    field = smooth(74, 92, d) * (1 - vil) * smooth(9, 13, r) * smooth(1.5, 0.2, k)
    h = 2.0 + 0.5 * (fbm(x / 260, y / 260, 3, 1) - 0.5) + 0.35 * smooth(90, 600, d)
    h = h + field * ((0.22 * (pid - 0.5)) + 0.36 * np.exp(-((bund / 0.42) ** 4)) + 0.04 * (fbm(x / 3.1, y / 3.1, 3, 8) - 0.5))
    h = h + vil * (0.85 + 0.25 * (fbm(x / 14, y / 14, 3, 9) - 0.5))
    h = h + (1 - field) * 0.10 * (fbm(x / 2.3, y / 2.3, 3, 13) - 0.5)
    # The bank of the river, and its bed.
    h = h + 0.9 * np.exp(-(((d - 80) / 9) ** 2))
    h = np.where(d < 84, np.minimum(h, -3.6 + 6.6 * smooth(50, 80, d + 5 * (fbm(x / 22, y / 22, 3, 15) - 0.5))), h)
    # The road on its embankment.
    top = 3.75 + 0.15 * np.sin(y / 160)
    h = np.where(r < 12, np.maximum(h, h + (top - h) * smooth(8.5, 3.4, r)), h)
    return h + k * (1 + 0.16 * (fbm(x / 34, y / 34, 4, 17) - 0.5))


# ---------------------------------------------------------------- materials
def image(path, colour=True):
    im = bpy.data.images.load(path, check_existing=True)
    im.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    return im


class Nodes:
    """A short way to write node trees."""
    def __init__(self, tree): self.t = tree
    def __call__(self, kind, inputs=None, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items(): setattr(n, k, v)
        for k, v in (inputs or {}).items():
            s = n.inputs[k]
            if isinstance(v, bpy.types.NodeSocket): self.t.links.new(v, s)
            elif isinstance(v, bpy.types.Node): self.t.links.new(v.outputs[0], s)
            else: s.default_value = v
        return n
    def mix(self, f, a, b, kind="MIX"):
        n = self.t.nodes.new("ShaderNodeMix"); n.data_type = "RGBA"; n.blend_type = kind; n.clamp_factor = True
        for i, v in ((0, f), (6, a), (7, b)):
            s = n.inputs[i]
            if isinstance(v, bpy.types.NodeSocket): self.t.links.new(v, s)
            elif isinstance(v, (int, float)): s.default_value = v
            else: s.default_value = (*v, 1) if len(v) == 3 else v
        return n.outputs[2]
    def math(self, op, a, b=0.0, c=0.0):
        n = self.t.nodes.new("ShaderNodeMath"); n.operation = op
        for i, v in enumerate((a, b, c)):
            if isinstance(v, bpy.types.NodeSocket): self.t.links.new(v, n.inputs[i])
            else: n.inputs[i].default_value = v
        return n.outputs[0]


def material(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    n = Nodes(t); out = n("ShaderNodeOutputMaterial")
    return m, n, lambda shader: t.links.new(shader.outputs[0], out.inputs[0])


def textured(n, name, scale, coord, box=False):
    """Colour, roughness and normal of a ground texture, repeated at `scale` metres; a second, turned copy hides the repeat."""
    base = f"{SRC}/ph/textures/{name}"
    def one(kind, colour, s, rot):
        mp = n("ShaderNodeMapping", {"Vector": coord, "Scale": (1 / s,) * 3, "Rotation": (0, 0, rot)})
        return n("ShaderNodeTexImage", {"Vector": mp}, image=image(f"{base}_{kind}.jpg", colour), projection="BOX" if box else "FLAT", **({"projection_blend": 0.2} if box else {})).outputs[0]
    f = n("ShaderNodeTexNoise", {"Vector": coord, "Scale": 0.09, "Detail": 3.0}).outputs[0]
    f = n("ShaderNodeMapRange", {"Value": f, 1: 0.42, 2: 0.58}).outputs[0]
    col = n.mix(f, one("Diffuse", True, scale, 0.0), one("Diffuse", True, scale * 1.37, 1.1))
    return col, one("Rough", False, scale, 0.0), one("nor_gl", False, scale, 0.0)


def ground_material():
    m, n, out = material("ground")
    co = n("ShaderNodeNewGeometry").outputs["Position"]
    at = lambda k: n("ShaderNodeAttribute", attribute_name=k)
    w, f = at("cover"), at("field")                      # cover: grass, crop, road / field: tint, wet, far
    sep = n("ShaderNodeSeparateColor", {"Color": w.outputs["Color"]}); grass, crop, road = sep.outputs
    sf = n("ShaderNodeSeparateColor", {"Color": f.outputs["Color"]}); tint, wet, far = sf.outputs
    mud, mudR, mudN = textured(n, "brown_mud_02", 3.2, co); soil, soilR, soilN = textured(n, "farm_soil", 2.6, co)
    gr, grR, grN = textured(n, "leafy_grass", 2.4, co); thin, thinR, thinN = textured(n, "sparse_grass", 3.0, co); tar, tarR, tarN = textured(n, "asphalt_02", 3.4, co)
    big = n("ShaderNodeTexNoise", {"Vector": co, "Scale": 0.035, "Detail": 5.0, "Roughness": 0.6}).outputs[0]
    g = n.mix(n("ShaderNodeMapRange", {"Value": big, 1: 0.40, 2: 0.62}).outputs[0], gr, thin)
    g = n.mix(1.0, g, n.mix(big, (0.50, 0.68, 0.34), (0.82, 0.94, 0.52)), "MULTIPLY")
    earth = n.mix(n("ShaderNodeMapRange", {"Value": big, 1: 0.44, 2: 0.58}).outputs[0], mud, soil)
    # Crops from far away: the colour of the plot over the soil between the rows.
    ramp = n("ShaderNodeValToRGB", {"Fac": tint}); r = ramp.color_ramp
    stops = [(0.0, (0.085, 0.135, 0.030)), (0.34, (0.130, 0.180, 0.042)), (0.58, (0.200, 0.205, 0.062)), (0.72, (0.270, 0.220, 0.090)), (0.80, (0.135, 0.098, 0.062)), (1.0, (0.165, 0.122, 0.078))]
    r.elements[0].position, r.elements[0].color = stops[0][0], (*stops[0][1], 1); r.elements[1].position, r.elements[1].color = stops[-1][0], (*stops[-1][1], 1)
    for p, c in stops[1:-1]: e = r.elements.new(p); e.color = (*c, 1)
    fine = n("ShaderNodeTexNoise", {"Vector": co, "Scale": 0.55, "Detail": 6.0, "Roughness": 0.7}).outputs[0]
    plant = n.mix(1.0, ramp.outputs[0], n.mix(fine, (0.45, 0.45, 0.45), (1.5, 1.5, 1.5)), "MULTIPLY")
    c = n.mix(grass, earth, g); c = n.mix(crop, c, n.mix(n.math("MULTIPLY", far, 0.92), earth, plant))
    c = n.mix(n.math("MULTIPLY", wet, 0.55), c, (0.030, 0.026, 0.018)); worn = n("ShaderNodeTexNoise", {"Vector": co, "Scale": 0.6, "Detail": 6.0}).outputs[0]
    lane = n.mix(n("ShaderNodeMapRange", {"Value": worn, 1: 0.52, 2: 0.70}).outputs[0], tar, n.mix(0.5, soil, (0.24, 0.20, 0.15)))
    c = n.mix(road, c, lane)
    rough = n.math("SUBTRACT", 0.92, n.math("MULTIPLY", wet, 0.74))
    nm = n("ShaderNodeNormalMap", {"Color": n.mix(road, n.mix(grass, soilN, grN), tarN), "Strength": 0.9})
    out(n("ShaderNodeBsdfPrincipled", {"Base Color": c, "Roughness": rough, "Normal": nm, "Specular IOR Level": 0.35}))
    return m


def hill_material():
    """Forest on the far hills: crowns as a bump, in the colours of mixed broadleaf forest."""
    m, n, out = material("hills"); co = n("ShaderNodeNewGeometry").outputs["Position"]
    crown = n("ShaderNodeTexVoronoi", {"Vector": co, "Scale": 0.045}).outputs[0]; big = n("ShaderNodeTexNoise", {"Vector": co, "Scale": 0.0016, "Detail": 6.0}).outputs[0]
    c = n.mix(big, (0.020, 0.040, 0.012), (0.066, 0.088, 0.026)); c = n.mix(1.0, c, n.mix(crown, (1.5, 1.5, 1.4), (0.35, 0.4, 0.4)), "MULTIPLY")
    b = n("ShaderNodeBump", {"Height": crown, "Strength": 1.0, "Distance": 9.0}); b.invert = True
    out(n("ShaderNodeBsdfPrincipled", {"Base Color": c, "Roughness": 0.95, "Normal": b, "Specular IOR Level": 0.1}))
    return m


def simple(name, tex=None, scale=1.0, tint=(1, 1, 1), rough=None, metal=0.0, object_tint=False, bump=1.0):
    m, n, out = material(name)
    if tex:
        co = n("ShaderNodeTexCoord").outputs["Object"]; c, r, nn = textured(n, tex, scale, co, box=True)
        c = n.mix(1.0, c, tint, "MULTIPLY"); r = r if rough is None else rough
        nm = n("ShaderNodeNormalMap", {"Color": nn, "Strength": bump})
    else: c, r, nm = (*tint, 1), rough or 0.6, None
    if object_tint:
        info = n("ShaderNodeObjectInfo").outputs["Color"]; c = n.mix(1.0, c if not isinstance(c, tuple) else c[:3], info, "MULTIPLY")
    out(n("ShaderNodeBsdfPrincipled", {"Base Color": c, "Roughness": r, "Metallic": metal, **({"Normal": nm} if nm else {})}))
    return m


# ---------------------------------------------------------------- meshes
def mesh_object(name, v, f, mat=None, smooth_shade=False, coll=None):
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.update()
    if mat:
        for x in (mat if isinstance(mat, list) else [mat]): me.materials.append(x)
    if smooth_shade: me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    o = bpy.data.objects.new(name, me); (coll or bpy.context.scene.collection).objects.link(o); return o


def grid(name, xs, ys, zf, mat, attrs=None):
    nx, ny = len(xs), len(ys); X, Y = np.meshgrid(xs, ys); Z = zf(X, Y)
    me = bpy.data.meshes.new(name); me.vertices.add(nx * ny); me.vertices.foreach_set("co", np.stack([X, Y, Z], -1).astype(np.float32).ravel())
    a = (np.arange(ny - 1)[:, None] * nx + np.arange(nx - 1)).ravel(); idx = np.stack([a, a + 1, a + nx + 1, a + nx], 1); n = len(idx)
    me.loops.add(n * 4); me.loops.foreach_set("vertex_index", idx.ravel().astype(np.int32)); me.polygons.add(n)
    me.polygons.foreach_set("loop_start", np.arange(0, n * 4, 4, dtype=np.int32)); me.polygons.foreach_set("use_smooth", np.ones(n, bool)); me.update(calc_edges=True)
    for k, fn in (attrs or {}).items():
        c = np.ones((nx * ny, 4), np.float32); c[:, :3] = np.stack([np.broadcast_to(q, X.shape) for q in fn(X, Y, Z)], -1).reshape(-1, 3)
        me.color_attributes.new(k, "FLOAT_COLOR", "POINT").data.foreach_set("color", c.ravel())
    me.materials.append(mat); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def cover(X, Y, Z):
    """Grass, crop and road at a point."""
    d, r = river_d(X, Y), road_d(X, Y); bund, pid, _ = plots(X, Y); vil, k = village(X, Y), knoll(X, Y)
    field = smooth(84, 96, d) * (1 - vil) * smooth(9, 12, r) * smooth(1.2, 0.2, k); crop = field * smooth(0.5, 0.85, bund)
    grass = np.clip((1 - field) * (0.55 + 0.45 * smooth(0.36, 0.52, fbm(X / 11, Y / 11, 4, 31))) + field * smooth(0.8, 0.4, bund) * 0.85 + smooth(0.5, 4, k), 0, 1)
    grass = grass * smooth(66, 80, d) * smooth(2.7, 3.6, r) * (1 - 0.22 * vil)
    return grass, crop, smooth(2.75, 2.45, r + 0.25 * (fbm(X / 1.6, Y / 1.6, 3, 33) - 0.5))


def field_attr(X, Y, Z):
    bund, pid, p2 = plots(X, Y); d = river_d(X, Y); _, crop, _ = cover(X, Y, Z)
    wet = np.clip(crop * (p2 > 0.62) * (pid > 0.72) * 0.9 + smooth(74, 60, d) * 0.8, 0, 1)
    return pid, wet, smooth(60, 170, np.hypot(X - 60, Y + 40)) * 0.6 + 0.4


# ---------------------------------------------------------------- instancing
def points(name, pos, rot, scl, idx, collection, tilt=None):
    """Instances of a collection's objects at points (geometry nodes): turn about z, scale and which object."""
    me = bpy.data.meshes.new(name); n = len(pos); me.vertices.add(n); me.vertices.foreach_set("co", np.asarray(pos, np.float32).ravel())
    rr = np.zeros((n, 3), np.float32); rr[:, 2] = rot
    if tilt is not None: rr[:, 0] = tilt
    me.attributes.new("rr", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", rr.ravel())
    ss = np.asarray(scl, np.float32); ss = np.repeat(ss[:, None], 3, 1) if ss.ndim == 1 else ss
    me.attributes.new("ss", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", ss.ravel()); me.attributes.new("ii", "INT", "POINT").data.foreach_set("value", np.asarray(idx, np.int32))
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    g = bpy.data.node_groups.new(name, "GeometryNodeTree"); g.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry"); g.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    q = Nodes(g); i, e = g.nodes.new("NodeGroupInput"), g.nodes.new("NodeGroupOutput"); named = lambda k, t: q("GeometryNodeInputNamedAttribute", {"Name": k}, data_type=t).outputs[0]
    c = q("GeometryNodeCollectionInfo", {"Collection": collection, "Separate Children": True, "Reset Children": True})
    w = q("GeometryNodeInstanceOnPoints", {"Points": i.outputs[0], "Instance": c.outputs[0], "Pick Instance": True, "Instance Index": named("ii", "INT"), "Rotation": named("rr", "FLOAT_VECTOR"), "Scale": named("ss", "FLOAT_VECTOR")})
    g.links.new(w.outputs[0], e.inputs[0]); o.modifiers.new("i", "NODES").node_group = g
    return o


def library(asset, keep, name):
    """Objects of a downloaded model as a collection that is only instanced. `keep`: a test on the object's name."""
    with bpy.data.libraries.load(f"{SRC}/ph/models/{asset}/{asset}.blend") as (a, b): b.objects = [o for o in a.objects if keep(o)]
    c = bpy.data.collections.new(name)
    for o in sorted((o for o in b.objects if o and o.type == "MESH"), key=lambda o: o.name): o.parent = None; o.matrix_world = Matrix.Identity(4); c.objects.link(o)
    bpy.context.scene.collection.children.link(c); hide(c); return c


def hide(c):
    bpy.context.view_layer.update(); bpy.context.view_layer.layer_collection.children[c.name].exclude = True


def leaves_translucent():
    """Leaves let light through; the downloaded materials keep their textures."""
    for m in bpy.data.materials:
        if not m.use_nodes or not any(k in m.name for k in ("leaves", "shrub", "grass", "fern", "weed", "branches")): continue
        for b in [x for x in m.node_tree.nodes if x.type == "BSDF_PRINCIPLED"]:
            t = m.node_tree; col = b.inputs["Base Color"]; src = col.links[0].from_socket if col.links else None
            if not src: continue
            tr = t.nodes.new("ShaderNodeBsdfTranslucent"); mx = t.nodes.new("ShaderNodeMixShader"); mx.inputs[0].default_value = 0.38; hs = t.nodes.new("ShaderNodeHueSaturation"); hs.inputs["Saturation"].default_value = 1.15; hs.inputs["Value"].default_value = 1.35
            t.links.new(src, hs.inputs["Color"]); t.links.new(hs.outputs[0], tr.inputs[0]); outs = [l.to_socket for l in b.outputs[0].links]; alpha = b.inputs["Alpha"].links[0].from_socket if b.inputs["Alpha"].links else None
            t.links.new(b.outputs[0], mx.inputs[1])
            if alpha:
                tp = t.nodes.new("ShaderNodeBsdfTransparent"); m2 = t.nodes.new("ShaderNodeMixShader"); t.links.new(alpha, m2.inputs[0]); t.links.new(tp.outputs[0], m2.inputs[1]); t.links.new(tr.outputs[0], m2.inputs[2]); t.links.new(m2.outputs[0], mx.inputs[2])
            else: t.links.new(tr.outputs[0], mx.inputs[2])
            for s in outs: t.links.new(mx.outputs[0], s)


def palm(name, seed, mats, coll):
    """An areca palm: a thin ringed stem and a crown of feathered leaves."""
    r = np.random.default_rng(seed); H = r.uniform(8.5, 13); v, f, mi = [], [], []; lean = r.uniform(-0.04, 0.04, 2); n = 26
    c = lambda t: np.array([lean[0] * H * t * t, lean[1] * H * t * t, H * t])
    for i in range(n + 1):
        t = i / n; rad = 0.075 * (1.25 - 0.45 * t) * (1 + 0.07 * (i % 2))
        for k in range(9): a = 2 * math.pi * k / 9; v.append(c(t) + [rad * math.cos(a), rad * math.sin(a), 0])
    for i in range(n):
        for k in range(9): a, b = i * 9 + k, i * 9 + (k + 1) % 9; f.append((a, b, b + 9, a + 9)); mi.append(0)
    top = c(1.0)
    for k in range(11):
        a = 2 * math.pi * k / 11 + r.uniform(-0.2, 0.2); up = r.uniform(0.15, 1.25); L = r.uniform(1.7, 2.3); d = np.array([math.cos(a), math.sin(a), 0]); side = np.array([-math.sin(a), math.cos(a), 0]); prev = None
        for i in range(34):
            s = (i + 1) / 34; e = up - 1.55 * s * s; p = top + d * L * (s * math.cos(0.5 * up) + 0.0) + np.array([0, 0, L * (0.75 * up * s - 0.72 * s * s)]); tang = d * math.cos(e) + np.array([0, 0, math.sin(e)])
            for sg in (-1, 1):
                ll = 0.52 * math.sin(math.pi * min(1, 0.12 + 0.86 * s)) * r.uniform(0.85, 1.1); tip = p + side * sg * ll * 0.80 + tang * ll * 0.45 - np.array([0, 0, ll * 0.42]); w = tang * 0.026; q = len(v)
                v += [p - w, p + w, 0.5 * (p + tip) + w * 1.2 + [0, 0, ll * 0.06], tip, 0.5 * (p + tip) - w * 1.2 + [0, 0, ll * 0.06]]; f.append((q, q + 1, q + 2, q + 3, q + 4)); mi.append(1)
    o = mesh_object(name, v, f, mats, True, coll); o.data.polygons.foreach_set("material_index", np.array(mi, np.int32)); return o


def corrugated(L, W, rise, over, pitch=0.076, depth=0.012):
    """One side of a corrugated roof: from the ridge down, waves along the ridge."""
    n = int((L + 2 * over) / pitch * 4); s = math.hypot(W / 2 + over, rise * (W / 2 + over) / (W / 2)); ux, uz = (W / 2 + over) / s, -rise * (W / 2 + over) / (W / 2) / s; v, f = [], []
    for i in range(n + 1):
        x = -L / 2 - over + (L + 2 * over) * i / n; w = depth * math.sin(2 * math.pi * x / pitch)
        for t in (0, 0.5, 1): v.append((x, t * s * ux - w * uz, t * s * uz + w * ux))
    for i in range(n):
        for k in range(2): a = i * 3 + k; f.append((a, a + 1, a + 4, a + 3))
    return v, f


def house(i, at, turn, M, coll, kind):
    """A village house: plinth, plastered walls with door and windows, veranda on posts, a roof of corrugated sheet or tiles."""
    r = np.random.default_rng(100 + i); L, W, H = r.uniform(7.5, 11), r.uniform(5.0, 6.4), r.uniform(2.5, 2.9); ver = r.uniform(1.5, 2.1); rise = r.uniform(1.5, 1.9); parent = bpy.data.objects.new(f"house{i}", None); coll.objects.link(parent)
    parent.location = at; parent.rotation_euler = (0, 0, turn); V, F, I = [], [], []
    def box(x, y, z, a, b, c, m):
        q = len(V); V.extend([(x + sx * a / 2, y + sy * b / 2, z + sz * c) for sz in (0, 1) for sy in (-1, 1) for sx in (-1, 1)])
        for t in ((0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)): F.append(tuple(q + k for k in t)); I.append(m)
    box(0, -ver / 2, -1.2, L + 0.5, W + ver + 0.5, 1.2 + 0.45, 1); box(0, 0, 0.45, L, W, H, 0)                # plinth, walls
    q = len(V); V.extend([(s * L / 2, y, 0.45 + H + z) for s in (-1, 1) for y, z in ((-W / 2, 0), (W / 2, 0), (0, rise))]); F.extend([(q, q + 2, q + 1), (q + 3, q + 4, q + 5)]); I.extend([0, 0])
    box(r.uniform(-1, 1), -W / 2 - 0.01, 0.45, 1.0, 0.06, 2.05, 2)                                              # door
    for x in (-L * 0.32, L * 0.32): box(x, -W / 2 - 0.01, 1.35, 1.15, 0.05, 1.15, 3); box(x, -W / 2 - 0.03, 1.28, 1.32, 0.09, 0.07, 1); box(x, -W / 2 - 0.035, 1.35, 0.05, 0.05, 1.15, 2)
    for s in (-1, 1): box(s * (L / 2 + 0.005), 0.2, 1.4, 0.05, 1.1, 1.05, 3)
    for k in range(4): box(-L / 2 + 0.15 + k * (L - 0.3) / 3, -W / 2 - ver + 0.15, 0.45, 0.13, 0.13, H - 0.30, 1)
    o = mesh_object(f"walls{i}", V, F, [M["wall"], M["plinth"], M["wood"], M["glass"]], False, coll); o.data.polygons.foreach_set("material_index", np.array(I, np.int32)); o.parent = parent
    o.color = (*[(0.93, 0.88, 0.76), (0.62, 0.76, 0.78), (0.90, 0.72, 0.46), (0.74, 0.82, 0.66), (0.90, 0.86, 0.82), (0.80, 0.60, 0.52)][i % 6], 1); z = 0.45 + H
    v, f = corrugated(L, W, rise, 0.55); tint = r.uniform(0.75, 1.05)
    for s in (1, -1):
        o = mesh_object(f"roof{i}{s}", [(x, s * y, zz) for x, y, zz in v], f if s > 0 else [g[::-1] for g in f], M[kind], kind == "sheet", coll); o.location = (0, 0, z + rise + 0.02); o.parent = parent; o.color = (tint, tint * r.uniform(0.94, 1), tint * r.uniform(0.9, 1), 1)
    v2, f2 = corrugated(L, 2 * ver, 0.55, 0.35); o = mesh_object(f"porch{i}", [(x, -y, zz) for x, y, zz in v2], [g[::-1] for g in f2], M["sheet"], True, coll); o.location = (0, -W / 2 + 0.05, z - 0.12); o.parent = parent; o.color = (tint, tint, tint, 1)
    o = mesh_object(f"ridge{i}", [(x, y, zz) for x in (-L / 2 - 0.57, L / 2 + 0.57) for y, zz in ((-0.18, -0.05), (0, 0.04), (0.18, -0.05))], [(0, 3, 4, 1), (1, 4, 5, 2)], M["sheet"], False, coll); o.location = (0, 0, z + rise + 0.03); o.parent = parent


def hills():
    """The far hills: heights of the Karbi and Meghalaya hills (Copernicus DEM GLO-30), set behind the film's valley."""
    Z = np.load(f"{SRC}/sat/hills.npy"); ny, nx = Z.shape; step = 60.0
    xs = (np.arange(nx) - nx / 2) * step; ys = 5200 + np.arange(ny) * step  # cells of about 56 x 62 m, drawn as 60 x 60
    k = lambda X, Y: smooth(5200, 7600, Y)
    z = Z - np.percentile(Z, 3)
    return grid("hills", xs, ys, lambda X, Y: z * k(X, Y) + 1.5 - 6 * (1 - smooth(5200, 5600, Y)), hill_material())


def build(low=False):
    """The whole valley. Returns the houses' places."""
    sc = bpy.context.scene; G = ground_material()
    att = {"cover": cover, "field": field_attr}
    a = np.arange(-260, 330.1, 1.0 if not low else 2.5); b = np.arange(-330, 620.1, 1.0 if not low else 2.5)
    grid("near", a, b, height, G, att)
    far = lambda X, Y: height(X, Y) - 0.6 * ((X > -258) & (X < 328) & (Y > -328) & (Y < 618))
    grid("far", np.arange(-5200, 5200.1, 13.0), np.arange(-900, 5900.1, 13.0), lambda X, Y: np.where((X > -245) & (X < 315) & (Y > -315) & (Y < 605), -8, far(X, Y)), G, att)
    grid("plain", np.arange(-16000, 16001, 200.0), np.arange(-900, 12000, 200.0), lambda X, Y: np.where((np.abs(X) < 5000) & (Y < 5700), -30, 1.2) + 0 * X, G, att)
    if os.path.exists(f"{SRC}/sat/hills.npy"): hills()

    trees = library("island_tree_01", lambda k: k == "island_tree_01_LOD1", "t1")
    for asset, obj in (("island_tree_02", "island_tree_02_LOD1"), ("island_tree_03", None), ("tree_small_02", None)):
        with bpy.data.libraries.load(f"{SRC}/ph/models/{asset}/{asset}.blend") as (x, y): y.objects = [obj] if obj else [o for o in x.objects if o.endswith("_LOD1") and not any(q in o for q in ("leaves", "branches"))][:1]
        for o in y.objects: o.parent = None; o.matrix_world = Matrix.Identity(4); trees.objects.link(o)
    nT = len(trees.objects); print("TREES", [(o.name, len(o.data.polygons), [round(q, 1) for q in o.dimensions]) for o in trees.objects])
    bark = simple("palm bark", None, tint=(0.23, 0.20, 0.16), rough=0.9); fm, n, out = material("palm leaf"); c = n.mix(n("ShaderNodeObjectInfo").outputs["Random"], (0.060, 0.115, 0.022), (0.115, 0.155, 0.032))
    out(n("ShaderNodeMixShader", {0: 0.35, 1: n("ShaderNodeBsdfPrincipled", {"Base Color": c, "Roughness": 0.45}), 2: n("ShaderNodeBsdfTranslucent", {"Color": c})}))
    palms = bpy.data.collections.new("palms"); sc.collection.children.link(palms); [palm(f"palm{i}", i, [bark, fm], palms) for i in range(4)]; hide(palms)
    bush = library("shrub_02", lambda k: k.endswith("LOD2"), "bush"); pach = library("pachira_aquatica_01", lambda k: "leaves" in k, "pach")
    grassC = library("grass_medium_02", lambda k: k in tuple(f"grass_medium_02_{q}" for q in "abcde"), "tuft"); weeds = library("shrub_04", lambda k: k.endswith("LOD2"), "weeds")
    leaves_translucent()

    # Houses along the road.
    M = {"wall": simple("wall", "painted_plaster_wall", 3.0, object_tint=True), "plinth": simple("plinth", "dirty_concrete", 2.2, (0.85, 0.82, 0.78)), "wood": simple("door", None, tint=(0.12, 0.075, 0.045), rough=0.55), "glass": simple("window", None, tint=(0.012, 0.014, 0.016), rough=0.12),
         "sheet": simple("sheet", "corrugated_iron_02", 2.4, (1.0, 1.0, 1.0), metal=0.35, object_tint=True, bump=0.4), "tiles": simple("tiles", "clay_roof_tiles_02", 1.9, (1.0, 0.85, 0.8), object_tint=True)}
    col = bpy.data.collections.new("houses"); sc.collection.children.link(col); places = []
    for i in range(46):
        y = -14 + i // 2 * 10.6 + RNG.uniform(-1.6, 1.6); side = 1 if i % 2 else -1; x = float(road_x(y)) + side * RNG.uniform(13, 17) * (1 + 1.25 * (RNG.random() < 0.33)); s = float(road_x(y + 2) - road_x(y - 2)) / 4
        if any(math.hypot(x - p[0], y - p[1]) < 13.5 for p in places) or float(river_d(x, y)) < 100: continue
        z = float(height(x, y)); z = max(z, 2.7); places.append((x, y)); house(i, (x, y, z), math.atan2(1, s) + (math.pi if side < 0 else 0) + math.pi + RNG.uniform(-0.12, 0.12), M, col, "tiles" if RNG.random() < 0.22 else "sheet")
    P = np.array(places)

    # Trees: around the houses, along the river, in groves on the plain, on the knoll.
    def clear(x, y, r): return (road_d(x, y) > 6) & (np.hypot(x - 26, y + 52) > 17) & ~((y < 0) & (np.abs(x - 30) < 9)) & (np.min(np.hypot(x[:, None] - P[:, 0], y[:, None] - P[:, 1]), 1) > r)
    def put(name, x, y, s, coll, n, sink=0.1, zs=None, tilt=None):
        z = height(x, y) - sink; sc3 = np.stack([s, s, s * (zs if zs is not None else 1)], 1); points(name, np.stack([x, y, z], 1), RNG.uniform(0, 6.28, len(x)), sc3, RNG.integers(0, n, len(x)), coll, tilt)
    x, y = RNG.uniform(-30, 160, 2600), RNG.uniform(-60, 270, 2600); k = (village(x, y) > 0.35) & clear(x, y, 7.6); x, y = x[k][:380], y[k][:380]; put("village trees", x, y, RNG.uniform(1.3, 2.3, len(x)), trees, nT, 0.25)
    x, y = RNG.uniform(-30, 160, 3000), RNG.uniform(-60, 280, 3000); k = (village(x, y) > 0.3) & clear(x, y, 6.2); x, y = x[k][:300], y[k][:300]; put("village palms", x, y, RNG.uniform(0.85, 1.15, len(x)), palms, 4)
    x, y = RNG.uniform(-30, 160, 9000), RNG.uniform(-60, 280, 9000); k = (village(x, y) > 0.3) & clear(x, y, 5.4); x, y = x[k][:1500], y[k][:1500]; put("village bushes", x, y, RNG.uniform(0.9, 1.9, len(x)), bush, len(bush.objects), 0.05); x, y = x[::2] + 1.1, y[::2] + 0.7; k = clear(x, y, 5.6); put("village plants", x[k], y[k], RNG.uniform(1.2, 2.0, k.sum()), pach, len(pach.objects), 0.05)
    N = 90000; x, y = RNG.uniform(-3600, 3600, N), RNG.uniform(-420, 5400, N); d = river_d(x, y); grove = smooth(0.54, 0.64, fbm(x / 260, y / 240, 4, 41)); bank = smooth(120, 96, d) * smooth(84, 92, d) * smooth(0.45, 0.6, noise(x / 60, y / 60, 43)); bund, _, _ = plots(x, y)
    hedge = (bund < 1.2) * (0.10 + 0.5 * smooth(0.52, 0.66, noise(x / 120, y / 120, 44))); open_ = np.hypot(x - 40, y + 60) > 70; keep = (RNG.random(N) < np.maximum(np.maximum(grove, bank * 0.8), hedge)) & (d > 86) & (village(x, y) < 0.1) & (knoll(x, y) < 0.5) & (road_d(x, y) > 8) & open_
    x, y = x[keep], y[keep]; s = RNG.uniform(1.5, 2.9, len(x)); put("plain trees", x, y, s, trees, nT, 0.3)
    k = RNG.random(len(x)) < 0.16; put("plain palms", x[k] + 3, y[k] + 2, RNG.uniform(0.9, 1.3, k.sum()), palms, 4)
    x, y = RNG.uniform(60, 330, 900), RNG.uniform(-330, -130, 900); k = (knoll(x, y) > 3) & (np.hypot(x - 100, y + 246) > 16) & (RNG.random(900) < 0.22) & ~((np.abs(x - 78) < 26) & (y > -246)); x, y = x[k], y[k]; put("knoll trees", x, y, RNG.uniform(1.0, 1.9, len(x)), trees, nT, 0.2)

    # Poles and wires along the road.
    pole = simple("pole", "dirty_concrete", 1.2, (0.9, 0.88, 0.84)); wire = simple("wire", None, tint=(0.02, 0.02, 0.02), rough=0.5); tops = []
    for k in range(-9, 22):
        y = k * 31.0; x = float(road_x(y)) - 4.9; z = float(height(x, y)); V, F = [], []
        for zz, w in ((-0.5, 0.17), (8.2, 0.10)): V += [(sx * w, sy * w * 0.7, zz) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        F = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]; q = 8; V += [(sx * 0.75, sy * 0.05, 7.75 + sz * 0.1) for sz in (0, 1) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; F += [(q, q + 1, q + 5, q + 4), (q + 1, q + 2, q + 6, q + 5), (q + 2, q + 3, q + 7, q + 6), (q + 3, q, q + 4, q + 7), (q + 4, q + 5, q + 6, q + 7), (q + 3, q + 2, q + 1, q)]
        o = mesh_object(f"pole{k}", V, F, pole); o.location = (x, y, z); o.rotation_euler = (RNG.uniform(-0.02, 0.02), RNG.uniform(-0.025, 0.025), math.atan2(-(float(road_x(y + 2)) - float(road_x(y - 2))) / 4, 1)); tops.append(o)
    bpy.context.view_layer.update(); cu = bpy.data.curves.new("wires", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = 0.011; cu.materials.append(wire)
    for a0, b0 in zip(tops, tops[1:]):
        for dx in (-0.68, 0.0, 0.68):
            p, q = a0.matrix_world @ Vector((dx, 0, 7.95)), b0.matrix_world @ Vector((dx, 0, 7.95)); s = cu.splines.new("POLY"); s.points.add(14)
            for i in range(15): t = i / 14; w = p.lerp(q, t); s.points[i].co = (w.x, w.y, w.z - 0.75 * 4 * t * (1 - t), 1)
    sc.collection.objects.link(bpy.data.objects.new("wires", cu))
    return {"tree": trees, "palm": palms, "grass": grassC, "weeds": weeds, "bush": bush, "P": P}


def verges(lib, eye, look, fov=0.95, count=700000, reach=420.0):
    """Tufts on the earth banks between fields, the road's embankment and the river's bank, where the meadow ends."""
    e, d = np.array(eye[:2]), np.array(look[:2]) - np.array(eye[:2]); a0 = math.atan2(d[1], d[0]); r = reach * np.sqrt(RNG.random(count)); a = a0 + RNG.uniform(-fov, fov, count); x, y = e[0] + r * np.cos(a), e[1] + r * np.sin(a)
    g, crop, road = cover(x, y, 0); k = (r > 45) & (RNG.random(count) < g) & (g > 0.25) & (road < 0.05) & (crop < 0.5) & (river_d(x, y) > 79) & (knoll(x, y) < 12) & (np.min(np.hypot(x[:, None] - lib["P"][:, 0], y[:, None] - lib["P"][:, 1]), 1) > 5.2); x, y, r = x[k], y[k], r[k]
    s = RNG.uniform(1.1, 2.2, len(x)) * (1 + 0.8 * smooth(80, 420, r)); points("verges", np.stack([x, y, height(x, y) - 0.04], 1), RNG.uniform(0, 6.28, len(x)), np.stack([s, s, s * 0.8], 1), RNG.integers(0, len(lib["grass"].objects), len(x)), lib["grass"]); print("VERGES", len(x))


def frame_trees(lib, eye, look, places):
    """Trees and bushes that frame a picture: (right of the axis m, ahead m, kind, size)."""
    e, l = np.array(eye[:2]), np.array(look[:2]); f = (l - e) / np.linalg.norm(l - e); r = np.array([f[1], -f[0]])
    for k, (a, b, kind, s) in enumerate(places): p = e + r * a + f * b; points(f"frame{k}", [[p[0], p[1], float(height(p[0], p[1])) - 0.15]], [1.3 * k], [s], [k % len(lib[kind].objects)], lib[kind])


def meadow(lib, eye, look, reach=55.0, count=240000, fov=1.0):
    """Grass, weeds and rows of rice around one camera: real blades where they can be seen."""
    e, d = np.array(eye[:2]), np.array(look[:2]) - np.array(eye[:2]); a0 = math.atan2(d[1], d[0]); n = count
    r = reach * RNG.random(n) ** 0.62 + 0.8; a = a0 + RNG.uniform(-fov, fov, n); x, y = e[0] + r * np.cos(a), e[1] + r * np.sin(a); g, crop, road = cover(x, y, 0)
    k = (RNG.random(n) < g * 0.95) & (road < 0.05) & (crop < 0.3) & (river_d(x, y) > 80) & (np.min(np.hypot(x[:, None] - lib["P"][:, 0], y[:, None] - lib["P"][:, 1]), 1) > 5.2); x1, y1, r1 = x[k], y[k], r[k]
    s = RNG.uniform(0.6, 1.5, len(x1)) * (1 + 0.7 * smooth(12, 55, r1)) * (0.45 + 1.1 * fbm(x1 / 7, y1 / 7, 3, 51)); points("grass", np.stack([x1, y1, height(x1, y1) - 0.02], 1), RNG.uniform(0, 6.28, len(x1)), s, RNG.integers(0, len(lib["grass"].objects), len(x1)), lib["grass"])
    k = RNG.random(len(x1)) < 0.006; x2, y2 = x1[k], y1[k]; points("weeds", np.stack([x2, y2, height(x2, y2) - 0.01], 1), RNG.uniform(0, 6.28, len(x2)), RNG.uniform(0.7, 1.5, len(x2)), RNG.integers(0, len(lib["weeds"].objects), len(x2)), lib["weeds"])
    # Rice in rows, in the plots that carry it.
    R = min(reach * 2.6, 150); gx, gy = np.meshgrid(np.arange(-R, R, 0.30), np.arange(-R, R, 0.24)); gx, gy = gx.ravel(), gy.ravel(); c, s = math.cos(0.22), math.sin(0.22); x, y = e[0] + gx * c - gy * s, e[1] + gx * s + gy * c
    q = np.arctan2(y - e[1], x - e[0]) - a0; q = np.abs((q + np.pi) % (2 * np.pi) - np.pi); k = (np.hypot(gx, gy) < R) & (q < fov) & (np.hypot(gx, gy) > 1.5); x, y = x[k], y[k]; _, crop, _ = cover(x, y, 0); _, pid, p2 = plots(x, y); k = (crop > 0.9) & (pid < 0.72); dd = np.hypot(x - e[0], y - e[1]); k &= RNG.random(len(x)) < np.clip(38 / np.maximum(dd, 1), 0.10, 1); x, y, pid, dd = x[k], y[k], pid[k], dd[k]
    x, y = x + RNG.normal(0, 0.035, len(x)), y + RNG.normal(0, 0.035, len(y)); s = (0.95 + 0.75 * pid) * RNG.uniform(0.85, 1.15, len(x)) * (1 + 0.6 * smooth(38, 150, dd)); points("rice", np.stack([x, y, height(x, y) - 0.03], 1), RNG.uniform(0, 6.28, len(x)), np.stack([s * 0.62, s * 0.62, s * 1.25], 1), RNG.integers(0, len(lib["grass"].objects), len(x)), lib["grass"])
    print("MEADOW grass", len(x1), "rice", len(x))
