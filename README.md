# IISERB Digital Twin

**Target Campus Representation Date:** 22 December 2026  
**Location:** IISER Bhopal, Bhauri, Madhya Pradesh, India (`23.28814° N, 77.27447° E`)

A geographically accurate, visually realistic, interactive browser-based 3D digital twin of the **Indian Institute of Science Education and Research (IISER) Bhopal** campus.

---

## Core Documentation

- [PROJECT_SPEC.md](PROJECT_SPEC.md) — Technical architecture, coordinate conventions, building ID scheme, data provenance, visual direction, and performance targets.
- [PROGRESS.md](PROGRESS.md) — Phase-by-phase tracking (Phases 0–8), completed tasks, unresolved issues, and next steps.
- [DATA_SOURCES.md](DATA_SOURCES.md) — Approved open data sources, licensing, attribution, and provenance schema.
- [ACCURACY_RULES.md](ACCURACY_RULES.md) — Non-negotiable geographic accuracy, status classification, and verification rules.

---

## Directory Structure

```text
├── src/               # React + TypeScript + Three.js (R3F/Drei) + Tailwind web application
├── public/
│   ├── data/          # Normalized GIS JSON/GeoJSON, DEM, walk graph, provenance manifests
│   └── models/        # Blender-exported GLB/glTF 3D models & asset manifest
├── scripts/
│   ├── gis/           # Python geospatial acquisition, projection & validation pipeline
│   └── blender/       # Blender Python (bpy) procedural 3D asset generation scripts
├── research/          # Campus ground-truth audit notes, source logs, verification tables
├── docs/              # Detailed technical notes (coordinates, adding buildings, etc.)
├── tests/             # Automated smoke, projection, and data integrity tests
├── PROJECT_SPEC.md
├── PROGRESS.md
├── DATA_SOURCES.md
└── ACCURACY_RULES.md
```

---

## Prerequisites & Local Setup

- **Node.js** `>= 20` (verified: `v26.13.1`, `npm 11.20.0`)
- **Python** `>= 3.10` (verified: `3.12.3` with `shapely`, `requests`)
- **Blender** `4.0+` (verified: `4.0.2` at `D:\Softwares\Blender\blender.exe`)
- **Git** (verified: `2.56.0`)

### Run the Web Application
```bash
npm install
npm run dev
```

### Build & Run Smoke Tests
```bash
npm run build
node --test tests/phase0_smoke.test.mjs
```

### Regenerate Blender GLB Models
```powershell
& "D:\Softwares\Blender\blender.exe" --background --python scripts/blender/generate_campus_assets.py
```
