# GIS Validation Report — IISERB Digital Twin (Phase 2)

**Target Date:** 2026-12-22  
**OSM Snapshot Timestamp:** `2026-12-22T04:41:29Z`  
**Geographic CRS:** `EPSG:4326` (WGS84, `[lon, lat]` GeoJSON order)  
**Projected CRS:** `EPSG:32643` (WGS 84 / UTM zone 43N, metres)  
**Fixed Origin:** `23.28814° N, 77.27447° E` (`EPSG:32643`: `[732635.761, 2577243.554]`)  

---

## 1. Campus Boundary Verification
- **Source:** OpenStreetMap `relation/6279670` (`amenity=university`, IISER Bhopal) via Nominatim.
- **Polygon Validity:** Valid (`167` vertices, non-arbitrary real perimeter).
- **Measured Area:** `80.8 ha` (`199.66 acres`), matching the official ~200-acre campus extent.

## 2. Dataset Summary
- **Building Footprints (within 150m of campus):** `167`
  - Verified (`verified`): `46`
  - Needs Review (`needs_review`): `11`
  - Unresolved / Unnamed (`unresolved`): `110`
- **Internal & Adjacent Roads:** `132`
- **Pedestrian Walkways:** `8`
- **Grounds, Water & Landuse:** `18`
- **Invalid Geometries Repaired:** `0`

## 3. Multi-Source Comparison & ODbL Attribution
- **OpenStreetMap (ODbL 1.0):** Primary live vector dataset (`osm_raw.json` + `relation/6279670`). Attribution preserved in all GeoJSON properties and `building_metadata.json`.
- **Copernicus DEM GLO-90 (CC BY 4.0):** Elevation grid (`21 x 21`, `514 m – 559 m` MSL) cached in `scripts/gis/cache/dem_grid.json`.
- **Overture Maps & Google Open Buildings:** Not locally ingested in this environment (`overturemaps`, `duckdb`, `earthengine-api` not installed). Rather than inventing footprints, unmapped Phase 1 structures remain explicitly listed below.

## 4. Geometric Overlap & Duplicate Footprint Check
- Detected `0` overlapping footprint pairs (`overlap_ratio > 15%`):
  - None detected above threshold.

## 5. Unmapped Phase 1 Inventory Structures (Visibly Unresolved)
- **`A-18` — Air Monitoring Station** (`uncertain`): Not mapped in OpenStreetMap; requires current 2026 location verification and confirmation of whether structure exists.
- **`D-04` — Health Centre** (`existing`): Verify exact OSM footprint of new Health Centre building (missing from earlier campus_buildings.json; possibly way/997714556 or way/997714559).
- **`E-03` — Sewage Treatment Plant (300 KLD STP)** (`existing`): Exact coordinates/footprint not yet mapped in OSM; requires Phase 2 GIS verification.
- **`E-05` — Under Ground Water Tank - 2** (`uncertain`): Not mapped in OSM; unverified whether constructed as of Dec 2026.
- **`F-01` — Director's Residence** (`existing`): Floor count and exterior architecture details.
- **`F-02` — Duplex Houses (D-1 to D-5)** (`existing`): Roof type (pitched vs flat) and facade photos.
- **`F-03` — Duplex Houses (D-6 to D-10)** (`existing`): Roof type and facade photos.
- **`F-04` — Duplex Houses (D-11 to D-12 + 3 New Duplexes)** (`existing`): Locate footprints of the 3 additional duplex houses in Phase 2 GIS.
- **`F-08` — Single Bed-Residential Accommodation** (`existing`): Exact floor count and exterior photos.
- **`UNK-997714556` — Unidentified Campus Structure (OSM way/997714556)** (`uncertain`): Identity unknown (possibly Health Centre D-04 or utility block); requires Phase 2/4 cross-check.
- **`UNK-997714559` — Unidentified Campus Structure (OSM way/997714559)** (`uncertain`): Identity unknown; requires Phase 2/4 cross-check.

## 6. Validation Checklist
- [x] All building polygons validated with Shapely
- [x] Dimensions and projections in metres (`EPSG:32643` & local tangent plane)
- [x] Zero duplicate building IDs
- [x] Strict `[lon, lat]` WGS84 GeoJSON ordering verified
- [x] Zero invented footprints; unknown features remain explicitly unresolved