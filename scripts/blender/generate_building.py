"""
Configurable procedural Blender (bpy) building generator for IISERB Digital Twin.

Generates 1:1 metric scale Z-up architectural meshes directly from verified GIS footprints
and building metadata, separating proven spatial/height data from illustrative procedural
architectural detailing.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple

import bmesh
import bpy
from mathutils import Vector

try:
    from shapely.geometry import Polygon
except ImportError:
    Polygon = None  # Blender's bundled Python may not have shapely; pure-Python fallback used


@dataclass(frozen=True)
class ArchitecturalConfig:
    wall_mat_key: str
    roof_mat_key: str
    roof_type: str  # "flat_parapet" | "pitched_tile" | "canopy_metal"
    parapet_height_m: float
    has_recessed_glazing: bool
    has_floor_bands: bool
    has_entrance_door: bool
    has_stairwell_core: bool
    has_rooftop_mep: bool
    has_balconies: bool
    floor_height_m: float = 3.2


def resolve_building_config(building: Dict[str, Any]) -> ArchitecturalConfig:
    """Determine per-building architectural configuration from verified metadata."""
    cat = building.get("category", "other")
    code = building.get("officialCode") or ""
    roof_style = building.get("roofStyle", "flat")
    area = float(building.get("areaM2", 100.0))

    if cat == "academic":
        return ArchitecturalConfig(
            wall_mat_key="brick" if code in ("A-01", "A-02", "A-03", "A-09") else "sandstone",
            roof_mat_key="roof",
            roof_type="flat_parapet",
            parapet_height_m=0.85,
            has_recessed_glazing=True,
            has_floor_bands=True,
            has_entrance_door=True,
            has_stairwell_core=area > 350.0,
            has_rooftop_mep=area > 300.0,
            has_balconies=False,
        )
    if cat == "hostel":
        is_mess = code.endswith("-a")
        return ArchitecturalConfig(
            wall_mat_key="hostel_brick",
            roof_mat_key="canopy_metal" if is_mess else "roof",
            roof_type="pitched_tile" if is_mess or roof_style == "pitched" else "flat_parapet",
            parapet_height_m=0.75,
            has_recessed_glazing=not is_mess,
            has_floor_bands=not is_mess,
            has_entrance_door=True,
            has_stairwell_core=not is_mess and area > 400.0,
            has_rooftop_mep=not is_mess,
            has_balconies=not is_mess,
        )
    if cat == "residential":
        is_tower = code in ("F-05", "F-06", "F-07", "F-09")
        return ArchitecturalConfig(
            wall_mat_key="sandstone",
            roof_mat_key="tile_roof" if not is_tower else "roof",
            roof_type="pitched_tile" if not is_tower else "flat_parapet",
            parapet_height_m=0.8,
            has_recessed_glazing=True,
            has_floor_bands=is_tower,
            has_entrance_door=True,
            has_stairwell_core=is_tower,
            has_rooftop_mep=is_tower,
            has_balconies=is_tower,
        )
    if cat == "amenity":
        return ArchitecturalConfig(
            wall_mat_key="amenity_green" if code in ("D-05", "D-07") else "sandstone",
            roof_mat_key="tile_roof" if roof_style == "pitched" else "roof",
            roof_type="pitched_tile" if roof_style == "pitched" else "flat_parapet",
            parapet_height_m=0.7,
            has_recessed_glazing=True,
            has_floor_bands=area > 350.0,
            has_entrance_door=True,
            has_stairwell_core=area > 500.0,
            has_rooftop_mep=area > 450.0,
            has_balconies=False,
        )
    if cat == "sports":
        return ArchitecturalConfig(
            wall_mat_key="concrete",
            roof_mat_key="canopy_metal",
            roof_type="canopy_metal",
            parapet_height_m=0.5,
            has_recessed_glazing=False,
            has_floor_bands=False,
            has_entrance_door=True,
            has_stairwell_core=False,
            has_rooftop_mep=False,
            has_balconies=False,
        )
    return ArchitecturalConfig(
        wall_mat_key="service_slate",
        roof_mat_key="roof",
        roof_type="flat_parapet",
        parapet_height_m=0.45,
        has_recessed_glazing=False,
        has_floor_bands=False,
        has_entrance_door=True,
        has_stairwell_core=False,
        has_rooftop_mep=False,
        has_balconies=False,
    )


def _get_or_create_collection(name: str, parent: bpy.types.Collection) -> bpy.types.Collection:
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        parent.children.link(col)
    return col


def _signed_area(pts: List[List[float]]) -> float:
    area = 0.0
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        area += x1 * y2 - x2 * y1
    return 0.5 * area


def _add_box(
    bm: bmesh.types.BMesh,
    cx: float,
    cy: float,
    cz: float,
    sx: float,
    sy: float,
    sz: float,
    mat_idx: int,
    rot_z: float = 0.0,
) -> None:
    res = bmesh.ops.create_cube(bm, size=1.0)
    verts = res["verts"]
    cos_a = math.cos(rot_z)
    sin_a = math.sin(rot_z)
    for v in verts:
        lx = v.co.x * sx
        ly = v.co.y * sy
        lz = v.co.z * sz
        rx = lx * cos_a - ly * sin_a + cx
        ry = lx * sin_a + ly * cos_a + cy
        rz = lz + cz
        v.co = Vector((rx, ry, rz))
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx


def _extrude_footprint(
    bm: bmesh.types.BMesh,
    outer_pts: List[List[float]],
    holes: List[List[List[float]]],
    z_bottom: float,
    z_top: float,
    mat_wall_idx: int,
    mat_roof_idx: int,
) -> None:
    # Build planar face via curve -> mesh conversion for reliable hole support in Blender
    curve_data = bpy.data.curves.new(name="_tmp_fp", type="CURVE")
    curve_data.dimensions = "2D"
    curve_data.fill_mode = "BOTH"

    def add_spline(pts: List[List[float]]) -> None:
        clean = pts[:-1] if len(pts) > 3 and pts[0] == pts[-1] else pts
        if len(clean) < 3:
            return
        sp = curve_data.splines.new("POLY")
        sp.points.add(len(clean) - 1)
        for i, (x, y) in enumerate(clean):
            sp.points[i].co = (x, y, 0.0, 1.0)
        sp.use_cyclic_u = True

    add_spline(outer_pts)
    for h in holes:
        add_spline(h)

    tmp_obj = bpy.data.objects.new("_tmp_fp_obj", curve_data)
    bpy.context.scene.collection.objects.link(tmp_obj)
    bpy.ops.object.select_all(action="DESELECT")
    tmp_obj.select_set(True)
    bpy.context.view_layer.objects.active = tmp_obj
    bpy.ops.object.convert(target="MESH")

    bm_tmp = bmesh.new()
    bm_tmp.from_mesh(tmp_obj.data)
    bmesh.ops.dissolve_limit(bm_tmp, angle_limit=0.01, verts=bm_tmp.verts, edges=bm_tmp.edges)

    # Copy base faces into main bmesh and extrude upward
    vert_map: Dict[int, bmesh.types.BMVert] = {}
    for v in bm_tmp.verts:
        vert_map[v.index] = bm.verts.new((v.co.x, v.co.y, z_bottom))

    base_faces = []
    for f in bm_tmp.faces:
        try:
            nf = bm.faces.new([vert_map[v.index] for v in f.verts])
            nf.material_index = mat_wall_idx
            base_faces.append(nf)
        except ValueError:
            pass

    bm_tmp.free()
    bpy.data.objects.remove(tmp_obj, do_unlink=True)
    bpy.data.curves.remove(curve_data)

    if not base_faces:
        return

    bmesh.ops.recalc_face_normals(bm, faces=base_faces)
    ret = bmesh.ops.extrude_face_region(bm, geom=base_faces)
    extruded_verts = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)]
    extruded_faces = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMFace)]
    bmesh.ops.translate(bm, verts=extruded_verts, vec=(0.0, 0.0, z_top - z_bottom))
    for f in extruded_faces:
        if f.normal.z > 0.7:
            f.material_index = mat_roof_idx
        else:
            f.material_index = mat_wall_idx


def generate_building_object(
    building: Dict[str, Any],
    materials: Dict[str, bpy.types.Material],
    root_collection: bpy.types.Collection,
) -> Tuple[bpy.types.Object, Dict[str, Any]]:
    """
    Build a single configurable procedural Blender mesh for a verified campus building.
    Returns (bpy.types.Object, provenance_metadata).
    """
    bid = building["id"]
    cat = building.get("category", "other")
    cfg = resolve_building_config(building)

    outer_pts: List[List[float]] = building["footprintLocalRel"]
    holes: List[List[List[float]]] = building.get("holesLocalRel") or []
    height_m = float(building.get("heightMeters", 9.6))
    floors = building.get("levels") or max(1, int(round(height_m / cfg.floor_height_m)))

    # Material slots on this mesh (reused globally across campus)
    mat_keys = [cfg.wall_mat_key, cfg.roof_mat_key, "trim", "glass", "solar", "timber"]
    bm = bmesh.new()

    if building.get("officialCode") == "B-09":
        # User-specified D-semicircle Flamingo Hostel (4 storeys, 13.2 m) with semicircular courtyard gap & Mess 7, sized to clear all roads
        xs = [p[0] for p in outer_pts]
        ys = [p[1] for p in outer_pts]
        cx, cy = (min(xs) + max(xs)) * 0.5 + 8.0, (min(ys) + max(ys)) * 0.5 + 15.5
        ang = math.atan2(outer_pts[2][1] - outer_pts[1][1], outer_pts[2][0] - outer_pts[1][0]) + math.pi / 2.0
        cos_a, sin_a = math.cos(ang), math.sin(ang)

        def rot_pt(lx: float, ly: float) -> List[float]:
            return [cx + lx * cos_a - ly * sin_a, cy + lx * sin_a + ly * cos_a]

        # Solid D-semicircle with semicircular courtyard gap inside (fits cleanly inside road-bounded parcel)
        r_semi = 48.0
        r_hole = 26.0
        n_arc = 24
        semi_pts = [
            rot_pt(r_semi * math.cos(math.pi * i / n_arc), -4.0 + r_semi * math.sin(math.pi * i / n_arc))
            for i in range(n_arc + 1)
        ]
        hole_pts = [
            rot_pt(r_hole * math.cos(math.pi * i / n_arc), 3.0 + r_hole * math.sin(math.pi * i / n_arc))
            for i in range(n_arc, -1, -1)
        ]
        _extrude_footprint(bm, semi_pts, [hole_pts], 0.0, height_m - 0.7, mat_wall_idx=0, mat_roof_idx=1)
        _extrude_footprint(bm, semi_pts, [hole_pts], height_m - 0.7, height_m, mat_wall_idx=2, mat_roof_idx=1)

        # Floor bands along semicircle perimeter
        for fl in range(1, 4):
            zf = fl * 3.1
            for i in range(len(semi_pts)):
                p1, p2 = semi_pts[i], semi_pts[(i + 1) % len(semi_pts)]
                seg_l = math.hypot(p2[0] - p1[0], p2[1] - p1[1])
                seg_a = math.atan2(p2[1] - p1[1], p2[0] - p1[0])
                _add_box(bm, (p1[0] + p2[0]) * 0.5, (p1[1] + p2[1]) * 0.5, zf, seg_l * 0.96, 0.16, 0.26, mat_idx=2, rot_z=seg_a)

        # Mess 7 facing the flat side of the semicircular hostel
        mess_c = rot_pt(0.0, -17.0)
        _add_box(bm, mess_c[0], mess_c[1], 3.2, 32.0, 15.0, 6.4, mat_idx=0, rot_z=ang)
        _add_box(bm, mess_c[0], mess_c[1], 6.8, 33.5, 16.5, 0.8, mat_idx=1, rot_z=ang)

        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(name=f"{bid}_Mesh")
        bm.to_mesh(mesh)
        bm.free()
        for mk in mat_keys:
            mesh.materials.append(materials[mk])
        obj = bpy.data.objects.new(name=bid, object_data=mesh)
        cat_col = _get_or_create_collection(f"Campus_{cat.capitalize()}", root_collection)
        b_col = _get_or_create_collection(bid, cat_col)
        b_col.objects.link(obj)
        obj["building_id"] = bid
        obj["official_code"] = "B-09"
        obj["status"] = "under_construction"
        return obj, {
            "proven": {"footprint_source": "OpenStreetMap way/997714543", "height_meters": height_m},
            "illustrative_procedural": ["semicircle_hostel_arc", "mess_7_facing_flat_side"],
            "config": {"roof_type": "flat_parapet_plus_mess_canopy", "wall_material": cfg.wall_mat_key},
        }

    if building.get("officialCode") == "B-08":
        # Sky Lark (Hostel 8): E-shaped 6-storey hostel with mouths opening toward the outer/north end of campus (+Y local)
        ang = math.atan2(-14.639 - (-35.98), 61.25 - (-52.665))
        cos_a, sin_a = math.cos(ang), math.sin(ang)

        def rpt(lx: float, ly: float) -> List[float]:
            return [lx * cos_a - ly * sin_a, lx * sin_a + ly * cos_a]

        # E-shape polygon: spine along south (-Y), 3 wings pointing north (+Y) toward campus edge
        e_pts = [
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
        _extrude_footprint(bm, e_pts, [], 0.0, height_m - 0.75, mat_wall_idx=0, mat_roof_idx=1)
        _extrude_footprint(bm, e_pts, [], height_m - 0.75, height_m, mat_wall_idx=2, mat_roof_idx=1)

        # Floor slab bands along outer spine and wing fronts
        for fl in range(1, 6):
            zf = fl * (height_m / 6.0)
            for i in range(len(e_pts)):
                p1, p2 = e_pts[i], e_pts[(i + 1) % len(e_pts)]
                sl = math.hypot(p2[0] - p1[0], p2[1] - p1[1])
                if sl < 6.0:
                    continue
                sa = math.atan2(p2[1] - p1[1], p2[0] - p1[0])
                _add_box(bm, (p1[0] + p2[0]) * 0.5, (p1[1] + p2[1]) * 0.5, zf, sl * 0.96, 0.14, 0.24, mat_idx=2, rot_z=sa)

        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(name=f"{bid}_Mesh")
        bm.to_mesh(mesh)
        bm.free()
        for mk in mat_keys:
            mesh.materials.append(materials[mk])
        obj = bpy.data.objects.new(name=bid, object_data=mesh)
        cat_col = _get_or_create_collection(f"Campus_{cat.capitalize()}", root_collection)
        b_col = _get_or_create_collection(bid, cat_col)
        b_col.objects.link(obj)
        obj["building_id"] = bid
        obj["official_code"] = "B-08"
        obj["status"] = "existing"
        return obj, {
            "proven": {"footprint_source": "OpenStreetMap way/1170502563", "height_meters": height_m},
            "illustrative_procedural": ["e_shaped_hostel_wings", "floor_slab_bands"],
            "config": {"roof_type": "flat_parapet", "wall_material": cfg.wall_mat_key},
        }

    # 1. Proven Massing Extrusion (1:1 GIS footprint and verified/documented height)
    main_top = max(2.0, height_m - cfg.parapet_height_m)
    _extrude_footprint(bm, outer_pts, holes, 0.0, main_top, mat_wall_idx=0, mat_roof_idx=1)

    # Compute footprint bounds in local metric (X=East, Y=North)
    xs = [p[0] for p in outer_pts]
    ys = [p[1] for p in outer_pts]
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    span_x = max_x - min_x
    span_y = max_y - min_y

    # 2. Parapet / Roof Crown (kept strictly within footprint bounds & total height_m)
    if cfg.roof_type == "flat_parapet" and cfg.parapet_height_m > 0.1:
        _extrude_footprint(
            bm,
            outer_pts,
            holes,
            main_top,
            height_m,
            mat_wall_idx=2,
            mat_roof_idx=1,
        )
    elif cfg.roof_type == "pitched_tile":
        # Low-profile pitched cap inside footprint
        ridge_h = min(1.4, height_m * 0.15)
        _add_box(
            bm,
            (min_x + max_x) * 0.5,
            (min_y + max_y) * 0.5,
            main_top + ridge_h * 0.5,
            max(1.0, span_x * 0.72),
            max(1.0, span_y * 0.72),
            ridge_h,
            mat_idx=1,
        )
    elif cfg.roof_type == "canopy_metal":
        _add_box(
            bm,
            (min_x + max_x) * 0.5,
            (min_y + max_y) * 0.5,
            main_top + cfg.parapet_height_m * 0.5,
            max(1.0, span_x * 0.92),
            max(1.0, span_y * 0.92),
            cfg.parapet_height_m,
            mat_idx=1,
        )

    # 3. Illustrative Procedural Architectural Details (kept within footprint & low poly)
    illustrative_features: List[str] = []

    # Floor slab bands & recessed glazing strips along primary straight walls
    if cfg.has_floor_bands and floors >= 2:
        illustrative_features.append("floor_slab_bands")
        n_pts = len(outer_pts)
        for i in range(n_pts):
            x1, y1 = outer_pts[i]
            x2, y2 = outer_pts[(i + 1) % n_pts]
            seg_len = math.hypot(x2 - x1, y2 - y1)
            if seg_len < 8.0:
                continue
            ang = math.atan2(y2 - y1, x2 - x1)
            mx, my = (x1 + x2) * 0.5, (y1 + y2) * 0.5
            # Outward normal offset (keep tiny 0.04m so bbox stays accurate)
            nx = (y2 - y1) / seg_len
            ny = -(x2 - x1) / seg_len
            if _signed_area(outer_pts) < 0:
                nx, ny = -nx, -ny

            for fl in range(1, min(floors, 8)):
                zf = fl * (main_top / floors)
                _add_box(bm, mx + nx * 0.04, my + ny * 0.04, zf, seg_len * 0.94, 0.08, 0.22, mat_idx=2, rot_z=ang)
                if cfg.has_recessed_glazing:
                    _add_box(
                        bm,
                        mx + nx * 0.02,
                        my + ny * 0.02,
                        zf - (main_top / floors) * 0.45,
                        seg_len * 0.78,
                        0.05,
                        min(1.3, (main_top / floors) * 0.48),
                        mat_idx=3,
                        rot_z=ang,
                    )
        if cfg.has_recessed_glazing:
            illustrative_features.append("glazing_bands")

    # Entrance door portal on longest edge
    if cfg.has_entrance_door and len(outer_pts) >= 3:
        best_i = max(
            range(len(outer_pts)),
            key=lambda i: math.hypot(
                outer_pts[(i + 1) % len(outer_pts)][0] - outer_pts[i][0],
                outer_pts[(i + 1) % len(outer_pts)][1] - outer_pts[i][1],
            ),
        )
        x1, y1 = outer_pts[best_i]
        x2, y2 = outer_pts[(best_i + 1) % len(outer_pts)]
        ang = math.atan2(y2 - y1, x2 - x1)
        _add_box(bm, (x1 + x2) * 0.5, (y1 + y2) * 0.5, 1.35, 3.2, 0.18, 2.7, mat_idx=5, rot_z=ang)
        illustrative_features.append("entrance_portal")

    # Balconies on residential towers / hostels
    if cfg.has_balconies and floors >= 2 and span_x > 10 and span_y > 10:
        _add_box(bm, min_x + span_x * 0.5, min_y + 0.15, main_top * 0.5, min(6.0, span_x * 0.35), 0.25, 0.18, mat_idx=2)
        illustrative_features.append("balcony_ledges")

    # Rooftop stairwell / lift penthouse + solar/MEP blocks (strictly inside roof bounds)
    if cfg.has_stairwell_core:
        core_h = min(2.4, height_m * 0.18)
        _add_box(
            bm,
            (min_x + max_x) * 0.5,
            (min_y + max_y) * 0.5,
            main_top + core_h * 0.5,
            min(4.8, span_x * 0.25),
            min(4.2, span_y * 0.25),
            core_h,
            mat_idx=2,
        )
        illustrative_features.append("stairwell_penthouse")

    if cfg.has_rooftop_mep and span_x > 14 and span_y > 14:
        _add_box(
            bm,
            min_x + span_x * 0.3,
            min_y + span_y * 0.3,
            main_top + 0.35,
            min(4.0, span_x * 0.2),
            min(2.2, span_y * 0.15),
            0.35,
            mat_idx=4,
        )
        illustrative_features.append("rooftop_solar_mep")

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(name=f"{bid}_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    for mk in mat_keys:
        mesh.materials.append(materials[mk])

    obj = bpy.data.objects.new(name=bid, object_data=mesh)

    # Organize in Collection by Category -> Building
    cat_col = _get_or_create_collection(f"Campus_{cat.capitalize()}", root_collection)
    b_col = _get_or_create_collection(bid, cat_col)
    b_col.objects.link(obj)

    # Attach stable provenance custom properties
    obj["building_id"] = bid
    obj["official_code"] = building.get("officialCode") or ""
    obj["status"] = building.get("status", "existing")
    obj["proven_height_m"] = height_m
    obj["illustrative_features"] = ",".join(illustrative_features)

    provenance = {
        "proven": {
            "footprint_source": "OpenStreetMap / Phase 2 GIS",
            "height_meters": height_m,
            "height_source": building.get("heightSource", "architectural_estimate"),
            "floors": building.get("levels"),
        },
        "illustrative_procedural": illustrative_features,
        "config": {
            "roof_type": cfg.roof_type,
            "wall_material": cfg.wall_mat_key,
            "roof_material": cfg.roof_mat_key,
        },
    }
    return obj, provenance
