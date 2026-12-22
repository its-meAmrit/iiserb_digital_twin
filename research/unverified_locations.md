# Unverified Locations & Prioritized Research List

Buildings and features below have poor evidence, missing coordinates, or conflicting records as of **22 December 2026**, ordered by priority for Phase 2 (GIS) and Phase 4 (Massing) resolution.

---

## Priority 1 — Critical Spatial / Status Conflicts
1. **`B-09` — 1050-Student Hostel & Dining Hall (Flamingo / Phase III Hostel)**
   - **Conflict:** Listed as "Proposed" in legacy `places.json`, whereas CPWD electrical substation-to-LT-panel tenders closed March 2026 and Arch-En Design lists Phase III Hostel.
   - **Needed:** Confirm final handover/occupancy status as of Dec 2026 and verify exact multi-wing footprint in Phase 2 GIS.
2. **`D-04` — Health Centre (New Health Centre Building)**
   - **Conflict:** Present in `places.json` and confirmed in Director's Report 2025, but **absent** from `campus_buildings.json`.
   - **Needed:** Identify its exact OSM/Overture footprint (check if `way/997714556` or `way/997714559` corresponds to D-04).
3. **`B-04` — Hostel 4 / Brain Space**
   - **Conflict:** `dosa/hostel` text omits Hostel-4 when listing 7 bird-named hostels, yet Hostel-4 has an active faculty warden listing and a completed 5-floor vertical extension (+250 students) in IWD/Director's Report.
   - **Needed:** Confirm current student/study-space allocation and exact 5-storey height.
4. **`F-09` & `F-04` — 64 Residential Apartments, New Residential Towers & 3 New Duplexes**
   - **Conflict:** Director's Report 2025 notes 64 completed apartments, ongoing residential towers, and 3 additional duplexes; current `campus_buildings.json` only has 2 footprints under `F-09` and 2 units under `F-04`.
   - **Needed:** Reconcile new footprints in Phase 2 GIS (OpenStreetMap / Overture Maps / Google Open Buildings).

## Priority 2 — Unmapped / Uncertain Coordinates
5. **`E-03` — Sewage Treatment Plant (300 KLD STP):** Confirmed in Director's Report 2025, but `positionVerified: false` (not in OSM).
6. **`A-18` — Air Monitoring Station:** Listed in historical PDF, `positionVerified: false`.
7. **`E-05` — Under Ground Water Tank - 2:** Listed in historical PDF, `positionVerified: false`.
8. **`UNK-997714556` & `UNK-997714559`:** Mapped in OSM as generic buildings (`way/997714556`, `way/997714559`) without verified identities.

## Priority 3 — Missing Floor Counts & Elevation Photos
- **Academic blocks (`A-01`, `A-04`, `A-06`, `A-07`, `A-08`, `A-09`, `A-10`, `A-11`–`A-17`):** Exact floor counts and roof/MEP geometry needed from verified photos or authorized drawings.
- **Hostels (`B-01`–`B-08`) & Messes (`B-01-a`–`B-06-a`):** Exact floor counts and roof geometry (solar arrays, mess canopies).
- **Residential (`F-01`, `F-05`–`F-08`):** Exact floor counts for Towers A, B, E and Single Bed Accommodation.
