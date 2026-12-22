"""
Master repeatable Blender CLI pipeline for IISERB Digital Twin (Phase 4).

Usage:
  "D:/Softwares/Blender/blender.exe" --background --python scripts/blender/generate_campus.py
  "D:/Softwares/Blender/blender.exe" --background --python scripts/blender/generate_campus.py -- --ids A-01 A-08
  "D:/Softwares/Blender/blender.exe" --background --python scripts/blender/generate_campus.py -- --only-changed
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

import bpy

BLENDER_DIR = Path(__file__).resolve().parent
ROOT_DIR = BLENDER_DIR.parents[1]
if str(BLENDER_DIR) not in sys.path:
    sys.path.insert(0, str(BLENDER_DIR))

from export_glb import export_building_glb
from generate_building import generate_building_object
from materials import get_campus_materials

DATA_PATH = ROOT_DIR / "public" / "data" / "campus_buildings.json"
OUT_MODELS_DIR = ROOT_DIR / "public" / "models" / "buildings"
OUT_MANIFEST_PATH = ROOT_DIR / "public" / "models" / "asset_manifest.json"


def clear_scene() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.collections):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def building_fingerprint_hash(b: Dict[str, Any]) -> str:
    payload = json.dumps(
        {
            "footprintLocalRel": b.get("footprintLocalRel"),
            "holesLocalRel": b.get("holesLocalRel"),
            "heightMeters": b.get("heightMeters"),
            "levels": b.get("levels"),
            "category": b.get("category"),
            "roofStyle": b.get("roofStyle"),
        },
        sort_keys=True,
    ).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()[:16]


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Generate IISERB Campus GLB models")
    parser.add_argument("--ids", nargs="*", default=None, help="Specific building IDs or officialCodes to regenerate")
    parser.add_argument("--only-changed", action="store_true", help="Only regenerate buildings whose geometry/metadata hash changed")
    return parser.parse_args(argv)


def main() -> None:
    args = parse_args()
    OUT_MODELS_DIR.mkdir(parents=True, exist_ok=True)

    dataset = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    buildings: List[Dict[str, Any]] = dataset["buildings"]

    existing_manifest: Dict[str, Any] = {}
    if OUT_MANIFEST_PATH.exists():
        try:
            old = json.loads(OUT_MANIFEST_PATH.read_text(encoding="utf-8"))
            existing_manifest = {item["id"]: item for item in old.get("assets", [])}
        except Exception:
            existing_manifest = {}

    clear_scene()
    materials = get_campus_materials()
    root_col = bpy.context.scene.collection

    assets_out: List[Dict[str, Any]] = []
    regenerated_count = 0
    verified_scale_count = 0
    total_polys = 0
    total_bytes = 0

    for b in buildings:
        bid = b["id"]
        code = b.get("officialCode") or ""
        b_hash = building_fingerprint_hash(b)
        out_path = OUT_MODELS_DIR / f"{bid}.glb"

        should_generate = True
        if args.ids:
            should_generate = bid in args.ids or code in args.ids
        elif args.only_changed and bid in existing_manifest:
            if existing_manifest[bid].get("source_hash") == b_hash and out_path.exists():
                should_generate = False

        if not should_generate and bid in existing_manifest:
            item = existing_manifest[bid]
            assets_out.append(item)
            total_polys += item.get("polygons", 0)
            total_bytes += item.get("file_bytes", 0)
            if item.get("validation", {}).get("scale_verified"):
                verified_scale_count += 1
            continue

        obj, provenance = generate_building_object(b, materials, root_col)
        poly_count = len(obj.data.polygons)
        vert_count = len(obj.data.vertices)
        validation = export_building_glb(obj, out_path, b["footprintLocalRel"], float(b["heightMeters"]))

        regenerated_count += 1
        total_polys += poly_count
        total_bytes += validation["file_bytes"]
        if validation["scale_verified"]:
            verified_scale_count += 1

        assets_out.append(
            {
                "id": bid,
                "officialCode": code or None,
                "name": b.get("name"),
                "category": b.get("category"),
                "modelUrl": f"/models/buildings/{bid}.glb",
                "polygons": poly_count,
                "vertices": vert_count,
                "file_bytes": validation["file_bytes"],
                "source_hash": b_hash,
                "provenance": provenance,
                "validation": validation,
            }
        )

    manifest = {
        "project": "IISERB Digital Twin",
        "phase": "Phase 4 - Procedural Blender Pipeline",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "blenderVersion": bpy.app.version_string,
        "axisConvention": {
            "blender": "Z-up (+X East, +Y North, +Z Up)",
            "gltf_threejs": "Y-up (+X East, +Y Up, +Z South / -North)",
        },
        "totalAssets": len(assets_out),
        "regeneratedCount": regenerated_count,
        "scaleVerifiedCount": verified_scale_count,
        "totalPolygons": total_polys,
        "totalBytes": total_bytes,
        "assets": assets_out,
    }
    OUT_MANIFEST_PATH.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(
        f"Phase 4 Blender export complete: {regenerated_count} regenerated, "
        f"{len(assets_out)} total assets, {verified_scale_count}/{len(assets_out)} scale-verified, "
        f"{total_polys} polygons, {total_bytes / (1024*1024):.2f} MB"
    )


if __name__ == "__main__":
    main()
