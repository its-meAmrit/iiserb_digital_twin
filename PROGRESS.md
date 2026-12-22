# PROGRESS.md — IISERB Digital Twin

**Target Campus Representation Date:** 22 December 2026  
**Last Updated:** 22 December 2026  

---

## Phase Overview

| Phase | Name | Status |
| :--- | :--- | :--- |
| **Phase 0** | Project Setup, Governance & Environment Verification | **Completed** |
| **Phase 1** | Campus Research & Ground-Truth Audit | **Completed** |
| **Phase 2** | GIS Data Acquisition & Coordinate Pipeline | **Completed** |
| **Phase 3** | Terrain, Roads, Pedestrian Paths & Hydrology | **Completed** |
| **Phase 4** | Building Inventory, Status Classification & Massing | **Completed** |
| **Phase 5** | Procedural Blender Architecture & GLB Pipeline | **Completed** |
| **Phase 6** | Landscaping, Sports Facilities & Campus Landmarks | **Completed** |
| **Phase 7** | Interactive Navigation, Routing & Provenance UI | **Completed** |
| **Phase 8** | Performance Optimization, QA & Final Verification | **Completed** |

---

## Detailed Phase Tracking

### Phase 0 — Project Setup, Governance & Environment Verification
- **Status:** Completed
- **Completed Tasks:**
  - Verified local toolchain:
    - Node.js `v26.13.1` & npm `11.20.0`
    - Python `3.12.3` (`shapely 2.1.2`, `requests 2.32.5`)
    - Git `2.56.0.windows.4`
    - Blender `4.0.2` (located at `D:\Softwares\Blender\blender.exe`; not currently on system `PATH`)
  - Created governance & specification documents: `PROJECT_SPEC.md`, `PROGRESS.md`, `DATA_SOURCES.md`, `ACCURACY_RULES.md`, `README.md`.
  - Verified required directory structure: `/src`, `/public/models`, `/public/data`, `/scripts/gis`, `/scripts/blender`, `/research`, `/docs`, `/tests`.
  - Added Phase 0 smoke test suite in `/tests/phase0_smoke.test.mjs`.
  - Verified TypeScript compilation and Vite production build (`npm run build`), plus dev server launch.
- **Unresolved Issues:**
  - `blender` is installed at `D:\Softwares\Blender\blender.exe` but is not on the system `PATH` (invoking `blender` directly without the full path fails unless added to `PATH`).
  - Workspace is not yet initialized as a Git repository (`.git` absent).
  - Existing prototype assets/code in `/src`, `/public`, `/scripts` predate the 22 Dec 2026 ground-truth audit and must be audited/re-verified in Phases 1–4.
- **Next Steps:**
  - Await user instruction to begin **Phase 1: Campus Research & Ground-Truth Audit** (for campus state as of 22 December 2026).

### Phase 1 — Campus Research & Ground-Truth Audit
- **Status:** Completed
- **Completed Tasks:**
  - Audited official IISER Bhopal portals (`iiserb.ac.in`, `/tour`, `/dosa/hostel`, `dosa/campus_facilities`, `library.iiserb.ac.in/services/virtual-tour`, `/iwd`, `/institute/bwc`, `/lhc/`), 2025 Convocation Director's Report, CPWD e-procurement tenders (2024–2026), and campus tour video (`bmHGIbeG3KI`).
  - Built exhaustive 70-entry inventory in `/research/building_inventory.csv` and `/research/building_evidence.json` with `null` for unknown values and explicit confidence/status fields.
  - Documented 2021–Dec 2026 construction timeline in `/research/construction_timeline.md`, reference URLs in `/research/building_reference_links.md`, prioritized gaps in `/research/unverified_locations.md`, and executive assessment in `/research/current_campus_assessment.md`.
  - Verified Hostel 4 (`B-04`) is standing and underwent a 5-floor vertical extension (+250 capacity); reclassified `B-09` (Flamingo / 1050 Hostel) from `proposed` to `under_construction` (late commissioning); corrected `Niralaya` from `hostel` to `hydrology`.
