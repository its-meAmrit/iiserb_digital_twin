"""
High-fidelity LOD2 Blender landmark generator & 4-angle render validator (Phase 5).

Generates 5 verified LOD2 landmark models from exact GIS footprints & heights:
  - A-08 (Central Library / Lumen)
  - A-10 (Lecture Hall Complex / Ensemble)
  - A-01 (Academic Building 1 / Infinity)
  - A-09 (Main / Admin Academic Block / Plasma)
  - D-06 (Visitors' Hostel / VH)

Outputs:
  - models/source_blend/<id>_lod2.blend
  - public/models/landmarks/<id>_lod2.glb
  - public/models/landmarks/landmark_manifest.json
  - research/architecture/renders/<code>_<view>.png (front, rear, side, iso)

Usage:
  "D:/Softwares/Blender/blender.exe" --background --python scripts/blender/generate_landmarks_lod2.py
"""

from __future__ import annotations

import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

import bmesh
import bpy
from mathutils import Vector

BLENDER_DIR = Path(__file__).resolve().parent
ROOT_DIR = BLENDER_DIR.parents[1]
if str(BLENDER_DIR) not in sys.path:
    sys.path.insert(0, str(BLENDER_DIR))

from export_glb import export_building_glb
from generate_building import _add_box, _extrude_footprint, _signed_area
from materials import get_campus_materials

DATA_PATH = ROOT_DIR / "public" / "data" / "campus_buildings.json"
SOURCE_BLEND_DIR = ROOT_DIR / "models" / "source_blend"
OUT_LANDMARKS_DIR = ROOT_DIR / "public" / "models" / "landmarks"
RENDERS_DIR = ROOT_DIR / "research" / "architecture" / "renders"

TARGET_CODES = {"A-08", "A-10", "A-01", "A-09", "D-06"}


