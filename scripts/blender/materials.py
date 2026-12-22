"""
Shared PBR material library for IISER Bhopal Blender procedural architecture.
Tuned to IISER Bhopal's documented architectural palette:
  - Exposed raw concrete & GFRC sun-breaker louvers on the Academic Spine
  - Terracotta/brick infill & hostel masonry
  - Sandstone residential towers & terracotta-tile pitched accents
"""

import bpy


def _make_pbr_material(
    name: str,
    base_color: tuple[float, float, float, float],
    roughness: float = 0.8,
    metallic: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name)
    if mat is not None:
        return mat

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = base_color
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    return mat


def get_campus_materials() -> dict[str, bpy.types.Material]:
    """Create or return the shared dictionary of campus architectural materials."""
    return {
        "brick": _make_pbr_material("Mat_ExposedBrick", (0.36, 0.135, 0.092, 1.0), roughness=0.85, metallic=0.02),
        "hostel_brick": _make_pbr_material("Mat_HostelTerracotta", (0.52, 0.23, 0.145, 1.0), roughness=0.82, metallic=0.02),
        "sandstone": _make_pbr_material("Mat_SandstoneWall", (0.68, 0.63, 0.54, 1.0), roughness=0.82, metallic=0.02),
        "concrete": _make_pbr_material("Mat_ExposedConcrete", (0.48, 0.46, 0.42, 1.0), roughness=0.88, metallic=0.03),
        "gfrc": _make_pbr_material("Mat_GFRCLouver", (0.76, 0.72, 0.64, 1.0), roughness=0.78, metallic=0.02),
        "roof": _make_pbr_material("Mat_SlateRoof", (0.29, 0.30, 0.31, 1.0), roughness=0.90, metallic=0.04),
        "tile_roof": _make_pbr_material("Mat_TerracottaTile", (0.46, 0.14, 0.08, 1.0), roughness=0.78, metallic=0.02),
        "canopy_metal": _make_pbr_material("Mat_MetalCanopy", (0.22, 0.26, 0.30, 1.0), roughness=0.38, metallic=0.55),
        "glass": _make_pbr_material("Mat_GlassFacade", (0.10, 0.22, 0.31, 1.0), roughness=0.14, metallic=0.32),
        "solar": _make_pbr_material("Mat_SolarPanel", (0.04, 0.08, 0.19, 1.0), roughness=0.22, metallic=0.45),
        "timber": _make_pbr_material("Mat_WarmTimber", (0.31, 0.18, 0.10, 1.0), roughness=0.76, metallic=0.0),
        "amenity_green": _make_pbr_material("Mat_AmenitySage", (0.20, 0.35, 0.28, 1.0), roughness=0.80, metallic=0.03),
        "service_slate": _make_pbr_material("Mat_ServiceSlate", (0.28, 0.33, 0.38, 1.0), roughness=0.78, metallic=0.08),
        "trim": _make_pbr_material("Mat_LightTrim", (0.83, 0.80, 0.75, 1.0), roughness=0.58, metallic=0.05),
    }
