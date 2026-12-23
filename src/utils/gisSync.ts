export const GIS_EDITS_STORAGE_KEY = 'iiserb_gis_edits_v1';
export const GIS_EDITS_EVENT = 'iiserb:gis-edits-updated';

export interface GeoJsonFeatureLike {
  type: 'Feature';
  id: string;
  properties: Record<string, any>;
  geometry: {
    type: string;
    coordinates: any;
  };
}

export interface StoredGisEdits {
  edits: Record<string, Record<string, any>>;
  added: GeoJsonFeatureLike[];
}

export interface GeoJsonValidationResult {
  validFeatures: GeoJsonFeatureLike[];
  errors: string[];
  warnings: string[];
}

export interface GeoJsonMergeResult {
  merged: GeoJsonFeatureLike[];
  addedCount: number;
  updatedCount: number;
  skippedVerifiedCount: number;
  changedIds: string[];
}

const VALID_CATEGORIES = new Set([
  'academic',
  'hostel',
  'amenity',
  'sports',
  'residential',
  'service',
  'other',
]);

const VALID_STATUSES = new Set([
  'existing',
  'under_construction',
  'proposed',
  'uncertain',
]);

const VALID_VERIFICATION = new Set(['verified', 'needs_review', 'unresolved']);

export function loadStoredGisEdits(): StoredGisEdits {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { edits: {}, added: [] };
  }
  try {
    const raw = window.localStorage.getItem(GIS_EDITS_STORAGE_KEY);
    if (!raw) return { edits: {}, added: [] };
    const parsed = JSON.parse(raw) as Partial<StoredGisEdits>;
    return {
      edits: parsed.edits && typeof parsed.edits === 'object' ? parsed.edits : {},
      added: Array.isArray(parsed.added) ? parsed.added : [],
    };
  } catch {
    return { edits: {}, added: [] };
  }
}

export function saveStoredGisEdits(next: StoredGisEdits): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  window.localStorage.setItem(GIS_EDITS_STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent(GIS_EDITS_EVENT));
}

export function clearStoredGisEdits(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  window.localStorage.removeItem(GIS_EDITS_STORAGE_KEY);
  window.dispatchEvent(new CustomEvent(GIS_EDITS_EVENT));
}

export function applyGisEditsToGeoJson<T extends GeoJsonFeatureLike>(
  baseFeatures: T[],
  stored: StoredGisEdits = loadStoredGisEdits()
): T[] {
  const seenIds = new Set<string>();
  const patched = baseFeatures.map((f) => {
    seenIds.add(f.id);
    const patch = stored.edits[f.id];
    if (!patch) return f;
    return {
      ...f,
      properties: { ...f.properties, ...patch },
    };
  });

  for (const added of stored.added) {
    if (!added?.id || seenIds.has(added.id)) continue;
    seenIds.add(added.id);
    const patch = stored.edits[added.id];
    patched.push(
      (patch
        ? { ...added, properties: { ...added.properties, ...patch } }
        : added) as T
    );
  }

  return patched;
}

function isValidRing(ring: unknown): ring is number[][] {
  if (!Array.isArray(ring) || ring.length < 4) return false;
  for (const pt of ring) {
    if (!Array.isArray(pt) || pt.length < 2) return false;
    const [lon, lat] = pt;
    if (
      typeof lon !== 'number' ||
      typeof lat !== 'number' ||
      !Number.isFinite(lon) ||
      !Number.isFinite(lat)
    ) {
      return false;
    }
    // Sanity bounds around Bhopal / IISERB region to catch swapped lat/lon
    if (lon < 77.0 || lon > 77.6 || lat < 23.0 || lat > 23.6) {
      return false;
    }
  }
  const first = ring[0];
  const last = ring[ring.length - 1];
  return (
    Math.abs(first[0] - last[0]) < 1e-7 &&
    Math.abs(first[1] - last[1]) < 1e-7
  );
}

