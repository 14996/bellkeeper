"""The Bellkeeper / 钟楼旅馆 — full building framework blockout.

Built head-lessly in Blender 5.3 from the game's real dimensions:
  X  width      ±22.1   (corridor + 4 room bays each side)
  Y  depth      ±11.2   (two rows of rooms around a 4.04 m corridor)
  Z  floors     -4.2 / 0 / 4.2 / 8.4 (4 storeys, 4.2 m each)
  stair wings   x 22.1..29.0 at both ends, U-stair halls
32 rooms (8 per floor), corridor walls, room doors, internal partitions,
U-stairs, open cutaway on the south side.

Outputs:
  framework_blockout.blend
  framework_framework.glb
  renders/framework_top.png
  renders/framework_persp.png
"""
import bpy
import math
import os
import time
from mathutils import Vector

ROOT = r"D:\桌面\钟楼旅馆\blender"
RENDERS = os.path.join(ROOT, "renders")
os.makedirs(RENDERS, exist_ok=True)

ROOM_X = [-13.2, -4.4, 4.4, 13.2]
ROOM_W = 8.6
ROOM_D = 9.2
ROOM_HW = ROOM_W / 2
FLOOR_YS = [-4.2, 0.0, 4.2, 8.4]
FLOOR_H = 4.2
WALL_H = 2.8
WALL_T = 0.18
CORR_HALF = 2.02
BUILDING_X = 22.1
STAIR_X1 = 29.0
STAIR_Z0 = -1.95
STAIR_Z1 = 9.0
PARZ = 5.12
PARZ_WORLD = 2.0 + PARZ       # 7.12 from centreline on each side


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.curves,
                  bpy.data.cameras, bpy.data.lights):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def material(name, color, rough=0.72, metallic=0.0, emission=None, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metallic
    if emission:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 2.4
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        try:
            m.surface_render_method = "DITHERED"
        except Exception:
            pass
    m.diffuse_color = (*color, alpha)
    return m


def box(name, center, size, mat, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=center)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = obj.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 1
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.materials.append(mat)
    return obj


def cylinder(name, center, radius, depth, mat, vertices=12):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius,
                                        depth=depth, location=center)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def look_at(obj, target):
    d = Vector(target) - obj.location
    obj.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def floor_text(name, body, location, size, mat, rot_z=0.0):
    curve = bpy.data.curves.new(name, "FONT")
    curve.body = body
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.size = size
    curve.extrude = 0.008
    obj = bpy.data.objects.new(name, curve)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = (0, 0, rot_z)
    obj.data.materials.append(mat)
    return obj


def area(name, loc, power, size, color):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = power
    data.shape = "DISK"
    data.size = size
    data.color = color
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    look_at(obj, (0, 0, 3.0))
    return obj


