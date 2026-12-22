"""
Blender 4.0+ procedural environment & vegetation generator for IISERB Digital Twin (Phase 6).

Generates:
  1. public/models/environment/campus_terrain.glb (continuous DEM terrain mesh, Y-up, 1:1 metric)
  2. public/models/environment/tree_broadleaf_lod0.glb (low-poly instancing tree)
  3. public/models/environment/tree_broadleaf_lod1.glb (multi-crown detailed tree)
  4. public/models/environment/tree_palm_lod0.glb (avenue palm tree)
  5. public/models/environment/campus_bench_lod1.glb (outdoor seating bench)
  6. public/models/environment/environment_manifest.json (confirmed vs illustrative metadata)

Usage:
  "D:/Softwares/Blender/blender.exe" --background --python scripts/blender/generate_environment.py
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

from materials import _make_pbr_material

ENV_DATA_PATH = ROOT_DIR / "public" / "data" / "campus_environment.json"
OUT_ENV_DIR = ROOT_DIR / "public" / "models" / "environment"


def clear_scene() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.collections):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def export_glb(obj: bpy.types.Object, out_path: Path) -> int:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_normals=True,
        export_texcoords=False,
        export_colors=False,
    )
    return out_path.stat().st_size


def build_terrain_mesh(env_data: Dict[str, Any]) -> bpy.types.Object:
    terrain = env_data["terrain"]
    grid = terrain["gridLocal"]
    rows = len(grid)
    cols = len(grid[0])

    bm = bmesh.new()
    vert_grid: List[List[bmesh.types.BMVert]] = []
    for r in range(rows):
        row_verts = []
        for c in range(cols):
            east_m, north_m, elev_m = grid[r][c]
            v = bm.verts.new((float(east_m), float(north_m), float(elev_m)))
            row_verts.append(v)
        vert_grid.append(row_verts)

    for r in range(rows - 1):
        for c in range(cols - 1):
            v1 = vert_grid[r][c]
            v2 = vert_grid[r][c + 1]
            v3 = vert_grid[r + 1][c + 1]
            v4 = vert_grid[r + 1][c]
            bm.faces.new((v1, v2, v3, v4))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("CampusTerrain_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    mat_terrain = _make_pbr_material("Mat_CampusGround", (0.58, 0.62, 0.50, 1.0), roughness=0.94, metallic=0.02)
    mesh.materials.append(mat_terrain)
    obj = bpy.data.objects.new("IISERB_Campus_Terrain", mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build_tree_broadleaf(lod: str) -> bpy.types.Object:
    bm = bmesh.new()
    mat_trunk = _make_pbr_material("Mat_TreeTrunk", (0.28, 0.19, 0.12, 1.0), roughness=0.92)
    mat_leaf = _make_pbr_material("Mat_TreeCanopy", (0.22, 0.39, 0.19, 1.0), roughness=0.86)

    segs = 6 if lod == "LOD0" else 10
    # Trunk
    res_t = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=0.28,
        radius2=0.16,
        depth=2.6,
    )
    for v in res_t["verts"]:
        v.co.z += 1.3
    for f in bm.faces:
        f.material_index = 0

    # Canopy
    if lod == "LOD0":
        res_c = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=2.3)
        for v in res_c["verts"]:
            v.co.z = v.co.z * 0.85 + 3.8
        for f in bm.faces:
            if all(v in res_c["verts"] for v in f.verts):
                f.material_index = 1
    else:
        crowns = [(0.0, 0.0, 4.1, 2.3), (0.9, 0.6, 3.6, 1.5), (-0.8, -0.5, 3.5, 1.45), (0.3, -0.8, 3.7, 1.35)]
        for cx, cy, cz, rad in crowns:
            res_c = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=rad)
            for v in res_c["verts"]:
                v.co.x += cx
                v.co.y += cy
                v.co.z = v.co.z * 0.82 + cz
            for f in bm.faces:
                if all(v in res_c["verts"] for v in f.verts):
                    f.material_index = 1

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(f"TreeBroadleaf_{lod}_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat_trunk)
    mesh.materials.append(mat_leaf)
    obj = bpy.data.objects.new(f"TreeBroadleaf_{lod}", mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build_tree_palm() -> bpy.types.Object:
    bm = bmesh.new()
    mat_trunk = _make_pbr_material("Mat_PalmTrunk", (0.36, 0.28, 0.20, 1.0), roughness=0.9)
    mat_frond = _make_pbr_material("Mat_PalmFrond", (0.25, 0.43, 0.20, 1.0), roughness=0.82)

    res_t = bmesh.ops.create_cone(bm, cap_ends=True, segments=7, radius1=0.22, radius2=0.12, depth=5.4)
    for v in res_t["verts"]:
        v.co.z += 2.7
    for f in bm.faces:
        f.material_index = 0

    for k in range(6):
        ang = k * (math.pi * 2 / 6)
        res_f = bmesh.ops.create_cube(bm, size=1.0)
        for v in res_f["verts"]:
            lx = v.co.x * 2.2 + 1.1
            ly = v.co.y * 0.55
            lz = v.co.z * 0.12 - (lx * 0.14)
            v.co = Vector((
                lx * math.cos(ang) - ly * math.sin(ang),
                lx * math.sin(ang) + ly * math.cos(ang),
                lz + 5.4,
            ))
        for f in bm.faces:
            if all(v in res_f["verts"] for v in f.verts):
                f.material_index = 1

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("TreePalm_LOD0_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat_trunk)
    mesh.materials.append(mat_frond)
    obj = bpy.data.objects.new("TreePalm_LOD0", mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build_campus_bench() -> bpy.types.Object:
    bm = bmesh.new()
    mat_wood = _make_pbr_material("Mat_BenchWood", (0.35, 0.21, 0.11, 1.0), roughness=0.75)
    mat_metal = _make_pbr_material("Mat_BenchIron", (0.18, 0.20, 0.22, 1.0), roughness=0.45, metallic=0.6)

    parts = [
        (0.0, 0.0, 0.45, 1.8, 0.5, 0.08, 0),
        (0.0, -0.22, 0.78, 1.8, 0.07, 0.42, 0),
        (-0.75, 0.0, 0.22, 0.08, 0.46, 0.44, 1),
        (0.75, 0.0, 0.22, 0.08, 0.46, 0.44, 1),
    ]
    for cx, cy, cz, sx, sy, sz, mid in parts:
        res = bmesh.ops.create_cube(bm, size=1.0)
        for v in res["verts"]:
            v.co = Vector((v.co.x * sx + cx, v.co.y * sy + cy, v.co.z * sz + cz))
        for f in bm.faces:
            if all(v in res["verts"] for v in f.verts):
                f.material_index = mid

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("CampusBench_LOD1_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat_wood)
    mesh.materials.append(mat_metal)
    obj = bpy.data.objects.new("CampusBench_LOD1", mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def main() -> None:
    OUT_ENV_DIR.mkdir(parents=True, exist_ok=True)
    env_data = json.loads(ENV_DATA_PATH.read_text(encoding="utf-8"))

    assets = []
    specs = [
        ("campus_terrain", "confirmed", "Copernicus DEM GLO-90 (~90m posting)", lambda: build_terrain_mesh(env_data)),
        ("tree_broadleaf_lod0", "illustrative", "Procedural low-poly instanced vegetation", lambda: build_tree_broadleaf("LOD0")),
        ("tree_broadleaf_lod1", "illustrative", "Procedural detailed multi-crown vegetation", lambda: build_tree_broadleaf("LOD1")),
        ("tree_palm_lod0", "illustrative", "Procedural avenue palm", build_tree_palm),
        ("campus_bench_lod1", "illustrative", "Procedural outdoor seating", build_campus_bench),
    ]

    for name, classification, source_note, builder in specs:
        clear_scene()
        obj = builder()
        polys = len(obj.data.polygons)
        out_path = OUT_ENV_DIR / f"{name}.glb"
        size_b = export_glb(obj, out_path)
        assets.append(
            {
                "id": name,
                "classification": classification,
                "sourceNote": source_note,
                "modelUrl": f"/models/environment/{name}.glb",
                "polygons": polys,
                "fileBytes": size_b,
            }
        )

    manifest = {
        "project": "IISERB Digital Twin",
        "phase": "Phase 6 - Campus Environment & Vegetation",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "blenderVersion": bpy.app.version_string,
        "assets": assets,
    }
    (OUT_ENV_DIR / "environment_manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Phase 6 Blender environment export complete: {len(assets)} assets.")


if __name__ == "__main__":
    main()