export function validateGeoJsonImport(raw: unknown): GeoJsonValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const validFeatures: GeoJsonFeatureLike[] = [];

  if (!raw || typeof raw !== 'object') {
    return { validFeatures, errors: ['Root JSON must be an object.'], warnings };
  }
  const doc = raw as Record<string, any>;
  if (doc.type !== 'FeatureCollection' || !Array.isArray(doc.features)) {
    return {
      validFeatures,
      errors: ['Expected a GeoJSON FeatureCollection with a features array.'],
      warnings,
    };
  }

  const seenIds = new Set<string>();
  doc.features.forEach((feat: any, idx: number) => {
    const id = feat?.id ?? feat?.properties?.id;
    if (typeof id !== 'string' || !id.trim()) {
      errors.push(`Feature[${idx}]: missing string id.`);
      return;
    }
    if (seenIds.has(id)) {
      errors.push(`Feature[${idx}] (${id}): duplicate feature id.`);
      return;
    }

    const geom = feat?.geometry;
    if (!geom || typeof geom !== 'object') {
      errors.push(`Feature ${id}: missing geometry.`);
      return;
    }
    let geomOk = false;
    if (geom.type === 'Polygon' && Array.isArray(geom.coordinates)) {
      geomOk = geom.coordinates.length > 0 && geom.coordinates.every(isValidRing);
    } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
      geomOk =
        geom.coordinates.length > 0 &&
        geom.coordinates.every(
          (poly: unknown) =>
            Array.isArray(poly) && poly.length > 0 && poly.every(isValidRing)
        );
    }
    if (!geomOk) {
      errors.push(
        `Feature ${id}: invalid polygon geometry (check closed rings & lon/lat ordering for Bhopal).`
      );
      return;
    }

    const props = { ...(feat.properties ?? {}) };
    if (props.category && !VALID_CATEGORIES.has(props.category)) {
      warnings.push(`Feature ${id}: unknown category '${props.category}', kept as 'other'.`);
      props.category = 'other';
    }
    if (props.status && !VALID_STATUSES.has(props.status)) {
      warnings.push(`Feature ${id}: unknown status '${props.status}', kept as 'uncertain'.`);
      props.status = 'uncertain';
    }
    if (props.verification_status && !VALID_VERIFICATION.has(props.verification_status)) {
      warnings.push(
        `Feature ${id}: unknown verification_status '${props.verification_status}', kept as 'needs_review'.`
      );
      props.verification_status = 'needs_review';
    }
    if (props.floors != null && (typeof props.floors !== 'number' || props.floors <= 0)) {
      errors.push(`Feature ${id}: floors must be a positive number or null.`);
      return;
    }
    if (props.height_m != null && (typeof props.height_m !== 'number' || props.height_m <= 0)) {
      errors.push(`Feature ${id}: height_m must be a positive number or null.`);
      return;
    }

    seenIds.add(id);
    validFeatures.push({
      type: 'Feature',
      id,
      properties: { ...props, id },
      geometry: geom,
    });
  });

  return { validFeatures, errors, warnings };
}

export function mergeReviewedGeoJson(
  existing: GeoJsonFeatureLike[],
  imported: GeoJsonFeatureLike[],
  overwriteVerified = false
): GeoJsonMergeResult {
  const byId = new Map<string, GeoJsonFeatureLike>();
  for (const f of existing) {
    byId.set(f.id, f);
  }

  let addedCount = 0;
  let updatedCount = 0;
  let skippedVerifiedCount = 0;
  const changedIds: string[] = [];

  for (const imp of imported) {
    const cur = byId.get(imp.id);
    if (!cur) {
      byId.set(imp.id, imp);
      addedCount++;
      changedIds.push(imp.id);
      continue;
    }

    const curProps = cur.properties ?? {};
    const impProps = imp.properties ?? {};
    const isCurVerified =
      curProps.verification_status === 'verified' || curProps.edited_manually === true;

    const propsChanged = JSON.stringify(curProps) !== JSON.stringify(impProps);
    const geomChanged = JSON.stringify(cur.geometry) !== JSON.stringify(imp.geometry);
    if (!propsChanged && !geomChanged) continue;

    if (isCurVerified && !overwriteVerified) {
      skippedVerifiedCount++;
      continue;
    }

    byId.set(imp.id, {
      ...cur,
      properties: { ...curProps, ...impProps },
      geometry: imp.geometry,
    });
    updatedCount++;
    changedIds.push(imp.id);
  }

  return {
    merged: Array.from(byId.values()),
    addedCount,
    updatedCount,
    skippedVerifiedCount,
    changedIds,
  };
}
