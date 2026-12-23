import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  BuildingCategory,
  CampusBuildingData,
  CampusBuildingsDataset,
  CampusEnvironmentDataset,
  PlaceEntry,
  PlacesRegistry,
  WalkGraphDataset,
} from '../types/campus';
import { createTerrainSampler, wgs84ToLocal } from '../utils/coordinates';
import {
  applyGisEditsToGeoJson,
  GIS_EDITS_EVENT,
  GIS_EDITS_STORAGE_KEY,
  loadStoredGisEdits,
} from '../utils/gisSync';
import { buildWalkGraphIndex, type WalkGraphIndex } from '../utils/routing';

export interface SourceManifest {
  generatedAt: string;
  datasets: {
    name: string;
    source: string;
    license: string;
    [key: string]: unknown;
  }[];
}

interface GeoJsonFeature {
  type: 'Feature';
  id: string;
  properties: Record<string, any>;
  geometry: {
    type: string;
    coordinates: any;
  };
}

interface GeoJsonCollection {
  type: 'FeatureCollection';
  features: GeoJsonFeature[];
}

export interface UseCampusDataResult {
  loading: boolean;
  error: string | null;
  buildings: CampusBuildingData[];
  environment: CampusEnvironmentDataset | null;
  places: PlaceEntry[];
  registry: PlacesRegistry | null;
  walkGraphIndex: WalkGraphIndex | null;
  manifest: SourceManifest | null;
  campusBoundaryPoints: [number, number, number][];
  sampleTerrain: (x: number, z: number) => number;
  reload: () => void;
}

const VALID_CATEGORIES = new Set<BuildingCategory>([
  'academic',
  'hostel',
  'amenity',
  'sports',
  'residential',
  'service',
  'other',
]);

function mapCategory(raw: unknown): BuildingCategory {
  if (typeof raw === 'string' && VALID_CATEGORIES.has(raw as BuildingCategory)) {
    return raw as BuildingCategory;
  }
  return 'other';
}

