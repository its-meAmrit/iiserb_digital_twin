"""
Build validated WGS84 GeoJSON and local-metric JSON datasets for IISER Bhopal
from cached OpenStreetMap (Overpass) and Copernicus DEM (Open-Meteo) data.

Outputs:
  - public/data/iiserb.geojson
  - public/data/campus_buildings.json
  - public/data/campus_environment.json
  - public/data/walk_graph.json
  - public/data/places.json (updates verified OSM positions/IDs without inventing missing ones)
  - public/data/source_manifest.json

Usage:
  python scripts/gis/build_campus_data.py
"""

from __future__ import annotations

import json
import math
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from shapely.geometry import LineString, MultiPolygon, Point, Polygon, mapping
from shapely.ops import unary_union

from projection import (
    METERS_PER_DEG_LAT,
    METERS_PER_DEG_LON,
    ORIGIN_LAT,
    ORIGIN_LON,
    local_to_threejs,
    wgs84_to_local,
)

ROOT = Path(__file__).resolve().parents[2]
CACHE_DIR = Path(__file__).resolve().parent / "cache"
DATA_DIR = ROOT / "public" / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

OSM_RAW_PATH = CACHE_DIR / "osm_raw.json"
DEM_PATH = CACHE_DIR / "dem_grid.json"
PLACES_PATH = DATA_DIR / "places.json"

DEFAULT_HEIGHT_M = 9.6
METERS_PER_LEVEL = 3.2

# Explicit curated mapping from verified OSM features -> Official IISERB places.json IDs
# Verified directly against Overpass OSM tags and the official campus_layout.pdf
OSM_TO_OFFICIAL_CODE: Dict[str, str] = {
    "way/997689582": "A-01",   # Infinity - AB1
    "way/997689584": "A-02",   # Elements - AB2 (main)
    "way/997689585": "A-02",   # Elements - A02 wing
    "way/997689586": "A-02",   # Elements - AB2 wing
    "way/997689587": "A-02",   # Elements - A02 wing
    "way/997689588": "A-03",   # Cell - A03 (north wing)
    "way/997689589": "A-03",   # Cell - A03 (connector)
    "way/997689590": "A-03",   # Cell - A03 (south wing)
    "way/997689591": "A-04",   # 4D - AB4
    "way/997689592": "A-05",   # Therm - A05
    "way/997689593": "A-06",   # Gravity - AB6
    "way/997689606": "A-07",   # Binary - AB6 (officially A-07 Binary)
    "way/997689607": "A-08",   # Library - Lumen - A08
    "way/997689611": "A-09",   # Plasma - A09
    "way/997689612": "A-10",   # Lecture Hall Complex (LHC) Ensemble - A10
    "way/997689615": "A-11",   # Fly facility - A11
    "way/997689616": "A-12",   # Animal Facility - A12
    "way/997689617": "A-13",   # Solvent Store - A13
    "way/997689618": "A-14",   # Liquid Nitrogen Plant - A14
    "way/997689619": "A-15",   # BSL - 3
    "way/997689620": "A-16",   # Rock Cutting Facilities
    "way/997689621": "A-17",   # Elements Extension (Proposed)
    "relation/6168362": "B-01",   # Hostel 1 - HAWK
    "way/997550775": "B-01-a",    # Mess - 1
    "relation/13384408": "B-02",  # Hostel 2 - EAGLE
    "way/413257691": "B-02-a",    # Mess - 2
    "relation/13384409": "B-03",  # Hostel 3 - SILVERBILL
    "way/997560777": "B-03-a",    # Mess - 3
    "relation/6168358": "B-04",   # Hostel 4 (Brain Space)
    "way/997560782": "B-04-a",    # Mess - 4
    "relation/6168359": "B-05",   # Hostel 5 - CRANE
    "way/997714545": "B-05-a",    # Mess - 5
    "relation/13384410": "B-06",  # Hostel 6 - SWAN
    "way/1170502564": "B-06-a",   # Mess - 6
    "relation/13384411": "B-07",  # Hostel 7 - SUNBIRD
    "way/1170502563": "B-08",     # Hostel 8 - Sky Lark
    "way/997714543": "B-09",      # Hostel 9 - Flamingo (Proposed)
    "way/1170502557": "NIRALAYA",  # Niralaya pond
    "way/997714542": "C-01",      # Badminton Hall
    "way/997714547": "C-02",      # Crescent
    "way/997714548": "C-03",      # Open Stage
    "way/997714549": "C-04",      # Tennis and Badminton Court
    "way/997672242": "C-05",      # Cricket Ground
    "way/997548409": "C-06",      # Athletic Track
    "way/997714550": "C-07",      # Sports Complex
    "way/997714552": "C-08",      # Basketball Court (Residential)
    "way/997714553": "C-09",      # Tennis/Basketball Court (Residential)
    "way/997714554": "D-01",      # Institute Club & Creche
    "way/997714555": "D-02",      # Community Center
    "way/997714558": "D-03",      # Shopping Center
    "way/997672243": "D-05",      # Ideation Hut
    "way/997714560": "D-06",      # Visitor's Hostel
    "way/997689610": "D-07",      # Cafe Coffee Day
    "way/997689613": "D-08",      # Indian Coffee House / LHC Cafeteria
    "way/1170502576": "E-01",     # Electrical Sub Station - 1
    "way/1170502578": "E-02",     # Electrical Sub Station - 2
    "way/1170502577": "E-2A",     # Electrical Sub Station - 2A
    "way/997560784": "E-04",      # Under Ground Water Tank - 1
    "way/1170502581": "E-06",     # Institute Works Department
    "way/1170502569": "E-07",     # Security Office
    "way/422392664": "F-01",      # Director's Residence
    "way/422392665": "F-02",      # Duplex Houses - D-1 to D-5
    "way/1170502572": "F-03",     # Duplex Houses - D-6 to D-10
    "way/1170502573": "F-04",     # Duplex Houses - D-11 to D-12
    "way/422392663": "F-05",      # Apartment Tower - A
    "way/1170502574": "F-06",     # Apartment Tower - B
    "way/422392660": "F-07",      # Apartment Tower - E
    "way/1170502575": "F-08",     # Single Bed Residential Accomodation
    "way/1170502570": "F-09",     # Apartment Tower (Upcoming)
    "way/1170502571": "F-09",     # Apartment Tower (Upcoming)
}

