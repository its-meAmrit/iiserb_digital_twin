#!/usr/bin/env python3
"""
Canonical GIS Sync & Merge Pipeline for IISERB Digital Twin.

1. Audits drift between public/data/buildings.geojson (canonical Phase 2 GIS)
   and public/data/campus_buildings.json (3D Blender/R3F dataset).
2. Validates and merges an exported GeoJSON file (--merge path/to/buildings_reviewed.geojson)
   without silently overwriting manually verified records (unless --force-verified).
3. Syncs metadata/heights/names from buildings.geojson -> campus_buildings.json
   and outputs the exact list of affected building IDs for incremental Blender GLB export.
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Any, Dict, List, Set, Tuple

ROOT = Path(__file__).resolve().parents[2]
BUILDINGS_GEOJSON = ROOT / "public" / "data" / "buildings.geojson"
CAMPUS_BUILDINGS_JSON = ROOT / "public" / "data" / "campus_buildings.json"

ORIGIN_LAT = 23.28814
ORIGIN_LON = 77.27447
WGS84_A = 6378137.0
WGS84_E2 = 0.0066943799901413165
LAT0_RAD = math.radians(ORIGIN_LAT)
SIN_LAT0 = math.sin(LAT0_RAD)
COS_LAT0 = math.cos(LAT0_RAD)
DENOM = math.sqrt(1 - WGS84_E2 * SIN_LAT0 * SIN_LAT0)
M_PER_DEG_LON = math.radians(1.0) * (WGS84_A / DENOM) * COS_LAT0
M_PER_DEG_LAT = math.radians(1.0) * ((WGS84_A * (1 - WGS84_E2)) / (DENOM ** 3))

VALID_CATEGORIES = {"academic", "hostel", "amenity", "sports", "residential", "service", "other"}
VALID_STATUSES = {"existing", "under_construction", "proposed", "uncertain"}


def wgs84_to_local(lon: float, lat: float) -> List[float]:
    return [
        round((lon - ORIGIN_LON) * M_PER_DEG_LON, 3),
        round((lat - ORIGIN_LAT) * M_PER_DEG_LAT, 3),
    ]


def validate_feature(feat: Dict[str, Any]) -> Tuple[bool, str]:
    fid = feat.get("id") or (feat.get("properties") or {}).get("id")
    if not isinstance(fid, str) or not fid.strip():
        return False, "Missing feature string id"
    geom = feat.get("geometry") or {}
    gtype = geom.get("type")
    coords = geom.get("coordinates")
    if gtype not in ("Polygon", "MultiPolygon") or not isinstance(coords, list) or not coords:
        return False, f"{fid}: geometry must be non-empty Polygon or MultiPolygon"
    rings = coords if gtype == "Polygon" else coords[0]
    if not rings or len(rings[0]) < 4:
        return False, f"{fid}: outer ring must have >= 4 coordinates"
    outer = rings[0]
    for pt in outer:
        if not isinstance(pt, list) or len(pt) < 2:
            return False, f"{fid}: invalid coordinate tuple"
        lon, lat = pt[0], pt[1]
        if not (77.0 <= lon <= 77.6 and 23.0 <= lat <= 23.6):
            return False, f"{fid}: coordinates ({lon}, {lat}) outside Bhopal bounds (check lon/lat order)"
    if abs(outer[0][0] - outer[-1][0]) > 1e-6 or abs(outer[0][1] - outer[-1][1]) > 1e-6:
        return False, f"{fid}: outer ring is not closed"
    return True, "ok"


def audit_drift() -> Dict[str, Any]:
    gj = json.loads(BUILDINGS_GEOJSON.read_text(encoding="utf-8"))
    cb = json.loads(CAMPUS_BUILDINGS_JSON.read_text(encoding="utf-8"))

    gj_by_id = {f["id"]: f for f in gj.get("features", [])}
    cb_by_osm = {b["osmId"]: b for b in cb.get("buildings", []) if b.get("osmId")}

    in_cb_not_gj = [k for k in cb_by_osm if k not in gj_by_id]
    metadata_drift: List[Dict[str, Any]] = []
    for osm_id, b in cb_by_osm.items():
        gf = gj_by_id.get(osm_id)
        if not gf:
            continue
        gp = gf.get("properties", {})
        if (
            b.get("name") != gp.get("name")
            or b.get("category") != gp.get("category")
            or b.get("officialCode") != gp.get("official_id")
        ):
            metadata_drift.append({
                "osmId": osm_id,
                "campus_buildings_name": b.get("name"),
                "geojson_name": gp.get("name"),
                "campus_buildings_code": b.get("officialCode"),
                "geojson_code": gp.get("official_id"),
                "campus_buildings_category": b.get("category"),
                "geojson_category": gp.get("category"),
            })

    return {
        "geojson_count": len(gj.get("features", [])),
        "campus_buildings_count": len(cb.get("buildings", [])),
        "in_campus_buildings_not_geojson": len(in_cb_not_gj),
        "metadata_drift_count": len(metadata_drift),
        "metadata_drift_sample": metadata_drift[:15],
    }


def merge_geojson(import_path: Path, force_verified: bool = False, write: bool = False) -> Dict[str, Any]:
    gj = json.loads(BUILDINGS_GEOJSON.read_text(encoding="utf-8"))
    imp = json.loads(import_path.read_text(encoding="utf-8"))
    if imp.get("type") != "FeatureCollection" or not isinstance(imp.get("features"), list):
        raise ValueError("Imported file must be a GeoJSON FeatureCollection")

    by_id: Dict[str, Dict[str, Any]] = {f["id"]: f for f in gj.get("features", [])}
    added, updated, skipped_verified, invalid = 0, 0, 0, 0
    changed_ids: List[str] = []
    errors: List[str] = []

    for feat in imp["features"]:
        ok, msg = validate_feature(feat)
        if not ok:
            invalid += 1
            errors.append(msg)
            continue
        fid = feat.get("id") or feat["properties"]["id"]
        feat["id"] = fid
        feat["properties"]["id"] = fid

        if fid not in by_id:
            by_id[fid] = feat
            added += 1
            changed_ids.append(fid)
            continue

        cur = by_id[fid]
        cur_p = cur.get("properties", {})
        imp_p = feat.get("properties", {})
        is_verified = cur_p.get("verification_status") == "verified" or cur_p.get("edited_manually") is True

        if cur_p == imp_p and cur.get("geometry") == feat.get("geometry"):
            continue
        if is_verified and not force_verified:
            skipped_verified += 1
            continue

        cur["properties"] = {**cur_p, **imp_p}
        cur["geometry"] = feat["geometry"]
        updated += 1
        changed_ids.append(fid)

    if write and (added > 0 or updated > 0):
        gj["features"] = list(by_id.values())
        BUILDINGS_GEOJSON.write_text(json.dumps(gj, indent=2) + "\n", encoding="utf-8")

    return {
        "added": added,
        "updated": updated,
        "skipped_verified": skipped_verified,
        "invalid": invalid,
        "errors": errors,
        "changed_ids": changed_ids,
    }


def sync_campus_buildings(write: bool = False) -> List[str]:
    """Sync canonical verified/manually-edited fields from buildings.geojson -> campus_buildings.json."""
    gj = json.loads(BUILDINGS_GEOJSON.read_text(encoding="utf-8"))
    cb = json.loads(CAMPUS_BUILDINGS_JSON.read_text(encoding="utf-8"))

    gj_by_id = {f["id"]: f for f in gj.get("features", [])}
    affected_blender_ids: List[str] = []

    for b in cb.get("buildings", []):
        osm_id = b.get("osmId")
        gf = gj_by_id.get(osm_id) if osm_id else None
        if not gf:
            continue
        gp = gf.get("properties", {})
        if not gp.get("edited_manually"):
            continue

        changed_geom = False
        if gp.get("name") and gp["name"] != b.get("name"):
            b["name"] = gp["name"]
        if gp.get("official_id") is not None and gp["official_id"] != b.get("officialCode"):
            b["officialCode"] = gp["official_id"]
        if gp.get("category") in VALID_CATEGORIES and gp["category"] != b.get("category"):
            b["category"] = gp["category"]
            changed_geom = True
        if isinstance(gp.get("floors"), (int, float)) and gp["floors"] != b.get("levels"):
            b["levels"] = gp["floors"]
            changed_geom = True
        if isinstance(gp.get("height_m"), (int, float)) and gp["height_m"] > 0:
            if abs(float(gp["height_m"]) - float(b.get("heightMeters", 0))) > 0.05:
                b["heightMeters"] = float(gp["height_m"])
                b["heightNote"] = f"Synced from GIS ({b['heightMeters']:.1f} m)"
                changed_geom = True
        if gp.get("notes") is not None:
            b["notes"] = gp["notes"]

        if changed_geom:
            affected_blender_ids.append(b["id"])

    if write and affected_blender_ids:
        CAMPUS_BUILDINGS_JSON.write_text(json.dumps(cb, indent=2) + "\n", encoding="utf-8")

    return affected_blender_ids


def main() -> None:
    parser = argparse.ArgumentParser(description="IISERB GIS Sync & Merge Pipeline")
    parser.add_argument("--audit", action="store_true", help="Audit drift between buildings.geojson and campus_buildings.json")
    parser.add_argument("--merge", type=Path, default=None, help="Path to reviewed GeoJSON to validate and merge")
    parser.add_argument("--force-verified", action="store_true", help="Allow overwriting already-verified records on merge")
    parser.add_argument("--write", action="store_true", help="Persist merged/synced changes to disk")
    args = parser.parse_args()

    if args.audit or not args.merge:
        report = audit_drift()
        print(json.dumps({"audit": report}, indent=2))

    if args.merge:
        merge_report = merge_geojson(args.merge, force_verified=args.force_verified, write=args.write)
        affected_ids = sync_campus_buildings(write=args.write)
        print(json.dumps({"merge": merge_report, "affected_blender_ids": affected_ids}, indent=2))
        if affected_ids:
            print(
                f'\nRegenerate affected GLBs only:\n& "D:\\Softwares\\Blender\\blender.exe" --background --python scripts/blender/generate_campus.py -- --ids {" ".join(affected_ids)}'
            )


if __name__ == "__main__":
    main()