def add_room(floor_y, floor_idx, side, i):
    """One room shell; side +1 = north, -1 = south."""
    cx = ROOM_X[i]
    num = i + 1 if side > 0 else i + 5
    number = f"B{num:02d}" if floor_idx == 0 else f"{floor_idx}{num:02d}"
    y0 = side * 2.0
    yc = side * 6.6
    ypart = side * PARZ_WORLD
    yout = side * 11.2
    tag = f"f{floor_idx}_{number}"

    # floor slab
    box(f"{tag}_floor", (cx, yc, floor_y - 0.05), (ROOM_W, ROOM_D, 0.10), MAT_FLOOR)
    # side walls
    for sx in (-ROOM_HW, ROOM_HW):
        box(f"{tag}_side{sx:+.2f}", (cx + sx, yc, floor_y + WALL_H / 2),
            (WALL_T, ROOM_D, WALL_H), MAT_WALL)
    # outer wall (omit the south row for the cutaway)
    if side > 0:
        box(f"{tag}_outer", (cx, yout, floor_y + WALL_H / 2),
            (ROOM_W, WALL_T, WALL_H), MAT_WALL)
    else:
        box(f"{tag}_outer_curb", (cx, yout, floor_y + 0.10),
            (ROOM_W, WALL_T, 0.20), MAT_TRIM)
    # corridor front wall, door opening 1.3 m
    for sx in (-1, 1):
        box(f"{tag}_front{sx:+d}", (cx + sx * 2.475, y0 + side * 0.09,
             floor_y + WALL_H / 2), (3.65, WALL_T, WALL_H), MAT_WALL)
    box(f"{tag}_front_header", (cx, y0 + side * 0.09, floor_y + 2.49),
        (1.3, WALL_T, 0.62), MAT_WALL)
    # door leaf and frame on the corridor face
    box(f"{tag}_door", (cx, y0 + side * 0.20, floor_y + 1.08),
        (1.24, 0.06, 2.16), MAT_DOOR)
    for sx in (-0.69, 0.69):
        box(f"{tag}_frame{sx:+.2f}", (cx + sx, y0 + side * 0.25, floor_y + 1.14),
            (0.08, 0.10, 2.28), MAT_TRIM)
    box(f"{tag}_frame_top", (cx, y0 + side * 0.25, floor_y + 2.31),
        (1.50, 0.10, 0.10), MAT_TRIM)
    # room number plaque on the corridor side
    plaque = floor_text(f"{tag}_plaque", number, (cx, y0 + side * 0.27, floor_y + 2.56),
                        0.28, MAT_LABEL, rot_z=0.0)
    plaque.rotation_euler = (math.pi / 2 if side > 0 else -math.pi / 2, 0, 0)
    # internal partition at local z=5.12, door 1.3 m
    for sx in (-1, 1):
        box(f"{tag}_part{sx:+d}", (cx + sx * 2.475, ypart,
             floor_y + WALL_H / 2), (3.65, 0.16, WALL_H), MAT_WALL)
    box(f"{tag}_part_header", (cx, ypart, floor_y + 2.89),
        (1.3, 0.16, 0.62), MAT_WALL)
    box(f"{tag}_part_door", (cx, ypart, floor_y + 1.08),
        (1.28, 0.06, 2.16), MAT_DOOR)


def add_stair_wing(sign, floor_y, level_idx):
    """U-stair hall matching current game: one per end, +Y plan direction."""
    tag = f"stair_{'E' if sign > 0 else 'W'}_{level_idx}"
    x0 = BUILDING_X
    x1 = STAIR_X1
    # landing strips: entry and rear, plus half-landing above this level
    box(f"{tag}_entry", (sign * (x0 + x1) / 2, 0.0, floor_y - 0.05),
        (x1 - x0, 3.85, 0.10), MAT_STAIR_FLOOR)
    box(f"{tag}_rear", (sign * (x0 + x1) / 2, 8.62, floor_y - 0.05),
        (x1 - x0, 0.78, 0.10), MAT_STAIR_FLOOR)
    if floor_y < FLOOR_YS[-1]:
        box(f"{tag}_half", (sign * (x0 + x1) / 2, 7.82, floor_y + FLOOR_H / 2 - 0.05),
            (x1 - x0, 2.35, 0.10), MAT_STAIR_FLOOR)
        # outer flight: up from this floor to the half landing
        flight(f"{tag}_outer", sign, floor_y, floor_y + FLOOR_H / 2,
               25.7, 28.85, 10)
        # inner return: down from next-floor front to the half landing
        flight(f"{tag}_inner", sign, floor_y + FLOOR_H, floor_y + FLOOR_H / 2,
               22.3, 25.45, 10)
        # balustrades on the two open edges of the central stair slot
        rail_flight(f"{tag}_outer_rail", sign, floor_y, floor_y + FLOOR_H / 2,
                    25.68, 6.65)
        rail_flight(f"{tag}_inner_rail", sign, floor_y + FLOOR_H,
                    floor_y + FLOOR_H / 2, 25.47, 6.65)
        # slim wall handrails
        wall_rail(f"{tag}_outer_wallrail", sign, floor_y,
                  floor_y + FLOOR_H / 2, 28.78, 6.65)
        wall_rail(f"{tag}_inner_wallrail", sign, floor_y + FLOOR_H,
                  floor_y + FLOOR_H / 2, 22.32, 6.65)
    # low parapet walls so the cutaway still reads as a stair hall
    box(f"{tag}_outer_wall", (sign * (x1 + 0.09), 3.5, floor_y + 0.7),
        (0.18, STAIR_Z1 - STAIR_Z0, 1.4), MAT_WALL)
    for zz in (STAIR_Z0, STAIR_Z1):
        box(f"{tag}_side_wall{zz:+.2f}", (sign * (x0 + x1) / 2, zz, floor_y + 0.7),
            (x1 - x0, 0.18, 1.4), MAT_WALL)
    # 3F entry corner: horizontal guard rod tying the arriving stair
    # handrail (x25.47) into the outer wall (x28.92), mirrored on both ends.
    if abs(floor_y - FLOOR_YS[-1]) < 1e-6:
        rod_x0, rod_x1 = 25.47, 28.92
        box(f"{tag}_corner_rod", (sign * (rod_x0 + rod_x1) / 2, 1.9,
                                  floor_y + 1.02),
            (rod_x1 - rod_x0, 0.06, 0.06), MAT_TRIM)
        box(f"{tag}_corner_rod_drop", (sign * (rod_x1 - 0.04), 1.9,
                                       floor_y + 0.51),
            (0.07, 0.07, 1.02), MAT_TRIM)


