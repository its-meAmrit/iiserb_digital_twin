# FINAL_AUDIT.md — IISERB Digital Twin (Phase 8 Final Audit)

**Project:** IISERB Digital Twin  
**Target Campus Representation Date:** 22 December 2026  
**Campus Origin:** `23.28814° N, 77.27447° E` (`EPSG:32643` UTM Zone 43N)  
**Audit Date:** 22 December 2026  

---

## 1. Verified Completed Features
- **Governance & Provenance:** `PROJECT_SPEC.md`, `PROGRESS.md`, `DATA_SOURCES.md`, `ACCURACY_RULES.md`, and `research/building_inventory.csv` (70 entries) / `building_evidence.json` with explicit confidence & status separation (`existing`, `under_construction`, `proposed`, `uncertain`).
- **GIS Model (Phase 2):**
  - Verified real campus boundary via OpenStreetMap `relation/6279670` (`80.80 ha / 199.66 acres`, `167` vertices).
  - `167` validated building footprints in `public/data/buildings.geojson` (`46` verified, `11` needs_review, `110` unresolved/unnamed), `132` road segments, `8` pedestrian walkways, `18` sports/water/landuse polygons, `0` geometric overlap conflicts (>15% threshold).
  - Interactive **2D GIS Review** mode (`src/components/GisReviewPanel.tsx`) with filters, editable metadata, and GeoJSON export.
- **Procedural & High-Fidelity 3D Assets (Phases 4–6):**
  - `74` LOD1 `.glb` building models (`15,634` polygons, `74/74` bounding-box `scale_verified: true`, max W/D error `0.106 m` / `0.093 m`).
  - `5` LOD2 landmark models (`A-01` Infinity, `A-08` Lumen, `A-09` Plasma, `A-10` Ensemble, `D-06` Visitors' Hostel) with `.blend` sources (`models/source_blend/`), `.glb` exports (`5,090` polygons, max W/D error `0.196 m` / `0.182 m`), and 20 inspection PNG renders.
  - `5` environment `.glb` assets (`campus_terrain.glb`, `tree_broadleaf_lod0/1.glb`, `tree_palm_lod0.glb`, `campus_bench_lod1.glb`) separating confirmed DEM terrain from illustrative vegetation.
- **Interactive 3D Campus Explorer (Phase 7):**
  - Orbit/Pan/Zoom, Iso/Top-down/Reset, North compass, Guided Campus Overview tour, alias search, Map Modes (`All` / `Existing` / `Construction`), Daytime/Evening lighting, Shadows, Quality (`HI`/`STD`), Labels, Fullscreen, A* pedestrian routing (`922` nodes, `1,488` edges, `74` snapped entrances), and accessible **Sources & Credits** modal.

---

## 2. Known Inaccuracies, Missing Information & Unresolved Buildings
- **Coarse DEM Elevation:** Copernicus DEM GLO-90 has ~90 m posting (`514 m – 559 m` MSL); terrain is NOT centimetre-level survey accuracy.
- **Estimated Building Heights:** Most OSM footprints lack `height`/`building:levels` tags; heights use documented `architectural_estimate` or provisional massing (`isEstimated: true`).
- **Unmapped Phase 1 Structures (`11` entries in `building_metadata.json`):** `E-03` (300 KLD STP), `A-18` (Air Monitoring Station), `E-05` (UGWT-2), and unmapped sub-parts of `F-04` (3 new duplexes) / `F-09` (ongoing residential towers) lack verified OSM polygons.
- **`B-09` (Flamingo / 1050 Hostel):** Classified `under_construction` (late commissioning per Feb–Mar 2026 CPWD electrical tender); final occupancy/handover date not yet confirmed.
- **`B-04` (Hostel 4 / Brain Space):** Standing with completed 5-floor vertical extension (+250 students), though `dosa/hostel` text still omits it from the 7 bird-named hostels.
- **Unnamed Footprints:** `110` OSM footprints within 150 m of the campus boundary remain visibly flagged `unresolved` / translucent ghost massing.
- **Generic Models:** Buildings outside the 5 LOD2 landmarks remain at `LOD1` or `LOD0` pending dated exterior elevation photos.

---

## 3. Performance & Size Measurements (Observed)
- **Total Production Bundle (`dist/`):** `5.79 MB` (`public/models/` = `2.74 MB`, `public/data/` = `1.63 MB`).
- **Polygon Budgets:** `15,634` (LOD1) + `5,090` (LOD2) + `829` (Env) = `21,553` asset polygons (well below `250,000` target).
- **Instanced Vegetation:** `780` max trees rendered in `2` instanced draw calls.
- **Relative Distance Verification:** `A-01 Infinity` ↔ `A-08 Lumen` centroid distance = `121.47 m`; entrance snap avg = `31.2 m` (max `66.9 m`).
- **Hardware Note:** Tested in desktop headless Chromium (`1280×800`) on Windows; physical mid-range mobile hardware and external ordinary laptop tests were not run in this environment.

---

## 4. Source & License Audit
- **OpenStreetMap:** ODbL 1.0 attribution preserved in `DATA_SOURCES.md`, GeoJSON metadata, `BottomBar.tsx`, and `CreditsModal.tsx`.
- **Copernicus DEM:** CC BY 4.0 attribution preserved.
- **Proprietary Imagery Check:** Zero Google Maps / Google Earth scraping or unlicensed textures/photos included.

---

## 5. Deployment Status & Recommendations
- **Deployment Status:** Production build (`dist/`), Cloudflare Pages (`public/_headers`), and GitHub Pages (`.github/workflows/deploy.yml`) are configured and documented in `docs/DEPLOYMENT.md`; live remote upload awaits repository push/host connection.
- **Future Recommendations:**
  1. Ingest Overture Maps / Google Open Buildings when `overturemaps` / `duckdb` are available to map `E-03` (STP) and `F-04`/`F-09` expansions.
  2. Upgrade `A-02`, `A-03`, `A-05`, and `B-01`–`B-08` to `LOD2` once dated elevation photos are acquired.
  3. Run Lighthouse / mobile device profiling on target Android/iOS hardware after public deployment.
