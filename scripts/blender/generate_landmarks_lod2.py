"""
High-fidelity LOD2 Blender landmark generator & 4-angle render validator (Priority 3).

Generates 14 verified LOD2 landmark models from exact GIS footprints & heights:
  - A-01 (Academic Building 01 / Infinity)
  - A-02 (Academic Building 02 / Elements — main block)
  - A-08 (Central Library / Lumen)
  - A-09 (Administration Building / Plasma)
  - A-10 (Lecture Hall Complex / Ensemble)
  - D-06 (Visitors' Hostel / VH)
  - B-01..B-08 (Major Hostels: Hawk, Eagle, Silver Bill, Brain Space/H4, Crane, Swan, Sunbird, Sky Lark)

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

TARGET_IDS = {
    "A-01_way_997689582",
    "A-02_way_997689584",
    "A-08_way_997689607",
    "A-09_way_997689611",
    "A-10_way_997689612",
    "D-06_way_997714560",
    "B-01_relation_6168362",
    "B-02_relation_13384408",
    "B-03_relation_13384409",
    "B-04_relation_6168358",
    "B-05_relation_6168359",
    "B-06_relation_13384410",
    "B-07_relation_13384411",
    "B-08_way_1170502563",
}


def clear_scene() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.collections, bpy.data.cameras, bpy.data.lights):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def _add_facade_detail(
    bm: bmesh.types.BMesh,
    ring: List[List[float]],
    floors: int,
    main_top: float,
    code: str,
    add_fins: bool,
    fin_spacing: float,
    add_chajja: bool,
    is_hole: bool = False,
) -> None:
    n_pts = len(ring)
    if n_pts < 3:
        return
    signed_a = _signed_area(ring)
    fl_h = main_top / max(1, floors)

    for i in range(n_pts):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % n_pts]
        seg_len = math.hypot(x2 - x1, y2 - y1)
        if seg_len < 5.5:
            continue
        ang = math.atan2(y2 - y1, x2 - x1)
        mx, my = (x1 + x2) * 0.5, (y1 + y2) * 0.5
        nx = (y2 - y1) / seg_len
        ny = -(x2 - x1) / seg_len
        if signed_a < 0:
            nx, ny = -nx, -ny
        if is_hole:
            nx, ny = -nx, -ny

        for fl in range(1, floors + 1):
            zf = fl * fl_h
            # Horizontal floor slab / chajja sunshade band
            band_depth = 0.34 if add_chajja else 0.16
            band_out = 0.15 if add_chajja else 0.06
            _add_box(bm, mx + nx * band_out, my + ny * band_out, zf, seg_len * 0.96, band_depth, 0.24, mat_idx=7, rot_z=ang)

            # Recessed glazing bay
            win_h = min(1.65 if code in ("A-08", "A-10") else 1.45, fl_h * 0.56)
            _add_box(
                bm,
                mx + nx * 0.02,
                my + ny * 0.02,
                zf - fl_h * 0.48,
                seg_len * 0.84,
                0.06,
                win_h,
                mat_idx=3,
                rot_z=ang,
            )

        # Vertical GFRC / brick sun-breaker fins on primary facades
        if add_fins and not is_hole and seg_len >= 10.0:
            n_fins = min(22, int(seg_len / fin_spacing))
            for k in range(1, n_fins):
                t = k / n_fins
                fx = x1 + (x2 - x1) * t + nx * 0.15
                fy = y1 + (y2 - y1) * t + ny * 0.15
                _add_box(bm, fx, fy, main_top * 0.5, 0.18, 0.30, main_top * 0.92, mat_idx=2, rot_z=ang)


def _add_entrance_portico(
    bm: bmesh.types.BMesh,
    outer_pts: List[List[float]],
    with_columns: bool = True,
) -> None:
    n_pts = len(outer_pts)
    signed_a = _signed_area(outer_pts)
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
    if e_len < 6.0:
        return
    e_ang = math.atan2(ey2 - ey1, ex2 - ex1)
    enx = (ey2 - ey1) / e_len
    eny = -(ex2 - ex1) / e_len
    if signed_a < 0:
        enx, eny = -enx, -eny
    emx, emy = (ex1 + ex2) * 0.5, (ey1 + ey2) * 0.5

    port_w = min(10.5, e_len * 0.28)
    _add_box(bm, emx + enx * 0.12, emy + eny * 0.12, 2.0, port_w * 0.8, 0.25, 4.0, mat_idx=3, rot_z=e_ang)
    _add_box(bm, emx + enx * 0.55, emy + eny * 0.55, 4.25, port_w, 1.4, 0.30, mat_idx=5, rot_z=e_ang)

    if with_columns:
        tx, ty = (ex2 - ex1) / e_len, (ey2 - ey1) / e_len
        for s in (-port_w * 0.38, port_w * 0.38):
            _add_box(bm, emx + tx * s + enx * 0.95, emy + ty * s + eny * 0.95, 2.05, 0.38, 0.38, 4.1, mat_idx=7, rot_z=e_ang)


def get_b08_e_footprint() -> List[List[float]]:
    ang = math.atan2(-14.639 - (-35.98), 61.25 - (-52.665))
    cos_a, sin_a = math.cos(ang), math.sin(ang)

    def rpt(lx: float, ly: float) -> List[float]:
        return [lx * cos_a - ly * sin_a, lx * sin_a + ly * cos_a]

    return [
        rpt(-54.0, -24.0),
        rpt(54.0, -24.0),
        rpt(54.0, 24.0),
        rpt(38.0, 24.0),
        rpt(38.0, -8.0),
        rpt(8.0, -8.0),
        rpt(8.0, 24.0),
        rpt(-8.0, 24.0),
        rpt(-8.0, -8.0),
        rpt(-38.0, -8.0),
        rpt(-38.0, 24.0),
        rpt(-54.0, 24.0),
    ]


def build_lod2_landmark(building: Dict[str, Any], materials: Dict[str, bpy.types.Material]) -> bpy.types.Object:
    bid = building["id"]
    code = building["officialCode"]
    outer_pts: List[List[float]] = building["footprintLocalRel"]
    holes: List[List[List[float]]] = building.get("holesLocalRel") or []
    height_m = float(building["heightMeters"])

    # Sky Lark (B-08): preserve verified E-shaped 6-storey footprint
    if code == "B-08":
        outer_pts = get_b08_e_footprint()
        holes = []

    xs = [p[0] for p in outer_pts]
    ys = [p[1] for p in outer_pts]
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    cx, cy = (min_x + max_x) * 0.5, (min_y + max_y) * 0.5
    span_x, span_y = max_x - min_x, max_y - min_y

    # Material slots: 0=wall, 1=roof, 2=gfrc, 3=glass, 4=solar, 5=canopy_metal, 6=timber, 7=concrete
    if code in ("A-01", "A-09", "B-01", "B-02", "B-03", "B-04", "B-05", "B-06", "B-07", "B-08"):
        wall_mat = "brick"
    else:
        wall_mat = "sandstone"

    mat_keys = [wall_mat, "roof", "gfrc", "glass", "solar", "canopy_metal", "timber", "concrete"]
    bm = bmesh.new()

    parapet_h = 0.85
    main_top = max(3.0, height_m - parapet_h)
    is_hostel = code.startswith("B-")
    floors = (
        6
        if code == "B-08"
        else (3 if code == "D-06" else (4 if code in ("A-02", "A-08", "A-09", "A-10") or is_hostel else 5))
    )

    # 1. Exact GIS Footprint Extrusion + Parapet Crown
    _extrude_footprint(bm, outer_pts, holes, 0.0, main_top, mat_wall_idx=0, mat_roof_idx=1)
    _extrude_footprint(bm, outer_pts, holes, main_top, height_m, mat_wall_idx=2, mat_roof_idx=1)

    # 2. Architectural Facade Rhythm (outer + courtyard holes for hostels)
    _add_facade_detail(
        bm,
        outer_pts,
        floors=floors,
        main_top=main_top,
        code=code,
        add_fins=code in ("A-01", "A-02", "A-08", "A-09", "A-10"),
        fin_spacing=3.4 if code in ("A-01", "A-08", "A-10") else 4.2,
        add_chajja=is_hostel or code in ("A-02", "D-06"),
        is_hole=False,
    )
    for h_ring in holes:
        _add_facade_detail(
            bm,
            h_ring,
            floors=floors,
            main_top=main_top,
            code=code,
            add_fins=False,
            fin_spacing=4.5,
            add_chajja=True,
            is_hole=True,
        )

    # 3. Entrance Portico & Building-Specific Hero Roof/Massing Features
    _add_entrance_portico(bm, outer_pts, with_columns=code in ("A-01", "A-02", "A-08", "A-09", "A-10", "D-06"))

    if code == "A-08":  # Lumen (Central Library): Stepped clerestory skylight + rooftop reading-hall crown
        _add_box(bm, cx, cy, main_top + 0.9, span_x * 0.36, span_y * 0.45, 1.4, mat_idx=3)
        _add_box(bm, cx, cy, main_top + 1.7, span_x * 0.38, span_y * 0.47, 0.25, mat_idx=5)
    elif code == "A-10":  # Ensemble (LHC): Stepped clear-span Auditorium acoustic drum + concourse skylight
        _add_box(bm, cx, cy, main_top + 0.95, span_x * 0.38, span_y * 0.42, 1.8, mat_idx=7)
        _add_box(bm, cx, cy, main_top + 2.0, span_x * 0.34, span_y * 0.38, 0.45, mat_idx=5)
        _add_box(bm, cx - span_x * 0.22, cy, main_top + 0.45, 7.0, 4.5, 0.7, mat_idx=3)
    elif code == "A-01":  # Infinity: Rooftop stair/MEP core + angled solar PV array
        _add_box(bm, cx + span_x * 0.2, cy, main_top + 0.9, 4.5, 4.0, 1.8, mat_idx=2)
        _add_box(bm, cx - span_x * 0.18, cy, main_top + 0.35, 8.0, 4.5, 0.22, mat_idx=4, rot_z=0.1)
    elif code == "A-02":  # Elements: Multi-wing lab fume/MEP penthouse + rooftop solar array
        _add_box(bm, cx, cy + span_y * 0.12, main_top + 0.95, 8.5, 6.0, 1.9, mat_idx=7)
        _add_box(bm, cx, cy - span_y * 0.18, main_top + 0.35, 10.0, 5.0, 0.24, mat_idx=4)
    elif code == "A-09":  # Plasma: Admin penthouse + solar array
        _add_box(bm, cx, cy, main_top + 0.85, 7.0, 5.0, 1.6, mat_idx=2)
        _add_box(bm, cx, cy - span_y * 0.2, main_top + 0.3, 9.0, 4.0, 0.22, mat_idx=4)
    elif code == "D-06":  # Visitors' Hostel: Hospitality roof canopy + service core
        _add_box(bm, cx, cy, main_top + 0.65, span_x * 0.28, span_y * 0.22, 1.1, mat_idx=5)
    elif is_hostel:
        # Place rooftop lift/stair core + water tank + solar water-heaters over solid wing (not inside courtyard hole)
        p0 = outer_pts[0]
        p1 = outer_pts[1]
        wx = (p0[0] + p1[0]) * 0.5
        wy = (p0[1] + p1[1]) * 0.5
        # Offset slightly inward toward building center
        wx = wx + (cx - wx) * 0.16
        wy = wy + (cy - wy) * 0.16
        core_h = 2.4 if code == "B-04" else 1.6  # B-04 Hostel 4 vertical extension lift/stair core
        _add_box(bm, wx, wy, main_top + core_h * 0.5, 4.8, 3.8, core_h, mat_idx=7)
        _add_box(bm, wx + 4.5, wy, main_top + 0.6, 3.2, 2.2, 1.2, mat_idx=5)
        _add_box(bm, wx - 5.0, wy, main_top + 0.32, 5.5, 2.4, 0.22, mat_idx=4)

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
    """Render front, rear, side, and isometric views using Blender Workbench."""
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
    landmarks = [b for b in buildings if b.get("id") in TARGET_IDS]

    manifest_items = []
    for b in landmarks:
        clear_scene()
        materials = get_campus_materials()
        obj = build_lod2_landmark(b, materials)

        bid = b["id"]
        code = b["officialCode"]
        pts = get_b08_e_footprint() if code == "B-08" else b["footprintLocalRel"]
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        span_x, span_y = max(xs) - min(xs), max(ys) - min(ys)
        height_m = float(b["heightMeters"])

        blend_path = SOURCE_BLEND_DIR / f"{bid}_lod2.blend"
        bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

        glb_path = OUT_LANDMARKS_DIR / f"{bid}_lod2.glb"
        validation = export_building_glb(obj, glb_path, pts, height_m)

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
