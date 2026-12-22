# PROJECT_SPEC.md — IISERB Digital Twin

**Project Name:** IISERB Digital Twin  
**Location:** Indian Institute of Science Education and Research (IISER) Bhopal, Bhauri, Madhya Pradesh, India  
**Reference Center:** `23.28814° N, 77.27447° E`  
**Target Campus Representation Date:** 22 December 2026  

---

## 1. Technical Architecture

The application is a browser-based 3D digital twin built in three decoupled layers:

1. **Geospatial Processing Layer (`/scripts/gis/`)**
   - Python 3.12+ pipeline using `shapely` and `requests` (and optionally `pyproj` / `geopandas` when needed).
   - Ingests open geographic datasets (OpenStreetMap via Overpass API, Overture Maps, Copernicus DEM GLO-90, and openly licensed Google Open Buildings where applicable).
   - Projects WGS84 coordinates into a local metric tangent plane, validates geometry, snaps/samples DEM elevations, builds the pedestrian walk graph, and exports normalized JSON/GeoJSON artifacts to `/public/data/`.

2. **Procedural 3D Asset Layer (`/scripts/blender/`)**
   - Blender 4.0+ headless Python (`bpy`) pipeline (`blender --background --python ...`).
   - Consumes normalized building footprints and architectural metadata from `/public/data/` to procedurally generate `.glb` (glTF 2.0 binary) models in `/public/models/`.
   - Outputs an `asset_manifest.json` tracking polygon counts, file sizes, and material assignments.

3. **Interactive Web Client (`/src/`)**
   - **Framework:** React 19, TypeScript 5.8, Vite 6.
   - **3D Engine:** Three.js (`three`), React Three Fiber (`@react-three/fiber`), Drei (`@react-three/drei`).
   - **UI & Styling:** Tailwind CSS v4, Lucide icons (`lucide-react`).
   - **Core Modules:**
     - `/src/scene/` — `CampusScene`, `TerrainMesh`, `BuildingMesh`, `EnvironmentLayer`, `CampusLabels`, `RouteVisualizer`.
     - `/src/controls/` — `CameraRig` (damped orbit, pan, zoom, isometric/top-down modes, ground clamping, smooth focus).
     - `/src/utils/` — WGS84-to-local-metric projection, DEM height sampling, A* pedestrian routing.
     - `/src/components/` — Searchable sidebar, building detail/provenance inspector, camera controls, bottom status bar.

---

## 2. Coordinate Conventions

### 2.1 Campus Origin
All local metric coordinates are centered on the campus reference point:
- **Latitude ($\phi_0$):** `23.28814° N`
- **Longitude ($\lambda_0$):** `77.27447° E`
- **Vertical Datum:** Copernicus DEM GLO-90 elevation (meters above MSL) sampled at $(\lambda_0, \phi_0)$ serves as `elev_m = 0` in local space.

### 2.2 WGS84 to Local Metric Tangent Plane
Using WGS84 meridional ($M$) and prime-vertical ($N$) radii of curvature at $\phi_0$:
- `east_m = (lon - 77.27447) * (pi / 180) * N * cos(phi_0)`
- `north_m = (lat - 23.28814) * (pi / 180) * M`
- `elev_m = abs_elev_m - origin_elev_m`

This local tangent-plane projection is implemented identically in Python (`/scripts/gis/projection.py`) and TypeScript (`/src/utils/coordinates.ts`) and maintains sub-decimeter accuracy across the ~1.8 km campus extent.

### 2.3 Blender Z-Up vs. Three.js Y-Up
| Axis | GIS / Local Metric / Blender | Three.js / glTF 2.0 |
| :--- | :--- | :--- |
| **X** | East (`+m`) | East (`+m`) |
| **Y** | North (`+m`) | Up / Elevation (`+m`) |
| **Z** | Up / Elevation (`+m`) | South (`-North`, `+m`) |

