"""
GLB/glTF 2.0 exporter and bounding-box validator for IISERB Digital Twin.

Exports Blender Z-up building meshes to Three.js Y-up GLB files and inspects
the binary glTF accessor bounds to verify 1:1 metric scale and axis conversion.
"""

from __future__ import annotations

import json
import struct
from pathlib import Path
from typing import Any, Dict, List, Tuple

import bpy


def read_glb_bounds_yup(glb_path: Path) -> Dict[str, List[float]]:
    """Parse the glTF JSON chunk inside a .glb file to extract exact Y-up bounding box."""
    data = glb_path.read_bytes()
    if len(data) < 20 or data[:4] != b"glTF":
        raise ValueError(f"Invalid GLB header in {glb_path}")
    chunk_len, chunk_type = struct.unpack("<II", data[12:20])
    if chunk_type != 0x4E4F534A:  # 'JSON'
        raise ValueError(f"First GLB chunk is not JSON in {glb_path}")
    gltf = json.loads(data[20 : 20 + chunk_len].decode("utf-8"))

    mins = [float("inf"), float("inf"), float("inf")]
    maxs = [float("-inf"), float("-inf"), float("-inf")]

    for mesh in gltf.get("meshes", []):
        for prim in mesh.get("primitives", []):
            pos_idx = prim.get("attributes", {}).get("POSITION")
            if pos_idx is None:
                continue
            acc = gltf["accessors"][pos_idx]
            if "min" in acc and "max" in acc:
                for i in range(3):
                    mins[i] = min(mins[i], float(acc["min"][i]))
                    maxs[i] = max(maxs[i], float(acc["max"][i]))

    return {"min": mins, "max": maxs}


def export_building_glb(
    obj: bpy.types.Object,
    out_path: Path,
    footprint_rel: List[List[float]],
    expected_height_m: float,
) -> Dict[str, Any]:
    """
    Export `obj` to `out_path` as Y-up binary GLB and validate its bounding box
    against the input GIS footprint and expected height.
    """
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
        export_extras=True,
    )

    bounds = read_glb_bounds_yup(out_path)
    xs = [p[0] for p in footprint_rel]
    ys = [p[1] for p in footprint_rel]
    exp_w = max(xs) - min(xs)
    exp_d = max(ys) - min(ys)

    got_w = bounds["max"][0] - bounds["min"][0]  # Three.js X = East
    got_h = bounds["max"][1] - bounds["min"][1]  # Three.js Y = Up
    got_d = bounds["max"][2] - bounds["min"][2]  # Three.js Z = -North

    return {
        "file_bytes": out_path.stat().st_size,
        "glb_bounds_yup": bounds,
        "expected_dims_m": [round(exp_w, 3), round(expected_height_m, 3), round(exp_d, 3)],
        "exported_dims_m": [round(got_w, 3), round(got_h, 3), round(got_d, 3)],
        "width_diff_m": round(abs(got_w - exp_w), 3),
        "depth_diff_m": round(abs(got_d - exp_d), 3),
        "height_diff_m": round(abs(got_h - expected_height_m), 3),
        "scale_verified": abs(got_w - exp_w) < 0.8 and abs(got_d - exp_d) < 0.8,
    }
