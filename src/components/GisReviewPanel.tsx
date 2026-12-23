import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  HelpCircle,
  Layers,
  MapPin,
  Plus,
  RotateCcw,
  Save,
  Search,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { wgs84ToLocal } from '../utils/coordinates';
import {
  applyGisEditsToGeoJson,
  clearStoredGisEdits,
  loadStoredGisEdits,
  mergeReviewedGeoJson,
  saveStoredGisEdits,
  validateGeoJsonImport,
} from '../utils/gisSync';

type VerificationFilter = 'all' | 'verified' | 'needs_review' | 'unresolved' | 'conflicts' | 'under_construction';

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
  name?: string;
  features: GeoJsonFeature[];
}

interface MetadataSummary {
  summary: Record<string, any>;
  unmapped_phase1_buildings: Array<{
    unique_id: string;
    official_name: string;
    category: string;
    status: string;
    missing_information: string;
  }>;
  attribution: Record<string, string>;
}

function ringToSvgPath(ring: number[][]): string {
  if (!ring || ring.length === 0) return '';
  return (
    ring
      .map(([lon, lat], i) => {
        const [e, n] = wgs84_to_svg(lon, lat);
        return `${i === 0 ? 'M' : 'L'}${e.toFixed(2)},${n.toFixed(2)}`;
      })
      .join(' ') + ' Z'
  );
}

function wgs84_to_svg(lon: number, lat: number): [number, number] {
  const [east, north] = wgs84ToLocal(lon, lat);
  return [east, -north]; // SVG Y increases downward
}

function geometryToSvgPath(geom: { type: string; coordinates: any }): string {
  if (geom.type === 'Polygon') {
    return (geom.coordinates as number[][][]).map(ringToSvgPath).join(' ');
  }
  if (geom.type === 'MultiPolygon') {
    return (geom.coordinates as number[][][][])
      .map((poly) => poly.map(ringToSvgPath).join(' '))
      .join(' ');
  }
  if (geom.type === 'LineString') {
    const coords = geom.coordinates as number[][];
    return coords
      .map(([lon, lat], i) => {
        const [e, n] = wgs84_to_svg(lon, lat);
        return `${i === 0 ? 'M' : 'L'}${e.toFixed(2)},${n.toFixed(2)}`;
      })
      .join(' ');
  }
  return '';
}

function getBuildingColor(props: Record<string, any>): { fill: string; stroke: string } {
  if (Array.isArray(props.conflicts) && props.conflicts.length > 0) {
    return { fill: 'rgba(245, 158, 11, 0.45)', stroke: '#d97706' };
  }
  if (props.status === 'under_construction') {
    return { fill: 'rgba(59, 130, 246, 0.45)', stroke: '#2563eb' };
  }
  if (props.verification_status === 'verified') {
    return { fill: 'rgba(16, 185, 129, 0.42)', stroke: '#059669' };
  }
  if (props.verification_status === 'needs_review') {
    return { fill: 'rgba(245, 158, 11, 0.35)', stroke: '#d97706' };
  }
  return { fill: 'rgba(244, 63, 94, 0.35)', stroke: '#e11d48' };
}

