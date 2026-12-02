"""Skull Hotel corridor + stair-hall blockout, built head-lessly in Blender 5.3.

Layout (matches the game implementation and the hand sketch):
  corridor along X, doors on the +Z wall
  east end  (+X): open stair hall to +Z, one flight UP
  west end  (-X): open stair hall to -Z, one flight DOWN
Outputs: renders/stair_plan_top.png, renders/stair_plan_persp.png, stair_blockout.blend
"""
import bpy
import math
import os
import time
from mathutils import Vector

ROOT = r"D:\桌面\钟楼旅馆\blender"
RENDERS = os.path.join(ROOT, "renders")
os.makedirs(RENDERS, exist_ok=True)

CORR_X = 24.1
HALL_OUT = 29.0
CORR_Z = 2.1       # corridor half width
HALL_Z = 8.8       # stair hall far edge
WALL_H = 2.8
WALL_T = 0.2
FLOOR_T = 0.12
STEPS = 20
RISE = 4.2 / STEPS
RUN = 5.6 / STEPS
STAIR_W = 3.2
STAIR_CX = 26.1    # east hall stair centre; west is -26.1


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.curves,
                  bpy.data.cameras, bpy.data.lights):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def material(name, color, rough=0.7, metallic=0.0, emission=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metallic
    if emission:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 4.0
    m.diffuse_color = (*color, 1.0)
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
        mod.segments = 2
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.materials.append(mat)
    return obj


def cylinder(name, center, radius, depth, mat, vertices=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius,
                                        depth=depth, location=center)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def beam(name, p1, p2, radius, mat):
    p1, p2 = Vector(p1), Vector(p2)
    vec = p2 - p1
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=radius,
                                        depth=vec.length, location=(p1 + p2) / 2)
    obj = bpy.context.object
    obj.name = name
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = vec.to_track_quat("Z", "Y")
    obj.data.materials.append(mat)
    return obj


def look_at(obj, target):
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def floor_text(name, body, location, size, mat):
    curve = bpy.data.curves.new(name, "FONT")
    curve.body = body
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.size = size
    curve.extrude = 0.006
    obj = bpy.data.objects.new(name, curve)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = location
    obj.data.materials.append(mat)
    return obj


def rail(prefix, x, z0, z1, y0, y1, mat):
    # Blender is Z-up: depth is Y, height is Z.
    # posts follow the stair slope, handrail is one continuous brass tube
    count = 5
    for i in range(count):
        t = i / (count - 1)
        depth = z0 + (z1 - z0) * t
        height = y0 + (y1 - y0) * t
        beam(f"{prefix}_post{i}", (x, depth, height + 0.02),
             (x, depth, height + 0.95), 0.025, mat)
        cylinder(f"{prefix}_cap{i}", (x, depth, height + 0.98), 0.045, 0.03, mat, 12)
    beam(f"{prefix}_rail", (x, z0, y0 + 1.00), (x, z1, y1 + 1.00), 0.035, mat)