- **Unresolved Issues:**
  - Confirm final occupancy/handover of `B-09` (1050 Hostel) between Mar–Dec 2026.
  - Locate exact footprints for `D-04` (new Health Centre), `E-03` (300 KLD STP), 3 new duplexes (`F-04`), new residential towers (`F-09`), `A-18`, `E-05`, and unidentified OSM structures `way/997714556` & `way/997714559`.
  - Obtain exact floor counts for academic/hostel/residential blocks where marked `null`.
- **Next Steps:**
  - Await user instruction to begin **Phase 2: GIS Data Acquisition & Coordinate Pipeline**.

### Phase 2 — GIS Data Acquisition & Coordinate Pipeline
- **Status:** Completed
- **Completed Tasks:**
  - Verified real campus boundary via OpenStreetMap `relation/6279670` (`80.80 ha / 199.66 acres`, 167 vertices) and saved `public/data/campus_boundary.geojson`.
  - Added pure-Python `EPSG:32643` (WGS 84 / UTM zone 43N) projection alongside the fixed-origin (`23.28814° N, 77.27447° E`) local tangent-plane conversion in `scripts/gis/projection.py`.
  - Built `scripts/gis/build_phase2_gis.py` with Shapely geometry validation, geometric overlap/duplicate detection, Phase 1 inventory matching, and ODbL 1.0 attribution.
  - Generated `public/data/buildings.geojson` (167 footprints: 46 verified, 11 needs_review, 110 unresolved/unnamed), `public/data/roads.geojson` (132), `public/data/walkways.geojson` (8), `public/data/grounds.geojson` (18), `public/data/building_metadata.json`, and `research/gis_validation_report.md`.
  - Built interactive 2D GIS Review & Editable Correction Interface (`src/components/GisReviewPanel.tsx`) with layer toggles, status/conflict filters, editable metadata form, "Add Verified Structure" tool, and GeoJSON export.
  - Added automated Phase 2 GIS tests in `tests/phase2_gis.test.mjs`.
- **Unresolved Issues:**
  - Overture Maps and Google Open Buildings were not locally ingested (`overturemaps`, `duckdb`, `earthengine-api` not installed); 11 Phase 1 structures remain visibly unmapped in `building_metadata.json` and `gis_validation_report.md`.
  - 110 unnamed OSM footprints within 150m of the boundary remain flagged `unresolved`.
- **Next Steps:**
  - Await user instruction to begin **Phase 3: Terrain, Roads, Pedestrian Paths & Hydrology**.

### Phase 3 — Terrain, Roads, Pedestrian Paths & Hydrology (First Functional 3D Campus)
- **Status:** Completed
- **Completed Tasks:**
  - Wired Phase 2 verified GeoJSON datasets (`public/data/buildings.geojson`, `public/data/campus_boundary.geojson`) into `src/hooks/useCampusData.ts`, projecting all 182 building footprints (74 legacy/official + 108 additional Phase 2 footprints) onto the Copernicus DEM terrain (`sampleTerrain`).
  - Configured `src/App.tsx` to default to clean procedural 3D massing (`useGlbModels = false`) with extruded heights from verified `height_m`, `floors × 3.2 m`, or explicitly marked `6.4 m` / `9.6 m` provisional massing.
  - Updated `src/scene/BuildingMesh.tsx` to render verified `existing` buildings in restrained category colors (`academic`, `hostel`, `amenity`, `sports`, `residential`, `service`), `under_construction` (`B-09`) in translucent blue with wireframe edges, and `unresolved`/`uncertain` structures in translucent desaturated ghost massing with wireframe edges.
  - Added the real `relation/6279670` campus boundary perimeter line on the 3D terrain (`src/scene/CampusScene.tsx`) and tuned `INITIAL_CAMERA_POSITION` (`[-740, 580, 760]`) and `INITIAL_CAMERA_TARGET` (`[-80, 8, -20]`) in `src/data/campusConstants.ts`.
  - Updated `src/components/BuildingDetailCard.tsx` to display real building ID, official name, category, `status`, `verificationStatus`, `positionConfidence`, `identityConfidence`, and `heightSource` / estimated status.
  - Fixed `3D Campus` ↔ `2D GIS Review` unmount `removeChild NotFoundError` by keeping the R3F `<Canvas>` mounted when switching tabs.
  - Verified in headless Chromium via browser subagent (`http://localhost:5173/`): 182/182 buildings rendered, mouse orbit/zoom, Top/Iso/Reset camera presets, `A-01 Infinity` selection & detail card, and zero `removeChild` errors.
