"""
Procedural Blender (bpy / bmesh) architectural templates for IISER Bhopal buildings.

Builds faithful campus architecture directly on verified footprint coordinates:
  - Academic Spine (A-01..A-10): Exposed concrete thermal mass, GFRC vertical/horizontal
    sun-breakers, recessed glazing, elevated double-roof cooling parasols, and
    landmark atrium/auditorium roofs for Lumen (A-08) & LHC Ensemble (A-10).
  - Hostels (B-01..B-08): Courtyard-preserving footprints (including 5-courtyard Hawk),
    balcony bands, terracotta corner tile accents, and rooftop solar water-heater banks.
  - Sports & Amenities: Barrel-vault Badminton Hall (C-01), Open Stage shell (C-03),
    circular Main Gate Security Rotunda (E-07), open-sided Covered Parking, and duplex villas.
  - Proposed Sites (A-17, B-09): Honest low architectural plinth pads.
"""

from __future__ import annotations

import math
from typing import Any, Dict, List, Tuple

import bmesh
import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon


def _signed_area_2d(pts: List[Tuple[float, float]]) -> float:
    area = 0.0
    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % len(pts)]
        area += x1 * y2 - x2 * y1
    return 0.5 * area


def _clean_ring(ring: List[List[float]]) -> List[Tuple[float, float]]:
    pts = [(float(p[0]), float(p[1])) for p in ring]
    if len(pts) >= 2 and math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1]) < 1e-4:
        pts = pts[:-1]
    cleaned: List[Tuple[float, float]] = []
    for p in pts:
        if not cleaned or math.hypot(p[0] - cleaned[-1][0], p[1] - cleaned[-1][1]) > 0.05:
            cleaned.append(p)
    return cleaned


def _dominant_axis(outer: List[Tuple[float, float]]) -> Tuple[float, float, float, float, float]:
    """Return (angle_rad, min_u, max_u, min_v, max_v) in oriented footprint frame."""
    best_len = -1.0
    best_ang = 0.0
    for i in range(len(outer)):
        x1, y1 = outer[i]
        x2, y2 = outer[(i + 1) % len(outer)]
        l = math.hypot(x2 - x1, y2 - y1)
        if l > best_len:
            best_len = l
            best_ang = math.atan2(y2 - y1, x2 - x1)
    ca, sa = math.cos(-best_ang), math.sin(-best_ang)
    rot_pts = [(x * ca - y * sa, x * sa + y * ca) for x, y in outer]
    return (
        best_ang,
        min(p[0] for p in rot_pts),
        max(p[0] for p in rot_pts),
        min(p[1] for p in rot_pts),
        max(p[1] for p in rot_pts),
    )


def _add_extruded_polygon_bmesh(
    bm: bmesh.types.BMesh,
    outer: List[Tuple[float, float]],
    holes: List[List[Tuple[float, float]]],
    z_bottom: float,
    z_top: float,
    mat_wall_idx: int,
    mat_cap_idx: int,
) -> None:
    if len(outer) < 3:
        return

    if _signed_area_2d(outer) < 0:
        outer = list(reversed(outer))
    norm_holes: List[List[Tuple[float, float]]] = []
    for h in holes:
        if len(h) >= 3:
            norm_holes.append(list(reversed(h)) if _signed_area_2d(h) > 0 else h)

    rings_2d = [outer] + norm_holes
    rings_vec = [[Vector((x, y, 0.0)) for x, y in ring] for ring in rings_2d]
    tris = tessellate_polygon(rings_vec)
    if not tris:
        return

    flat_pts = [p for ring in rings_2d for p in ring]
    bot_verts = [bm.verts.new((x, y, z_bottom)) for x, y in flat_pts]
    top_verts = [bm.verts.new((x, y, z_top)) for x, y in flat_pts]

    for i0, i1, i2 in tris:
        try:
            f_top = bm.faces.new((top_verts[i0], top_verts[i1], top_verts[i2]))
            f_top.material_index = mat_cap_idx
        except ValueError:
            pass
        try:
            f_bot = bm.faces.new((bot_verts[i2], bot_verts[i1], bot_verts[i0]))
            f_bot.material_index = mat_cap_idx
        except ValueError:
            pass

    offset = 0
    for ring in rings_2d:
        n = len(ring)
        for i in range(n):
            j = (i + 1) % n
            a, b = offset + i, offset + j
            try:
                f_wall = bm.faces.new((bot_verts[a], bot_verts[b], top_verts[b], top_verts[a]))
                f_wall.material_index = mat_wall_idx
            except ValueError:
                pass
        offset += n