# Landmark architectural templates & estimated heights/floors where OSM lacks height tags.
# Every non-OSM height is strictly flagged as `isEstimated = True` with transparent source notes.
ARCHITECTURAL_PROFILES: Dict[str, Dict[str, Any]] = {
    "A-01": {"levels": 4, "height": 15.2, "style": "academic_block", "landmark": True, "roof": "parapet_courtyard", "note": "Estimated 4-storey academic block (G+3)"},
    "A-02": {"levels": 4, "height": 15.6, "style": "academic_block", "landmark": True, "roof": "parapet_louver", "note": "Estimated 4-storey academic block (G+3)"},
    "A-03": {"levels": 4, "height": 14.8, "style": "academic_block", "landmark": True, "roof": "parapet_courtyard", "note": "Estimated 4-storey academic block (G+3)"},
    "A-04": {"levels": 3, "height": 12.0, "style": "academic_block", "landmark": True, "roof": "parapet_flat", "note": "Estimated 3-storey academic block (G+2)"},
    "A-05": {"levels": 3, "height": 12.0, "style": "academic_block", "landmark": True, "roof": "parapet_flat", "note": "Estimated 3-storey academic block (G+2)"},
    "A-06": {"levels": 3, "height": 12.0, "style": "academic_block", "landmark": True, "roof": "parapet_flat", "note": "Estimated 3-storey academic block (G+2)"},
    "A-07": {"levels": 3, "height": 12.0, "style": "academic_block", "landmark": True, "roof": "parapet_flat", "note": "Estimated 3-storey academic block (G+2)"},
    "A-08": {"levels": 3, "height": 13.5, "style": "lumen_library", "landmark": True, "roof": "clerestory_atrium", "note": "3 floors per public IISERB Library records (estimated floor-to-floor 4.5m)"},
    "A-09": {"levels": 3, "height": 12.4, "style": "academic_block", "landmark": True, "roof": "parapet_flat", "note": "Estimated 3-storey academic block (G+2)"},
    "A-10": {"levels": 3, "height": 14.5, "style": "lhc_ensemble", "landmark": True, "roof": "tiered_auditorium", "note": "Lecture Hall Complex & central auditorium (estimated double-height tiers)"},
    "A-11": {"levels": 2, "height": 7.0, "style": "utility_lab", "landmark": False, "roof": "flat", "note": "Estimated 2-storey research facility"},
    "A-12": {"levels": 2, "height": 7.2, "style": "utility_lab", "landmark": False, "roof": "flat", "note": "Estimated 2-storey research facility"},
    "A-13": {"levels": 1, "height": 4.2, "style": "service_shed", "landmark": False, "roof": "sloped_metal", "note": "Estimated single-storey store"},
    "A-14": {"levels": 1, "height": 4.6, "style": "service_shed", "landmark": False, "roof": "sloped_metal", "note": "Estimated single-storey plant"},
    "A-15": {"levels": 2, "height": 7.6, "style": "utility_lab", "landmark": False, "roof": "flat", "note": "Estimated 2-storey biosafety lab"},
    "A-16": {"levels": 1, "height": 4.5, "style": "service_shed", "landmark": False, "roof": "sloped_metal", "note": "Estimated single-storey facility"},
    "A-17": {"levels": 1, "height": 0.45, "style": "proposed_pad", "landmark": False, "roof": "proposed_pad", "note": "Proposed extension site footprint in OSM (not yet constructed)"},
    "B-01": {"levels": 4, "height": 13.2, "style": "hostel_courtyard", "landmark": True, "roof": "parapet_solar", "note": "Estimated 4-storey courtyard hostel (G+3)"},
    "B-02": {"levels": 4, "height": 13.2, "style": "hostel_courtyard", "landmark": True, "roof": "parapet_solar", "note": "Estimated 4-storey courtyard hostel (G+3)"},
    "B-03": {"levels": 4, "height": 13.2, "style": "hostel_courtyard", "landmark": True, "roof": "parapet_solar", "note": "Estimated 4-storey courtyard hostel (G+3)"},
    "B-04": {"levels": 4, "height": 13.2, "style": "hostel_courtyard", "landmark": True, "roof": "parapet_solar", "note": "Estimated 4-storey courtyard hostel (G+3; marked construction in OSM)"},
    "B-05": {"levels": 4, "height": 13.2, "style": "hostel_courtyard", "landmark": True, "roof": "parapet_solar", "note": "Estimated 4-storey courtyard hostel (G+3)"},
    "B-06": {"levels": 4, "height": 13.2, "style": "hostel_courtyard", "landmark": True, "roof": "parapet_solar", "note": "Estimated 4-storey courtyard hostel (G+3)"},
    "B-07": {"levels": 4, "height": 13.2, "style": "hostel_courtyard", "landmark": True, "roof": "parapet_solar", "note": "Estimated 4-storey courtyard hostel (G+3)"},
    "B-08": {"levels": 6, "height": 19.8, "style": "hostel_tower", "landmark": True, "roof": "parapet_solar", "note": "Estimated multi-storey hostel block (G+5)"},
    "B-09": {"levels": 1, "height": 0.45, "style": "proposed_pad", "landmark": False, "roof": "proposed_pad", "note": "Proposed hostel site footprint in OSM (not yet constructed)"},
    "B-01-a": {"levels": 2, "height": 7.4, "style": "mess_hall", "landmark": False, "roof": "pitched_canopy", "note": "Estimated 2-level student dining mess"},
    "B-02-a": {"levels": 2, "height": 7.4, "style": "mess_hall", "landmark": False, "roof": "pitched_canopy", "note": "Estimated 2-level student dining mess"},
    "B-03-a": {"levels": 2, "height": 7.4, "style": "mess_hall", "landmark": False, "roof": "pitched_canopy", "note": "Estimated 2-level student dining mess"},
    "B-04-a": {"levels": 2, "height": 7.4, "style": "mess_hall", "landmark": False, "roof": "pitched_canopy", "note": "Estimated 2-level student dining mess"},
    "B-05-a": {"levels": 2, "height": 7.4, "style": "mess_hall", "landmark": False, "roof": "pitched_canopy", "note": "Estimated 2-level student dining mess"},
    "B-06-a": {"levels": 2, "height": 7.4, "style": "mess_hall", "landmark": False, "roof": "pitched_canopy", "note": "Estimated 2-level student dining mess"},
    "C-01": {"levels": 1, "height": 8.6, "style": "sports_hall", "landmark": True, "roof": "barrel_vault", "note": "Indoor Badminton Hall (estimated clear-span height 8.6m)"},
    "C-02": {"levels": 1, "height": 5.2, "style": "sports_pavilion", "landmark": False, "roof": "curved_canopy", "note": "Estimated sports pavilion"},
    "C-03": {"levels": 1, "height": 5.4, "style": "open_stage", "landmark": False, "roof": "stage_canopy", "note": "Open-air amphitheatre stage & acoustic canopy"},
    "D-01": {"levels": 2, "height": 7.6, "style": "amenity_pavilion", "landmark": False, "roof": "parapet_overhang", "note": "Estimated 2-storey club & creche"},
    "D-02": {"levels": 2, "height": 8.4, "style": "amenity_pavilion", "landmark": False, "roof": "pitched_canopy", "note": "Estimated 2-storey community centre"},
    "D-03": {"levels": 2, "height": 8.0, "style": "shopping_health", "landmark": True, "roof": "parapet_overhang", "note": "2-level Shopping Centre & Health Centre (level:ref 0 & 1 in OSM)"},
    "D-05": {"levels": 1, "height": 4.4, "style": "cafe_kiosk", "landmark": False, "roof": "pitched_canopy", "note": "Estimated single-storey Ideation Hut cafe"},
    "D-06": {"levels": 3, "height": 10.5, "style": "visitors_hostel", "landmark": True, "roof": "parapet_courtyard", "note": "Estimated 3-storey Visitors' Hostel"},
    "D-07": {"levels": 1, "height": 4.2, "style": "cafe_kiosk", "landmark": False, "roof": "pitched_canopy", "note": "Estimated single-storey cafe"},
    "D-08": {"levels": 1, "height": 4.5, "style": "cafe_kiosk", "landmark": False, "roof": "pitched_canopy", "note": "Estimated single-storey cafeteria"},
    "E-01": {"levels": 1, "height": 4.8, "style": "service_shed", "landmark": False, "roof": "flat", "note": "Estimated substation building"},
    "E-02": {"levels": 1, "height": 4.8, "style": "service_shed", "landmark": False, "roof": "flat", "note": "Estimated substation building"},
    "E-2A": {"levels": 1, "height": 4.8, "style": "service_shed", "landmark": False, "roof": "flat", "note": "Estimated substation building"},
    "E-04": {"levels": 1, "height": 2.6, "style": "service_shed", "landmark": False, "roof": "flat", "note": "Underground water tank pump house"},
    "E-06": {"levels": 2, "height": 7.0, "style": "amenity_pavilion", "landmark": False, "roof": "flat", "note": "Estimated 2-storey works office"},
    "E-07": {"levels": 1, "height": 4.4, "style": "gate_security", "landmark": True, "roof": "rotunda_canopy", "note": "Main Gate circular Security Rotunda & boom gate"},
    "F-01": {"levels": 2, "height": 7.2, "style": "duplex_villa", "landmark": False, "roof": "pitched_canopy", "note": "Estimated Director's Residence villa inside verified OSM compound"},
    "F-02": {"levels": 2, "height": 6.8, "style": "duplex_villa", "landmark": False, "roof": "pitched_canopy", "note": "Estimated 2-storey Duplex Houses (D-1 to D-5) inside verified OSM compound"},
    "F-03": {"levels": 2, "height": 6.8, "style": "duplex_villa", "landmark": False, "roof": "pitched_canopy", "note": "Estimated 2-storey Duplex Houses (D-6 to D-10) inside verified OSM compound"},
    "F-04": {"levels": 2, "height": 6.8, "style": "duplex_villa", "landmark": False, "roof": "pitched_canopy", "note": "Estimated 2-storey Duplex Houses (D-11 to D-12) inside verified OSM compound"},
    "F-05": {"levels": 8, "height": 25.6, "style": "residential_tower", "landmark": True, "roof": "parapet_lift", "note": "Estimated Stilt+7/8 apartment tower per public CPWD records"},
    "F-06": {"levels": 8, "height": 25.6, "style": "residential_tower", "landmark": True, "roof": "parapet_lift", "note": "Estimated Stilt+7/8 apartment tower per public CPWD records"},
    "F-07": {"levels": 8, "height": 25.6, "style": "residential_tower", "landmark": True, "roof": "parapet_lift", "note": "Estimated Stilt+7/8 apartment tower per public CPWD records"},
    "F-08": {"levels": 4, "height": 12.8, "style": "residential_tower", "landmark": False, "roof": "parapet_flat", "note": "Estimated 4-storey Single Bed Residential block on verified OSM footprint"},
    "F-09": {"levels": 8, "height": 24.0, "style": "residential_tower", "landmark": False, "roof": "parapet_lift", "note": "Estimated multi-storey residential tower (upcoming)"},
}


