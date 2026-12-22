# Data Sources & Licensing Manifest

All geographic geometry in this project originates from open, verifiable sources. No fictional buildings or invented coordinates are presented as verified.

## 1. OpenStreetMap Vector Data
- **Source**: Overpass API query around IISER Bhopal (`23.276..23.299 N, 77.260..77.289 E`)
- **Features**: Building footprints (including multipolygon inner courtyards for Hostels 1–7), campus roads, footpaths, sports pitches, `Niralaya` pond, residential compounds, and amenities.
- **License**: Open Database License (ODbL 1.0) — © OpenStreetMap contributors (`https://www.openstreetmap.org/copyright`)

## 2. Copernicus DEM Elevation Grid
- **Source**: Open-Meteo Elevation API backed by Copernicus DEM GLO-90
- **Coverage**: `21 × 21` bilinear grid (`514.0 m – 559.0 m` MSL) capturing the gentle campus slope and the eastern hilltop ridge.
- **License**: CC BY 4.0 / Copernicus DEM

## 3. IISER Bhopal Official Campus Layout
- **Source**: `https://acad.iiserb.ac.in/orientation/PDF/campus_layout.pdf`
- **Usage**: Used to cross-verify building codes (`A-01`..`A-18`, `B-01`..`B-09`, `C-01`..`C-09`, `D-01`..`D-08`, `E-01`..`E-07`, `F-01`..`F-09`) and official names. Note that the PDF orientation places North to the left and East upward.
- **Unverified Positions**: Entries not yet present in OpenStreetMap (`A-18 Air Monitoring Station`, `E-03 Sewage Treatment Plant`, `E-05 Under Ground Water Tank - 2`) remain flagged `"positionVerified": false` in `public/data/places.json`.

## 4. Building Height Transparency
Because current OSM footprints for IISER Bhopal lack explicit `height` or `building:levels` tags, heights follow a strict transparent priority order:
1. `recorded` — OSM `height` or `building:height` tag (if added in future OSM updates)
2. `osm_levels` — OSM `building:levels × 3.2 m`
3. `architectural_estimate` — Floor count / architectural profile documented in `scripts/gis/build_campus_data.py` (always labeled `isEstimated: true` in the UI)
4. `default_estimated` — `9.6 m` default when no profile exists.
