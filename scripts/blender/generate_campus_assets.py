"""
Master Blender Python script to procedurally generate and export optimized GLB models
for every verified IISER Bhopal building in `public/data/campus_buildings.json`.

Execution (Blender 4.0+):
  "D:/Softwares/Blender/blender.exe" --background --python scripts/blender/generate_campus_assets.py

Outputs:
  - public/models/buildings/<building_id>.glb (59 individual GLB models, Y-up)
  - public/models/asset_manifest.json (triangle/vertex counts, file sizes, Z-up -> Y-up metadata)
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import bpy

BLENDER_SCRIPTS_DIR = Path(__file__).resolve().parent
ROOT_DIR = BLENDER_SCRIPTS_DIR.parents[1]
if str(BLENDER_SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(BLENDER_SCRIPTS_DIR))

from building_templates import build_campus_building_object
from materials import get_campus_materials

DATA_PATH = ROOT_DIR / "public" / "data" / "campus_buildings.json"
OUT_BUILDINGS_DIR = ROOT_DIR / "public" / "models" / "buildings"
OUT_MANIFEST_PATH = ROOT_DIR / "public" / "models" / "asset_manifest.json"


def clear_scene() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.collections):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def export_object_glb(obj: bpy.types.Object, out_path: Path) -> None:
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


def main() -> None:
    OUT_BUILDINGS_DIR.mkdir(parents=True, exist_ok=True)

    dataset = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    buildings = dataset["buildings"]
    print(f"Generating Blender procedural GLBs for {len(buildings)} IISERB buildings...")

    clear_scene()
    materials = get_campus_materials()

    manifest_items = []
    total_bytes = 0
    total_polys = 0

    for idx, b in enumerate(buildings, start=1):
        obj = build_campus_building_object(b, materials)
        poly_count = len(obj.data.polygons)
        vert_count = len(obj.data.vertices)

        out_path = OUT_BUILDINGS_DIR / f"{b['id']}.glb"
        export_object_glb(obj, out_path)

        size_bytes = out_path.stat().st_size
        total_bytes += size_bytes
        total_polys += poly_count

        manifest_items.append(
            {
                "id": b["id"],
                "officialCode": b.get("officialCode"),
                "name": b["name"],
                "file": f"/models/buildings/{b['id']}.glb",
                "vertices": vert_count,
                "polygons": poly_count,
                "sizeBytes": size_bytes,
            }
        )

        # Clean up mesh data after export to keep Blender memory minimal
        mesh_data = obj.data
        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.meshes.remove(mesh_data, do_unlink=True)

        if idx % 15 == 0 or idx == len(buildings):
            print(f"  [{idx}/{len(buildings)}] Exported {out_path.name} ({poly_count} polys, {size_bytes/1024:.1f} KB)")

    manifest = {
        "generator": f"Blender {bpy.app.version_string}",
        "axisConvention": "Exported with export_yup=True: Blender (X=East, Y=North, Z=Up) -> glTF/Three.js (X=East, Y=Up, Z=-North)",
        "buildingCount": len(manifest_items),
        "totalPolygons": total_polys,
        "totalSizeKB": round(total_bytes / 1024, 1),
        "assets": manifest_items,
    }
    OUT_MANIFEST_PATH.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"DONE: {len(manifest_items)} GLBs exported ({total_polys} polys total, {total_bytes/1024:.1f} KB).")


if __name__ == "__main__":
    main()
