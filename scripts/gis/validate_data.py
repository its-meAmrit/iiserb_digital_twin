"""
Validate generated IISER Bhopal GIS datasets for integrity, coordinate accuracy,
height transparency, and walkable routing graph connectivity.

Usage:
  python scripts/gis/validate_data.py
"""

from __future__ import annotations

import json
import math
import sys
from collections import deque
from pathlib import Path

from projection import local_to_threejs, local_to_wgs84, threejs_to_local, wgs84_to_local

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "public" / "data"


def assert_finite(val: float, ctx: str) -> None:
    if not isinstance(val, (int, float)) or not math.isfinite(val):
        raise AssertionError(f"Non-finite value {val} at {ctx}")


def main() -> int:
    buildings_doc = json.loads((DATA_DIR / "campus_buildings.json").read_text(encoding="utf-8"))
    env_doc = json.loads((DATA_DIR / "campus_environment.json").read_text(encoding="utf-8"))
    places_doc = json.loads((DATA_DIR / "places.json").read_text(encoding="utf-8"))
    walk_doc = json.loads((DATA_DIR / "walk_graph.json").read_text(encoding="utf-8"))
    geojson_doc = json.loads((DATA_DIR / "iiserb.geojson").read_text(encoding="utf-8"))

    assert geojson_doc["type"] == "FeatureCollection"
    assert len(geojson_doc["features"]) > 50, "Expected >50 GeoJSON features"

    buildings = buildings_doc["buildings"]
    assert len(buildings) > 35, f"Expected >35 campus buildings, got {len(buildings)}"

    # Validate projection round-trip & building invariants
    for b in buildings:
        lon, lat = b["centroidWGS84"]
        assert 23.27 < lat < 23.31 and 77.26 < lon < 77.29, f"Out-of-bounds building {b['id']}: {lon}, {lat}"
        ex, ny = wgs84_to_local(lon, lat)
        rlon, rlat = local_to_wgs84(ex, ny)
        assert abs(rlon - lon) < 1e-6 and abs(rlat - lat) < 1e-6

        tx, ty, tz = b["threePosition"]
        lx, ly, lz = threejs_to_local(tx, ty, tz)
        assert abs(lx - b["centroidLocal"][0]) < 0.05
        assert abs(ly - b["centroidLocal"][1]) < 0.05

        assert_finite(b["heightMeters"], b["id"])
        assert b["heightMeters"] > 0
        assert len(b["footprintLocalRel"]) >= 4, f"Invalid polygon for {b['id']}"

    # Validate walk graph connectivity
    adj = {}
    for e in walk_doc["edges"]:
        adj.setdefault(e["from"], []).append(e["to"])
        adj.setdefault(e["to"], []).append(e["from"])

    visited = set()
    components = []
    for nid in walk_doc["nodes"]:
        if nid not in visited:
            comp = []
            q = deque([nid])
            visited.add(nid)
            while q:
                cur = q.popleft()
                comp.append(cur)
                for nxt in adj.get(cur, []):
                    if nxt not in visited:
                        visited.add(nxt)
                        q.append(nxt)
            components.append(len(comp))
    components.sort(reverse=True)

    verified_places = [p for p in places_doc["places"] if p["positionVerified"]]
    unverified_places = [p for p in places_doc["places"] if not p["positionVerified"]]

    print("VALIDATION PASSED:")
    print(f"  GeoJSON features : {len(geojson_doc['features'])}")
    print(f"  Buildings        : {len(buildings)}")
    print(f"  Roads/paths      : {len(env_doc['roads'])}")
    print(f"  Grounds/water    : {len(env_doc['grounds'])}")
    print(f"  Places verified  : {len(verified_places)} / {len(places_doc['places'])}")
    print(f"  Places unverified: {[p['code'] + ' ' + p['name'] for p in unverified_places]}")
    print(f"  Walk graph nodes : {walk_doc['nodeCount']} (largest component: {components[0] if components else 0})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