export function GisReviewPanel() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [boundary, setBoundary] = useState<GeoJsonCollection | null>(null);
  const [buildings, setBuildings] = useState<GeoJsonFeature[]>([]);
  const [roads, setRoads] = useState<GeoJsonFeature[]>([]);
  const [walkways, setWalkways] = useState<GeoJsonFeature[]>([]);
  const [grounds, setGrounds] = useState<GeoJsonFeature[]>([]);
  const [metadata, setMetadata] = useState<MetadataSummary | null>(null);

  const [filter, setFilter] = useState<VerificationFilter>('all');
  const [search, setSearch] = useState('');
  const [showBoundary, setShowBoundary] = useState(true);
  const [showRoads, setShowRoads] = useState(true);
  const [showWalkways, setShowWalkways] = useState(true);
  const [showGrounds, setShowGrounds] = useState(true);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [mobilePane, setMobilePane] = useState<'list' | 'map' | 'inspector'>('map');

  // Pan & Zoom in SVG local meters
  const [viewBox, setViewBox] = useState({ x: -850, y: -950, w: 1900, h: 1900 });
  const [dragging, setDragging] = useState<{ startX: number; startY: number; vbX: number; vbY: number } | null>(null);

  // Edit form state
  const [editDraft, setEditDraft] = useState<Record<string, any> | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [overwriteVerifiedOnImport, setOverwriteVerifiedOnImport] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // New building form state
  const [newStruct, setNewStruct] = useState({
    official_id: '',
    name: '',
    category: 'academic',
    status: 'existing',
    floors: '2',
    lon: '77.27447',
    lat: '23.28814',
    widthM: '24',
    depthM: '16',
    source: 'Authorized Campus Plan / Survey',
  });

  useEffect(() => {
    let cancelled = false;
    async function loadAll() {
      try {
        setLoading(true);
        const base = import.meta.env.BASE_URL || '/';
        const [bRes, bldRes, rRes, wRes, gRes, mRes] = await Promise.all([
          fetch(`${base}data/campus_boundary.geojson`),
          fetch(`${base}data/buildings.geojson`),
          fetch(`${base}data/roads.geojson`),
          fetch(`${base}data/walkways.geojson`),
          fetch(`${base}data/grounds.geojson`),
          fetch(`${base}data/building_metadata.json`),
        ]);
        if (!bRes.ok || !bldRes.ok || !rRes.ok || !wRes.ok || !gRes.ok || !mRes.ok) {
          throw new Error('Failed to load one or more Phase 2 GIS GeoJSON files.');
        }
        const [bJson, bldJson, rJson, wJson, gJson, mJson] = await Promise.all([
          bRes.json(),
          bldRes.json(),
          rRes.json(),
          wRes.json(),
          gRes.json(),
          mRes.json(),
        ]);
        if (cancelled) return;

        // Apply any saved local edits via canonical gisSync helper
        const loadedBuildings = applyGisEditsToGeoJson(
          (bldJson.features ?? []) as GeoJsonFeature[],
          loadStoredGisEdits()
        );

        setBoundary(bJson);
        setBuildings(loadedBuildings);
        setRoads(rJson.features ?? []);
        setWalkways(wJson.features ?? []);
        setGrounds(gJson.features ?? []);
        setMetadata(mJson);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load GIS data');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadAll();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredBuildings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return buildings.filter((f) => {
      const p = f.properties;
      if (filter === 'verified' && p.verification_status !== 'verified') return false;
      if (filter === 'needs_review' && p.verification_status !== 'needs_review') return false;
      if (filter === 'unresolved' && p.verification_status !== 'unresolved') return false;
      if (filter === 'conflicts' && (!Array.isArray(p.conflicts) || p.conflicts.length === 0)) return false;
      if (filter === 'under_construction' && p.status !== 'under_construction') return false;
      if (q) {
        const hay = `${p.id} ${p.official_id ?? ''} ${p.name ?? ''} ${p.osm_name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [buildings, filter, search]);

  const selectedFeature = useMemo(
    () => buildings.find((b) => b.id === selectedId) ?? null,
    [buildings, selectedId]
  );

  useEffect(() => {
    if (selectedFeature) {
      setEditDraft({
        official_id: selectedFeature.properties.official_id ?? '',
        name: selectedFeature.properties.name ?? '',
        category: selectedFeature.properties.category ?? 'other',
        status: selectedFeature.properties.status ?? 'uncertain',
        verification_status: selectedFeature.properties.verification_status ?? 'unresolved',
        floors: selectedFeature.properties.floors ?? '',
        height_m: selectedFeature.properties.height_m ?? '',
        source: selectedFeature.properties.source ?? 'OpenStreetMap',
        notes: selectedFeature.properties.notes ?? '',
      });
    } else {
      setEditDraft(null);
    }
  }, [selectedFeature]);

  const handleSaveEdit = useCallback(() => {
    if (!selectedFeature || !editDraft) return;
    const patch = {
      official_id: editDraft.official_id.trim() || null,
      name: editDraft.name.trim() || selectedFeature.properties.name,
      category: editDraft.category,
      status: editDraft.status,
      verification_status: editDraft.verification_status,
      floors: editDraft.floors === '' ? null : Number(editDraft.floors),
      height_m: editDraft.height_m === '' ? null : Number(editDraft.height_m),
      source: editDraft.source.trim() || 'OpenStreetMap',
      notes: editDraft.notes.trim() || null,
      is_unnamed: false,
      edited_manually: true,
    };

    setBuildings((prev) =>
      prev.map((f) => (f.id === selectedFeature.id ? { ...f, properties: { ...f.properties, ...patch } } : f))
    );

    const saved = loadStoredGisEdits();
    saved.edits[selectedFeature.id] = { ...(saved.edits[selectedFeature.id] || {}), ...patch };
    saveStoredGisEdits(saved);
    setSaveNotice('Saved & synced to 3D Campus');
    setTimeout(() => setSaveNotice(null), 2800);
  }, [selectedFeature, editDraft]);

  const handleAddStructure = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const lon = parseFloat(newStruct.lon);
      const lat = parseFloat(newStruct.lat);
      const wM = Math.max(2, parseFloat(newStruct.widthM) || 20);
      const dM = Math.max(2, parseFloat(newStruct.depthM) || 15);
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;

      // Convert half-extents in meters to approx deg offsets at 23.288° N
      const dLon = (wM / 2) / 102180;
      const dLat = (dM / 2) / 110748;
      const ring = [
        [lon - dLon, lat - dLat],
        [lon + dLon, lat - dLat],
        [lon + dLon, lat + dLat],
        [lon - dLon, lat + dLat],
        [lon - dLon, lat - dLat],
      ];

      const id = `manual_${Date.now()}`;
      const [eastM, northM] = wgs84ToLocal(lon, lat);
      const feat: GeoJsonFeature = {
        type: 'Feature',
        id,
        properties: {
          id,
          official_id: newStruct.official_id.trim() || null,
          name: newStruct.name.trim() || `New Structure (${id})`,
          category: newStruct.category,
          status: newStruct.status,
          verification_status: 'needs_review',
          inside_campus_boundary: true,
          area_m2: Math.round(wM * dM * 100) / 100,
          floors: newStruct.floors ? Number(newStruct.floors) : null,
          height_m: newStruct.floors ? Number(newStruct.floors) * 3.2 : null,
          height_source: 'architectural_estimate',
          is_estimated: true,
          centroid_wgs84: [lon, lat],
          centroid_local_m: [Math.round(eastM * 100) / 100, Math.round(northM * 100) / 100],
          source: newStruct.source.trim() || 'Authorized Plan',
          verified_date: '2026-12-22',
          is_unnamed: false,
          conflicts: [],
        },
        geometry: { type: 'Polygon', coordinates: [ring] },
      };

      setBuildings((prev) => [...prev, feat]);
      const saved = loadStoredGisEdits();
      saved.added = [...saved.added, feat];
      saveStoredGisEdits(saved);

      setSaveNotice('Added structure & synced to 3D Campus');
      setTimeout(() => setSaveNotice(null), 2800);
      setSelectedId(id);
      setShowAddForm(false);
    },
    [newStruct]
  );

  const handleExportGeoJson = useCallback(() => {
    const doc = {
      type: 'FeatureCollection',
      name: 'IISER Bhopal Buildings (Reviewed)',
      crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:OGC:1.3:CRS84' } },
      features: buildings,
    };
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/geo+json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'buildings_reviewed.geojson';
    a.click();
    URL.revokeObjectURL(url);
  }, [buildings]);

  const handleImportGeoJson = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        const raw = JSON.parse(text);
        const validation = validateGeoJsonImport(raw);
        if (validation.errors.length > 0 && validation.validFeatures.length === 0) {
          setSaveNotice(`Import rejected: ${validation.errors[0]}`);
          setTimeout(() => setSaveNotice(null), 4500);
          return;
        }
        const mergeRes = mergeReviewedGeoJson(
          buildings,
          validation.validFeatures,
          overwriteVerifiedOnImport
        );
        setBuildings(mergeRes.merged as GeoJsonFeature[]);

        // Persist diff into localStorage and notify 3D scene
        const saved = loadStoredGisEdits();
        const existingIds = new Set(buildings.map((b) => b.id));
        const byId = new Map(mergeRes.merged.map((m) => [m.id, m]));
        for (const id of mergeRes.changedIds) {
          const m = byId.get(id);
          if (!m) continue;
          if (!existingIds.has(id)) {
            saved.added.push(m);
          } else {
            saved.edits[id] = { ...(saved.edits[id] || {}), ...m.properties, edited_manually: true };
          }
        }
        saveStoredGisEdits(saved);

        setSaveNotice(
          `Imported: +${mergeRes.addedCount} added, ${mergeRes.updatedCount} updated, ${mergeRes.skippedVerifiedCount} verified kept`
        );
        setTimeout(() => setSaveNotice(null), 4500);
      } catch (err) {
        setSaveNotice(err instanceof Error ? `Import error: ${err.message}` : 'Invalid GeoJSON file');
        setTimeout(() => setSaveNotice(null), 4000);
      }
    },
    [buildings, overwriteVerifiedOnImport]
  );

  const handleResetEdits = useCallback(() => {
    clearStoredGisEdits();
    window.location.reload();
  }, []);

  const zoom = useCallback((factor: number) => {
    setViewBox((vb) => {
      const nw = vb.w * factor;
      const nh = vb.h * factor;
      return {
        x: vb.x + (vb.w - nw) / 2,
        y: vb.y + (vb.h - nh) / 2,
        w: nw,
        h: nh,
      };
    });
  }, []);

  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-100 pt-16 text-sm text-slate-600">
        Loading Phase 2 GIS GeoJSON layers...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-100 pt-16 text-sm text-rose-600">
        {error}
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col bg-slate-100 pt-16 lg:flex-row">
      {/* Mobile & Tablet (< lg) Pane Switcher */}
      <div className="flex items-center gap-1 border-b border-slate-200 bg-white px-3 py-2 lg:hidden">
        {(
          [
            ['list', `Buildings (${filteredBuildings.length})`],
            ['map', '2D Map'],
            ['inspector', showAddForm ? 'Add Structure' : 'Inspector'],
          ] as const
        ).map(([paneId, label]) => (
          <button
            key={paneId}
            type="button"
            disabled={paneId === 'inspector' && !selectedFeature && !showAddForm}
            onClick={() => setMobilePane(paneId)}
            className={`min-h-[44px] flex-1 rounded-lg px-2 py-1 text-xs font-medium transition cursor-pointer disabled:opacity-40 ${
              mobilePane === paneId
                ? 'bg-[#0f4a7e] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Left: Controls & Building List */}
      <aside
        className={`${
          mobilePane === 'list' ? 'flex flex-1 min-h-0' : 'hidden'
        } w-full flex-col border-b border-slate-200 bg-white lg:flex lg:h-full lg:w-88 lg:flex-initial lg:border-b-0 lg:border-r xl:w-96`}
      >
        <div className="border-b border-slate-200 p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              Phase 2 · 2D GIS Review
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setShowAddForm((v) => !v);
                  setMobilePane('inspector');
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="h-3 w-3" /> Add
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".geojson,.json,application/geo+json,application/json"
                onChange={handleImportGeoJson}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Import & merge reviewed GeoJSON (preserves verified buildings by default)"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Upload className="h-3 w-3" /> Import
              </button>
              <button
                type="button"
                onClick={handleExportGeoJson}
                title="Export reviewed buildings.geojson"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="h-3 w-3" /> Export
              </button>
              <button
                type="button"
                onClick={handleResetEdits}
                title="Reset local edits"
                className="rounded-lg border border-slate-200 p-1 text-slate-500 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            </div>
          </div>

          <label className="flex items-center gap-1.5 text-[10px] text-slate-500 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={overwriteVerifiedOnImport}
              onChange={(e) => setOverwriteVerifiedOnImport(e.target.checked)}
              className="h-3 w-3 rounded border-slate-300"
            />
            <span>Allow GeoJSON import to overwrite already-verified records</span>
          </label>

          {saveNotice && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-800">
              {saveNotice}
            </div>
          )}

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by ID, name, OSM way..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 outline-none focus:border-slate-400 focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                ['all', `All (${buildings.length})`],
                ['verified', 'Verified'],
                ['needs_review', 'Review'],
                ['unresolved', 'Unnamed'],
                ['conflicts', 'Conflicts'],
                ['under_construction', 'Under Const.'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition cursor-pointer ${
                  filter === k
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1 font-medium text-slate-700">
              <Layers className="h-3 w-3" /> Layers:
            </span>
            {[
              ['Boundary', showBoundary, setShowBoundary],
              ['Roads', showRoads, setShowRoads],
              ['Paths', showWalkways, setShowWalkways],
              ['Grounds', showGrounds, setShowGrounds],
            ].map(([lbl, val, setter]) => (
              <label key={lbl as string} className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={val as boolean}
                  onChange={(e) => (setter as (v: boolean) => void)(e.target.checked)}
                />
                {lbl as string}
              </label>
            ))}
          </div>
        </div>

        {/* Building list */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {filteredBuildings.map((f) => {
            const p = f.properties;
            const active = f.id === selectedId;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedId(f.id)}
                className={`flex w-full items-start justify-between gap-2 px-3 py-2 text-left transition cursor-pointer ${
                  active ? 'bg-amber-50/80' : 'hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    {p.official_id && (
                      <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                        {p.official_id}
                      </span>
                    )}
                    <span className="truncate text-xs font-medium text-slate-800">{p.name}</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[10px] text-slate-500">
                    <span>{p.id}</span>
                    <span>·</span>
                    <span>{p.area_m2} m²</span>
                    <span>·</span>
                    <span>{p.source}</span>
                  </div>
                </div>
                <span className="shrink-0 pt-0.5">
                  {p.conflicts?.length > 0 ? (
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                  ) : p.verification_status === 'verified' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <HelpCircle className="h-3.5 w-3.5 text-rose-500" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Center: Interactive 2D SVG Map */}
      <div
        className={`${
          mobilePane === 'map' ? 'flex flex-1 min-h-0' : 'hidden'
        } relative overflow-hidden bg-[#f4f2ed] lg:flex lg:flex-1`}
      >
        <svg
          className="h-full w-full cursor-grab active:cursor-grabbing select-none"
          viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`}
          onMouseDown={(e) =>
            setDragging({ startX: e.clientX, startY: e.clientY, vbX: viewBox.x, vbY: viewBox.y })
          }
          onMouseMove={(e) => {
            if (!dragging) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const dx = ((e.clientX - dragging.startX) / rect.width) * viewBox.w;
            const dy = ((e.clientY - dragging.startY) / rect.height) * viewBox.h;
            setViewBox((vb) => ({ ...vb, x: dragging.vbX - dx, y: dragging.vbY - dy }));
          }}
          onMouseUp={() => setDragging(null)}
          onMouseLeave={() => setDragging(null)}
          onWheel={(e) => {
            e.preventDefault();
            zoom(e.deltaY > 0 ? 1.15 : 0.87);
          }}
        >
          {/* Origin crosshair (23.28814, 77.27447) */}
          <line x1="-1500" y1="0" x2="1500" y2="0" stroke="rgba(100,116,139,0.18)" strokeWidth="1" />
          <line x1="0" y1="-1500" x2="0" y2="1500" stroke="rgba(100,116,139,0.18)" strokeWidth="1" />

          {/* Grounds & Water */}
          {showGrounds &&
            grounds.map((g) => (
              <path
                key={g.id}
                d={geometryToSvgPath(g.geometry)}
                fill={
                  g.properties.kind === 'water'
                    ? 'rgba(56, 189, 248, 0.35)'
                    : g.properties.kind === 'sports'
                    ? 'rgba(34, 197, 94, 0.22)'
                    : 'rgba(148, 163, 184, 0.14)'
                }
                stroke="rgba(100, 116, 139, 0.35)"
                strokeWidth="1.5"
              />
            ))}

          {/* Campus Boundary */}
          {showBoundary &&
            boundary?.features.map((b) => (
              <path
                key={b.id}
                d={geometryToSvgPath(b.geometry)}
                fill="none"
                stroke="#0f172a"
                strokeWidth="3"
                strokeDasharray="10 6"
              />
            ))}

          {/* Roads */}
          {showRoads &&
            roads.map((r) => (
              <path
                key={r.id}
                d={geometryToSvgPath(r.geometry)}
                fill="none"
                stroke="#64748b"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
            ))}

          {/* Walkways */}
          {showWalkways &&
            walkways.map((w) => (
              <path
                key={w.id}
                d={geometryToSvgPath(w.geometry)}
                fill="none"
                stroke="#d97706"
                strokeWidth="1.8"
                strokeDasharray="4 3"
              />
            ))}

          {/* Buildings */}
          {filteredBuildings.map((f) => {
            const { fill, stroke } = getBuildingColor(f.properties);
            const isSelected = f.id === selectedId;
            return (
              <path
                key={f.id}
                d={geometryToSvgPath(f.geometry)}
                fill={fill}
                stroke={isSelected ? '#0f172a' : stroke}
                strokeWidth={isSelected ? 3.5 : 1.5}
                className="cursor-pointer transition-opacity hover:opacity-80"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedId(f.id);
                  setMobilePane('inspector');
                }}
              />
            );
          })}
        </svg>

        {/* Map Controls & Legend */}
        <div className="absolute right-3 top-3 flex flex-col gap-1.5">
          <button
            type="button"
            aria-label="Zoom in 2D map"
            onClick={() => zoom(0.8)}
            className="flex h-11 w-11 lg:h-9 lg:w-9 items-center justify-center rounded-lg border border-slate-200 bg-white/90 shadow-sm hover:bg-white cursor-pointer"
          >
            <ZoomIn className="h-4 w-4 text-slate-700" />
          </button>
          <button
            type="button"
            aria-label="Zoom out 2D map"
            onClick={() => zoom(1.25)}
            className="flex h-11 w-11 lg:h-9 lg:w-9 items-center justify-center rounded-lg border border-slate-200 bg-white/90 shadow-sm hover:bg-white cursor-pointer"
          >
            <ZoomOut className="h-4 w-4 text-slate-700" />
          </button>
          <button
            type="button"
            aria-label="Reset 2D map view"
            onClick={() => setViewBox({ x: -850, y: -950, w: 1900, h: 1900 })}
            className="min-h-[36px] rounded-lg border border-slate-200 bg-white/90 px-2 py-1 text-[11px] font-medium text-slate-700 shadow-sm hover:bg-white cursor-pointer"
          >
            Reset
          </button>
        </div>

        <div className="pointer-events-none absolute bottom-3 left-3 rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-[11px] text-slate-700 shadow-sm backdrop-blur-sm">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/60 border border-emerald-700" /> Verified
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-500/60 border border-amber-700" /> Needs Review / Conflict
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-500/60 border border-rose-700" /> Unnamed / Unresolved
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-blue-500/60 border border-blue-700" /> Under Construction
            </span>
          </div>
          <div className="mt-1 text-[10px] text-slate-500">
            © OpenStreetMap contributors (ODbL 1.0) · Origin: 23.28814°N, 77.27447°E · EPSG:32643
          </div>
        </div>
      </div>

      {/* Right: Inspector & Editable Correction Form OR Add New Structure */}
      {(selectedFeature || showAddForm) && (
        <aside
          className={`${
            mobilePane === 'inspector' ? 'block flex-1 min-h-0' : 'hidden'
          } w-full overflow-y-auto border-t border-slate-200 bg-white p-3.5 lg:block lg:h-full lg:w-88 lg:flex-initial lg:border-l lg:border-t-0 xl:w-96`}
        >
          {showAddForm ? (
            <form onSubmit={handleAddStructure} className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                  Add Verified Structure
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="block">
                  <span className="text-[11px] text-slate-500">Official ID</span>
                  <input
                    className="mt-0.5 w-full rounded border border-slate-200 px-2 py-1"
                    value={newStruct.official_id}
                    onChange={(e) => setNewStruct({ ...newStruct, official_id: e.target.value })}
                    placeholder="e.g. D-04"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-500">Status</span>
                  <select
                    className="mt-0.5 w-full rounded border border-slate-200 px-2 py-1"
                    value={newStruct.status}
                    onChange={(e) => setNewStruct({ ...newStruct, status: e.target.value })}
                  >
                    <option value="existing">existing</option>
                    <option value="under_construction">under_construction</option>
                    <option value="proposed">proposed</option>
                    <option value="uncertain">uncertain</option>
                  </select>
                </label>
              </div>
              <label className="block text-xs">
                <span className="text-[11px] text-slate-500">Building Name</span>
                <input
                  required
                  className="mt-0.5 w-full rounded border border-slate-200 px-2 py-1"
                  value={newStruct.name}
                  onChange={(e) => setNewStruct({ ...newStruct, name: e.target.value })}
                  placeholder="e.g. New Health Centre"
                />
              </label>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="block">
                  <span className="text-[11px] text-slate-500">Longitude (WGS84)</span>
                  <input
                    required
                    className="mt-0.5 w-full rounded border border-slate-200 px-2 py-1 font-mono"
                    value={newStruct.lon}
                    onChange={(e) => setNewStruct({ ...newStruct, lon: e.target.value })}
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-500">Latitude (WGS84)</span>
                  <input
                    required
                    className="mt-0.5 w-full rounded border border-slate-200 px-2 py-1 font-mono"
                    value={newStruct.lat}
                    onChange={(e) => setNewStruct({ ...newStruct, lat: e.target.value })}
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-500">Width (m)</span>
                  <input
                    className="mt-0.5 w-full rounded border border-slate-200 px-2 py-1 font-mono"
                    value={newStruct.widthM}
                    onChange={(e) => setNewStruct({ ...newStruct, widthM: e.target.value })}
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-500">Depth (m)</span>
                  <input
                    className="mt-0.5 w-full rounded border border-slate-200 px-2 py-1 font-mono"
                    value={newStruct.depthM}
                    onChange={(e) => setNewStruct({ ...newStruct, depthM: e.target.value })}
                  />
                </label>
              </div>
              <label className="block text-xs">
                <span className="text-[11px] text-slate-500">Source Attribution</span>
                <input
                  required
                  className="mt-0.5 w-full rounded border border-slate-200 px-2 py-1"
                  value={newStruct.source}
                  onChange={(e) => setNewStruct({ ...newStruct, source: e.target.value })}
                />
              </label>
              <button
                type="submit"
                className="w-full rounded-lg bg-slate-900 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
              >
                Add Structure to GIS Layer
              </button>
            </form>
          ) : (
            selectedFeature &&
            editDraft && (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-[10px] text-slate-500">{selectedFeature.id}</span>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {selectedFeature.properties.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="text-xs text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                {selectedFeature.properties.conflicts?.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-800">
                    <div className="font-semibold">Conflicts / Notes:</div>
                    <ul className="mt-1 list-disc pl-4">
                      {selectedFeature.properties.conflicts.map((c: string, i: number) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-600 space-y-1 font-mono">
                  <div className="flex items-center gap-1 font-sans font-medium text-slate-700">
                    <MapPin className="h-3 w-3" /> Coordinates & Metrics
                  </div>
                  <div>Area: {selectedFeature.properties.area_m2} m²</div>
                  {selectedFeature.properties.centroid_wgs84 && (
                    <div>
                      WGS84: {selectedFeature.properties.centroid_wgs84[1]},{' '}
                      {selectedFeature.properties.centroid_wgs84[0]}
                    </div>
                  )}
                  {selectedFeature.properties.centroid_epsg32643 && (
                    <div>
                      EPSG:32643: E {selectedFeature.properties.centroid_epsg32643[0]}m, N{' '}
                      {selectedFeature.properties.centroid_epsg32643[1]}m
                    </div>
                  )}
                  <div>Source: {selectedFeature.properties.source}</div>
                </div>

                <div className="space-y-2 border-t border-slate-100 pt-2.5 text-xs">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    Editable Correction Form
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[11px] text-slate-500">Official ID</span>
                      <input
                        className="mt-0.5 w-full rounded border border-slate-200 px-2 py-1"
                        value={editDraft.official_id}
                        onChange={(e) => setEditDraft({ ...editDraft, official_id: e.target.value })}
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-slate-500">Verification</span>
                      <select
                        className="mt-0.5 w-full rounded border border-slate-200 px-2 py-1"
                        value={editDraft.verification_status}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, verification_status: e.target.value })
                        }
                      >
                        <option value="verified">verified</option>
                        <option value="needs_review">needs_review</option>
                        <option value="unresolved">unresolved</option>
                      </select>
                    </label>
                  </div>
                  <label className="block">
                    <span className="text-[11px] text-slate-500">Name</span>
                    <input
                      className="mt-0.5 w-full rounded border border-slate-200 px-2 py-1"
                      value={editDraft.name}
                      onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                    />
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="block">
                      <span className="text-[11px] text-slate-500">Status</span>
                      <select
                        className="mt-0.5 w-full rounded border border-slate-200 px-1.5 py-1 text-[11px]"
                        value={editDraft.status}
                        onChange={(e) => setEditDraft({ ...editDraft, status: e.target.value })}
                      >
                        <option value="existing">existing</option>
                        <option value="under_construction">under_construction</option>
                        <option value="proposed">proposed</option>
                        <option value="uncertain">uncertain</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-slate-500">Floors</span>
                      <input
                        type="number"
                        className="mt-0.5 w-full rounded border border-slate-200 px-2 py-1"
                        value={editDraft.floors}
                        onChange={(e) => setEditDraft({ ...editDraft, floors: e.target.value })}
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-slate-500">Height (m)</span>
                      <input
                        type="number"
                        step="0.1"
                        className="mt-0.5 w-full rounded border border-slate-200 px-2 py-1"
                        value={editDraft.height_m}
                        onChange={(e) => setEditDraft({ ...editDraft, height_m: e.target.value })}
                      />
                    </label>
                  </div>
                  <label className="block">
                    <span className="text-[11px] text-slate-500">Notes</span>
                    <textarea
                      rows={2}
                      className="mt-0.5 w-full rounded border border-slate-200 px-2 py-1"
                      value={editDraft.notes}
                      onChange={(e) => setEditDraft({ ...editDraft, notes: e.target.value })}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleSaveEdit}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" /> Save Correction
                  </button>
                  {saveNotice && (
                    <p className="text-center text-[11px] font-medium text-emerald-600">
                      {saveNotice}
                    </p>
                  )}
                </div>

                {metadata?.unmapped_phase1_buildings && metadata.unmapped_phase1_buildings.length > 0 && (
                  <div className="border-t border-slate-100 pt-2.5">
                    <div className="text-[11px] font-semibold text-slate-700">
                      Unmapped Phase 1 Structures ({metadata.unmapped_phase1_buildings.length})
                    </div>
                    <ul className="mt-1 space-y-1 text-[10px] text-slate-500">
                      {metadata.unmapped_phase1_buildings.map((u) => (
                        <li key={u.unique_id}>
                          <span className="font-mono font-semibold text-slate-700">{u.unique_id}</span>{' '}
                          {u.official_name} ({u.status})
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )
          )}
        </aside>
      )}
    </div>
  );
}
