# DATA_SOURCES.md — Data Provenance & Licensing Manifest

All geographic geometry, elevation data, and architectural metadata in **IISERB Digital Twin** must come from open, legally reusable sources or authorized drawings.

---

## 1. Prohibited Sources
- **Google Maps / Google Earth Proprietary Imagery:** Scraping, tracing, or reconstructing 3D models from proprietary Google Maps or Google Earth imagery is strictly forbidden.
- **Unverified Historical Material:** The historical IISER Bhopal campus layout PDF (`campus_layout.pdf`) is reference material for historical naming/codes only, never current spatial ground truth.

---

## 2. Approved Open Data Sources

| Source | Type | License | Intended Usage | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **OpenStreetMap (Overpass API)** | Vector footprints, roads, footpaths, landuse, water | ODbL 1.0 | Primary base geometry & walkable graph | Requires attribution: `© OpenStreetMap contributors` |
| **Overture Maps** | Building footprints, transportation, places | CDLA-Permissive-2.0 / ODbL | Cross-checking & supplementing OSM footprints | Record release version & feature IDs |
| **Copernicus DEM GLO-90** (via Open-Meteo / official tiles) | Digital Elevation Model (90m) | CC BY 4.0 / Copernicus | Campus terrain mesh & building base elevations | Record grid bounds & sampling date |
| **Google Open Buildings** | ML-derived building footprints (open dataset) | CC BY 4.0 / ODbL | Optional cross-check for unmapped structures | Separate from proprietary Google Maps; must be flagged as ML-derived until verified |
| **IISER Bhopal Official Campus Layout PDF** | Historical campus map | Institutional reference | Historical building code & name reference only | `https://acad.iiserb.ac.in/orientation/PDF/campus_layout.pdf` |

---

## 3. Provenance Record Schema

Every dataset and building entry must record:
- `source`: Authoritative origin name
- `source_id`: Upstream feature/way/relation/release ID
- `image_or_data_date`: Date of the source imagery or dataset snapshot (`YYYY-MM-DD` or `YYYY-MM`)
- `verified_date`: Date verified by project engineering (`YYYY-MM-DD`)
- `confidence`: `high` | `medium` | `low`
- `status`: `existing` | `under_construction` | `proposed` | `uncertain`
- `height_source`: `recorded` | `osm_levels` | `architectural_estimate` | `default_estimated`

---

## 4. Attribution
- **Campus Geometries & Paths:** © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL 1.0)
- **Elevation Data:** Copernicus DEM GLO-90 (CC BY 4.0)
- **Overture Maps:** © Overture Maps Foundation