def _add_box_bmesh(
    bm: bmesh.types.BMesh,
    center: Tuple[float, float, float],
    size: Tuple[float, float, float],
    angle_rad: float,
    mat_idx: int,
) -> None:
    hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
    ca, sa = math.cos(angle_rad), math.sin(angle_rad)
    cx, cy, cz = center

    local_corners = [
        (-hx, -hy, -hz), (hx, -hy, -hz), (hx, hy, -hz), (-hx, hy, -hz),
        (-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz),
    ]
    verts = [
        bm.verts.new((cx + lx * ca - ly * sa, cy + lx * sa + ly * ca, cz + lz))
        for lx, ly, lz in local_corners
    ]
    quads = [
        (0, 3, 2, 1), (4, 5, 6, 7),
        (0, 1, 5, 4), (1, 2, 6, 5),
        (2, 3, 7, 6), (3, 0, 4, 7),
    ]
    for q in quads:
        try:
            f = bm.faces.new([verts[idx] for idx in q])
            f.material_index = mat_idx
        except ValueError:
            pass


def _add_cylinder_bmesh(
    bm: bmesh.types.BMesh,
    center: Tuple[float, float, float],
    radius: float,
    height: float,
    segments: int,
    mat_idx: int,
) -> None:
    cx, cy, cz = center
    hz = height * 0.5
    bot_ring = []
    top_ring = []
    for i in range(segments):
        a = 2.0 * math.pi * i / segments
        px = cx + radius * math.cos(a)
        py = cy + radius * math.sin(a)
        bot_ring.append(bm.verts.new((px, py, cz - hz)))
        top_ring.append(bm.verts.new((px, py, cz + hz)))
    try:
        fb = bm.faces.new(list(reversed(bot_ring)))
        fb.material_index = mat_idx
        ft = bm.faces.new(top_ring)
        ft.material_index = mat_idx
    except ValueError:
        pass
    for i in range(segments):
        j = (i + 1) % segments
        try:
            fw = bm.faces.new((bot_ring[i], bot_ring[j], top_ring[j], top_ring[i]))
            fw.material_index = mat_idx
        except ValueError:
            pass


def _add_gable_roof_bmesh(
    bm: bmesh.types.BMesh,
    outer: List[Tuple[float, float]],
    z_base: float,
    ridge_height: float,
    overhang: float,
    mat_idx: int,
) -> None:
    if len(outer) < 3:
        return
    ang, min_u, max_u, min_v, max_v = _dominant_axis(outer)
    min_u -= overhang
    max_u += overhang
    min_v -= overhang
    max_v += overhang
    mid_v = 0.5 * (min_v + max_v)
    ca, sa = math.cos(ang), math.sin(ang)

    def to_world(u: float, v: float, z: float):
        return (u * ca - v * sa, u * sa + v * ca, z)

    c00 = bm.verts.new(to_world(min_u, min_v, z_base))
    c10 = bm.verts.new(to_world(max_u, min_v, z_base))
    c11 = bm.verts.new(to_world(max_u, max_v, z_base))
    c01 = bm.verts.new(to_world(min_u, max_v, z_base))
    r0 = bm.verts.new(to_world(min_u + overhang * 0.4, mid_v, z_base + ridge_height))
    r1 = bm.verts.new(to_world(max_u - overhang * 0.4, mid_v, z_base + ridge_height))

    for fverts in [
        (c00, c10, r1, r0),
        (c11, c01, r0, r1),
        (c01, c00, r0),
        (c10, c11, r1),
        (c00, c01, c11, c10),
    ]:
        try:
            f = bm.faces.new(fverts)
            f.material_index = mat_idx
        except ValueError:
            pass


