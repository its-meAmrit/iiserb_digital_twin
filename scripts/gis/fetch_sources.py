"""
Fetch and cache raw open geographic datasets for IISER Bhopal:
  1. OpenStreetMap vector data via Overpass API (ODbL)
  2. Copernicus DEM 90m/30m elevation grid via Open-Meteo Elevation API (CC BY 4.0 / Copernicus)

Usage:
  python scripts/gis/fetch_sources.py [--refresh-osm] [--refresh-dem]
"""

from __future__ import annotations

import argparse
import json
import os
import time
from datetime import datetime, timezone
from pathlib import Path

import requests
import urllib3

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

ROOT = Path(__file__).resolve().parents[2]
CACHE_DIR = Path(__file__).resolve().parent / "cache"
CACHE_DIR.mkdir(parents=True, exist_ok=True)

OVERPASS_ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

OVERPASS_QUERY = """[out:json][timeout:60];
(
  way["building"](23.276,77.260,23.299,77.289);
  relation["building"](23.276,77.260,23.299,77.289);
  way["highway"](23.276,77.260,23.299,77.289);
  way["leisure"](23.276,77.260,23.299,77.289);
  way["landuse"](23.276,77.260,23.299,77.289);
  way["amenity"](23.276,77.260,23.299,77.289);
  way["natural"](23.276,77.260,23.299,77.289);
  way["waterway"](23.276,77.260,23.299,77.289);
  node["name"](23.276,77.260,23.299,77.289);
  node["amenity"](23.276,77.260,23.299,77.289);
);
out body;
>;
out skel qt;"""


def fetch_osm(out_path: Path) -> None:
    for ep in OVERPASS_ENDPOINTS:
        try:
            print(f"Fetching OSM Overpass from {ep}...")
            resp = requests.post(
                ep,
                data={"data": OVERPASS_QUERY},
                headers={"User-Agent": "IISERB-3D-Campus-Pipeline/1.0"},
                timeout=60,
                verify=False,
            )
            if resp.status_code == 200:
                data = resp.json()
                out_path.write_bytes(resp.content)
                print(f"  OK: {len(data.get('elements', []))} elements saved to {out_path}")
                return
            print(f"  HTTP {resp.status_code} from {ep}")
        except Exception as exc:
            print(f"  Error from {ep}: {exc}")
    raise RuntimeError("All Overpass endpoints failed.")


def fetch_dem(out_path: Path) -> None:
    # 21x21 grid covering 23.279..23.2965 lat, 77.2685..77.2795 lon (~90m spacing)
    n_rows, n_cols = 21, 21
    lat_min, lat_max = 23.2790, 23.2965
    lon_min, lon_max = 77.2685, 77.2795

    lats = [round(lat_min + (lat_max - lat_min) * i / (n_rows - 1), 6) for i in range(n_rows)]
    lons = [round(lon_min + (lon_max - lon_min) * j / (n_cols - 1), 6) for j in range(n_cols)]

    grid_elevations = [[0.0 for _ in range(n_cols)] for _ in range(n_rows)]
    # Open-Meteo supports up to 100 coordinates per request
    coords = [(r, c, lats[r], lons[c]) for r in range(n_rows) for c in range(n_cols)]

    print(f"Fetching Copernicus DEM grid ({n_rows}x{n_cols} = {len(coords)} points) via Open-Meteo...")
    for start in range(0, len(coords), 80):
        batch = coords[start : start + 80]
        lat_str = ",".join(str(item[2]) for item in batch)
        lon_str = ",".join(str(item[3]) for item in batch)
        url = f"https://api.open-meteo.com/v1/elevation?latitude={lat_str}&longitude={lon_str}"
        resp = requests.get(url, timeout=25, verify=False)
        resp.raise_for_status()
        elevs = resp.json()["elevation"]
        for idx, val in enumerate(elevs):
            r, c, _, _ = batch[idx]
            grid_elevations[r][c] = float(val)
        time.sleep(0.15)

    payload = {
        "source": "Open-Meteo Elevation API (Copernicus DEM GLO-90)",
        "license": "CC BY 4.0 / Copernicus DEM",
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
        "latMin": lat_min,
        "latMax": lat_max,
        "lonMin": lon_min,
        "lonMax": lon_max,
        "rows": n_rows,
        "cols": n_cols,
        "lats": lats,
        "lons": lons,
        "elevationsMeters": grid_elevations,
    }
    out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    flat = [v for row in grid_elevations for v in row]
    print(f"  OK: DEM range {min(flat):.1f} m .. {max(flat):.1f} m saved to {out_path}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--refresh-osm", action="store_true")
    parser.add_argument("--refresh-dem", action="store_true")
    args = parser.parse_args()

    osm_cache = CACHE_DIR / "osm_raw.json"
    dem_cache = CACHE_DIR / "dem_grid.json"

    if args.refresh_osm or not osm_cache.exists():
        fetch_osm(osm_cache)
    else:
        print(f"Using cached OSM: {osm_cache}")

    if args.refresh_dem or not dem_cache.exists():
        fetch_dem(dem_cache)
    else:
        print(f"Using cached DEM: {dem_cache}")


if __name__ == "__main__":
    main()