- Conversion: `(x_three, y_three, z_three) = (x_blender, z_blender, -y_blender)`
- Blender models are built around local footprint centroid `(0, 0, 0)` and exported with `export_format="GLB"` and `export_yup=True`, so assets place directly at `[east_m, base_elev_m, -north_m]`.

---

## 3. Building ID Scheme

Every campus structure is assigned a deterministic, human-readable ID tied to IISER Bhopal's official zoning and open-data element IDs:

- **Official Zone Prefixes:**
  - `A-01` .. `A-18+`: Academic, Departmental, Library, LHC, Research & Monitoring blocks
  - `B-01` .. `B-09+`: Student Hostels, Dining / Mess blocks
  - `C-01` .. `C-09+`: Community, Sports, Health Centre, Shopping, Guest House, Auditorium
  - `D-01` .. `D-08+`: Administration, Security, Gate, Utility/Service blocks
  - `E-01` .. `E-07+`: Infrastructure (Substations, Water Tanks, STP, Pump Houses)
  - `F-01` .. `F-09+`: Residential Quarters, Faculty/Staff Apartments, Director's Residence
- **Multi-Wing / Sub-Structure Suffixes:** `-a`, `-b`, or `_u1`, `_u2`, ... when a single official code spans multiple distinct footprints.
- **Asset Filename Convention:** `<OFFICIAL_CODE>_<OSM_TYPE>_<OSM_ID>[_uN].glb` (e.g., `A-08_way_997689607.glb`), or `<OSM_TYPE>_<OSM_ID>.glb` when no official code is verified yet.
- **Status Classification (Mandatory):** Every entry must carry a `status` field from `{ "existing", "under_construction", "proposed", "uncertain" }`.

---

## 4. Data Provenance Rules

1. Every building, road, path, water body, and landmark record must include:
   - `source` (e.g., `OpenStreetMap`, `Overture Maps`, `Copernicus DEM GLO-90`, `Google Open Buildings`)
   - `sourceDate` / `imageDate` (date of the underlying imagery or dataset snapshot)
   - `verifiedDate` (date verified by project engineering)
   - `confidence` (`high`, `medium`, `low`)
   - `status` (`existing`, `under_construction`, `proposed`, `uncertain`)
2. Height values must explicitly declare `heightSource` (`recorded`, `osm_levels`, `architectural_estimate`, `default_estimated`) and `isEstimated: boolean`.
3. The historical IISERB campus layout PDF (`campus_layout.pdf`) is treated strictly as historical naming/coding reference, never as current spatial ground truth.
4. Proprietary Google Maps / Google Earth imagery must never be scraped, traced, or reconstructed from.

---

## 5. Visual Direction

- **Architectural Materiality:** Physically based (PBR) materials reflecting IISER Bhopal's real palette — exposed terracotta brick facades, warm sandstone cladding, concrete floor slab bands, recessed glazing bays, vertical architectural fins on academic blocks, pitched mess canopies, and rooftop solar arrays.
- **Campus Landscape:** Contoured DEM terrain with subtle elevation shading, campus road network, pedestrian walkways, `Niralaya` pond, sports complexes (Cricket Ground, Athletic Track, Football Ground, courts), and instanced/clustered vegetation.
- **UI/UX:** Clean, high-contrast academic cartographic interface with unobtrusive side/bottom controls, building provenance inspection, category filtering, camera presets, and pedestrian routing.

---

## 6. Target Performance

- **Frame Rate:** `60 FPS` on modern desktop/laptop GPUs; `>= 30 FPS` on integrated/mid-tier laptops.
- **Initial Load Budget:** Keep core JS bundle + critical JSON data lean; load `.glb` building models cleanly with shared materials/geometry where possible.
- **Scene Complexity Targets:**
  - Total building triangles: `< 250,000` across the campus (LOD / instancing for repetitive elements and foliage).
  - Active draw calls: `< 300` in standard campus overview.
  - Individual building `.glb` size: typically `< 500 KB` (compressed/optimized).
- **WebGL Stability:** Zero unhandled shader/context errors; anti-underground camera clamping; responsive resize handling.