def _add_barrel_vault_roof(
    bm: bmesh.types.BMesh,
    outer: List[Tuple[float, float]],
    z_base: float,
    arch_height: float,
    mat_idx: int,
    mat_rib_idx: int,
) -> None:
    """Curved barrel-vault steel roof for indoor sports halls (C-01 Badminton Hall)."""
    ang, min_u, max_u, min_v, max_v = _dominant_axis(outer)
    min_u -= 0.6
    max_u += 0.6
    min_v -= 0.6
    max_v += 0.6
    ca, sa = math.cos(ang), math.sin(ang)
    n_arc = 7

    def to_w(u: float, v: float, z: float):
        return (u * ca - v * sa, u * sa + v * ca, z)

    front_verts = []
    back_verts = []
    for i in range(n_arc + 1):
        t = i / n_arc
        v = min_v + (max_v - min_v) * t
        z = z_base + arch_height * math.sin(math.pi * t)
        front_verts.append(bm.verts.new(to_w(min_u, v, z)))
        back_verts.append(bm.verts.new(to_w(max_u, v, z)))

    for i in range(n_arc):
        try:
            f = bm.faces.new((front_verts[i], front_verts[i + 1], back_verts[i + 1], back_verts[i]))
            f.material_index = mat_idx
        except ValueError:
            pass

    # End gable infill walls
    try:
        ff = bm.faces.new(front_verts)
        ff.material_index = mat_rib_idx
        fb = bm.faces.new(list(reversed(back_verts)))
        fb.material_index = mat_rib_idx
    except ValueError:
        pass


