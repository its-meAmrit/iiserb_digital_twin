# ACCURACY_RULES.md — Engineering & Cartographic Accuracy Rules

These rules are non-negotiable across all phases of **IISERB Digital Twin** (target representation date: **22 December 2026**).

---

## 1. Absolute Rules

1. **Geographic correctness takes priority over visual completion.** Never shift, resize, or stylize a footprint in a way that breaks real-world coordinates or dimensions.
2. **The old IISERB campus PDF is historical reference material, not current ground truth.** Always verify whether a building from the PDF still exists, was renamed, was relocated, or was never built.
3. **Never invent building locations, dimensions, status, identities, or architectural features and present them as factual.**
4. **Record sources, image dates, verification dates, and confidence levels** for every spatial feature and architectural attribute.
5. **Separate `existing`, `under_construction`, `proposed`, and `uncertain` buildings** in both data schemas and visual/UI presentation.
6. **Use current, legally reusable geographic data and authorized drawings for geometry.**
7. **Do not scrape, trace, or reconstruct 3D models from proprietary Google Maps or Google Earth imagery.**
8. **Openly licensed Google Open Buildings data may be considered separately** as an open dataset, with its own provenance and confidence metadata.
9. **Build in independent, testable stages.** Each phase must pass verification before moving on.
10. **Use procedural Blender scripts for scalable asset generation** (`/scripts/blender/`), keeping geometry reproducible from data.
11. **Keep the website functional throughout development.** Every commit/stage should leave the web app buildable and runnable.
12. **Do not call a phase complete without verifying its actual deliverables.**

---

## 2. Building Status Taxonomy

| Status | Definition | Visual / UI Treatment |
| :--- | :--- | :--- |
| `existing` | Confirmed standing and completed as of 22 Dec 2026 | Full procedural architectural model |
| `under_construction` | Confirmed active construction as of 22 Dec 2026 | Distinct construction massing / badge |
| `proposed` | Planned or approved in official/historical docs, not yet built | Optional toggleable wireframe/ghost, never shown as existing |
| `uncertain` | Conflicting or unverified sources | Explicitly flagged `uncertain` with low confidence |

---

## 3. Height & Architectural Detail Transparency

1. `recorded`: Explicit measured height from authorized drawings or verified OSM `height` tag (`isEstimated: false`).
2. `osm_levels`: Derived from verified `building:levels` (`levels * 3.2m`, `isEstimated: true`).
3. `architectural_estimate`: Documented estimate from verified floor count / typology (`isEstimated: true`).
4. `default_estimated`: Fallback `9.6m` massing (`isEstimated: true`, `confidence: "low"`).