def clear_scene() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.collections, bpy.data.cameras, bpy.data.lights):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def build_lod2_landmark(building: Dict[str, Any], materials: Dict[str, bpy.types.Material]) -> bpy.types.Object:
    bid = building["id"]
    code = building["officialCode"]
    outer_pts: List[List[float]] = building["footprintLocalRel"]
    holes: List[List[List[float]]] = building.get("holesLocalRel") or []
    height_m = float(building["heightMeters"])

    xs = [p[0] for p in outer_pts]
    ys = [p[1] for p in outer_pts]
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    cx, cy = (min_x + max_x) * 0.5, (min_y + max_y) * 0.5
    span_x, span_y = max_x - min_x, max_y - min_y

    # Material slots: 0=wall, 1=roof, 2=trim/gfrc, 3=glass, 4=solar, 5=canopy_metal, 6=timber, 7=concrete
    mat_keys = [
        "brick" if code in ("A-01", "A-09") else "sandstone",
        "roof",
        "gfrc",
        "glass",
        "solar",
        "canopy_metal",
        "timber",
        "concrete",
    ]
    bm = bmesh.new()

    parapet_h = 0.85
    main_top = max(3.0, height_m - parapet_h)
    floors = 3 if code == "D-06" else (4 if code in ("A-08", "A-09", "A-10") else 5)

    # 1. Exact GIS Footprint Extrusion + Parapet Crown
    _extrude_footprint(bm, outer_pts, holes, 0.0, main_top, mat_wall_idx=0, mat_roof_idx=1)
    _extrude_footprint(bm, outer_pts, holes, main_top, height_m, mat_wall_idx=2, mat_roof_idx=1)

    # 2. Architectural Facade Rhythm: Floor Slab Bands, Recessed Glazing, Vertical Fins
    n_pts = len(outer_pts)
    signed_a = _signed_area(outer_pts)
    fin_spacing = 3.2 if code in ("A-01", "A-08", "A-10") else 4.5

    for i in range(n_pts):
        x1, y1 = outer_pts[i]
        x2, y2 = outer_pts[(i + 1) % n_pts]
        seg_len = math.hypot(x2 - x1, y2 - y1)
        if seg_len < 6.0:
            continue
        ang = math.atan2(y2 - y1, x2 - x1)
        mx, my = (x1 + x2) * 0.5, (y1 + y2) * 0.5
        nx = (y2 - y1) / seg_len
        ny = -(x2 - x1) / seg_len
        if signed_a < 0:
            nx, ny = -nx, -ny

        # Floor bands & recessed glazing bays
        for fl in range(1, floors + 1):
            zf = fl * (main_top / floors)
            _add_box(bm, mx + nx * 0.06, my + ny * 0.06, zf, seg_len * 0.96, 0.14, 0.26, mat_idx=7, rot_z=ang)
            win_h = min(1.55, (main_top / floors) * 0.55)
            _add_box(
                bm,
                mx + nx * 0.02,
                my + ny * 0.02,
                zf - (main_top / floors) * 0.48,
                seg_len * 0.84,
                0.06,
                win_h,
                mat_idx=3,
                rot_z=ang,
            )

        # Vertical GFRC sun-breaker fins on academic landmarks
        if code in ("A-01", "A-08", "A-09", "A-10") and seg_len >= 10.0:
            n_fins = min(22, int(seg_len / fin_spacing))
            for k in range(1, n_fins):
                t = k / n_fins
                fx = x1 + (x2 - x1) * t + nx * 0.14
                fy = y1 + (y2 - y1) * t + ny * 0.14
                _add_box(bm, fx, fy, main_top * 0.5, 0.18, 0.28, main_top * 0.92, mat_idx=2, rot_z=ang)

    # 3. Landmark-Specific Hero Features (kept within footprint envelope)
    # Entrance Portico & Canopy on longest edge
    best_i = max(
        range(n_pts),
        key=lambda i: math.hypot(
            outer_pts[(i + 1) % n_pts][0] - outer_pts[i][0],
            outer_pts[(i + 1) % n_pts][1] - outer_pts[i][1],
        ),
    )
    ex1, ey1 = outer_pts[best_i]
    ex2, ey2 = outer_pts[(best_i + 1) % n_pts]
    e_len = math.hypot(ex2 - ex1, ey2 - ey1)
    e_ang = math.atan2(ey2 - ey1, ex2 - ex1)
    enx = (ey2 - ey1) / e_len
    eny = -(ex2 - ex1) / e_len
    if signed_a < 0:
        enx, eny = -enx, -eny
    emx, emy = (ex1 + ex2) * 0.5, (ey1 + ey2) * 0.5

    # Glass entrance portal + metal/concrete canopy overhang
    _add_box(bm, emx + enx * 0.1, emy + eny * 0.1, 1.9, min(8.0, e_len * 0.22), 0.25, 3.8, mat_idx=3, rot_z=e_ang)
    _add_box(bm, emx + enx * 0.35, emy + eny * 0.35, 4.1, min(10.0, e_len * 0.26), 1.1, 0.28, mat_idx=5, rot_z=e_ang)

    if code == "A-08":  # Central Library (Lumen): Skylight clerestory + rooftop reading-hall crown
        _add_box(bm, cx, cy, main_top + 0.9, span_x * 0.35, span_y * 0.45, 1.4, mat_idx=3)
        _add_box(bm, cx, cy, main_top + 1.7, span_x * 0.37, span_y * 0.47, 0.25, mat_idx=5)
    elif code == "A-10":  # Lecture Hall Complex (Ensemble): Clear-span Auditorium acoustic crown
        _add_box(bm, cx, cy, main_top + 0.85, span_x * 0.38, span_y * 0.42, 1.6, mat_idx=7)
        _add_box(bm, cx - span_x * 0.2, cy, main_top + 0.45, 6.0, 4.0, 0.7, mat_idx=5)
    elif code == "A-01":  # Infinity: Rooftop solar array + stairwell penthouse
        _add_box(bm, cx + span_x * 0.2, cy, main_top + 0.9, 4.5, 4.0, 1.8, mat_idx=2)
        _add_box(bm, cx - span_x * 0.18, cy, main_top + 0.35, 8.0, 4.5, 0.22, mat_idx=4, rot_z=0.1)
    elif code == "A-09":  # Plasma: Admin penthouse + solar array
        _add_box(bm, cx, cy, main_top + 0.85, 7.0, 5.0, 1.6, mat_idx=2)
        _add_box(bm, cx, cy - span_y * 0.2, main_top + 0.3, 9.0, 4.0, 0.22, mat_idx=4)
    elif code == "D-06":  # Visitors' Hostel: 3-storey hospitality portico & conference wing roof
        _add_box(bm, cx, cy, main_top + 0.65, span_x * 0.28, span_y * 0.22, 1.1, mat_idx=5)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name=f"{bid}_LOD2_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    for mk in mat_keys:
        mesh.materials.append(materials[mk])

    obj = bpy.data.objects.new(name=f"{bid}_LOD2", object_data=mesh)
    col = bpy.data.collections.new(f"Landmark_{code}")
    bpy.context.scene.collection.children.link(col)
    col.objects.link(obj)

    obj["building_id"] = bid
    obj["official_code"] = code
    obj["lod_tier"] = "LOD2"
    return obj