- **Unresolved Issues:**
  - React StrictMode in dev mode logs one dev-only `Attempted to synchronously unmount a root while React was already rendering` warning and aborts initial duplicate `/data/*` fetches before re-fetching cleanly.
  - When the left sidebar is open at `1280×800`, far-western hostels (`B-02`–`B-08`) sit behind the sidebar panel until collapsed or panned.
- **Next Steps:**
  - Await user instruction to begin **Phase 4: Building Inventory, Status Classification & Massing**.

### Phase 4 — Procedural Blender Modelling Pipeline (GLB Assets)
- **Status:** Completed
- **Completed Tasks:**
  - Created modular Blender 4.0+ `bpy` pipeline: `scripts/blender/generate_building.py`, `scripts/blender/export_glb.py`, `scripts/blender/generate_campus.py`, and `docs/BLENDER_PIPELINE.md`, reusing shared PBR materials from `scripts/blender/materials.py`.
  - Implemented per-building configurable architectural features (flat parapets, pitched tile/metal roofs, floor slab bands, recessed glazing, entrance portals, balconies, stairwell penthouses, rooftop solar/MEP) with explicit separation between proven GIS massing and illustrative procedural details.
  - Organized Blender collections by category and building (`Campus_<Category>/<id>`) and attached stable `building_id`, `official_code`, and `status` custom properties.
  - Executed Blender 4.0.2 CLI (`D:\Softwares\Blender\blender.exe --background --python scripts/blender/generate_campus.py`) and generated **74 `.glb` models** (`15,634` total polygons, `1.98 MB` total) with **74/74 bounding-box scale verifications passed** (`scale_verified: true`) in `public/models/asset_manifest.json`.
  - Integrated generated GLB models into React Three Fiber (`useGlbModels = true` default in `src/App.tsx`) with procedural massing fallback for unverified footprints and full clickable metadata selection.
  - Added `tests/phase4_blender.test.mjs` and verified incremental CLI (`--only-changed`).
- **Unresolved Issues:**
  - Unverified/unnamed Phase 2 footprints (108 additional structures) continue to use translucent procedural ghost massing until verified in later phases rather than generating unverified GLBs.
- **Next Steps:**
  - Await user instruction to begin **Phase 5: Procedural Blender Architecture & GLB Refinement / Landscaping & Landmarks**.