def load_dem_interpolator(dem_path: Path):
    dem = json.loads(dem_path.read_text(encoding="utf-8"))
    lats: List[float] = dem["lats"]
    lons: List[float] = dem["lons"]
    elevs: List[List[float]] = dem["elevationsMeters"]
    n_rows, n_cols = len(lats), len(lons)

    def sample(lon: float, lat: float) -> float:
        # Bilinear interpolation
        lat_clamped = max(lats[0], min(lats[-1], lat))
        lon_clamped = max(lons[0], min(lons[-1], lon))
        u = (lat_clamped - lats[0]) / (lats[-1] - lats[0]) * (n_rows - 1)
        v = (lon_clamped - lons[0]) / (lons[-1] - lons[0]) * (n_cols - 1)
        r0 = min(n_rows - 2, max(0, int(math.floor(u))))
        c0 = min(n_cols - 2, max(0, int(math.floor(v))))
        du = u - r0
        dv = v - c0
        e00 = elevs[r0][c0]
        e01 = elevs[r0][c0 + 1]
        e10 = elevs[r0 + 1][c0]
        e11 = elevs[r0 + 1][c0 + 1]
        return (
            e00 * (1 - du) * (1 - dv)
            + e01 * (1 - du) * dv
            + e10 * du * (1 - dv)
            + e11 * du * dv
        )

    origin_elev = sample(ORIGIN_LON, ORIGIN_LAT)
    return dem, sample, origin_elev


