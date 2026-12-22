"""
Geographic coordinate conversions for IISER Bhopal 3D Campus.

Coordinate Conventions:
  1. WGS84 Geodetic: (longitude_deg, latitude_deg, elevation_m)
  2. Local Metric / Blender (Right-handed Z-up):
       +X = East (meters from campus origin)
       +Y = North (meters from campus origin)
       +Z = Elevation / Up (meters relative to campus reference datum)
  3. Three.js / glTF 2.0 (Right-handed Y-up):
       +X = East (meters)
       +Y = Elevation / Up (meters)
       +Z = South (meters)  [i.e. -North]

  Conversion between Blender (Z-up) and Three.js (Y-up):
    (x_three, y_three, z_three) = (x_blender, z_blender, -y_blender)
    (x_blender, y_blender, z_blender) = (x_three, -z_three, y_three)
  Blender's glTF exporter with `export_yup=True` applies this exact rotation automatically.
"""

from __future__ import annotations

import math
from typing import Tuple

# Official IISER Bhopal reference center (OSM node/9991807810 & prompt spec)
ORIGIN_LAT = 23.28814
ORIGIN_LON = 77.27447

# WGS84 ellipsoid constants
_WGS84_A = 6378137.0
_WGS84_E2 = 0.0066943799901413165

_LAT0_RAD = math.radians(ORIGIN_LAT)
_SIN_LAT0 = math.sin(_LAT0_RAD)
_COS_LAT0 = math.cos(_LAT0_RAD)
_DENOM = math.sqrt(1.0 - _WGS84_E2 * _SIN_LAT0 * _SIN_LAT0)

# Prime vertical radius of curvature (N) and meridional radius of curvature (M)
METERS_PER_DEG_LON = math.radians(1.0) * (_WGS84_A / _DENOM) * _COS_LAT0
METERS_PER_DEG_LAT = math.radians(1.0) * (_WGS84_A * (1.0 - _WGS84_E2) / (_DENOM ** 3))


def wgs84_to_local(lon: float, lat: float) -> Tuple[float, float]:
    """Convert WGS84 (lon, lat) in degrees to local metric (east_m, north_m)."""
    east_m = (lon - ORIGIN_LON) * METERS_PER_DEG_LON
    north_m = (lat - ORIGIN_LAT) * METERS_PER_DEG_LAT
    return (east_m, north_m)


def local_to_wgs84(east_m: float, north_m: float) -> Tuple[float, float]:
    """Convert local metric (east_m, north_m) back to WGS84 (lon, lat) degrees."""
    lon = ORIGIN_LON + east_m / METERS_PER_DEG_LON
    lat = ORIGIN_LAT + north_m / METERS_PER_DEG_LAT
    return (lon, lat)


def local_to_threejs(east_m: float, north_m: float, elev_m: float = 0.0) -> Tuple[float, float, float]:
    """Convert Blender/GIS local (east, north, elev) to Three.js Y-up (x, y, z)."""
    return (east_m, elev_m, -north_m)


def threejs_to_local(x: float, y: float, z: float) -> Tuple[float, float, float]:
    """Convert Three.js Y-up (x, y, z) to Blender/GIS local (east, north, elev)."""
    return (x, -z, y)


def wgs84_to_utm43n(lon: float, lat: float) -> Tuple[float, float]:
    """
    Convert WGS84 (lon, lat) in degrees to EPSG:32643 (WGS 84 / UTM zone 43N)
    (easting_m, northing_m) using standard Redfearn/Karney series (<1 mm error).
    """
    a = _WGS84_A
    f = 1.0 / 298.257223563
    k0 = 0.9996
    lon0 = math.radians(75.0)  # Central meridian for UTM Zone 43N

    phi = math.radians(lat)
    lam = math.radians(lon)
    e2 = 2 * f - f * f
    ep2 = e2 / (1.0 - e2)

    sin_phi = math.sin(phi)
    cos_phi = math.cos(phi)
    tan_phi = math.tan(phi)

    n = a / math.sqrt(1.0 - e2 * sin_phi * sin_phi)
    t = tan_phi * tan_phi
    c = ep2 * cos_phi * cos_phi
    A = cos_phi * (lam - lon0)

    M = a * (
        (1.0 - e2 / 4.0 - 3.0 * e2 * e2 / 64.0 - 5.0 * (e2 ** 3) / 256.0) * phi
        - (3.0 * e2 / 8.0 + 3.0 * e2 * e2 / 32.0 + 45.0 * (e2 ** 3) / 1024.0) * math.sin(2.0 * phi)
        + (15.0 * e2 * e2 / 256.0 + 45.0 * (e2 ** 3) / 1024.0) * math.sin(4.0 * phi)
        - (35.0 * (e2 ** 3) / 3072.0) * math.sin(6.0 * phi)
    )

    easting = 500000.0 + k0 * n * (
        A
        + (1.0 - t + c) * (A ** 3) / 6.0
        + (5.0 - 18.0 * t + t * t + 72.0 * c - 58.0 * ep2) * (A ** 5) / 120.0
    )
    northing = k0 * (
        M
        + n * tan_phi * (
            (A ** 2) / 2.0
            + (5.0 - t + 9.0 * c + 4.0 * c * c) * (A ** 4) / 24.0
            + (61.0 - 58.0 * t + t * t + 600.0 * c - 330.0 * ep2) * (A ** 6) / 720.0
        )
    )
    return (easting, northing)