def build():
    start = time.time()
    reset_scene()
    scene = bpy.context.scene

    floor = material("floor_dark_oak", (0.13, 0.072, 0.040), 0.45)
    floor_light = material("floor_entry", (0.19, 0.105, 0.052), 0.52)
    wall = material("wall_plaster", (0.33, 0.24, 0.155), 0.88)
    wall_low = material("wall_lower", (0.23, 0.145, 0.085), 0.9)
    trim = material("trim_bronze", (0.50, 0.33, 0.16), 0.5, 0.35)
    door = material("door_oak", (0.20, 0.095, 0.048), 0.55)
    stair = material("stair_oak", (0.25, 0.135, 0.062), 0.58)
    brass = material("brass", (0.58, 0.37, 0.15), 0.3, 0.9)
    carpet = material("carpet", (0.17, 0.032, 0.026), 1.0)
    ground_mat = material("ground_void", (0.040, 0.034, 0.028), 1.0)
    label_mat = material("label_ivory", (0.95, 0.82, 0.58), 0.5, 0.0,
                         emission=(0.75, 0.55, 0.26))
    lamp_mat = material("lamp_glow", (1.0, 0.55, 0.22), 0.25, 0.0,
                        emission=(1.0, 0.48, 0.16))

    # --- floors ---------------------------------------------------------
    box("corridor_floor", (0, 0, -FLOOR_T / 2), (2 * CORR_X, 2 * CORR_Z, FLOOR_T), floor)
    # east hall: floor strips leave a real stair opening
    box("east_floor_entry", (CORR_X + (HALL_OUT - CORR_X) / 2, 0, -FLOOR_T / 2),
        (HALL_OUT - CORR_X, 2 * CORR_Z, FLOOR_T), floor_light)
    box("east_floor_far", (CORR_X + (HALL_OUT - CORR_X) / 2, 8.25, -FLOOR_T / 2),
        (HALL_OUT - CORR_X, 1.1, FLOOR_T), floor_light)
    box("east_floor_balcony", (28.35, 4.9, -FLOOR_T / 2),
        (1.3, 5.6, FLOOR_T), floor_light)
    # west hall: mirrored strips + basement floor at -4.2
    box("west_floor_entry", (-CORR_X - (HALL_OUT - CORR_X) / 2, 0, -FLOOR_T / 2),
        (HALL_OUT - CORR_X, 2 * CORR_Z, FLOOR_T), floor_light)
    box("west_floor_far", (-CORR_X - (HALL_OUT - CORR_X) / 2, -8.25, -FLOOR_T / 2),
        (HALL_OUT - CORR_X, 1.1, FLOOR_T), floor_light)
    box("west_floor_balcony", (-28.35, -4.9, -FLOOR_T / 2),
        (1.3, 5.6, FLOOR_T), floor_light)
    box("west_basement_floor", (-26.55, -3.35, -4.2 - FLOOR_T / 2),
        (4.9, 10.9, FLOOR_T), floor)

    # a thin runner carpet down the corridor
    box("carpet_runner", (0, 0, 0.006), (46.6, 1.55, 0.012), carpet, 0.01)
    floor_text("label_corridor", "CORRIDOR", (0, 0, 0.022), 1.15, label_mat)
    floor_text("label_east", "UP", (26.2, 0.85, 0.022), 0.75, label_mat)
    floor_text("label_west", "DOWN", (-26.2, -0.85, 0.022), 0.75, label_mat)

    # --- corridor walls and doors --------------------------------------
    box("wall_south", (0, -CORR_Z - WALL_T / 2, WALL_H / 2),
        (2 * CORR_X, WALL_T, WALL_H), wall)
    box("wall_north", (0, CORR_Z + WALL_T / 2, WALL_H / 2),
        (2 * CORR_X, WALL_T, WALL_H), wall)
    box("south_wainscot", (0, -CORR_Z + 0.01, 0.55), (2 * CORR_X, 0.04, 1.1), wall_low)
    box("north_wainscot", (0, CORR_Z - 0.01, 0.55), (2 * CORR_X, 0.04, 1.1), wall_low)
    box("south_trim", (0, -CORR_Z + 0.04, 1.08), (2 * CORR_X, 0.06, 0.06), trim)
    box("north_trim", (0, CORR_Z - 0.04, 1.08), (2 * CORR_X, 0.06, 0.06), trim)
    # skirting
    box("south_skirt", (0, -CORR_Z + 0.03, 0.10), (2 * CORR_X, 0.05, 0.20), trim)
    box("north_skirt", (0, CORR_Z - 0.03, 0.10), (2 * CORR_X, 0.05, 0.20), trim)

    for i in range(8):
        x = -21 + 6 * i
        box(f"door_panel_{i}", (x, CORR_Z - 0.06, 1.08),
            (1.45, 0.07, 2.16), door)
        box(f"door_frame_l_{i}", (x - 0.78, CORR_Z - 0.09, 1.18),
            (0.10, 0.10, 2.36), trim)
        box(f"door_frame_r_{i}", (x + 0.78, CORR_Z - 0.09, 1.18),
            (0.10, 0.10, 2.36), trim)
        box(f"door_frame_top_{i}", (x, CORR_Z - 0.09, 2.31),
            (1.66, 0.10, 0.10), trim)
        cylinder(f"door_handle_{i}", (x + 0.54, CORR_Z - 0.14, 1.05),
                 0.035, 0.07, brass, 12)
        # transom plaque
        box(f"door_plaque_{i}", (x, CORR_Z - 0.075, 2.53),
            (0.46, 0.03, 0.24), trim)

    # --- east hall: one UP flight --------------------------------------
    box("east_outer_wall", (HALL_OUT + WALL_T / 2, 3.35, WALL_H / 2),
        (WALL_T, 11.1, WALL_H), wall)
    box("east_south_wall", (26.55, -CORR_Z - WALL_T / 2, WALL_H / 2),
        (4.9, WALL_T, WALL_H), wall)
    box("east_north_wall", (26.55, HALL_Z + WALL_T / 2, WALL_H / 2),
        (4.9, WALL_T, WALL_H), wall)
    box("east_north_wainscot", (26.55, HALL_Z - 0.02, 0.55),
        (4.9, 0.04, 1.1), wall_low)
    # top landing of the up flight
    box("east_top_landing", (26.55, 8.25, 4.2 - FLOOR_T / 2),
        (4.9, 1.1, FLOOR_T), floor_light)

    for i in range(STEPS):
        z = 2.1 + (i + 0.5) * RUN
        y = (i + 0.5) * RISE
        box(f"east_step_{i:02d}", (STAIR_CX, z, y),
            (STAIR_W, RUN + 0.012, RISE + 0.008), stair, 0.012)
    rail("east_rail_l", 24.72, 2.1, 7.7, 0.0, 4.2, brass)
    rail("east_rail_r", 27.48, 2.1, 7.7, 0.0, 4.2, brass)

    # --- west hall: one DOWN flight ------------------------------------
    box("west_outer_wall", (-HALL_OUT - WALL_T / 2, -3.35, (WALL_H - 4.2) / 2),
        (WALL_T, 11.1, WALL_H + 4.2), wall)
    box("west_north_wall", (-26.55, CORR_Z + WALL_T / 2, (WALL_H - 4.2) / 2),
        (4.9, WALL_T, WALL_H + 4.2), wall)
    box("west_south_wall", (-26.55, -HALL_Z - WALL_T / 2, (WALL_H - 4.2) / 2),
        (4.9, WALL_T, WALL_H + 4.2), wall)
    box("west_north_wainscot", (-26.55, CORR_Z - 0.02, 0.55),
        (4.9, 0.04, 1.1), wall_low)
    box("west_bottom_landing", (26.55 * -1, -8.25, -4.2 + FLOOR_T / 2),
        (4.9, 1.1, FLOOR_T), floor_light)

    for i in range(STEPS):
        z = -2.1 - (i + 0.5) * RUN
        y = -(i + 0.5) * RISE
        box(f"west_step_{i:02d}", (-STAIR_CX, z, y),
            (STAIR_W, RUN + 0.012, RISE + 0.008), stair, 0.012)
    rail("west_rail_l", -24.72, -2.1, -7.7, 0.0, -4.2, brass)
    rail("west_rail_r", -27.48, -2.1, -7.7, 0.0, -4.2, brass)

    # --- stair-hall lighting fixtures ----------------------------------
    for x, z in ((22.9, 1.25), (-22.9, -1.25)):
        cylinder(f"lamp_shade_{x}", (x, 0, 2.55), 0.20, 0.10, brass, 16)
        cylinder(f"lamp_glow_{x}", (x, 0, 2.49), 0.14, 0.03, lamp_mat, 16)
    cylinder("east_hall_glow", (26.2, 1.8, 3.02), 0.09, 0.03, lamp_mat, 12)
    cylinder("west_hall_glow", (-26.2, -1.8, 2.35), 0.09, 0.03, lamp_mat, 12)

    # --- ground / foundation -------------------------------------------
    box("ground", (0, 0, -4.36), (95, 55, 0.10), ground_mat)
    box("corridor_foundation", (0, 0, -4.22), (2 * CORR_X, 2 * CORR_Z, 4.0),
        wall_low)
    box("east_foundation", (26.55, 3.35, -4.22), (4.9, 10.9, 4.0), wall_low)

    # --- lights ---------------------------------------------------------
    def area(name, loc, energy, size, color):
        data = bpy.data.lights.new(name, "AREA")
        data.energy = energy
        data.shape = "DISK"
        data.size = size
        data.color = color
        obj = bpy.data.objects.new(name, data)
        scene.collection.objects.link(obj)
        obj.location = loc
        look_at(obj, (0, 0, 0.4))
        return obj

    area("key_warm", (3, -4, 18), 6200, 26, (1.0, 0.76, 0.50))
    area("fill_cool", (-16, 10, 16), 3400, 20, (0.60, 0.72, 1.0))
    area("top_soft", (0, 0, 24), 3000, 38, (1.0, 0.90, 0.72))
    area("east_stair_light", (27, 4.5, 8.5), 1400, 6, (1.0, 0.55, 0.25))
    area("corridor_pool", (0, 0, 3.0), 900, 10, (1.0, 0.55, 0.28))
    world = bpy.data.worlds.new("world")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.025, 0.032, 0.045, 1.0)
    bg.inputs[1].default_value = 0.42
    scene.world = world

    # --- render settings -------------------------------------------------
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 600
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = 0.9
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except TypeError:
        pass

    # --- top orthographic camera ---------------------------------------
    top_data = bpy.data.cameras.new("cam_top")
    top_data.type = "ORTHO"
    top_data.ortho_scale = 60.0
    top = bpy.data.objects.new("cam_top", top_data)
    scene.collection.objects.link(top)
    top.location = (0, 0.0, 40)
    top.rotation_euler = (0, 0, 0)
    scene.camera = top
    scene.render.filepath = os.path.join(RENDERS, "stair_plan_top.png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED top", time.time() - start, flush=True)

    # --- perspective camera --------------------------------------------
    persp_data = bpy.data.cameras.new("cam_persp")
    persp_data.lens = 36
    persp = bpy.data.objects.new("cam_persp", persp_data)
    scene.collection.objects.link(persp)
    persp.location = (45, -52, 33)
    look_at(persp, (0, 0, 1.4))
    scene.camera = persp
    scene.render.resolution_x = 1400
    scene.render.resolution_y = 800
    scene.render.filepath = os.path.join(RENDERS, "stair_plan_persp.png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED persp", time.time() - start, flush=True)

    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "stair_blockout.blend"))
    print("DONE", os.path.join(ROOT, "stair_blockout.blend"), flush=True)


if __name__ == "__main__":
    build()