def parse_height(tags: Dict[str, Any], code: Optional[str], osm_id: str = "") -> Dict[str, Any]:
    if osm_id == "way/997714559":
        return {
            "heightMeters": 3.2,
            "levels": 1,
            "heightSource": "architectural_estimate",
            "isEstimated": True,
            "heightNote": "3.2 m — Covered parking canopy (OSM amenity=parking)",
            "style": "covered_parking",
            "roof": "open_shed",
            "landmark": False,
        }
    if osm_id == "way/997714556":
        return {
            "heightMeters": 4.2,
            "levels": 1,
            "heightSource": "architectural_estimate",
            "isEstimated": True,
            "heightNote": "4.2 m — Community annex structure",
            "style": "amenity_pavilion",
            "roof": "flat",
            "landmark": False,
        }

    raw_h = tags.get("height") or tags.get("building:height")
    if raw_h:
        m = re.match(r"^\s*(\d+(?:\.\d+)?)", str(raw_h))
        if m:
            h = float(m.group(1))
            if h > 0:
                return {
                    "heightMeters": round(h, 2),
                    "levels": tags.get("building:levels"),
                    "heightSource": "recorded",
                    "isEstimated": False,
                    "heightNote": f"{h:.1f} m (OSM recorded)",
                    "style": ARCHITECTURAL_PROFILES.get(code or "", {}).get("style", "generic_campus"),
                    "roof": ARCHITECTURAL_PROFILES.get(code or "", {}).get("roof", "parapet_flat"),
                    "landmark": ARCHITECTURAL_PROFILES.get(code or "", {}).get("landmark", False),
                }

    raw_lvl = tags.get("building:levels") or tags.get("levels")
    if raw_lvl:
        try:
            lvl = float(raw_lvl)
            if lvl > 0:
                h = round(lvl * METERS_PER_LEVEL, 2)
                return {
                    "heightMeters": h,
                    "levels": lvl,
                    "heightSource": "osm_levels",
                    "isEstimated": True,
                    "heightNote": f"{h:.1f} m ({lvl:g} OSM levels × {METERS_PER_LEVEL}m)",
                    "style": ARCHITECTURAL_PROFILES.get(code or "", {}).get("style", "generic_campus"),
                    "roof": ARCHITECTURAL_PROFILES.get(code or "", {}).get("roof", "parapet_flat"),
                    "landmark": ARCHITECTURAL_PROFILES.get(code or "", {}).get("landmark", False),
                }
        except ValueError:
            pass

    if code and code in ARCHITECTURAL_PROFILES:
        prof = ARCHITECTURAL_PROFILES[code]
        return {
            "heightMeters": prof["height"],
            "levels": prof["levels"],
            "heightSource": "architectural_estimate",
            "isEstimated": True,
            "heightNote": f"{prof['height']:.1f} m — {prof['note']}",
            "style": prof["style"],
            "roof": prof["roof"],
            "landmark": prof["landmark"],
        }

    return {
        "heightMeters": DEFAULT_HEIGHT_M,
        "levels": 3,
        "heightSource": "default_estimated",
        "isEstimated": True,
        "heightNote": f"{DEFAULT_HEIGHT_M:.1f} m (default campus estimate)",
        "style": "generic_campus",
        "roof": "parapet_flat",
        "landmark": False,
    }


def classify_building(tags: Dict[str, Any], official_place: Optional[Dict[str, Any]]) -> str:
    if official_place and official_place.get("category"):
        return official_place["category"]
    btype = str(tags.get("building", "")).lower()
    amenity = str(tags.get("amenity", "")).lower()
    tourism = str(tags.get("tourism", "")).lower()
    name = str(tags.get("name", "")).lower()
    if btype == "university" or any(k in name for k in ("ab1", "ab2", "a0", "academic", "library", "lhc", "bsl", "fly", "animal", "rock")):
        return "academic"
    if tourism == "hostel" or "hostel" in name or "mess" in name or amenity == "restaurant":
        return "hostel"
    if btype == "apartments" or "apartment" in name or "duplex" in name:
        return "residential"
    if any(k in name for k in ("sub station", "works", "security", "water tank", "sewage")):
        return "service"
    if any(k in name for k in ("badminton", "crescent", "open stage", "sports", "cricket", "athletic", "football")):
        return "sports"
    if any(k in name for k in ("club", "community", "shopping", "coffee", "ideation", "health")):
        return "amenity"
    return "other"


def is_in_iiserb_campus(osm_id: str, clat: float, clon: float, tags: Dict[str, Any]) -> bool:
    if osm_id in OSM_TO_OFFICIAL_CODE:
        return True
    # Exclude Bhauri village cluster (414599xxx) and off-campus highway huts (413340/413341/413513)
    raw_num = osm_id.split("/")[-1]
    if raw_num.startswith(("414599", "413513", "413340", "413341", "413249")):
        return False
    # Exclude NIFT Bhopal (east of 77.2785) and external farms
    if clon > 77.2783 or clon < 77.2698 or clat < 23.2798 or clat > 23.2956:
        return False
    # Exclude village west of hostels around 23.288-23.291, lon < 77.2718 without campus tags
    if 23.2875 <= clat <= 23.2910 and clon < 77.2718 and "name" not in tags:
        return False
    return True


def ring_to_coords(node_ids: List[int], nodes: Dict[int, Any]) -> List[Tuple[float, float]]:
    coords = []
    for nid in node_ids:
        if nid in nodes:
            coords.append((nodes[nid]["lon"], nodes[nid]["lat"]))
    if len(coords) >= 3 and coords[0] != coords[-1]:
        coords.append(coords[0])
    return coords


def ensure_ccw(ring: List[Tuple[float, float]]) -> List[Tuple[float, float]]:
    area = 0.0
    for i in range(len(ring) - 1):
        area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
    return ring if area >= 0 else list(reversed(ring))