### Phase 5 — High-Fidelity LOD2 Landmark Architecture
- **Status:** Completed (First 5 Verified Landmarks Integrated)
- **Completed Tasks:**
  - Documented architectural evidence sheets in `research/architecture/` (separating Verified, Approximated, and Unknown elements) and prioritized remaining structures in `research/architecture/PRIORITY_QUEUE.md`.
  - Built `scripts/blender/generate_landmarks_lod2.py` to generate 5 **LOD2** landmark models (`A-08` Lumen, `A-10` Ensemble, `A-01` Infinity, `A-09` Plasma, `D-06` Visitors' Hostel) with `.blend` source files in `models/source_blend/`, optimized `.glb` exports in `public/models/landmarks/`, and 20 front/rear/side/isometric inspection renders in `research/architecture/renders/`.
  - Validated all 5 LOD2 `.glb` bounding boxes against GIS footprints (`5/5 scale_verified: true`) and documented results in `docs/ARCHITECTURE_VALIDATION.md`.
  - Integrated `/models/landmarks/landmark_manifest.json` into `src/hooks/useCampusData.ts` so the 5 LOD2 landmarks automatically replace their generic counterparts in React Three Fiber.
  - Added automated Phase 5 tests in `tests/phase5_landmarks.test.mjs`.
- **Unresolved Issues:**
  - Remaining structures (`A-02`–`A-07`, `B-01`–`B-08`, `B-09`, `A-11`–`A-16`) remain at `LOD1` or `LOD0` pending additional dated exterior elevation photographs.
- **Next Steps:**
  - Await user instruction to begin **Phase 6: Landscaping, Sports Facilities & Campus Landmarks** (or expand LOD2 coverage).

### Phase 6 — Campus Environment, Terrain, Roads, Sports & Vegetation
- **Status:** Completed
- **Completed Tasks:**
  - Documented confirmed vs. illustrative environment features in `research/environment_assessment.md` (explicitly noting Copernicus DEM GLO-90 ~90 m posting).
  - Created `scripts/blender/generate_environment.py` and generated 5 Blender `.glb` assets in `public/models/environment/`: `campus_terrain.glb` (confirmed), `tree_broadleaf_lod0.glb`, `tree_broadleaf_lod1.glb`, `tree_palm_lod0.glb`, and `campus_bench_lod1.glb` (illustrative), with `environment_manifest.json`.
  - Integrated building foundation plinths (`BuildingMesh.tsx`) for sloped DEM terrain grounding, and verified instanced vegetation (`illustrative-trees-approximate`, 2 draw calls), sports markings, `Niralaya` pond, and road/walkway ribbons (`EnvironmentLayer.tsx`).
  - Added `tests/phase6_environment.test.mjs` verifying terrain continuity, manifest classification, and GLB assets.
- **Unresolved Issues:**
  - Individual tree coordinates and outdoor benches remain illustrative approximations pending high-resolution tree-survey data.
- **Next Steps:**
  - Await user instruction to begin **Phase 7: Interactive Navigation, Routing & Provenance UI**.

### Phase 7 — Interactive Campus Explorer
- **Status:** Completed
- **Completed Tasks:**
  - Added Map Modes (`All`, `Existing`, `Construction`) alongside `Blender GLB` / `Massing View` and `3D Campus` / `2D GIS Review` in `src/components/TopBar.tsx` and `src/App.tsx`.
  - Added Visual Settings (`Daytime` / `Evening` lighting, `Shadows` toggle, `HI` / `STD` quality presets, `Labels` toggle, `Fullscreen` mode) and a **Guided Campus Overview** tour (`D-06`, `A-01`, `A-08`, `A-10`, `B-01`) in `src/components/CameraControlsPanel.tsx` and `src/scene/CampusScene.tsx`.
  - Enhanced `BuildingDetailCard.tsx` with building aliases, status, verification status, confidence levels, and clickable OpenStreetMap + IISERB source links; fixed right-margin (`sm:right-18`) so it never occludes right-hand controls.
  - Enabled alias search (`AB-1`, `LHC`, etc.) in both `App.tsx` and `Sidebar.tsx`, keyboard shortcuts (`Esc`, `R`, `L`, `F`), and verified A* pedestrian routing (`232 m` route `A-01` → `A-08`) in Chromium.
- **Unresolved Issues:**
  - React StrictMode in dev mode emits one dev-only synchronous-unmount warning in console (`chunk-KP3VV2JT.js`).
- **Next Steps:**
  - Await user instruction to begin **Phase 8: Performance Optimization, QA & Final Verification**.

### Phase 8 — Final Audit, Optimization & Deployment
- **Status:** Completed
- **Completed Tasks:**
  - Ran geographic, architectural, and asset-size audit (`167` GeoJSON footprints, `74/74` LOD1 scale-verified, `5/5` LOD2 scale-verified, `21,553` total asset polygons, `5.79 MB` `dist/`).
  - Added accessible **Sources & Credits** modal (`src/components/CreditsModal.tsx`, `src/components/BottomBar.tsx`) confirming ODbL 1.0 & CC BY 4.0 compliance and zero Google Maps/Earth content.
  - Added static hosting configs (`public/_headers` for Cloudflare Pages, `.github/workflows/deploy.yml` for GitHub Pages) and `docs/DEPLOYMENT.md`.
  - Generated `FINAL_AUDIT.md` and `tests/phase8_audit.test.mjs`.
  - Verified production build (`npm run build`), production preview (`vite preview`), and all automated tests (`phase0`, `phase2`, `phase4`, `phase5`, `phase6`, `phase8`).
- **Unresolved Issues:**
  - Physical mid-range mobile device testing and live remote GitHub/Cloudflare push remain for post-handoff deployment.
- **Next Steps:**
  - Ready for static host deployment per `docs/DEPLOYMENT.md`.