def _add_facade_details(
    bm: bmesh.types.BMesh,
    outer: List[Tuple[float, float]],
    height: float,
    levels: int,
    mat_band_idx: int,
    mat_glass_idx: int,
    mat_trim_idx: int,
    mat_fin_idx: int,
    add_sunbreakers: bool,
    fin_depth: float = 0.0,
) -> None:
    if _signed_area_2d(outer) < 0:
        outer = list(reversed(outer))

    n = len(outer)
    floor_h = height / max(1, levels)

    for i in range(n):
        x1, y1 = outer[i]
        x2, y2 = outer[(i + 1) % n]
        dx = x2 - x1
        dy = y2 - y1
        seg_len = math.hypot(dx, dy)
        if seg_len < 3.4:
            continue

        ang = math.atan2(dy, dx)
        nx = dy / seg_len
        ny = -dx / seg_len
        mx = 0.5 * (x1 + x2)
        my = 0.5 * (y1 + y2)

        # Horizontal slab / sun-shading bands per floor
        for lvl in range(1, levels + 1):
            z_band = min(height, lvl * floor_h)
            ledge_depth = 0.36 if (add_sunbreakers and lvl < levels) else 0.16
            _add_box_bmesh(
                bm,
                (mx + nx * (ledge_depth * 0.42), my + ny * (ledge_depth * 0.42), z_band - 0.09),
                (seg_len + 0.10, ledge_depth, 0.22),
                ang,
                mat_band_idx,
            )

        # Window bays & GFRC vertical louvers for segments >= 5.2m
        if seg_len >= 5.2:
            num_bays = max(1, min(12, int((seg_len - 1.2) // 3.2)))
            bay_step = (seg_len - 1.4) / num_bays
            win_w = min(2.3, bay_step * 0.70)
            win_h = max(1.0, floor_h * 0.50)

            if fin_depth > 0.05 and num_bays >= 2:
                for b_idx in range(num_bays + 1):
                    dist_fin = 0.7 + b_idx * bay_step
                    fx = x1 + (dx / seg_len) * dist_fin + nx * (fin_depth * 0.45)
                    fy = y1 + (dy / seg_len) * dist_fin + ny * (fin_depth * 0.45)
                    _add_box_bmesh(bm, (fx, fy, height * 0.5 + 0.15), (0.22, fin_depth, height - 0.35), ang, mat_fin_idx)

            for lvl in range(levels):
                z_win = lvl * floor_h + floor_h * 0.52
                if z_win + win_h * 0.5 > height - 0.3:
                    continue
                for b_idx in range(num_bays):
                    dist_along = 0.7 + (b_idx + 0.5) * bay_step
                    wx = x1 + (dx / seg_len) * dist_along + nx * 0.05
                    wy = y1 + (dy / seg_len) * dist_along + ny * 0.05
                    _add_box_bmesh(bm, (wx, wy, z_win), (win_w, 0.09, win_h), ang, mat_glass_idx)
                    _add_box_bmesh(
                        bm,
                        (wx + nx * 0.04, wy + ny * 0.04, z_win - win_h * 0.5 - 0.04),
                        (win_w + 0.14, 0.16, 0.08),
                        ang,
                        mat_trim_idx,
                    )


def _point_in_poly(x: float, y: float, poly: List[Tuple[float, float]]) -> bool:
    inside = False
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        if ((y1 > y) != (y2 > y)) and (x < (x2 - x1) * (y - y1) / (y2 - y1 + 1e-9) + x1):
            inside = not inside
    return inside


def _safe_roof_anchor(outer: List[Tuple[float, float]]) -> Tuple[float, float]:
    """Find an interior anchor point safely inside non-convex/L-shaped footprints."""
    if _point_in_poly(0.0, 0.0, outer):
        return (0.0, 0.0)
    # Try midpoints toward each vertex from centroid
    for vx, vy in outer:
        px, py = vx * 0.45, vy * 0.45
        if _point_in_poly(px, py, outer):
            return (px, py)
    # Fallback to triangle centroid of first valid ear
    return (sum(p[0] for p in outer[:3]) / 3.0, sum(p[1] for p in outer[:3]) / 3.0)


def _add_double_roof_parasol(
    bm: bmesh.types.BMesh,
    outer: List[Tuple[float, float]],
    z_roof: float,
    mat_parasol_idx: int,
    mat_post_idx: int,
) -> None:
    """Elevated partial double-roof cooling canopy with posts verified inside the roof polygon."""
    ang, min_u, max_u, min_v, max_v = _dominant_axis(outer)
    span_u = max_u - min_u
    span_v = max_v - min_v
    if span_u < 16 or span_v < 14:
        return
    ca, sa = math.cos(ang), math.sin(ang)

    # Try placing centered on dominant frame, else shrink onto safe interior anchor
    ax, ay = _safe_roof_anchor(outer)
    for scale in (0.42, 0.30):
        pw = span_u * scale
        pd = span_v * scale
        posts = []
        all_inside = True
        for su in (-0.40 * pw, 0.40 * pw):
            for sv in (-0.40 * pd, 0.40 * pd):
                px = ax + su * ca - sv * sa
                py = ay + su * sa + sv * ca
                if not _point_in_poly(px, py, outer):
                    all_inside = False
                    break
                posts.append((px, py))
            if not all_inside:
                break
        if all_inside:
            _add_box_bmesh(bm, (ax, ay, z_roof + 1.45), (pw, pd, 0.22), ang, mat_parasol_idx)
            for px, py in posts:
                _add_box_bmesh(bm, (px, py, z_roof + 0.72), (0.34, 0.34, 1.45), ang, mat_post_idx)
            return


def _add_rooftop_details(
    bm: bmesh.types.BMesh,
    outer: List[Tuple[float, float]],
    holes: List[List[Tuple[float, float]]],
    height: float,
    roof_style: str,
    code: str | None,
    mat_roof_idx: int,
    mat_band_idx: int,
    mat_glass_idx: int,
    mat_solar_idx: int,
    mat_canopy_idx: int,
    mat_timber_idx: int,
    mat_tile_idx: int,
    mat_gfrc_idx: int,
) -> None:
    xs = [p[0] for p in outer]
    ys = [p[1] for p in outer]
    span_x = max(xs) - min(xs)
    span_y = max(ys) - min(ys)

    if roof_style == "proposed_pad":
        return

    if roof_style == "barrel_vault":
        _add_barrel_vault_roof(bm, outer, z_base=height, arch_height=2.8, mat_idx=mat_canopy_idx, mat_rib_idx=mat_band_idx)
        return

    if roof_style == "rotunda_canopy":
        _add_cylinder_bmesh(bm, (0.0, 0.0, height + 0.35), radius=7.6, height=0.45, segments=20, mat_idx=mat_canopy_idx)
        _add_cylinder_bmesh(bm, (0.0, 0.0, height - 0.1), radius=6.4, height=0.8, segments=20, mat_idx=mat_glass_idx)
        _add_box_bmesh(bm, (0.0, 9.5, 1.15), (0.24, 8.5, 0.18), 0.0, mat_tile_idx)
        return

    if roof_style in ("pitched_canopy", "stage_canopy", "curved_canopy"):
        mat_p = mat_tile_idx if (code and code.startswith("F-")) else mat_timber_idx if roof_style == "pitched_canopy" else mat_canopy_idx
        _add_gable_roof_bmesh(
            bm,
            outer,
            z_base=height,
            ridge_height=min(3.0, max(1.4, min(span_x, span_y) * 0.16)),
            overhang=0.85,
            mat_idx=mat_p,
        )
        return

    # Roof parapet cap (PRESERVES courtyard holes!)
    _add_extruded_polygon_bmesh(bm, outer, holes, height, height + 0.45, mat_band_idx, mat_roof_idx)

    # Landmark A-08: Central Library (Lumen) stepped clerestory reading atrium
    if code == "A-08" or roof_style == "clerestory_atrium":
        ang, min_u, max_u, min_v, max_v = _dominant_axis(outer)
        ax, ay = _safe_roof_anchor(outer)
        atr_u = min(16.0, (max_u - min_u) * 0.32)
        atr_v = min(13.0, (max_v - min_v) * 0.34)
        _add_box_bmesh(bm, (ax, ay, height + 1.85), (atr_u, atr_v, 2.8), ang, mat_glass_idx)
        _add_box_bmesh(bm, (ax, ay, height + 3.45), (atr_u + 2.0, atr_v + 2.0, 0.42), ang, mat_gfrc_idx)
        return

    # Landmark A-10: LHC Ensemble stepped auditorium volume
    if code == "A-10" or roof_style == "tiered_auditorium":
        ang, min_u, max_u, min_v, max_v = _dominant_axis(outer)
        ax, ay = _safe_roof_anchor(outer)
        fly_u = min(22.0, (max_u - min_u) * 0.32)
        fly_v = min(18.0, (max_v - min_v) * 0.34)
        _add_box_bmesh(bm, (ax, ay, height + 2.2), (fly_u, fly_v, 3.8), ang, mat_band_idx)
        _add_box_bmesh(bm, (ax, ay, height + 4.3), (fly_u + 1.6, fly_v + 1.6, 0.38), ang, mat_canopy_idx)
        return

    # Academic double-roof cooling parasol
    if roof_style in ("parapet_courtyard", "parapet_louver", "parapet_flat") and code and code.startswith("A-") and not holes:
        _add_double_roof_parasol(bm, outer, height + 0.45, mat_gfrc_idx, mat_band_idx)

    # Hostels: terracotta corner stairhead accents + rooftop solar water-heater banks
    if roof_style == "parapet_solar":
        if span_x > 16 and span_y > 16:
            # Place solar arrays safely along the outer perimeter wing
            vx, vy = outer[0][0] * 0.65, outer[0][1] * 0.65
            if _point_in_poly(vx, vy, outer):
                for k in (-1, 0, 1):
                    _add_box_bmesh(bm, (vx + k * 4.5, vy, height + 0.85), (3.4, 1.9, 0.16), 0.12, mat_solar_idx)
            sx, sy = outer[len(outer) // 2][0] * 0.65, outer[len(outer) // 2][1] * 0.65
            if _point_in_poly(sx, sy, outer):
                _add_box_bmesh(bm, (sx, sy, height + 1.25), (4.4, 4.4, 1.8), 0.0, mat_tile_idx)

    # Apartment towers: elevator core penthouse
    if roof_style == "parapet_lift":
        ax, ay = _safe_roof_anchor(outer)
        _add_box_bmesh(bm, (ax, ay, height + 1.7), (5.6, 5.0, 2.8), 0.0, mat_band_idx)
        _add_box_bmesh(bm, (ax, ay, height + 3.25), (6.2, 5.6, 0.3), 0.0, mat_canopy_idx)


def _add_entrance_portico(
    bm: bmesh.types.BMesh,
    outer: List[Tuple[float, float]],
    building: Dict[str, Any],
    mat_canopy_idx: int,
    mat_glass_idx: int,
    mat_col_idx: int,
    is_landmark: bool,
) -> None:
    entrance_three = building.get("entranceThree")
    cx, cy = building["centroidLocal"]
    if entrance_three:
        tx = entrance_three[0] - cx
        ty = -entrance_three[2] - cy
    else:
        tx, ty = 0.0, -100.0

    best_score = -1e9
    best_edge = None
    if _signed_area_2d(outer) < 0:
        outer = list(reversed(outer))

    for i in range(len(outer)):
        x1, y1 = outer[i]
        x2, y2 = outer[(i + 1) % len(outer)]
        seg_len = math.hypot(x2 - x1, y2 - y1)
        if seg_len < 4.5:
            continue
        mx, my = 0.5 * (x1 + x2), 0.5 * (y1 + y2)
        nx, ny = (y2 - y1) / seg_len, -(x2 - x1) / seg_len
        vx, vy = tx - mx, ty - my
        vlen = math.hypot(vx, vy) or 1.0
        dot = (nx * vx + ny * vy) / vlen
        score = dot * 10.0 + min(seg_len, 24.0) * 0.15
        if score > best_score:
            best_score = score
            best_edge = (mx, my, nx, ny, math.atan2(y2 - y1, x2 - x1))

    if best_edge:
        mx, my, nx, ny, ang = best_edge
        w = 7.6 if is_landmark else 4.6
        d = 3.6 if is_landmark else 2.6
        h_canopy = 4.4 if is_landmark else 3.5
        _add_box_bmesh(bm, (mx + nx * 0.25, my + ny * 0.25, h_canopy * 0.48), (w * 0.8, 0.45, h_canopy - 0.3), ang, mat_glass_idx)
        _add_box_bmesh(bm, (mx + nx * (d * 0.52), my + ny * (d * 0.52), h_canopy), (w + 0.8, d, 0.32), ang, mat_canopy_idx)
        if is_landmark:
            ca, sa = math.cos(ang), math.sin(ang)
            for sx in (-w * 0.42, 0.0, w * 0.42):
                px = mx + nx * (d * 0.85) + sx * ca
                py = my + ny * (d * 0.85) + sx * sa
                _add_box_bmesh(bm, (px, py, h_canopy * 0.5), (0.36, 0.36, h_canopy), ang, mat_col_idx)


def build_campus_building_object(
    building: Dict[str, Any],
    materials: Dict[str, bpy.types.Material],
) -> bpy.types.Object:
    name = building["id"]
    outer = _clean_ring(building["footprintLocalRel"])
    holes = [_clean_ring(h) for h in building.get("holesLocalRel", [])]
    height = float(building["heightMeters"])
    levels = int(building.get("levels") or max(1, round(height / 3.4)))
    category = building.get("category", "other")
    style = building.get("style", "generic_campus")
    roof_style = building.get("roofStyle", "parapet_flat")
    code = building.get("officialCode")
    is_landmark = bool(building.get("isLandmark"))

    mesh = bpy.data.meshes.new(name + "_mesh")
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    mat_slots = [
        materials["brick"],         # 0
        materials["hostel_brick"],  # 1
        materials["sandstone"],     # 2
        materials["concrete"],      # 3
        materials["roof"],          # 4
        materials["canopy_metal"],  # 5
        materials["glass"],         # 6
        materials["solar"],         # 7
        materials["timber"],        # 8
        materials["amenity_green"], # 9
        materials["service_slate"], # 10
        materials["trim"],          # 11
        materials["gfrc"],          # 12
        materials["tile_roof"],     # 13
    ]
    for m in mat_slots:
        obj.data.materials.append(m)

    bm = bmesh.new()

    # Special case: Proposed site pad (A-17, B-09)
    if style == "proposed_pad":
        _add_extruded_polygon_bmesh(bm, outer, holes, -1.5, 0.45, mat_wall_idx=3, mat_cap_idx=12)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        return obj

    # Special case: Open-sided covered parking shed (way/997714559)
    if style == "covered_parking":
        _add_extruded_polygon_bmesh(bm, outer, [], -1.5, 0.25, mat_wall_idx=3, mat_cap_idx=3)
        ang, min_u, max_u, min_v, max_v = _dominant_axis(outer)
        ca, sa = math.cos(ang), math.sin(ang)
        _add_gable_roof_bmesh(bm, outer, z_base=3.0, ridge_height=0.8, overhang=0.6, mat_idx=5)
        for u_frac in (0.15, 0.5, 0.85):
            for v_frac in (0.15, 0.85):
                u = min_u + (max_u - min_u) * u_frac
                v = min_v + (max_v - min_v) * v_frac
                _add_box_bmesh(bm, (u * ca - v * sa, u * sa + v * ca, 1.6), (0.28, 0.28, 2.8), ang, 5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        return obj

    # Wall material selection reflecting IISER Bhopal's real material zoning
    if code in ("A-08", "A-10"):
        wall_idx = 3   # Exposed concrete primary mass for Library & LHC
    elif category == "academic":
        wall_idx = 0   # Exposed brick + GFRC concrete louvers
    elif category == "hostel":
        wall_idx = 1   # Warm terracotta hostels
    elif category == "residential":
        wall_idx = 2   # Sandstone apartment towers & duplexes
    elif category == "amenity":
        wall_idx = 9 if style != "visitors_hostel" else 2
    elif category == "sports":
        wall_idx = 2
    elif category == "service":
        wall_idx = 10 if code != "E-07" else 2
    else:
        wall_idx = 3

    # 1. Foundation plinth skirt (-1.8m to 0.35m)
    _add_extruded_polygon_bmesh(bm, outer, holes, -1.8, 0.35, mat_wall_idx=3, mat_cap_idx=3)

    # 2. Main architectural mass (0.35m to height)
    _add_extruded_polygon_bmesh(bm, outer, holes, 0.35, height, mat_wall_idx=wall_idx, mat_cap_idx=4)

    # 3. Facade slab bands, recessed glazing & GFRC fins
    fin_depth = 0.48 if (category == "academic" and levels >= 3) else 0.0
    _add_facade_details(
        bm,
        outer,
        height=height,
        levels=levels,
        mat_band_idx=12 if category == "academic" else 3,
        mat_glass_idx=6,
        mat_trim_idx=11,
        mat_fin_idx=12 if category == "academic" else wall_idx,
        add_sunbreakers=(category in ("academic", "residential", "hostel")),
        fin_depth=fin_depth,
    )

    # 4. Rooftop architecture
    _add_rooftop_details(
        bm,
        outer,
        holes,
        height=height,
        roof_style=roof_style,
        code=code,
        mat_roof_idx=4,
        mat_band_idx=3,
        mat_glass_idx=6,
        mat_solar_idx=7,
        mat_canopy_idx=5,
        mat_timber_idx=8,
        mat_tile_idx=13,
        mat_gfrc_idx=12,
    )

    # 5. Entrance portico oriented to nearest verified walkway
    if building.get("areaM2", 0) > 65 and style not in ("service_shed", "gate_security"):
        _add_entrance_portico(
            bm,
            outer,
            building,
            mat_canopy_idx=5,
            mat_glass_idx=6,
            mat_col_idx=12,
            is_landmark=is_landmark,
        )

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    return obj
