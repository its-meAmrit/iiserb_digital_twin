# Campus Environment Assessment — IISER Bhopal (Phase 6)

**Target Date:** 22 December 2026  
**Campus Center:** `23.28814° N, 77.27447° E`  

---

## 1. Confirmed / Verified Environment Features

| Feature Category | Source & License | Verification & Accuracy Notes |
| :--- | :--- | :--- |
| **Terrain & Elevation** | Copernicus DEM GLO-90 via Open-Meteo (CC BY 4.0) | `21 × 21` bilinear grid (`514.0 m – 559.0 m` MSL). Captures campus slope and eastern hilltop ridge. **Coarse ~90 m posting; not centimetre-level survey accuracy.** |
| **Campus Boundary** | OpenStreetMap `relation/6279670` (ODbL 1.0) | `80.80 ha` (`199.66 acres`), 167 vertices. |
| **Internal Roads** | OpenStreetMap (`roads.geojson`, ODbL 1.0) | `132` road segments (`service`, `residential`, `unclassified`, `tertiary`, etc.). |
| **Pedestrian Walkways** | OpenStreetMap (`walkways.geojson`, ODbL 1.0) | `8` mapped footpath segments + walkable internal campus streets (`walk_graph.json`: 922 nodes). |
| **Sports Grounds & Courts** | OpenStreetMap & DoSA Facilities | Cricket Ground (`C-05`), Athletic Track (`C-06`), Football Ground, Tennis/Badminton Courts (`C-04`), Basketball Courts (`C-08`, `C-09`). |
| **Water Bodies** | OpenStreetMap & IWD | `Niralaya` rainwater harvesting pond; Visitors' Hostel pond landscaping noted in 2025 Director's Report. |
| **Gates & Security** | OpenStreetMap & `iiserb.ac.in` | Main Gate & Security Office (`E-07`) at Bhauri campus entry. |

---

## 2. Illustrative / Approximate Environment Assets (Clearly Separated)

- **Tree Coverage & Groves (`tree_broadleaf_lod0.glb`, `tree_broadleaf_lod1.glb`, `tree_palm_lod0.glb`):** Procedural Blender vegetation instanced along verified road edges and the eastern hilltop woodland (`isApproximate: true`). Individual tree coordinates are **illustrative**, not tree-by-tree survey points.
- **Outdoor Seating & Curbs (`campus_bench_lod1.glb`):** Procedural outdoor furniture and road curb strips placed illustratively along verified plazas/paths.
- **Graded Sports Pads:** Terrain is locally flattened under verified sports pitches and `Niralaya` pond to prevent z-fighting with coarse 90 m DEM triangles.
