# Current Campus Assessment — IISER Bhopal (as of 22 December 2026)

## 1. Executive Summary
Research across official IISER Bhopal portals (`iiserb.ac.in`, `dosa/hostel`, `iwd`, `lhc`, `library.iiserb.ac.in`), the 2025 Convocation Director's Report, CPWD e-procurement records, and architectural consultant documentation confirms that IISER Bhopal has expanded significantly beyond the historical `campus_layout.pdf`.

---

## 2. Verified Findings
- **Academic Core:** `AB-1` (Infinity), `AB-2` (Elements) + `AB-2 Extension` (`A-17`), `AB-3` (Cell), `4D` (`A-04`), `AB-4` / `Therm` (`A-05`, 5+ levels, operational with EECS, DSE, HSS, Economic Sciences, Chemical Engineering), `Gravity` (`A-06`), `Binary` (`A-07`), `Central Library / Lumen` (`A-08`), `Plasma` (`A-09`), and `Lecture Hall Complex / Ensemble` (`A-10`, with ~500-seat auditorium) are all **existing and operational**.
- **Hostels:** Hostels 1 (`Hawk`), 2 (`Eagle`), 3 (`Silver Bill`), 5 (`Crane`), 6 (`Swan`), 7 (`Sunbird`), and 8 (`Sky Lark`, ~700 capacity) are **existing and operational**.
- **Hostel 4 (`B-04`):** Confirmed **standing and operational** (not demolished). It underwent an IWD vertical extension from above the ground floor roof up to the **5th floor** (~250 additional capacity) and is also associated with the `Brain Space` study facility.
- **1050-Student Hostel (`B-09` / Flamingo / Phase III Hostel):** Progressed far beyond "Proposed" — CPWD substation-to-LT-panel electrical connection tenders closed in March 2026; classified as `under_construction` (late commissioning/handover) pending final occupancy confirmation.
- **Amenities & Infrastructure:** `Visitors' Hostel` (`D-06`, 3-storeyed), `Shopping Centre` (`D-03`, 2-level), `Health Centre` (`D-04`, new dedicated building), `300 KLD STP` (`E-03`), `Sports Complex` (`C-01`–`C-09`), and `Niralaya` (rainwater harvesting pond, **not** a hostel) are confirmed.
- **Architectural Palette:** Predominantly exposed terracotta brick (including perforated *jali* screens), regional sandstone cladding/flooring, concrete floor slab bands, and recessed shaded glazing.

---

## 3. Conflicts & Corrections Identified
1. **`Niralaya` Miscategorization:** Legacy `places.json` tagged `Niralaya` as `hostel`; verified to be a rainwater harvesting pond and landscaped area (`hydrology`).
2. **`B-04` (Hostel 4) Website Inconsistency:** `dosa/hostel` text states "7 Hostels" (omitting Hostel 4), conflicting with the active Hostel-4 warden page and completed 5-storey vertical extension.
3. **`B-09` (Flamingo) Status:** Legacy data marked it "Proposed"; 2024–2026 CPWD tenders prove active construction/commissioning.
4. **Missing Footprints in Legacy `campus_buildings.json`:** `D-04` (Health Centre), `E-03` (300 KLD STP), 3 new duplexes, and new residential towers are missing or incomplete.

---

## 4. Next Steps (Phase 2)
Begin **Phase 2: GIS Data Acquisition & Coordinate Pipeline** to fetch fresh OpenStreetMap, Overture Maps, and Copernicus DEM data, resolve unmapped footprints (`D-04`, `E-03`, `B-09`, `F-04`/`F-09`, `UNK-997714556`, `UNK-997714559`), and attach full provenance metadata.