async function fetchJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const base = import.meta.env.BASE_URL || '/';
  const resolved = url.startsWith('/') ? `${base}${url.slice(1)}` : url;
  const res = await fetch(resolved, { signal, cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} loading ${url}`);
  }
  const ct = res.headers.get('content-type')?.toLowerCase() ?? '';
  if (ct.includes('text/html')) {
    throw new Error(`Missing static asset ${url} (SPA fallback returned HTML)`);
  }
  return (await res.json()) as T;
}

export function useCampusData(): UseCampusDataResult {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [buildingsDataset, setBuildingsDataset] = useState<CampusBuildingsDataset | null>(null);
  const [geojsonBuildings, setGeojsonBuildings] = useState<GeoJsonCollection | null>(null);
  const [geojsonBoundary, setGeojsonBoundary] = useState<GeoJsonCollection | null>(null);
  const [landmarkUrls, setLandmarkUrls] = useState<Record<string, string>>({});
  const [environment, setEnvironment] = useState<CampusEnvironmentDataset | null>(null);
  const [registry, setRegistry] = useState<PlacesRegistry | null>(null);
  const [walkGraph, setWalkGraph] = useState<WalkGraphDataset | null>(null);
  const [manifest, setManifest] = useState<SourceManifest | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [gisEditTick, setGisEditTick] = useState(0);

  const reload = useCallback(() => setReloadTick((n) => n + 1), []);

  useEffect(() => {
    const onGisUpdated = () => setGisEditTick((n) => n + 1);
    const onStorage = (e: StorageEvent) => {
      if (e.key === GIS_EDITS_STORAGE_KEY) setGisEditTick((n) => n + 1);
    };
    window.addEventListener(GIS_EDITS_EVENT, onGisUpdated);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(GIS_EDITS_EVENT, onGisUpdated);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    Promise.all([
      fetchJson<CampusBuildingsDataset>('/data/campus_buildings.json', controller.signal),
      fetchJson<CampusEnvironmentDataset>('/data/campus_environment.json', controller.signal),
      fetchJson<PlacesRegistry>('/data/places.json', controller.signal),
      fetchJson<WalkGraphDataset>('/data/walk_graph.json', controller.signal),
      fetchJson<GeoJsonCollection>('/data/buildings.geojson', controller.signal).catch(() => null),
      fetchJson<GeoJsonCollection>('/data/campus_boundary.geojson', controller.signal).catch(() => null),
      fetchJson<{ landmarks?: Array<{ id: string; modelUrl: string }> }>(
        '/models/landmarks/landmark_manifest.json',
        controller.signal
      ).catch(() => null),
      fetchJson<SourceManifest>('/data/source_manifest.json', controller.signal).catch(() => null),
    ])
      .then(([bData, envData, pData, wData, gBld, gBnd, lmData, mData]) => {
        if (controller.signal.aborted) return;
        setBuildingsDataset(bData);
        setEnvironment(envData);
        setRegistry(pData);
        setWalkGraph(wData);
        setGeojsonBuildings(gBld);
        setGeojsonBoundary(gBnd);
        const lmMap: Record<string, string> = {};
        for (const lm of lmData?.landmarks ?? []) {
          if (lm.id && lm.modelUrl) lmMap[lm.id] = lm.modelUrl;
        }
        setLandmarkUrls(lmMap);
        setManifest(mData);
        setLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Failed to load IISER Bhopal campus datasets');
        setLoading(false);
      });

    return () => controller.abort();
  }, [reloadTick]);

  const sampleTerrain = useMemo(
    () => createTerrainSampler(environment?.terrain),
    [environment]
  );

  const buildings = useMemo<CampusBuildingData[]>(() => {
    const legacy = buildingsDataset?.buildings ?? [];
    if (!geojsonBuildings?.features?.length) return legacy;

    const syncedGeoFeatures = applyGisEditsToGeoJson(
      geojsonBuildings.features,
      loadStoredGisEdits()
    );

    const originElev = buildingsDataset?.campusOrigin?.elevationMeters ?? 531.0;
    const merged: CampusBuildingData[] = [];

    // Canonical GeoJSON lookup by feature id
    const geoById = new Map<string, GeoJsonFeature>();
    for (const f of syncedGeoFeatures) {
      geoById.set(f.id, f);
    }

    const includedOsmIds = new Set<string>();
    for (const b of legacy) {
      const gf = b.osmId ? geoById.get(b.osmId) : undefined;
      const gp = gf?.properties;
      if (b.osmId) includedOsmIds.add(b.osmId);

      const isManualEdit = Boolean(gp?.edited_manually);
      const nextLevels =
        isManualEdit && typeof gp?.floors === 'number' ? gp.floors : b.levels;
      const nextHeightMeters =
        isManualEdit && typeof gp?.height_m === 'number' && gp.height_m > 0
          ? gp.height_m
          : isManualEdit && typeof gp?.floors === 'number' && gp.floors > 0
          ? gp.floors * 3.2
          : b.heightMeters;
      const heightChanged = Math.abs(nextHeightMeters - b.heightMeters) > 0.05;

      merged.push({
        ...b,
        name: isManualEdit && gp?.name ? gp.name : b.name,
        officialCode:
          isManualEdit && gp?.official_id !== undefined
            ? gp.official_id
            : b.officialCode,
        category:
          isManualEdit && gp?.category ? mapCategory(gp.category) : b.category,
        levels: nextLevels,
        heightMeters: nextHeightMeters,
        heightNote: heightChanged
          ? `GIS edited height: ${nextHeightMeters.toFixed(1)} m`
          : b.heightNote,
        notes: isManualEdit && gp?.notes !== undefined ? gp.notes : b.notes,
        modelUrl: heightChanged ? '' : (landmarkUrls[b.id] ?? b.modelUrl),
        aliases: gp?.aliases ?? null,
        sourceUrls: b.osmId ? [`https://www.openstreetmap.org/${b.osmId}`] : [],
        status: gp?.status ?? 'existing',
        verificationStatus: gp?.verification_status ?? (b.officialCode ? 'verified' : 'needs_review'),
        positionConfidence: gp?.position_confidence ?? 'high',
        identityConfidence: gp?.identity_confidence ?? (b.officialCode ? 'high' : 'low'),
        geometryConfidence: gp?.geometry_confidence ?? 'medium',
        sourceName: gp?.source ?? 'OpenStreetMap',
      });
    }

    // Append remaining Phase 2 + newly added GIS footprints (inside/crossing campus boundary only)
    for (const f of syncedGeoFeatures) {
      if (includedOsmIds.has(f.id)) continue;
      const p = f.properties ?? {};
      if (p.boundary_status === 'outside' || p.inside_campus_boundary === false) continue;
      const coords =
        f.geometry?.type === 'Polygon'
          ? (f.geometry.coordinates as number[][][])
          : f.geometry?.type === 'MultiPolygon'
          ? (f.geometry.coordinates[0] as number[][][])
          : null;
      if (!coords || !coords[0] || coords[0].length < 3) continue;

      const [lonC, latC] = (p.centroid_wgs84 as [number, number]) ?? [77.27447, 23.28814];
      const [eastC, northC] = wgs84ToLocal(lonC, latC);
      const baseElev = sampleTerrain(eastC, -northC);

      const outerAbs: [number, number][] = coords[0].map(([lon, lat]) => wgs84ToLocal(lon, lat));
      const outerRel: [number, number][] = outerAbs.map(([e, n]) => [e - eastC, n - northC]);
      const holesRel: [number, number][][] = coords.slice(1).map((ring) =>
        ring.map(([lon, lat]) => {
          const [e, n] = wgs84ToLocal(lon, lat);
          return [e - eastC, n - northC];
        })
      );

      const floors = typeof p.floors === 'number' ? p.floors : null;
      const hasRecordedHeight = typeof p.height_m === 'number' && p.height_m > 0;
      const heightMeters = hasRecordedHeight
        ? p.height_m
        : floors
        ? floors * 3.2
        : 6.4; // Provisional 2-storey massing for unverified footprints
      const heightSource = hasRecordedHeight
        ? (p.height_source ?? 'recorded')
        : floors
        ? 'osm_levels'
        : 'default_estimated';

      merged.push({
        id: f.id,
        osmId: f.id,
        officialCode: p.official_id ?? null,
        name: p.name ?? `Unnamed Structure (${f.id})`,
        osmName: p.osm_name ?? null,
        aliases: p.aliases ?? null,
        sourceUrls: [`https://www.openstreetmap.org/${f.id}`],
        category: mapCategory(p.category),
        centroidWGS84: [lonC, latC],
        centroidLocal: [eastC, northC],
        threePosition: [eastC, baseElev, -northC],
        baseElevationMeters: baseElev,
        absoluteElevationMeters: originElev + baseElev,
        heightMeters,
        levels: floors,
        heightSource,
        isEstimated: p.is_estimated ?? true,
        heightNote: hasRecordedHeight
          ? `Height ${heightMeters.toFixed(1)} m (${heightSource})`
          : floors
          ? `${floors} verified floors × 3.2 m`
          : 'Provisional 6.4 m massing (unverified footprint)',
        style: 'provisional',
        roofStyle: 'flat',
        isLandmark: false,
        areaM2: typeof p.area_m2 === 'number' ? p.area_m2 : 100,
        footprintLocalRel: outerRel,
        holesLocalRel: holesRel,
        footprintLocalAbs: outerAbs,
        modelUrl: '',
        osmTags: p.osm_tags ?? {},
        positionVerified: p.verification_status === 'verified',
        status: p.status ?? 'uncertain',
        verificationStatus: p.verification_status ?? 'unresolved',
        positionConfidence: p.position_confidence ?? 'high',
        identityConfidence: p.identity_confidence ?? 'low',
        geometryConfidence: p.geometry_confidence ?? 'medium',
        sourceName: p.source ?? 'OpenStreetMap',
      });
    }

    return merged;
  }, [buildingsDataset, geojsonBuildings, landmarkUrls, sampleTerrain, gisEditTick]);

  const campusBoundaryPoints = useMemo<[number, number, number][]>(() => {
    const feat = geojsonBoundary?.features?.[0];
    if (!feat || feat.geometry?.type !== 'Polygon') return [];
    const ring = feat.geometry.coordinates?.[0] as number[][] | undefined;
    if (!ring) return [];
    return ring.map(([lon, lat]) => {
      const [e, n] = wgs84ToLocal(lon, lat);
      const y = sampleTerrain(e, -n) + 0.6;
      return [e, y, -n];
    });
  }, [geojsonBoundary, sampleTerrain]);

  const places = registry?.places ?? [];
  const walkGraphIndex = useMemo(() => buildWalkGraphIndex(walkGraph), [walkGraph]);

  return {
    loading,
    error,
    buildings,
    environment,
    places,
    registry,
    walkGraphIndex,
    manifest,
    campusBoundaryPoints,
    sampleTerrain,
    reload,
  };
}
