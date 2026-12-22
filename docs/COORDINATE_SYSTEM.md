# Coordinate System & Blender Z-up / Three.js Y-up Convention

## 1. Campus Reference Origin

All local metric geometry in this project is centered on the official IISER Bhopal reference coordinate (`node/9991807810` in OpenStreetMap):

- **Latitude ($\phi_0$)**: `23.28814° N`
- **Longitude ($\lambda_0$)**: `77.27447° E`
- **Reference Elevation**: Copernicus DEM GLO-90 value sampled at $(\lambda_0, \phi_0)$ (~`531 m` above MSL).

## 2. WGS84 to Local Metric Projection

Implemented identically in `scripts/gis/projection.py` and `src/utils/coordinates.ts` using WGS84 meridional ($M$) and prime-vertical ($N$) radii of curvature evaluated at $\phi_0$:

- `east_m = (lon - 77.27447) * (pi / 180) * N * cos(phi_0)`
- `north_m = (lat - 23.28814) * (pi / 180) * M`
- `elev_m = abs_elev_m - origin_elev_m`

Across the ~1.8 km IISER Bhopal campus span, this local tangent-plane projection achieves sub-decimeter accuracy.

## 3. Blender Z-Up vs Three.js Y-Up Conversion

| Axis | GIS / Local Metric / Blender | Three.js / glTF 2.0 |
| --- | --- | --- |
| **X** | East (+m) | East (+m) |
| **Y** | North (+m) | Up / Elevation (+m) |
| **Z** | Up / Elevation (+m) | South (-North, +m) |

Mapping formulas:

```text
(x_three, y_three, z_three) = (x_blender, z_blender, -y_blender)
(x_blender, y_blender, z_blender) = (x_three, -z_three, y_three)
```

Every Blender building model is generated around its own local centroid `(0, 0, 0)` in Blender's native Z-up coordinates and exported via:

```python
bpy.ops.export_scene.gltf(..., export_format="GLB", export_yup=True)
```

Blender's glTF 2.0 exporter applies the exact right-handed `-90°` X-axis rotation `(X, Y, Z) -> (X, Z, -Y)` automatically, so each `.glb` asset loads directly at `building.threePosition = [east_m, base_elev_m, -north_m]` in Three.js with zero runtime rotation hacks.
