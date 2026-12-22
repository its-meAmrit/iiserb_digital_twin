# Adding or Updating Campus Buildings

## 1. Updating Official Metadata (`public/data/places.json`)
To verify a previously unmapped building (such as `A-18` or `E-03`):
1. Confirm its OpenStreetMap `way/<id>` or `relation/<id>`.
2. Add the mapping in `OSM_TO_OFFICIAL_CODE` inside `scripts/gis/build_campus_data.py` (and optionally add its architectural profile in `ARCHITECTURAL_PROFILES`).
3. Re-run the GIS pipeline:
   ```bash
   python scripts/gis/fetch_sources.py --refresh-osm
   python scripts/gis/build_campus_data.py
   python scripts/gis/validate_data.py
   ```

## 2. Regenerating Blender 3D Assets
Models are stored per building in `public/models/buildings/<building_id>.glb`, decoupled from React application logic.
To regenerate all GLB models after editing `scripts/blender/building_templates.py` or `scripts/blender/materials.py`:

```bash
"D:\Softwares\Blender\blender.exe" --background --python scripts/blender/generate_campus_assets.py
```

## 3. Replacing a Single Landmark Model
To replace any landmark (for example `A-08_way_997689607.glb` for Library Lumen) with a hand-crafted Blender model:
1. Model it in Blender centered at `(0, 0, 0)` with `+X = East`, `+Y = North`, `+Z = Up` (ground floor at `Z = 0`, foundation skirt down to `Z = -1.8 m`).
2. Export as glTF Binary (`.glb`) with **+Y Up** enabled (`export_yup=True`).
3. Overwrite the corresponding file in `public/models/buildings/`. No frontend code changes are required.
