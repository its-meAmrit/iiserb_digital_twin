# Blender Procedural Modelling Pipeline (`scripts/blender/`)

## 1. Architecture
The Phase 4 pipeline converts verified GIS footprints (`public/data/campus_buildings.json`) into 1:1 metric scale, Y-up `.glb` models in `public/models/buildings/`:

- [`scripts/blender/materials.py`](../scripts/blender/materials.py) — Shared PBR material library (terracotta brick, sandstone, concrete, GFRC louver, slate/tile roof, glazing, solar, metal canopy). Materials are reused globally to minimize draw calls.
- [`scripts/blender/generate_building.py`](../scripts/blender/generate_building.py) — Configurable per-building procedural generator (`ArchitecturalConfig`), separating **proven** GIS footprints/heights from **illustrative** procedural details (floor slab bands, recessed glazing, entrance portals, parapets, stairwell cores, rooftop MEP/solar, balconies). Organizes Blender collections by `Campus_<Category>/<building_id>`.
- [`scripts/blender/export_glb.py`](../scripts/blender/export_glb.py) — Exports binary `.glb` (`export_yup=True`) and parses the glTF accessor bounds to validate exported dimensions against input GIS footprints.
- [`scripts/blender/generate_campus.py`](../scripts/blender/generate_campus.py) — Master CLI entry point supporting full, targeted (`--ids`), and incremental (`--only-changed`) regeneration, writing `public/models/asset_manifest.json`.

---

## 2. Coordinate & Axis Conversion (Blender Z-Up → Three.js Y-Up)
- **Blender:** `+X = East`, `+Y = North`, `+Z = Up`
- **Three.js / glTF 2.0:** `+X = East`, `+Y = Up`, `+Z = South (-North)`
- Export uses `bpy.ops.export_scene.gltf(..., export_format="GLB", export_yup=True)`, which applies the exact right-handed `-90°` X-axis rotation `(X, Y, Z) -> (X, Z, -Y)` automatically.
- Models are centered at local footprint centroid `(0, 0, 0)` and placed in Three.js at `building.threePosition = [east_m, base_elev_m, -north_m]` with **zero** runtime rotation overrides.

---

## 3. CLI Usage

### Full Campus Generation
```powershell
& "D:\Softwares\Blender\blender.exe" --background --python scripts/blender/generate_campus.py
```

### Targeted Building Regeneration (e.g., after GIS edit)
```powershell
& "D:\Softwares\Blender\blender.exe" --background --python scripts/blender/generate_campus.py -- --ids A-01 A-08 B-04
```

### Incremental Regeneration (only changed footprints/metadata)
```powershell
& "D:\Softwares\Blender\blender.exe" --background --python scripts/blender/generate_campus.py -- --only-changed
```