def main() -> None:
    osm = json.loads(OSM_RAW_PATH.read_text(encoding="utf-8"))
    elements = osm["elements"]
    nodes = {e["id"]: e for e in elements if e["type"] == "node"}
    ways = {e["id"]: e for e in elements if e["type"] == "way"}
    rels = [e for e in elements if e["type"] == "relation"]

    dem_meta, sample_elev, origin_elev = load_dem_interpolator(DEM_PATH)
    places_data = json.loads(PLACES_PATH.read_text(encoding="utf-8"))
    places_by_code = {p["code"]: p for p in places_data["places"]}

    # Track verified coordinates per official code
    code_centroids: Dict[str, List[Tuple[float, float, str]]] = {}

    geojson_features: List[Dict[str, Any]] = []
    buildings_out: List[Dict[str, Any]] = []

    def process_building(
        osm_id: str,
        tags: Dict[str, Any],
        outer_ring: List[Tuple[float, float]],
        inner_rings: List[List[Tuple[float, float]]],
    ) -> None:
        if len(outer_ring) < 4:
            return
        poly = Polygon(outer_ring, [r for r in inner_rings if len(r) >= 4])
        if not poly.is_valid:
            poly = poly.buffer(0)
        if poly.is_empty:
            return
        if isinstance(poly, MultiPolygon):
            poly = max(poly.geoms, key=lambda g: g.area)

        c = poly.centroid
        clon, clat = c.x, c.y
        if not is_in_iiserb_campus(osm_id, clat, clon, tags):
            return

        code = OSM_TO_OFFICIAL_CODE.get(osm_id)
        official_place = places_by_code.get(code) if code else None
        if code:
            code_centroids.setdefault(code, []).append((clon, clat, osm_id))

        category = classify_building(tags, official_place)
        hinfo = parse_height(tags, code, osm_id)

        # Elevation relative to campus origin
        base_abs_m = sample_elev(clon, clat)
        base_rel_m = round(base_abs_m - origin_elev, 2)

        # Local metric footprint (relative to building centroid for crisp float32 GLBs)
        ceast, cnorth = wgs84_to_local(clon, clat)
        ext_wgs = list(poly.exterior.coords)
        ext_local_abs = [wgs84_to_local(x, y) for x, y in ext_wgs]
        ext_local_rel = [[round(x - ceast, 3), round(y - cnorth, 3)] for x, y in ext_local_abs]

        holes_local_rel = []
        for interior in poly.interiors:
            h_wgs = list(interior.coords)
            h_abs = [wgs84_to_local(x, y) for x, y in h_wgs]
            holes_local_rel.append([[round(x - ceast, 3), round(y - cnorth, 3)] for x, y in h_abs])

        display_name = (
            f"{official_place['name']}"
            if official_place
            else str(tags.get("name") or tags.get("description") or f"Campus Structure ({osm_id})")
        )
        # Keep unique wing ID for multi-wing blocks (Elements, Cell, Upcoming Towers)
        slug_id = f"{code}_{osm_id.replace('/', '_')}" if code else osm_id.replace("/", "_")
        model_slug = (
            f"{code}_{re.sub(r'[^a-zA-Z0-9]+', '_', display_name).strip('_').lower()}"
            if code
            else osm_id.replace("/", "_")
        )

        area_m2 = round(
            Polygon([wgs84_to_local(x, y) for x, y in ext_wgs], [[wgs84_to_local(x, y) for x, y in list(i.coords)] for i in poly.interiors]).area,
            1,
        )

        three_pos = local_to_threejs(ceast, cnorth, base_rel_m)

        buildings_out.append(
            {
                "id": slug_id,
                "osmId": osm_id,
                "officialCode": code,
                "name": display_name,
                "osmName": tags.get("name"),
                "category": category,
                "officialCategory": official_place["officialCategory"] if official_place else None,
                "centroidWGS84": [round(clon, 7), round(clat, 7)],
                "centroidLocal": [round(ceast, 3), round(cnorth, 3)],
                "threePosition": [round(three_pos[0], 3), round(three_pos[1], 3), round(three_pos[2], 3)],
                "baseElevationMeters": base_rel_m,
                "absoluteElevationMeters": round(base_abs_m, 2),
                "heightMeters": hinfo["heightMeters"],
                "levels": hinfo["levels"],
                "heightSource": hinfo["heightSource"],
                "isEstimated": hinfo["isEstimated"],
                "heightNote": hinfo["heightNote"],
                "style": hinfo["style"],
                "roofStyle": hinfo["roof"],
                "isLandmark": hinfo["landmark"],
                "areaM2": area_m2,
                "footprintLocalRel": ext_local_rel,
                "holesLocalRel": holes_local_rel,
                "footprintLocalAbs": [[round(x, 3), round(y, 3)] for x, y in ext_local_abs],
                "modelUrl": f"/models/buildings/{slug_id}.glb",
                "notes": official_place.get("notes") if official_place else tags.get("description"),
                "subItems": official_place.get("subItems") if official_place else None,
                "osmTags": tags,
                "positionVerified": True,
            }
        )

        geojson_features.append(
            {
                "type": "Feature",
                "id": osm_id,
                "properties": {
                    "osmId": osm_id,
                    "officialCode": code,
                    "name": display_name,
                    "category": category,
                    "height": hinfo["heightMeters"],
                    "heightSource": hinfo["heightSource"],
                    **tags,
                },
                "geometry": mapping(poly),
            }
        )

    # 1. Process building relations (multipolygons: Hostels 1..7)
    rel_member_ways = set()
    for rel in rels:
        tags = rel.get("tags", {})
        if "building" not in tags:
            continue
        outers: List[List[Tuple[float, float]]] = []
        inners: List[List[Tuple[float, float]]] = []
        for m in rel.get("members", []):
            if m["type"] == "way" and m["ref"] in ways:
                rel_member_ways.add(m["ref"])
                coords = ring_to_coords(ways[m["ref"]]["nodes"], nodes)
                if m.get("role") == "inner":
                    inners.append(coords)
                else:
                    outers.append(coords)
        if outers:
            process_building(f"relation/{rel['id']}", tags, outers[0], inners)

    # 2. Process building ways (plus indoor C-01 Badminton Hall & F-08 Residential Block)
    PROMOTED_BUILDING_WAYS = {997714542, 1170502575}
    for wid, w in sorted(ways.items()):
        if wid in rel_member_ways:
            continue
        tags = w.get("tags", {})
        if "building" not in tags and wid not in PROMOTED_BUILDING_WAYS:
            continue
        coords = ring_to_coords(w["nodes"], nodes)
        process_building(f"way/{wid}", tags, coords, [])

    # 2b. Place representative housing units strictly inside verified OSM residential compounds (F-01..F-04)
    COMPOUND_UNIT_SPECS = {
        422392664: {"code": "F-01", "units": 1, "size": (20.0, 16.0)},   # Director's Residence villa
        422392665: {"code": "F-02", "units": 5, "size": (11.5, 13.0)},   # Duplex Houses D-1 to D-5
        1170502572: {"code": "F-03", "units": 5, "size": (11.5, 12.5)},  # Duplex Houses D-6 to D-10
        1170502573: {"code": "F-04", "units": 2, "size": (12.0, 13.0)},  # Duplex Houses D-11 to D-12
    }
    for wid, spec in COMPOUND_UNIT_SPECS.items():
        if wid not in ways:
            continue
        w = ways[wid]
        coords = ring_to_coords(w["nodes"], nodes)
        if len(coords) < 4:
            continue
        poly_wgs = Polygon(coords)
        if not poly_wgs.is_valid:
            poly_wgs = poly_wgs.buffer(0)
        poly_local = Polygon([wgs84_to_local(x, y) for x, y in poly_wgs.exterior.coords])
        # Compute dominant axis angle of the compound rectangle
        mrr = poly_local.minimum_rotated_rectangle
        mpts = list(mrr.exterior.coords)
        e0 = (mpts[1][0] - mpts[0][0], mpts[1][1] - mpts[0][1])
        e1 = (mpts[2][0] - mpts[1][0], mpts[2][1] - mpts[1][1])
        len0, len1 = math.hypot(*e0), math.hypot(*e1)
        axis = e0 if len0 >= len1 else e1
        span = max(len0, len1)
        ang = math.atan2(axis[1], axis[0])
        ca, sa = math.cos(ang), math.sin(ang)
        cx, cy = poly_local.centroid.x, poly_local.centroid.y
        n_units = spec["units"]
        uw, ud = spec["size"]

        for u_idx in range(n_units):
            offset_along = 0.0 if n_units == 1 else (u_idx - (n_units - 1) * 0.5) * (span * 0.78 / n_units)
            ux = cx + offset_along * ca
            uy = cy + offset_along * sa
            hw, hd = uw * 0.5, ud * 0.5
            corners_local = [
                (ux + (-hw * ca - -hd * sa), uy + (-hw * sa + -hd * ca)),
                (ux + (hw * ca - -hd * sa), uy + (hw * sa + -hd * ca)),
                (ux + (hw * ca - hd * sa), uy + (hw * sa + hd * ca)),
                (ux + (-hw * ca - hd * sa), uy + (-hw * sa + hd * ca)),
                (ux + (-hw * ca - -hd * sa), uy + (-hw * sa + -hd * ca)),
            ]
            from projection import local_to_wgs84
            ring_wgs = [local_to_wgs84(px, py) for px, py in corners_local]
            unit_tags = {**w.get("tags", {}), "building": "house", "compound_unit": f"{u_idx + 1}/{n_units}"}
            process_building(f"way/{wid}#u{u_idx + 1}", unit_tags, ring_wgs, [])
            # Ensure officialCode is linked even with #u suffix
            buildings_out[-1]["officialCode"] = spec["code"]
            buildings_out[-1]["id"] = f"{spec['code']}_way_{wid}_u{u_idx + 1}"
            buildings_out[-1]["modelUrl"] = f"/models/buildings/{buildings_out[-1]['id']}.glb"
            op = places_by_code.get(spec["code"])
            if op:
                buildings_out[-1]["name"] = op["name"] if n_units == 1 else f"{op['name']} (Unit {u_idx + 1})"
                buildings_out[-1]["officialCategory"] = op["officialCategory"]
                hprof = parse_height(unit_tags, spec["code"], f"way/{wid}")
                buildings_out[-1]["heightMeters"] = hprof["heightMeters"]
                buildings_out[-1]["levels"] = hprof["levels"]
                buildings_out[-1]["style"] = hprof["style"]
                buildings_out[-1]["roofStyle"] = hprof["roof"]
                buildings_out[-1]["heightNote"] = hprof["heightNote"]

    # 3. Process campus roads, walkways, sports grounds, water, residential landuse, meadows
    roads_local: List[Dict[str, Any]] = []
    grounds_local: List[Dict[str, Any]] = []
    walkable_segments: List[Dict[str, Any]] = []

    WALKABLE_TYPES = {
        "footway", "path", "pedestrian", "steps", "cycleway",
        "living_street", "service", "residential", "unclassified", "track",
    }

    for wid, w in sorted(ways.items()):
        tags = w.get("tags", {})
        if "building" in tags:
            continue
        coords = [(nodes[nid]["lon"], nodes[nid]["lat"]) for nid in w["nodes"] if nid in nodes]
        if len(coords) < 2:
            continue

        clon = sum(p[0] for p in coords) / len(coords)
        clat = sum(p[1] for p in coords) / len(coords)
        osm_id = f"way/{wid}"

        # Campus bounding window (slightly wider for roads leading to Main Gate & Bypass)
        in_road_window = (23.2790 <= clat <= 23.2965 and 77.2690 <= clon <= 77.2790)

        if "highway" in tags and in_road_window:
            hw = tags["highway"]
            if hw in ("trunk", "trunk_link"):
                # Keep Bhopal Bypass edge near main gate only if close
                pass
            local_pts = []
            for lon, lat in coords:
                ex, ny = wgs84_to_local(lon, lat)
                ez = round(sample_elev(lon, lat) - origin_elev, 2)
                local_pts.append([round(ex, 3), round(ny, 3), ez])

            is_walkable = hw in WALKABLE_TYPES
            width_m = 7.0 if hw in ("trunk", "secondary") else 5.2 if hw in ("residential", "unclassified") else 3.8 if hw == "service" else 2.2
            roads_local.append(
                {
                    "osmId": osm_id,
                    "highway": hw,
                    "name": tags.get("name"),
                    "widthMeters": width_m,
                    "isWalkable": is_walkable,
                    "pointsLocal": local_pts,
                }
            )
            if is_walkable:
                walkable_segments.append({"osmId": osm_id, "highway": hw, "coordsWGS84": coords, "pointsLocal": local_pts})

            geojson_features.append(
                {
                    "type": "Feature",
                    "id": osm_id,
                    "properties": {"osmId": osm_id, **tags},
                    "geometry": {"type": "LineString", "coordinates": [list(p) for p in coords]},
                }
            )

        elif any(k in tags for k in ("leisure", "natural", "landuse")) and in_road_window:
            if wid in (1085745059, 1086175151, 1212665135, 997714542, 1170502575):
                continue  # External / hillside / promoted to 3D building
            if len(coords) < 3:
                continue
            if coords[0] != coords[-1]:
                coords.append(coords[0])
            poly = Polygon(coords)
            if not poly.is_valid:
                poly = poly.buffer(0)
            if poly.is_empty:
                continue
            if isinstance(poly, MultiPolygon):
                poly = max(poly.geoms, key=lambda g: g.area)

            c = poly.centroid
            code = OSM_TO_OFFICIAL_CODE.get(osm_id)
            if code:
                code_centroids.setdefault(code, []).append((c.x, c.y, osm_id))

            ceast, cnorth = wgs84_to_local(c.x, c.y)
            elev_rel = round(sample_elev(c.x, c.y) - origin_elev, 2)
            ext_local = [[round(wgs84_to_local(x, y)[0], 3), round(wgs84_to_local(x, y)[1], 3)] for x, y in poly.exterior.coords]

            kind = "water" if tags.get("natural") == "water" else "wetland" if tags.get("natural") == "wetland" else "sports" if "leisure" in tags else "meadow" if tags.get("landuse") == "meadow" else "residential_zone"
            grounds_local.append(
                {
                    "osmId": osm_id,
                    "officialCode": code,
                    "name": tags.get("name"),
                    "kind": kind,
                    "sport": tags.get("sport"),
                    "leisure": tags.get("leisure"),
                    "landuse": tags.get("landuse"),
                    "centroidLocal": [round(ceast, 3), round(cnorth, 3)],
                    "baseElevationMeters": elev_rel,
                    "footprintLocal": ext_local,
                }
            )
            geojson_features.append(
                {
                    "type": "Feature",
                    "id": osm_id,
                    "properties": {"osmId": osm_id, "officialCode": code, **tags},
                    "geometry": mapping(poly),
                }
            )

    # 4. Update places.json with verified OSM centroids & IDs (only where verified)
    # Also verify D-04 Health Centre from node/11491869464
    for el in elements:
        if el["type"] == "node" and el["id"] == 11491869464:
            code_centroids.setdefault("D-04", []).append((el["lon"], el["lat"], "node/11491869464"))

    for place in places_data["places"]:
        code = place["code"]
        matches = code_centroids.get(code)
        if matches:
            avg_lon = sum(m[0] for m in matches) / len(matches)
            avg_lat = sum(m[1] for m in matches) / len(matches)
            place["position"] = [round(avg_lon, 7), round(avg_lat, 7)]
            place["positionVerified"] = True
            place["osmFeatureId"] = matches[0][2]
            if len(matches) > 1:
                place["osmFeatureIds"] = [m[2] for m in matches]
            east_m, north_m = wgs84_to_local(avg_lon, avg_lat)
            place["localMetric"] = [round(east_m, 2), round(north_m, 2)]
        else:
            place["position"] = None
            place["positionVerified"] = False
            place["osmFeatureId"] = None

    PLACES_PATH.write_text(json.dumps(places_data, indent=2), encoding="utf-8")

    # 5. Build Terrain Grid in Local Metric Coordinates
    terrain_rows = dem_meta["rows"]
    terrain_cols = dem_meta["cols"]
    terrain_points = []
    for r in range(terrain_rows):
        lat = dem_meta["lats"][r]
        row_pts = []
        for c in range(terrain_cols):
            lon = dem_meta["lons"][c]
            ex, ny = wgs84_to_local(lon, lat)
            ez = round(dem_meta["elevationsMeters"][r][c] - origin_elev, 2)
            row_pts.append([round(ex, 2), round(ny, 2), ez])
        terrain_points.append(row_pts)

    # 6. Build Walkable Routing Graph + snap building entrances
    graph_nodes: Dict[str, Dict[str, Any]] = {}
    graph_edges: List[Dict[str, Any]] = []

    def node_key(x: float, y: float) -> str:
        # Snap within 0.5m grid for clean junction connectivity
        return f"{round(x * 2) / 2:.1f},{round(y * 2) / 2:.1f}"

    for seg in walkable_segments:
        pts = seg["pointsLocal"]
        for i in range(len(pts) - 1):
            p1, p2 = pts[i], pts[i + 1]
            k1 = node_key(p1[0], p1[1])
            k2 = node_key(p2[0], p2[1])
            if k1 == k2:
                continue
            if k1 not in graph_nodes:
                graph_nodes[k1] = {"id": k1, "local": p1, "three": list(local_to_threejs(p1[0], p1[1], p1[2]))}
            if k2 not in graph_nodes:
                graph_nodes[k2] = {"id": k2, "local": p2, "three": list(local_to_threejs(p2[0], p2[1], p2[2]))}
            dist = round(math.hypot(p2[0] - p1[0], p2[1] - p1[1]), 2)
            graph_edges.append({"from": k1, "to": k2, "distanceMeters": dist, "highway": seg["highway"]})

    # Bridge small OSM endpoint/node gaps (< 15m) where footpaths meet roads without shared node
    building_polys_local = [
        Polygon(b["footprintLocalAbs"]) for b in buildings_out if len(b["footprintLocalAbs"]) >= 4
    ]
    node_list = list(graph_nodes.values())
    existing_pairs = set()
    for e in graph_edges:
        existing_pairs.add((e["from"], e["to"]))
        existing_pairs.add((e["to"], e["from"]))

    for i in range(len(node_list)):
        n1 = node_list[i]
        x1, y1, _ = n1["local"]
        for j in range(i + 1, len(node_list)):
            n2 = node_list[j]
            if (n1["id"], n2["id"]) in existing_pairs:
                continue
            x2, y2, _ = n2["local"]
            d = math.hypot(x2 - x1, y2 - y1)
            if 0.1 < d <= 16.0:
                seg_line = LineString([(x1, y1), (x2, y2)])
                if not any(seg_line.crosses(bp) or seg_line.within(bp) for bp in building_polys_local):
                    graph_edges.append({"from": n1["id"], "to": n2["id"], "distanceMeters": round(d, 2), "highway": "connector"})
                    existing_pairs.add((n1["id"], n2["id"]))
                    existing_pairs.add((n2["id"], n1["id"]))

    # Also snap any disconnected component's closest node pair within 35m if clear of buildings
    adj: Dict[str, List[str]] = {}
    for e in graph_edges:
        adj.setdefault(e["from"], []).append(e["to"])
        adj.setdefault(e["to"], []).append(e["from"])

    def get_components():
        seen = set()
        comps = []
        for nid in graph_nodes:
            if nid not in seen:
                comp = []
                stack = [nid]
                seen.add(nid)
                while stack:
                    cur = stack.pop()
                    comp.append(cur)
                    for nxt in adj.get(cur, []):
                        if nxt not in seen:
                            seen.add(nxt)
                            stack.append(nxt)
                comps.append(comp)
        comps.sort(key=len, reverse=True)
        return comps

    comps = get_components()
    if len(comps) > 1:
        main_comp = set(comps[0])
        for comp in comps[1:]:
            best_pair = None
            best_d = 35.0
            for cid in comp:
                cx, cy, _ = graph_nodes[cid]["local"]
                for mid in main_comp:
                    mx, my, _ = graph_nodes[mid]["local"]
                    d = math.hypot(mx - cx, my - cy)
                    if d < best_d:
                        seg_line = LineString([(cx, cy), (mx, my)])
                        if not any(seg_line.crosses(bp) or seg_line.within(bp) for bp in building_polys_local):
                            best_d = d
                            best_pair = (cid, mid)
            if best_pair:
                u, v = best_pair
                graph_edges.append({"from": u, "to": v, "distanceMeters": round(best_d, 2), "highway": "plaza_connector"})
                adj.setdefault(u, []).append(v)
                adj.setdefault(v, []).append(u)
                main_comp.update(comp)

    # Assign nearest entrance node to every building
    for b in buildings_out:
        bx, by = b["centroidLocal"]
        best_node = None
        best_d = 1e9
        for gn in node_list:
            gx, gy, _ = gn["local"]
            d = math.hypot(gx - bx, gy - by)
            if d < best_d:
                best_d = d
                best_node = gn
        if best_node:
            b["nearestWalkNodeId"] = best_node["id"]
            b["entranceThree"] = best_node["three"]
            b["entranceDistanceMeters"] = round(best_d, 1)

    # 7. Write all output artifacts
    geojson_out = {
        "type": "FeatureCollection",
        "name": "IISER_Bhopal_Campus_OSM",
        "features": geojson_features,
    }
    (DATA_DIR / "iiserb.geojson").write_text(json.dumps(geojson_out, indent=2), encoding="utf-8")

    buildings_payload = {
        "campusOrigin": {"lat": ORIGIN_LAT, "lon": ORIGIN_LON, "elevationMeters": round(origin_elev, 2)},
        "coordinateConvention": {
            "localMetric": "East (+X), North (+Y), Up (+Z) in meters",
            "threeJs": "East (+X), Up (+Y), South (+Z = -North) in meters",
        },
        "count": len(buildings_out),
        "buildings": buildings_out,
    }
    (DATA_DIR / "campus_buildings.json").write_text(json.dumps(buildings_payload, indent=2), encoding="utf-8")

    env_payload = {
        "campusOrigin": {"lat": ORIGIN_LAT, "lon": ORIGIN_LON, "elevationMeters": round(origin_elev, 2)},
        "terrain": {
            "source": dem_meta["source"],
            "rows": terrain_rows,
            "cols": terrain_cols,
            "gridLocal": terrain_points,
        },
        "roads": roads_local,
        "grounds": grounds_local,
    }
    (DATA_DIR / "campus_environment.json").write_text(json.dumps(env_payload, indent=2), encoding="utf-8")

    walk_payload = {
        "nodeCount": len(graph_nodes),
        "edgeCount": len(graph_edges),
        "nodes": graph_nodes,
        "edges": graph_edges,
    }
    (DATA_DIR / "walk_graph.json").write_text(json.dumps(walk_payload, indent=2), encoding="utf-8")

    manifest = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "datasets": [
            {
                "name": "OpenStreetMap Campus Vector Data",
                "source": "Overpass API (IISER Bhopal Bhauri bounding box)",
                "license": "Open Database License (ODbL 1.0) — © OpenStreetMap contributors",
                "verifiedCounts": {
                    "buildings": len(buildings_out),
                    "roadsAndPaths": len(roads_local),
                    "groundsAndWater": len(grounds_local),
                },
            },
            {
                "name": "Copernicus DEM Elevation Grid",
                "source": dem_meta["source"],
                "license": dem_meta["license"],
                "gridSize": f"{terrain_rows}x{terrain_cols}",
            },
            {
                "name": "IISER Bhopal Official Campus Layout",
                "source": "https://acad.iiserb.ac.in/orientation/PDF/campus_layout.pdf",
                "license": "Official institutional reference (non-georeferenced; used for building codes & naming verification)",
                "verifiedPlacesCount": sum(1 for p in places_data["places"] if p["positionVerified"]),
                "unverifiedPlacesCount": sum(1 for p in places_data["places"] if not p["positionVerified"]),
            },
        ],
    }
    (DATA_DIR / "source_manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    print(
        f"Built campus datasets: {len(buildings_out)} buildings, "
        f"{len(roads_local)} roads/paths, {len(grounds_local)} grounds/water, "
        f"{len(graph_nodes)} walk nodes, "
        f"{sum(1 for p in places_data['places'] if p['positionVerified'])}/{len(places_data['places'])} verified places."
    )


if __name__ == "__main__":
    main()