def flight(tag, sign, base, top, xa, xb, steps):
    z0, z1 = 1.9, 6.65
    step = (z1 - z0) / steps
    rise = (top - base) / steps
    for i in range(steps):
        z = z0 + (i + 0.5) * step
        h = abs(rise) + 0.12
        zc = base + (i + 0.5) * rise + (0.06 if rise > 0 else -0.06)
        box(f"{tag}_step{i:02d}", (sign * (xa + xb) / 2, z, zc - h / 2),
            (xb - xa, step + 0.01, h), MAT_STAIR)
    # stringer underneath, one slim beam on each side
    for x in (xa + 0.08, xb - 0.08):
        zc = (base + top) / 2
        length = math.hypot(z1 - z0, top - base)
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(sign * x, (z0 + z1) / 2, zc - 0.18))
        obj = bpy.context.object
        obj.name = f"{tag}_stringer_{x:.2f}"
        obj.dimensions = (0.10, length, 0.12)
        ang = math.atan2(top - base, z1 - z0)
        obj.rotation_euler = (ang, 0, 0)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        obj.data.materials.append(MAT_TRIM)


def rail_flight(tag, sign, base, top, x, z1, height=1.02):
    """Balusters plus a sloped handrail along one open edge of a flight."""
    z0 = 1.9
    n_posts = 8
    for i in range(n_posts + 1):
        t = i / n_posts
        z = z0 + (z1 - z0) * t
        y = base + (top - base) * t
        box(f"{tag}_post{i:02d}", (sign * x, z, y + height / 2),
            (0.055, 0.055, height), MAT_TRIM)
    length = math.hypot(z1 - z0, top - base)
    ang = math.atan2(top - base, z1 - z0)
    rail = box(f"{tag}_hand", (sign * x, (z0 + z1) / 2,
                               (base + top) / 2 + height),
               (0.075, length, 0.07), MAT_TRIM)
    rail.rotation_euler = (ang, 0, 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    # second, lower rail for a denser balustrade silhouette
    rail2 = box(f"{tag}_mid", (sign * x, (z0 + z1) / 2,
                               (base + top) / 2 + height * 0.48),
                (0.05, length, 0.045), MAT_TRIM)
    rail2.rotation_euler = (ang, 0, 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)


def wall_rail(tag, sign, base, top, x, z1):
    """Slim handrail fixed to a stair wall; no floor posts."""
    z0 = 1.9
    length = math.hypot(z1 - z0, top - base)
    ang = math.atan2(top - base, z1 - z0)
    rail = box(f"{tag}_hand", (sign * x, (z0 + z1) / 2,
                               (base + top) / 2 + 0.98),
               (0.055, length, 0.055), MAT_TRIM)
    rail.rotation_euler = (ang, 0, 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    for i in (0, 4, 8):
        t = i / 8
        z = z0 + (z1 - z0) * t
        y = base + (top - base) * t
        box(f"{tag}_bracket{i:02d}", (sign * x, z, y + 0.94),
            (0.10, 0.055, 0.055), MAT_TRIM)


def build():
    start = time.time()
    reset_scene()
    scene = bpy.context.scene

    global MAT_FLOOR, MAT_STAIR_FLOOR, MAT_WALL, MAT_TRIM, MAT_DOOR, MAT_STAIR, MAT_LABEL
    MAT_FLOOR = material("floor_concrete", (0.32, 0.29, 0.25), 0.78)
    MAT_STAIR_FLOOR = material("stair_landing", (0.40, 0.33, 0.22), 0.72)
    MAT_WALL = material("wall_plaster", (0.60, 0.52, 0.39), 0.9)
    MAT_TRIM = material("trim_bronze", (0.44, 0.30, 0.15), 0.45, 0.4)
    MAT_DOOR = material("door_dark_oak", (0.18, 0.09, 0.045), 0.55)
    MAT_STAIR = material("stair_oak", (0.31, 0.17, 0.08), 0.58)
    MAT_LABEL = material("label_warm", (0.95, 0.80, 0.52), 0.5, 0.0,
                         emission=(0.8, 0.52, 0.22))
    mat_carpet = material("corridor_carpet", (0.22, 0.045, 0.035), 1.0)
    mat_edge = material("slab_edge", (0.20, 0.18, 0.15), 0.9)
    mat_ground = material("ground", (0.035, 0.035, 0.035), 1.0)

    # ground / base plate
    box("site_ground", (0, 0, -4.42), (76, 38, 0.20), mat_ground)
    box("base_slab", (0, 0, -4.26), (2 * STAIR_X1 + 0.6, 22.8, 0.18), mat_edge)

    # one floor at a time: 4 floors x 8 rooms + corridor + two stair wings
    for fi, fy in enumerate(FLOOR_YS):
        # corridor floor strip
        box(f"corridor_floor_f{fi}", (0, 0, fy - 0.05),
            (2 * BUILDING_X, 2 * CORR_HALF, 0.10), MAT_FLOOR)
        box(f"corridor_runner_f{fi}", (0, 0, fy + 0.008),
            (2 * BUILDING_X - 0.4, 1.35, 0.012), mat_carpet)
        for side in (1, -1):
            for i in range(4):
                add_room(fy, fi, side, i)
        # corridor end walls with a full-width opening to the stair hall
        for sign in (1, -1):
            for sy in (-1, 1):
                seg_h = (11.2 - CORR_HALF)
                box(f"endwall_f{fi}_{sign}_{sy}",
                    (sign * BUILDING_X, sy * (CORR_HALF + seg_h / 2),
                     fy + WALL_H / 2),
                    (WALL_T, seg_h, WALL_H), MAT_WALL)
            # lintel above the corridor-to-stair opening
            box(f"endwall_lintel_f{fi}_{sign}",
                (sign * BUILDING_X, 0, fy + 2.55),
                (WALL_T, 2 * CORR_HALF, 0.5), MAT_WALL)
            add_stair_wing(sign, fy, fi)

    # exterior side walls: west/east are the corridor end walls; north/south
    # are represented by the room outer walls (south row is the cutaway side).
    # Roof edge beams so the 4-storey skeleton reads in perspective.
    for sign in (1, -1):
        box(f"roof_beam_{sign}", (sign * (BUILDING_X + (STAIR_X1 - BUILDING_X) / 2),
            4.5, FLOOR_YS[-1] + 3.35),
            (STAIR_X1 - BUILDING_X + 0.4, 0.30, 0.30), MAT_TRIM)
    box("roof_edge_north", (0, 11.05, FLOOR_YS[-1] + 3.35),
        (2 * BUILDING_X, 0.30, 0.30), MAT_TRIM)

    # labels on the site ground, readable in the top view
    floor_text("title", "THE BELLKEEPER  ·  BUILDING FRAMEWORK", (0, -13.1, -4.16),
               1.18, MAT_LABEL)
    floor_text("subtitle", "32 ROOMS  ·  4 FLOORS  ·  U-STAIRS AT BOTH ENDS", (0, -12.15, -4.16),
               0.58, MAT_LABEL)
    for fi, fy in enumerate(FLOOR_YS):
        floor_text(f"floor_label_{fi}", ["B1", "1F", "2F", "3F"][fi],
                   (25.8, -0.4, fy + 0.02), 1.05, MAT_LABEL)
    floor_text("corridor_label", "CORRIDOR", (0, -0.75, 0.02), 0.82, MAT_LABEL)

    # lighting
    area("key_warm", (18, -22, 32), 7000, 24, (1.0, 0.78, 0.55))
    area("fill_cool", (-26, 16, 24), 3800, 20, (0.60, 0.74, 1.0))
    area("top_soft", (0, 2, 36), 5200, 34, (1.0, 0.92, 0.78))
    world = bpy.data.worlds.new("world")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.018, 0.022, 0.030, 1.0)
    bg.inputs[1].default_value = 0.38
    scene.world = world

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = 0.8
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except TypeError:
        pass

    # top orthographic
    top_data = bpy.data.cameras.new("cam_top")
    top_data.type = "ORTHO"
    top_data.ortho_scale = 66.0
    top = bpy.data.objects.new("cam_top", top_data)
    scene.collection.objects.link(top)
    top.location = (0, 0, 52)
    scene.camera = top
    scene.render.filepath = os.path.join(RENDERS, "framework_top.png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED top", round(time.time() - start, 1), flush=True)

    # perspective, cutaway from the south side
    persp_data = bpy.data.cameras.new("cam_persp")
    persp_data.lens = 34
    persp = bpy.data.objects.new("cam_persp", persp_data)
    scene.collection.objects.link(persp)
    persp.location = (58, -62, 46)
    look_at(persp, (0, 0, 4.0))
    scene.camera = persp
    scene.render.filepath = os.path.join(RENDERS, "framework_persp.png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED persp", round(time.time() - start, 1), flush=True)

    # stair detail: show the central double balustrade and wall handrails
    detail_data = bpy.data.cameras.new("cam_stair_detail")
    detail_data.lens = 50
    detail = bpy.data.objects.new("cam_stair_detail", detail_data)
    scene.collection.objects.link(detail)
    detail.location = (39.5, -19.5, 12.0)
    look_at(detail, (26.0, 3.2, 5.4))
    scene.camera = detail
    scene.render.resolution_x = 1400
    scene.render.resolution_y = 900
    scene.render.filepath = os.path.join(RENDERS, "framework_stair_detail.png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED stair_detail", round(time.time() - start, 1), flush=True)

    # 3F entry corner: inspect the guard rod between handrail and outer wall
    rod_data = bpy.data.cameras.new("cam_rod_detail")
    rod_data.lens = 55
    rod = bpy.data.objects.new("cam_rod_detail", rod_data)
    scene.collection.objects.link(rod)
    rod.location = (27.0, -9.5, 12.8)
    look_at(rod, (26.2, 8.4, 1.6))
    scene.camera = rod
    scene.render.resolution_x = 1400
    scene.render.resolution_y = 900
    scene.render.filepath = os.path.join(RENDERS, "framework_rod_detail.png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED rod_detail", round(time.time() - start, 1), flush=True)

    # save + export a Y-up glTF for the browser
    blend = os.path.join(ROOT, "framework_blockout.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend)
    glb = os.path.join(ROOT, "framework_blockout.glb")
    try:
        bpy.ops.export_scene.gltf(
            filepath=glb, export_format="GLB", export_apply=True,
            export_yup=True, export_cameras=False, export_lights=False,
        )
        print("EXPORTED", glb, flush=True)
    except Exception as exc:
        print("GLTF EXPORT FAILED", repr(exc), flush=True)
    print("DONE", blend, flush=True)


if __name__ == "__main__":
    build()