def render_inspection_views(obj: bpy.types.Object, code: str, span_x: float, span_y: float, height_m: float) -> List[str]:
    """Render front, rear, side, and isometric views using Blender Workbench/EEVEE."""
    RENDERS_DIR.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.resolution_x = 800
    scene.render.resolution_y = 600
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.world.use_nodes = False
    scene.world.color = (0.91, 0.91, 0.89)

    cam_data = bpy.data.cameras.new("InspectCam")
    cam_obj = bpy.data.objects.new("InspectCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    dist = max(span_x, span_y, height_m) * 1.45
    target = Vector((0.0, 0.0, height_m * 0.45))

    views = {
        "front": Vector((0.0, -dist, height_m * 0.55)),
        "rear": Vector((0.0, dist, height_m * 0.55)),
        "side": Vector((dist, 0.0, height_m * 0.55)),
        "iso": Vector((-dist * 0.72, -dist * 0.72, dist * 0.65)),
    }

    rendered_paths: List[str] = []
    for vname, pos in views.items():
        cam_obj.location = pos
        direction = target - pos
        cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        out_png = RENDERS_DIR / f"{code}_{vname}.png"
        scene.render.filepath = str(out_png)
        bpy.ops.render.render(write_still=True)
        rendered_paths.append(str(out_png.relative_to(ROOT_DIR)).replace("\\", "/"))

    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.cameras.remove(cam_data)
    return rendered_paths


def main() -> None:
    SOURCE_BLEND_DIR.mkdir(parents=True, exist_ok=True)
    OUT_LANDMARKS_DIR.mkdir(parents=True, exist_ok=True)

    buildings = json.loads(DATA_PATH.read_text(encoding="utf-8"))["buildings"]
    landmarks = [b for b in buildings if b.get("officialCode") in TARGET_CODES]

    manifest_items = []
    for b in landmarks:
        clear_scene()
        materials = get_campus_materials()
        obj = build_lod2_landmark(b, materials)

        bid = b["id"]
        code = b["officialCode"]
        pts = b["footprintLocalRel"]
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        span_x, span_y = max(xs) - min(xs), max(ys) - min(ys)
        height_m = float(b["heightMeters"])

        # Save .blend source
        blend_path = SOURCE_BLEND_DIR / f"{bid}_lod2.blend"
        bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

        # Export LOD2 .glb + bounding-box validation
        glb_path = OUT_LANDMARKS_DIR / f"{bid}_lod2.glb"
        validation = export_building_glb(obj, glb_path, pts, height_m)

        # Render 4 inspection views
        renders = render_inspection_views(obj, code, span_x, span_y, height_m)

        manifest_items.append(
            {
                "id": bid,
                "officialCode": code,
                "name": b["name"],
                "lod": "LOD2",
                "sourceBlend": str(blend_path.relative_to(ROOT_DIR)).replace("\\", "/"),
                "modelUrl": f"/models/landmarks/{bid}_lod2.glb",
                "polygons": len(obj.data.polygons),
                "vertices": len(obj.data.vertices),
                "file_bytes": validation["file_bytes"],
                "validation": validation,
                "renders": renders,
            }
        )

    manifest = {
        "project": "IISERB Digital Twin",
        "phase": "Phase 5 - High-Fidelity LOD2 Landmarks",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "blenderVersion": bpy.app.version_string,
        "count": len(manifest_items),
        "landmarks": manifest_items,
    }
    (OUT_LANDMARKS_DIR / "landmark_manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Phase 5 LOD2 complete: {len(manifest_items)} landmarks exported & rendered.")


if __name__ == "__main__":
    main()
