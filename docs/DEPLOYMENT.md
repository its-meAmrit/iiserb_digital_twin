# Build, Deployment & Maintenance Guide

## 1. Production Build & Hosting Limits
- **Build command:** `npm run build` (`tsc -b && vite build`)
- **Output directory:** `dist/` (`5.79 MB` total, including `2.74 MB` GLB models and `1.63 MB` GIS JSON/GeoJSON).
- **Hosting limits:** Well within **Cloudflare Pages** (25 MB per-file limit, 20,000 files) and **GitHub Pages** (1 GB published site limit).

---

## 2. Static Deployment Options

### Option A: Cloudflare Pages
1. Connect repository in Cloudflare Dashboard → **Pages**.
2. Set **Build command:** `npm run build` and **Build output directory:** `dist`.
3. `public/_headers` automatically configures `model/gltf-binary` and `application/geo+json` headers.

### Option B: GitHub Pages
1. Enable **Pages → Source: GitHub Actions** in repository settings.
2. Push to `main` to trigger `.github/workflows/deploy.yml` (runs `npm ci`, `npm run build`, `node --test tests/*.test.mjs`, and deploys `dist/`).
*(Note: If deploying under a repo subpath `/repo-name/`, set `base: '/repo-name/'` in `vite.config.ts`.)*

---

## 3. Updating Buildings & GIS Data in the Future
1. **Update Phase 1 / Phase 2 GIS:**
   - Refresh open data: `python scripts/gis/fetch_sources.py --refresh-osm --refresh-dem`
   - Rebuild datasets: `python scripts/gis/build_campus_data.py` and `python scripts/gis/build_phase2_gis.py`
   - Validate: `python scripts/gis/validate_data.py`
2. **Regenerate Blender GLBs (Incremental):**
   - Specific buildings: `& "D:\Softwares\Blender\blender.exe" --background --python scripts/blender/generate_campus.py -- --ids A-01 B-04`
   - All changed buildings: `& "D:\Softwares\Blender\blender.exe" --background --python scripts/blender/generate_campus.py -- --only-changed`
   - Landmarks (LOD2): `& "D:\Softwares\Blender\blender.exe" --background --python scripts/blender/generate_landmarks_lod2.py`
3. **Verify & Deploy:**
   - `npm run build`
   - `node --test tests/*.test.mjs`
